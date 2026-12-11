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
 assert.equal(a.plan(0,'press'),true);assert.equal(a.s.teams[0].length,b.s.teams[0].length);
 assert.equal(a.s.liveTicks,0);assert.equal(a.s.teams[0].totals.goals,0);
 a.step(4500);b.step(4500);assert.notDeepEqual(a.s.teams[0].totals,b.s.teams[0].totals);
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
   assert.ok(x.shots<65);
   assert.ok(x.flyChanges<=x.changes&&x.ozWins<=x.picks);
   assert.ok(x.flySkaters>=x.flyChanges);assert.ok(x.flySkaters>0);
   assert.ok(x.goals<12&&x.completed<=x.passes);
   assert.equal(x.shots,t.periodStats.reduce((n,p)=>n+p.shots,0));
   assert.ok(t.players.every(p=>p.energy>=0&&p.energy<=100));
  }
 }
});
test('a puck collected outside the goal frame does not credit a save or a shot',()=>{
 for(const side of [0,1])for(const offset of [0,1.05]){
  const m=new Match(), k=m.s.actors.find(a=>a.side===1-side&&a.role==='G');
  const y=15+(side===0?offset:-offset), from=m.skaters(side)[0].id;
  k.x=side===0?55.5:4.5;k.y=y;
  const {puck}=m.s;
  Object.assign(puck,{x:side===0?55.7:4.3,y,vx:side===0?12:-12,vy:0,side,mode:'shot',owner:null,release:{quality:.5,from}});
  m.add(side,'attempts');
  m.rnd=()=>.1;
  m.advancePuck();
  const onTarget=offset===0?1:0;
  assert.equal(m.s.reason,'Blockering');assert.equal(m.team(side).totals.shots,onTarget);
  assert.equal(m.team(1-side).totals.saves,onTarget);assert.equal(m.team(side).totals.attempts,1);
  assert.ok(m.s.events.some(e=>e.type===(onTarget?'save':'collect')));
 }
});

function flyFixture(side){
 const m=new Match(),s=m.s,t=m.team(side);
 s.phase='ice';
 const a=m.skaters(side)[0], b=m.skaters(side)[1];
 m.recordControl(a,'faceoff');
 Object.assign(s.puck,{x:side===0?40:20,y:15});
 a.x=s.puck.x;a.y=s.puck.y;
 Object.assign(b,{x:30,y:side===0?1.3:28.7});
 return {m,s,t,a,b};
}
test('flying swaps are performed at the bench without dropping the carrier or advancing the clock',()=>{
 for(const side of [0,1]){
  const {m,s,t,a,b}=flyFixture(side);
  assert.equal(m.queueLine(side,1),true);
  m.setChanges();
  assert.equal(t.lineChange.leaving,b.id);
  const old=Match.restore(m.save());
  assert.deepEqual(old.save(),m.save());
  m.finishChanges();
  assert.equal(s.liveTicks,0);assert.equal(s.phase,'ice');assert.equal(s.puck.owner,a.id);
  assert.equal(m.skaters(side).length,5);assert.equal(m.actor(b.id),undefined);assert.equal(t.unit,0);
  assert.equal(m.skaters(side).filter(p=>m.player(p).unit===1).length,1);
  assert.ok(s.events.some(e=>e.type==='fly-skater'&&e.side===side));
  assert.equal(t.totals.flyChanges,0);
 }
});
test('a partial flying change is held on icing with exactly the same skaters',()=>{
 const {m,s,t}=flyFixture(0);
 assert.ok(m.queueLine(0,1));m.setChanges();m.finishChanges();
 const ids=()=>m.skaters(0).map(a=>a.id).sort(), partial=ids();
 m.whistle('Icing',0);
 assert.ok(m.queueLine(1,2));
 m.step(24);
 assert.deepEqual(ids(),partial);assert.equal(t.unit,0);assert.equal(t.lineChange.unit,1);
 m.whistle('Blockering',1);m.step(24);
 assert.equal(t.unit,1);assert.equal(t.lineChange,null);
 assert.ok(m.skaters(0).every(a=>m.player(a).unit===1));
});
test('in-zone possession for the wrong team or in the defensive end delays a change',()=>{
 const {m,s,t,a}=flyFixture(0);
 assert.ok(m.queueLine(0,2));
 s.puck.x=19;m.setChanges();assert.equal(t.lineChange,null);
 s.puck.x=41;s.puck.side=1;m.setChanges();assert.equal(t.lineChange,null);
 s.puck.side=0;m.setChanges();assert.equal(t.lineChange.unit,2);assert.notEqual(t.lineChange.leaving,a.id);
 s.puck.side=1;m.setChanges();assert.equal(t.lineChange.leaving,null);
});
test('a press uses the second skater only in attack, without a skating or finishing multiplier',()=>{
 const {tactics}=require('./ice-engine/match');
 assert.equal(tactics.press.tempo,tactics.balanced.tempo);
 assert.equal(tactics.press.shot,tactics.balanced.shot);
 for(const x of [36,41]){
  const run=style=>{
   const m=new Match();m.plan(0,style);const p=m.s.puck,a=m.skaters(1)[0];
   m.recordControl(a,'faceoff');Object.assign(p,{x,y:14});a.x=x;a.y=14;
   const targets=[];m.drive=(a,point,pace)=>{if(a.side===0)targets.push([a.id,point.x,point.y,pace]);};
   m.move();return targets;
  };
  if(x<BLUE)assert.deepEqual(run('press'),run('balanced'));
  else assert.equal(run('press').filter((t,i)=>String(t)!==String(run('balanced')[i])).length,1);
 }
});
test('protect actually narrows the no-puck shape instead of merely slowing skating',()=>{
 const shape=plan=>{
  const m=new Match(), carrier=m.skaters(1)[0];m.plan(0,plan);m.recordControl(carrier,'faceoff');
  Object.assign(m.s.puck,{x:20,y:15});carrier.x=20;carrier.y=15;
  const targets=[];m.drive=(a,p)=>{if(a.side===0&&a.role!=='G')targets.push(p);};
  m.move();
  return Math.max(...targets.map(p=>Math.abs(p.y-15)));
 };
 assert.ok(shape('protect')<shape('balanced'));
});

