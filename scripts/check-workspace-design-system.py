"""Visually verify shared CSS values and saved density, without changing a real career."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
class Q(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
out=Path(os.environ.get('HM_SCREENSHOTS','/tmp/hm-system-shots'));out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Q,directory=Path(__file__).resolve().parents[1])) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(viewport={'width':1366,'height':768})
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.evaluate("startCareerWithClub('HV71');ensureLines();ensureSpecialTeams();flushInterfaceSave()")
  def chrome():
   return p.evaluate("""()=>{const shell=document.querySelector('.game-shell'),css=getComputedStyle(shell);
    return [getComputedStyle(document.getElementById('continueGame')).backgroundColor,
    css.getPropertyValue('--hm-success'),css.getPropertyValue('--hm-warning'),css.getPropertyValue('--hm-danger'),
    getComputedStyle(document.getElementById('content')).backgroundColor]}""")
  hv=chrome()
  p.evaluate("deskNavigate('transfers','search')")
  assert chrome()==hv
  for size in ['compact','standard','large']:
   p.locator('.settings-item').click()
   p.get_by_label('Informationsmängd',exact=True).select_option(size)
   p.locator('#hm-main-squad').click()
   font=p.locator('.sw-table-wrap tbody td').first.evaluate('el=>getComputedStyle(el).fontSize')
   assert font=={'compact':'12px','standard':'13px','large':'15px'}[size],(size,font)
   p.screenshot(path=out/f'hv71-{size}.png',animations='disabled')
  p.reload()
  assert p.evaluate("document.documentElement.dataset.hmDensity")=='large'
  p.evaluate("startCareerWithClub('Frölunda HC');deskNavigate('finance')")
  f=chrome()
  assert f[0]!=hv[0] and f[1:]==hv[1:],(hv,f)
  p.screenshot(path=out/'frolunda-finance.png',animations='disabled')
  for width,height in [(390,844),(1920,1080),(3440,1440)]:
   p.set_viewport_size(dict(width=width,height=height))
   p.evaluate("deskNavigate('transfers','search')")
   assert chrome()==f
   assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
   p.screenshot(path=out/f'frolunda-search-{width}.png',animations='disabled')
  assert not errors,errors
  print('Shared surfaces, club identity and persistent compact / standard / large table text passed')
