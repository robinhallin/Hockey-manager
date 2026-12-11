'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {boot}=require('./scripts/career-test-fixture.cjs');
const start=()=>{const a=boot(undefined,{production:true});a.run("beginCareerSelection();careerDraft.followExtraligaAtStart=true;startCareerWithClub('HV71');");return a;};
test('Extraliga is opt-in, calendar-driven and adds no invented players or trainers',()=>{
 const app=start(),r=app.run,id="'CZ_ELH'";
 assert.equal(r("state.schedule.length"),728);
 assert.equal(r("state.teams.length"),28);
 assert.equal(r(`followedLeague(${id}).games.length`),364);
 assert.equal(r(`leagueTable(${id}).length`),14);
 assert.equal(r(`followedLeague(${id}).clubs.every(c=>!state.clubRosters[c]&&!CLUB_DATA[c])`),true);
 assert.equal(r(`Object.hasOwn(leagueStatOptions(),${id})`),false);
 assert.equal(r(`worldLeagueRoute(${id},'statistics')`),false);
 const n=r("Object.keys(state.leagueStatistics.rows).length");
 r("state.calendar.date='2026-09-15';calendarStep();save()");
 assert.equal(r(`leagueTable(${id}).every(t=>t.gp===1)`),true);
 assert.equal(r("team('HV71').gp"),0);
 assert.equal(r("Object.keys(state.leagueStatistics.rows).length"),n);
 assert.equal(r(`worldLeagueData(${id}).recent.length`),3);
 const snapshot=r(`JSON.stringify(followedLeague(${id}))`);
 const copy=boot(app.storage.value,{production:true}).run;
 copy("followedWorldDay('2026-09-15')");
 assert.equal(copy(`JSON.stringify(followedLeague(${id}))`),snapshot);
 assert.equal(copy("openClubContext('HC Kometa Brno')"),true);
 assert.match(copy("clubContextView()"),/Spelartrupp och individuell statistik ingår inte/);
});
test('Extraliga uses its own playoffs and rolls over with a season archive',()=>{
 const {run:r}=start();
 r("followedExtraligaDay('2027-03-05')");
 const bracket=r("JSON.stringify(followedLeague('CZ_ELH').series.map(s=>[s.high,s.low]))");
 assert.ok(JSON.parse(bracket).some(([high,low])=>high==='HC Dynamo Pardubice'&&low==='HC VERVA Litvínov'));
 assert.ok(JSON.parse(bracket).some(([high,low])=>high==='HC VÍTKOVICE RIDERA'&&low==='BK Mladá Boleslav'));
 assert.equal(r("leagueTable('CZ_ELH')[5].name"),'HC Dynamo Pardubice');
 r("followedExtraligaDay('2027-07-31')");
 assert.equal(r("leagueTable('CZ_ELH').every(t=>t.gp===52)"),true);
 assert.equal(r("leagueTable('CZ_ELH').reduce((n,t)=>n+t.pts,0)"),1092);
 assert.equal(r("leagueTable('CZ_ELH').reduce((n,t)=>n+t.gf-t.ga,0)"),0);
 assert.equal(r("followedLeague('CZ_ELH').series.length"),11);
 assert.equal(r("followedLeague('CZ_ELH').series.every(s=>s.winner&&s.bestOf===(s.stage==='playin'?5:7))"),true);
 assert.equal(r("followedLeague('CZ_ELH').games.filter(g=>g.seriesId&&g.shootout).every(g=>{const s=followedLeague('CZ_ELH').series.find(x=>x.id===g.seriesId);return s.stage==='playin'&&s.games.findIndex(x=>x.date===g.date)<4})"),true);
 assert.equal(r("state.season.series.length"),0);
 const champion=r("followedLeague('CZ_ELH').champion");
 assert.ok(champion);
 r("followedExtraligaNewYear('2027-07-31')");
 assert.equal(r("followedLeague('CZ_ELH').history[0].champion"),champion);
 assert.equal(r("leagueTable('CZ_ELH').every(t=>!t.gp)"),true);
});
test('Czech club roster absence never changes ordinary Swedish saves or available jobs',()=>{
 const a=boot(undefined,{production:true});a.run("startCareerWithClub('HV71');save()");
 const n=boot(a.storage.value,{production:true}).run;
 assert.equal(n("followedLeague('CZ_ELH')"),null);
 assert.equal(n("Object.hasOwn(activeLeagueNames(),'CZ_ELH')"),false);
 assert.equal(n("openClubContext('HC Kometa Brno')"),false);
});

test('total goals apply midseason; a completed three-way tie uses the mini-table',()=>{
 const {run:r}=start();
 r(`globalThis.rankedLeague={stage:'regular',teams:[{name:'a',pts:7,gf:32,ga:1},{name:'b',pts:7,gf:16,ga:16},{name:'c',pts:7,gf:10,ga:30}],games:[
   {home:'a',away:'b',played:true,homeGoals:1,awayGoals:2},
   {home:'b',away:'c',played:true,homeGoals:1,awayGoals:3},
   {home:'c',away:'a',played:false,homeGoals:1,awayGoals:2}
 ]}`);
 assert.equal(r("followedExtraligaTable(rankedLeague).map(t=>t.name).join('')"),'abc');
 r("rankedLeague.games.at(-1).played=true");
 assert.equal(r("followedExtraligaTable(rankedLeague).map(t=>t.name).join('')"),'cab');
});
