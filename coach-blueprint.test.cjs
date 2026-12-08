'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');
const json=(r,code)=>JSON.parse(r('JSON.stringify('+code+')'));
function setup(){
 const a=boot(undefined,{production:true}),r=a.run;
 r(`startCareerWithClub('HV71');preseasonConfigure('balanced','manager','rotation','manager','assistant');ensureLines();
 globalThis.testFriendly=state.calendar.friendlies.find(f=>f.club===managerClub());
 state.calendar.date=calAdd(testFriendly.date,-4);state.training.calendarKey=null;state.training.day=0;
 ensureTrainingData();state.training.plan=[{type:'skills',intensity:'normal'},{type:'skills',intensity:'normal'},{type:'recovery',intensity:'light'},{type:'matchprep',intensity:'light'}];
 state.training.assistantOwner='manager';state.calendar.plans={};`);
 return a;
}
test('the same lineup drives a read-only tactical comparison and a medical absence reduces coverage',()=>{
 const r=setup().run;
 r("deskNavigate('tactics');tacticsTab('blueprint');globalThis.beforeCoach=JSON.stringify(state);");
 const html=r('coachBlueprintView()');
 assert.match(html,/Har vi laget för matchplanen/);
 assert.equal(r("JSON.stringify(state)===beforeCoach"),true);
 const before=json(r,'coachBlueprintRead()');
 assert.equal(before.ready,18);assert.ok(before.areas.every(a=>a.count===18&&a.score>0));
 r(`globalThis.left=playerById(state.lines.forwards[0]);left.health.injury={remaining:7,name:'Test frånvaro'};
 state.tacticalPlan.attackStyle='pressure';`);
 const after=json(r,'coachBlueprintRead()');
 assert.equal(after.ready,17);assert.equal(after.unavailable,1);assert.equal(after.focus,'pressure');
 assert.ok(after.areas.every(a=>a.count===17));
 assert.match(r('tacticsWorkspaceView()'),/matchplanen/);
});
test('date-specific prep is real training, without overwriting existing plans or recovery',()=>{
 const a=setup(),r=a.run;
 const days=json(r,'coachPrepSlots()');assert.equal(days.length,2);
 r(`globalThis.fixtureToken=matchBriefKey(coachPrepFixture());
 globalThis.firstSlot=coachPrepSlots()[0].date;globalThis.secondSlot=coachPrepSlots()[1].date;
 state.calendar.plans[secondSlot]={type:'physical',intensity:'normal'}`);
 assert.equal(r("coachPrepBook(secondSlot,'penaltykill',fixtureToken)"),false);
 assert.equal(r("coachPrepBook(firstSlot,'powerplay','old fixture')"),false);
 assert.equal(r("coachPrepBook(firstSlot,'powerplay',fixtureToken)"),true);
 assert.equal(r("coachPrepBook(firstSlot,'penaltykill',fixtureToken)"),false);
 assert.equal(r("calendarSession(firstSlot).type"),'powerplay');
 assert.equal(r("calendarSession(secondSlot).type"),'physical');
 assert.equal(r("calendarSession(calAdd(firstSlot,2)).type"),'recovery');
 assert.equal(boot(a.storage.value,{production:true}).run("state.calendar.plans[state.calendar.date].type"),'powerplay');
 r(`globalThis.ppBefore=state.training.powerplay`);
 assert.equal(r("runTrainingSession()"),true);
 assert.equal(r("state.training.history[0].type"),'powerplay');
 assert.ok(r("state.training.powerplay>ppBefore"));
});
test('saving failure and a busy match leave preparation untouched',()=>{
 const a=setup(),r=a.run;
 r(`globalThis.slot=coachPrepSlots()[0];globalThis.tk=matchBriefKey(coachPrepFixture());
 globalThis.saved=localStorage.getItem(CAREER_SAVE_KEY);localStorage.setItem=()=>{throw Error('Test storage denied');}`);
 assert.equal(r("coachPrepBook(slot.date,'skills',tk)"),false);
 assert.equal(r("Object.keys(state.calendar.plans).length"),0);
 assert.equal(r("localStorage.getItem(CAREER_SAVE_KEY)===saved"),true);
 r("state.live={finished:false};");
 assert.equal(r("coachPrepSlots().length"),0);
});
test('similar players use real scouting evidence, limit by positions and never expose hidden attributes',()=>{
 const r=setup().run;
 r(`globalThis.reference=managerRoster().find(p=>p.pos==='C');
 globalThis.market=getTransferMarketPlayers();
 globalThis.observed=market.find(p=>p.pos==='C');globalThis.unseen=market.find(p=>p.pos==='C'&&p.id!==observed.id);
 globalThis.goalie=market.find(p=>p.pos==='MV');
 for (const p of [observed,goalie])state.scoutReports[String(p.id)]={visits:2,snapshot:{...p.attributes},quality:1,lastObserved:state.calendar.date};
 coachBlueprintUI.similar=reference.id;`);
 assert.deepEqual(json(r,"coachSimilarFor(reference).map(x=>String(x.p.id))"),json(r,"[String(observed.id)]"));
 assert.equal(r("coachSimilarFor(unseen).length"),0);
 const score=r("coachSimilarFor(reference)[0].distance");
 r("findPlayerAnywhere(observed.id).attributes={};");
 assert.equal(r("coachSimilarFor(reference)[0].distance"),score);
 assert.match(r('coachSimilarView(reference)'),/Öppna bedömning/);
});
test('season pulse follows the save chart, calendar and deadline without progressing the career',()=>{
 const r=setup().run;
 r(`globalThis.oldTime=state.calendar.date;globalThis.oldSnapshot=JSON.stringify(state);
 globalThis.pulse=coachSeasonPulseRead();`);
 assert.equal(r("pulse.phase"),'preseason');
 assert.equal(r("pulse.next.kind"),'Träningsmatch');
 assert.equal(r("JSON.stringify(state)===oldSnapshot"),true);
 assert.match(r("coachSeasonPulseView()"),/Säsongspuls/);
 r(`state.season.phase='regular';const league=leagueOf();
 const rows=state.teams.filter(x=>leagueOf(x.name)===league);
 rows.forEach((g,i)=>Object.assign(g,{gp:30,pts:70-i*2}));
 globalThis.gu=coachSeasonPulseRead();`);
 assert.ok(r('Number.isInteger(gu.cutoff?.margin)'));
 assert.match(r('coachSeasonPulseView()'),/plats 1[01]|Lika poäng vid slutspelsstrecket/);
 const intro=r("coachArenaIntro({kind:'Träningsmatch'},{home:managerClub(),away:'Björklöven'})");
 assert.match(intro,/Arenakapacitet/);
 assert.doesNotMatch(intro,/sålda|åskådare/);
});
test('2D focus uses the actual preset and classic keeps explicit forecheck',()=>{
 const r=setup().run;
 r(`state.tactic='balanced';state.tacticalPlan.attackStyle='control';state.tacticalPlan.forecheck='aggressive';
 state.domesticMatchEngine='classic';`);
 assert.equal(r("coachBlueprintRead().focus"),'pressure');
 r("state.domesticMatchEngine='spatial'");
 assert.equal(r("IceCareer.plannedCoach(matchBriefFixture()).plan"),'balanced');
 assert.equal(r("coachBlueprintRead().focus"),'build');
 assert.match(r("coachBlueprintView()"),/Svensk 2D · Balanserat/);
});
test('a point tie around the cutoff still displays actual table rank',()=>{
 const r=setup().run;
 r(`state.season.phase='regular';globalThis.tied=leagueTable();
 for(const x of tied){x.pts=40;x.gp=30;}
 globalThis.own=tied.find(x=>x.name===managerClub());
 globalThis.other=tied.filter(x=>x!==own);
 globalThis.orderedRank=(rank)=>{const a=[...other];a.splice(rank-1,0,own);leagueTable=()=>a;}`);
 for(const [rank,comparator] of [[1,11],[10,11],[11,10]]){
  r(`orderedRank(${rank})`);
  assert.match(r('coachSeasonPulseView()'),new RegExp(`Plats ${rank} · Samma poäng som lag på plats ${comparator}`));
 }
});
