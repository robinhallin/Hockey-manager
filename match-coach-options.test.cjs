'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('only the engine’s effective choices appear at the match bench before puck drop',()=>{
 const r=boot(undefined,{production:true}).run;
 r(`globalThis.window={location:{hostname:'robinhallin.github.io',protocol:'https:',search:''}};
 globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};
 startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
 state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();
 deskNavigate('match')`);
 assert.match(r('matchOrdersView()'),/match-order-tempo/);
 r("state.domesticMatchEngine='spatial'");
 assert.match(r('matchdayPreview()'),/Lagorder för nya 2D-motorn/);
 assert.doesNotMatch(r('matchdayPreview()'),/match-order-tempo|match-order-shotChoice/);
 assert.match(r('matchdayPreview()'),/Hårdare forecheck i offensiv zon/);
 r("matchPlan('pressure');matchOrder('shiftLength','long');createMatch()");
 assert.match(r('matchOrdersView()'),/id="match-plan-pressure"[^>]+aria-pressed="true"/);
 assert.match(r('matchOrdersView()'),/value="long" selected/);
 assert.equal(r("IceCareer.makeDraft()"),true);
 assert.equal(r("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].plan"),'press');
 assert.equal(r("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].length"),60);
});

test('an opting-in manager who already started a classic match keeps that match’s original controls',()=>{
 const r=boot().run;
 r(`startCareerWithClub('HV71');state.calendar.date=calendarTarget();createMatch();deskNavigate('match');
 startMatch();studioStep();pauseMatch();state.domesticMatchEngine='spatial'`);
 assert.equal(r('IceCareer.plannedCoach(matchBriefFixture())'),null);
 assert.match(r('matchOrdersView()'),/match-order-tempo|match-order-shotChoice/);
});
