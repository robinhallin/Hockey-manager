"""Ordinary career opt-in, exact reload and safe disabled-build handling."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT))) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 base=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
 p=b.new_page(viewport={'width':1366,'height':768});p.set_default_timeout(12000)
 errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto(base,wait_until='load')
 p.evaluate("""startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
 state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();createMatch();deskNavigate('match')""")
 assert p.locator('#ice-pilot-engine-choice').count()==0
 p.locator('#match-tab-settings').click()
 p.locator('#ice-pilot-engine-choice').select_option('spatial')
 tasked=p.evaluate("setPlayerTask('forwards',1,'finisher'); String(state.lines.forwards[1])")
 p.locator('#match-play').click()
 assert p.evaluate("state.live.icePilot.kind")== 'domestic-release-v1'
 assert p.get_by_text('Förberedelser vid nedsläpp:',exact=False).count()==1
 assert p.evaluate('state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].readiness.training') is not None
 assert p.evaluate("id => state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].players.find(p=>p.rosterId===id).matchTask",tasked)=='finisher'
 assert p.locator('#ice-pilot-xg').count()==1
 p.locator('#ice-pilot-speed').select_option('32')
 p.wait_for_function('state.live.icePilot.snapshot.liveTicks>120',polling=100)
 p.locator('#ice-pilot-play').click()
 p.evaluate("""(() => {
  const r=state.live.icePilot,s=r.snapshot,g=NewIce.Match.restore(s);
  g.whistle('Icing',1-r.ownSide,r.ownSide===0?50:10,15);
  Object.assign(s,g.s);IceCareer.pause('Icing');})()""")
 ticks=p.evaluate('state.live.icePilot.snapshot.liveTicks')
 p.locator('#ice-pilot-faceoff-side button').last.click()
 assert p.evaluate('state.live.icePilot.snapshot.liveTicks')==ticks
 assert p.evaluate('state.live.icePilot.snapshot.restartChoice') is None
 p.locator('#ice-pilot-entry-plan').select_option('dump')
 assert p.locator('#ice-pilot-entry-note').inner_text().startswith('Spela tidigt djupt')
 p.locator('#ice-pilot-zone-attack').select_option('net')
 p.locator('#ice-pilot-zone-defense').select_option('slot')
 assert p.locator('#ice-pilot-zone-note-defense').inner_text().startswith('I egen zon')
 p.locator('#ice-pilot-tab-bench').click()
 assert p.locator('#ice-pilot-energy-0').inner_text().endswith('%')
 p.locator('#ice-pilot-tab-coach').click()
 p.locator('#ice-pilot-special-style-pp').select_option('umbrella')
 p.locator('#ice-pilot-special-style-pk').select_option('press')
 snap=p.evaluate('state.live.icePilot.snapshot')
 assert any(e['type']=='entry-plan' and e['plan']=='dump' for e in snap['timeline'])
 assert p.evaluate("localStorage.getItem('hm-ice-pilot-v1:hockey_manager_alpha02')") is None
 p.reload(wait_until='load')
 p.locator('.career-resume').click()
 p.evaluate("deskNavigate('match')")
 assert p.evaluate('state.live.icePilot.snapshot')==snap
 assert p.locator('#ice-pilot-entry-plan').input_value()=='dump'
 assert p.locator('#ice-pilot-zone-attack').input_value()=='net'
 assert p.locator('#ice-pilot-zone-defense').input_value()=='slot'
 assert p.locator('#ice-pilot-special-style-pp').input_value()=='umbrella'
 assert p.locator('#ice-pilot-special-style-pk').input_value()=='press'
 assert p.evaluate("Boolean(validateSaveText(JSON.stringify(state)))")
 assert not errors,errors
 compressed=p.evaluate("careerPack(localStorage.getItem(CAREER_SAVE_KEY))")
 p=b.new_page(viewport={'width':1366,'height':768})
 p.set_default_timeout(12000)
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.route('**/ice-engine/release.js?*',lambda route:route.fulfill(content_type='application/javascript',body='globalThis.HockeySpatialRelease=Object.freeze({ordinaryCareer:false});'))
 p.goto(base,wait_until='load')
 p.evaluate("(raw) => localStorage.setItem(CAREER_SAVE_KEY,raw)",compressed)
 p.reload(wait_until='load')
 assert p.evaluate("Boolean(careerLoadIssue && !state.live)")
 assert p.evaluate("localStorage.getItem(CAREER_SAVE_KEY)")==compressed
 with p.expect_download() as downloaded:
  p.get_by_role('button',name='Ladda ner ursprunglig sparning').click()
 original=downloaded.value.path().read_bytes()
 assert original==compressed.encode(), 'download preserves the original serialized bytes'

 def choose_original(page):
  page.locator('input[type=file]').set_input_files({
   'name':'hockey-manager-ursprunglig-sparning.json',
   'mimeType':'application/json',
   'buffer':original
  })
 p.get_by_role('button',name='Öppna sparfiler').click()
 choose_original(p)
 p.get_by_text('Sparfilen använder en annan version av matchmotorn.',exact=False).wait_for()
 assert p.evaluate("localStorage.getItem(CAREER_SAVE_KEY)")==compressed

 recovered=b.new_page(viewport={'width':1366,'height':768})
 recovered.set_default_timeout(12000)
 recovered.on('pageerror',lambda e: errors.append(str(e)))
 recovered.goto(base,wait_until='load')
 recovered.evaluate("startCareerWithClub('AIK');showSaveFiles()")
 previous=recovered.evaluate("localStorage.getItem(CAREER_SAVE_KEY)")
 choose_original(recovered)
 recovered.get_by_role('button',name='Läs in denna karriär').wait_for()
 assert recovered.evaluate("localStorage.getItem(CAREER_SAVE_KEY)")==previous
 recovered.get_by_role('button',name='Läs in denna karriär').click()
 recovered.get_by_text('Karriären är inläst.',exact=False).wait_for()
 assert recovered.evaluate("careerRead(localStorage.getItem(PREVIOUS_CAREER_KEY)).managerClub")=='AIK'
 recovered.reload(wait_until='load')
 recovered.locator('.career-resume').click()
 assert recovered.evaluate("state.managerClub")=='HV71'
 assert recovered.evaluate("state.live.icePilot.snapshot")==snap
 assert not errors,errors
 print('Ordinary opt-in restores the exact active match; compressed original keeps disabled-build protection and imports on a compatible build')
 b.close()
