'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('three-year plan counts signed terms with an exclusive ending and keeps centers separate',()=>{
 const {run:r}=boot(undefined,{production:true});
 r(`startCareerWithClub('HV71');globalThis.players=managerRoster().filter(p=>p.pos==='C');
 players.forEach(p=>p.contractYears=1);
 globalThis.signing=findPlayerAnywhere(getTransferMarketPlayers().find(p=>p.pos==='C').id);
 signing.futureContract={buyer:'HV71',seller:getPlayerClub(signing.id),joinYear:2027,years:1,salary:700000,role:'Ordinarie'}`);
 assert.equal(r("recruitPlanDepth().map(x=>x.year).join()"),'2026,2027,2028');
 assert.equal(r("recruitPlanDepth()[1].lines.F1.player.id===signing.id"),true);
 assert.equal(r("recruitPlanDepth()[1].lines.F2.player===null"),true);
 assert.equal(r("recruitPlanDepth()[2].lines.F1.player===null"),true);
 assert.equal(r("recruitPlanStart('F1',2028)"),true);
 assert.equal(r('rfActive().profile+":"+rfActive().year'),'Spelfördelande center:2028');
 assert.equal(r("rfCandidate(getTransferMarketPlayers().find(p=>p.pos==='VF').id)"),false);
 assert.equal(r("recruitPlanStart('F2',2028)"),true);
 assert.equal(r("rfRows().filter(f=>f.year===2028).map(f=>f.slot).join()"),'F1,F2');
 assert.match(r('rfBoard()'),/Andracenter · Spelfördelande center/);
});

test('Finland market work previews before charging, then adds exact candidates and delivers to the same season',()=>{
 const a=boot(undefined,{production:true}),r=a.run;
 r("startCareerWithClub('HV71');recruitPlanStart('F1',2027);globalThis.cash=state.money");
 assert.equal(r("recruitPlanMarketDraft(rfActive().id,'FIN',3500000)"),true);
 assert.equal(r('state.money===cash&&rfActive().candidates.length===0&&scoutingOffice().jobs.length===0'),true);
 assert.equal(r("scoutDesk.draft.players.every(id=>{const p=findPlayerAnywhere(id);return p.pos==='C'&&scoutingRegion(p)==='FIN'&&!playerAssessment(p).known})"),true);
 assert.equal(r("scoutingStart()"),true);
 assert.equal(r("rfActive().candidates.length===scoutingOffice().jobs[0].players.length&&state.money===cash-scoutingOffice().jobs[0].fee"),true);
 assert.match(r('rfCompare()'),/Ej observerad/);
 r("globalThis.job=scoutingOffice().jobs[0];state.calendar.date=job.next;scoutingDay();save()");
 const l=boot(a.storage.value,{production:true}).run;
 l("globalThis.message=state.training.messages.find(m=>m.scoutDelivery);messageOpenContext(message.id)");
 assert.equal(l('rfActive().year'),2027);
 assert.match(l('rfCompare()'),/Matchning mot vår taktik/);
 assert.equal(l("rfActive().candidates.every(c=>scoutingRegion(findPlayerAnywhere(c.id))==='FIN')"),true);
});

test('points per 60 uses only sufficient current recorded ice time',()=>{
 const {run:r}=boot(undefined,{production:true});
 r("startCareerWithClub('HV71');globalThis.p=managerRoster().find(p=>p.pos==='C');globalThis.report={id:p.id,league:'SHL',club:'HV71',stage:'regular',games:5,goals:2,assists:2,seconds:7200};state.leagueStatistics.rows.test=report");
 assert.match(r('recruitPlanPublicStats(p)'),/2 P\/60/);
 r('report.partial=true');
 assert.match(r('recruitPlanPublicStats(p)'),/otillräcklig istid/);
});
