"""Full browser integration for isolated playoff and friendly games."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

ROOT = Path(__file__).resolve().parents[1]
KEY = 'hm-ice-pilot-v1:hockey_manager_alpha02'
PLAYOFF = """() => {
 startCareerWithClub('HV71');state.round=53;state.season.phase='playoffs';state.season.stage='playin';
 state.season.standings=regularTable().filter(t=>!['HV71','Björklöven','Brynäs IF','Skellefteå AIK'].includes(t.name));
 state.season.series=[
  {id:'browser-hv',league:'SHL',stage:'playin',high:'HV71',low:'Björklöven',bestOf:3,games:[],winsHigh:0,winsLow:0,winner:null},
  {id:'browser-bryn',league:'SHL',stage:'playin',high:'Brynäs IF',low:'Skellefteå AIK',bestOf:3,games:[],winsHigh:0,winsLow:0,winner:null}];
 for(const series of state.season.series)for(let i=0;i<2;i++){
  const g={home:series.high,away:series.low,played:false,seriesId:series.id};
  if(!recordSeriesGame(g,i?0:1,i?1:0))throw Error('playoff fixture setup');
 }
 schedulePlayoffDay();ensureCalendar();state.calendar.date=calendarTarget();createMatch();deskNavigate('match');
}"""
FRIENDLY = """() => {
 startCareerWithClub('HV71');calendarInitialPreseason();
 for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
 calendarBookFriendly('AIK',calAdd(state.calendar.date,2));const f=state.calendar.friendlies.at(-1);
 state.calendar.date=f.date;calendarPlayFriendly(f.id,true);
}"""
TOTALS = """() => ({
 table:state.teams.map(t=>[t.name,t.gp,t.pts,t.gf,t.ga]),
 roster:managerRoster().map(p=>[p.id,p.games||0,p.goals||0,p.assists||0,p.shots||0,p.pim||0,p.saves||0,p.goalsAgainst||0])
})"""
REPORT = """() => ({
 result:state.live.icePilot.snapshot.result,applied:state.live.icePilot.applied,
 box:Object.values(state.live.leagueBox.players),nativeCount:state.analysis.matches.filter(x=>x.id===state.live.analysis.id).length,
 stage:analysisLiveReport().stage,phase:state.season.phase,round:state.round,groupStage:state.season.stage,
 selected:state.season.series.slice(0,2).map(s=>[s.winner,s.games.length]),
 postseason:state.leagueStatistics.recorded.playoffs.SHL,
 played:state.schedule.filter(g=>g.seriesId&&g.round===53&&g.iceEngine==='new-spatial').length,
 friendlies:state.calendar.friendlies.filter(f=>f.played&&f.iceEngine==='new-spatial').map(f=>[f.id,f.own,f.against]),
 points:state.teams.reduce((n,t)=>n+t.pts,0),
})"""
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT))) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/?icePilot=1'
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
    for mode,setup in [('friendly',FRIENDLY),('playoff',PLAYOFF)]:
        page=browser.new_page(viewport={'width':1366,'height':768})
        page.set_default_timeout(120000)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.add_init_script("""(() => {
         let time=0,q=[],id=0;
         window.requestAnimationFrame=f=>(q.push([++id,f]),id);
         window.cancelAnimationFrame=i=>{q=q.filter(z=>z[0]!==i)};
         window.pump=(n)=>{for(let i=0;i<n;i++){const f=q.shift();if(f)f[1](time+=75);}};
        })();""")
        page.goto(url,wait_until='load')
        page.evaluate(setup)
        started=page.evaluate(TOTALS)
        page.locator('#ice-pilot-activate').click()
        assert page.evaluate('state.live.icePilot.mode')==mode
        page.locator('#ice-pilot-speed').select_option('32')
        page.locator('#ice-pilot-play').click()
        page.evaluate('pump(12)')
        page.locator('#ice-pilot-play').click()
        checkpoint=page.evaluate('(key)=>localStorage.getItem(key)',KEY)
        snapshot=page.evaluate('state.live.icePilot.snapshot')
        assert snapshot['liveTicks']>0
        page.reload(wait_until='load')
        page.locator('.career-resume').click()
        page.evaluate("deskNavigate('match');pump(8)")
        assert page.evaluate('state.live.icePilot.snapshot')==snapshot
        for _ in range(10):
            if page.evaluate("state.live.finished || state.live.icePilot.snapshot.phase==='finished'"):
                break
            page.locator('#ice-pilot-play').click()
            page.evaluate('pump(1800)')
        try:
            page.wait_for_function('state.live.finished',polling=100,timeout=120000)
        except Exception:
            print(mode, 'failed after play',page.locator('#ice-pilot-info').text_content(),errors,flush=True)
            raise
        report=page.evaluate(REPORT)
        assert report['applied'] and report['nativeCount']==1
        assert report['result']['points'] is None
        assert started['table']==page.evaluate(TOTALS)['table']
        if mode=='friendly':
            assert report['stage']=='Träningsmatch' and len(report['friendlies'])==1 and report['postseason']==0
            assert started['roster']==page.evaluate(TOTALS)['roster']
        else:
            assert report['groupStage']=='quarter' and report['postseason']==2 and report['played']==2
            assert report['selected'][0][1]==3 and report['selected'][1][1]==3
            assert report['result']['via']!='SO'
        page.evaluate('(x)=>{flushInterfaceSave();localStorage.setItem(x.key,x.value)}',{'key':KEY,'value':checkpoint})
        page.reload(wait_until='load')
        page.locator('.career-resume').click()
        page.evaluate("deskNavigate('match')")
        page.locator('#ice-pilot-fast').click()
        page.wait_for_function('state.live.finished',polling=100,timeout=120000)
        assert page.evaluate(REPORT)==report
        assert not errors,errors
        print(mode,'verified native save/reload and quick parity:',report['result']['score'],report['result']['via'],flush=True)
        page.close()
    page=browser.new_page(viewport={'width':1366,'height':768})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(url,wait_until='load')
    page.evaluate("""startCareerWithClub('HV71');preseasonSettings('assistant','rotation');
     globalThis.booked=state.calendar.friendlies[0];state.calendar.date=booked.date;calendarPlayFriendly(booked.id);""")
    page.wait_for_function('state.live?.finished',polling=100,timeout=90000)
    assert page.evaluate("state.live.icePilot.mode==='friendly' && state.live.icePilot.applied && state.live.delegatedFriendly")
    assert page.evaluate("preseasonPlan().matches.filter(x=>x.id===booked.id).length") == 1
    assert page.evaluate("team('HV71').gp+team('HV71').pts") == 0
    assert not errors,errors
    print('delegated friendly verified through the normal preseason workflow',flush=True)
    page.close()
    page=browser.new_page(viewport={'width':1366,'height':768})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(url,wait_until='load')
    page.evaluate("startCareerWithClub('AIK');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();createMatch();deskNavigate('match')")
    page.locator('#ice-pilot-activate').click()
    ids=page.evaluate('''() => {
     const rec=state.live.icePilot,s=rec.snapshot,own=rec.ownSide,rival=1-own;
     if(s.competition!=='HA'||rec.roundPlan.filter(x=>x.fixture.competition==='HA').length!==6)throw Error('wrong league');
     s.period=4;s.elapsed=0;s.liveTicks=20;
     for(const t of s.teams)t.periodStats.push({...t.periodStats[0]});
     const m=NewIce.Match.restore(s);
     m.setFaceoff();m.s.phase='ice';
     const a=m.skaters(rival)[0],p=m.s.puck,x=rival===0?38:22,dir=rival===0?1:-1;
     Object.assign(a,{x:x+.15*dir,y:12,vx:-2*dir,vy:0});
     Object.assign(p,{owner:a.id,side:rival,mode:'carry',x:x+.2*dir,y:12});
     m.advancePuck();rec.snapshot=m.save();
     save({normalize:false});
     return m.skaters(rival).map(a=>a.id);
    }''')
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    page.evaluate("deskNavigate('match')")
    page.locator('#ice-pilot-ha-side').get_by_role('button',name='Höger').click()
    assert page.evaluate('''(ids)=>{
     const rec=state.live.icePilot,s=rec.snapshot;
     const right=rec.ownSide===0?22:8;
     return s.restart.y===right&&s.haRegroup.faceoffFor===rec.ownSide&&
     s.actors.filter(a=>a.side!==rec.ownSide&&a.role!=='G').map(a=>a.id).join()===ids.join();
    }''',ids)
    assert not errors,errors
    print('HockeyAllsvenskan regular overtime: locked opponent and side choice survive reload',flush=True)
    page.close()
    page=browser.new_page(viewport={'width':1366,'height':768})
    errs=[]
    page.on('pageerror',lambda e: errs.append(str(e)))
    page.goto(url,wait_until='load')
    page.evaluate(PLAYOFF)
    page.evaluate('''() => {
     state.live=null;state.season.series.shift();
     state.schedule=state.schedule.filter(g=>g.seriesId==='browser-bryn'||!g.seriesId);
     state.icePilotCareer='hm-ice-pilot-v1';state.calendar.date=calendarTarget();
     const create=NewIceSeason.makeFixture;
     NewIceSeason.makeFixture=options=>create({...options,periodSeconds:15,overtimeSeconds:300});
     window.Worker=class extends Worker{postMessage(value){setTimeout(()=>super.postMessage(value),3500);}};
     seasonContinue();
    }''')
    assert page.evaluate('state.round===53 && state.icePilotPlayoffDay.roundPlan.length===1')
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    assert page.evaluate('state.round===53&&state.icePilotPlayoffDay.roundPlan.length===1')
    page.evaluate('seasonContinue()')
    page.wait_for_function('state.round===54',polling=100,timeout=30000)
    assert page.evaluate('''state.leagueStatistics.recorded.playoffs.SHL===1&&
     state.schedule.some(g=>g.round===53&&g.seriesId==='browser-bryn'&&g.iceEngine==='new-spatial'&&g.statsRecorded)&&!state.icePilotPlayoffDay''')
    assert not errs,errs
    print('playoff day without own fixture survives reload and records the worker result exactly once',flush=True)
    browser.close()
