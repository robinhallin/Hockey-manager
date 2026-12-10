"""Career navigation: direct actions, exact saved bookmarks, and narrow layouts."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

root=Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root)) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as browser:
  page=browser.new_page(viewport={'width':1366,'height':768})
  errors=[]
  page.on('pageerror',lambda e: errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/',wait_until='load')
  page.evaluate("startCareerWithClub('HV71');deskNavigate('home')")
  actions=page.get_by_role('group',name='Arbetsytans åtgärder')
  pin=page.get_by_role('button',name='Fäst vy')
  bookmarks=page.get_by_role('navigation',name='Fästa vyer')
  expect(actions.get_by_role('button',name='Dagens beslut')).to_be_visible()
  actions.get_by_role('button',name='Dagens program').click()
  assert page.evaluate('state.page')=='calendar'
  page.go_back()
  assert page.evaluate('state.page')=='home'
  page.locator('#hm-main-recruitment').click()
  actions.get_by_role('button',name='Truppplanering').click()
  assert page.evaluate('state.recruitment.tab')=='needs'
  pin.focus()
  page.keyboard.press('Enter')
  expect(pin).to_be_focused()
  expect(pin).to_have_attribute('aria-pressed','true')
  expect(bookmarks.get_by_role('button',name='Truppplanering')).to_have_attribute('aria-current','page')
  page.locator('#hm-main-squad').click()
  actions.get_by_role('button',name='Utgående kontrakt').click()
  assert page.evaluate("state.page+':'+squadUI.tab+':'+squadUI.status")=='squad:contracts:expiring'
  pin.click()
  shortcut=bookmarks.get_by_role('button',name='Truppplanering')
  shortcut.focus()
  page.keyboard.press('ArrowRight')
  expect(bookmarks.get_by_role('button',name='Utgående kontrakt')).to_be_focused()
  shortcut.click()
  assert page.evaluate("state.page+':'+state.recruitment.tab")=='transfers:needs'
  page.go_back()
  assert page.evaluate("state.page+':'+squadUI.tab")=='squad:contracts'
  page.evaluate('save()')
  page.reload(wait_until='load')
  page.locator('.career-resume').click()
  expect(bookmarks.get_by_role('button',name='Truppplanering')).to_be_visible()
  for width in [1920,1366,1060,880,390]:
   page.set_viewport_size({'width':width,'height':844})
   assert actions.evaluate('el=>el.scrollWidth<=el.clientWidth+2'),width
   assert bookmarks.evaluate('el=>el.scrollWidth<=el.clientWidth+2'),width
   assert page.locator('.game-content').evaluate('el=>el.scrollWidth<=el.clientWidth+2'),width
  page.locator('#mobileMenu').click()
  page.locator('#hm-main-lines').click()
  assert page.evaluate('state.page')=='lines'
  expect(actions.get_by_role('button',name='Lagorder')).to_be_visible()
  bookmarks.get_by_role('button',name='Truppplanering').click()
  pin.click()
  expect(bookmarks.get_by_role('button',name='Truppplanering')).to_have_count(0)
  assert not errors,errors
  print('Career design: context actions, exact bookmarks, keyboard, Back, reload, and five viewport sizes')
