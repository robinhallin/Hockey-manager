"""Start the Czech results-only competition with other leagues enabled from the normal career interface."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=Path(__file__).resolve().parents[1])) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']) as browser:
        p = browser.new_page(viewport={'width': 1366, 'height': 768})
        p.set_default_timeout(12000)
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.goto(f'http://127.0.0.1:{server.server_port}/')
        p.get_by_role('button', name='Starta ny karriär', exact=False).click()
        p.locator('#hm-career-world').select_option('both')
        p.locator('#hm-career-czech').check()
        p.get_by_role('button', name='Möt styrelsen i HV71').click()
        p.get_by_role('button', name='Acceptera uppdraget').click()
        p.wait_for_function("state.careerStarted && Boolean(followedSwiss()) && Boolean(followedLeague('FI_LIIGA')) && Boolean(followedLeague('CZ_ELH'))")
        p.evaluate("""() => {
         for (const f of [...state.calendar.friendlies]) calendarCancelFriendly(f.id);
         state.calendar.date=calendarLaunchDate(); launchSeason();
         state.calendar.date=followedLeague('CZ_ELH').nextDate;
         calendarStep(); save();
         deskNavigate('leagues');
        }""")
        p.locator('#hm-league').select_option('CZ_ELH')
        nav = p.get_by_role('navigation', name='Tipsport Extraliga-vyer')
        assert nav.get_by_role('button', name='Övergångar').count() == 0
        nav.get_by_role('button', name='Matcher').click()
        p.locator('#hm-cz-club').select_option('HC Kometa Brno')
        game = p.get_by_role('region', name='Tipsport Extraliga – matcher').locator('table').first
        assert game.locator('tbody tr').count() == 1
        assert game.locator('a[data-player-id]').count() == 0
        p.set_viewport_size({'width': 390, 'height': 844})
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
        p.set_viewport_size({'width': 1366, 'height': 768})
        game.get_by_role('link', name='HC Kometa Brno', exact=False).click()
        assert p.get_by_role('heading', name='HC Kometa Brno').is_visible()
        assert p.get_by_text('Spelartrupp och individuell statistik ingår inte.', exact=False).is_visible()
        p.go_back()
        assert p.locator('#hm-cz-club').input_value() == 'HC Kometa Brno'
        p.reload()
        p.locator('.career-resume').click()
        assert p.evaluate("leagueTable('CZ_ELH').every(t=>t.gp===1) && Boolean(followedSwiss()) && Boolean(followedLeague('FI_LIIGA'))")
        assert not errors, errors
print('PASS: Extraliga with all countries active, live results, club context, no invented players, mobile width and save/reload.')
