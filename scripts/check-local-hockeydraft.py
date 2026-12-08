"""Browser smoke test of two local coaches, real simulation, and career isolation."""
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
    p = browser.new_page(viewport={'width':1366,'height':768})
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(f'http://127.0.0.1:{server.server_port}/',wait_until='load')
    p.get_by_role('link',name='Hockeydraft',exact=False).click()
    p.evaluate("localStorage.setItem('hockey_manager_alpha02','keep active');localStorage.setItem('hockey_manager_previous_career','keep previous')")
    p.get_by_label('Hemmalag').fill('Guld')
    p.get_by_label('Bortalag').fill('Blå')
    p.get_by_role('button',name='Starta draft').click()
    assert p.locator('#draft-step').inner_text()=='Guld väljer center'
    for i in range(22):
        offer=p.get_by_role('group',name='Tillgängliga spelare').get_by_role('button').first
        if i%2==0:
            offer.focus()
            offer.press('Enter')
        else:
            offer.click()
    assert p.locator('#draft-step').inner_text()=='Redo för nedsläpp'
    assert p.get_by_text('11/11 spelare',exact=True).count()==2
    p.get_by_label('Spelsätt för Guld',exact=True).select_option('press')
    p.get_by_label('Spelsätt för Blå',exact=True).select_option('protect')
    p.get_by_role('button',name='Spela matchen').click()
    match=p.get_by_role('region',name='Matchprotokoll')
    match.get_by_role('heading',name='vinner',exact=False).wait_for(timeout=20000)
    assert match.get_by_role('row',name='Skott',exact=False).is_visible()
    p.set_viewport_size({'width':390,'height':844})
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
    assert p.evaluate("localStorage.getItem('hockey_manager_alpha02')")=='keep active'
    assert p.evaluate("localStorage.getItem('hockey_manager_previous_career')")=='keep previous'
    assert not errors,errors
    print('22 local picks by mouse and keyboard, actual match report, mobile layout and untouched career storage')
    browser.close()
