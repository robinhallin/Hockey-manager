'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');
function fixture(){
 const app=boot();app.run("startCareerWithClub('HV71');state.calendar.date=calendarTarget();state.page='match';createMatch()");
 return app;
}
test('play until a whistle pauses at a real engine stoppage, not the initial faceoff',()=>{
 const app=fixture(),r=app.run;
 r('startMatch();globalThis.e=studioEngine();matchdayRunTo("whistle")');
 assert.equal(r("matchdayActiveWatch()?.mode"),'whistle');
 const initial=r('e.stoppage');
 assert.ok(initial>0);
 r('studioStep()');
 assert.equal(r('state.live.running'),true,'the already scheduled faceoff is not an event');
 r('for(let i=0;i<6000&&state.live.running;i++)studioStep()');
 assert.equal(r('state.live.running'),false);
 assert.equal(r('state.live.pauseReason'),'Paus vid nästa avblåsning.');
 assert.ok(r('e.time>0&&e.stoppage>0'));
 assert.equal(r('matchdayWatch'),null,'watch is single-use');
 assert.equal(r("JSON.stringify(state).includes('seenPlay')"),false);
 r('startMatch();matchdayRunTo("whistle");pauseMatch();startMatch()');
 assert.equal(r('matchdayWatch'),null,'manual pause cancels a stale target');
});
test('a requested period stop overrides autoplay without changing its saved setting',()=>{
 const app=fixture(),r=app.run;
 r('setMatchPreference("period",false);startMatch();matchdayRunTo("period");globalThis.e=studioEngine();e.time=e.duration-StudioHockey.STEP;e.stoppage=0;for(let i=0;i<10&&state.live.period===1;i++)studioStep()');
 assert.equal(r('state.live.period'),2);
 assert.equal(r('state.live.running'),false);
 assert.equal(r('matchPreferences().period'),false);
 assert.equal(r('matchdayWatch'),null);
 assert.match(r('matchdayPeriodSummary(1)'),/Period 1 i siffror/);
});
test('at a whistle team rotations honor short and long shifts without breaking icing',()=>{
 const app=fixture(),r=app.run;
 r('globalThis.e=studioEngine();globalThis.t=e.teams[0];globalThis.original=t.line;t.shift=33;t.shiftLimit=60;e.changeAtStoppage()');
 assert.equal(r('t.line'),r('original'));
 assert.equal(r('t.shift'),33);
 r('t.shiftLimit=30;e.icingHold=0;e.changeAtStoppage()');
 assert.equal(r('t.shift'),33,'icing freezes the unit');
 r('e.icingHold=null;e.changeAtStoppage()');
 assert.notEqual(r('t.line'),r('original'));
 assert.equal(r('t.shift'),0);
});
test('period report uses the recorded period and labels the actual home team first',()=>{
 const {run:r}=fixture();
 const r1=r("JSON.stringify(matchdayPeriodRows({home:false,shots:[{time:1200,period:1,side:'own',outcome:'goal',dangerous:true},{time:1200,side:'opponent',outcome:'save'}]},2))");
 assert.deepEqual(JSON.parse(r1),[{period:1,goals:[0,1],shots:[0,1],danger:[0,1]},{period:2,goals:[0,0],shots:[1,0],danger:[0,0]}]);
 assert.equal(r('matchdayPeriodRows({partial:true,shots:[]},3).length'),0);
});
