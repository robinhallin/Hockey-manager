"""Use the normal world and matchday screens in a disposable late-season career."""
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
    page.evaluate("""startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      state.calendar.date=calendarLaunchDate();launchSeason();deskNavigate('world')""")
    pulse=page.locator('.hm-season-pulse')
    pulse.locator('summary').click()
    expect(page.get_by_role('region',name='Streckstriden',exact=True)).to_have_count(0)
    page.evaluate("""state.round=52;state.calendar.date=calRoundDate(52);
      const shl=state.teams.filter(t=>leagueOf(t.name)==='SHL');
      const slots=[...shl.filter(t=>t.name!=='HV71')];slots.splice(9,0,shl.find(t=>t.name==='HV71'));
      slots.forEach((t,i)=>Object.assign(t,{pts:[100,99,93,91,88,84,83,82,81,80,80,79,75,72][i],gp:51,gf:135-i,ga:127}));
      for(const g of state.schedule)if(g.round<52&&!g.seriesId)Object.assign(g,{played:true,homeGoals:2,awayGoals:1});
      leagueStatsUI.league='HA';render();""")
    before=page.evaluate("JSON.stringify({date:state.calendar.date,round:state.round,fixture:currentSeasonFixture(),points:team('HV71').pts})")
    pulse.locator('summary').click()
    race=page.get_by_role('region',name='Streckstriden',exact=True)
    expect(race.get_by_role('heading',name='Sista omgången')).to_be_visible()
    expect(race.get_by_role('table').get_by_role('row')).to_have_count(5)
    expect(race.get_by_role('heading',name='Andra matcher att följa')).to_be_visible()
    assert race.locator('li').count()>0
    assert page.evaluate("JSON.stringify({date:state.calendar.date,round:state.round,fixture:currentSeasonFixture(),points:team('HV71').pts})")==before
    for width,height in [(1366,768),(1920,1080),(390,844)]:
        page.set_viewport_size({'width':width,'height':height})
        assert race.evaluate("el=>el.scrollWidth<=el.clientWidth+2")
    race.get_by_role('button',name='Se SHL-tabellen').click()
    assert page.evaluate("state.page==='table'&&leagueStatLeague()==='SHL'")
    page.set_viewport_size({'width':1366,'height':768})
    page.evaluate("deskNavigate('schedule')")
    preview=page.get_by_role('region',name='Matchförberedelser')
    # Open the match-day preview without starting the match.
    if not preview.is_visible():
        page.evaluate("deskNavigate('match')")
    expect(preview).to_be_visible()
    card=preview.locator('details.hm-season-race')
    card.locator('summary').click()
    expect(card.get_by_role('heading',name='Sista omgången')).to_be_visible()
    assert page.evaluate("JSON.stringify({date:state.calendar.date,round:state.round,fixture:currentSeasonFixture(),points:team('HV71').pts})")==before
    assert not errors,errors
    print('End-of-season scenarios in World and match preview, early-season gating, SHL table link and desktop/mobile layout verified')
    browser.close()
