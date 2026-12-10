"""Preserve an older device-only medical preference under its new area."""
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
  p.evaluate("localStorage.setItem(HM_NAV_KEY,JSON.stringify({density:'large',landings:{training:'medical'}}))")
  p.reload()
  p.evaluate("startCareerWithClub('HV71');deskNavigate('settings')")
  expect(p.locator('#hm-landing-squad')).to_have_value('medical')
  expect(p.locator('#hm-landing-training')).to_have_value('default')
  expect(p.locator('#hm-density')).to_have_value('large')
  p.locator('#hm-main-squad').click()
  expect(p.locator('#hm-main-squad')).to_have_attribute('aria-current','page')
  assert p.evaluate("state.page")=='medical'
  p.locator('#hm-main-training').click()
  expect(p.locator('#hm-main-training')).to_have_attribute('aria-current','page')
  assert p.evaluate("state.page")=='training'
  print('Legacy medical shortcut migrates without changing density or career data')
