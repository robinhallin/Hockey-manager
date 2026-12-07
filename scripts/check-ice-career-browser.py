from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
import os
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(Path(__file__).resolve().parents[1]))) as server, sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 base=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
 p=b.new_page(viewport={'width':1366,'height':768})
 p.set_default_timeout(90000)
 errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 p.add_init_script("""(() => {let time=0,q=[],id=0;window.requestAnimationFrame=f=>(q.push([++id,f]),id);
 window.cancelAnimationFrame=i=>{q=q.filter(z=>z[0]!==i)};
 const GlobeWorker=window.Worker;window.roundWorkers=0;window.Worker=class extends GlobeWorker{constructor(file,...opts){super(file,...opts);if(String(file).includes('round-worker.js'))window.roundWorkers++;}};
 window.pump=(n)=>{for(let i=0;i<n;i++){const f=q.shift();if(f)f[1](time+=75);}};})();""")
 def ready(url):
  p.goto(url,wait_until='load',timeout=30000)
  p.wait_for_function("typeof IceCareer!=='undefined' && typeof state!=='undefined'")
 ready(base)
 p.evaluate("startCareerWithClub('Skellefteå AIK')")
 normal=p.evaluate("localStorage.getItem('hockey_manager_alpha02')")
 assert normal is not None
 ready(base+'?icePilot=1')
 print('boot',p.evaluate("JSON.stringify([IceCareer.enabled(),state.careerStarted,state.page,location.href])"),flush=True)
 setup="""() => {startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);state.calendar.date=calendarLaunchDate();launchSeason();
 if(state.season.phase!=='regular')throw Error('league failed '+state.season.message);
 state.calendar.date=calendarTarget();createMatch();deskNavigate('match');
 return {round:state.round,fixture:currentSeasonFixture(),m:state.live&&[state.live.period,state.live.minute,state.live.finished,studioEngine().tick],gp:team('HV71').gp,pts:team('HV71').pts};}"""
 origin=p.evaluate(setup)
 print('regular',origin,flush=True)
 act=p.locator('#ice-pilot-activate')
 assert act.count()==1,(errors,p.locator('#content').inner_text()[:1000])
 act.click()
 print('activated',p.evaluate("[Boolean(state.live.icePilot),state.live.broadcast]"),flush=True)
 assert p.locator('#ice-pilot-root').count()==1,(errors,p.locator('#content').inner_text()[:1000])
 p.locator('#ice-pilot-plan-press').click()
 p.locator('#ice-pilot-special-pp1').click()  # PP2, queued while teams are still at initial strength.
 assert p.locator('#ice-pilot-special-pp1').get_attribute('aria-pressed')=='true'
 # Inject an actual officiating path into the disposable match, not its result.
 nominated=p.evaluate("""() => {
  const snapshot=state.live.icePilot.snapshot,g=NewIce.Match.restore(snapshot);
  const own=state.live.icePilot.ownSide,side=1-own,offender=g.skaters(side)[0];
  g.s.phase='ice';
  g.s.delayedPenalty={id:offender.id,side,name:g.player(offender).name};
  g.recordControl(offender,'duel');
  if(g.s.reason!=='Utvisning')throw Error('Missing penalty');
  Object.assign(snapshot,g.s);
  return g.team(own).special.pp[1].slice().sort();
 }""")
 p.locator('#ice-pilot-speed').select_option('32')
 p.locator('#ice-pilot-play').click()
 p.evaluate('pump(12)')
 assert p.locator('#ice-pilot-special-pp1').get_attribute('data-playing')=='true'
 assert p.evaluate("state.live.icePilot.snapshot.actors.filter(a=>a.side===state.live.icePilot.ownSide&&a.role!=='G').map(a=>a.id).sort()")==nominated
 p.locator('#ice-pilot-play').click()
 paused=p.evaluate("JSON.stringify(state.live.icePilot.snapshot)")
 print('paused',p.evaluate("state.live.icePilot.snapshot.liveTicks"),flush=True)
 assert p.evaluate("state.live.icePilot.snapshot.liveTicks>120")
 key='hm-ice-pilot-v1:hockey_manager_alpha02'
 checkpoint=p.evaluate(f"localStorage.getItem({key!r})")
 p.reload(wait_until='load')
 p.locator('.career-resume').click()
 p.evaluate("if(state.page!=='match')deskNavigate('match');pump(8)")
 assert p.evaluate("JSON.stringify(state.live.icePilot.snapshot)") == paused,(errors,p.locator('#content').inner_text()[:1000])
 assert p.evaluate("state.live.running") is False
 for i in range(6):
  if p.evaluate('state.live.finished'):break
  p.locator('#ice-pilot-play').click()
  p.evaluate('pump(1800)')
 try:
  p.wait_for_function('state.live.finished',timeout=120000,polling=100)
 except Exception:
  print('round wait probe', p.evaluate("[state.live?.icePilot?.roundPlan?.length,state.live?.icePilot?.roundResults?.length,state.live?.icePilot?.waiting,state.live?.icePilot?.snapshot?.phase,roundWorkers,document.getElementById('ice-pilot-round')?.textContent,document.getElementById('ice-pilot-info')?.textContent]"), errors, flush=True)
  raise
 assert p.evaluate('roundWorkers>0')
 live=p.evaluate("""() => {const m=state.live,result=m.icePilot.snapshot.result,g=state.schedule.find(x=>x.round===1&&[x.home,x.away].includes('HV71'));
 return {result,score:[m.hv,m.opp],applied:m.icePilot.applied,gp:team('HV71').gp,pts:team('HV71').pts,round:state.round,leagueBox:m.leagueBox.saved,box:Object.values(m.leagueBox.players),reports:state.analysis.matches.filter(x=>x.id===m.analysis.id).length,
 playerGoals:managerRoster().reduce((s,p)=>s+(p.goals||0),0),statsRecorded:g.statsRecorded,gScore:[g.homeGoals,g.awayGoals],roundGames:state.schedule.filter(q=>q.round===1&&q.played).map(q=>[q.home,q.away,q.homeGoals,q.awayGoals,q.iceEngine,q.statsRecorded]),totalPoints:state.teams.reduce((n,t)=>n+t.pts,0)};}""")
 print('live saved', {k:v for k,v in live.items() if k not in ('result','box')},flush=True)
 assert live['gp']==origin['gp']+1 and live['round']==origin['round']+1 and live['reports']==1 and live['leagueBox'] and live['statsRecorded'] and live['applied']
 assert live['gScore']==live['result']['score']
 assert len(live['roundGames'])==14 and live['totalPoints']==42
 assert sum(row[4]=='new-spatial' and row[5] for row in live['roundGames'])==14
 assert p.evaluate('IceCareer.fast()') is False
 p.reload(wait_until='load')
 p.locator('.career-resume').click()
 assert p.evaluate('[team("HV71").gp,state.round,state.analysis.matches.filter(x=>x.id===state.live.analysis.id).length]')==[live['gp'],live['round'],1]
 p.evaluate("deskNavigate('match');matchTab('players')")
 p.get_by_role('table').filter(has_text='Spelare · båda lagen').wait_for()
 table=p.get_by_role('table').filter(has_text='Spelare · båda lagen')
 assert table.locator('tbody tr').count()>30
 assert table.get_by_role('columnheader',name='Istid PP').count()==1
 assert table.get_by_role('columnheader',name='Istid BP').count()==1
 assert any(row.get('ppSeconds',0)>0 for row in live['box'] if row['club']=='HV71')
 assert any(row.get('pkSeconds',0)>0 for row in live['box'] if row['club']=='Björklöven')
 p.locator('button').filter(has_text='Matchrapport →').first.click()
 assert p.evaluate("analysisLiveReport().id===state.live.analysis.id")
 assert p.evaluate("localStorage.getItem('hockey_manager_alpha02')")==normal
 # Restore the identical paused checkpoint and use quick play instead.
 p.evaluate("(args)=>{flushInterfaceSave();localStorage.setItem(args.key,args.value)}",{'key':key,'value':checkpoint})
 p.reload(wait_until='load')
 p.locator('.career-resume').click()
 p.evaluate("deskNavigate('match')")
 p.locator('#ice-pilot-fast').click()
 try:
  p.wait_for_function('state.live.finished',timeout=120000,polling=100)
 except Exception:
  print('round wait probe', p.evaluate("[state.live?.icePilot?.roundPlan?.length,state.live?.icePilot?.roundResults?.length,state.live?.icePilot?.waiting,state.live?.icePilot?.snapshot?.phase,roundWorkers,document.getElementById('ice-pilot-round')?.textContent,document.getElementById('ice-pilot-info')?.textContent]"), errors, flush=True)
  raise
 fast=p.evaluate("({finished:state.live.finished,applied:state.live.icePilot.applied,result:state.live.icePilot.snapshot.result,pts:team('HV71').pts,gp:team('HV71').gp,box:Object.values(state.live.leagueBox.players),roundGames:state.schedule.filter(q=>q.round===1&&q.played).map(q=>[q.home,q.away,q.homeGoals,q.awayGoals,q.iceEngine,q.statsRecorded])})")
 assert fast['finished'] and fast['applied'] and fast['result']==live['result'] and fast['pts']==live['pts'] and fast['gp']==live['gp'] and fast['box']==live['box'] and fast['roundGames']==live['roundGames']
 print('quick parity passed',flush=True)
 assert p.evaluate("localStorage.getItem('hockey_manager_alpha02')")==normal
 # Generate a historic classic match in the untouched namespace and prove it reloads as classic.
 ready(base)
 p.locator('.career-resume').click()
 assert p.evaluate("localStorage.getItem('hockey_manager_alpha02')")==normal, 'the pilot changed the separate career before the legacy verification'
 p.evaluate(setup)
 p.evaluate("startMatch();for(let i=0;i<80;i++)studioStep();pauseMatch()")
 old=p.evaluate("({time:studioEngine().time,hv:state.live.hv,opp:state.live.opp})")
 assert old['time']>0
 p.reload(wait_until='load')
 p.locator('.career-resume').click()
 p.evaluate("deskNavigate('match');pump(8)")
 assert p.evaluate("({time:studioEngine().time,hv:state.live.hv,opp:state.live.opp})")==old
 assert p.locator('#ice-pilot-root').count()==0
 print('legacy reload remains classic',old,flush=True)
 if errors:print('browser errors',errors,flush=True)
 ready(base+'?icePilot=1')
 p.locator('.career-resume').click()
 p.evaluate(setup)
 p.locator('#ice-pilot-activate').click()
 p.locator('#ice-pilot-speed').select_option('32')
 p.locator('#ice-pilot-watch').select_option('whistle')
 p.locator('#ice-pilot-until').click()
 assert p.locator('#ice-pilot-until').get_attribute('aria-pressed')=='true'
 p.evaluate('pump(370)')
 assert p.evaluate("!state.live.running && state.live.icePilot.snapshot.phase==='faceoff' && state.live.icePilot.snapshot.liveTicks>0 && state.live.icePilot.snapshot.whistles===1")
 assert 'Paus vid nästa avblåsning' in p.locator('#ice-pilot-info').inner_text()
 assert p.locator('#ice-pilot-until').get_attribute('aria-pressed')=='false'
 p.locator('#ice-pilot-watch').select_option('period')
 p.locator('#ice-pilot-until').click()
 p.evaluate('pump(1400)')
 assert p.evaluate("!state.live.running && state.live.icePilot.snapshot.phase==='intermission' && state.live.icePilot.snapshot.period===1")
 assert p.locator('#ice-pilot-period-summary').is_visible()
 assert 'Period 1' in p.locator('#ice-pilot-period-title').inner_text()
 assert p.locator('#ice-pilot-period-shots').inner_text().strip()
 print('Precise whistle, period pause, and period totals verified')
 assert not errors,errors
 b.close()
