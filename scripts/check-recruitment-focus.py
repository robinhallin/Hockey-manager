"""Follow a saved recruitment focus through search, scouting, comparison and a real bid."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


root = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
    page = browser.new_page(viewport={'width':1366,'height':768})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    url = f'http://127.0.0.1:{server.server_port}/'
    page.goto(url, wait_until='load')
    page.evaluate("startCareerWithClub('HV71');deskNavigate('transfers','overview')")
    board=page.get_by_role('region',name='Rekryteringsfokus',exact=True)
    board.get_by_role('button',name='Se truppplaneringen').click()
    page.get_by_role('button',name='Spara som rekryteringsfokus').first.click()
    expect(board.get_by_role('region',name='Aktivt fokus')).to_be_visible()
    board.get_by_label('Spelartyp').select_option('Checkingforward')
    board.get_by_label('När behövs förstärkningen?').select_option('now')
    before=page.evaluate("({money:state.money,bids:state.recruitment.deals.length,jobs:scoutingOffice().jobs.length})")
    board.get_by_role('button',name='Starta fokus').click()
    board.get_by_label('Spelartyp').select_option('Checkingforward')
    board.get_by_label('När behövs förstärkningen?').select_option('next')
    board.get_by_role('button',name='Starta fokus').click()
    tabs=board.get_by_role('navigation',name='Öppna rekryteringsfokus')
    now=tabs.get_by_role('button',name='Checkingforward · 2026/27',exact=True)
    later=tabs.get_by_role('button',name='Checkingforward · 2027/28',exact=True)
    now.click()
    later.click()
    expect(later).to_have_attribute('aria-pressed','true')
    page.go_back()
    expect(now).to_have_attribute('aria-pressed','true')
    board.get_by_role('button',name='Hitta kandidater').click()
    page.go_back()
    expect(now).to_have_attribute('aria-pressed','true')
    board.get_by_role('button',name='Hitta kandidater').click()
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    expect(page.get_by_label('Aktivt rekryteringsfokus')).to_contain_text('2026/27')
    inspector=page.locator('.rd-inspector')
    first=page.locator('.rd-player').first
    first.click()
    other=first.inner_text()
    if other=='Daniel Brodin':
        other=page.locator('.rd-player').nth(1).inner_text()
        page.locator('.rd-player').nth(1).click()
    inspector.get_by_role('button',name='Lägg till i fokus').click()
    page.get_by_role('searchbox',name='Sök kandidater').fill('Daniel Brodin')
    page.locator('.rd-filters').get_by_role('button',name='Sök',exact=True).click()
    page.locator('.rd-player').filter(has_text='Daniel Brodin').click()
    inspector.get_by_role('button',name='Lägg till i fokus').click()
    page.get_by_role('button',name='Tillbaka till fokus').click()
    focus=page.get_by_role('region',name='Aktivt fokus',exact=True)
    row=focus.locator('li').filter(has=page.get_by_role('heading',name='Daniel Brodin',exact=True))
    expect(focus.get_by_text(other,exact=True)).to_be_visible()
    assert page.evaluate("rfRows().find(f=>f.profile==='Checkingforward'&&f.year===2027).candidates.length")==0
    focus.get_by_role('button',name='Jämför fokusets kandidater').click()
    compare=page.get_by_role('region',name='Jämförelse för aktivt fokus')
    expect(compare.get_by_role('columnheader',name='Daniel Brodin')).to_be_visible()
    expect(compare.get_by_role('cell',name='Ej observerad').first).to_be_visible()
    assert page.evaluate("({money:state.money,bids:state.recruitment.deals.length,jobs:scoutingOffice().jobs.length})")==before
    page.keyboard.press('Escape')
    focus.get_by_role('button',name='Hitta kandidater').click()
    page.evaluate("recruitFilters().profile='Spelfördelare';render()")
    page.get_by_role('searchbox',name='Sök kandidater').fill('Daniel Brodin')
    page.locator('.rd-filters').get_by_role('button',name='Sök',exact=True).click()
    page.locator('.rd-player').filter(has_text='Daniel Brodin').click()
    inspector.get_by_role('button',name='Beställ scouting',exact=True).click()
    draft=page.locator('.sc-brief')
    expect(draft).to_contain_text('Checkingforward · 2026/27')
    expect(draft).to_be_visible()
    draft.locator('select[onchange*="method"]').select_option('screen')
    expected=page.evaluate("""({ids:scoutDesk.draft.players.map(String),fee:scoutingQuote(scoutDesk.draft.players,scoutDesk.draft.method,scoutDesk.draft.person).fee,profile:scoutDesk.draft.profile})""")
    assert expected['profile']=='Checkingforward'
    draft.get_by_role('button',name='Starta uppdrag',exact=False).click()
    assert page.evaluate('state.money')==before['money']-expected['fee']
    page.get_by_role('button',name='Tillbaka till fokus').click()
    expect(row.get_by_text('Scouting pågår',exact=True)).to_be_visible()
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    page.evaluate("deskNavigate('transfers','overview')")
    expect(row.get_by_text('Scouting pågår',exact=True)).to_be_visible()
    page.evaluate("state.calendar.date=scoutingOffice().jobs[0].next;scoutingDay();save();render()")
    later.click()
    page.get_by_role('button',name='Inkorg',exact=False).first.click()
    letter=page.locator('#inbox-letter')
    page.locator('#inbox-message-list').get_by_role('button',name='Scoutrapport klar: Daniel Brodin',exact=False).click()
    letter.get_by_role('button',name='Läs scoutrapporten',exact=False).click()
    modal=page.locator('#recruitment-dialog[open]')
    expect(modal.get_by_role('heading',name='Daniel Brodin',exact=True)).to_be_visible()
    expect(modal.get_by_label('Rapportens uppdrag')).to_contain_text('2026/27')
    expect(modal.get_by_role('heading',name='Checkingforward',exact=True)).to_be_visible()
    page.go_back()
    expect(letter.get_by_role('button',name='Läs scoutrapporten',exact=False)).to_be_visible()
    letter.get_by_role('button',name='Läs scoutrapporten',exact=False).click()
    modal.get_by_role('button',name='Till rekryteringsfokus',exact=True).click()
    expect(now).to_have_attribute('aria-pressed','true')
    page.set_viewport_size({'width':390,'height':844})
    page.get_by_role('button',name='Till scoutkontoret',exact=False).click()
    page.get_by_text('Avslutade uppdrag',exact=True).click()
    page.get_by_role('button',name='Läs rapport: Daniel Brodin',exact=True).click()
    expect(modal.get_by_label('Rapportens uppdrag')).to_contain_text('2026/27')
    assert modal.evaluate("el=>el.scrollWidth<=el.clientWidth+2")
    modal.get_by_role('button',name='Till rekryteringsfokus',exact=True).click()
    page.set_viewport_size({'width':1366,'height':768})
    row.get_by_role('button',name='Öppna underlag').click()
    modal.get_by_role('button',name='Kontakta spelare och klubb',exact=True).click()
    page.evaluate("""const id=rfActive().candidates.find(c=>c.name==='Daniel Brodin').id;
     state.calendar.date=scoutingOffice().contacts[id].due;scoutingDay();save();render()""")
    modal.get_by_role('button',name='Granska köp och villkor',exact=True).click()
    modal.get_by_role('button',name='Skicka köpbud',exact=True).click()
    assert page.evaluate("state.recruitment.deals.length") == before['bids']+1
    page.get_by_role('button',name='Tillbaka till fokus').click()
    expect(row.get_by_role('button',name='Följ affären')).to_be_visible()
    for width,height in [(1280,720),(1366,768),(1920,1080),(390,844)]:
        page.set_viewport_size({'width':width,'height':height})
        assert board.evaluate("el=>el.scrollWidth<=el.clientWidth+2")
    row.get_by_role('button',name='Följ affären').click()
    expect(page.locator('.rh-affairs .rh-inspector').get_by_role('heading',name='Daniel Brodin')).to_be_visible()
    assert not errors,errors
    print('HV71 focus: candidate retention, honest comparison, real scout job, reload, contact and bid in the same workflow')
    browser.close()
