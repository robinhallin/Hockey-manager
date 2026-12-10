'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('league pulse starts without a fictitious leader and uses actual results, ranks and dates',()=>{
 const {run:r}=boot(undefined,{production:true});
 r("startCareerWithClub('HV71');deskNavigate('world');globalThis.before=JSON.stringify(state)");
 assert.equal(r("worldLeagueData('HA').ranked.length"),0);
 assert.equal(r("worldLeagueData('NHL').ranked.length"),0);
 assert.match(r("worldLeaguePulseView()"),/Ingen grundseriematch spelad/);
 assert.equal(r("JSON.stringify(state)"),r('before'));
 r("globalThis.g=state.schedule.find(g=>leagueOf(g.home)==='HA');state.calendar.date=g.date;leagueBackground(g)");
 assert.equal(r("worldLeagueData('HA').recent[0].h===g.homeGoals&&worldLeagueData('HA').recent[0].a===g.awayGoals"),true);
 assert.equal(r("worldLeagueData('HA').ranked[0].pts"),r("leagueTable('HA')[0].pts"));
 assert.equal(r("worldLeagueData('HA').upcoming.every(g=>g.date>=state.calendar.date&&!g.played)"),true);
 r("globalThis.l=state.naLeagues.season.leagues.AHL;globalThis.na=l.games[0];state.calendar.date=na.date;nasPlay(l,na,'AHL',state.naLeagues.season.year)");
 assert.equal(r("worldLeagueData('AHL').recent[0].id"),r("na.id"));
 assert.equal(r("worldLeagueData('AHL').ranked[0].pts"),r("nasTable(l,'AHL')[0].pts"));
 r("nasAddSeries(l,'AHL',state.naLeagues.season.year,5,'Final',na.home,na.away,7,'2027-06-05')");
 assert.match(r("worldLeagueData('AHL').openSeries[0].label"),/^Final · 0–0/);
});

test('league shortcuts persist per career and use the exact table or report',()=>{
 const app=boot(undefined,{production:true}),r=app.run;
 r("startCareerWithClub('HV71');deskNavigate('world')");
 assert.equal(r("worldLeagueToggle('bad')"),false);
 r("worldLeagueToggle('AHL');worldLeagueToggle('HA');worldLeagueChoose('AHL');save()");
 const loaded=boot(app.storage.value,{production:true}).run;
 assert.equal(loaded("worldLeagueFollowing().join()"),'AHL,HA');
 assert.equal(loaded("worldLeagueSelected()"),'AHL');
 loaded("worldLeagueRoute('HA','table')");
 assert.equal(loaded("state.page+':'+leagueStatLeague()"),'table:HA');
 loaded("worldLeagueRoute('AHL','games')");
 assert.equal(loaded("state.page+':'+nasUI.league+':'+nasUI.tab"),'nhl:AHL:games');
 loaded("worldLeagueToggle('HA')");
 assert.equal(loaded("worldLeagueFollowing().join()"),'AHL');
 loaded("startCareerWithClub('AIK')");
 assert.equal(loaded("worldLeagueFollowing().length"),0);
});

test('Swiss career exposes only its actual European competition, with no manufactured derby stakes',()=>{
 const {run:r}=boot(undefined,{production:true});
 r("startCareerWithClub('EHC Kloten');deskNavigate('world')");
 assert.equal(r("Object.keys(worldLeagueOptions()).join()"),'CH_NL,NHL,AHL');
 assert.equal(r("worldLeagueSelected()"),'CH_NL');
 assert.equal(r("worldLeagueData('HA')"),null);
 assert.equal(r("worldLeagueData('CH_NL').upcoming[0].label"),'Grundserie');
 assert.ok(r("worldLeagueData('CH_NL').nextDate>=state.calendar.date"));
 r("globalThis.g=state.schedule[0];state.calendar.date=g.date;team(g.home).gp=4;team(g.away).gp=4;team(g.home).pts=10;team(g.away).pts=8");
 assert.match(r("worldLeagueData('CH_NL').upcoming.find(x=>x.home===g.home).label"),/kan gå om i poäng vid seger under ordinarie tid/);
});

test('the full matchday stays in the chosen league and an exact domestic report keeps its id',()=>{
 const {run:r}=boot(undefined,{production:true});
 r("startCareerWithClub('HV71');deskNavigate('world')");
 assert.equal(r("const d=worldLeagueData('HA');d.upcoming.length+d.roundRest.length"),7);
 assert.equal(r("d.roundRest.every(g=>leagueOf(g.home)==='HA'&&g.date===d.nextDate)"),true);
 r("globalThis.own=state.schedule.find(g=>g.home===managerClub()||g.away===managerClub());state.calendar.date=own.date;Object.assign(own,{played:true,homeGoals:3,awayGoals:1});state.analysis.matches=[{id:'correct-report',finished:true,club:managerClub(),opponent:own.home===managerClub()?own.away:own.home,home:own.home===managerClub(),date:own.date}];worldLeagueChoose('SHL')");
 assert.match(r('worldLeaguePulseView()'),/Läs vår matchanalys/);
 assert.match(r('worldLeaguePulseView()'),/correct-report/);
 r("state.analysis.matches[0].date=calAdd(own.date,1)");
 assert.doesNotMatch(r('worldLeaguePulseView()'),/Läs vår matchanalys/);
});
