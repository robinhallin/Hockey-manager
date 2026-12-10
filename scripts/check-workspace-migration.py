"""Audit the classic career's real management routes after the heading migration."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
class Q(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
out=Path(os.environ.get('HM_SCREENSHOTS','/tmp/hm-migration-shots'));out.mkdir(parents=True,exist_ok=True)
views={
 'home':"deskNavigate('home')",'calendar':"deskNavigate('calendar')",'inbox':"deskNavigate('inbox')",
 'tasks':"managerOpenAgenda()",'squad':"deskNavigate('squad')",'contracts':"deskNavigate('squad','contracts')",
 'profile':"deskOpenPlayer(managerRoster()[0].id)",'locker':"deskNavigate('locker')",'medical':"deskNavigate('medical')",
 'lines':"deskNavigate('tactics')",'powerplay':"deskNavigate('lines');tacticsTab('pp')",'boxplay':"deskNavigate('lines');tacticsTab('pk')",
 'opponents':"deskNavigate('opponents')",'schedule':"deskNavigate('schedule')",'match-reports':"deskNavigate('statistics')",
 'scout-overview':"deskNavigate('transfers','overview')",'scout-plan':"deskNavigate('transfers','needs')",'scout-database':"deskNavigate('transfers','search')",
 'scout-assignments':"deskNavigate('transfers','missions')",'scout-shortlist':"deskNavigate('transfers','shortlist')",
 'negotiations':"deskNavigate('transfers','deals')",'loans':"deskNavigate('transfers','loans')",'transfers':"deskNavigate('transfers','history')",
 'training':"deskNavigate('training')",'junior':"deskNavigate('juniors')",'finance':"deskNavigate('finance')",'board':"deskNavigate('board')",
 'staff':"deskNavigate('staff')",'staff-review':"deskNavigate('staffReview')",'world':"deskNavigate('world')",
 'leagues':"deskNavigate('leagues')",'table':"deskNavigate('table')",'league-stats':"deskNavigate('leagueStats')",
 'club-profile':"openClubContext('Frölunda HC')",'international':"deskNavigate('international')",'draft':"deskNavigate('nhl')",
 'season':"deskNavigate('season')",'manager':"deskNavigate('manager')",'settings':"deskNavigate('settings')"}
with ThreadingHTTPServer(('127.0.0.1',0),partial(Q,directory=Path(__file__).resolve().parents[1])) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(viewport={'width':1366,'height':768})
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.evaluate("startCareerWithClub('HV71');ensureLines();ensureSpecialTeams();globalThis.before=JSON.stringify([state.calendar.date,state.money,state.lines])")
  for w,h in [(1366,768),(1920,1080),(2560,1440),(3440,1440),(3840,2160),(390,844)]:
   p.set_viewport_size(dict(width=w,height=h))
   for name,action in views.items():
    p.evaluate(action)
    frame=p.locator('#content .desk-page[data-template]')
    assert frame.count()==1,(w,name,'missing template')
    headings=[h for h in p.locator('#content h1, #content h2').all() if h.is_visible()]
    assert headings and headings[0].inner_text().strip(),(w,name,'missing accessible heading')
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),(w,name,'document overflow')
    assert p.locator('#hm-workspace-strip .desk-subnav').count()==1,(w,name)
    assert p.locator('.entity-search').count()==1,(w,name)
    nav=p.locator('#hm-workspace-strip .desk-subnav')
    if w>=1366:
     assert nav.evaluate('el=>el.scrollWidth<=el.clientWidth+2'),(w,name,'clipped desktop submenu')
    if name=='opponents':
     crest=p.locator('.rival-identity .career-badge')
     assert crest.bounding_box()['width']<=54,(w,name,'oversized opponent badge')
    if name=='calendar' and w>=1920:
     assert p.locator('.cal-journal').bounding_box()['width']>=w*.88,(w,name,'calendar too narrow')
    p.screenshot(path=out/f'{w}-{name}.jpg',type='jpeg',quality=78,animations='disabled')
   print(w,h,len(views),'reachable management routes',flush=True)
  assert p.evaluate("before===JSON.stringify([state.calendar.date,state.money,state.lines])")
  assert not errors,errors
