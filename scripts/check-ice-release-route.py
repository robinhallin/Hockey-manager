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
 p.locator('#match-play').click()
 assert p.evaluate("state.live.icePilot.kind")== 'domestic-release-v1'
 p.locator('#ice-pilot-speed').select_option('32')
 p.wait_for_function('state.live.icePilot.snapshot.liveTicks>120',polling=100)
 p.locator('#ice-pilot-play').click()
 snap=p.evaluate('state.live.icePilot.snapshot')
 packed=p.evaluate("localStorage.getItem('hockey_manager_alpha02')")
 assert p.evaluate("localStorage.getItem('hm-ice-pilot-v1:hockey_manager_alpha02')") is None
 p.reload(wait_until='load')
 p.locator('.career-resume').click()
 p.evaluate("deskNavigate('match')")
 assert p.evaluate('state.live.icePilot.snapshot')==snap
 assert p.evaluate("Boolean(validateSaveText(JSON.stringify(state)))")
 assert not errors,errors
 p.route('**/ice-engine/release.js?*',lambda route:route.fulfill(content_type='application/javascript',body='globalThis.HockeySpatialRelease=Object.freeze({ordinaryCareer:false});'))
 p.reload(wait_until='load')
 assert p.evaluate("Boolean(careerLoadIssue && !state.live)")
 assert p.evaluate("localStorage.getItem('hockey_manager_alpha02')")==packed
 print('Ordinary opt-in restores the exact active match; disabled builds leave the save byte-for-byte unchanged')
 b.close()
