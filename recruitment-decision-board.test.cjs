'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');
test('decision comparison joins observations, actual agent indications and own junior alternatives without spending',()=>{
 const {run:r}=boot(undefined,{production:true});
 r("startCareerWithClub('HV71');recruitPlanStart('F1',2027);globalThis.ids=getTransferMarketPlayers().filter(p=>p.pos==='C').slice(0,2).map(p=>p.id);ids.forEach(x=>rfCandidate(x));globalThis.p=findPlayerAnywhere(ids[0]);globalThis.cash=state.money");
 assert.equal(r("recruitDecisionPhase(p,'with')"),'Ej observerad');
 assert.match(r('recruitDecisionTwoYears(p)'),/Kontaktbesked behövs/);
 r("scoutObserve(p.id,state.calendar.date,{force:true});scoutingContact(p.id);state.calendar.date=scoutingOffice().contacts[p.id].due;scoutingDay()");
 assert.match(r("recruitDecisionPhase(p,'with')"),/\/20/);
 assert.notEqual(r("recruitDecisionPhase(p,'with')"),r("recruitDecisionPhase(p,'without')"));
 assert.match(r('recruitDecisionTwoYears(p)'),/Räkneexempel för ett köp nu, inget avtal/);
 assert.match(r('rfCompare()'),/Granska egna juniorer/);
 assert.equal(r("state.money===cash&&state.recruitment.deals.length===0"),true);
 r('rfGoCandidate(ids[0])');
 assert.equal(r('recruitHub.reportFocus.id'),r('rfActive().id'));
 assert.equal(r('String(recruitHub.player)'),r('String(ids[0])'));
});
