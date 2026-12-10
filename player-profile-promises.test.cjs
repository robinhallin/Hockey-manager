const test=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('powerplay conversations measure actual ice, not selected units or incomplete records',()=>{
 const app=boot(),{run,get}=app;
 run(`startCareerWithClub('HV71');ensureLines();ensureSpecialTeams();globalThis.p=managerRoster().find(q=>q.pos==='C');globalThis.id=p.id;
   deskOpenPlayer(id);playerProfileJump('person');globalThis.before=JSON.stringify(state.specialTeams);globalThis.trust=p.social.trust;
   globalThis.report=(id,sec,extra={})=>({id,date:state.calendar.date,finished:true,club:managerClub(),opponent:'Rögle',
     ppEvidenceVersion:1,strengthSeconds:{pp:55},players:[{id:p.id,profilePpSeconds:sec}],...extra});`);
 assert.match(get('#content').innerHTML,/Lova en chans i powerplay/);
 assert.equal(run("profilePpTalk(id,'promise')"),true);
 assert.equal(run("profilePpTalk(id,'promise')"),false);
 assert.equal(run('JSON.stringify(state.specialTeams)'),run('before'));
 run("profilePpAfterMatch(report('legacy',40,{ppEvidenceVersion:0}));profilePpAfterMatch(report('partial',40,{partial:true}));profilePpAfterMatch(report('no-pp',0,{strengthSeconds:{pp:10}}));");
 assert.equal(run('p.profilePpPromise.games.length'),0);
 run("profilePpAfterMatch(report('1',34));profilePpAfterMatch(report('1',34));profilePpAfterMatch(report('2',11));profilePpAfterMatch(report('3',32));");
 assert.equal(run('p.profilePpPromise.games.length'),3);
 assert.equal(run('p.profilePpPromise.status'),'kept');
 assert.equal(run('p.social.trust-trust'),5);
 run("messageOpenContext(state.training.messages[0].id)");
 assert.equal(run('profileWorkspace.tab'),'person');
 assert.match(get('#content').innerHTML,/Infriat/);
 assert.doesNotThrow(()=>run('validateSaveText(saveExportText())'));
 run('save()');
 const restored=boot(app.storage.value);
 assert.equal(restored.run('findPlayerAnywhere('+JSON.stringify(run('id'))+').profilePpPromise.status'),'kept');
});
test('failed and unmeasurable promises do not get the same outcome',()=>{
 const {run}=boot();
 run(`startCareerWithClub('HV71');globalThis.p=managerRoster().find(q=>q.pos==='C');globalThis.id=p.id;globalThis.trust=p.social.trust;
  profilePpTalk(id,'promise');
  for(const id of ['a','b','c'])profilePpAfterMatch({id,date:state.calendar.date,finished:true,club:managerClub(),opponent:'Rögle',ppEvidenceVersion:1,strengthSeconds:{pp:85},players:[{id:p.id,profilePpSeconds:0}]});`);
 assert.equal(run('p.profilePpPromise.status'),'broken');
 assert.equal(run('p.social.trust-trust'),-7);
 run("state.calendar.date=calAdd(state.calendar.date,8);profilePpTalk(id,'promise');state.calendar.date=calAdd(state.calendar.date,22);profilePpDay()");
 assert.equal(run('p.profilePpPromise.status'),'insufficient');
 assert.equal(run('p.social.trust-trust'),-7);
});
test('the match timer records only real own powerplay seconds and carries them into the report',()=>{
 const {run}=boot();
 run(`startCareerWithClub('HV71');state.calendar.date=calendarTarget();startMatch();pauseMatch();
 globalThis.eng=studioEngine();trackIceTime(90);
 eng.givePenalty(1,eng.skaters(1)[0].player.name);
 globalThis.active=eng.skaters(0).map(a=>String(a.player.id));
 globalThis.on=active[0];globalThis.bench=String(managerRoster().find(p=>p.pos!=='MV'&&!active.includes(String(p.id))).id);
 studioMirror(eng);trackIceTime(40);eng.endPenalty(true);studioMirror(eng);trackIceTime(20);
 globalThis.snap=analysisSnapshot();`);
 assert.equal(run('snap.ppEvidenceVersion'),1);
 assert.equal(run('snap.strengthSeconds.pp'),40);
 assert.equal(run('snap.players.find(p=>String(p.id)===on).profilePpSeconds'),40);
 assert.equal(run('snap.players.find(p=>String(p.id)===bench).profilePpSeconds'),undefined);
});
test('the Swedish 2D commit supplies match-measured powerplay seconds',()=>{
 const {run}=boot(undefined,{ordinaryCareer:true});
 run(`globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};
  startCareerWithClub('HV71');state.calendar.date=calendarTarget();createMatch();state.page='match';
  IceCareer.chooseEngine('spatial');startMatch();pauseMatch();
  for(const rec of state.live.icePilot.roundPlan){rec.fixture.periodSeconds=45;rec.fixture.overtimeSeconds=10;}`);
 assert.equal(run('IceCareer.fast()'),true);
 assert.equal(run('state.analysis.matches[0].ppEvidenceVersion'),1);
 assert.equal(run("state.analysis.matches[0].players.every(p=>p.profilePpSeconds===p.ppSeconds)"),true);
 assert.ok(run('state.analysis.matches[0].strengthSeconds.pp>=0'));
});
test('injury after powerplay ice time does not erase earned credit',()=>{
 const {run}=boot();
 run(`startCareerWithClub('HV71');globalThis.p=managerRoster().find(q=>q.pos==='C');globalThis.trust=p.social.trust;
  profilePpTalk(p.id,'promise');
  globalThis.report=(id,sec)=>({id,date:state.calendar.date,finished:true,club:managerClub(),opponent:'Rögle',
     ppEvidenceVersion:1,strengthSeconds:{pp:55},players:[{id:p.id,profilePpSeconds:sec}]});
  profilePpAfterMatch(report('prior',34));
  p.health={injury:{type:'muscle',remaining:5},clearance:'rest'};
  profilePpAfterMatch(report('withdrawn',12));`);
 assert.equal(run('medicalReady(p)'),false);
 assert.equal(run('p.profilePpPromise.games.length'),1);
 assert.equal(run('p.profilePpPromise.status'),'active');
 run("profilePpAfterMatch(report('invalid',80))");
 assert.equal(run('p.profilePpPromise.games.length'),1);
 run("profilePpAfterMatch(report('earned',38));profilePpAfterMatch(report('earned',38))");
 assert.equal(run('p.profilePpPromise.games.length'),2);
 assert.equal(run('p.profilePpPromise.status'),'kept');
 assert.equal(run('p.social.trust-trust'),5);
});
