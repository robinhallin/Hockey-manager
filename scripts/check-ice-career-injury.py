"""Actual live injury decision, reserve goalie, persistence and quick/live parity."""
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
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT))) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/?icePilot=1'
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
    page=browser.new_page(viewport={'width':1366,'height':768})
    page.set_default_timeout(12000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.add_init_script("""(() => {
         let now=0,id=0,q=[];
         window.requestAnimationFrame=f=>(q.push([++id,f]),id);
         window.cancelAnimationFrame=i=>{q=q.filter(z=>z[0]!==i)};
         window.pump=(n)=>{for(let i=0;i<n;i++){const f=q.shift();if(f)f[1](now+=75);}};
    })()""")
    page.goto(url,wait_until='load')
    page.evaluate("""() => {startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();createMatch();deskNavigate('match');
    }""")
    page.locator('#ice-pilot-activate').click()
    ids=page.evaluate("""() => {
      const rec=state.live.icePilot,s=rec.snapshot,g=NewIce.Match.restore(s),own=rec.ownSide;
      g.s.phase='ice';g.s.elapsed=59;g.s.liveTicks=59;
      const goalies=g.team(own).players.filter(p=>p.role==='G');
      const [starter,backup]=goalies;
      if(!starter||!backup)throw Error('Missing named reserve');
      for(const club of g.s.teams)for(const p of club.players)p.injuryRisk=Number(p.id===starter.id);
      g.s.playerStats[starter.id].iceTicks=59;
      // The next injury RNG draw is exactly zero in this disposable fixture.
      g.s.medicalRng=634785765;
      Object.assign(s,g.s);
      for(const x of rec.roundPlan){x.fixture.periodSeconds=15;x.fixture.overtimeSeconds=5;}
      delete rec.roundResults;save({normalize:false});
      return [starter.rosterId,backup.rosterId,backup.name];
    }""")
    checkpoint=page.evaluate('(key)=>localStorage.getItem(key)',KEY)
    def resume():
        page.reload(wait_until='load')
        page.locator('.career-resume').click()
        page.evaluate("deskNavigate('match');pump(8)")
    resume()
    page.locator('#ice-pilot-play').click()
    page.evaluate('pump(9)')
    assert page.locator('#ice-pilot-injury').is_visible()
    assert ids[2] in page.locator('#ice-pilot-injury-text').inner_text()
    assert page.evaluate('!state.live.running')
    incident=page.evaluate('state.live.icePilot.snapshot.injuries[0]')
    assert incident['playerId']==ids[0]
    resume()
    assert page.locator('#ice-pilot-injury').is_visible()
    page.get_by_role('button',name='Fortsätt med ersättaren').click()
    page.evaluate('pump(15)')
    assert page.evaluate("""([retired,backup])=>{
       const {snapshot:s,ownSide}=state.live.icePilot;
       const t=s.teams[ownSide];const active=s.actors.filter(a=>a.side===ownSide&&a.role==='G');
       return active.length===1&&t.players[active[0].index].rosterId===backup&&
        s.playerStats[t.players.find(p=>p.rosterId===retired).id].iceTicks===60;
    }""",ids[:2])
    page.locator('#ice-pilot-speed').select_option('32')
    for _ in range(6):
        page.evaluate('pump(1900)')
        if page.evaluate("state.live.finished || state.live.icePilot.snapshot.phase==='finished'"):break
        page.locator('#ice-pilot-play').click()
    page.wait_for_function('state.live.finished',polling=100,timeout=90000)
    fact=page.evaluate("""()=>({result:state.live.icePilot.snapshot.result,
        recorded:state.live.medicalInjured,report:analysisLiveReport().events.filter(e=>e.type==='injury')})""")
    assert len(fact['report'])==1 and fact['recorded']==[ids[0]]
    page.evaluate('([key,value])=>{flushInterfaceSave();localStorage.setItem(key,value)}',[KEY,checkpoint])
    resume()
    page.locator('#ice-pilot-fast').click()
    page.wait_for_function('state.live.finished',polling=100,timeout=90000)
    assert page.evaluate('state.live.icePilot.snapshot.result')==fact['result']
    assert page.evaluate('state.live.medicalInjured')==fact['recorded']
    assert not errors,errors
    print('Goalie injury and named substitute: paused, reloaded and recorded once; live and quick matched')
    browser.close()
