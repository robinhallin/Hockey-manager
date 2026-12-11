"""Play the pregame matching board into a Swedish 2D fixture."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path(__file__).resolve().parents[1])) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as b:
  p=b.new_page(viewport=dict(width=1366,height=768))
  errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.evaluate("""startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
    state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();deskNavigate('tactics')""")
  nav=p.locator('.tw-navigation')
  nav.get_by_role('button',name='PP',exact=True).click()
  assert p.locator('.tw-special-card .hm-special-hand').count()==5
  assert p.locator('.tw-special-card .hm-special-hand').first.inner_text() in ('Vänsterfattad','Högerfattad','Fattning okänd')
  nav.get_by_role('button',name='BP',exact=True).click()
  assert p.locator('.tw-special-card .hm-special-hand').count()==4
  p.locator('.tw-navigation').get_by_role('button',name='Matchning',exact=True).click()
  assert p.locator('.hm-matchup-table tbody tr').count()==4
  p.locator('#hm-pre-matchup-line').select_option('2')
  p.locator('#hm-pre-matchup-target').select_option('0')
  p.locator('#hm-pre-matchup-draw').select_option('3')
  p.locator('#hm-pre-matchup-pair').select_option('1')
  assert 'Backpar 2:' in p.locator('.hm-matchup-table tbody tr').nth(2).inner_text()
  assert p.locator('.hm-matchup-table .hm-matching-mark').count()==2
  p.set_viewport_size(dict(width=390,height=844))
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  p.set_viewport_size(dict(width=1366,height=768))
  p.evaluate("deskNavigate('match')")
  p.get_by_role('button',name='Till matchen').click()
  p.locator('#match-tab-settings').click()
  p.locator('#ice-pilot-engine-choice').select_option('spatial')
  p.locator('#match-play').click()
  p.locator('#ice-pilot-play').click()
  p.locator('#ice-pilot-tab-coach').click()
  p.get_by_text('Matchning & tekningar',exact=True).click()
  assert p.locator('#hm-native-matchup-draw').input_value()=='3'
  assert p.locator('#hm-native-matchup-line').input_value()=='2'
  assert p.evaluate("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].players.some(p=>p.role==='LD'&&p.units.includes(2)&&String(p.rosterId)===String(state.lines.defense[2]))")
  clock=p.evaluate('state.live.icePilot.snapshot.liveTicks')
  p.locator('#hm-native-matchup-draw').select_option('1')
  assert p.evaluate('state.live.icePilot.snapshot.liveTicks')==clock
  assert p.locator('#hm-native-matchup-draw').input_value()=='1'
  assert p.evaluate("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].matchup.draw") == 1
  assert p.evaluate("state.tacticsMatching.orders.draw") == 3
  p.get_by_text('Spelsystem vid fem mot fem',exact=True).click()
  p.get_by_role('navigation',name='Spelfas från båset').get_by_role('button',name='Vid pucktapp',exact=True).click()
  p.locator('#hm-live-phase-select-slot').select_option('1')
  assert p.locator('#hm-live-phase-slot-1').get_attribute('aria-pressed')=='true'
  p.locator('#hm-live-phase-order').select_option('cover')
  assert p.evaluate("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].players.some(p=>p.phaseRoles?.loss==='cover')")
  assert p.evaluate("state.live.icePilot.snapshot.timeline.some(e=>e.type==='phase-order'&&e.role==='cover')")
  assert p.evaluate('state.live.icePilot.snapshot.liveTicks')==clock
  assert p.evaluate('state.tacticsPhaseRoles==null')
  injured=p.evaluate("""() => {
   const rec=state.live.icePilot,game=NewIce.Match.restore(rec.snapshot),side=rec.ownSide;
   const center=game.skaters(side).find(a=>a.role==='C');
   game.setMatchup(side,{});
   game.s.phase='ice';
   if(!game.recordInjury(center,'contusion',5))throw Error('injury fixture failed');
   game.step(25);
   const next=game.skaters(side).find(a=>a.role==='C');
   if(!next||next.id===center.id||game.skaters(side).length!==5)throw Error('replacement fixture failed');
   Object.assign(rec.snapshot,game.s);
   return {old:center.id,id:next.id,name:game.player(next).name,phase:game.s.phase,unit:game.team(side).unit,other:game.skaters(1-side).length,change:game.team(side).lineChange};
  }""")
  assert p.evaluate("""() => {const rec=state.live.icePilot,team=rec.snapshot.teams[rec.ownSide];
   const plan=Object.keys(NewIce.tactics).find(key=>key!==team.plan);
   IceCareer.plan(plan);
   return rec.snapshot.timeline.every(e=>e.type!=='phase-order'||e.role!=='press');
  }""")
  assert injured['name'] in p.locator('#hm-live-phase-slot-1').inner_text(),(injured,p.locator('#hm-live-phase-slot-1').inner_text(),p.locator('#hm-live-phase-unit').input_value())
  assert p.locator('#hm-live-phase-order').is_enabled()
  assert p.evaluate("id=>IceCareer.phaseOrder('press',id,'loss')",injured['old']) is False
  p.locator('#hm-live-phase-order').select_option('press')
  assert p.evaluate("id=>state.live.icePilot.snapshot.timeline.some(e=>e.type==='phase-order'&&e.playerId===id&&e.role==='press')",injured['id'])
  p.reload(wait_until='load')
  p.locator('.career-resume').click()
  p.evaluate("deskNavigate('match')")
  assert p.evaluate("state.live.icePilot.snapshot.timeline.some(e=>e.type==='phase-order'&&e.role==='cover')")
  assert not errors,errors
print('PASS: opponent-specific matching and draw transfer to Swedish 2D; live choice is saved without advancing clock.')
