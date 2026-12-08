'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {Match,coachPlanPulse,STEP}=require('./ice-engine/match');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('tactical change is recorded only once and tracked in equal on-ice windows',()=>{
 const g=new Match(),s=g.s;
 assert.equal(coachPlanPulse(s,0),null);
 s.liveTicks=150/STEP;
 assert.equal(g.plan(0,'press'),true);
 assert.equal(g.plan(0,'press'),true);
 assert.equal(s.timeline.filter(e=>e.type==='coach-plan').length,1);
 s.shotLog=[{time:29,side:0,outcome:'goal'},{time:30,side:0,outcome:'save'},
 {time:100,side:1,outcome:'goal'},{time:149,side:0,outcome:'wide'},
 {time:150,side:0,outcome:'goal',situation:'pp'},{time:165,side:1,outcome:'post'},
 {time:269,side:0,outcome:'save'},{time:270,side:1,outcome:'save'}];
 assert.deepEqual(coachPlanPulse(s,0).before,[1,1]);
 assert.equal(coachPlanPulse(s,0).after,null);
 s.liveTicks=280/STEP;
 assert.deepEqual(coachPlanPulse(s,0).after,[2,0]);
 assert.equal(coachPlanPulse(s,0).afterSpecial,1);
 assert.equal(coachPlanPulse(s,1),null);
 assert.ok(g.plan(0,'protect'));
 assert.equal(coachPlanPulse(s,0).before!==null,true);
 s.liveTicks=300/STEP;g.plan(0,'counter');
 assert.equal(coachPlanPulse(s,0).before,null,'no mixed tactics in baseline');
 for(let i=0;i<100;i++)g.plan(0,i%2?'press':'balanced');
 assert.equal(s.timeline.filter(e=>e.type==='coach-plan').length,60);
});

test('a later or opponent change interrupts a window instead of mixing tactics',()=>{
 const g=new Match(),s=g.s;
 s.liveTicks=150/STEP;g.plan(0,'press');
 const id=s.timeline.at(-1).id;
 s.liveTicks=210/STEP;g.plan(1,'counter');
 assert.equal(coachPlanPulse(s,0).afterReason,'change');
 s.liveTicks=285/STEP;g.plan(0,'protect');
 assert.equal(coachPlanPulse(s,0).beforeReason,'change');
 s.phase='finished';
 const archived=coachPlanPulse(s,0,120,id);
 assert.equal(archived.after,null);
 assert.equal(archived.afterReason,'change');
 assert.equal(coachPlanPulse(s,0).afterReason,'ended');
});

test('native coach order is serialized and appears once in match history',()=>{
 const app=boot(),r=app.run;
 r(`globalThis.window={location:{hostname:'127.0.0.1',protocol:'http:',search:'?icePilot=1'}};
 globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};
 globalThis.originalMake=NewIceSeason.makeFixture;NewIceSeason.makeFixture=options=>originalMake({...options,periodSeconds:30,overtimeSeconds:10});
 startCareerWithClub('HV71');state.calendar.date=calendarTarget();createMatch();state.page='match';IceCareer.makeDraft();
 for(const x of state.live.icePilot.roundPlan){x.fixture.periodSeconds=45;x.fixture.overtimeSeconds=10;}
 globalThis.nextPlan=state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].plan==='press'?'protect':'press';
 IceCareer.plan(nextPlan)`);
 assert.equal(r("state.live.icePilot.snapshot.timeline.filter(e=>e.type==='coach-plan').length"),1);
 const saved=app.storage.extra['hm-ice-pilot-v1:hockey_manager_alpha02'];assert.ok(saved);
 assert.equal(r('IceCareer.fast()'),true);
 assert.equal(r("analysisLiveReport().events.filter(e=>e.coachPlan&&e.side==='own').length"),1);
 assert.ok(r("analysisLiveReport().events.find(e=>e.coachPlan).text.endsWith(NewIce.tactics[nextPlan].label)"));
 assert.equal(r('IceCareer.fast()'),false);
 assert.ok(r("matchdayCoachDecisions(analysisLiveReport()).includes('Dina spelsättsbyten')"));
 assert.equal(r("analysisLiveReport().events.find(e=>e.coachPlan).evidence.afterReason"),'ended');
});
