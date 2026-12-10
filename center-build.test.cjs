'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('third-center shortlist plan is read-only until signing and survives reload',()=>{
 const app=boot(undefined,{production:true}),r=app.run;
 r("startCareerWithClub('HV71');deskNavigate('transfers','needs');state.money=1e8;state.boardPlan.offer.wageLimit=1e8;globalThis.p=state.playerWorld.freeAgents.find(p=>p.pos==='C');globalThis.before=JSON.stringify([state.lines,state.money,state.recruitment.deals])");
 assert.match(r('centerBuildPanel()'),/Tredjekedjan · center/);
 assert.equal(r("centerBuildOpenFocus(2027)"),true);
 assert.equal(r('rfActive().profile'),'Defensiv center');
 assert.equal(r('rfActive().year'),2027);
 assert.equal(r('centerBuildSave(2027,p.id)'),false);
 assert.equal(r('rfCandidate(p.id)'),true);
 assert.equal(r('centerBuildSave(2027,p.id)'),true);
 assert.equal(r('JSON.stringify([state.lines,state.money,state.recruitment.deals])'),r('before'));
 assert.match(r('centerBuildPanel()'),/Ej observerad/);
 r("centerBuildOpenFocus(2026);rfCandidate(p.id);centerBuildSave(2026,p.id)");
 assert.equal(r("transferRecruitPlayer(p,WORLD_FREE,managerClub(),0,p.salary,2,'Rotation')"),true);
 assert.equal(r('centerBuildFind(2026).arrival.salary'),r('p.salary'));
 assert.equal(r('centerBuildSave(2026,"")'),false);
 const beforeLine=r('state.lines.forwards[7]');
 assert.equal(r('centerBuildTactics()'),true);
 assert.equal(r('lineupUI.slot.index'),7);
 assert.equal(r('state.lines.forwards[7]'),beforeLine);
 r("for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);state.calendar.date=calendarLaunchDate();launchSeason();state.live=null;state.calendar.date=calendarTarget();createMatch()");
 assert.equal(r("Boolean(state.live?.analysis?.centerUsageVersion)"),true);
 // Feed the real accounting entry point a C3 shift and a boxplay shift.
 r(`state.lines.forwards[7]=p.id;
 globalThis.five=[p,...managerRoster().filter(q=>q.pos!=="MV"&&!samePlayerId(q.id,p.id)).slice(0,4)];
 state.live.accountingSituation="even";analysisIce(five,35);
 state.live.accountingSituation="pk";analysisIce(five.slice(0,4),19);delete state.live.accountingSituation;
 state.live.hv=3;state.live.opp=1;finishMatch(false);save();`);
 assert.equal(r("centerBuildFind(2026).games[0].c3"),35);
 assert.equal(r("centerBuildFind(2026).games[0].pk"),19);
 assert.equal(r("centerBuildFind(2027).games.length"),0);
 const l=boot(app.storage.value,{production:true}).run;
 assert.match(l('centerBuildPanel()'),/1\/10 spelade tävlingsmatcher/);
 assert.equal(l('centerBuildFind(2026).games[0].c3'),35);
 l(`globalThis.plan=centerBuildFind(2026);
 globalThis.row={id:plan.playerId,seconds:600,goals:1,assists:2,centerC3Seconds:300,centerPkSeconds:60};
 globalThis.snap=(id,extra={})=>({id,club:managerClub(),year:2026,date:state.calendar.date,opponent:"Testmotståndare",centerUsageVersion:1,players:[row],...extra});
 for(const skip of [{friendly:true},{partial:true},{abandoned:true},{club:"Annan klubb"},{players:[{...row,seconds:0}]}])centerBuildRecord(snap("skip",skip));
 centerBuildRecord(snap(plan.games[0].id));
 `);
 assert.equal(l('plan.games.length'),1);
 l('for(let i=0;i<12;i++)centerBuildRecord(snap("run"+i,{centerUsageVersion:i!==0?1:0}));save()');
 assert.equal(l('plan.games.length'),10);
 assert.equal(l('plan.games[1].c3'),null);
 assert.equal(l('plan.games[1].pk'),60);
 assert.match(l('centerBuildPanel()'),/10\/10 spelade tävlingsmatcher/);
 assert.equal(l('state.training.messages.filter(m=>m.centerReview).length'),1);
 assert.match(l('centerBuildPanel()'),/Öppna matchanalys/);
 assert.match(l('centerBuildPanel()'),/Matchanalysen finns inte längre i arkivet/);
 l("centerBuildSetYear(2027);globalThis.review=state.training.messages.find(m=>m.centerReview);messageOpenContext(review.id)");
 assert.equal(l("state.page+':'+state.recruitment.tab+':'+state.recruitment.centerBuildYears[managerClub()]"),'transfers:needs:2026');
 assert.equal(l("centerBuildOpenReview({...review.centerReview,club:'AIK'})"),false);
 l("save()");


});

