'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {Match,NET,STEP}=require('./ice-engine/match');
const {adaptClub,makeFixture,simulate}=require('./ice-engine/season');
const clubs=require('./ice-engine/demo-rosters');
const ids=t=>[...new Set(t.lines.flat().map(p=>p.id))];
function chosen(t){
 const list=ids(t);
 return {...t,special:{pp:[list.slice(0,5),list.slice(6,11)],pk:[list.slice(0,4),list.slice(11,15)],styles:{pp:'umbrella',pk:'diamond'}}};
}
const home=chosen(clubs.find(t=>t.id==='HV71')),away=chosen(clubs.find(t=>t.id==='Björklöven'));
const game=(params={})=>new Match(makeFixture({home,away,id:'pp-fixture',periodSeconds:70,overtimeSeconds:9,...params}));
function engineIds(team,i){return new Set(team.players.filter(p=>i.includes(p.rosterId)).map(p=>p.id));}
function actual(m,side){return new Set(m.skaters(side).map(a=>a.id));}
function minor(m,side,id){
 const culprit=m.actor(id)||m.skaters(side)[0];m.s.phase='ice';
 m.s.delayedPenalty={id:culprit.id,side,name:m.player(culprit).name};
 m.recordControl(culprit,'duel');assert.equal(m.s.reason,'Utvisning');
 m.step(24);return culprit.id;
}

test('chosen PP2 takes the ice and PK1 replaces a penalized nominated player without duplicates',()=>{
 const m=game(),t=m.team(0),b=m.team(1);
 assert.ok(m.queueSpecial(0,'pp',1));
 const offender=engineIds(b,away.special.pk[0]).values().next().value;
 assert.ok(m.actor(offender),'test setup requires a nominated player to be on the ice');
 assert.equal(minor(m,1,offender),offender);
 assert.equal(t.specialState.unit.pp,1);assert.equal(b.specialState.unit.pk,0);
 assert.deepEqual(actual(m,0),engineIds(t,home.special.pp[1]));
 assert.ok(!actual(m,1).has(offender));assert.equal(m.skaters(1).length,4);
 for(const id of engineIds(b,away.special.pk[0]))if(id!==offender)assert.ok(actual(m,1).has(id));
 const roles=m.skaters(0).map(a=>a.role);
 assert.deepEqual(roles,['LD','LW','RW','RD','C']);
 assert.ok(m.s.events.some(e=>e.type==='special-unit'&&e.unit===1&&e.kind==='pp'));
 m.step(25);
 for(const id of engineIds(t,home.special.pp[1]))assert.ok(m.s.playerStats[id].ppTicks>0);
 for(const id of actual(m,1))assert.ok(m.s.playerStats[id].pkTicks>0);
 const restored=Match.restore(m.save());
 m.step(60);restored.step(60);assert.deepEqual(m.save(),restored.save());
});
test('icing holds the current PP unit; a queued unit enters at the next legal whistle',()=>{
 const m=game();minor(m,1);const t=m.team(0),start=actual(m,0);
 assert.deepEqual(start,engineIds(t,home.special.pp[0]));
 m.whistle('Icing',0);
 assert.ok(m.queueSpecial(0,'pp',1));m.step(24);
 assert.deepEqual(actual(m,0),start);assert.equal(t.specialState.pending.pp,1);
 m.whistle('Blockering',1);m.step(24);
 assert.deepEqual(actual(m,0),engineIds(t,home.special.pp[1]));
 assert.equal(t.specialState.pending.pp,null);
});
test('an automatic or requested PP line handoff is one-for-one at the bench',()=>{
 const m=game(),t=m.team(0);minor(m,1);
 const desired=engineIds(t,home.special.pp[1]);
 const start=actual(m,0);
 t.specialState.seconds=t.length+1;
 const puck=m.s.puck,a=m.skaters(0).find(a=>desired.has(a.id))||m.skaters(0)[0];
 // Keep a skater not being swapped next away from the bench lane.
 Object.assign(puck,{mode:'pass',owner:null,side:0,target:a.id,x:58,y:28,release:{from:a.id}});
 m.setChanges();
 assert.equal(t.lineChange.kind,'pp');assert.equal(t.lineChange.unit,1);
 for(let i=0;i<7&&t.lineChange;i++){
  m.setChanges();
  const off=m.actor(t.lineChange?.leaving);if(!off)break;
  off.x=30;off.y=1.3;m.finishChanges();m.s.liveTicks+=10;
  assert.equal(actual(m,0).size,5);assert.equal(m.skaters(0).length,5);
  // A pass is permitted to protect its target until it ends.
  puck.target=null;puck.release=null;
 }
 assert.deepEqual(actual(m,0),desired);assert.notDeepEqual(actual(m,0),start);
 assert.ok(t.totals.flySkaters>0);assert.equal(t.specialState.unit.pp,1);
});
test('PP goal releases a minor at the whistle and restores regular skaters',()=>{
 const m=game(),t=m.team(0);minor(m,1);
 const a=m.skaters(0)[0];m.recordControl(a,'faceoff');
 Object.assign(m.s.puck,{x:NET-.2,y:15,vx:19,vy:0,owner:null,mode:'shot',side:0,release:{quality:.65,from:a.id}});
 const rnd=m.rnd;m.rnd=()=>.999;m.advancePuck();m.rnd=rnd;
 assert.equal(t.totals.ppGoals,1);assert.equal(m.team(1).penalties.length,0);
 assert.equal(m.s.reason,'Mål');m.step(24);
 assert.equal(m.team(0).specialState.kind,null);assert.equal(m.team(1).specialState.kind,null);
 assert.equal(m.skaters(0).length,5);assert.equal(m.skaters(1).length,5);
 assert.ok(m.skaters(0).every(a=>m.player(a).units.includes(t.unit)));
});
test('a live expiry sends the actual penalized skater out of the box once',()=>{
 const m=game(),b=m.team(1),offender=minor(m,1);
 assert.equal(m.skaters(1).length,4);b.penalties[0].left=1;
 m.one();assert.equal(b.penalties.length,0);assert.equal(m.skaters(1).length,5);
 assert.equal(m.skaters(1).filter(a=>a.id===offender).length,1);
 assert.equal(m.team(0).specialState.kind,null);
 m.whistle('Blockering',0);m.step(24);
 for(const side of [0,1])assert.equal(actual(m,side).size,5);
});
test('a late league minor runs 4v3 with the correct special-unit slots',()=>{
 const m=game({mode:'league'});for(let n=1;n<3;n++){m.closePeriod();m.startPeriod();}m.closePeriod();m.startPeriod();
 minor(m,1);
 assert.equal(m.skaters(0).length,4);assert.equal(m.skaters(1).length,3);
 assert.deepEqual(actual(m,0),engineIds(m.team(0),home.special.pp[0].slice(0,4)));
 assert.deepEqual(m.skaters(1).map(a=>a.role),['LD','RD','LW']);
});
test('a selected reserve may play special teams but never appears in starting five-on-five',()=>{
 const spare={id:'extra-41',name:'Reserv 41',role:'RW',skill:{shot:.71}};
 const modified={...home,extras:[spare],special:{...home.special,pp:[[spare.id,...home.special.pp[0].slice(1)],home.special.pp[1]]}};
 const m=game({home:modified});
 assert.equal(m.actor('0:'+spare.id),undefined);minor(m,1);
 assert.equal(m.actor('0:'+spare.id).role,'LD');
 const malformed={...home,special:{...home.special,pp:[[home.goalie.id,...home.special.pp[0].slice(1)],home.special.pp[1]]}};
 assert.throws(()=>game({home:malformed}),/speciallagsenhet/);
});
test('a configured full game conserves player shots and exposure across every saved strength',()=>{
 const args=makeFixture({home,away,id:'whole-pp',seed:57013}),m=new Match(args);
 // Deliberately create one legal minor per side, so this assertion tests
 // attribution rather than depending on a random foul for both teams.
 for(const side of [0,1]){
  const culprit=m.skaters(side)[0];m.s.phase='ice';
  m.s.delayedPenalty={id:culprit.id,side,name:m.player(culprit).name};
  m.recordControl(culprit,'duel');assert.equal(m.s.reason,'Utvisning');
  m.step(Math.round(124/STEP));
 }
 const {result,snapshot}=simulate(args,m.save());
 for(const side of [0,1]){
  const players=result.playerLines[side];
  assert.equal(players.reduce((n,p)=>n+p.shots,0),snapshot.teams[side].totals.shots);
  assert.ok(players.some(p=>p.ppTicks>0));
  assert.ok(players.some(p=>p.pkTicks>0));
  for(const p of players)assert.ok(p.ppTicks+p.pkTicks<=p.iceTicks&&p.iceTicks*STEP<=result.liveSeconds+STEP);
 }
});

