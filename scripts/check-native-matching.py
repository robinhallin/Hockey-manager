"""Play the pregame matching board into a Swedish 2D fixture."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path(__file__).resolve().parents[1])) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(viewport=dict(width=1366,height=768))
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.evaluate("""startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
    state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();deskNavigate('tactics')""")
  p.locator('.tw-navigation').get_by_role('button',name='Matchning',exact=True).click()
  assert p.locator('.hm-matchup-table tbody tr').count()==4
  p.locator('#hm-pre-matchup-line').select_option('2')
  p.locator('#hm-pre-matchup-target').select_option('0')
  p.locator('#hm-pre-matchup-draw').select_option('3')
  assert p.locator('.hm-matchup-table .hm-matching-mark').count()==2
  p.set_viewport_size(dict(width=390,height=844))
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  p.set_viewport_size(dict(width=1366,height=768))
  p.evaluate("deskNavigate('match')")
  p.get_by_role('button',name='Till matchen').click()
  p.locator('#match-tab-settings').click()
  p.locator('#ice-pilot-engine-choice').select_option('spatial')
  p.locator('#match-play').click()
  p.locator('#ice-pilot-play').click()
  p.locator('#ice-pilot-tab-coach').click()
  p.get_by_text('Matchning & tekningar',exact=True).click()
  assert p.locator('#hm-native-matchup-draw').input_value()=='3'
  assert p.locator('#hm-native-matchup-line').input_value()=='2'
  clock=p.evaluate('state.live.icePilot.snapshot.liveTicks')
  p.locator('#hm-native-matchup-draw').select_option('1')
  assert p.evaluate('state.live.icePilot.snapshot.liveTicks')==clock
  assert p.locator('#hm-native-matchup-draw').input_value()=='1'
  assert p.evaluate("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].matchup.draw") == 1
  assert p.evaluate("state.tacticsMatching.orders.draw") == 3
  p.get_by_text('Spelsystem vid fem mot fem',exact=True).click()
  p.get_by_role('navigation',name='Spelfas från båset').get_by_role('button',name='Vid pucktapp',exact=True).click()
  p.locator('#hm-live-phase-slot-1').click()
  p.locator('#hm-live-phase-order').select_option('cover')
  assert p.evaluate("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].players.some(p=>p.phaseRoles?.loss==='cover')")
  assert p.evaluate("state.live.icePilot.snapshot.timeline.some(e=>e.type==='phase-order'&&e.role==='cover')")
  assert p.evaluate('state.live.icePilot.snapshot.liveTicks')==clock
  assert p.evaluate('state.tacticsPhaseRoles==null')
  p.reload(wait_until='load')
  p.locator('.career-resume').click()
  p.evaluate("deskNavigate('match')")
  assert p.evaluate("state.live.icePilot.snapshot.timeline.some(e=>e.type==='phase-order'&&e.role==='cover')")
  assert not errors,errors
print('PASS: opponent-specific matching and draw transfer to Swedish 2D; live choice is saved without advancing clock.')