test('future signing opens follow-up when the player joins, not when listed for scouting',()=>{
 const app=boot(undefined,{production:true}),r=app.run;
 r("startCareerWithClub('HV71');globalThis.p=state.playerWorld.freeAgents.find(p=>p.pos==='C');centerBuildOpenFocus(2027);rfCandidate(p.id);centerBuildSave(2027,p.id)");
 assert.equal(r("Boolean(centerBuildFind(2027).arrival)"),false);
 r("p.futureContract={buyer:managerClub(),seller:WORLD_FREE,joinYear:2027,salary:750000,years:2,role:'Rotation',rolePromiseVersion:2}");
 assert.match(r('centerBuildPanel()'),/Klar för 2027\/28/);
 assert.equal(r("centerBuildSave(2027,'')"),false);
 r("state.season.year=2027;state.calendar.date='2027-07-01';calendarActivateFuture()");
 assert.equal(r("isOwnPlayer(p)"),true);
 assert.equal(r("centerBuildFind(2027).arrival.salary"),750000);
 assert.equal(r("centerBuildFind(2027).games.length"),0);
});

test('the signed term, not the prior club contract, decides which season is secured',()=>{
 for(const term of [1,2]){
  const app=boot(undefined,{production:true}),r=app.run;
  r(`startCareerWithClub('HV71');state.money=1e8;state.boardPlan.offer.wageLimit=1e8;globalThis.p=state.playerWorld.freeAgents.find(p=>p.pos==='C');p.contractYears=${term===1?3:1}`);
  r("for(const year of [2026,2027]){centerBuildOpenFocus(year);rfCandidate(p.id);centerBuildSave(year,p.id);}");
  assert.equal(r("transferRecruitPlayer(p,WORLD_FREE,managerClub(),0,p.salary,"+term+",'Rotation')"),true);
  assert.equal(r("Boolean(centerBuildFind(2026).arrival)"),true);
  assert.equal(r("Boolean(centerBuildFind(2027).arrival)"),term===2);
  assert.equal(r("centerBuildEditable(2027)"),term===1);
  if(term===1){
   assert.match(r("centerBuildPanel()"),/Avtalet täcker inte den här säsongen/);
   assert.doesNotMatch(r("centerBuildPanel()"),/0\/10 spelade/);
   // Exact old bug shape: no term in the plan, while the independent arrival review kept the signed term.
   r("const now=centerBuildFind(2026);centerBuildFind(2027).arrival={date:now.arrival.date,salary:now.arrival.salary};centerBuildFind(2027).games=[];save()");
   const resumed=boot(app.storage.value,{production:true}).run;
   assert.equal(resumed("centerBuildEditable(2027)"),true);
   assert.equal(resumed("centerBuildSave(2027,'')"),true);
   assert.equal(resumed("centerBuildFind(2027)"),undefined);
  }
 }
});

test('internal alternatives exclude the candidate, current incumbent and unsecured next-season contracts',()=>{
 const {run:r}=boot(undefined,{production:true});
 r(`startCareerWithClub('HV71');globalThis.centers=managerRoster().filter(p=>p.pos==='C');
 centers.forEach((p,i)=>{delete p.futureContract;p.contractYears=i===0?1:2;});
 globalThis.before=JSON.stringify(state.lines)`);
 assert.equal(r("centerBuildInternalOptions(2026).length"),3);
 assert.equal(r("centerBuildInternalOptions(2027).some(x=>samePlayerId(x.p.id,centers[0].id))"),false);
 assert.equal(r("centerBuildInternalOptions(2027,[centers[1].id]).some(x=>samePlayerId(x.p.id,centers[1].id))"),false);
 assert.equal(r('JSON.stringify(state.lines)'),r('before'));
 assert.match(r('centerBuildPanel()'),/Jämför med egna alternativ/);
});

