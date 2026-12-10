"""Follow a recorded match report into a player profile, then Back and Forward."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Q(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Q,directory=Path(__file__).resolve().parents[1])) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(viewport={'width':1366,'height':768})
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  assert p.evaluate("""async()=>{
    startCareerWithClub('HV71');preseasonConfigure('balanced','manager','rotation','manager','assistant');
    await IceCareer.chooseEngine('spatial');state.calendar.date=calendarTarget();calendarContinue();
    if(!await IceCareer.makeDraft())return false;
    for(const entry of state.live.icePilot.roundPlan){entry.fixture.periodSeconds=45;entry.fixture.overtimeSeconds=10}
    return await IceCareer.fast()
  }""")
  p.wait_for_function("state.analysis.matches.some(x=>x.finished)",timeout=60000)
  report=p.evaluate("state.analysis.matches.find(x=>x.finished).id")
  p.evaluate("id=>matchesOpenReport(id)",report)
  primary=p.locator('#hm-main-lines')
  expect(primary).to_have_attribute('aria-current','page')
  secondary=p.get_by_role('navigation',name='Taktik',exact=True).get_by_role('button',name='Matchrapporter',exact=True)
  expect(secondary).to_have_attribute('aria-current','page')
  p.locator('.mw-analysis a[data-player-id]').first.click()
  expect(p.locator('.profile-identity')).to_be_visible()
  expect(primary).to_have_attribute('aria-current','page')
  expect(secondary).to_have_attribute('aria-current','page')
  p.go_back();expect(p.locator('.mw-analysis')).to_be_visible()
  assert p.evaluate("state.analysis.selected")==report
  p.go_forward();expect(p.locator('.profile-identity')).to_be_visible()
  expect(primary).to_have_attribute('aria-current','page')
  expect(secondary).to_have_attribute('aria-current','page')
  print('Recorded match report keeps Taktik selected across profile, Back and Forward')
