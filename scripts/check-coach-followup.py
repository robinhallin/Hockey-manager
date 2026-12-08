"""Use the published game entry point: change tactics, play, reload, finish."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
from threading import Thread
from time import monotonic
from playwright.sync_api import expect, sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

ROOT=Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=ROOT)) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
    p=b.new_page(viewport={'width':1366,'height':768})
    errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(url,wait_until='load')
    p.evaluate("""startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();
      createMatch();deskNavigate('match')""")
    p.locator('#match-tab-settings').click()
    p.locator('#ice-pilot-engine-choice').select_option('spatial')
    p.locator('#match-play').click()
    p.locator('#ice-pilot-play').click()
    p.get_by_role('tab',name='Taktik',exact=True).click()
    current=p.evaluate("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].plan")
    new='counter' if current!='counter' else 'protect'
    name=p.evaluate("(key)=>NewIce.tactics[key].label",new)
    p.locator('#ice-pilot-plan-'+new).click()
    region=p.get_by_role('region',name='Följ senaste taktikändringen')
    expect(region.get_by_text(name,exact=False)).to_be_visible()
    expect(p.locator('#ice-pilot-change-before')).to_have_text('För tidigt i matchen')
    expect(p.locator('#ice-pilot-change-after')).to_contain_text('Väntar')
    p.get_by_role('tab',name='Händelser',exact=True).click()
    p.locator('#ice-pilot-log-filter').select_option('coach')
    expect(p.locator('#ice-pilot-log')).to_contain_text(name)
    p.get_by_role('tab',name='Taktik',exact=True).click()
    p.locator('#ice-pilot-speed').select_option('32')
    deadline=monotonic()+80
    while not p.evaluate("!!NewIce.coachPlanPulse(state.live.icePilot.snapshot,state.live.icePilot.ownSide)?.after"):
        assert monotonic()<deadline, p.evaluate("({running:state.live.running,reason:state.live.pauseReason,ticks:state.live.icePilot.snapshot.liveTicks})")
        if not p.evaluate('state.live.running'):
            p.locator('#ice-pilot-play').click()
        p.wait_for_timeout(250)
    if p.evaluate('state.live.running'):
        p.locator('#ice-pilot-play').click()
    expect(p.locator('#ice-pilot-change-after')).to_have_text(re.compile(r'^\d+ – \d+'))
    box=region.bounding_box()
    panel=p.locator('#ice-pilot-panel-coach').bounding_box()
    assert box and panel and box['y']+box['height']<=panel['y']+panel['height']+1,(box,panel)
    if os.environ.get('HM_COACH_SCREENSHOT'):
        p.screenshot(path=os.environ['HM_COACH_SCREENSHOT'])
    expected=p.evaluate("JSON.stringify(NewIce.coachPlanPulse(state.live.icePilot.snapshot,state.live.icePilot.ownSide))")
    p.reload(wait_until='load')
    p.locator('.career-resume').click()
    p.evaluate("deskNavigate('match')")
    assert p.evaluate("JSON.stringify(NewIce.coachPlanPulse(state.live.icePilot.snapshot,state.live.icePilot.ownSide))")==expected
    p.locator('#ice-pilot-fast').click()
    p.wait_for_function('state.live.finished',timeout=120000,polling=200)
    p.locator('#match-tab-report').click()
    report=p.get_by_role('region',name='Dina spelsättsbyten')
    expect(report.get_by_text(name,exact=False)).to_be_visible()
    assert p.evaluate("(name)=>analysisLiveReport().events.filter(e=>e.coachPlan&&e.side==='own'&&e.text.endsWith(name)&&e.evidence?.after).length===1",name)
    assert not errors,errors
    print('Coach choices, live measured window, filter, exact reload and saved report verified')
    b.close()
