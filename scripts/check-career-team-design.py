"""Squad and tactics: a profile opens exactly the existing lineup assignment."""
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
  p=b.new_page(viewport={'width':1366,'height':768})
  errs=[]
  p.on('pageerror',lambda e: errs.append(str(e)))
  p.goto(f'http://127.0.0.1:{srv.server_port}/')
  p.evaluate("""startCareerWithClub('HV71');deskNavigate('lines');deskNavigate('squad');
  globalThis.id=state.lines.forwards[1];ensureSpecialTeams();state.specialTeams.pk2[2]=id;
  globalThis.before=JSON.stringify([state.lines,state.specialTeams]);""")
  player=p.locator('#squad-table-scroll tbody').get_by_role('button',name=p.evaluate('playerById(id).name'),exact=True)
  player.click()
  p.get_by_role('button',name='Öppna spelarprofil',exact=False).click()
  roles=p.get_by_role('region',name='Spelarens matchroller')
  expect(roles.get_by_role('button',name='Kedja 1 · C')).to_be_visible()
  roles.locator('#hm-player-unit-pk2-2').click()
  assert p.evaluate("state.page+':'+lineupWorkspace+':'+specialUI.unit+':'+specialUI.slot")=='lines:special:pk2:2'
  assert p.evaluate('JSON.stringify([state.lines,state.specialTeams])===before')
  p.go_back()
  assert p.evaluate('state.page')=='player'
  expect(roles).to_be_visible()
  p.set_viewport_size({'width':390,'height':844})
  assert roles.evaluate('el=>el.scrollWidth<=el.clientWidth+2')
  roles.locator('#hm-player-unit-pk2-2').click()
  p.get_by_role('button',name='Fäst vy',exact=True).click()
  marks=p.get_by_role('navigation',name='Fästa vyer')
  expect(marks.get_by_role('button',name='Boxplay 2')).to_be_visible()
  p.get_by_role('navigation',name='Taktikarbetsyta').get_by_role('button',name='Matchplan',exact=True).click()
  assert p.evaluate('lineupWorkspace')=='blueprint'
  marks.get_by_role('button',name='Boxplay 2').click()
  assert p.evaluate("lineupWorkspace==='special' && specialUI.unit==='pk2'")
  p.set_viewport_size({'width':1366,'height':768})
  p.evaluate("""globalThis.injured=managerRoster().find(q=>q.pos==='B');
  injured.health.injury={type:'contusion',name:'Testskada',remaining:3};injured.health.clearance='rest';
  injured.happiness=55;deskNavigate('squad','status');""")
  p.locator('#hm-squad-unavailable').click()
  expect(p.locator('#hm-squad-status')).to_have_value('unavailable')
  expect(p.locator('#hm-squad-status')).to_be_focused()
  assert p.evaluate("squadRows().every(({p})=>!medicalReady(p)) && squadRows().some(({p})=>p===injured)")
  p.locator('#hm-section-locker').click()
  p.locator('#hm-locker-concerns').click()
  expect(p.locator('#locker-search')).to_be_focused()
  assert p.evaluate("lockerUI.filter==='concerns' && lockerRows().some(({p})=>p===injured)")
  assert not errs,errs
  print('Profile opens exact BP2 slot without changes; Back, bookmarks and mobile passed')
