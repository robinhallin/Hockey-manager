'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');
const setup="startCareerWithClub('HV71');state.calendar.date=calendarTarget();createMatch();state.page='match';";
const browser="globalThis.window={location:{hostname:'127.0.0.1',protocol:'http:',search:'?icePilot=1'}};globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};";
const key='hm-ice-pilot-v1:hockey_manager_alpha02';
// The timed browser integration verifies 60-minute fixtures. Here the
// background periods are short so every rollback assertion is cheap in CI.
const smallRound=r=>r('for(const rec of state.live.icePilot.roundPlan){rec.fixture.periodSeconds=45;rec.fixture.overtimeSeconds=10;}');
function fresh(){
 const a=boot(),r=a.run;
 r(setup);
 assert.equal(r("state.season.phase==='regular' && state.live.period===1 && !studioEngine().started"),true);
 r(browser);
 return a;
}
test('only an explicitly opted-in local career uses a separate storage namespace',()=>{
 const a=fresh(),r=a.run,normal=a.storage.value;
 assert.equal(r('IceCareer.enabled()'),true);
 assert.equal(r('IceCareer.makeDraft()'),true);
 assert.equal(a.storage.value,normal);
 assert.ok(a.storage.extra[key]);
 assert.equal(r("state.live.broadcast===null && state.live.icePilot.format==='hm-ice-pilot-v1'"),true);
 for(const [host,protocol,search] of [
  ['robinhallin.github.io','https:','?icePilot=1'],['127.0.0.1','http:','?icePilot=0'],['127.0.0.1','http:','?xicePilot=1'],['localhost','https:','?icePilot=1']]){
  r(`window.location=${JSON.stringify({hostname:host,protocol,search})}`);
  assert.equal(r('IceCareer.enabled()'),false);
 }
});
test('an older started and paused match never switches simulation engines',()=>{
 const a=boot(),r=a.run;
 r(setup+"startMatch();for(let i=0;i<60;i++)studioStep();pauseMatch();");
 assert.ok(r('studioEngine().time')>0);
 const old=a.storage.value,b=boot(old),q=b.run;
 q(browser);
 assert.equal(q('IceCareer.makeDraft()'),false);
 assert.equal(q('IceCareer.offer()'),"");
 assert.equal(q('Boolean(studioEngine() && !state.live.icePilot && !state.live.running)'),true);
 assert.equal(q('studioEngine().time'),r('studioEngine().time'));
 q("startMatch();studioStep();pauseMatch();");
 assert.ok(q('studioEngine().time')>=r('studioEngine().time'));
});
test('native result commit is idempotent and restores a failed save without partial standings',()=>{
 const a=fresh(),r=a.run;
 assert.equal(r('IceCareer.makeDraft()'),true);
 const original=a.storage.extra[key];
 smallRound(r);
 assert.equal(r("Boolean(currentSeasonFixture()) && !currentSeasonFixture().played"),true);
 r("finishMatch(false);");
 assert.equal(r('state.round'),1);assert.equal(r("team('HV71').gp"),0);
 r("globalThis.previousStore=careerStore;careerStore=(k,t)=>{throw Object.assign(Error('quota'),{name:'QuotaExceededError'})}");
 assert.equal(r('IceCareer.fast()'),false);
 assert.equal(a.storage.extra[key],original);
 assert.equal(r('state.round'),1);assert.equal(r("team('HV71').gp"),0);
 assert.equal(r('state.live.icePilot.applied'),false);
 assert.equal(r('state.live.icePilot.snapshot.phase'),'finished');
 assert.equal(r('state.analysis.matches.length'),0);
 assert.equal(r('state.schedule.filter(g=>g.round===1&&g.played).length'),0);
 r('careerStore=previousStore');
 assert.equal(r('IceCareer.fast()'),true);
 assert.equal(r('state.round'),2);assert.equal(r("team('HV71').gp"),1);
 assert.equal(r('state.live.icePilot.applied'),true);assert.equal(r('state.analysis.matches.length'),1);
 assert.equal(r("state.live.leagueBox.saved && state.schedule.find(g=>g.round===1&&[g.home,g.away].includes('HV71')).statsRecorded"),true);
 assert.equal(r("state.schedule.filter(g=>g.round===1&&g.played&&g.statsRecorded).length"),14);
 assert.equal(r("state.schedule.filter(g=>g.round===1&&g.iceEngine==='new-spatial').length"),14);
 assert.equal(r("state.teams.reduce((n,t)=>n+t.pts,0)"),42);
 assert.equal(r("state.teams.reduce((n,t)=>n+t.gf-t.ga,0)"),0);
 assert.equal(r('IceCareer.fast()'),false);assert.equal(r("team('HV71').gp"),1);
 assert.equal(r("JSON.stringify(matchStats().shots)"),r("JSON.stringify([state.live.shotsHV,state.live.shotsOpp])"));
 assert.equal(r("managerRoster().reduce((s,p)=>s+(p.goals||0),0)"),r("state.live.icePilot.snapshot.result.iceScore[state.live.icePilot.ownSide]"));
 assert.equal(r("analysisLiveReport().players.filter(p=>p.seconds>0).length"),
  r("state.live.icePilot.snapshot.result.playerLines[state.live.icePilot.ownSide].filter(p=>p.iceTicks>0).length"));
 assert.ok(r("analysisLiveReport().players.some(p=>p.ppSeconds>0||p.pkSeconds>0)"));
});
test('a managed away game maps native table and reporting stats to the real venue',()=>{
 const a=fresh(),r=a.run;
 assert.equal(r('IceCareer.makeDraft()'),true);smallRound(r);assert.equal(r('IceCareer.fast()'),true);
 r("state.live=null;delete state.calendar.completedMatchDate;globalThis.awayGame=currentSeasonFixture();state.calendar.date=calendarTarget();createMatch();state.page='match';globalThis.pointsBefore=team('HV71').pts;");
 assert.equal(r('awayGame.away'), 'HV71');
 assert.equal(r('IceCareer.makeDraft()'),true);
 assert.equal(r('state.live.icePilot.ownSide'),1);smallRound(r);
 assert.equal(r('IceCareer.fast()'),true);
 assert.equal(r("JSON.stringify([awayGame.homeGoals,awayGame.awayGoals])"),r("JSON.stringify(state.live.icePilot.snapshot.result.score)"));
 assert.equal(r("state.live.hv"),r("state.live.icePilot.snapshot.result.score[1]"));
 assert.equal(r("team('HV71').pts-pointsBefore"),r("state.live.icePilot.snapshot.result.points[1]"));
 assert.equal(r("analysisLiveReport().home"),false);
 const pilot=a.storage.extra[key];
 r("window.location.search=''");
 r(`globalThis.pilotSave=${JSON.stringify(pilot)}`);
 assert.throws(()=>r("validateSaveText(pilotSave)"),/testkarriär/);
});