test('boxplay link opens the actual unit without changing the lineup',()=>{
 const {run:r}=boot(undefined,{production:true});
 r(`startCareerWithClub('HV71');state.money=1e8;state.boardPlan.offer.wageLimit=1e8;
 globalThis.p=state.playerWorld.freeAgents.find(p=>p.pos==='C');centerBuildOpenFocus(2026);rfCandidate(p.id);centerBuildSave(2026,p.id);
 transferRecruitPlayer(p,WORLD_FREE,managerClub(),0,p.salary,2,'Rotation');
 state.specialTeams.pk2[3]=p.id;
 globalThis.before=JSON.stringify([state.lines,state.specialTeams]);`);
 assert.match(r('centerBuildPanel()'),/BP2/);
 assert.equal(r("centerBuildBoxplay(2026)"),true);
 assert.equal(r("state.page+':'+lineupWorkspace+':'+specialUI.unit+':'+specialUI.slot"),'lines:special:pk2:3');
 assert.equal(r('JSON.stringify([state.lines,state.specialTeams])'),r('before'));
 assert.equal(r("centerBuildBoxplay(2027)"),false);
});

test('match brief suggests a supported review and opens tactics without changing the instructions',()=>{
 const {run:r}=boot(undefined,{production:true});
 r("startCareerWithClub('HV71');ensureLines();ensureSpecialTeams();globalThis.g=matchBriefFixture();globalThis.key=matchBriefKey(g);globalThis.before=JSON.stringify([state.lines,state.specialTeams,state.tacticalPlan])");
 assert.equal(r("matchBriefTacticalCheck({pp:6,ppGoals:4,lines:[]}).tab"),'even');
 assert.equal(r("matchBriefTacticalCheck({pp:12,ppGoals:3,lines:[]}).tab"),'pk');
 assert.equal(r("matchBriefOpenTacticalCheck('another-match','pk')"),false);
 assert.equal(r("matchBriefOpenTacticalCheck(key,'pk')"),true);
 assert.equal(r("state.page+':'+lineupWorkspace+':'+specialUI.unit"),'lines:special:pk1');
 assert.equal(r('JSON.stringify([state.lines,state.specialTeams,state.tacticalPlan])'),r('before'));
});

test('a late signing counts each appearance only in its own season',()=>{
 const app=boot(undefined,{production:true}),r=app.run;
 r(`startCareerWithClub('HV71');state.money=1e8;state.boardPlan.offer.wageLimit=1e8;
 globalThis.p=state.playerWorld.freeAgents.find(p=>p.pos==='C');
 for(const year of [2026,2027]){centerBuildOpenFocus(year);rfCandidate(p.id);centerBuildSave(year,p.id);}
 transferRecruitPlayer(p,WORLD_FREE,managerClub(),0,p.salary,2,'Rotation');
 globalThis.snapshot=(id,year,date,extra={})=>({id,year,date,club:managerClub(),opponent:'Testmotståndare',players:[{id:p.id,seconds:600}],...extra});
 for(let i=0;i<9;i++)centerBuildRecord(snapshot('old-'+i,2026,'2027-03-16'));
 globalThis.previous=JSON.stringify(centerBuildFind(2026).games);
 state.season.year=2027;state.calendar.date='2027-09-20';
 centerBuildRecord(snapshot('warmup',2027,'2027-09-10',{friendly:true}));
 centerBuildRecord(snapshot('new-0',2027,state.calendar.date));
 centerBuildRecord(snapshot('new-0',2027,state.calendar.date));`);
 assert.equal(r('JSON.stringify(centerBuildFind(2026).games)'),r('previous'));
 assert.equal(r('centerBuildFind(2027).games.length'),1);
 assert.equal(r('state.training.messages.filter(m=>m.centerReview).length'),0);
 assert.match(r('centerBuildEvidence(centerBuildFind(2026))'),/9\/10[\s\S]*Säsongen är avslutad/);
 assert.doesNotMatch(r('centerBuildEvidence(centerBuildFind(2027))'),/Säsongen är avslutad/);
 r("for(let i=1;i<=10;i++)centerBuildRecord(snapshot('new-'+i,2027,state.calendar.date))");
 assert.equal(r('centerBuildFind(2026).games.length'),9);
 assert.equal(r('centerBuildFind(2027).games.length'),10);
 assert.equal(r('state.training.messages.filter(m=>m.centerReview).length'),1);
 assert.equal(r('state.training.messages.find(m=>m.centerReview).centerReview.year'),2027);
});
