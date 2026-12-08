"""Desktop smoke test through the actual premiere buttons in a disposable career."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

root = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/', wait_until='load')
    page.evaluate("""startCareerWithClub('HV71');
      for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      if(preseasonPlan())preseasonPlan().pending=false;
      state.calendar.date=calendarLaunchDate();
      globalThis.expiring=managerRoster()[0];expiring.contractYears=0;
      deskNavigate('season')""")
    checklist = page.get_by_role('region', name='Redo för seriepremiären?')
    assert checklist.is_visible()
    assert checklist.get_by_text('4 av 5 klara', exact=True).is_visible()
    action = page.get_by_role('button', name='Godkänn truppen och starta grundserien')
    assert action.is_disabled()
    checklist.get_by_role('link', name='Hantera avtalen').click()
    assert page.evaluate("location.hash==='#preseason-contracts'")
    page.get_by_role('button', name='Förhandla nytt avtal').first.click()
    assert page.evaluate("state.page==='player'&&state.selectedPlayer===expiring.id")
    page.evaluate("""expiring.contractYears=2;
      state.contractNegotiation=null;deskNavigate('season')""")
    assert checklist.get_by_text('5 av 5 klara', exact=True).is_visible()
    assert action.is_enabled()
    action.click()
    assert page.evaluate("state.season.phase") == 'regular'
    assert page.evaluate("state.round") == 1
    assert page.evaluate("careerRead(localStorage.getItem(CAREER_SAVE_KEY)).season.phase") == 'regular'
    assert not errors, errors
    print('Premiere checklist, contract link, actual launch control and stored season verified')
    browser.close()