test('new skating uses one vector budget; acceleration, edge control and braking are independent',()=>{
 const m=new Match({movementVersion:1}), a=m.skaters(0)[0],p=m.player(a);
 const reset=(vx=0,vy=0,heading=0)=>Object.assign(a,{x:30,y:15,vx,vy,heading});
 const run=(goal,backward=false)=>{m.drive(a,goal,1,backward);return Math.hypot(a.vx,a.vy);};
 p.energy=100;p.skill.acceleration=.7;reset();const straight=run({x:48,y:15});
 reset();const diagonal=run({x:48,y:33});assert.ok(Math.abs(diagonal-straight)<1e-10);
 p.skill.acceleration=.3;reset();assert.ok(run({x:48,y:15})<straight);
 p.skill.balance=.3;reset(5.5);run({x:10,y:15});const lowBrake=a.vx;assert.ok(lowBrake>0&&lowBrake<5.5);
 p.skill.balance=.9;reset(5.5);run({x:10,y:15});assert.ok(a.vx>0&&a.vx<lowBrake);
 p.skill.edgework=.3;reset(5.5);run({x:30,y:26});const lowEdge=a.vy;assert.ok(a.vx>0);
 p.skill.edgework=.9;reset(5.5);run({x:30,y:26});assert.ok(a.vy>lowEdge);
 reset(-3);run({x:8,y:15},true);assert.equal(a.backward,true);assert.ok(Math.abs(a.heading)<1e-10);
 assert.deepEqual(Match.restore(m.save()).save(),m.save());
});
test('a saved match with no movement rules marker keeps the original stepping',()=>{
 const m=new Match(), saved=m.save();assert.equal(saved.movementVersion,undefined);
 const restored=Match.restore(saved);saved.actors.forEach(a=>assert.equal(a.heading,undefined));
 m.step(240);restored.step(240);assert.deepEqual(restored.save(),m.save());
});

