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
   globalThis.ownList=playerProfilePeers(managerRoster()[0], 'HV71');globalThis.ownStart=ownList.findIndex(q=>q.pos==='C'&&q!==ownList.at(-1));deskOpenPlayer(ownList[ownStart].id);""")
   tabs=p.get_by_role('navigation',name='Spelarprofilens flikar')
   expect(tabs.get_by_role('button')).to_have_count(9)
   tabs.get_by_role('button',name='Egenskaper',exact=True).click()
   p.locator('#profile-role').select_option('pp0')
   expect(p.locator('.profile-key-attribute').filter(has_text='Passningar')).to_be_visible()
   assert p.locator('.profile-workspace').evaluate('el=>el.scrollWidth<=el.clientWidth+3')
   tabs.get_by_role('button',name='Statistik',exact=True).click()
   p.locator('#profile-match-stage').select_option('regular')
   expect(p.locator('#profile-match-stage')).to_have_value('regular')
   expect(p.get_by_role('heading',name='Registrerade matcher i urvalet')).to_be_visible()
   tabs.get_by_role('button',name='Hälsa',exact=True).click()
   expect(p.get_by_role('heading',name='Medicinsk översikt')).to_be_visible()
   tabs.get_by_role('button',name='Utveckling',exact=True).click()
   expect(p.get_by_role('heading',name='Utveckling över tid')).to_be_visible()
   p.locator('#profile-development-period').select_option('30')
   expect(p.locator('#profile-development-period')).to_have_value('30')
   tabs.get_by_role('button',name='Personligt',exact=True).click()
   p.get_by_role('button',name='Lova en chans i powerplay').click()
   expect(p.get_by_text('Pågår',exact=True)).to_be_visible()
   assert p.evaluate("findPlayerAnywhere(state.selectedPlayer).profilePpPromise.status==='active'")
   tabs.get_by_role('button',name='Egenskaper',exact=True).click()
   p.get_by_role('form',name='Träna spelardrag').get_by_role('combobox').select_option('extraPass')
   p.get_by_role('button',name='Spara dragplan').click()
   expect(p.get_by_text('Tränar in Söker en extra passning',exact=True)).to_be_visible()
   tabs.get_by_role('button',name='Historik',exact=True).click()
   expect(p.get_by_role('heading',name='Registrerad historik')).to_be_visible()
   p.get_by_role('button',name='Nästa spelare').click()
   expect(p.locator('#profile-player-name')).to_contain_text(p.evaluate('ownList[ownStart+1].name'))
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
