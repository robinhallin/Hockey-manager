"""Exercise the actual route from a contract gap to a Finnish scout report."""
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
  p.set_default_timeout(10000)
  errs=[]
  p.on('pageerror',lambda e: errs.append(str(e)))
  p.goto(f'http://127.0.0.1:{srv.server_port}/')
  p.evaluate("startCareerWithClub('HV71');managerRoster().filter(p=>p.pos==='C').forEach(p=>p.contractYears=1);deskNavigate('transfers','needs');globalThis.cash=state.money")
  plan=p.get_by_role('region',name='Truppplan tre säsonger')
  expect(plan.get_by_role('columnheader',name='2028/29')).to_be_visible()
  centers=plan.get_by_role('row',name='Förstacenter',exact=False)
  expect(centers.get_by_text('Lucka',exact=True)).to_have_count(2)
  centers.get_by_role('button',name='Sök förstacenter').nth(1).click()
  assert p.evaluate('rfActive().year')==2027
  p.get_by_text('Kartlägg en marknad för fokuset',exact=True).click()
  market=p.get_by_role('form',name='Marknadsuppdrag för aktivt fokus')
  market.get_by_role('combobox',name='Marknad',exact=True).select_option('FIN')
  market.get_by_role('button',name='Granska scoutuppdrag').click()
  expect(p.get_by_text('Finland · högst',exact=False)).to_be_visible()
  assert p.evaluate('state.money===cash&&rfActive().candidates.length===0')
  p.get_by_role('button',name='Starta uppdrag ·',exact=False).click()
  p.evaluate("globalThis.job=scoutingOffice().jobs[0];state.calendar.date=job.next;scoutingDay();save()")
  p.reload()
  p.locator('.career-resume').click()
  p.evaluate("messageOpenContext(state.training.messages.find(m=>m.scoutDelivery).id)")
  assert p.evaluate("rfActive().year===2027&&scoutingRegion(findPlayerAnywhere(recruitHub.player))==='FIN'")
  p.evaluate("recruitmentClose();rfOpen(rfActive().id)")
  p.get_by_role('button',name='Jämför fokusets kandidater').click()
  expect(p.get_by_text('Matchning mot vår taktik',exact=True)).to_be_visible()
  expect(p.get_by_text('Grundserie · poäng och istid',exact=True)).to_be_visible()
  expect(p.get_by_text('Tvåårsköp · beslutsunderlag',exact=True)).to_be_visible()
  expect(p.get_by_role('button',name='Granska egna juniorer',exact=True)).to_be_visible()
  p.keyboard.press('Escape')
  p.set_viewport_size({'width':390,'height':844})
  p.evaluate("deskNavigate('transfers','needs')")
  expect(plan.get_by_text('Truppplan · tre säsonger',exact=True)).to_be_visible()
  assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
  p.set_viewport_size({'width':1366,'height':768})
  p.evaluate("recruitPlanStart('F2',2027)")
  p.get_by_text('Kartlägg en marknad för fokuset',exact=True).click()
  market=p.get_by_role('form',name='Marknadsuppdrag för aktivt fokus')
  market.get_by_role('combobox',name='Prioritet',exact=True).select_option('ongoing')
  market.get_by_label('Högsta tänkta årslön (kr)').fill('3500000')
  market.get_by_label('Tak för fortsatta scoutuppdrag (kr)').fill('100000')
  market.get_by_role('button',name='Granska scoutuppdrag').click()
  expect(p.get_by_text('Fortsatta uppdrag får kosta högst',exact=False)).to_be_visible()
  p.get_by_role('button',name='Starta uppdrag ·',exact=False).click()
  p.evaluate("rfOpen(rfActive().id)")
  p.get_by_role('button',name='Pausa fortsatta uppdrag',exact=True).click()
  expect(p.get_by_role('button',name='Återuppta bevakning',exact=True)).to_be_visible()
  assert p.evaluate("rfActive().marketCampaign.paused&&rfActive().marketCampaign.spent===0")
  assert not errs,errs
  print('HV71 needs → Finland preview → paid scout → reload → exact delivery → comparison, 1366 and 390 px')