test('a hard pass cannot skip a receiver between ticks, on either half of the rink',()=>{
 for(const side of [0,1]){
  const m=new Match({puckPhysicsVersion:1}),s=m.s;
  const [first,second]=m.skaters(1-side),from=m.skaters(side)[0],flip=side===0?x=>x:x=>60-x;
  for(const a of s.actors){a.x=flip(20);a.y=26;}
  Object.assign(first,{x:flip(28.70),y:15.68});Object.assign(second,{x:flip(28.77),y:14.32});
  s.phase='ice';
  Object.assign(s.puck,{x:flip(28.3),y:15,vx:side===0?16:-16,vy:0,owner:null,side,target:first.id,mode:'pass',flightTicks:5,release:{from:from.id}});
  const old=Match.restore(s);delete old.s.puckPhysicsVersion;
  m.advancePuck();old.advancePuck();
  assert.equal(s.puck.owner,first.id);assert.equal(old.s.puck.owner,null);
  assert.ok(Math.abs(s.puck.x-first.x)<=.82);
  assert.deepEqual(Match.restore(m.save()).save(),m.save());
 }
});

test('reading, decision speed and passing execution are independent of overall and score',()=>{
 const {puckDecisionProfile}=require('./ice-engine/match');
 const p={overall:92,energy:100,skill:{vision:.65,decisions:.65,control:.65,pass:.65}};
 const base=puckDecisionProfile(p,1);
 const betterRead=puckDecisionProfile({...p,skill:{...p.skill,vision:.92}},1);
 assert.ok(betterRead.reading>base.reading);assert.equal(betterRead.error,base.error);
 const betterChoice=puckDecisionProfile({...p,skill:{...p.skill,decisions:.93}},1);
 assert.ok(betterChoice.delay<base.delay);assert.equal(betterChoice.error,base.error);
 const tighterPass=puckDecisionProfile({...p,skill:{...p.skill,control:.87,pass:.91}},1);
 assert.ok(tighterPass.error<base.error);assert.equal(tighterPass.delay,base.delay);
 assert.ok(puckDecisionProfile({...p,energy:30},1).error>base.error);
 assert.ok(puckDecisionProfile(p,5).error<base.error);
});

test('the same chosen pass is less accurate with weaker puck control under pressure',()=>{
 for(const side of [0,1]){
  const fire=control=>{
   const m=new Match({decisionVersion:1}),s=m.s,[a,b]=m.skaters(side),q=m.skaters(1-side)[0];
   const tx=x=>side===0?x:60-x,ty=y=>side===0?y:30-y;
   for(const z of s.actors){z.x=tx(19);z.y=ty(27);z.vx=0;z.vy=0;}
   Object.assign(a,{x:tx(31),y:ty(10)});Object.assign(b,{x:tx(37),y:ty(10)});Object.assign(q,{x:tx(31),y:ty(11.45)});
   Object.assign(m.player(a).skill,{decisions:.7,vision:.7,pass:.7,control});
   s.phase='ice';m.recordControl(a,'faceoff');m.rnd=()=>.10;
   m.decision(a);assert.equal(s.puck.mode,'pass');assert.equal(s.puck.target,b.id);
   return Math.abs(s.puck.vy);
  };
  assert.ok(fire(.25)>fire(.9));
 }
});

test('in-zone wing possession gives the center, far winger and covering back distinct outlets',()=>{
 const targets=(side,modern,blocked)=>{
  const m=new Match({offPuckVersion:modern?1:0}),s=m.s;
  const [c,carrier,far,ld,rd]=m.skaters(side),rivals=m.skaters(1-side);
  const x=v=>side===0?v:60-v,y=v=>side===0?v:30-v;
  s.phase='ice';
  for(const a of s.actors){a.x=x(43);a.y=y(20);}
  Object.assign(carrier,{x:x(53),y:y(7)});
  for(const a of rivals){a.x=x(42);a.y=y(26);}
  Object.assign(rivals[0],{x:x(blocked?46.5:48),y:y(blocked?12:16)});
  m.recordControl(carrier,'faceoff');
  Object.assign(s.puck,{x:carrier.x,y:carrier.y});s.liveTicks=s.cycleSince+26;
  const g={};m.drive=(a,point)=>{if(a.side===side)g[a.id]={x:x(point.x),y:y(point.y)};};
  m.move();
  return {c:g[c.id],far:g[far.id],ld:g[ld.id],rd:g[rd.id]};
 };
 for(const side of [0,1]){
  const old=targets(side,false,true),shape=targets(side,true,true),alternate=targets(side,true,false);
  assert.ok(shape.c.y>alternate.c.y,'center seeks the unblocked slot');
  assert.ok(shape.far.y<old.far.y,'far winger offers a passing angle nearer the far post');
  assert.ok(shape.rd.x<old.rd.x,'covering back remains high');
  assert.notDeepEqual(shape.c,shape.far);assert.notDeepEqual(shape.c,shape.rd);
 }
});

