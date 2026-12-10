"""Verify the six classic workspace templates with actual game views."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Q(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
out=Path(os.environ.get('HM_SCREENSHOTS','/tmp/hm-template-shots'));out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Q,directory=Path(__file__).resolve().parents[1])) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(viewport={'width':1366,'height':768})
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.evaluate("startCareerWithClub('HV71');ensureLines();ensureSpecialTeams();globalThis.myId=managerRoster()[0].id;globalThis.before=JSON.stringify([state.calendar.date,state.money,state.lines])")
  views=[
   ('overview',"deskNavigate('home')",'.ov-grid'),
   ('database',"deskNavigate('transfers','search')",'.rd-main'),
   ('profile',"deskOpenPlayer(myId);playerProfileJump('overview')",'.profile-overview-template'),
   ('inbox',"deskNavigate('inbox')",'.inbox-layout'),
   ('tactics',"deskNavigate('lines');tacticsTab('pp')",'.tw-builder')]
  for w,h in [(1366,768),(1920,1080),(3440,1440),(390,844)]:
   p.set_viewport_size(dict(width=w,height=h))
   for name,action,surface in views:
    p.evaluate(action)
    page=p.locator(f'.desk-page[data-template={name}]')
    expect(page.locator(surface)).to_be_visible()
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),(w,name)
    tracks=page.locator(surface).evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').filter(x=>x.endsWith('px')).length")
    if w>=1920: assert tracks==({'overview':3,'database':2,'profile':3,'inbox':2,'tactics':3}[name]),(name,tracks)
    p.screenshot(path=out/f'{w}-{name}.png',animations='disabled')
   print(w,h,'management templates fit',flush=True)
  assert p.evaluate("before===JSON.stringify([state.calendar.date,state.money,state.lines])")
  for engine in ['classic','spatial']:
   p.set_viewport_size(dict(width=1366,height=768))
   p.evaluate(f"""startCareerWithClub('HV71');preseasonConfigure('balanced','manager','rotation','manager','assistant');
     IceCareer.chooseEngine('{engine}');state.calendar.date=calendarTarget();calendarContinue()""")
   expect(p.locator('.desk-page[data-template=match] .hm-arena')).to_be_visible()
   if engine=='spatial':
    assert p.evaluate("async()=>await IceCareer.makeDraft()")
    expect(p.locator('#ice-pilot-root')).to_be_visible()
   p.screenshot(path=out/f'1366-match-{engine}.png',animations='disabled')
   p.set_viewport_size(dict(width=390,height=844))
   assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),engine
   p.screenshot(path=out/f'390-match-{engine}.png',animations='disabled')
  assert not errors,errors
  print('All six templates open from actual career routes')