test('live special-team shape changes placement without replacing skaters or moving the clock',()=>{
 const attempt=(which,key)=>{
  const m=game(),s=m.s;minor(m,1);
  const own=m.skaters(0),opp=m.skaters(1);
  const carrier=own.find(a=>a.role==='LW'),extra=own.find(a=>a.role==='RD');
  const lead=opp[0];
  for(const a of s.actors){a.x=32;a.y=25;}
  Object.assign(carrier,{x:46,y:7});Object.assign(lead,{x:47,y:7.3});
  m.recordControl(carrier,'faceoff');Object.assign(s.puck,{x:46,y:7});
  const [a,b]=[actual(m,0),actual(m,1)],clock=s.liveTicks,side=which==='pp'?0:1;
  m.team(side).special.styles[which]=which==='pp'?(key==='131'?'umbrella':'131'):(key==='box'?'diamond':'box');
  assert.equal(m.setSpecialPlan(side,which,'unknown'),false);
  assert.equal(m.setSpecialPlan(side,which,key),true);
  assert.equal(m.setSpecialPlan(side,which,key),true);
  assert.deepEqual(actual(m,0),a);assert.deepEqual(actual(m,1),b);assert.equal(s.liveTicks,clock);
  assert.equal(s.timeline.filter(e=>e.type==='special-plan').length,1);
  assert.equal(Match.restore(m.save()).team(side).special.styles[which],key);
  const target={};m.drive=(a,point)=>{target[a.id]=point;};
  m.move();
  return {pp:target[extra.id],pk:target[lead.id]};
 };
 const one=attempt('pp','131'),umbrella=attempt('pp','umbrella');
 assert.notDeepEqual(one.pp,umbrella.pp);
 const box=attempt('pk','box'),press=attempt('pk','press');
 assert.ok(Math.hypot(press.pk.x-46,press.pk.y-7)<Math.hypot(box.pk.x-46,box.pk.y-7));
});