test('the non-pressing center guards the slot when a wall puck has a central passing option',()=>{
 const target=modern=>{
  const m=new Match({offPuckVersion:modern?1:0}),s=m.s,[c,wing]=m.skaters(0),[opp,threat]=m.skaters(1);
  s.phase='ice';
  for(const a of s.actors){a.x=25;a.y=24;}
  Object.assign(wing,{x:10,y:8});Object.assign(opp,{x:10,y:7});Object.assign(threat,{x:12,y:14});
  m.recordControl(opp,'faceoff');Object.assign(s.puck,{x:10,y:7});s.liveTicks=s.cycleSince+26;
  let chosen=null;m.drive=(a,point)=>{if(a.id===c.id)chosen=point;};
  m.move();return chosen;
 };
 const before=target(false),after=target(true);
 assert.equal(after.x,before.x);
 assert.ok(Math.abs(after.y-14)<Math.abs(before.y-14));
});

test('neutral-zone entry orders change a real play, preserve the clock and survive save',()=>{
 const attempt=(side,x,choice)=>{
  const m=new Match({entryVersion:1}),s=m.s,[a,b]=m.skaters(side),q=m.skaters(1-side)[0];
  const tx=x=>side===0?x:60-x,ty=y=>side===0?y:30-y;
  for(const z of s.actors){z.x=tx(19);z.y=ty(27);z.vx=0;z.vy=0;}
  Object.assign(a,{x:tx(x),y:ty(10)});Object.assign(b,{x:tx(x+4),y:ty(10)});Object.assign(q,{x:tx(x),y:ty(11.45)});
  s.phase='ice';m.recordControl(a,'faceoff');m.rnd=()=>.10;
  assert.equal(m.setEntryPlan(side,'unknown'),false);
  assert.equal(m.setEntryPlan(side,choice),true);
  assert.equal(Match.restore(m.save()).team(side).entryPlan,choice);
  assert.equal(s.liveTicks,0);
  assert.equal(s.timeline.filter(e=>e.type==='entry-plan').length,1);
  m.decision(a);return {mode:s.puck.mode,icing:s.puck.release?.icing};
 };
 for(const side of [0,1]){
  assert.deepEqual(attempt(side,32,'dump'),{mode:'dump',icing:false});
  assert.equal(attempt(side,32,'carry').mode,'pass');
  assert.equal(attempt(side,29,'dump').mode,'pass');
 }
 assert.equal(new Match().setEntryPlan(0,'dump'),false);
});

test('stretch-first-pass plan finds a playable outlet beyond the ordinary pass range',()=>{
 const attempt=(side,choice)=>{
  const m=new Match({entryVersion:1}),s=m.s,[a,b]=m.skaters(side);
  const tx=x=>side===0?x:60-x,ty=y=>side===0?y:30-y;
  for(const z of s.actors){z.x=tx(19);z.y=ty(27);z.vx=0;z.vy=0;}
  Object.assign(a,{x:tx(11),y:ty(23)});Object.assign(b,{x:tx(35),y:ty(23)});
  for(const z of m.skaters(side).slice(2)){z.x=a.x;z.y=a.y;}
  s.phase='ice';m.recordControl(a,'faceoff');m.rnd=()=>.10;
  m.setEntryPlan(side,choice);m.decision(a);
  return [s.puck.mode,s.puck.target===b.id];
 };
 for(const side of [0,1]){
  assert.deepEqual(attempt(side,'balanced'),['carry',false]);
  assert.deepEqual(attempt(side,'stretch'),['pass',true]);
 }
});

