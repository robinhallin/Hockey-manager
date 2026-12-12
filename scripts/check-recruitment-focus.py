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
    start=page.get_by_role('region',name='Börja rekrytera')
    expect(start.get_by_role('heading',name='Planera nästa säsongs forwards')).to_be_visible()
    start.get_by_role('button',name='Läs rapporter').click()
    expect(page.get_by_role('heading',name='Rapporter och bevakning',exact=True)).to_be_visible()
    assert page.evaluate("scoutDesk.list==='reports'")
    page.go_back()
    start.get_by_role('button',name='Hitta spelare').click()
    expect(page.get_by_role('heading',name='Sök spelare',exact=True)).to_be_visible()
    page.get_by_role('combobox',name='Position',exact=True).select_option('C')
    assert page.evaluate("recruitFilters().position==='C'&&recruitmentCandidates('search').every(p=>p.pos==='C')")
    expect(page.get_by_role('button',name='Ta bort filter: Position: Center')).to_be_visible()
    assert not page.locator('.rd-agenda').count()
    page.go_back()
    start.get_by_role('button',name='Öppna truppplanen').click()
    expect(page.get_by_role('heading',name='Truppplan · tre säsonger')).to_be_visible()
    page.go_back()
    board=page.get_by_role('region',name='Rekryteringsfokus',exact=True)
    board.get_by_role('button',name='Se truppplaneringen').click()
    page.get_by_role('button',name='Spara som rekryteringsfokus').first.click()
    expect(board.get_by_role('region',name='Aktivt fokus')).to_be_visible()
    board.get_by_text('Skapa en kandidatlista för en roll',exact=True).click()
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
    page.get_by_role('navigation',name='Rekrytering',exact=True).get_by_role('button',name='Scoutkontoret',exact=True).click()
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
    # Resume from the actual inbox reply after leaving the player and changing the workspace.
    page.keyboard.press('Escape')
    page.evaluate("""deskNavigate('transfers','deals');recruitHub.affairs='history';
        recruitHub.player=getTransferMarketPlayers().find(p=>p.name!=='Daniel Brodin').id;
        recruitFilters().query='No matching players';render()""")
    page.get_by_role('button',name='Inkorg',exact=False).first.click()
    contact_mail=page.locator('#inbox-message-list').get_by_role('button',name='Kontakt: Daniel Brodin',exact=False)
    contact_mail.click()
    contact_action=letter.get_by_role('button',name='Öppna spelarens villkor',exact=False)
    before_contact_click=page.evaluate("JSON.stringify([state.money,state.recruitment.deals,scoutingOffice().contacts,recruitFilters().query])")
    contact_action.click()
    expect(modal.locator('.as-action-header, .action-header, header').first).to_contain_text('Daniel Brodin')
    expect(modal.get_by_role('heading',name='Lägg ett bud',exact=True)).to_be_visible()
    assert page.evaluate("JSON.stringify([state.money,state.recruitment.deals,scoutingOffice().contacts,recruitFilters().query])") == before_contact_click
    page.go_back()
    expect(contact_action).to_be_visible()
    # An out-of-date indication should reopen the same player with current next steps.
    page.evaluate("window.contactTestDay=state.calendar.date;state.calendar.date=calAdd(state.calendar.date,31);render()")
    contact_action.click()
    expect(modal.get_by_role('heading',name='Kontrollera spelarens villkor')).to_be_visible()
    expect(modal.get_by_role('button',name='Kontakta spelare och klubb',exact=True)).to_be_visible()
    page.go_back()
    page.evaluate("state.calendar.date=window.contactTestDay;render()")
    contact_action.click()
    expect(modal.get_by_role('heading',name='Lägg ett bud',exact=True)).to_be_visible()
    expect(modal.get_by_role('button',name='Kontakta spelare och klubb',exact=True)).to_have_count(0)
    expect(modal.locator('details').filter(has_text='Klubbens läge, trupproll och löften')).not_to_have_attribute('open','')
    assert page.evaluate("state.recruitment.deals.length") == before['bids']
    for width,height in [(1366,768),(390,844)]:
        page.set_viewport_size({'width':width,'height':height})
        assert modal.evaluate("el=>el.scrollWidth<=el.clientWidth+2")
        if os.environ.get('HM_UX_SCREENSHOTS'):
            page.screenshot(path=f'/tmp/hm-ux2-{width}.png')
    page.set_viewport_size({'width':1366,'height':768})
    # Normal buy offers take two calendar days; don't collect unusable terms.
    page.evaluate("""window.originalBidPlayer=recruitHub.player;
        window.deadlineOriginalPhase=state.season.phase;
        window.deadlineCandidate=getTransferMarketPlayers().find(p=>!isOwnPlayer(p)&&!worldIsFree(p.id)&&!naActive(p)&&!playerLoan(p)&&!p.futureContract);
        window.deadlineOriginalYears=deadlineCandidate.contractYears;
        state.season.phase='regular';state.calendar.date='2027-02-13';
        hubPick(deadlineCandidate.id);hubPanel('transfer',{draft:true})""")
    expect(modal.get_by_role('button',name='Skicka köpbud',exact=True)).to_be_visible()
    expect(modal.locator('form[data-recruit-player]')).to_contain_text('15 feb.')
    page.evaluate("findPlayerAnywhere(recruitHub.player).contractYears=1;state.calendar.date='2027-02-14';render()")
    expect(modal.get_by_text('Ett nytt köpbud får besked tidigast',exact=False)).to_contain_text('16 feb.')
    expect(modal.get_by_text('Ett nytt köpbud får besked tidigast',exact=False)).to_contain_text('15 feb.')
    expect(modal.get_by_role('button',name='Skicka köpbud',exact=True)).to_have_count(0)
    expect(modal.get_by_label('Årslön')).to_have_count(0)
    modal.get_by_role('button',name='Värva till nästa säsong',exact=True).click()
    expect(modal.get_by_role('button',name='Erbjud avtal inför nästa säsong',exact=True)).to_be_visible()
    modal.get_by_role('button',name='Köp',exact=True).click()
    page.evaluate("findPlayerAnywhere(recruitHub.player).contractYears=2;state.calendar.date='2027-02-16';render()")
    expect(modal.get_by_text('Transferfönstret stängde',exact=False)).to_be_visible()
    expect(modal.get_by_role('region',name='Nästa steg för spelaren').get_by_role('button',name='Värva till nästa säsong',exact=True)).to_have_count(0)
    expect(modal.get_by_role('button',name='Skicka köpbud',exact=True)).to_have_count(0)
    assert page.evaluate("""() => {
        state.calendar.date='2027-02-14';
        const n=state.recruitment.deals.length;
        submitRecruitOffer(deadlineCandidate.id,1000000,1000000,2,'Rotation');
        return state.recruitment.deals.length===n;
    }""")
    page.evaluate("findPlayerAnywhere(recruitHub.player).contractYears=window.deadlineOriginalYears;state.calendar.date=window.contactTestDay;state.season.phase=window.deadlineOriginalPhase;hubPick(window.originalBidPlayer);hubPanel('transfer')")
    modal.get_by_role('button',name='Skicka köpbud',exact=True).click()
    assert page.evaluate("state.recruitment.deals.length") == before['bids']+1
    page.get_by_role('button',name='Inkorg',exact=False).first.click()
    contact_mail.click()
    contact_action.click()
    expect(page.locator('.rh-affairs .rh-inspector').get_by_role('heading',name='Daniel Brodin')).to_be_visible()
    assert page.evaluate("recruitHub.deal==='transfer:'+state.recruitment.deals[0].id")
    assert page.evaluate("state.recruitment.deals.length") == before['bids']+1
    page.get_by_role('button',name='Tillbaka till fokus').click()
    expect(row.get_by_role('button',name='Följ affären')).to_be_visible()
    for width,height in [(1280,720),(1366,768),(1920,1080),(390,844)]:
        page.set_viewport_size({'width':width,'height':height})
        assert board.evaluate("el=>el.scrollWidth<=el.clientWidth+2")
    row.get_by_role('button',name='Följ affären').click()
    expect(page.locator('.rh-affairs .rh-inspector').get_by_role('heading',name='Daniel Brodin')).to_be_visible()
    # The overview decision must override both an old category and a selected pending offer.
    page.set_viewport_size({'width':1366,'height':768})
    page.evaluate("""(() => {
        const [p,q]=managerRoster();
        const offer={playerId:p.id,name:p.name,seller:managerClub(),buyer:'AIK',kind:'transfer',
            fee:750000,salary:500000,years:2,role:SQUAD_ROLES[0],status:'pending',
            expiresDate:calAdd(state.calendar.date,7),stage:'offer'};
        state.recruitment.incoming.push(
          {...offer,id:98001,status:'rejected',stage:'closed',buyer:'MoDo Hockey'},
          {...offer,id:98002,stage:'club_agreed',approved:true,dueDate:calAdd(state.calendar.date,3),buyer:'Brynäs IF'},
          {...offer,id:98003,expiresDate:calAdd(state.calendar.date,-1),buyer:'Örebro Hockey'},
          {...offer,id:98004,playerId:q.id,name:q.name});
        deskNavigate('transfers','deals');
    })()""")
    nav=page.get_by_role('navigation',name='Rekrytering',exact=True)
    deal_table=page.locator('.rh-affairs .rh-list')
    decision=page.get_by_role('region',name='Börja rekrytera').get_by_role('button',name='Granska bud',exact=True)
    for category,selected in [('Avslutade','incoming:98001'),('Pågående bud','incoming:98002')]:
        deal_table.get_by_role('button',name=category,exact=True).click()
        page.evaluate("key=>{recruitHub.deal=key;render()}",selected)
        nav.get_by_role('button',name='Översikt',exact=True).click()
        decision.click()
        expect(deal_table.get_by_role('button',name='Pågående bud',exact=True)).to_have_attribute('aria-pressed','true')
        assert page.evaluate("recruitHub.deal==='incoming:98004'")
        chosen=page.locator('.rh-affairs .rh-inspector')
        expect(chosen.get_by_role('heading',name='AIK',exact=True)).to_be_visible()
        expect(chosen.get_by_role('button',name='Godkänn klubböverenskommelsen')).to_be_visible()
    assert page.evaluate("state.recruitment.incoming.find(o=>o.id===98004).status==='pending'")
    assert not errors,errors
    print('HV71 focus: candidate retention, honest comparison, real scout job, reload, contact and bid in the same workflow')
    browser.close()