test('every classic pregame preset enters the spatial engine as its own tactic',()=>{
 const expected={control:'balanced',pressure:'press',counter:'counter',protect:'protect'};
 for(const [preset,plan] of Object.entries(expected)){
  const a=fresh(),r=a.run;
  r("state.schedule=state.schedule.filter(g=>[g.home,g.away].includes(managerClub()));");
  r(`matchPlan(${JSON.stringify(preset)});`);
  assert.equal(r("IceCareer.makeDraft()"),true);
  assert.equal(r("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].plan"),plan,preset);
 }
});
test('the native HA opener and its frozen worker input get their own competition rules',()=>{
 const a=boot(),r=a.run;
 r(setup.replace("'HV71'","'AIK'"));r(browser);
 assert.equal(r("leagueOf(managerClub())"),'HA');
 assert.equal(r('IceCareer.makeDraft()'),true);
 assert.equal(r("state.live.icePilot.snapshot.competition"),'HA');
 assert.equal(r("state.live.icePilot.roundPlan.filter(x=>x.fixture.competition==='SHL').length"),7);
 assert.equal(r("state.live.icePilot.roundPlan.filter(x=>x.fixture.competition==='HA').length"),6);
});
test('a native timeout preserves both clocks, saves measured recovery and reports it exactly once',()=>{
 const a=fresh(),r=a.run;
 assert.equal(r("IceCareer.makeDraft()"),true);smallRound(r);
 assert.equal(r("IceCareer.timeout()"),false);
 r(`{const rec=state.live.icePilot,s=rec.snapshot,own=rec.ownSide,other=1-own;
  const g=NewIce.Match.restore(s);
  g.s.liveTicks=1;g.s.elapsed=1;g.s.phase='ice';
  const p=g.skaters(other)[0];g.team(other).penalties.push({id:p.id,left:1800});
  g.team(own).players[0].energy=86;
  g.whistle('Icing',own,12,8);Object.assign(s,g.s);
 }`);
 assert.equal(r("IceCareer.timeout()"),false);
 r(`{const s=state.live.icePilot.snapshot,g=NewIce.Match.restore(s);g.whistle('Offside',1-state.live.icePilot.ownSide,24,8);Object.assign(s,g.s);}`);
 const rev=r("state.live.icePilot.snapshot.pause");
 assert.equal(r('IceCareer.timeout()'),true);
 assert.equal(r('IceCareer.timeout()'),false);
 assert.equal(r("state.live.icePilot.snapshot.pause"),rev+600);
 assert.equal(r("state.live.icePilot.snapshot.elapsed"),1);
 assert.equal(r("state.live.icePilot.snapshot.teams[1-state.live.icePilot.ownSide].penalties[0].left"),1800);
 assert.equal(r("state.live.icePilot.snapshot.timeline.find(e=>e.type==='timeout').seconds"),30);
 assert.ok(r("state.live.icePilot.snapshot.timeline.find(e=>e.type==='timeout').recovery[state.live.icePilot.ownSide].some(p=>p.before===86&&p.after===91.5)"));
 assert.equal(r("IceCareer.fast()"),true);
 assert.equal(r("state.live.timeoutReports.length"),1);
 assert.equal(r("analysisLiveReport().timeoutReports[0].seconds"),30);
 assert.equal(r("IceCareer.fast()"),false);
});
test('third-period goalie order is durable, obeys no-change and never inserts duplicates',()=>{
 const a=fresh(),r=a.run;
 assert.equal(r("IceCareer.makeDraft()"),true);smallRound(r);
 assert.equal(r("IceCareer.goalie('pull')"),false);
 r(`{const s=state.live.icePilot.snapshot,g=NewIce.Match.restore(s),own=state.live.icePilot.ownSide;g.s.period=3;g.s.liveTicks=30;
  g.s.phase='ice';g.whistle('Icing',own,12,8);Object.assign(s,g.s);}`);
 assert.equal(r("IceCareer.goalie('pull')"),false);
 r(`{const s=state.live.icePilot.snapshot,g=NewIce.Match.restore(s);g.whistle('Offside',null,36,8);Object.assign(s,g.s);}`);
 assert.equal(r("IceCareer.goalie('pull')"),true);
 assert.equal(r("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].goalieRequest"),true);
 assert.equal(r(`(()=>{const rec=state.live.icePilot,g=NewIce.Match.restore(rec.snapshot),own=rec.ownSide,club=g.team(own);
  const a=g.skaters(own)[0];
  g.s.phase='ice';g.recordControl(a,'faceoff');g.s.puck.x=own===0?44:16;g.setGoalies();
  if(!club.empty||new Set(g.s.actors.map(x=>x.id)).size!==g.s.actors.length||g.skaters(own).length!==6)return false;
  Object.assign(rec.snapshot,g.s);return true;})()`),true);
 assert.equal(r("IceCareer.goalie('keep')"),true);
 assert.equal(r(`(()=>{const rec=state.live.icePilot,g=NewIce.Match.restore(rec.snapshot),own=rec.ownSide;
  const puck=g.s.puck;puck.mode='shot';g.setGoalies();
  if(!g.team(own).empty)return false;
  puck.mode='carry';g.setGoalies();Object.assign(rec.snapshot,g.s);
  return !g.team(own).empty&&g.skaters(own).length===5;})()`),true);
 assert.equal(r("IceCareer.goalie('auto')"),true);
 assert.equal(r("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].goalieRequest"),null);
});
test('the native comeback plan translates a limited starting goalie and field player without silently dropping either',()=>{
 const a=fresh(),r=a.run;
 r(`{ensureLines();ensureMedical();
 const injury={type:'joint',name:'Ledbesvär',remaining:0,initial:8,readiness:85,source:'match'};
 for(const id of [state.lines.goalie,state.lines.forwards[1]]){
  const p=managerRoster().find(p=>samePlayerId(p.id,id));p.health.injury={...injury};p.health.clearance='limited';
 }}`);
 assert.equal(r("IceCareer.makeDraft()"),true,r("IceCareer.offer()"));
 assert.equal(r("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].players.filter(p=>p.role==='G').length"),2);
 assert.equal(r("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].players.filter(p=>p.limitTicks!=null).length"),2);
 assert.match(r("IceCareer.view()"),/Begränsad comeback/);
});
test('pilot refuses a limited starter with no cleared reserve while leaving classic career data intact',()=>{
 const a=fresh(),r=a.run;
 r(`{ensureLines();ensureMedical();
 for(const p of managerRoster().filter(p=>p.pos==='MV')){
  p.health.injury={type:'joint',name:'Ledbesvär',remaining:0,initial:8,readiness:85,source:'match'};
  p.health.clearance=samePlayerId(p.id,state.lines.goalie)?'limited':'rest';
 }
 }`);
 const normal=a.storage.value;
 assert.equal(r("IceCareer.makeDraft()"),false);
 assert.equal(r("Boolean(state.live.broadcast&&!state.live.icePilot)"),true);
 assert.match(r("IceCareer.offer()"),/spelklara utespelare utan minutgräns/);
 assert.equal(a.storage.value,normal);
});
test('ordinary adoption remains opt-in and builds without support preserve its saves',()=>{
 const a=boot(undefined,{ordinaryCareer:false}),r=a.run;
 r(setup);
 assert.equal(r("careerSpatialReleaseAvailable()"),false);
 assert.equal(r("IceCareer.chooseEngine('spatial')"),false);
 assert.equal(r("IceCareer.offer()"),'');
 assert.equal(r("Boolean(state.live.broadcast&&!state.live.icePilot)"),true);
 r("globalThis.HockeySpatialRelease={ordinaryCareer:true};globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};");
 assert.equal(r("IceCareer.offer()"),'');
 assert.match(r("matchPreferencesView()"),/Ny svensk 2D-motor/);
 assert.equal(r("IceCareer.chooseEngine('spatial')"),true);
 assert.equal(r("IceCareer.wantsSpatial()"),true);
 assert.equal(r("startMatch()"),true);
 assert.equal(r("state.live.icePilot.kind"),'domestic-release-v1');
 assert.equal(r("IceCareer.chooseEngine('classic')"),false);
 assert.equal(r("careerRead(localStorage.getItem('hockey_manager_alpha02')).icePilotKind"),'domestic-release-v1');
 const blocked=boot(a.storage.value,{ordinaryCareer:false});
 assert.equal(blocked.run("Boolean(careerLoadIssue&&!state.live)"),true);
 assert.ok(blocked.storage.value===a.storage.value);
 assert.equal(r("careerCanReadIceSave(state)"),true);
 // Old loopback exports are never interpreted as an ordinary released career.
 assert.equal(r("careerCanReadIceSave({icePilotCareer:'hm-ice-pilot-v1'})"),false);
});
test('opting in with a started old match does not replace it; unsupported competitions stay classic',()=>{
 const a=boot(),r=a.run;
 r(setup+"startMatch();for(let i=0;i<60;i++)studioStep();pauseMatch();");
 r("globalThis.HockeySpatialRelease={ordinaryCareer:true};globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};");
 assert.equal(r("IceCareer.chooseEngine('spatial')"),true);
 assert.equal(r("IceCareer.canDraft(state.live)"),false);
 assert.equal(r("IceCareer.engineSettings()"),'');
 const time=r("studioEngine().time");
 r("startMatch();studioStep();pauseMatch();");
 assert.ok(r("studioEngine().time")>=time);
 assert.equal(r("Boolean(state.live.icePilot)"),false);
 r("state.world.membership[managerClub()]='CH_NL';");
 assert.equal(r("IceCareer.canDraft(state.live)"),false);
 assert.equal(r("IceCareer.offer()"),'');
});
test('a saved result applies watched and background injuries once, including a rejected storage write',()=>{
 const a=fresh(),r=a.run;
 assert.equal(r("IceCareer.makeDraft()"),true);smallRound(r);
 r(`{const rec=state.live.icePilot,s=rec.snapshot,g=NewIce.Match.restore(s);
  g.s.phase='ice';
  const p=g.s.actors.find(x=>x.side===rec.ownSide&&x.role==='G');
  globalThis.injuredId=g.player(p).rosterId;
  if(!g.recordInjury(p,'joint',9))throw Error('Missing own injury');
  Object.assign(s,g.s);
  const end=game=>{while(!game.result()){if(game.s.phase==='intermission')game.startPeriod();game.step(20000);}return NewIceRound.summarize(game);};
  rec.roundResults=rec.roundPlan.map(({fixture},i)=>{
   const bg=new NewIce.Match(fixture);
   if(i===0){
    bg.s.phase='ice';const x=bg.skaters(0)[0];globalThis.bgId=bg.player(x).rosterId;globalThis.bgClub=fixture.teams[0].id;
    if(!bg.recordInjury(x,'contusion',5))throw Error('Missing AI injury');
   }
   return end(bg);
  });
  state.live.icePilot=JSON.parse(JSON.stringify(rec)); // load the sealed results as a fresh stored record
  const put=localStorage.setItem;globalThis.restoreStorage=()=>localStorage.setItem=put;
  localStorage.setItem=()=>{throw Error('test quota');};
 }`);
 assert.equal(r("IceCareer.fast()"),false);
 assert.equal(r("managerRoster().find(p=>samePlayerId(p.id,injuredId)).health.injury"),null);
 assert.equal(r("state.clubRosters[bgClub].find(p=>samePlayerId(p.id,bgId)).health.injury"),null);
 assert.equal(r("team('HV71').gp"),0);
 r("restoreStorage()");
 assert.equal(r("IceCareer.fast()"),true);
 assert.equal(r("managerRoster().find(p=>samePlayerId(p.id,injuredId)).health.injury.initial"),9);
 assert.equal(r("state.clubRosters[bgClub].find(p=>samePlayerId(p.id,bgId)).health.injury.initial"),5);
 assert.equal(r("state.live.medicalInjured.filter(id=>id===injuredId).length"),1);
 assert.equal(r("state.medical.history.filter(h=>samePlayerId(h.playerId,injuredId)&&h.title.includes('skaderapport')).length"),1);
 assert.equal(r("analysisLiveReport().events.filter(e=>e.type==='injury'&&e.playerId===injuredId).length"),1);
 assert.equal(r("IceCareer.fast()"),false);
 assert.equal(r("team('HV71').gp"),1);
});