test('zone orders change real winger and defensive target lanes independently',()=>{
 const targets=(side,which,plan)=>{
  const m=new Match({zoneVersion:1}),s=m.s, own=m.skaters(side),other=m.skaters(1-side);
  const x=v=>side===0?v:60-v,y=v=>side===0?v:30-v;
  s.phase='ice';
  own.forEach((a,i)=>Object.assign(a,{x:x(21+i*.25),y:y(23+i*.25)}));
  other.forEach((a,i)=>Object.assign(a,{x:x(24+i*.25),y:y(26+i*.25)}));
  const carrier=which==='attack'?own[1]:other[0];
  Object.assign(carrier,{x:x(which==='attack'?51:10),y:y(7)});
  if(which==='defense'){Object.assign(own[1],{x:x(10),y:y(8)});Object.assign(own[2],{x:x(12),y:y(8)});}
  m.recordControl(carrier,'faceoff');Object.assign(s.puck,{x:carrier.x,y:carrier.y});
  assert.equal(m.setZonePlan(side,'unknown',plan),false);
  assert.equal(m.setZonePlan(side,which,plan),true);
  assert.equal(Match.restore(m.save()).team(side).zonePlans[which],plan);
  assert.equal(s.liveTicks,0);
  const g={};m.drive=(a,point)=>{if(a.side===side)g[a.id]={x:x(point.x),y:y(point.y)};};
  m.move();
  return {c:g[own[0].id],far:g[own[2].id]};
 };
 for(const side of [0,1]){
  const ordinary=targets(side,'attack','balanced'),net=targets(side,'attack','net');
  assert.ok(net.far.x>ordinary.far.x);
  assert.ok(Math.abs(net.far.y-15)<Math.abs(ordinary.far.y-15));
  const open=targets(side,'defense','balanced'),slot=targets(side,'defense','slot'),wall=targets(side,'defense','wall');
  assert.ok(Math.abs(slot.c.y-15)<Math.abs(open.c.y-15));
  assert.ok(wall.far.y<slot.far.y);
 }
});
test('unselected zone orders do not change game events, score or seed',()=>{
 const a=new Match({seed:45,periodSeconds:75,zoneVersion:1}), b=new Match({seed:45,periodSeconds:75});
 a.step(5000);b.step(5000);
 assert.equal(a.s.rng,b.s.rng);assert.deepEqual(a.s.shotLog,b.s.shotLog);assert.deepEqual(a.s.events,b.s.events);
});

test('shot expectation uses geometry and pressure, not scoring outcome or team',()=>{
 const {shotExpectation}=require('./ice-engine/match');
 assert.ok(shotExpectation(51,15)>shotExpectation(38,15));
 assert.ok(shotExpectation(51,15)>shotExpectation(51,24));
 assert.ok(shotExpectation(51,15)>shotExpectation(51,15,{pressure:1,traffic:1}));
 assert.ok(shotExpectation(51,15,{empty:true})>shotExpectation(51,15));
 const values=[];
 for(const side of [0,1]){
  const m=new Match({shotModelVersion:1}),s=m.s,a=m.skaters(side)[0];
  Object.assign(a,{x:side===0?49:11,y:side===0?16:14});
  for(const z of m.skaters(1-side)){z.x=side===0?29:31;z.y=25;}
  s.phase='ice';
  m.fire(a,'shot',{x:side===0?56:4,y:15},20,{danger:true,quality:.9});
  m.trackShot(a,s.puck.release);
  const xg=s.shotLog[0].xg;values.push(xg);
  m.shotOutcome('goal');assert.equal(s.shotLog[0].xg,xg);
  assert.equal(Match.restore(m.save()).s.shotLog[0].xg,xg);
 }
 assert.equal(values[0],values[1]);assert.ok(values[0]>.05);
});
test('lateral goalie skill changes real movement for a tracked shot, not the clock',()=>{
 const pos=(side,lateral,marked)=>{
  const m=new Match({shotModelVersion:marked?1:0}),s=m.s,g=s.actors.find(a=>a.role==='G'&&a.side===side);
  const x=v=>side===0?v:60-v,y=v=>side===0?v:30-v;
  Object.assign(g,{x:x(4.5),y:y(14.2),vx:0,vy:0});m.player(g).skill.lateral=lateral;
  s.phase='ice';Object.assign(s.puck,{x:x(10),y:y(15.85),vx:side===0?-20:20,vy:0,mode:'shot',side:1-side,flightTicks:5});
  m.move();
  assert.equal(s.liveTicks,0);
  return y(g.y);
 };
 for(const side of [0,1]){
  assert.ok(pos(side,.95,true)>pos(side,.3,true));
  assert.equal(pos(side,.95,false),pos(side,.3,false));
 }
});

