"""A third-line center from the actual recruitment screens to native match evidence."""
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
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(f'http://127.0.0.1:{server.server_port}/', wait_until='load')
    info=page.evaluate("""() => {
      startCareerWithClub('HV71');state.money=1e8;state.boardPlan.offer.wageLimit=1e8;
      deskNavigate('transfers','needs');
      const p=state.playerWorld.freeAgents.find(p=>p.pos==='C'&&!playerAssessment(p).known);
      return {id:p.id,name:p.name,lines:JSON.stringify(state.lines),money:state.money};
    }""")
    plan=page.get_by_role('region',name='Truppbygget',exact=True)
    plan.get_by_label('Säsong',exact=True).select_option('2026')
    plan.get_by_role('button',name='Starta centerfokus').click()
    focus=page.get_by_role('region',name='Aktivt fokus',exact=True)
    expect(focus.get_by_role('heading',name='Defensiv center · 2026/27')).to_be_visible()
    focus.get_by_role('button',name='Hitta kandidater').click()
    page.get_by_role('searchbox',name='Sök kandidater').fill(info['name'])
    page.locator('.rd-filters').get_by_role('button',name='Sök',exact=True).click()
    page.locator('.rd-player').filter(has_text=info['name']).click()
    page.locator('.rd-inspector').get_by_role('button',name='Lägg till i fokus').click()
    page.get_by_role('button',name='Tillbaka till fokus').click()
    focus.get_by_role('button',name='Till tredjekedjans lagplan').click()
    plan.get_by_label('Kandidat från centerfokus').select_option(str(info['id']))
    plan.get_by_role('button',name='Spara kandidat i lagplanen').click()
    assert page.evaluate('JSON.stringify(state.lines)')==info['lines']
    assert page.evaluate('state.money')==info['money']
    plan.get_by_role('button',name='Beställ scouting för centerplatsen').click()
    draft=page.locator('.sc-brief').filter(has=page.get_by_text('Rekryteringsfokus:',exact=True))
    expect(draft).to_contain_text('Defensiv center · 2026/27')
    draft.get_by_label('Metod').select_option('screen')
    draft.get_by_role('button',name='Starta uppdrag',exact=False).click()
    page.evaluate("state.calendar.date=scoutingOffice().jobs[0].next;scoutingDay();save();render()")
    assert page.evaluate("state.training.messages.some(m=>m.scoutDelivery?.playerId===centerBuildFind(2026).playerId)")
    page.get_by_role('button',name='Tillbaka till fokus').click()
    focus.get_by_role('button',name='Till tredjekedjans lagplan').click()
    plan.get_by_role('button',name='Öppna spelarunderlag').click()
    expect(page.locator('#recruitment-dialog[open]').get_by_role('heading',name=info['name'],exact=True)).to_be_visible()
    page.keyboard.press('Escape')
    assert page.evaluate("""() => {
      const row=centerBuildFind(2026),p=findPlayerAnywhere(row.playerId);
      return transferRecruitPlayer(p,WORLD_FREE,managerClub(),0,p.salary,2,'Rotation');
    }""")
    page.evaluate("render()")
    plan.get_by_text('Jämför med egna alternativ',exact=True).click()
    expect(plan.locator('.cb-alternatives li').first).to_be_visible()
    saved=page.evaluate("JSON.stringify([state.lines,state.specialTeams])")
    plan.get_by_role('button',name='Granska boxplay i Taktik').click()
    assert page.evaluate("lineupWorkspace==='special'&&specialUI.unit.startsWith('pk')")
    assert page.evaluate("JSON.stringify([state.lines,state.specialTeams])")==saved
    page.go_back()
    expect(plan).to_be_visible()
    plan.get_by_role('button',name='Granska centerplatsen i Taktik').click()
    assert page.evaluate("lineupUI.slot.index===7")
    page.evaluate("""() => {
      lineupPlace(centerBuildFind(2026).playerId);
      for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();
      rivalsOpen(matchBriefFixture().opponent);
    }""")
    cue=page.get_by_role('region',name='Från rapport till taktik')
    saved=page.evaluate("JSON.stringify([state.lines,state.specialTeams,state.tacticalPlan])")
    cue.get_by_role('button',name='Granska kedjorna').click()
    assert page.evaluate("state.page==='lines'&&lineupWorkspace==='even'")
    assert page.evaluate("JSON.stringify([state.lines,state.specialTeams,state.tacticalPlan])")==saved
    page.go_back()
    expect(cue).to_be_visible()
    page.evaluate("createMatch();deskNavigate('match')")
    page.locator('#match-tab-settings').click()
    page.locator('#ice-pilot-engine-choice').select_option('spatial')
    page.locator('#match-play').click()
    page.locator('#ice-pilot-fast').click()
    page.wait_for_function('state.live.finished',timeout=120000,polling=200)
    result=page.evaluate("centerBuildFind(2026).games[0]")
    assert result and result['seconds']>0 and result['c3']>0,result
    assert result['pk'] is not None
    page.evaluate("deskNavigate('transfers','needs');save()")
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    page.evaluate("deskNavigate('transfers','needs')")
    expect(plan).to_contain_text('1/10 spelade tävlingsmatcher')
    page.set_viewport_size({'width':390,'height':844})
    assert plan.evaluate("el=>el.scrollWidth<=el.clientWidth+2")
    summary=plan.get_by_text('Visa matcherna bakom siffrorna',exact=True)
    summary.focus()
    page.keyboard.press('Enter')
    match_id=page.evaluate("centerBuildFind(2026).games[0].id")
    report_link=plan.get_by_role('button',name='Öppna matchanalys',exact=True)
    expect(report_link).to_be_visible()
    report_link.focus()
    page.keyboard.press('Enter')
    assert page.evaluate("state.analysis.selected")==match_id
    page.go_back()
    expect(report_link).to_be_focused()
    # Boundary fixture: the first result came from a real match above.
    page.evaluate("""() => {
      const match=state.analysis.matches.find(m=>m.id===centerBuildFind(2026).games[0].id);
      for(let i=0;i<10;i++)centerBuildRecord({...match,id:'test-boundary-'+i});
      deskNavigate('inbox');save();
    }""")
    page.locator('#inbox-message-list').get_by_role('button',name='Truppbygget: '+info['name'],exact=False).click()
    page.locator('#inbox-letter').get_by_role('button',name='Läs matchuppföljningen',exact=False).click()
    expect(plan).to_contain_text('10/10 spelade tävlingsmatcher')
    assert page.evaluate("state.training.messages.filter(m=>m.centerReview).length")==1
    assert not errors,errors
    print('HV71: focus, planned center, paid linked scout report, actual registration, native C3 and BP evidence, reload')
    browser.close()
