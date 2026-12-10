const test=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('profile filters use the represented club and avoid aggregate numbers not recorded for the complete selection',()=>{
 const {run,get}=boot();
 run(`startCareerWithClub('HV71');globalThis.p=managerRoster()[0];globalThis.rival=Object.keys(state.clubRosters).find(c=>c!==managerClub());
   globalThis.match=(id,date,club,home,stage,extra={})=>({id,date,year:2026,club:'HV71',opponent:rival,own:3,against:2,finished:true,home,stage,performance:{rows:[{id:p.id,club,seconds:1900,goals:1,assists:1,shots:4,xG:.7,score:7}]},...extra});
   state.analysis.matches=[
    match('one','2026-10-25','HV71',true,'Grundserie'),match('two','2026-10-24',rival,false,'Grundserie'),
    match('friendly','2026-10-23','HV71',true,'Träningsmatch'),match('partial','2026-10-22','HV71',true,'Grundserie',{partial:true}),
    match('unknown','2026-10-21','HV71',undefined,'Grundserie')];
   deskOpenPlayer(p.id);playerProfileJump('performance');profileMatchFilterSet('stage','regular');profileMatchFilterSet('venue','home');`);
 assert.equal(run("profileMatchSelection(p).rows.map(r=>r.match.id).join(',')"),'one,two,partial');
 assert.equal(run("profileMatchSelection(p).rows[1].context.opponent"),'HV71');
 assert.equal(run("profileMatchAggregate(profileMatchSelection(p).rows).games"),2);
 assert.equal(run("profileMatchAggregate(profileMatchSelection(p).rows).xG"),1.4);
 assert.ok(run("profileMatchAggregate(profileMatchSelection(p).rows).points60>3"));
 run("delete state.analysis.matches[1].performance.rows[0].xG;render()");
 assert.equal(run("profileMatchAggregate(profileMatchSelection(p).rows).xG"),null);
 assert.doesNotMatch(get('#content').innerHTML,/xG:/);
 assert.equal(run("profileMatchFilterSet('venue','constructor')"),false);
 run("medicalReport(p.name+': skada','Enbart rätt spelare ska se detta.',p.id);medicalReport('Annan','ANNAN PRIVAT',managerRoster()[1].id);playerProfileJump('health');");
 assert.match(get('#content').innerHTML,/Enbart rätt spelare/);
 assert.doesNotMatch(get('#content').innerHTML,/ANNAN PRIVAT/);
 assert.equal(run("state.medical.history[1].date"),run("state.calendar.date"));
});
