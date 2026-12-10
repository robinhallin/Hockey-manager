'use strict';
// Reproducible, disposable simulation. No browser, saves or downloaded rosters.
const {isMainThread,Worker,workerData,parentPort}=require('node:worker_threads');
const {availableParallelism}=require('node:os');
const {makeFixture,schedule}=require('./season');
const {simulate,validate}=require('./round');
const clubs=require('./demo-rosters');
const reference={
 SHL:{teamGames:728,shots:17820,goals:1998,pp:1867,ppGoals:472,scoring:'https://stats.swehockey.se/Teams/Statistics/ScoringAndGoalkeeping/18263',special:'https://stats.swehockey.se/Teams/Statistics/PowerplayAndPenaltyKilling/18263'},
 HA:{teamGames:728,shots:19269,goals:1972,pp:2147,ppGoals:487,scoring:'https://stats.swehockey.se/Teams/Statistics/ScoringAndGoalkeeping/18266',special:'https://stats.swehockey.se/Teams/Statistics/PowerplayAndPenaltyKilling/18266'}
};
const options={
 league:process.argv[2]??'SHL',count:Number(process.argv[3]??128),first:Number(process.argv[4]??1000),
 workers:Number(process.argv[5]??Math.min(availableParallelism(),6)),profile:Number(process.argv[6]??1)
};
const fixed=x=>Number(x.toFixed(3));
const keys=['games','shots','goals','saves','penalties','pp','ppGoals','offside','icing','draws','reg','ot','so','sevenGoals','shutouts','homeWins','skillGames','strongerWins'];
const empty=()=>Object.fromEntries(keys.map(k=>[k,0]));
function units(t){
 const ids=(i,slots)=>slots.map(j=>t.lines[i][j].id);
 return {...t,special:{pp:[ids(0,[3,1,2,4,0]),ids(1,[3,1,2,4,0])],pk:[ids(0,[3,4,1,2]),ids(2,[3,4,1,2])]}};
}
const skaters=t=>t.lines.flat();
const quality=t=>{
 const squad=skaters(t),sig=p=>(p.skill.shot+p.skill.pass+p.skill.skate+p.skill.check)/4;
 return squad.reduce((n,p)=>n+sig(p),0)/squad.length;
};
function run({league,first,count,profile,offset=0,stride=1}){
 const source=(league==='SHL'?clubs.slice(0,14):clubs.slice(14)).map(units);
 const byName=new Map(source.map(t=>[t.id,t])),leagueGames=schedule(source,4);
 const totals=empty();
 for(let i=offset;i<count;i+=stride){
  const at=first+i,g=leagueGames[at%leagueGames.length],home=byName.get(g.home),away=byName.get(g.away);
  const f=makeFixture({id:'audit2-'+league+'-'+at+'-'+g.id,competition:league,home,away,calibrationVersion:profile});
  const r=validate(simulate(f),f),sum=k=>r.teams.reduce((n,t)=>n+t[k],0);
  totals.games++;totals[r.via.toLowerCase()]++;
  totals.shots+=sum('shots');totals.goals+=r.iceScore[0]+r.iceScore[1];totals.saves+=sum('saves');
  totals.penalties+=sum('penalties');totals.pp+=sum('ppChances');totals.ppGoals+=sum('ppGoals');
  totals.offside+=sum('offside');totals.icing+=sum('icing');totals.draws+=sum('draws');
  totals.sevenGoals+=Number(Math.max(...r.iceScore)>=7);totals.shutouts+=Number(Math.min(...r.iceScore)===0);
  totals.homeWins+=Number(r.winner===0);
  const diff=quality(home)-quality(away);
  if(Math.abs(diff)>=.015){totals.skillGames++;totals.strongerWins+=Number(r.winner===(diff>0?0:1));}
 }
 return totals;
}
if(!isMainThread)parentPort.postMessage(run(workerData));
else (async()=>{
 const {league,count,first,workers,profile}=options;
 if(!Object.hasOwn(reference,league)||!Number.isInteger(count)||count<1||count>4096||!Number.isInteger(first)||first<0||!Number.isInteger(workers)||workers<1||workers>24||![0,1].includes(profile))
  throw Error('Usage: audit-realism.cjs SHL|HA [count] [first-seed-index] [workers] [profile 0|1]');
 const total=empty(),n=Math.min(workers,count);
 const parts=await Promise.all(Array.from({length:n},(_,offset)=>new Promise((resolve,reject)=>{
  const w=new Worker(__filename,{workerData:{league,count,first,profile,offset,stride:n}});
  w.on('message',resolve);w.on('error',reject);w.on('exit',code=>{if(code)reject(Error('Audit worker: '+code));});
 })));
 for(const p of parts)for(const k of keys)total[k]+=p[k];
 const r=reference[league],nT=total.games*2,divide=(a,b)=>b?fixed(a/b):null,asRate=(a,b)=>b?fixed(a*100/b):null;
 console.log(JSON.stringify({league,profile,count,first,sources:{season:'2025–26',scoring:r.scoring,special:r.special},
  reference:{shotsPerTeamGame:divide(r.shots,r.teamGames),goalsPerTeamGame:divide(r.goals,r.teamGames),shootingPct:asRate(r.goals,r.shots),
   ...(r.pp?{powerplaysPerTeamGame:divide(r.pp,r.teamGames),powerplayPct:asRate(r.ppGoals,r.pp)}:{})},
  observed:{shotsPerTeamGame:divide(total.shots,nT),goalsPerTeamGame:divide(total.goals,nT),shootingPct:asRate(total.goals,total.shots),
   savePct:asRate(total.saves,total.saves+total.goals),penaltiesPerTeamGame:divide(total.penalties,nT),powerplaysPerTeamGame:divide(total.pp,nT),
   powerplayPct:asRate(total.ppGoals,total.pp),offsidePerGame:divide(total.offside,total.games),icingPerGame:divide(total.icing,total.games),faceoffsPerGame:divide(total.draws,total.games),
   overtimeOrShootoutPct:asRate(total.ot+total.so,total.games),homeWinPct:asRate(total.homeWins,total.games),strongerWinPct:asRate(total.strongerWins,total.skillGames)},raw:total},null,2));
})().catch(err=>{console.error(err);process.exitCode=1;});
