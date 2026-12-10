"""Daily career design: safe start, shared agenda/calendar and inbox reading."""
from functools import partial
from pathlib import Path
import os
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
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
  expect(p.get_by_role('button',name='Starta ny karriär')).to_be_visible()
  expect(p.get_by_text('Startdata och trupper',exact=True)).to_be_visible()
  p.evaluate("startCareerWithClub('HV71');deskNavigate('home');save()")
  p.locator('#hm-section-calendar').click()
  week=p.get_by_role('navigation',name='Välj dag i veckan')
  expect(week.get_by_role('button')).to_have_count(7)
  p.locator('#hm-calendar-week-2026-08-02').click()
  expect(p.locator('#hm-calendar-week-2026-08-02')).to_be_focused()
  expect(p.get_by_role('complementary',name='Dagsprogram')).to_contain_text('2 aug.')
  assert p.evaluate('state.calendar.date')=='2026-08-01'
  p.set_viewport_size({'width':390,'height':844})
  agenda=p.get_by_role('complementary',name='Dagsprogram')
  month=p.get_by_role('region',name='Månadskalender')
  assert agenda.bounding_box()['y'] < month.bounding_box()['y']
  p.locator('#hm-section-inbox').click()
  p.locator('#hm-inbox-filter-unread').click()
  p.locator('#inbox-message-list button').first.click()
  expect(p.locator('#inbox-letter')).to_be_focused()
  expect(p.locator('#hm-inbox-filter-unread')).to_have_attribute('aria-pressed','true')
  p.get_by_role('button',name='Till meddelandelistan',exact=False).click()
  expect(p.locator('#hm-inbox-filter-unread')).to_be_focused()
  assert not errs,errs
  print('Daily design: start, exact calendar day, mobile agenda first, Inbox filter and focus preserved')
