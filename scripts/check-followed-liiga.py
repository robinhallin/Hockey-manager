"""Start the Finnish and Swiss background competitions from the normal career interface."""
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
        p.get_by_role('button', name='Möt styrelsen i HV71').click()
        p.get_by_role('button', name='Acceptera uppdraget').click()
        p.wait_for_function("state.careerStarted && Boolean(followedSwiss()) && Boolean(followedLeague('FI_LIIGA'))")
        p.evaluate("""() => {
         for (const f of [...state.calendar.friendlies]) calendarCancelFriendly(f.id);
         state.calendar.date=calendarLaunchDate(); launchSeason();
         state.calendar.date=followedLeague('FI_LIIGA').nextDate;
         calendarStep(); save();
         deskNavigate('leagues');
        }""")
        p.locator('#hm-league').select_option('FI_LIIGA')
        p.get_by_role('navigation', name='Liiga-vyer').get_by_role('button', name='Matcher').click()
        p.locator('#hm-fi-club').select_option('HIFK')
        game = p.get_by_role('region', name='Liiga – matcher').locator('table').first
        assert game.locator('tbody tr').count() == 1
        p.set_viewport_size({'width': 390, 'height': 844})
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
        p.set_viewport_size({'width': 1366, 'height': 768})
        scorer = game.locator('a[data-player-id]').first
        player_id = scorer.get_attribute('data-player-id')
        scorer.click()
        assert p.evaluate("id=>String(state.selectedMarketPlayer)===id", player_id)
        p.get_by_role('button', name='Avtal & värvning').click()
        assert p.locator('#profile-pane').get_by_text('Övergångssumma', exact=False).count() > 0
        p.go_back()
        assert p.locator('#hm-fi-club').input_value() == 'HIFK'
        p.get_by_role('button', name='Spelarstatistik →').click()
        assert p.evaluate("leagueStatsUI.league==='FI_LIIGA' && leagueStatsUI.club==='HIFK'")
        p.reload()
        p.locator('.career-resume').click()
        assert p.evaluate("team('HIFK').gp===1 && state.leagueStatistics.recorded.regular.FI_LIIGA===8 && team('HC Davos').gp===0")
        assert not errors, errors
print('PASS: new Swedish + Swiss + Finnish career; dated HIFK results, profile, negotiations, club statistics and reload.')
