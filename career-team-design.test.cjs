'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('profile links open exact five-on-five and special-team assignments without editing them',()=>{
 const {run:r}=boot(undefined,{production:true});
 r(`startCareerWithClub('HV71');deskNavigate('lines');ensureSpecialTeams();
 globalThis.id=state.lines.forwards[1];state.specialTeams.pk2[2]=id;
 globalThis.before=JSON.stringify([state.lines,state.specialTeams]);deskOpenPlayer(id);`);
 assert.match(r('playerUsageStrip(playerById(id))'),/Kedja 1 · C/);
 assert.match(r('playerUsageStrip(playerById(id))'),/hm-player-unit-pk2-2/);
 assert.equal(r("playerLineupContext(id,'pk2',99)"),false);
 assert.equal(r("playerLineupContext(id,'pk2',2)"),true);
 assert.equal(r("state.page+':'+lineupWorkspace+':'+specialUI.unit+':'+specialUI.slot"),'lines:special:pk2:2');
 assert.equal(r('JSON.stringify([state.lines,state.specialTeams])'),r('before'));
 r('deskBack()');
 assert.equal(r('state.page'),'player');
 assert.equal(r('state.selectedPlayer'),r('id'));
});
test('a pinned BP2 and match plan restore the exact board; older special bookmark remains usable',()=>{
 const {run:r}=boot(undefined,{production:true});
 r(`startCareerWithClub('HV71');deskNavigate('home');hmCareerOpenMark('pk2');`);
 assert.equal(r("hmCareerMarkCurrent()"),'pk2');
 assert.equal(r("specialUI.unit"),'pk2');
 r('hmCareerToggleMark();deskBack()');
 assert.equal(r('state.page'),'home');
 r("hmCareerOpenMark('blueprint')");
 assert.equal(r('lineupWorkspace'),'blueprint');
 assert.equal(r('hmCareerMarkCurrent()'),'blueprint');
 r("localStorage.setItem(HM_CAREER_MARK_KEY,JSON.stringify(['special','pk2']))");
 assert.equal(r("JSON.stringify(hmCareerReadMarks())"),'["pp1","pk2"]');
});
