"""Find save controls, preview before import, and use the opponent brief in-room."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from pathlib import Path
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
  p.evaluate("startCareerWithClub('HV71');deskNavigate('home');save();deskNavigate('settings')")
  nav=p.get_by_role('navigation',name='Delar av inställningarna')
  files=p.get_by_role('region',name='Sparfiler',exact=True)
  prefs=p.get_by_role('region',name='Spelvy & matchval',exact=True)
  assert files.bounding_box()['y'] < prefs.bounding_box()['y']
  expect(p.get_by_text('Ha bara en flik med spelet öppen',exact=False)).to_be_visible()
  nav.get_by_role('button',name='Spelvy & matchval').click()
  expect(prefs).to_be_focused()
  nav.get_by_role('button',name='Sparfiler').click()
  expect(files).to_be_focused()
  archive=p.evaluate('saveExportText()')
  p.locator('input[type=file]').set_input_files({'name':'testkarriar.json','mimeType':'application/json','buffer':archive.encode()})
  expect(p.locator('#hm-save-import-preview')).to_be_focused()
  assert p.evaluate("careerRead(careerStorage.getItem(CAREER_SAVE_KEY)).managerClub")== 'HV71'
  p.get_by_role('button',name='Avbryt',exact=True).click()
  expect(p.locator('#hm-save-import-preview')).to_have_count(0)
  p.get_by_role('button',name='Tillbaka till karriären',exact=True).click()
  assert p.evaluate("state.page")=='home'
  p.evaluate("showSaveFiles()")
  p.locator('#hm-save-view-coach').click()
  assert p.evaluate("coachWorkspaceEnabled()") is True
  p.evaluate("showSaveFiles()")
  p.locator('#hm-save-view-living').click()
  p.evaluate("""roomCoachMatchStep('brief');
  const g=matchBriefFixture();state.rivals.clubs[g.opponent]??={};
  state.rivals.clubs[g.opponent].recent=[{year:state.season.year,date:state.calendar.date,pp:11,ppGoals:3}];
  ensureLines();depthSelection();ensureSpecialTeams();tacticsLocks();goalieInstruction();globalThis.before=JSON.stringify([state.lines,state.specialTeams,state.tacticalPlan]);
  render();""")
  note=p.get_by_role('region',name='Från brief till taktik')
  note.get_by_role('button',name='Granska boxplay',exact=False).click()
  assert p.evaluate("clubhouseIsRoom() && specialUI.unit.startsWith('pk') && state.page==='home'")
  assert p.evaluate("JSON.stringify([state.lines,state.specialTeams,state.tacticalPlan])===before")
  expect(p.locator('#tw-tab-pk')).to_be_focused()
  p.get_by_role('button',name='1 · Motstånd',exact=True).click()
  expect(note).to_be_visible()
  assert not errs,errs
  print('Settings order, local import preview, return, two view modes and exact in-room opponent cue verified')
