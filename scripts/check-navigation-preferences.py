"""Verify direct menu destinations and dense lists in a disposable career."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


root = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--disable-dev-shm-usage', '--no-proxy-server'])
    page = browser.new_page(viewport={'width': 1366, 'height': 768})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    url = f'http://127.0.0.1:{server.server_port}/'
    page.goto(url, wait_until='load')
    page.evaluate("startCareerWithClub('HV71');preseasonConfigure('balanced','manager','rotation','manager','assistant');deskNavigate('settings');flushInterfaceSave()")
    settings = page.get_by_role('region', name='Navigation & listor')
    expect(settings).to_be_visible()
    save_keys = page.evaluate("[CAREER_SAVE_KEY,PREVIOUS_CAREER_KEY].map(key=>localStorage.getItem(key))")
    settings.get_by_label('Rekrytering', exact=True).select_option('search')
    settings.get_by_label('Taktik', exact=True).select_option('special')
    settings.get_by_label('Utveckling', exact=True).select_option('juniors')
    settings.get_by_label('Klubben', exact=True).select_option('board')
    settings.get_by_label('Världen', exact=True).select_option('leagues')
    expect(settings.get_by_role('status')).to_have_text('Inställningen sparades på den här enheten.')
    assert page.evaluate("[CAREER_SAVE_KEY,PREVIOUS_CAREER_KEY].map(key=>localStorage.getItem(key))") == save_keys

    for key, route in [('recruitment', 'transfers'), ('lines','lines'), ('training','juniors'), ('club','board'), ('world','leagues')]:
        page.locator('#hm-main-'+key).click()
        assert page.evaluate('state.page') == route
        expect(page.locator('#hm-main-'+key)).to_have_attribute('aria-current', 'page')
        if key == 'recruitment':
            expect(page.locator('.recruitment-desk')).to_have_attribute('data-tab', 'search')
            page.get_by_role('button', name='Bud & avtal', exact=True).first.click()
            expect(page.locator('.recruitment-desk')).to_have_attribute('data-tab', 'deals')
            page.go_back()
            expect(page.locator('.recruitment-desk')).to_have_attribute('data-tab', 'search')
        if key == 'lines':
            assert page.evaluate('lineupWorkspace') == 'special'

    def row_metrics(path):
        row = page.locator(path + ' tbody tr').first
        return row.bounding_box()['height'], row.locator('td').first.evaluate("(el)=>getComputedStyle(el).fontSize")

    routes = [
        ("deskNavigate('squad')", '.sw-table-wrap table'),
        ("deskNavigate('transfers','search')", '.rd-table'),
        ("deskNavigate('leagues');deskNavigate('leagueStats')", '.league-statistics .league-data-table')
    ]
    baseline = []
    for action, path in routes:
        page.evaluate(action)
        baseline.append(row_metrics(path))

    page.evaluate("deskNavigate('settings')")
    settings.get_by_label('Informationsmängd').select_option('compact')
    for i, (action, path) in enumerate(routes):
        page.evaluate(action)
        compact = row_metrics(path)
        assert compact[0] < baseline[i][0] and compact[1] == '12px' and baseline[i][1] == '13px', (path, baseline[i], compact)

    page.reload(wait_until='load')
    assert page.evaluate("document.documentElement.dataset.hmDensity") == 'compact'
    page.get_by_role("button", name="FORTSÄTT KARRIÄR", exact=False).click()
    page.evaluate("deskNavigate('settings')")
    expect(settings.get_by_label('Rekrytering', exact=True)).to_have_value('search')
    expect(settings.get_by_label('Informationsmängd')).to_have_value('compact')
    settings.get_by_label('Rekrytering', exact=True).select_option('default')
    page.evaluate("deskNavigate('transfers','deals');deskNavigate('home')")
    page.locator('#hm-main-recruitment').click()
    expect(page.locator('.recruitment-desk')).to_have_attribute('data-tab', 'deals')

    page.evaluate("deskNavigate('settings')")
    settings.get_by_label('Rekrytering', exact=True).select_option('search')
    page.get_by_role('button', name='Tränaröversikten', exact=True).click()
    coach_nav = page.get_by_role('navigation', name='Spelets arbetsytor')
    coach_nav.get_by_role('button', name='Rekrytering', exact=True).click()
    expect(page.locator('.recruitment-desk')).to_have_attribute('data-tab', 'search')
    coach_nav.get_by_role('button', name='Taktik', exact=True).click()
    assert page.evaluate('lineupWorkspace') == 'special'

    page.evaluate("clubhouseMode(false);deskNavigate('settings')")
    page.set_viewport_size({'width':390,'height':844})
    expect(settings.get_by_label('Informationsmängd')).to_be_visible()
    assert settings.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.evaluate("deskNavigate('squad')")
    mobile_compact = row_metrics('.sw-table-wrap table')
    page.evaluate("deskNavigate('settings')")
    settings.get_by_label('Informationsmängd').select_option('standard')
    page.evaluate("deskNavigate('squad')")
    assert mobile_compact == row_metrics('.sw-table-wrap table')

    page.evaluate("localStorage.setItem(HM_NAV_KEY, '{bad pref')")
    page.reload(wait_until='load')
    assert page.evaluate("document.documentElement.dataset.hmDensity") == 'standard'
    assert not errors, errors
    browser.close()
    print('Five direct menu destinations, secondary menus, history, local persistence, desktop list spacing and mobile fallback verified')