test('domestic restart dots follow the infringement, freeze time and preserve icing lock',()=>{
 for(const side of [0,1]){
  const m=new Match({restartVersion:1,competition:'SHL'}),s=m.s,a=m.skaters(side)[0];
  const x=v=>side===0?v:60-v,y=v=>side===0?v:30-v;
  s.phase='ice';
  Object.assign(s.puck,{x:x(49),y:y(15),owner:null,side,mode:'dump',release:{x:x(16),from:a.id}});
  m.offside(side);
  assert.deepEqual(s.restart,{x:x(10),y:8});
  assert.equal(s.restartChoice,null);
  s.phase='ice';Object.assign(s.puck,{x:x(39),y:y(22),owner:a.id,side,mode:'carry',release:null});
  m.offside(side);
  assert.deepEqual(s.restart,{x:x(36),y:y(22)});
  s.phase='ice';m.whistle('Icing',side,x(9),15);
  assert.equal(s.restart.x,x(10));assert.ok([8,22].includes(s.restart.y));
  assert.equal(m.lineLocked(side),true);assert.equal(m.lineLocked(1-side),false);
  assert.equal(m.chooseRestartSide(side,'left'),false);
  const resumed=Match.restore(m.save());
  assert.equal(resumed.chooseRestartSide(1-side,'right'),true);
  assert.deepEqual(resumed.s.restart,{x:x(10),y:y(8)});
  assert.equal(resumed.lineLocked(side),true);
  assert.equal(resumed.chooseRestartSide(1-side,'left'),false);
  const clock=[resumed.s.elapsed,resumed.s.liveTicks];
  resumed.step(7);assert.deepEqual([resumed.s.elapsed,resumed.s.liveTicks],clock);
 }
});
test('a delayed minor awards the next faceoff choice once and does not drain during setup',()=>{
 const m=new Match({restartVersion:1,competition:'HA'}),s=m.s,a=m.skaters(1)[1];
 s.phase='ice';s.delayedPenalty={id:a.id,side:1,name:m.player(a).name};
 m.whistle('Utvisning',1,34,15);
 assert.equal(s.restart.x,50);assert.equal(s.restartChoice.side,0);
 assert.equal(s.teams[1].penalties.length,1);
 assert.equal(m.chooseRestartSide(0,'right'),true);
 const left=s.teams[1].penalties[0].left;m.step(12);
 assert.equal(s.teams[1].penalties[0].left,left);assert.equal(s.liveTicks,0);
 const old=new Match();old.whistle('Icing',1,51,15);assert.equal(old.s.restart.y,15);
});

test('fresh shift energy and accumulated match load recover on different timescales',()=>{
 const m=new Match({staminaVersion:1}),s=m.s,a=m.skaters(0)[0],b=m.skaters(0)[1],p=m.player(a),q=m.player(b);
 p.skill.stamina=.31;q.skill.stamina=.91;
 for(let i=0;i<1200;i++){m.spendEnergy(p,.29);m.spendEnergy(q,.29);}
 assert.ok(p.energy<q.energy&&p.matchLoad>q.matchLoad);
 assert.ok(p.matchLoad>0&&p.matchLoad<13);
 const after=[p.energy,p.matchLoad];
 // Put the first unit on the bench through actual selection and setup.
 m.whistle('Blockering',0);assert.equal(m.queueLine(0,1),true);
 assert.equal(m.benchUsage(0)[0].status,'ready');assert.equal(m.benchUsage(0)[1].status,'ice');
 for(let i=0;i<2400;i++)m.move();
 assert.ok(p.energy>after[0]);assert.equal(p.matchLoad,after[1]);assert.ok(p.energy<=100-p.matchLoad);
 const restored=Match.restore(m.save());
 assert.deepEqual(restored.benchUsage(0),m.benchUsage(0));
 s.phase='intermission';assert.ok(m.startPeriod());
 assert.ok(p.matchLoad<after[1]);
});

