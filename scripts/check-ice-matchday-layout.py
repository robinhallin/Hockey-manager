"""Desktop-first match view: real controls, keyboard tabs, compact widths."""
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
    page=browser.new_page(viewport={'width':1440,'height':900})
    page.set_default_timeout(12000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(url,wait_until='load')
    page.evaluate("""() => {startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();createMatch();deskNavigate('match');}""")
    page.locator('#ice-pilot-activate').click()
    root=page.locator('#ice-pilot-root')
    scoreboard=root.locator('.ice-pilot-scoreboard')
    assert 'HV71' in scoreboard.inner_text() and 'Björklöven' in scoreboard.inner_text()
    assert root.locator('.ice-pilot-match canvas').is_visible()
    assert root.locator('#ice-pilot-shots').inner_text()=='0 – 0'
    coach=root.get_by_role('tab',name='Taktik')
    log=root.get_by_role('tab',name='Matchlogg')
    coach.focus()
    coach.press('End')
    assert log.get_attribute('aria-selected')=='true'
    assert page.evaluate("document.activeElement.id")== 'ice-pilot-tab-log'
    assert not root.locator('#ice-pilot-timeout').is_visible()
    page.evaluate("""() => {
      const rec=state.live.icePilot,s=rec.snapshot,g=NewIce.Match.restore(s);
      g.s.phase='ice';
      const other=g.skaters(1-rec.ownSide)[0];
      g.s.delayedPenalty={id:other.id,side:other.side,name:g.player(other).name};g.recordControl(other,'duel');
      Object.assign(s,g.s);save({normalize:false});render();
    }""")
    assert root.locator('#ice-pilot-penalties').inner_text().endswith('2:00')
    assert 'utvisas' in root.locator('#ice-pilot-log').inner_text()
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    page.evaluate("deskNavigate('match')")
    assert log.get_attribute('aria-selected')=='true'
    assert root.locator('#ice-pilot-log').is_visible()
    log.focus()
    log.press('Home')
    assert coach.get_attribute('aria-selected')=='true'
    assert not root.locator('#ice-pilot-timeout').is_visible()
    coach.press('ArrowRight')
    assert root.locator('#ice-pilot-timeout').is_visible()
    root.get_by_role('tab',name='Bänk').press('Home')
    root.locator('#ice-pilot-plan-press').click()
    assert root.locator('#ice-pilot-plan-press').get_attribute('aria-pressed')=='true'
    boxes=[]
    for width in [1600,1366,1024,800,412]:
        page.set_viewport_size({'width':width,'height':900})
        box=root.evaluate("""e=>({outer:e.getBoundingClientRect().width,inner:e.scrollWidth,
          pitch:e.querySelector('canvas').getBoundingClientRect().width,
          side:e.querySelector('.ice-pilot-desk').getBoundingClientRect().width})""")
        assert box['inner']<=box['outer']+2,(width,box)
        assert box['pitch']>=230,(width,box)
        boxes.append([width,round(box['pitch']),round(box['side'])])
    page.set_viewport_size({'width':1440,'height':900})
    root.locator('#ice-pilot-speed').select_option('32')
    root.locator('#ice-pilot-play').click()
    page.wait_for_function('state.live.icePilot.snapshot.liveTicks>120',polling=100)
    root.locator('#ice-pilot-play').click()
    assert page.evaluate("document.activeElement.id")== 'ice-pilot-play'
    evidence=os.environ.get('ICE_SCREENSHOT')
    if evidence:page.screenshot(path=evidence)
    assert not errors,errors
    print('Layout, reporting, keyboard focus and real play verified:',boxes)
    browser.close()
