"""Exercise the League Pulse through the actual career entry point."""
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
    page.goto(f'http://127.0.0.1:{server.server_port}/', wait_until='load')
    page.evaluate("startCareerWithClub('HV71')")
    page.locator('#hm-main-world').click()
    pulse = page.get_by_role('region',name='Ligapuls',exact=True)
    picker = pulse.get_by_label('Visa liga')
    expect(picker).to_have_value('SHL')
    expect(pulse).to_contain_text('Ingen grundseriematch spelad')
    picker.select_option('HA')
    pulse.get_by_role('button',name='Följ ligan',exact=True).click()
    picker.select_option('AHL')
    pulse.get_by_role('button',name='Följ ligan',exact=True).click()
    follows=pulse.get_by_role('navigation',name='Följda ligor')
    follows.get_by_role('button',name='Hockeyallsvenskan',exact=True).click()
    expect(picker).to_have_value('HA')
    pulse.get_by_text('Visa hela matchdagen (7)',exact=True).click()
    expect(pulse.locator('.wd-full-round li')).to_have_count(4)
    expect(pulse.locator('.wd-full-round li').last).to_be_visible()
    pulse.get_by_role('button',name='Öppna tabellen',exact=False).click()
    expect(page.get_by_role('heading',name='Tabellen',exact=True)).to_be_visible()
    assert page.evaluate("leagueStatLeague()")=='HA'
    page.go_back()
    expect(picker).to_have_value('HA')
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    page.locator('#hm-main-world').click()
    expect(follows.get_by_role('button',name='AHL',exact=True)).to_be_visible()
    expect(picker).to_have_value('HA')
    follows.get_by_role('button',name='AHL',exact=True).click()
    assert page.evaluate("""(() => {
      const l=state.naLeagues.season.leagues.AHL, g=l.games[0];
      state.calendar.date=g.date;nasPlay(l,g,'AHL',state.naLeagues.season.year);
      save();render();return g.played;
    })()""")
    page.set_viewport_size({'width':390,'height':844})
    assert pulse.evaluate("el=>el.scrollWidth<=el.clientWidth+2")
    pulse.get_by_role('button',name='Läs matchrapport',exact=False).click()
    assert page.evaluate("nasUI.league==='AHL'&&nasUI.tab==='games'&&nasUI.game===state.naLeagues.season.leagues.AHL.games[0].id")
    page.go_back()
    expect(picker).to_have_value('AHL')
    assert not errors,errors
    print('Ligapuls: career results, HA standings, follow and reload, exact AHL match report and mobile width')
    browser.close()
