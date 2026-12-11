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
  nav=p.locator('.tw-navigation')
  nav.get_by_role('button',name='Spelsystem',exact=True).click()
  p.locator('#hm-phase-line').select_option('1')
  p.locator('#hm-phase-pair').select_option('2')
  p.get_by_role('button',name='Utan puck',exact=True).click()
  p.locator('#hm-phase-role').select_option('cover')
  old=p.evaluate("JSON.stringify(state.tacticsPhaseRoles)")
  p.get_by_role('button',name='Öppna nästa motståndsrapport →',exact=True).click()
  p.locator('.hm-brief-bridge').wait_for()
  assert 'kan ännu inte peka ut en särskild kedja' in p.locator('.hm-brief-bridge').inner_text()
  p.get_by_role('button',name='Granska femman vid pucktapp',exact=True).click()
  assert p.locator('#hm-phase-line').input_value()=='1'
  assert p.locator('#hm-phase-pair').input_value()=='2'
  assert p.locator('#hm-phase-phase-loss').get_attribute('aria-pressed')=='true'
  assert p.evaluate("JSON.stringify(state.tacticsPhaseRoles)")==old
  p.go_back()
  assert p.locator('.hm-brief-bridge').is_visible()
  p.get_by_role('button',name='Jämför kedjor inför matchen',exact=True).click()
  assert p.locator('.hm-matchup-table').is_visible()
  p.go_back()
  p.go_back()
  assert p.locator('#hm-phase-phase-defend').get_attribute('aria-pressed')=='true'
  assert p.locator('#hm-phase-role').input_value()=='cover'
  assert p.locator('#hm-phase-line').input_value()=='1'
  assert not errors,errors
print('PASS: chosen five and phase survive a round-trip to opponent report; bridge does not change orders.')
