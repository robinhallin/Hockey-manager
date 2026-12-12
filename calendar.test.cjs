// Match fixtures below explicitly set match day; daily progression is tested in daily-manager.test.cjs.
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
// Legacy saved matches remain supported; current broadcast coverage is in career-match suites.
const {bootLegacy:boot}=require('./scripts/career-test-fixture.cjs');
const {run,storage}=boot();run('startCareerWithClub("HV71")');
assert.equal(run('state.calendar.date'),'2026-09-23');
assert.equal(run('state.schedule.every(g=>/^202[67]-/.test(g.date))'),true);
run('globalThis.dateBefore=state.calendar.date;globalThis.historyBefore=state.training.history.length;runTrainingSession()');
assert.equal(run('state.calendar.date'),'2026-09-24');assert.equal(run('state.training.history.length-historyBefore'),1);
run('save();render()');assert.equal(run('state.calendar.date'),'2026-09-24');
const reloaded=boot(storage.value);assert.equal(reloaded.run('state.calendar.date'),'2026-09-24');
// Next event advances planned days and halts at the match, with no automatic fixture result.
run('calendarContinue()');assert.equal(run('state.calendar.date'),'2026-09-25');run('calendarContinue();calendarContinue()');assert.equal(run('state.calendar.date'),'2026-09-26');assert.equal(run('state.page'),'match');assert.equal(run('state.teams.some(t=>t.gp)'),false);
// A new buy bid cannot be sent if its earliest reply is after the registration deadline.
run('state.live=null;state.calendar.date="2027-02-14";state.money=1000000000;state.boardPlan.offer.wageLimit=1000000000;globalThis.target=state.clubRosters["AIK"].find(p=>p.pos==="B");target.transferListed=true;globalThis.dealCount=state.recruitment.deals.length;globalThis.placeBid=()=>submitRecruitOffer(target.id,recruitFee(target),recruitPlayerWishes(target).salary*2,2,"Nyckelspelare");placeBid()');
assert.equal(run('state.recruitment.deals.length'),run('dealCount'));
assert.match(run('state.recruitment.message'),/16 feb.*15 feb/);
run('state.calendar.date="2027-02-13";placeBid();globalThis.offer=state.recruitment.deals[0]');
assert.equal(run('state.recruitment.deals.length-dealCount'),1);
assert.equal(run('offer.dueDate'),'2027-02-15');
// Older careers can still contain a bid sent on the 14th. The existing registration guard must reject it.
run('state.calendar.date="2027-02-14";offer.dueDate="2027-02-16";calendarStep(true)');
assert.equal(run('offer.status'),'pending');
run('calendarStep(true)');
assert.equal(run('offer.status'),'rejected');assert.match(run('offer.reason'),/stängning/);assert.equal(run('getPlayerClub(target.id)'),'AIK');
run('dealCount=state.recruitment.deals.length;placeBid()');assert.equal(run('state.recruitment.deals.length'),run('dealCount'));
// Future agreement leaves ownership and current wages intact, then activates exactly once.
run('target.contractYears=1;submitFutureOffer(target.id,recruitPlayerWishes(target).salary*2,2,"Nyckelspelare");globalThis.future=state.recruitment.deals[0];future.rival=null;calendarStep(true);calendarStep(true)');
assert.equal(run('future.status'),'future_signed');assert.equal(run('getPlayerClub(target.id)'),'AIK');assert.equal(run('target.futureContract.buyer'),'HV71');assert.doesNotMatch(run('recruitDealsView()'),/undefined|NaN/);
run('state.season.phase="review";state.season.boardResult=[];beginPreseason()');assert.equal(run('getPlayerClub(target.id)'),'HV71');assert.equal(run('target.contractYears'),2);
run('globalThis.wages=annualWageCost();calendarActivateFuture()');assert.equal(run('annualWageCost()'),run('wages'));
assert.equal(run('Object.values(state.clubRosters).flat().filter(p=>samePlayerId(p.id,target.id)).length'),1);
// A full 2D preseason game keeps season standings and player production intact.
run('startCareerWithClub("HV71");useHistoricalCalendarFixture();calendarInitialPreseason();calendarBookFriendly("AIK","2026-08-04");globalThis.f=state.calendar.friendlies[0];calendarContinue();calendarContinue();calendarContinue();calendarContinue();if(!state.live)calendarPlayFriendly(f.id);globalThis.table=JSON.stringify(state.teams);globalThis.prod=JSON.stringify(Object.values(state.clubRosters).flat().map(p=>[p.id,p.goals||0,p.assists||0,p.games||0]));(!state.live&&(state.calendar.date=calendarTarget()),startMatch())');
assert.equal(run('state.live.friendly'),true);
run('for(let i=0;i<1800&&!state.live.finished;i++){if(!state.live.running){if(!medicalMatchReady()){medicalConcede();break;}state.live.running=true;}liveStep()}');
assert.equal(run('state.live.finished'),true);assert.equal(run('f.played'),true);
assert.equal(run('JSON.stringify(state.teams)'),run('table'));
assert.equal(run('JSON.stringify(Object.values(state.clubRosters).flat().map(p=>[p.id,p.goals||0,p.assists||0,p.games||0]))'),run('prod'));
assert.equal(run('state.round'),1);assert.equal(run('state.analysis.matches[0].friendly'),true);run('globalThis.afterFriendlyDate=state.calendar.date;state.season.phase="regular";calendarInitialPreseason()');assert.equal(run('state.calendar.date'),run('afterFriendlyDate'));run('state.season.phase="preseason"');
assert.equal(run('analysisSamples().length'),0);assert.ok(run('Object.values(state.live.iceTime).reduce((n,x)=>n+x,0)')>0);
// Back-to-back dates limit preparation. Existing partially played saves preserve result/time.
run('state.season.phase="regular";state.live=null;state.round=2;state.calendar.date="2026-09-11";state.training.calendarKey=null;state.training.day=0;ensureTrainingData()');assert.equal(run('trainingDays()'),1);
run('(state.calendar.date=calendarTarget(),createMatch());state.live.minute=12;state.live.hv=2;save()');const paused=boot(storage.value);
assert.equal(paused.run('state.live.minute'),12);assert.equal(paused.run('state.live.hv'),2);assert.equal(paused.run('state.live.running'),false);
// Export/import accepts our file, validates before changing state, and rejects injection/bad structure.
const text=run('saveExportText()');assert.equal(run(`validateSaveText(${JSON.stringify(text)}).managerClub`),'HV71');
assert.throws(()=>run('validateSaveText("{}")'));
assert.throws(()=>run(`validateSaveText(${JSON.stringify(text.replace('"HV71"','"<img src=x onerror=alert(1)>"'))})`));
run('saveFilePreview=validateSaveText(saveExportText());applyCareerImport()');assert.equal(run('state.managerClub'),'HV71');assert.equal(run('saveFilePreview'),null);assert.match(run('saveFileNotice'),/inläst/);
const oldSave=run('JSON.stringify(state)');run('saveFilePreview={...JSON.parse(JSON.stringify(state)),schedule:null};applyCareerImport()');assert.equal(run('JSON.stringify(state)'),oldSave);
run('globalThis.originalSet=localStorage.setItem;saveFilePreview=validateSaveText(saveExportText());localStorage.setItem=(k,v)=>{if(k===CAREER_SAVE_KEY)throw Error("quota");originalSet(k,v)};applyCareerImport();localStorage.setItem=originalSet');assert.match(run('saveFileNotice'),/avbröts/);
const single=boot();single.run('startCareerWithClub("HV71");useHistoricalCalendarFixture();calendarInitialPreseason();managerContinue()');assert.equal(single.run('state.calendar.date'),'2026-08-02');
const empty=boot();empty.run('showSaveFiles()');assert.doesNotMatch(empty.run('saveSettingsView()'),/undefined|NaN/);
console.log('PASS: dates, once-only training, event continuation, deadline boundaries, future arrivals, full 2D friendly/stat isolation, tight schedule, paused reload and safe save import/export.');
