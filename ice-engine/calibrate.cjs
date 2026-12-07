'use strict';
const {Match}=require('./match');
const assert=require('node:assert/strict');
const seeds=[1,3,6,8,7126,17,29,53], results=[];
for(const preset of ['balanced','press','counter','protect']){
 const rows=[],opponents=[];
 for(const seed of seeds)for(const side of [0,1]){
  const m=new Match({seed});m.plan(side,preset);
  for(let period=1;period<=3;period++){
   m.step(90000);
   if(period<3)assert.ok(m.startPeriod());
  }
  assert.equal(m.s.phase,'finished');
  const a=m.team(side).totals,b=m.team(1-side).totals;
  for(const [t,o] of [[a,b],[b,a]]){
   assert.equal(t.shots,t.goals+o.saves);assert.ok(t.shots<=t.attempts);
   assert.ok(t.shots<65);
  }
  rows.push(a);opponents.push(b);
 }
 const avg=k=>+(rows.reduce((s,x)=>s+x[k],0)/rows.length).toFixed(2);
 results.push({preset,games:rows.length,...Object.fromEntries(['attempts','shots','goals','ozWins','flySkaters','flyChanges'].map(k=>[k,avg(k)])),rivalShots:+(opponents.reduce((s,x)=>s+x.shots,0)/rows.length).toFixed(2),rivalGoals:+(opponents.reduce((s,x)=>s+x.goals,0)/rows.length).toFixed(2),maxShots:Math.max(...rows.map(x=>x.shots))});
}
console.table(results);
