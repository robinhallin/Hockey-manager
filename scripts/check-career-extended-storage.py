"""Real Chromium quota, recoverable migration, atomic swaps and old-browser storage."""
from functools import partial
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

root = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server'])
    origin = f'http://127.0.0.1:{server.server_port}/'
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    a = context.new_page()
    errors = []
    a.on('pageerror', lambda e: errors.append(str(e)))
    a.goto(origin, wait_until='load')
    a.evaluate("""() => {
      startCareerWithClub('AIK');state.money=3456789;
      careerStorage.setItem(PREVIOUS_CAREER_KEY,careerPack(JSON.stringify(state)));
      startCareerWithClub('HV71');state.money=8765432;
      careerStorage.setItem(CAREER_SAVE_KEY,careerPack(JSON.stringify(state)));
    }""")
    b = context.new_page()
    b.on('pageerror', lambda e: errors.append(str(e)))
    b.goto(origin, wait_until='load')
    assert b.evaluate("state.money") == 8765432
    a.evaluate("""() => {
      // The second tab's initial read may normalize its local copy.
      careerStorage.setItem(CAREER_SAVE_KEY,careerPack(JSON.stringify(state)));
      state.money=8765433;
      // Fill the true origin quota, leaving room for the marker but not the new snapshot.
      const current=localStorage.getItem(CAREER_SAVE_KEY),previous=localStorage.getItem(PREVIOUS_CAREER_KEY);
      const budget=5*1024*1024-current.length-previous.length-CAREER_SAVE_KEY.length-PREVIOUS_CAREER_KEY.length-256;
      localStorage.setItem('test-quota-reserve','a'.repeat(budget));
      let rng=314159;
      state.news=Array.from({length:10},()=>Array.from({length:3000},()=>{
        rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[(rng>>>0)%62];
      }).join(''));
      // Verify an ordinary packed write would really fail.
      const upgraded=careerPack(JSON.stringify(state));let blocked=false;
      try{localStorage.setItem(CAREER_SAVE_KEY,upgraded);}catch(e){blocked=e.name==='QuotaExceededError';}
      if(!blocked)throw new Error('test failed to reach the real browser quota');
      sessionStorage.setItem('expectedNews',String(careerStorageHash(JSON.stringify(state.news))));
    }""")
    assert a.evaluate("save({waitForCommit:true})")
    assert a.evaluate("careerLarge.values!==null&&!careerSavePending&&!careerSaveError")
    assert a.evaluate("careerRead(localStorage.getItem(CAREER_SAVE_KEY)).money") == 8765432
    assert a.evaluate("String(careerStorageHash(JSON.stringify(careerRead(careerStorage.getItem(CAREER_SAVE_KEY)).news)))===sessionStorage.expectedNews")
    stale_write = b.evaluate("async ()=>{try{return await save({waitForCommit:true});}catch(e){return e.name;}}")
    print(f'Pre-migration tab save result: {stale_write}',flush=True)
    assert stale_write is False or stale_write == 'CareerOtherTabError'
    assert b.evaluate("JSON.parse(saveExportText()).career.money")==8765432
    b.get_by_role('alert').get_by_text('En annan flik har en nyare sparning.',exact=False).wait_for()
    with b.expect_download() as downloaded:
        b.get_by_role('button',name='Ladda ner sparfil',exact=True).click()
    assert json.loads(downloaded.value.path().read_bytes())['career']['money']==8765432
    b.close()
    a.reload(wait_until='load')
    a.wait_for_function("typeof state!=='undefined'&&!careerSavePending")
    assert a.evaluate("managerClub()==='HV71'&&previousCareerName()==='AIK'&&state.money===8765433")
    assert a.evaluate("String(careerStorageHash(JSON.stringify(state.news)))===sessionStorage.expectedNews")
    # Two tabs opened *after* migration must also reject the older revision.
    b = context.new_page()
    b.goto(origin, wait_until='load')
    b.wait_for_function("typeof state!=='undefined'&&!careerSavePending")
    assert b.evaluate("state.money")==8765433
    assert a.evaluate("async ()=>{state.money=8765434;return await save({waitForCommit:true});}")
    assert b.evaluate("async ()=>{try{await save({waitForCommit:true});return false;}catch(e){return e.name;}}")=='CareerOtherTabError'
    assert b.evaluate("careerSaveErrorCode")== 'CareerOtherTabError'
    b.reload(wait_until='load')
    b.wait_for_function("typeof state!=='undefined'&&!careerSavePending")
    assert b.evaluate("state.money===8765434&&previousCareerName()==='AIK'")
    b.close()
    # Cause the write of the second slot to abort inside Chromium, not just
    # a failed precheck. Neither persisted career should be changed.
    a.evaluate("""() => {
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value,key){
       const result=put.call(this,value,key);
       if(key===careerDBSlot(PREVIOUS_CAREER_KEY))this.transaction.abort();
       return result;
      };
      globalThis.restorePut=()=>{IDBObjectStore.prototype.put=put;};
    }""")
    a.get_by_role('button',name='Öppna föregående karriär · AIK').click()
    a.get_by_role('alert').get_by_text('Den föregående karriären kunde inte öppnas.',exact=False).wait_for()
    assert a.evaluate("managerClub()==='HV71'&&previousCareerName()==='AIK'")
    a.evaluate("restorePut()")
    a.get_by_role('button',name='Öppna föregående karriär · AIK').click()
    a.wait_for_function("!careerSlotBusy&&managerClub()==='AIK'")
    a.reload(wait_until='load')
    a.wait_for_function("typeof state!=='undefined'&&!careerSavePending")
    assert a.evaluate("managerClub()==='AIK'&&previousCareerName()==='HV71'&&state.money===3456789")
    a.get_by_role('button',name='Öppna föregående karriär · HV71').click()
    a.wait_for_function("!careerSlotBusy&&managerClub()==='HV71'")
    assert a.evaluate("String(careerStorageHash(JSON.stringify(state.news)))===sessionStorage.expectedNews")
    assert a.evaluate("localStorage.getItem('test-quota-reserve')!==null")
    # The FM coaching action and the native match transaction must also
    # wait for the real database acknowledgement.
    a.evaluate("""preseasonConfigure('balanced','manager','rotation','manager','assistant');ensureLines();
    const f=state.calendar.friendlies.find(x=>x.club===managerClub());
    state.calendar.date=calAdd(f.date,-4);state.training.calendarKey=null;state.training.day=0;
    ensureTrainingData();state.training.plan=[{type:'skills',intensity:'normal'},{type:'skills',intensity:'normal'},{type:'recovery',intensity:'light'},{type:'matchprep',intensity:'light'}];
    state.training.assistantOwner='manager';state.calendar.plans={};deskNavigate('tactics')""")
    a.get_by_role('button',name='Matchplan',exact=True).click()
    form=a.get_by_role('region',name='Träningspass inför nästa match').locator('form').first
    day=a.evaluate('coachPrepSlots()[0].date')
    form.get_by_label('Välj pass').select_option('powerplay')
    form.get_by_role('button',name='Planera',exact=True).click()
    a.get_by_text('Powerplay sparat',exact=False).wait_for()
    assert a.evaluate("(day)=>careerRead(careerStorage.getItem(CAREER_SAVE_KEY)).calendar.plans[day].type", day)=='powerplay'
    a.evaluate("""for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
      state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();
      createMatch();deskNavigate('match')""")
    a.locator('#match-tab-settings').click()
    a.locator('#ice-pilot-engine-choice').select_option('spatial')
    a.wait_for_function('!careerSlotBusy&&state.domesticMatchEngine==="spatial"')
    a.locator('#match-play').click()
    a.wait_for_function('!careerSlotBusy&&state.live.icePilot?.snapshot.liveTicks>120',timeout=20000)
    a.locator('#ice-pilot-play').click()
    a.wait_for_function('!careerSavePending')
    time=a.evaluate('state.live.icePilot.snapshot.liveTicks')
    a.reload(wait_until='load')
    a.locator('.career-resume').click()
    a.evaluate("deskNavigate('match')")
    assert a.evaluate('state.live.icePilot.snapshot.liveTicks')==time
    played_round=a.evaluate('state.round')
    a.locator('#ice-pilot-fast').click()
    a.wait_for_function("""!careerSlotBusy&&state.live.finished&&state.live.icePilot.applied&&
      careerRead(careerStorage.getItem(CAREER_SAVE_KEY)).live.icePilot.applied""",timeout=60000)
    assert a.evaluate('(round)=>state.schedule.filter(g=>g.round===round&&g.statsRecorded).length',played_round) == 14
    assert not errors, errors
    # Do not silently restore stale legacy data when an extended save exists
    # but the browser temporarily refuses the database.
    a.add_init_script("""Object.defineProperty(window,'indexedDB',{value:{open(){throw new DOMException('Blocked','SecurityError')}}})""")
    a.reload(wait_until='load')
    a.get_by_role('alert').get_by_text('Webbläsarens större sparutrymme kunde inte öppnas.',exact=False).wait_for()
    assert a.evaluate("!state.careerStarted&&careerLoadIssue!==null")
    assert not errors, errors
    # Upgrade an already-migrated v1 database without changing the saved
    # bytes; the former database version can no longer open and write.
    old = browser.new_page()
    old.goto(origin, wait_until='load')
    old.evaluate("""async ()=>{
      startCareerWithClub('AIK');state.money=112211;
      const previous=JSON.stringify(state);
      startCareerWithClub('HV71');state.money=443344;
      const current=JSON.stringify(state);
      const db=await new Promise((resolve,reject)=>{
       const request=indexedDB.open('hockey-manager-careers-v1',1);
       request.onupgradeneeded=()=>request.result.createObjectStore('careers');
       request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
      });
      await new Promise((resolve,reject)=>{
       const tx=db.transaction('careers','readwrite'),store=tx.objectStore('careers');
       store.put(current,CAREER_SAVE_KEY);store.put(previous,PREVIOUS_CAREER_KEY);
       tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      });
      db.close();localStorage.setItem(careerDBMarker(),'1');
    }""")
    old.reload(wait_until='load')
    old.wait_for_function("typeof state!=='undefined'")
    assert old.evaluate("state.money===443344&&previousCareerName()==='AIK'&&careerLarge.db.version===2")
    assert old.evaluate("""()=>new Promise(resolve=>{
      const r=indexedDB.open('hockey-manager-careers-v1',1);
      r.onerror=()=>resolve(r.error.name);r.onsuccess=()=>resolve('opened');
    })""")=='VersionError'
    print('Chromium: stale tabs cannot overwrite a newer save; true quota fallback, exact progress, both slots, aborted atomic swap, coaching, 2D result and inaccessible-database recovery.')
    browser.close()
