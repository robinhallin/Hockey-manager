"""Keep the selected league and actionable medical filters in the career UI."""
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
  p.evaluate("startCareerWithClub('HV71');deskNavigate('world');globalThis.before=JSON.stringify([state.teams,state.calendar.date,managerRoster()])")
  pulse=p.get_by_role('region',name='Ligapuls')
  pulse.get_by_label('Visa liga').select_option('HA')
  pulse.get_by_role('button',name='Spelarstatistik i ligan').click()
  assert p.evaluate("state.page+':'+leagueStatLeague()+':'+leagueStatsUI.year")=='leagueStats:HA:current'
  expect(p.locator('.league-statistics .career-eyebrow')).to_contain_text('Hockeyallsvenskan')
  p.go_back()
  expect(pulse.get_by_label('Visa liga')).to_have_value('HA')
  pulse.get_by_label('Visa liga').select_option('AHL')
  expect(pulse.get_by_role('button',name='Spelarstatistik i ligan')).to_have_count(0)
  p.locator('#hm-main-training').click()
  actions=p.get_by_role('group',name='Arbetsytans åtgärder')
  actions.get_by_role('button',name='Hög belastning',exact=True).click()
  expect(p.locator('#development-filter')).to_have_value('high')
  expect(p.locator('#development-filter')).to_be_focused()
  expect(actions.get_by_role('button',name='Rehab & återgång',exact=True)).to_have_count(0)
  actions.get_by_role('button',name='Visa alla i rehab',exact=True).click()
  expect(p.locator('#development-filter')).to_have_value('rehab')
  p.set_viewport_size({'width':390,'height':844})
  assert actions.evaluate('el=>el.scrollWidth<=el.clientWidth+2')
  assert p.evaluate('JSON.stringify([state.teams,state.calendar.date,managerRoster()])===before')
  assert not errs,errs
  print('Ligapuls keeps HA for statistics and Back; exact rehab and high-load routes at desktop and mobile')
