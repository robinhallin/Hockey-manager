"""Exercise saved roster columns, the shared action menu and guarded shortcuts."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
class Q(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
out=Path(os.environ.get('HM_SCREENSHOTS','/tmp/hm-usability-shots'));out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Q,directory=Path(__file__).resolve().parents[1])) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(viewport={'width':1366,'height':768})
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.evaluate("startCareerWithClub('HV71');ensureLines();ensureSpecialTeams();deskNavigate('squad');globalThis.before=JSON.stringify([state.calendar.date,state.money,state.lines])")
  table=p.locator('#squad-table-scroll')
  table.get_by_role('button',name='Ålder',exact=False).click()
  p.get_by_text('Kolumner & sparad vy',exact=True).click()
  p.get_by_label('Moral',exact=True).uncheck()
  p.get_by_role('button',name='Spara vy',exact=True).click()
  expect(table.get_by_role('columnheader',name='Moral',exact=False)).to_have_count(0)
  assert p.evaluate("squadPreferredViews.status.sort")== 'age'
  assert p.evaluate("squadReadPreferredViews().status.columns.includes('moral')===false")
  first=table.locator('tbody tr[data-squad-player]').first
  first.click(button='right')
  actions=p.locator('#hm-squad-player-menu')
  expect(actions.locator('summary')).to_be_focused()
  expect(actions.get_by_role('button',name='Spelarprofil',exact=True)).to_be_visible()
  p.screenshot(path=out/'1366-roster-actions.png',animations='disabled')
  actions.get_by_role('button',name='Spelarprofil',exact=True).click()
  expect(p.locator('.profile-identity')).to_be_visible()
  # Consecutive arrows must work even after the profile's step button takes focus.
  initial=p.evaluate('state.selectedPlayer')
  p.locator('#hm-profile-jump-contract').click()
  p.keyboard.press('ArrowRight')
  assert p.evaluate('state.selectedPlayer')==initial
  p.locator('#content').focus()
  p.keyboard.press('ArrowRight')
  second=p.evaluate('state.selectedPlayer')
  assert second!=initial
  expect(p.locator('#profile-next')).to_be_focused()
  p.keyboard.press('ArrowRight')
  third=p.evaluate('state.selectedPlayer')
  assert third not in (initial,second)
  p.keyboard.press('ArrowLeft')
  assert p.evaluate('state.selectedPlayer')==second
  expect(p.locator('#profile-prev')).to_be_focused()
  expect(p.locator('#hm-profile-jump-contract')).to_have_attribute('aria-current','page')
  p.locator('#content').focus();p.keyboard.press('Alt+ArrowLeft')
  expect(table).to_be_visible()
  assert p.evaluate("squadUI.sort")=='age'
  expect(table.get_by_role('columnheader',name='Moral',exact=False)).to_have_count(0)
  p.locator('#content').focus();p.keyboard.press('Alt+ArrowRight')
  expect(p.locator('.profile-identity')).to_be_visible()
  p.locator('#content').focus();p.keyboard.press('Alt+ArrowLeft')
  expect(table).to_be_visible()
  # Isolate the keyboard routing, without advancing this disposable career.
  p.evaluate("""globalThis.advances=0;document.getElementById('continueGame').addEventListener('click',e=>{advances++;e.stopImmediatePropagation()},true)""")
  p.locator('#hm-squad-search').focus();p.keyboard.press('Space')
  assert p.evaluate('advances')==0
  p.locator('#content').focus();p.keyboard.press('Space')
  assert p.evaluate('advances')==1
  assert p.evaluate("before===JSON.stringify([state.calendar.date,state.money,state.lines])")
  p.set_viewport_size(dict(width=390,height=844))
  p.get_by_text('Kolumner & sparad vy',exact=True).click()
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  p.screenshot(path=out/'390-roster-columns.png',animations='disabled')
  p.set_viewport_size(dict(width=1366,height=768))
  p.evaluate("deskNavigate('transfers','search');setRecruitFilter('maxAge',32);recruitmentSort('age')")
  scout=p.locator('.rd-scroll[data-rd-scroll=players]')
  prospect=scout.locator('tbody tr[data-recruit-id]').nth(7)
  pid=prospect.get_attribute('data-recruit-id')
  prospect.click(button='right')
  expect(p.locator('.recruitment-desk .rd-inspector .rd-profile')).to_be_focused()
  scout.evaluate("el=>el.scrollTop=150")
  scroll=scout.evaluate("el=>el.scrollTop")
  assert scroll>0
  p.locator('.recruitment-desk .rd-inspector .rd-profile').click()
  expect(p.locator('.profile-identity')).to_be_visible()
  p.locator('.profile-identity .profile-club a').click()
  assert p.evaluate("state.page")=='clubDetail'
  p.go_back();expect(p.locator('.profile-identity')).to_be_visible()
  p.go_back();expect(scout).to_be_visible()
  assert p.evaluate("[recruitFilters().maxAge,recruitHub.sort,String(recruitHub.player)]")==[32,'age',pid]
  assert abs(scout.evaluate("el=>el.scrollTop")-scroll)<2
  assert not errors,errors
  print('Saved columns, roster context action, exact Back/Forward and guarded Space passed')
