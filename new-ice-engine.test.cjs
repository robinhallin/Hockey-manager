'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {Match,STEP,BLUE,NET}=require('./ice-engine/match');

test('fixed steps and hydration preserve outcome, actors, puck and RNG',()=>{
 const a=new Match({seed:57,periodSeconds:120}),b=new Match({seed:57,periodSeconds:120});
 a.step(411);b.step(177);b.step(234);assert.deepEqual(a.save(),b.save());
 assert.ok(a.s.liveTicks>0);
 const restored=Match.restore(a.save());a.step(1000);restored.step(1000);assert.deepEqual(a.save(),restored.save());
});
test('clock stops exactly for whistles, intermissions and a three-period final',()=>{
 const m=new Match({periodSeconds:12});m.step(5);assert.equal(m.s.elapsed,0);
 m.step(2000);assert.equal(m.s.phase,'intermission');assert.equal(m.s.elapsed,12/STEP);
 const snapshot=m.save();m.step(500);assert.deepEqual(m.save(),snapshot);
 assert.ok(m.startPeriod());m.step(2000);assert.ok(m.startPeriod());m.step(2000);
 assert.equal(m.s.phase,'finished');assert.equal(m.s.liveTicks,36/STEP);assert.equal(m.startPeriod(),false);
});
test('offside is detected by the puck crossing behind a teammate',()=>{
 const m=new Match(),s=m.s,a=m.skaters(0)[0],b=m.skaters(0)[1];
 s.phase='ice';b.x=BLUE+1.25;
 a.x=BLUE-.44;a.y=10;a.vx=2;a.vy=0;
 m.recordControl(a,'faceoff');s.puck.x=BLUE-.18;
 m.advancePuck();
 assert.equal(s.reason,'Offside');assert.equal(s.phase,'faceoff');assert.equal(s.teams[0].totals.offside,1);
});
test('icing prevents the offending side changing, and short-handed clearing is exempt',()=>{
 const m=new Match(),s=m.s;
 s.phase='ice';Object.assign(s.puck,{x:NET-.2,y:4,vx:12,vy:0,mode:'dump',side:0,release:{icing:true,from:s.actors[0].id}});
 m.advancePuck();assert.equal(s.reason,'Icing');assert.equal(s.teams[0].totals.icing,1);
 assert.ok(m.queueLine(0,2));assert.ok(m.queueLine(1,1));
 m.step(24);assert.equal(s.teams[0].unit,0);assert.equal(s.teams[1].unit,1);
 m.whistle('Blockering',1);m.step(24);assert.equal(s.teams[0].unit,2);
 const a=m.skaters(0)[0];m.team(0).penalties=[{id:'penalised',left:99}];
 a.x=29.2;a.y=9;assert.ok(m.strength(0)<m.strength(1));
 m.fire(a,'dump',{x:59,y:9},17,{icing:m.strength(0)>=m.strength(1)});
 s.phase='ice';s.puck.x=NET-.2;m.advancePuck();
 assert.equal(s.phase,'ice');assert.equal(s.teams[0].totals.icing,1);
});
test('a live change of approach influences real play, and bench choices do not advance the clock',()=>{
 const a=new Match({seed:5,periodSeconds:100}),b=new Match({seed:5,periodSeconds:100});
 assert.equal(a.plan(0,'press'),true);assert.equal(a.shiftLength(0,30),true);
 assert.equal(a.s.liveTicks,0);assert.equal(a.s.teams[0].totals.goals,0);
 a.step(4500);b.step(4500);assert.notDeepEqual(a.save(),b.save());
 assert.notDeepEqual(a.s.teams[0].totals,b.s.teams[0].totals);
});
test('sample matches conserve shots against and stay inside the rink',()=>{
 for(const seed of [1,3,6,8]){
  const m=new Match({seed});
  for(let n=1;n<=3;n++){
   m.step(48000);
   const s=m.s;assert.equal(s.period,n);assert.ok(s.actors.every(a=>a.x>=0&&a.x<=60&&a.y>=0&&a.y<=30));
   assert.ok(s.puck.x>=0&&s.puck.x<=60&&s.puck.y>=0&&s.puck.y<=30);
   if(n<3)assert.ok(m.startPeriod());
  }
  assert.equal(m.s.phase,'finished');
  for(const [side,t] of m.s.teams.entries()){
   const x=t.totals,o=m.team(1-side).totals;
   assert.equal(x.shots,x.goals+o.saves);assert.ok(x.attempts>=x.shots);
   assert.ok(x.shots>=10&&x.shots<65);
   assert.ok(x.goals<12&&x.completed<=x.passes);
   assert.equal(x.shots,t.periodStats.reduce((n,p)=>n+p.shots,0));
   assert.ok(t.players.every(p=>p.energy>=0&&p.energy<=100));
  }
 }
});
