'use strict';
// Smoke an entire schedule with accelerated periods, and separate full-length calibration.
const assert=require('node:assert/strict');
const {makeFixture,simulate,schedule,standings}=require('./season');
const clubs=require('./demo-rosters');
const run=(pool,fixtures,periodSeconds,overtimeSeconds)=>{
 const byId=new Map(pool.map(t=>[t.id,t]));
 const stored=[],shootoutExamples=[],totals={shots:0,goals:0,ot:0,so:0,power:0,empty:0,games:0};
 for(const f of fixtures){
  const game=makeFixture({id:f.id,home:byId.get(f.home),away:byId.get(f.away),periodSeconds,overtimeSeconds});
  const {result:r,snapshot}=simulate(game);
  assert.equal(r.winner,r.score[0]>r.score[1]?0:1);
  assert.equal(r.points[0]+r.points[1],3);
  assert.equal(r.score[0]+r.score[1],r.iceScore[0]+r.iceScore[1]+Number(r.via==='SO'));
  for(const i of [0,1]){
   const t=snapshot.teams[i].totals,o=snapshot.teams[1-i].totals;
   assert.equal(t.shots,t.goals+o.saves);assert.ok(t.shots<=t.attempts);
   assert.equal(r.playerLines[i].reduce((s,p)=>s+p.goals,0),t.goals);
   assert.equal(r.playerLines[i].reduce((s,p)=>s+p.shots,0),t.shots);
   assert.equal(r.playerLines[i].reduce((s,p)=>s+p.saves,0),t.saves);
   assert.ok(r.playerLines[i].every(p=>Number.isFinite(p.iceTicks)&&p.iceTicks>=0));
   totals.shots+=t.shots;totals.goals+=t.goals;totals.power+=t.ppGoals;
  }
  totals.empty+=snapshot.events.filter(e=>e.type==='empty-net').length;
  if(r.via==='SO'&&shootoutExamples.length<2)shootoutExamples.push({...f,seed:game.seed});
  totals.ot+=Number(r.via==='OT');totals.so+=Number(r.via==='SO');totals.games++;
  stored.push(r);
 }
 const table=standings(pool,stored);
 assert.equal(table.reduce((s,r)=>s+r.points,0),fixtures.length*3);
 assert.equal(table.reduce((s,r)=>s+r.gf-r.ga,0),0);
 return {totals,table,shootoutExamples};
};
const mode=process.argv[2]??'full';
if(mode==='short'){
 const pool=clubs.slice(0,14),fixtures=schedule(pool);
 const {totals,table}=run(pool,fixtures,120,30);
 assert.equal(fixtures.length,364);assert.ok(table.every(t=>t.games===52));
 console.log('Accelerated 52-round season:',totals);
}else{
 for(const [name,pool] of [['SHL',clubs.slice(0,14)],['HA',clubs.slice(14)]]){
  const all=schedule(pool,1);
  const pairs=mode==='holdout'?[...all.slice(35,42),...all.slice(63,70)]:[...all.slice(0,7),...all.slice(21,28)];
  const {totals,shootoutExamples}=run(pool,pairs,1200,300);
  console.log(name,{...totals,shootoutExamples,shotsPerTeamGame:+(totals.shots/(2*totals.games)).toFixed(2),goalsPerTeamGame:+(totals.goals/(2*totals.games)).toFixed(2)});
 }
}