test('assigned finisher and learned quick-shot behavior change the real choice without changing attributes',()=>{
 const attempt=(side,task,trait,pick)=>{
  const m=new Match({taskVersion:1}),s=m.s,a=m.skaters(side)[0],p=m.player(a);
  for(const z of s.actors){z.x=side===0?32:28;z.y=25;}
  Object.assign(a,{x:side===0?50:10,y:15});
  p.matchTask=task;p.puckTrait=trait;
  s.phase='ice';m.recordControl(a,'faceoff');m.rnd=()=>pick;
  const before=JSON.stringify(p.skill);
  m.decision(a);assert.equal(JSON.stringify(p.skill),before);
  return s.puck.mode;
 };
 for(const side of [0,1]){
  assert.notEqual(attempt(side,'creator',null,.62),'shot');
  assert.equal(attempt(side,'finisher',null,.62),'shot');
  assert.notEqual(attempt(side,'finisher',null,.68),'shot');
  assert.equal(attempt(side,'finisher','quickShot',.68),'shot');
 }
});

test('quick orders change actual skating, preserve the clock, stack and can be reset',()=>{
 const setup=()=>new Match({benchVoiceVersion:1,movementVersion:1});
 const base=setup(),g=setup();
 for(const m of [base,g])m.step(31);
 assert.ok(g.setQuickOrder(0,'tempo','high'));
 assert.ok(g.setQuickOrder(0,'shot','more'));
 assert.equal(g.s.tick,base.s.tick);
 assert.equal(g.s.rng,base.s.rng);
 assert.equal(g.s.teams[0].quick.tempo,'high');
 assert.equal(g.s.teams[0].quick.shot,'more');
 assert.ok(g.s.timeline.some(x=>x.type==='quick-order'&&x.side===0));
 const restored=Match.restore(g.save());assert.deepEqual(restored.save(),g.save());
 for(let i=0;i<24;i++){base.move();g.move();}
 const energy=m=>m.skaters(0).reduce((n,a)=>n+m.player(a).energy,0);
 assert.ok(energy(g)<energy(base));
 assert.ok(g.setQuickOrder(0,'tempo','balanced'));
 assert.equal(g.s.teams[0].quick.shot,'more');
 assert.equal(g.setQuickOrder(0,'nonexistent','more'),false);
 assert.equal(new Match().setQuickOrder(0,'shot','more'),false);
});
test('bänksnack responds differently by fictional sensitivity, only hits target and has a live-time cooldown',()=>{
 const g=new Match({benchVoiceVersion:1});
 g.step(60);
 const s=g.s,[a,b]=g.skaters(0).map(x=>g.player(x));
 a.social={sensitivity:19,trust:60};
 b.social={sensitivity:3,trust:60};
 const time=s.liveTicks,rng=s.rng;
 assert.ok(g.benchMessage(0,'demand','line:0'));
 assert.equal(a.benchFocus.response,'Spänd');
 assert.equal(b.benchFocus.response,'Fokuserad');
 assert.ok(s.teams[1].players.every(p=>!p.benchFocus));
 assert.ok(s.teams[0].players.filter(p=>p.role==='G'||p.unit!==0).every(p=>!p.benchFocus));
 assert.equal(s.liveTicks,time);
 assert.equal(s.rng,rng);
 assert.ok(!g.benchMessage(0,'support','team'));
 assert.ok(!Match.restore(g.save()).benchMessage(0,'support','team'));
 s.liveTicks=s.teams[0].benchVoice.next;
 assert.ok(g.benchMessage(0,'support','goalie'));
 assert.equal(s.teams[0].benchVoice.last.reactions.length,1);
});

