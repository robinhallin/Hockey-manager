"""Follow a genuine native-engine rival decision through live log and saved report."""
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
    page.evaluate("""startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();
      createMatch();deskNavigate('match')""")
    page.locator('#match-tab-settings').click()
    page.locator('#ice-pilot-engine-choice').select_option('spatial')
    page.locator('#match-play').click()
    expect(page.locator('#ice-pilot-root')).to_be_visible()
    event = page.evaluate("""async ()=>{
      const live=state.live, data=live.icePilot, own=data.ownSide, game=NewIce.Match.restore(data.snapshot);
      if(game.team(own).coach || !game.team(1-own).coach || !data.roundPlan.every(r=>r.fixture.teams.every(t=>Number.isFinite(t.coachRisk))))throw Error('Fel bänkstyrning');
      const initial=game.team(own).plan;
      let event;
      while(game.s.period<=3&&!['finished','shootout'].includes(game.s.phase)){
        if(game.s.phase==='intermission')game.startPeriod();
        game.step(100);
        event=game.s.timeline.find(e=>e.aiCoach&&e.side===1-own);
        if(event)break;
      }
      if(!event || game.team(own).plan!==initial || event.period!==3)throw Error('Matchen gav inget sent AI-beslut');
      data.snapshot=game.save();live.running=false;
      await save({normalize:false,waitForCommit:true});
      return {id:event.id,text:event.text,time:event.liveAt};
    }""")
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    page.evaluate("deskNavigate('match')")
    page.get_by_role('tab', name='Händelser', exact=True).click()
    expect(page.locator('#ice-pilot-log')).to_contain_text(event['text'])
    page.locator('#ice-pilot-log-filter').select_option('coach')
    expect(page.locator('#ice-pilot-log')).to_contain_text(event['text'])
    assert page.evaluate("(id)=>state.live.icePilot.snapshot.timeline.filter(e=>e.id===id).length",event['id'])==1
    page.locator('#ice-pilot-fast').click()
    page.wait_for_function('state.live.finished',timeout=120000,polling=200)
    page.locator('#match-tab-report').click()
    report=page.get_by_role('region',name='Motståndarens spelsättsbyten')
    expect(report.get_by_text(event['text'],exact=True)).to_be_visible()
    assert page.evaluate("(text)=>analysisLiveReport().events.filter(e=>e.text===text&&e.side==='opponent'&&e.aiCoach).length",event['text'])>=1
    assert not errors,errors
    print('Real HV71 rival decision: default and tactic event feeds, exact reload and saved report verified')
    browser.close()
