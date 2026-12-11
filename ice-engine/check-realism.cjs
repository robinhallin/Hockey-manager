'use strict';
// Fixed disjoint samples for calibration/holdout; no access to a user's career.
// Default runs 28 complete games per league, each with named PP and PK slots.
const {makeFixture,schedule}=require('./season');
const {simulate,validate}=require('./round');
const clubs=require('./demo-rosters');
const group=process.argv[2]??'fit';
const only=process.argv[3]??null;
if(!['fit','holdout','audit'].includes(group)||![null,'SHL','HA'].includes(only))throw Error('Use fit, holdout or audit; optional league SHL or HA');
const official={
 SHL:{teamGames:314,shots:8264,goals:845,pp:868,ppGoals:192,date:'2026-12-05'},
 HA:{teamGames:372,shots:10210,goals:1090,pp:1221,ppGoals:281,date:'2026-12-06'}
};
const round=x=>Number(x.toFixed(2));
function units(t){
 const ids=(i,slots)=>slots.map(j=>t.lines[i][j].id);
 return {...t,special:{pp:[ids(0,[3,1,2,4,0]),ids(1,[3,1,2,4,0])],pk:[ids(0,[3,4,1,2]),ids(2,[3,4,1,2])]}};
}
for(const [league,source] of [['SHL',clubs.slice(0,14)],['HA',clubs.slice(14)]]){
 if(only&&only!==league)continue;
 const byName=new Map(source.map(t=>[t.id,units(t)])),leagueGames=schedule(source,2);
 const [first,last]={fit:[0,28],holdout:[42,70],audit:[70,126]}[group];
 const games=leagueGames.slice(first,last);
 const t={games:0,shots:0,iceGoals:0,tableGoals:0,pp:0,ppGoals:0,ot:0,so:0,sevenGoals:0,shutouts:0};
 for(const g of games){
  const f=makeFixture({id:'cal-'+group+'-'+league+'-'+g.id,competition:league,calibrationVersion:Number(process.env.HM_CALIBRATION_VERSION??1),home:byName.get(g.home),away:byName.get(g.away)});
  const r=validate(simulate(f),f);
  t.games++;t.ot+=Number(r.via==='OT');t.so+=Number(r.via==='SO');t.sevenGoals+=Number(Math.max(...r.iceScore)>=7);t.shutouts+=Number(Math.min(...r.iceScore)===0);
  t.shots+=r.teams.reduce((n,x)=>n+x.shots,0);t.iceGoals+=r.iceScore[0]+r.iceScore[1];t.tableGoals+=r.score[0]+r.score[1];
  t.pp+=r.teams.reduce((n,x)=>n+x.ppChances,0);t.ppGoals+=r.teams.reduce((n,x)=>n+x.ppGoals,0);
 }
 const n=t.games*2,target=official[league];
 console.log(JSON.stringify({league,group,games:t.games,reference:{date:target.date,shots:round(target.shots/target.teamGames),goals:round(target.goals/target.teamGames),
  pp:round(target.pp/target.teamGames),ppPct:round(target.ppGoals*100/target.pp)},measured:{shots:round(t.shots/n),
  goals:round(t.iceGoals/n),tableGoals:round(t.tableGoals/n),pp:round(t.pp/n),ppPct:round(t.ppGoals*100/t.pp),
  overtime:t.ot,shootout:t.so,sevenGoals:t.sevenGoals,shutouts:t.shutouts}},null,2));
}
