"""Browser smoke test for the full-window matchday workspace and both engines."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=os.environ.get('MATCH_ARENA_SCREENSHOTS')
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*_): pass

def verify_viewports(p,rink,play):
 for width,height in [(1920,1080),(1440,900),(1366,768),(2560,1440),(3440,1440),(3840,2160)]:
  p.set_viewport_size({'width':width,'height':height})
  assert not p.locator('.sidebar').is_visible()
  assert not p.locator('.game-area>.topbar').is_visible()
  frame=p.locator('.hm-arena').bounding_box()
  assert frame and frame['width']>=width-2,frame
  for selector in (rink,play):
   box=p.locator(selector).bounding_box()
   assert box and box['x']>=0 and box['x']+box['width']<=width+2 and box['y']>=0 and box['y']+box['height']<=height+2,(selector,width,height,box)
   if selector==rink:
    assert box['width']>=width*.63 and box['height']>=180,(width,height,box)
  if 'pilot' in rink:
   boxes=[p.locator(q).bounding_box() for q in ['.ice-pilot-scoreboard','.hm-spatial-transport',rink,'#ice-pilot-info','.hm-spatial-player-strip']]
   assert all(boxes) and all(a['y']<b['y'] for a,b in zip(boxes,boxes[1:])),(width,height,boxes)
   assert p.locator('.hm-spatial-player-strip article:visible').count()==p.evaluate('state.live.icePilot.snapshot.actors.filter(a=>a.side===state.live.icePilot.ownSide).length')
   assert p.locator('#ice-pilot-live-energy-0').inner_text().endswith('%')
  if OUT: p.screenshot(path=str(Path(OUT)/f"{rink[1:]}-{width}-{height}.png"))
 p.set_viewport_size({'width':390,'height':844})
 assert p.evaluate("document.getElementById('content').scrollWidth<=innerWidth+2")
 assert p.locator(play).is_visible()
 quick=p.get_by_role('navigation',name='Snabbvägar under matchen')
 assert quick.is_visible()
 clock=p.evaluate('analysisClock()')
 quick.get_by_role('button',name='Coacha',exact=True).click()
 coach_tab='#ice-pilot-tab-coach' if 'pilot' in rink else '#match-tab-tactics'
 assert p.locator(coach_tab).evaluate('el=>document.activeElement===el')
 quick.get_by_role('button',name='Händelser',exact=True).click()
 events_tab='#ice-pilot-tab-log' if 'pilot' in rink else '#match-tab-events'
 assert p.locator(events_tab).evaluate('el=>document.activeElement===el')
 quick.get_by_role('button',name='Till spelkontrollen',exact=True).click()
 assert p.locator(play).evaluate('el=>document.activeElement===el')
 assert p.evaluate('analysisClock()')==clock
 if OUT: p.screenshot(path=str(Path(OUT)/f"{rink[1:]}-mobile.png"))
 p.set_viewport_size({'width':1366,'height':768})

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT))) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 base=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
 p=b.new_page(viewport={'width':1366,'height':768});p.set_default_timeout(12000)
 errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto(base,wait_until='load')
 p.evaluate("""startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
 state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();deskNavigate('match')""")
 assert p.locator('.hm-arena[data-arena-stage=preview]').is_visible()
 assert not p.locator('.sidebar').is_visible()
 p.get_by_role('button',name='Öppna motståndsanalysen').click()
 assert p.evaluate("state.page")=='opponents'
 p.evaluate("deskNavigate('match')")
 p.get_by_role('button',name='Till matchen').click()
 p.locator('#career-ice').wait_for()
 verify_viewports(p,'#career-ice','#match-play')
 t=p.evaluate('analysisClock()')
 p.get_by_role('button',name='Bara isen').click()
 assert not p.locator('.mc-coach').is_visible()
 assert p.evaluate('analysisClock()')==t
 p.get_by_role('button',name='Bred bänk').click()
 assert p.locator('.mc-coach').is_visible()
 p.locator('#match-tab-tactics').click()
 assert p.locator('[data-match-panel=tactics]').is_visible()
 p.get_by_role('button',name='Matchbänk',exact=True).click()
 p.locator('#match-tab-settings').click()
 p.locator('#ice-pilot-engine-choice').select_option('spatial')
 p.locator('#match-tab-tactics').click()
 assert p.get_by_role('region',name='Lagorder för nya 2D-motorn').is_visible()
 assert not p.locator('#match-order-tempo').count()
 p.get_by_role('button',name='Jaga mål',exact=False).click()
 p.locator('#match-order-shiftLength').select_option('long')
 p.locator('#match-play').click()
 assert p.evaluate("state.live.icePilot.kind")=='domestic-release-v1'
 assert p.evaluate("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].plan")=='press'
 assert p.evaluate("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].length")==60
 p.locator('#ice-pilot-play').click()
 snap=p.evaluate("JSON.stringify(state.live.icePilot.snapshot)")
 verify_viewports(p,'#ice-pilot-rink','#ice-pilot-play')
 # Presentation settings must not advance, rewrite or resimulate a paused match.
 p.locator('#ice-pilot-viewing').select_option('text')
 assert not p.locator('#ice-pilot-rink').is_visible()
 assert p.get_by_role('heading',name='Matchen i text').is_visible()
 assert p.locator('#ice-pilot-recent-shots').inner_text()=='0 – 0'
 p.locator('#ice-pilot-viewing').select_option('extended')
 assert p.get_by_role('heading',name='Mellan höjdpunkterna').is_visible()
 p.locator('#ice-pilot-between').select_option('32')
 assert p.evaluate("JSON.stringify(state.live.icePilot.snapshot)")==snap
 p.locator('#ice-pilot-viewing').select_option('full')
 assert p.locator('#ice-pilot-rink').is_visible()
 p.locator('#ice-pilot-tab-coach').click()
 p.locator('.hm-spatial-on-ice').get_by_text('Snabbdirektiv och bänksnack').click()
 p.locator('#ice-pilot-quick-tempo').select_option('high')
 p.locator('#ice-pilot-quick-shot').select_option('more')
 assert 'Höj tempot' in p.locator('#ice-pilot-quick-active').inner_text()
 assert 'Skjut oftare' in p.locator('#ice-pilot-quick-active').inner_text()
 p.locator('#ice-pilot-talk-send').click()
 assert 'fokuserad' in p.locator('#ice-pilot-talk-response').inner_text() or 'oförändrad' in p.locator('#ice-pilot-talk-response').inner_text()
 assert p.locator('#ice-pilot-talk-send').is_disabled()
 snap=p.evaluate("JSON.stringify(state.live.icePilot.snapshot)")
 p.get_by_role('tab',name='Statistik').click()
 assert p.locator('#ice-pilot-panel-stats').is_visible()
 assert ' – ' in p.locator('#ice-pilot-stat-attempts').inner_text()
 p.get_by_role('tab',name='Statistik').press('ArrowRight')
 assert p.get_by_role('tab',name='Händelser').get_attribute('aria-selected')=='true'
 p.locator('#ice-pilot-log-filter').select_option('penalty')
 assert p.locator('#ice-pilot-log').inner_text()=='Inga händelser att visa ännu.'
 p.get_by_role('tab',name='Bänk').click()
 assert ' %)' in p.locator('#ice-pilot-players-on').inner_text()
 p.get_by_role('button',name='Bara isen').click()
 assert not p.locator('.ice-pilot-desk').is_visible()
 p.locator('#ice-pilot-viewing').select_option('text')
 assert p.evaluate("JSON.stringify(state.live.icePilot.snapshot)")==snap
 p.reload(wait_until='load')
 p.locator('.career-resume').click()
 p.evaluate("deskNavigate('match')")
 assert p.locator('.hm-arena[data-layout=ice]').is_visible()
 assert p.locator('#ice-pilot-viewing').input_value()=='text'
 assert p.get_by_role('heading',name='Matchen i text').is_visible()
 assert p.locator('#ice-pilot-between').input_value()=='32'
 p.locator('#ice-pilot-viewing').select_option('full')
 assert p.evaluate("JSON.stringify(state.live.icePilot.snapshot)")==snap
 p.get_by_role('button',name='Matchbänk',exact=True).click()
 atmosphere=p.get_by_role('group',name='Arenastämning')
 assert atmosphere.is_visible()
 assert ' · ' in p.locator('.hm-spatial-fixture').inner_text()
 sound=p.get_by_role('button',name='Arenaljud',exact=True)
 assert sound.get_attribute('aria-pressed')=='false'
 sound.click()
 assert sound.get_attribute('aria-pressed')=='true'
 assert p.evaluate("careerRead(careerStorage.getItem(CAREER_SAVE_KEY)).matchAudio.spatialCrowd===true")
 p.locator('#ice-pilot-speed').select_option('8')
 p.locator('#ice-pilot-play').click()
 p.wait_for_function('MatchAudio.diagnostics().active&&MatchAudio.diagnostics().level>0.0001')
 start=p.evaluate('MatchAudio.diagnostics().played')
 p.wait_for_function('(previous)=>MatchAudio.diagnostics().played>previous',arg=start,timeout=50000)
 assert p.evaluate("['homeRoar','awayRoar','save','post','arenaHold'].includes(MatchAudio.diagnostics().lastKind)")
 p.locator('#ice-pilot-play').click()
 assert p.evaluate('!MatchAudio.diagnostics().active&&MatchAudio.diagnostics().voices===0')
 assert int(atmosphere.get_attribute('data-energy')) in (0,1,2,3,4)
 # One actual new event changes what is displayed, without rolling the match back.
 p.locator('#ice-pilot-viewing').select_option('extended')
 p.locator('#ice-pilot-between').select_option('32')
 p.locator('#ice-pilot-play').click()
 p.wait_for_function("""!document.querySelector('.hm-spatial-stage').hidden&&
 ['shot','goal','penalty','so-goal','save','rebound','freeze','post'].some(k=>state.live.icePilot.snapshot.events.slice(-10).some(e=>e.type===k))""",timeout=30000)
 p.locator('#ice-pilot-viewing').select_option('full')
 if p.evaluate('state.live.running'): p.locator('#ice-pilot-play').click()

 # Reach a real period break; ordinary stoppage choices can still pause before it.
 p.locator('#ice-pilot-speed').select_option('32')
 p.locator('#ice-pilot-watch').select_option('period')
 p.locator('#ice-pilot-until').click()
 for _ in range(140):
  if p.locator('#ice-pilot-break-room').is_visible(): break
  if not p.evaluate('state.live.running'): p.locator('#ice-pilot-play').click()
  p.wait_for_timeout(400)
 assert p.locator('#ice-pilot-break-room').is_visible()
 assert not p.locator('#ice-pilot-rink').is_visible()
 before=p.evaluate('state.live.icePilot.snapshot.liveTicks')
 p.locator('#ice-pilot-break-send').click()
 assert p.locator('#ice-pilot-break-send').is_disabled()
 assert p.locator('#ice-pilot-break-feedback').inner_text()!='Ett pausprat per period. Spelarna kan reagera olika.'
 assert p.evaluate('state.live.icePilot.snapshot.liveTicks')==before
 p.locator('#ice-pilot-tab-log').click()
 p.locator('#ice-pilot-replay-10').click()
 recording=p.locator('#hm-ice-replay-dialog')
 assert recording.is_visible()
 recording.get_by_role('button',name='+1 sekund',exact=True).click()
 assert p.evaluate('state.live.icePilot.snapshot.liveTicks')==before
 recording.get_by_role('button',name='Stäng').click()
 p.reload(wait_until='load')
 p.locator('.career-resume').click()
 p.evaluate("deskNavigate('match')")
 # The match view fills the restored period room on its next animation frame.
 p.locator('#ice-pilot-break-room').wait_for(state='visible')
 assert p.locator('#ice-pilot-break-send').is_disabled()
 assert p.evaluate('state.live.icePilot.snapshot.liveTicks')==before
 played=p.evaluate('MatchAudio.diagnostics().played')
 p.locator('#ice-pilot-fast').click()
 p.wait_for_function('state.live.finished',timeout=120000,polling=200)
 assert p.evaluate('(n)=>MatchAudio.diagnostics().played===n&&!MatchAudio.diagnostics().active',played)
 p.locator('#match-tab-report').click()
 assert p.get_by_role('region',name='Period för period').is_visible()
 exact_report=p.evaluate('state.live.analysis.id')
 p.locator('.hm-arena-bar').get_by_role('button',name='Öppna matchrapport').click()
 assert p.evaluate('state.page')=='statistics'
 assert p.evaluate('state.analysis.selected')==exact_report
 p.get_by_role('button',name='Se repriser och matchbild').click()
 assert p.get_by_role('heading',name='Inspelade repriser').is_visible()
 assert p.get_by_role('heading',name='Var pucken var').is_visible()
 assert p.locator('.hm-replay-heatmap span').count()==30
 clip=p.locator('.hm-replay-report button').first
 assert clip.is_visible()
 clip.click()
 assert p.locator('#hm-ice-replay-dialog').is_visible()
 p.keyboard.press('Escape')
 p.locator('#hm-ice-replay-dialog').wait_for(state='detached')
 p.go_back()
 assert p.evaluate('state.page')=='match'
 p.get_by_role('button',name='Till klubbhuset',exact=True).click()
 assert p.evaluate("state.page")=='home'
 assert not p.locator('.hm-arena').count()
 assert not errors,errors
 print('Matchday preview, desktop and mobile layouts, both engines, keyboard, exact reload, real arena sound, silent quick-sim and final report passed')
 b.close()
