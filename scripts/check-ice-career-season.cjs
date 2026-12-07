'use strict';
// Native integration over a whole disposable career season. Shorten only the
// in-rink clock and travel between fixtures; don't stub the game reports,
// scoring, tables, cup logic, calendar release or career-year transition.
const assert=require('node:assert/strict');
const {boot}=require('./career-test-fixture.cjs');
const club=process.argv[2]??'HV71';
const key='hm-ice-pilot-v1:hockey_manager_alpha02';
const window={location:{hostname:'127.0.0.1',protocol:'http:',search:'?icePilot=1'}};
const app=boot(undefined,{production:true}),r=app.run;
const standardBefore=app.storage.value;
const json=src=>JSON.parse(r('JSON.stringify('+src+')'));
r(`globalThis.window=${JSON.stringify(window)};globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
 globalThis.performance={now:()=>0};
 // Job security and off-ice interactions are covered by their own suites.
 // Keep this test with a single club across all 52 matches, even if fired.
 managerCanPlay=()=>true;
 globalThis.fullLengthFixture=NewIceSeason.makeFixture;
 NewIceSeason.makeFixture=options=>fullLengthFixture({...options,periodSeconds:8,overtimeSeconds:options.mode==='playoff'?200:6});
 startCareerWithClub(${JSON.stringify(club)});
 globalThis.startStressSeason=()=>{
  for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
  state.calendar.date=calendarLaunchDate();launchSeason();
 };
 startStressSeason();`);
const state=()=>json('({round:state.round,phase:state.season.phase,date:state.calendar.date,message:state.calendar.notice})');
function playOwn(){
 const curr=state(),before=r('team(managerClub()).gp');
 assert.equal(r("Boolean(currentSeasonFixture())"),true,JSON.stringify(curr));
 r("state.calendar.date=calendarTarget();createMatch();");
 assert.equal(r("IceCareer.makeDraft()"),true,JSON.stringify(curr)+' '+r("IceCareer.offer()"));
 assert.equal(r("IceCareer.fast()"),true,JSON.stringify(curr)+' '+JSON.stringify(json("({phase:state.live?.icePilot?.snapshot.phase,period:state.live?.icePilot?.snapshot.period,reason:state.live?.pauseReason,waiting:state.live?.icePilot?.waiting})"))+' '+String(r("IceCareer.view()")).match(/<p[^>]+ice-pilot-info[^>]*>[^<]*/)?.[0]);
 assert.equal(r("Boolean(state.live?.icePilot?.applied&&state.live.analysis.saved&&state.live.leagueBox.saved)"),true,JSON.stringify(curr));
 assert.equal(r("IceCareer.fast()"),false);
 assert.equal(r('team(managerClub()).gp'),before+Number(curr.phase==='regular'));
}
assert.equal(state().phase,'regular');
for(let i=1;i<=52;i++){
 playOwn();
 if(i%13===0)console.log('regular',club,i,state(),{bytes:app.storage.extra[key]?.length});
}
const regular=json(`['SHL','HA'].map(league=>{
 const games=state.schedule.filter(g=>leagueOf(g.home)===league);
 const table=state.teams.filter(t=>leagueOf(t.name)===league);
 return {league,games:games.length,box:state.leagueStatistics.recorded.regular[league],
  tagged:games.filter(g=>g.statsRecorded&&g.played&&g.iceEngine==='new-spatial').length,
  gp:table.map(t=>t.gp),pts:table.reduce((n,t)=>n+t.pts,0),
  gf:table.reduce((n,t)=>n+t.gf,0),ga:table.reduce((n,t)=>n+t.ga,0),
  ids:new Set(games.map(g=>g.iceEngineId)).size};
})`);
for(const a of regular){
 assert.equal(a.games,364);assert.equal(a.tagged,a.games);assert.equal(a.ids,a.games);
 assert.equal(a.pts,1092);assert.equal(a.gf,a.ga);assert.equal(a.box,364);
 assert.deepEqual(a.gp,Array(14).fill(52));
}
assert.equal(r("enterPlayoffs()"),true);
let byes=0,own=0;
for(let i=0;i<42&&state().phase==='playoffs';i++){
 if(r('Boolean(currentSeasonFixture())')){own++;playOwn();}
 else{
  byes++;
  r("state.calendar.date=calendarTarget()");
  assert.equal(r("finishPlayoffDay()"),true,JSON.stringify(state()));
 }
}
assert.equal(state().phase,'review',JSON.stringify(state()));
assert.ok(byes>0);
const playoff=json(`({
 movement:state.world.movement,archiveCount:state.season.archive.length,series:state.season.series.length,
 results:state.schedule.filter(g=>g.seriesId).map(g=>({home:g.home,away:g.away,h:g.homeGoals,a:g.awayGoals,
  league:leagueOf(g.home),recorded:g.statsRecorded,shootout:g.shootout,ice:g.iceEngine})),
 boxes:state.leagueStatistics.recorded.playoffs
})`);
assert.equal(playoff.archiveCount,1);assert.equal(playoff.series,19);
assert.ok(playoff.movement.up&&playoff.movement.down&&playoff.movement.shlChampion);
assert.ok(playoff.results.every(g=>g.h!==g.a&&!g.shootout&&g.recorded&&g.ice==='new-spatial'));
assert.equal(playoff.boxes.SHL+playoff.boxes.HA,playoff.results.length);
assert.equal(r("state.teams.reduce((n,t)=>n+t.pts,0)"),2184);
r("beginPreseason()");
assert.equal(r("state.season.year"),2027);
assert.equal(r("state.season.phase"),'preseason');
assert.equal(r(`leagueOf(${JSON.stringify(playoff.movement.up)})`),'SHL');
assert.equal(r(`leagueOf(${JSON.stringify(playoff.movement.down)})`),'HA');
assert.equal(r("state.world.history.filter(y=>y.year===2026).length"),1);
// Give existing players valid renewal terms in the fixture, independent of the
// separate contract negotiation tests. The real season launch still checks
// roster counts and runs its native start/reset.
r("for(const p of managerRoster())if(p.contractYears<=0)p.contractYears=1;startStressSeason()");
assert.equal(state().phase,'regular',r("String(state.season.message)"));
assert.equal(r("state.round"),1);
assert.equal(r("state.season.archive.length"),1);
assert.equal(r("state.teams.reduce((n,t)=>n+t.pts,0)"),0);
playOwn();
assert.equal(r("state.teams.reduce((n,t)=>n+t.pts,0)"),42);
assert.equal(r("state.season.archive.length"),1);
assert.ok(app.storage.extra[key]?.length>0);
assert.ok(app.storage.value===standardBefore,'Isolated season must not write the ordinary career');
const packed=r(`(()=>{const data=careerPack(JSON.stringify(state)),restored=careerRead(data);
 if(restored.round!==2||restored.season.archive.length!==1||!restored.live?.icePilot?.applied)throw Error('Packed career lost history or the current match');
 return data.length;})()`);
assert.ok(packed*2<5*1024*1024,'A compressed career alone must fit a 5 MiB storage budget');
console.log(JSON.stringify({club,packedChars:packed,regular:regular.map(({gp,...x})=>x),playoffGames:playoff.results.length,tieDays:byes,ownPlayoffGames:own,movement:playoff.movement,yearTwoRound:state().round,saveBytes:app.storage.extra[key].length},null,2));
