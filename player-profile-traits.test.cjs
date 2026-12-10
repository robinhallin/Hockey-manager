const test=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');
const {Match}=require('./ice-engine/match.js');

test('only eligible, distinct training days teach a trait; the same junior keeps it after a loan and promotion',()=>{
 const app=boot(),{run,get}=app;
 run(`startCareerWithClub('HV71');state.calendar.date='2026-07-16';globalThis.j=state.juniors.roster.find(p=>p.pos==='C');globalThis.id=j.id;
  globalThis.date=state.calendar.date;globalThis.valid=new Set();globalThis.train=()=>profileTraitPracticeSession({type:'skills'},valid);
  deskOpenPlayer(id);`);
 assert.match(get('#content').innerHTML,/Spara dragplan/);
 assert.equal(run("profileTraitPlan(id,'quickShot')"),true);
 run("train();train();profileTraitPracticeSession({type:'recovery'},valid)");
 assert.equal(run('j.profileTraitPractice.sessions'),1);
 run("globalThis.to=Object.keys(JUNIOR_LOANS)[0];juniorLoan(id,to);state.calendar.date=calAdd(date,1);train();");
 assert.equal(run('j.profileTraitPractice.sessions'),1);
 run(`juniorRecall(id);
  for(let n=2;n<=8;n++){state.calendar.date=calAdd(date,n);train();}
  j.academy.seniorContract=true;juniorPromote(id);save();`);
 assert.equal(run('playerById(id)===j'),true);
 assert.equal(run('j.profileTrait'),'quickShot');
 assert.equal(run('j.profileTraitPractice'),undefined);
 assert.ok(run("['trait','junior-loan','junior-return','promotion'].every(k=>careerHistoryPlayer(j).some(e=>e.type===k && e.playerId===id))"));
 assert.equal(run("NewIceSeason.adaptClub(managerClub(),managerRoster().map(p=>p===j?{...p,overall:99}:p)).lines.flat().find(p=>p.id===String(id)).puckTrait"),'quickShot');
 const loaded=boot(app.storage.value);
 assert.equal(loaded.run('playerById('+JSON.stringify(run('id'))+').profileTrait'),'quickShot');
 assert.doesNotThrow(()=>loaded.run('validateSaveText(saveExportText())'));
 run(`state.calendar.date='2026-08-03';j.age=19;j.nhlDraft={year:2026,club:'Seattle Kraken',round:2,overall:42,expires:'2030-06-30'};
   for(const k of Object.keys(j.attributes))j.attributes[k]=13;
   state.money=1e9;state.season.nextWageLimit=1e9;state.boardPlan.offer.wageLimit=1e9;
   globalThis.offer=naOffer(j,managerClub());`);
 assert.ok(run('offer'));
 assert.equal(run("naAnswer(offer.id,'move')"),true);
 run("state.calendar.date=offer.dueDate;naProcessOffers(state.calendar.date)");
 assert.equal(run('state.northAmerica.abroad.some(p=>p===j)'),true);
 run(`globalThis.peer=JSON.parse(JSON.stringify(j));peer.id='tracked-ahl-peer';peer.name='Testspelare AHL';
  state.northAmerica.abroad.push(peer);deskOpenPlayer(j.id);playerProfileJump('history');`);
 assert.equal(run('playerProfilePeers(j,naLocation(j)).some(p=>p.id===peer.id)'),true);
 assert.match(get('#content').innerHTML,/Bläddra bland bevakade spelare i klubben/);
 run(`j.naSeasons=[{year:2026,club:naLocation(j),league:'AHL',stage:'regular',games:3,goals:2,assists:1,seconds:3600}];render()`);
 assert.match(get('#content').innerHTML,/Registrerade säsonger i Nordamerika/);
 run('state.northAmerica.abroad=state.northAmerica.abroad.filter(p=>p!==peer)');

 run("state.calendar.date=calAdd(j.naContract.end,1);state.season.year=Number(state.calendar.date.slice(0,4));naExpire(j);");
 assert.equal(run('worldIsFree(id)'),true);
 assert.equal(run("transferRecruitPlayer(j,WORLD_FREE,managerClub(),0,900000,2,'Breddspelare')"),true);
 assert.equal(run('playerById(id)===j && j.profileTrait==="quickShot"'),true);
 assert.ok(run("['junior-loan','junior-return','promotion','nhl-contract','nhl-expiry','transfer'].every(k=>careerHistoryPlayer(j).some(e=>e.type===k && e.playerId===id))"));
});

test('same opportunity produces different shot choices without changing shot quality',()=>{
 const scenario=(trait,rnd)=>{
  const game=new Match({seed:2718});
  const carrier=game.skaters(0).find(a=>a.role==='C');
  carrier.x=47;carrier.y=15;
  for(const s of game.skaters(1)){s.x=24;s.y=3;}
  for(const s of game.skaters(0))if(s!==carrier){s.x=48;s.y=23;}
  if(trait)game.player(carrier).puckTrait=trait;
  game.rnd=()=>rnd;
  game.decision(carrier);
  return {attempts:game.s.teams[0].totals.attempts,quality:game.s.puck.release?.quality};
 };
 assert.equal(scenario('quickShot',.6).attempts,1);
 assert.equal(scenario('extraPass',.6).attempts,0);
 assert.equal(scenario(null,.6).attempts,0);
 const neutral=scenario(null,.2),fast=scenario('quickShot',.2);
 assert.equal(fast.quality,neutral.quality);
 assert.equal(fast.attempts,1);
});
