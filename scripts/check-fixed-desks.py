"""Desktop work areas keep navigation stable and scroll their actual contents."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass

def stationary(page, scroller, anchors):
 def positions():
  return [round(page.locator(s).first.bounding_box()['y'],1) for s in anchors]
 scroller.focus()
 start=positions()
 page.keyboard.press('End')
 page.wait_for_function("(id)=>{const e=document.querySelector(id);return e.scrollTop>0 && e.scrollHeight-e.clientHeight-e.scrollTop<4}",arg=scroller.evaluate("e=>e.id?'#'+e.id:'.rd-scroll'"))
 assert positions()==start,(start,positions())
 assert page.evaluate("document.getElementById('content').scrollTop===0 && window.scrollY===0")
 return scroller.evaluate('e=>e.scrollTop')

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=ROOT)) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(); p.set_default_timeout(12000)
  err=[];p.on('pageerror',lambda e:err.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.evaluate(r"""startCareerWithClub('HV71');
   globalThis.ownProfile=managerRoster()[0].id;
   state.training.messages=Array.from({length:42},(_,i)=>({id:9000+i,category:'Test',date:state.calendar.date,title:'Testmeddelande '+i,body:Array.from({length:32},(_,n)=>'Läsrad '+n+' om lagets arbete och nästa match.').join('\n'),read:false,playerId:ownProfile}));""")
  screenshots=os.environ.get('HM_SCREENSHOTS')
  def capture(name):
   if screenshots:
    dst=Path(screenshots);dst.mkdir(parents=True,exist_ok=True)
    p.screenshot(path=dst/f'{p.viewport_size["width"]}-{name}.png',animations='disabled')
  # Also test the game's large-text mode at the smaller desktop size.
  for width,height,density in [(1366,768,'large'),(1920,1080,'standard')]:
   p.set_viewport_size(dict(width=width,height=height))
   p.evaluate("(d)=>{hmNavigationSet('density',d);deskNavigate('squad','status')}",density)
   table=p.locator('#squad-table-scroll')
   stationary(p,table,['.season-info','#continueGame','.sw-filters','.sw-table-wrap thead th'])
   last=table.locator('tbody tr[data-squad-player]').last
   last.click(button='right')
   chosen=last.get_attribute('data-squad-player')
   saved_top=table.evaluate('e=>e.scrollTop')
   p.locator('#hm-squad-player-menu').get_by_role('button',name='Spelarprofil',exact=True).click()
   p.go_back();expect(table).to_be_visible()
   assert str(p.evaluate('squadUI.player'))==chosen
   assert abs(table.evaluate('e=>e.scrollTop')-saved_top)<2
   capture("trupp")
   # A physical wheel scroll changes only the candidate list.
   p.evaluate("deskNavigate('transfers','search');setRecruitFilter('maxAge',32);recruitmentSort('age')")
   scout=p.locator('.rd-scroll')
   before=p.locator('.rd-filters').bounding_box()['y']
   scout.hover();p.mouse.wheel(0,320)
   p.wait_for_function("document.querySelector('.rd-scroll').scrollTop>0")
   assert p.locator('.rd-filters').bounding_box()['y']==before
   stationary(p,scout,['.season-info','#continueGame','.rd-filters','.rd-table thead'])
   target=scout.locator('tbody tr[data-recruit-id]').last
   pid=target.get_attribute('data-recruit-id');target.click(button='right')
   pos=scout.evaluate('e=>e.scrollTop')
   p.locator('.recruitment-desk .rd-inspector .rd-profile').click()
   expect(p.locator('.profile-identity')).to_be_visible()
   p.go_back();expect(scout).to_be_visible()
   assert abs(scout.evaluate('e=>e.scrollTop')-pos)<2
   assert p.evaluate("[recruitFilters().maxAge,recruitHub.sort,String(recruitHub.player)]")==[32,'age',pid]
   capture("rekrytering")
   p.evaluate("deskNavigate('inbox');inboxFilter('all')")
   messages=p.locator('#inbox-message-list');letter=p.locator('#inbox-letter')
   stationary(p,messages,['.season-info','#continueGame','.inbox-filters','#inbox-letter header'])
   messages.get_by_role('button',name='Testmeddelande 41',exact=False).click()
   left=messages.evaluate('e=>e.scrollTop'); assert left>0
   stationary(p,letter,['.season-info','#continueGame','.inbox-filters','#inbox-letter header'])
   assert messages.evaluate('e=>e.scrollTop')==left
   # Open a profile link in the sticky letter title and verify both positions.
   right=letter.evaluate('e=>e.scrollTop')
   letter.locator('header a[data-player-id]').click()
   expect(p.locator('.profile-identity')).to_be_visible()
   p.go_back();expect(letter).to_be_visible()
   assert abs(messages.evaluate('e=>e.scrollTop')-left)<2
   assert abs(letter.evaluate('e=>e.scrollTop')-right)<2
   capture("inkorg")
   # Keyboard and independent mouse scroll leave the desktop shell in view.
   assert p.evaluate("document.getElementById('content').scrollHeight<=document.getElementById('content').clientHeight+2")
  p.set_viewport_size(dict(width=390,height=844))
  p.evaluate("deskNavigate('inbox');inboxFilter('all')")
  expect(p.locator('#inbox-message-list')).to_be_visible()
  p.locator('.inbox-item').first.click()
  expect(p.get_by_role('button',name='Till meddelandelistan',exact=False)).to_be_visible()
  p.set_viewport_size(dict(width=1440,height=1000))
  p.evaluate("clubhouseGo('office')")
  nav=p.get_by_role('navigation',name='Spelets huvudnavigation',exact=True)
  nav.get_by_role('button',name='Truppen',exact=True).click()
  p.locator('#room-station-locker-team').click()
  expect(p.locator('.rw-content .sw-work')).to_have_count(0)
  current=p.evaluate("managerRoster()[0].name")
  p.locator('.rw-content').get_by_role('searchbox').fill(current)
  p.locator('.rw-content').get_by_role('button',name='Sök',exact=True).click()
  p.locator('#squad-table-scroll tbody button.sw-player-name').first.click()
  p.get_by_role('button',name='Öppna spelarprofil',exact=False).click()
  expect(p.locator('.profile-identity')).to_be_visible()
  p.get_by_role('button',name='Till arbetet',exact=True).click()
  assert p.evaluate("state.page==='squad'&&squadUI.query") == current
  assert not err,err
print('Fixed squad, scouting and independent inbox scrolling at 1366/1920; filters, Back and mobile preserved.')
