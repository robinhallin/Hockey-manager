'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('career bookmarks pin the exact reusable screen without editing the save',()=>{
 const app=boot(undefined,{production:true}),r=app.run;
 r("startCareerWithClub('HV71');deskNavigate('transfers','missions')");
 assert.equal(r("hmCareerMarkCurrent()"),'missions');
 assert.match(r("hmCareerActionRow()"),/Arbetsytans åtgärder/);
 const saved=app.storage.value;
 assert.equal(r('hmCareerToggleMark()'),true);
 assert.equal(app.storage.value,saved);
 assert.equal(app.storage.extra['hockey-manager-career-bookmarks-1'],'["missions"]');
 assert.match(r("hmCareerBookmarkBar()"),/Scoutkontoret/);
 r("deskNavigate('squad','contracts')");
 assert.equal(r("hmCareerMarkCurrent()"),'contracts');
 assert.equal(r("hmCareerOpenMark('squad')"),true);
 assert.equal(r("squadUI.tab"),'status');
 assert.equal(r("hmCareerOpenMark('missions')"),true);
 assert.equal(r("state.page+':'+state.recruitment.tab"),'transfers:missions');
 assert.match(r("hmCareerActionRow()"),/aria-pressed="true"/);
 assert.equal(r('hmCareerToggleMark()'),true);
 assert.equal(app.storage.extra['hockey-manager-career-bookmarks-1'],'[]');
 assert.equal(r("hmCareerOpenMark('constructor')"),false);
});

test('saved shortcuts discard unknown entries and the active match is not bookmarked',()=>{
 const app=boot(undefined,{production:true}),r=app.run;
 r(`localStorage.setItem(HM_CAREER_MARK_KEY,JSON.stringify(['inbox','unknown','inbox','home','calendar','squad','lines','needs','recruit']));
 globalThis.read=hmCareerReadMarks();`);
 assert.equal(r('JSON.stringify(read)'),'["inbox","home","calendar","squad","lines","needs"]');
 r("startCareerWithClub('HV71');hmCareerMarks=read;deskNavigate('transfers','missions');hmCareerToggleMark()");
 assert.match(r('hmCareerMarkStatus'),/Max sex/);
 assert.equal(r('hmCareerMarks.length'),6);
 r("state.page='match'");
 assert.equal(r('hmCareerToolsEnabled()'),false);
 assert.equal(r("hmCareerToggleMark()"),false);
 assert.doesNotMatch(r('deskFrame("MATCH")'),/hcd-actions|hcd-bookmarks/);
});
