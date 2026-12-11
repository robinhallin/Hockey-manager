"""Test the bounded classic workspace across major and nested views."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
class Q(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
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
groups=[
 ("squad","deskNavigate('squad')","Object.keys(SQUAD_VIEWS)","squadSet('tab',value)"),
 ("inbox","deskNavigate('inbox')","['all','unread','decisions','recommendations','reports','agenda']","inboxFilter(value)"),
 ("tactics","deskNavigate('lines')","Array.from(document.querySelectorAll('.tw-navigation button[id^=tw-tab-]'),el=>el.id.slice(7))","tacticsTab(value)"),
 ("recruitment","deskNavigate('transfers','overview')","[...DESK_RECRUIT_TABS,...DESK_RECRUIT_MORE].map(t=>t[0])","deskNavigate('transfers',value)"),
 ("profile","deskOpenPlayer(managerRoster()[0].id)","PROFILE_PANELS.map(t=>t[0])","playerProfileJump(value)"),
 ("external","deskOpenPlayer(state.clubRosters['Frölunda HC'][0].id,true)","PROFILE_PANELS.map(t=>t[0])","playerProfileJump(value)"),
 ("finance","deskNavigate('finance')","['budget','cashflow','policy','ledger']","clubWorkspaceSet('finance',value)"),
 ("staff","deskNavigate('staff')","['team','candidates']","clubWorkspaceSet('staff',value)"),
 ("manager","deskNavigate('manager')","['profile','jobs','history']","clubWorkspaceSet('manager',value)"),
 ("locker","deskNavigate('locker')","['situation','promises','leadership','relationships','history']","lockerSet('tab',value)"),
 ("leagues","deskNavigate('leagues')","['clubs','playoffs','history']","leagueWorkspaceTab(value)"),
 ("training","deskNavigate('training')","['players','history']","developmentSet('tab',value)"),
 ("juniors","deskNavigate('juniors')","['players','lineup','calendar','league','history']","developmentSet('juniorTab',value)"),
 ("international","deskNavigate('international')","['club','nation','tournament','history']","worldDeskSet('international',value)"),
 ("nhl","deskNavigate('nhl')","['club','board','results','rights','contracts','leagues']","nhlSetFilter('tab',value)"),
 ("calendar","deskNavigate('calendar')","['calendar','fixtures']","matchesSet('calendar',value)"),
 ("league-statistics","deskNavigate('leagueStats')","['points','goals','assists','goalies','shots','pim']","setLeagueStats('view',value)"),
 ("match-analysis","deskNavigate('statistics')","['overview','shots','replays','events','units','trends','players']","matchesSet('analysis',value)")
]
with ThreadingHTTPServer(('127.0.0.1',0),partial(Q,directory=Path(__file__).resolve().parents[1])) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(viewport={'width':1366,'height':768})
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.evaluate("startCareerWithClub('HV71');ensureLines();ensureSpecialTeams();globalThis.before=JSON.stringify([state.calendar.date,state.money,state.lines])")
  for w,h in [(1366,768),(1920,1080)]:
   p.set_viewport_size(dict(width=w,height=h))
   count=0
   def check_view(label):
    global count
    shell=p.evaluate("""()=>{const outer=document.querySelector('#content'), frame=outer.querySelector('.desk-page'), main=frame.querySelector('#hm-career-surface'),
     y=document.getElementById('continueGame').getBoundingClientRect().top;
     if(!main)return {tag:frame.dataset.page,specialized:true,outer:outer.scrollHeight-outer.clientHeight};
     outer.scrollTop=0;main.scrollTop=1e6;
     return {tag:frame.dataset.page,specialized:false,
      overflow:document.documentElement.scrollWidth-innerWidth,outer:outer.scrollHeight-outer.clientHeight,
      client:main.clientHeight,scrolled:main.scrollTop,
      pinned:getComputedStyle(main.querySelector('.hm-pane-pinned')||main).position,
      navbar:Math.abs(document.getElementById('continueGame').getBoundingClientRect().top-y)};}""")
    assert shell.get('overflow',0)<=2,(w,label,shell)
    assert shell.get('navbar',0)<1,(w,label,shell)
    assert shell['outer']<=2,(w,label,shell)
    assert shell.get('client',200)>=100,(w,label,shell)
    count+=1
   for name,action in views.items():
    p.evaluate(action);check_view(name)
   for label,action,options,call in groups:
    p.evaluate(action)
    for value in p.evaluate(options):
     p.evaluate(f"value=>{call}",value)
     check_view(label+'/'+value)
   p.evaluate("deskOpenPlayer(managerRoster()[0].id);playerProfileJump('attributes')")
   surface=p.locator('#hm-career-surface')
   surface.focus()
   toolbar=p.locator('.profile-mast')
   assert toolbar.evaluate("el=>getComputedStyle(el).position")=='sticky'
   if surface.evaluate("e=>e.scrollHeight>e.clientHeight+2"):
    p.keyboard.press('End')
    p.wait_for_function("document.getElementById('hm-career-surface').scrollTop>0",timeout=6000)
    assert toolbar.bounding_box()['y']>=surface.bounding_box()['y']-1
   else:
    assert w>1366, 'The laptop fixture should exercise a real profile scroll'
   assert p.locator('#hm-profile-jump-contract').is_visible()
   assert p.evaluate("document.getElementById('content').scrollTop===0")
   p.evaluate("deskNavigate('leagueStats')")
   stats=p.locator('.league-table-scroll')
   head=stats.locator('thead th').first
   before_top=head.bounding_box()['y']
   stats.focus();p.keyboard.press('End')
   p.wait_for_function("document.querySelector('.league-table-scroll').scrollTop>0")
   assert abs(head.bounding_box()['y']-before_top)<1
   assert p.evaluate("document.getElementById('hm-career-surface').scrollTop===0")
   p.evaluate("deskNavigate('board')")
   p.get_by_role('button',name='Skicka begäran · svar om två dagar',exact=True).click(timeout=5000,trial=True)
   goal=p.evaluate("boardProgress().find(g=>g.id==='youth').title")
   p.locator('.cd-goals-table').get_by_role('button',name=goal,exact=True).click(timeout=5000)
   assert p.evaluate("clubUI.goal==='youth'")
   p.get_by_role('button',name='Planera laguttagningen →',exact=True).click(timeout=5000)
   assert p.evaluate("state.page==='lines'")
   p.evaluate("deskBack()")
   assert p.evaluate("state.page==='board' && clubUI.goal==='youth'")
   p.evaluate("clubUI.staff='candidates';clubUI.role='scout';clubUI.query='';deskNavigate('staff')")
   person=p.locator('.cd-person-name').first.inner_text()
   p.get_by_role('searchbox',name='Sök personal',exact=True).fill(person)
   p.locator('.cd-search').get_by_role('button',name='Sök',exact=True).click(timeout=5000)
   p.locator('.cd-person-name').click(timeout=5000)
   p.get_by_role('button',name='Granska anställning',exact=True).click(timeout=5000,trial=True)
   p.evaluate("clubUI.staff='team';clubUI.role='all';clubUI.query=''")
   print(w,h,count,'route and tab renderings tested',flush=True)
  for density in ('compact','standard','large'):
   p.evaluate("d=>hmNavigationSet('density',d)",density)
   headings=set();columns=set();tabs=set()
   for page,entry in [('squad','status'),('transfers','search'),('training',''),('locker',''),('finance',''),('staff',''),('world',''),('leagueStats',''),('table',''),('inbox','')]:
    p.evaluate("([page,entry])=>deskNavigate(page,entry)",[page,entry])
    values=p.evaluate("""() => {
     const get=s=>{const e=[...document.querySelectorAll('#content '+s)].find(x=>x.offsetHeight);return e?getComputedStyle(e).fontSize:null;};
     return [get('.hm-page-heading h1'),get(':is(.sw-table-wrap,.rd-scroll,.dd-scroll,.ld-scroll,.cd-scroll,.wd-scroll,.league-table-scroll) thead th'),get('.hm-view-tabs>button')];}""")
    for to,v in zip((headings,columns,tabs),values):
     if v:to.add(v)
   assert len(headings)==len(columns)==len(tabs)==1,(density,headings,columns,tabs)
  # Use a short desktop and real gameplay controls so each mode can scroll.
  p.set_viewport_size(dict(width=1366,height=660))
  p.evaluate("deskNavigate('tactics')")
  surface=p.locator('#hm-career-surface')
  position=surface.evaluate("el=>{el.scrollTop=100;return el.scrollTop}")
  assert position>0, '5 mot 5 must exercise a real scroll'
  p.evaluate("render()")
  assert surface.evaluate("el=>el.scrollTop")==position
  p.evaluate("deskOpenPlayer(managerRoster()[0].id)")
  p.evaluate("deskBack()")
  p.wait_for_function("state.page==='lines' && document.querySelector('#hm-career-surface').scrollTop===100")
  for label,unit in [('PP','pp1'),('PP 2','pp2'),('BP','pk1'),('BP 2','pk2'),('Matchplan','blueprint')]:
   button=p.locator('.tw-units').get_by_role('button',name=label,exact=False) if label in ('PP 2','BP 2') else p.locator('.tw-navigation').get_by_role('button',name=label,exact=True)
   button.click()
   assert surface.get_attribute('data-desk-key')=='lines:'+unit
   assert surface.evaluate("el=>el.scrollTop")==0, 'Do not inherit scroll from another tactics view'
   assert surface.evaluate("el=>{el.scrollTop=100;return el.scrollTop}")>0
  # The rink keeps the selected center when switching phase, while each
  # order remains independent. Test real form controls on PC and narrow screens.
  p.evaluate("deskNavigate('tactics')")
  p.locator('.tw-navigation').get_by_role('button',name='Spelsystem',exact=True).click()
  p.locator('#hm-phase-role').select_option('support')
  p.get_by_role('button',name='Vid pucktapp',exact=True).click()
  p.locator('#hm-phase-role').select_option('cover')
  assert p.locator('#hm-phase-slot-1').get_attribute('aria-pressed')=='true'
  assert 'Skydda mitten' in p.locator('#hm-phase-slot-1').inner_text()
  p.get_by_role('button',name='Med puck',exact=True).click()
  assert p.locator('#hm-phase-role').input_value()=='support'
  p.locator('#hm-phase-line').select_option('1')
  assert p.locator('#hm-phase-role').input_value()==''
  for width in (1366,390):
   p.set_viewport_size(dict(width=width,height=768))
   assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
   for i in range(5):p.locator('#hm-phase-slot-'+str(i)).click(timeout=4000,trial=True)
  p.set_viewport_size(dict(width=1366,height=768))
  assert p.evaluate("before===JSON.stringify([state.calendar.date,state.money,state.lines])")
  p.reload(wait_until='load')
  p.locator('.career-resume').click()
  p.evaluate("deskNavigate('tactics')")
  p.locator('.tw-navigation').get_by_role('button',name='Spelsystem',exact=True).click()
  p.locator('#hm-phase-line').select_option('0')
  p.locator('#hm-phase-slot-1').click()
  assert p.locator('#hm-phase-role').input_value()=='support'
  p.get_by_role('button',name='Vid pucktapp',exact=True).click()
  assert p.locator('#hm-phase-role').input_value()=='cover'
  assert not errors,errors
