const test=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('observed development survives save and promotion; no values are backfilled or exposed elsewhere',()=>{
 const app=boot(),{run,get}=app;
 run("startCareerWithClub('HV71');globalThis.p=managerRoster().find(p=>p.pos==='C');globalThis.id=p.id;deskOpenPlayer(id);playerProfileJump('development')");
 assert.match(get('#content').innerHTML,/Inga observationer/);
 assert.equal(run('state.profileDevelopment'),undefined);
 run('globalThis.d=state.calendar.date;profileDevelopmentCapture();p.attributes.skating=20;profileDevelopmentCapture()');
 assert.equal(run('state.profileDevelopment.players[id].length'),1);
 assert.notEqual(run('state.profileDevelopment.players[id][0].values.skating'),20);
 run('state.calendar.date=calAdd(d,7);profileDevelopmentCapture();render()');
 assert.match(get('#content').innerHTML,/polyline/);
 assert.equal(run('state.profileDevelopment.players[id][1].values.skating'),20);
 assert.equal(run('profileDevelopmentSet(id,"attribute","constructor")'),false);
 run(`globalThis.j=state.juniors.roster.find(p=>p.attributes&&p.id!==id);
   if(j){profileDevelopmentCapture();globalThis.jId=j.id;j.academy.seniorContract=true;juniorPromote(j.id);calendarStep(true);}`);
 assert.ok(run('j&&jId'),'career fixture has a junior');
 assert.equal(run('state.profileDevelopment.players[jId].map(r=>r.level).join(",")'),'J20,J20,Senior');
 run('validateProfileDevelopment(state);save()');
 const loaded=boot(app.storage.value);
 const id=JSON.stringify(run('id'));
 assert.equal(loaded.run('state.profileDevelopment.players['+id+'].length'),2);
 loaded.run('state.profileDevelopment.players['+id+'][0].values.skating=99');
 assert.throws(()=>loaded.run('validateProfileDevelopment(state)'),/Ogiltiga utvecklingsobservationer/);
});
