"""Actual timeout and goalie controls in a disposable local career."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

ROOT = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT))) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/?icePilot=1'
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
    page=browser.new_page(viewport={'width':1366,'height':768})
    page.set_default_timeout(12000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(url,wait_until='load')
    page.evaluate("""() => {startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();createMatch();deskNavigate('match');}""")
    page.locator('#ice-pilot-activate').click()
    page.get_by_role('tab',name='Bänk').click()
    selector=page.locator('#ice-pilot-goalie')
    timeout=page.locator('#ice-pilot-timeout')
    assert selector.is_disabled() and timeout.is_disabled()
    expected=page.evaluate("""() => {
      const rec=state.live.icePilot,s=rec.snapshot,g=NewIce.Match.restore(s),own=rec.ownSide;
      g.s.period=3;g.s.elapsed=16000;g.s.liveTicks=64000;g.s.phase='ice';
      const other=g.skaters(1-own)[0];g.team(1-own).penalties.push({id:other.id,left:800});
      g.whistle('Offside',1-own,24,8);Object.assign(s,g.s);
      save({normalize:false});render();
      return [s.elapsed,s.teams[1-own].penalties[0].left];
    }""")
    assert timeout.is_enabled() and selector.is_enabled()
    timeout.click()
    selector.select_option('pull')
    assert timeout.is_disabled()
    assert 'Begärt' in page.locator('#ice-pilot-goalie-note').inner_text()
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    page.evaluate("deskNavigate('match')")
    assert selector.input_value()=='pull' and timeout.is_disabled()
    assert page.evaluate("""() => {const rec=state.live.icePilot,s=rec.snapshot;
        return [s.elapsed,s.teams[1-rec.ownSide].penalties[0].left];}""")==expected
    page.evaluate("""() => {
      const rec=state.live.icePilot,s=rec.snapshot,g=NewIce.Match.restore(s),own=rec.ownSide;
      g.setFaceoff();g.s.phase='ice';g.recordControl(g.skaters(own)[0],'faceoff');g.s.puck.x=own===0?44:16;
      g.setGoalies();Object.assign(s,g.s);render();
    }""")
    assert 'Egen kasse tom' in page.locator('#ice-pilot-strength').inner_text()
    assert 'Tom kasse' in page.locator('#ice-pilot-goalie-note').inner_text()
    selector.select_option('keep')
    assert 'återvänder' in page.locator('#ice-pilot-goalie-note').inner_text()
    page.evaluate("""() => {const rec=state.live.icePilot,s=rec.snapshot,g=NewIce.Match.restore(s);
      g.setGoalies();Object.assign(s,g.s);render();}""")
    assert 'Egen kasse tom' not in page.locator('#ice-pilot-strength').inner_text()
    assert 'stannar i kassen' in page.locator('#ice-pilot-goalie-note').inner_text()
    assert not errors,errors
    print('timeout with frozen clocks and persisted recovery; armed pull, extra skater and safe return verified')
    browser.close()