test('period review uses actual period stats and one scoped talk never advances time',()=>{
 const g=new Match({periodSeconds:15,zoneVersion:1,benchVoiceVersion:1,intermissionVersion:1});
 assert.equal(g.breakAssessment(0),null);
 g.step(800);
 assert.equal(g.s.phase,'intermission');
 g.s.shotLog.push(...Array.from({length:4},()=>({side:1,period:1,xg:.2,dangerous:true,outcome:'save'})));
 const a=g.breakAssessment(0);
 assert.equal(a.dangerous,4);
 assert.equal(a.recommendation.key,'slot');
 const time=g.s.liveTicks;
 assert.ok(g.benchMessage(0,'calm','team',true));
 assert.equal(g.s.timeline.at(-1).type,'period-talk');
 assert.equal(g.s.liveTicks,time);
 const restored=Match.restore(g.save());
 assert.equal(restored.benchMessage(0,'calm','team',true),false);
 assert.equal(restored.breakAssessment(0).recommendation.key,'slot');
 assert.ok(restored.startPeriod());
 assert.equal(restored.s.elapsed,0);
 assert.equal(restored.s.liveTicks,time);
 assert.equal(restored.breakAssessment(0),null);
});

test('recorded 2D replay is bounded, survives hydration and has no simulation feedback',()=>{
 const {decodeReplayFrame}=require('./ice-engine/match');
 const live=new Match({recordReplay:true,seed:3913,periodSeconds:70}),plain=new Match({seed:3913,periodSeconds:70});
 for(let i=0;i<980;i++){live.one();plain.one();}
 const replay=live.s.replay;
 assert.ok(replay.ring.length>=300&&replay.ring.length<=304);
 const last=replay.ring.at(-1),frame=decodeReplayFrame(last.frame);
 assert.equal(last.tick,live.s.tick);
 assert.equal(frame.period,live.s.period);
 assert.ok(Math.abs(frame.puck.x-live.s.puck.x)<=.0051);
 assert.ok(Math.abs(frame.puck.y-live.s.puck.y)<=.0051);
 assert.ok(frame.actors.every(a=>a.index>=0&&replay.players[a.index]));
 assert.ok(replay.iceCells.reduce((a,b)=>a+b,0)>10);
 const read=Match.restore(live.save());
 assert.deepEqual(read.s.replay,replay);
 const observed=live.save();delete observed.replay;
 assert.deepEqual(observed,plain.save());
 read.step(200);live.step(200);
 assert.deepEqual(read.save(),live.save());
});

test('league calibration only changes supported new fixtures and preserves a mid-match resume',()=>{
 const old=new Match({seed:210,periodSeconds:70,competition:'SHL'});
 assert.equal(old.s.calibrationVersion,undefined);
 const c=new Match({seed:210,periodSeconds:70,competition:'SHL',calibrationVersion:1});
 assert.equal(c.s.calibrationVersion,1);
 c.step(963);const checkpoint=Match.restore(c.save());
 c.step(150);checkpoint.step(150);
 assert.deepEqual(c.save(),checkpoint.save());
 const a=new Match({seed:210,periodSeconds:70,mode:'friendly'}),b=new Match({seed:210,periodSeconds:70,mode:'friendly',calibrationVersion:1});
 a.step(1600);b.step(1600);
 const snapshot=b.save();delete snapshot.calibrationVersion;assert.deepEqual(a.save(),snapshot);
});

test('shoot-more changes the choice, not quality for the same actual shot',()=>{
 const attempt=(side,order,pick)=>{
  const g=new Match({orderFairnessVersion:1,benchVoiceVersion:1,shotModelVersion:1,competition:'SHL'});
  const s=g.s,a=g.skaters(side)[0];
  for(const z of s.actors){z.x=side===0?32:28;z.y=25;}
  Object.assign(a,{x:side===0?46:14,y:15});
  s.phase='ice';
  g.recordControl(a,'faceoff');
  g.setQuickOrder(side,'shot',order);
  g.rnd=()=>pick;g.decision(a);
  return {mode:s.puck.mode,quality:s.shotLog.at(-1)?.quality,xg:s.shotLog.at(-1)?.xg};
 };
 for(const side of [0,1]){
  const ordinary=attempt(side,'balanced',.01),more=attempt(side,'more',.01);
  assert.equal(ordinary.mode,'shot');
  assert.deepEqual(more,ordinary);
  assert.ok(Array.from({length:60},(_,i)=>(i+15)/100).some(u=>attempt(side,'balanced',u).mode!=='shot'&&attempt(side,'more',u).mode==='shot'));
 }
});
