"""Visual smoke for the real career workspace, not a mock or a user save."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Q(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
out=Path(os.environ.get('HM_SCREENSHOTS','/tmp/hm-shell-shots'));out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Q,directory=Path(__file__).resolve().parents[1])) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(viewport={'width':1366,'height':768})
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.evaluate("startCareerWithClub('HV71');deskNavigate('home');ensureLines();ensureSpecialTeams();globalThis.before=JSON.stringify([state.calendar.date,state.money,state.lines])")
  primary=p.get_by_role('navigation',name='Spelets huvudområden')
  expect(primary.get_by_role('button')).to_have_text(['Hem','Trupp','Taktik','Rekrytering','Utveckling','Klubb','Världen'])
  def sub(group,label):
   return p.get_by_role('navigation',name=group,exact=True).get_by_role('button',name=label,exact=True)
  def main(label):
   primary.get_by_role('button',name=label,exact=True).click()
  sub('Hem','Inkorg').click()
  p.get_by_role('button',name='Tillbaka i navigationen',exact=True).click()
  expect(sub('Hem','Översikt')).to_have_attribute('aria-current','page')
  p.get_by_role('button',name='Framåt i navigationen',exact=True).click()
  expect(sub('Hem','Inkorg')).to_have_attribute('aria-current','page')
  p.go_back();expect(sub('Hem','Översikt')).to_have_attribute('aria-current','page')
  p.go_forward();expect(sub('Hem','Inkorg')).to_have_attribute('aria-current','page')
  main('Trupp');sub('Trupp','Omklädningsrum').click()
  strip=p.locator('#hm-workspace-strip')
  offset=strip.bounding_box()['y']
  p.locator('#content').evaluate("el=>el.scrollTop=500")
  assert p.locator('#content').evaluate("el=>el.scrollTop")>50
  assert abs(strip.bounding_box()['y']-offset)<1
  assert strip.locator('.entity-search').count()==1
  assert p.locator('.entity-search').count()==1

  expect(sub('Trupp','Omklädningsrum')).to_have_attribute('aria-current','page')
  main('Taktik');sub('Taktik','Motstånd').click()
  expect(sub('Taktik','Motstånd')).to_have_attribute('aria-current','page')
  p.keyboard.press('Control+k');p.locator('#desk-search-input').fill('powerplay')
  p.locator('.desk-destinations button').filter(has_text='Powerplay (PP)').click()
  assert p.evaluate("specialUI.unit")=='pp1'
  assert p.evaluate("before===JSON.stringify([state.calendar.date,state.money,state.lines])")
  for w,h in [(1366,768),(1920,1080),(2560,1440),(3440,1440),(3840,2160),(390,844)]:
   p.set_viewport_size(dict(width=w,height=h))
   for name,arg in [('home',"'home'"),('squad',"'squad'"),('search',"'transfers','search'"),('finance',"'finance'"),('tactics',"'tactics'"),('table',"'table'"),('inbox',"'inbox'")]:
    p.evaluate(f"deskNavigate({arg})")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),(w,name,'page overflow')
    assert p.locator('.desk-subnav').count()==1,(w,name,'secondary navigation count')
    if w>=1366: assert p.locator('.desk-subnav').evaluate('el=>el.scrollWidth<=el.clientWidth+2'),(w,name,'submenu clipped')
    p.screenshot(path=out/f'{w}-{name}.png',animations='disabled')
   print(w,h,'management surfaces fit',flush=True)
  assert not errors,errors
