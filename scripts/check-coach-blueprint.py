"""Browser verification for the Hockey Manager coach blueprint."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

root = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/', wait_until='load')
    page.evaluate("""startCareerWithClub('HV71');preseasonConfigure('balanced','manager','rotation','manager','assistant');ensureLines();
    const f=state.calendar.friendlies.find(x=>x.club===managerClub());
    state.calendar.date=calAdd(f.date,-4);state.training.calendarKey=null;state.training.day=0;
    ensureTrainingData();state.training.plan=[{type:'skills',intensity:'normal'},{type:'skills',intensity:'normal'},{type:'recovery',intensity:'light'},{type:'matchprep',intensity:'light'}];
    state.training.assistantOwner='manager';state.calendar.plans={};deskNavigate('tactics')""")
    page.get_by_role('button',name='Matchplan',exact=True).click()
    panel=page.get_by_role('region',name='Matchplanens genomförbarhet')
    assert panel.get_by_role('heading',name='Har vi laget för matchplanen?').is_visible()
    assert panel.get_by_text('18/18',exact=True).is_visible()
    schedule=page.get_by_role('region',name='Träningspass inför nästa match')
    day=page.evaluate("coachPrepSlots()[0].date")
    schedule.locator('form').first.get_by_label('Välj pass').select_option('powerplay')
    schedule.locator('form').first.get_by_role('button',name='Planera',exact=True).click()
    schedule.get_by_text('Powerplay sparat',exact=False).wait_for()
    assert page.evaluate("(date)=>calendarSession(date).type",day)=='powerplay'
    assert page.evaluate("(date)=>careerRead(localStorage.getItem(CAREER_SAVE_KEY)).calendar.plans[date].type",day)=='powerplay'
    for width,height in [(1366,768),(1920,1080),(390,844)]:
        page.set_viewport_size({'width':width,'height':height})
        assert page.evaluate("document.getElementById('content').scrollWidth<=document.getElementById('content').clientWidth+2")
        if width>1000:
            left=page.get_by_role('region',name='Jämför spelidéer').bounding_box()
            right=schedule.bounding_box()
            assert right['x']>=left['x']+left['width']-1
    page.set_viewport_size({'width':1440,'height':900})
    if os.environ.get('HM_BLUEPRINT_SCREENSHOT'):page.screenshot(path=os.environ['HM_BLUEPRINT_SCREENSHOT'],full_page=True)
    page.get_by_role('button',name='Sök checkingforward',exact=False).click()
    assert page.evaluate("state.page")=='transfers'
    assert page.evaluate("recruitFilters().profile")=='Checkingforward'
    page.evaluate("""const caller=managerRoster().find(p=>p.pos==='C'), candidate=getTransferMarketPlayers().find(p=>p.pos==='C');
    state.scoutReports[String(candidate.id)]={visits:2,snapshot:{...candidate.attributes},quality:1,lastObserved:state.calendar.date};
    globalThis.targetId=candidate.id;deskOpenPlayer(caller.id)""")
    page.get_by_role('button',name='Hitta liknande spelare').click()
    page.get_by_role('region',name='Liknande spelare').get_by_role('button',name='Öppna bedömning',exact=False).click()
    assert page.evaluate("samePlayerId(state.selectedMarketPlayer,targetId)||samePlayerId(state.selectedPlayer,targetId)")
    page.evaluate("deskNavigate('world')")
    pulse=page.locator('.hm-season-pulse')
    pulse.locator('summary').click()
    assert pulse.get_by_text('Just nu',exact=True).is_visible()
    assert pulse.get_by_role('button',name='Öppna tabellen',exact=False).is_visible()
    pulse.locator('summary').click()
    assert pulse.get_attribute('open') is None
    assert not errors,errors
    print('Matchplan, actual saved calendar action, scouting route, similar-player link, and desktop/mobile verified')
    browser.close()
