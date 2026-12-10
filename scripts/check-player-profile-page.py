"""Profile shell in a real browser: tabs, squad paging and access boundaries."""
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Q(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Q,directory=Path(__file__).resolve().parents[1])) as srv,sync_playwright() as pw:
 Thread(target=srv.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  for width in (1366,390):
   p=b.new_page(viewport={'width':width,'height':844})
   errors=[]
   p.on('pageerror',lambda e: errors.append(str(e)))
   p.goto(f'http://127.0.0.1:{srv.server_port}/')
   p.evaluate("""startCareerWithClub('HV71');deskNavigate('squad');
   globalThis.ownList=playerProfilePeers(managerRoster()[0], 'HV71');deskOpenPlayer(ownList[0].id);""")
   tabs=p.get_by_role('navigation',name='Spelarprofilens flikar')
   expect(tabs.get_by_role('button')).to_have_count(9)
   tabs.get_by_role('button',name='Historik',exact=True).click()
   expect(p.get_by_role('heading',name='Registrerad historik')).to_be_visible()
   p.get_by_role('button',name='Nästa spelare').click()
   expect(p.locator('#profile-player-name')).to_contain_text(p.evaluate('ownList[1].name'))
   expect(tabs.get_by_role('button',name='Historik',exact=True)).to_have_attribute('aria-current','page')
   assert p.locator('.profile-workspace').evaluate('el=>el.scrollWidth<=el.clientWidth+3')
   p.go_back()
   assert p.evaluate('state.page')=='squad'
   p.evaluate("""globalThis.foe=Object.keys(state.clubRosters).find(c=>c!==managerClub());
   globalThis.foeList=playerProfilePeers(state.clubRosters[foe][0],foe);deskOpenPlayer(foeList[0].id);""")
   tabs.get_by_role('button',name='Hälsa',exact=True).click()
   expect(p.locator('#profile-pane')).to_contain_text('inte tillgängliga')
   expect(p.locator('.profile-private')).to_have_count(0)
   p.get_by_role('button',name='Nästa spelare').click()
   expect(p.locator('#profile-player-name')).to_contain_text(p.evaluate('foeList[1].name'))
   assert p.evaluate('state.page')=='marketPlayer'
   assert not errors,errors
   p.close()
