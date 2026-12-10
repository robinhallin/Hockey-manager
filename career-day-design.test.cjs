'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('reading a list item keeps its inbox filter, but a deep link always opens the requested item',()=>{
 const app=boot(undefined,{production:true}),r=app.run;
 r(`startCareerWithClub('HV71');deskNavigate('inbox');
 managerMessage('design:report','Klubbens rapport','Underlag','Staben');
 managerMessage('design:decision','Svar krävs','Underlag','Staben',{decisionType:'minutes'});
 globalThis.report=state.training.messages.find(m=>m.key==='design:report');
 globalThis.decision=state.training.messages.find(m=>m.key==='design:decision');
 inboxFilter('unread');openManagerMessage(report.id,'list');`);
 assert.equal(r('inboxUI.filter'),'unread');
 assert.equal(r('report.read'),true);
 assert.match(r('inboxView()'),/Klubbens rapport/);
 r("inboxBack()");
 assert.doesNotMatch(r('inboxView()'),/Klubbens rapport/);
 assert.equal(r('decision.read'),false);
 r("inboxFilter('recommendations');openManagerMessage(decision.id)");
 assert.equal(r('inboxUI.filter'),'all');
 assert.equal(r('state.training.selectedMessage'),r('decision.id'));
 assert.match(r('inboxView()'),/data-priority="decision"/);
});

test('calendar week follows selection without advancing the simulation or overwriting plans',()=>{
 const {run:r}=boot(undefined,{production:true});
 r("startCareerWithClub('HV71');deskNavigate('calendar');globalThis.before=JSON.stringify(state.calendar);calendarPick('2026-08-03')");
 const view=r('matchesCalendarView()');
 assert.match(view,/Veckans program/);
 assert.match(view,/hm-calendar-week-2026-08-03"[^>]+aria-pressed="true"/);
 assert.match(view,/data-kind="match"/);
 assert.equal(r('JSON.stringify(state.calendar)'),r('before'));
 assert.equal(r('calendarUI.date'),'2026-08-03');
});
