'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');
test('ongoing screening checks after reload, spends once within its own cap and waits when full',()=>{
 const a=boot(undefined,{production:true}),r=a.run;
 r("startCareerWithClub('HV71');recruitPlanStart('F1',2027);globalThis.f=rfActive();globalThis.cash=state.money");
 assert.equal(r("recruitPlanMarketDraft(f.id,'FIN',3500000,{minAge:19,maxAge:35,priority:'ongoing',budget:100000})"),true);
 assert.equal(r("f.marketCampaign===undefined&&state.money===cash"),true);
 assert.equal(r('scoutingStart()'),true);
 assert.equal(r("f.marketCampaign.spent===0&&f.marketCampaign.budget===100000&&scoutingOffice().jobs[0].marketScreen.minAge===19"),true);
 r("globalThis.earliest=scoutingOffice().jobs[0].next;state.calendar.date=earliest;scoutingDay();save()");
 const l=boot(a.storage.value,{production:true}).run;
 l("globalThis.f=rfActive();state.calendar.date=f.marketCampaign.next;globalThis.cash=state.money;scoutingDay()");
 assert.equal(l("scoutingOffice().jobs.filter(j=>j.focusId===f.id).length"),2);
 assert.equal(l("f.marketCampaign.spent===cash-state.money&&f.marketCampaign.spent<=f.marketCampaign.budget"),true);
 assert.equal(l("f.candidates.every(x=>{const p=findPlayerAnywhere(x.id);return p.age>=19&&p.age<=35&&scoutingRegion(p)==='FIN'})"),true);
 l("globalThis.spent=f.marketCampaign.spent;scoutingDay();state.calendar.date=f.marketCampaign.next;scoutingDay()");
 assert.equal(l("scoutingOffice().jobs.filter(j=>j.focusId===f.id).length"),2);
 assert.equal(l('f.marketCampaign.spent===spent'),true);
 assert.equal(l('recruitScreenToggle(f.id)'),true);
 assert.equal(l('rfActive().marketCampaign.paused'),true);
});
test('a background continuation preserves another focus manual quote',()=>{
 const {run:r}=boot(undefined,{production:true});
 r("startCareerWithClub('HV71');recruitPlanStart('F1',2027);globalThis.f=rfActive();recruitPlanMarketDraft(f.id,'FIN',3500000,{priority:'ongoing',budget:150000});scoutingStart();state.calendar.date=scoutingOffice().jobs[0].next;scoutingDay();recruitPlanStart('F2',2027);recruitPlanMarketDraft(rfActive().id,'HA',3500000);globalThis.manual=scoutDesk.draft");
 assert.equal(r("manual?.marketScreen?.market"),'HA');
 r("state.calendar.date=f.marketCampaign.next;scoutingDay()");
 assert.equal(r("scoutingOffice().jobs.some(j=>j.focusId===f.id&&j.automatic)"),true);
 assert.equal(r("scoutDesk.draft===manual"),true);
});
test('uncertainty distinguishes unknown from known and high priority has an explicit quote',()=>{
 const {run:r}=boot(undefined,{production:true});
 r("startCareerWithClub('HV71');recruitPlanStart('F1',2027);recruitPlanMarketDraft(rfActive().id,'FIN',3500000,{priority:'high',attribute:'passing',minimum:15});globalThis.d=scoutDesk.draft;globalThis.p=findPlayerAnywhere(d.players[0]);globalThis.a=scoutingQuote(d.players,d.method,d.person);globalThis.q=recruitScreenQuote(d.players,d.method,d.person,d.marketScreen)");
 assert.equal(r("recruitScreenFit(p,d.marketScreen).key"),'unknown');
 assert.equal(r('q.fee===Math.ceil(a.fee*1.25)&&q.interval>=7&&q.interval<a.interval'),true);
 assert.equal(r("scoutingStart()"),true);
 assert.equal(r("scoutingOffice().jobs[0].fee===q.fee&&scoutingOffice().jobs[0].interval===q.interval"),true);
});
