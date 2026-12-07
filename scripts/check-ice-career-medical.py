"""Medical minute limits and substitution in a real disposable career."""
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
    page.add_init_script("""(() => {
         let now=0,id=0,q=[];
         window.requestAnimationFrame=f=>(q.push([++id,f]),id);
         window.cancelAnimationFrame=i=>{q=q.filter(z=>z[0]!==i)};
         window.pump=(n)=>{for(let i=0;i<n;i++){const f=q.shift();if(f)f[1](now+=75);}};
    })()""")
    page.goto(url,wait_until='load')
    ids=page.evaluate("""() => {startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();
      ensureLines();ensureMedical();
      const ids=[state.lines.goalie,state.lines.forwards[1]].map(String);
      for(const id of ids){
       const p=managerRoster().find(p=>String(p.id)===id);
       p.health.injury={type:'joint',name:'Ledbesvär',remaining:0,initial:8,readiness:85,source:'match'};
       p.health.clearance='limited';
      }
      createMatch();deskNavigate('match');
      return ids;
    }""")
    page.locator('#ice-pilot-activate').click()
    page.evaluate('pump(10)')
    assert '20:00' in page.locator('#ice-pilot-medical').inner_text() and '9:00' in page.locator('#ice-pilot-medical').inner_text()
    expected=page.evaluate("""() => {
      const rec=state.live.icePilot,s=rec.snapshot,g=NewIce.Match.restore(s),own=rec.ownSide;
      g.s.period=2;g.s.elapsed=2000;g.s.liveTicks=26000;g.s.phase='ice';
      const limits=g.team(own).players.filter(p=>p.limitTicks!=null);
      for(const p of limits){
       if(!g.actor(p.id))throw Error('limited player is not starting');
       g.s.playerStats[p.id].iceTicks=p.limitTicks-1;
      }
      Object.assign(s,g.s);
      for(const x of rec.roundPlan){x.fixture.periodSeconds=20;x.fixture.overtimeSeconds=10;}
      delete rec.roundResults;
      save({normalize:false});
      return Object.fromEntries(limits.map(p=>[p.rosterId,p.limitTicks*.05]));
    }""")
    assert set(ids)==set(expected)
    # Reload so background jobs use the test's shortened frozen schedule.
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    page.evaluate("deskNavigate('match');pump(8)")
    page.locator('#ice-pilot-play').click()
    page.evaluate('pump(10)')
    assert 'istidsgräns' in page.locator('#ice-pilot-info').inner_text()
    assert page.evaluate('!state.live.running')
    assert page.locator('#ice-pilot-medical').inner_text().count('spelar inte mer')==2
    page.reload(wait_until='load')
    page.locator('.career-resume').click()
    page.evaluate("deskNavigate('match');pump(8)")
    assert page.locator('#ice-pilot-medical').inner_text().count('spelar inte mer')==2
    page.locator('#ice-pilot-fast').click()
    page.wait_for_function('state.live.finished',polling=100,timeout=90000)
    assert page.evaluate('([a,b])=>state.live.iceTime[a]===1200&&state.live.iceTime[b]===540',ids)
    assert set(page.evaluate('state.live.medicalLimited'))==set(ids)
    assert page.evaluate("""() => {const a=analysisLiveReport(),m=state.live;
      const back=m.icePilot.snapshot.result.playerLines[m.icePilot.ownSide].filter(x=>x.role==='G'&&x.iceTicks>0);
      return a.events.filter(e=>e.text.includes('istidsgräns')).length===2&&back.length===2&&m.leagueBox.saved;
    }""")
    assert not errors,errors
    print('limited starter and skater stop at 20:00 and 9:00; reserve, report and reload verified')
    browser.close()
