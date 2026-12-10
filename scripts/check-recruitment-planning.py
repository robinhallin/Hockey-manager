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
  p.evaluate("recruitPlanStart('F1',2027);globalThis.beforeBid=state.recruitment.deals.length")
  p.get_by_text('Klubbar söker & svarar',exact=True).click()
  ask=p.get_by_role('form',name='Sök via klubbar')
  ask.get_by_role('combobox',name='Klubbmarknad').select_option('FIN')
  ask.get_by_role('button',name='Skicka klubbförfrågan').click()
  p.evaluate("globalThis.query=recruitDeskRequests()[0];state.calendar.date=query.due;recruitDeskMarketDay();render()")
  assert p.evaluate("query.replies.length>0&&state.recruitment.deals.length===beforeBid")
  p.get_by_text('Klubbar söker & svarar',exact=True).click()
  name=p.evaluate("query.replies[0].name")
  p.get_by_role('button',name='Granska '+name,exact=True).click()
  expect(p.get_by_role('dialog')).to_be_visible()
  assert p.evaluate("String(recruitHub.player)===query.replies[0].id")
  p.keyboard.press('Escape')
  p.get_by_text('Klubbar söker & svarar',exact=True).click()
  p.evaluate("state.clubRosters['AIK']=state.clubRosters['AIK'].filter(p=>p.pos!=='B')")
  p.get_by_role('button',name='Visa aktuella lånebehov',exact=True).click()
  p.get_by_text('AIK · Back',exact=False).click()
  p.get_by_role('button',name='Granska lånevillkor',exact=True).first.click()
  expect(p.get_by_role('dialog').locator('select[name=destination]')).to_have_value('AIK')
  assert p.evaluate("state.loans.offers.length===0")
  p.keyboard.press('Escape')
  p.evaluate("deskNavigate('transfers','missions');globalThis.beforeMandate=state.money")
  p.get_by_text('Scoutmandat och marknadstäckning',exact=True).click()
  mandate=p.get_by_role('form',name='Scoutmandat')
  mandate.get_by_role('checkbox',name='Använd gemensamt mandat').check()
  mandate.get_by_role('combobox',name='Automatiska scoutmarknader').select_option('nordic')
  mandate.get_by_label('Månadstak för automatiska uppdrag (kr)').fill('80000')
  mandate.get_by_role('button',name='Spara scoutmandat').click()
  assert p.evaluate("recruitStaffPolicy().range==='nordic'&&recruitStaffPolicy().cap===80000&&state.money===beforeMandate")
  # Isolate a second career for a real named game-generated AHL player.
  north=b.new_page(viewport={'width':1366,'height':768})
  north.set_default_timeout(10000)
  north.on('pageerror',lambda e: errs.append(str(e)))
  north.goto(f'http://127.0.0.1:{srv.server_port}/')
  north.evaluate("""startCareerWithClub('HV71');state.calendar.date='2026-08-02';
 window.p=state.juniors.roster.find(p=>p.pos==='B');p.age=19;
 p.nhlDraft={year:2026,club:'Seattle Kraken',expires:'2030-06-30'};
 for(const k of Object.keys(p.attributes))p.attributes[k]=13;
 p.health={load:0,injury:null,clearance:'rest'};playerSocialIdentity(p);
 p.social.ambition=15;p.social.loyalty=10;
 state.season.nextWageLimit=1000000000;state.boardPlan.offer.wageLimit=1000000000;
 window.o=naOffer(p,managerClub());naAnswer(o.id,'move');state.calendar.date=o.dueDate;naProcessOffers(state.calendar.date);
 p.naContract.assignment='AHL';p.club=naLocation(p);
 for(const k of Object.keys(p.attributes))p.attributes[k]=15;
 state.calendar.date='2026-10-12';ensureNASeasons();
 window.ahl=state.naLeagues.season.leagues.AHL;
 window.g=ahl.games.find(g=>!g.played&&g.date<='2026-10-12'&&(g.home===naLocation(p)||g.away===naLocation(p)));
 nasPlay(ahl,g,'AHL',state.season.year);
 recruitPlanStart('BO',2027);""")
  north.get_by_text('Kartlägg en marknad för fokuset',exact=True).click()
  market=north.get_by_role('form',name='Marknadsuppdrag för aktivt fokus')
  market.get_by_role('combobox',name='Marknad',exact=True).select_option('AHL')
  market.get_by_label('Högsta tänkta årslön (kr)').fill('10000000')
  market.get_by_role('button',name='Granska scoutuppdrag').click()
  north.get_by_role('button',name='Starta uppdrag ·',exact=False).click()
  north.evaluate("const job=scoutingOffice().jobs[0];state.calendar.date=job.next;scoutingDay();rfOpen(rfActive().id)")
  north.get_by_role('button',name='Öppna underlag',exact=True).click()
  expect(north.get_by_role('region',name='Nordamerikansk rekryteringsväg')).to_be_visible()
  north.get_by_role('button',name='Granska AHL-lån',exact=True).click()
  expect(north.get_by_role('dialog')).to_contain_text('Granska säsongslån')
  assert north.evaluate("state.northAmerica.loanRequests.length===0")
  assert not errs,errs
  print('HV71 needs → Finland preview → paid scout → reload → exact delivery → comparison, 1366 and 390 px')
