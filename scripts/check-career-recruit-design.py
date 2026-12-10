"""One recruitment menu and matching finance context, desktop and narrow."""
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
  p.evaluate("startCareerWithClub('HV71');deskNavigate('transfers','search');globalThis.before=JSON.stringify([state.money,state.recruitment.deals])")
  nav=p.get_by_role('navigation',name='Rekrytering',exact=True)
  scout=nav.get_by_role('button',name='Scoutkontoret',exact=True)
  scout.click()
  expect(scout).to_have_attribute('aria-current','page')
  assert p.evaluate("state.recruitment.tab")=='missions'
  expect(p.get_by_role('navigation',name='Spelarsök och scouting',exact=True)).to_have_count(0)
  p.go_back()
  assert p.evaluate("state.recruitment.tab")=='search'
  budget=p.get_by_role('region',name='Utrymme för spelarbud')
  expect(budget).to_contain_text('Löneutrymme nästa säsong')
  budget.get_by_role('button',name='Öppna klubbekonomin').click()
  expect(p.get_by_role('heading',name='Utrymme för spelarbud')).to_be_visible()
  expect(p.get_by_text('Bokförd klubbkassa',exact=True)).to_be_visible()
  p.go_back()
  assert p.evaluate("state.recruitment.tab")=='search'
  assert p.evaluate("before===JSON.stringify([state.money,state.recruitment.deals])")
  p.set_viewport_size({'width':390,'height':844})
  assert nav.evaluate('el=>el.scrollWidth<=el.clientWidth+2')
  assert budget.evaluate('el=>el.scrollWidth<=el.clientWidth+2')
  nav.get_by_role('button',name='Rapporter & bevakning',exact=True).click()
  expect(nav.get_by_role('button',name='Rapporter & bevakning',exact=True)).to_have_attribute('aria-current','page')
  assert p.evaluate("state.recruitment.tab")=='shortlist'
  assert not errs,errs
  print('Recruitment menu, budget/finance, Back and narrow screens passed')
