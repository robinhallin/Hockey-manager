'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {Match,spatialMatchupOf}=require('./ice-engine/match');
const {boot}=require('./scripts/career-test-fixture.cjs');
const order={line:2,target:0,draw:3,rotation:'topHeavy'};
test('real line matching and defensive draws use legal switches with independent rotation',()=>{
 const m=new Match(),t=m.team(0);
 assert.equal(m.setMatchup(0,order),true);
 assert.equal(m.evenShiftLimit(t),53);
 assert.equal(m.s.liveTicks,0);
 m.whistle('Blockering',0,10,8);m.step(1);
 assert.equal(t.unit,3,'defensive draw takes priority');
 assert.equal(m.evenShiftLimit(t),37,'on-ice fourth line has a shorter shift');
 m.whistle('Blockering',1,32,8);m.step(1);
 assert.equal(t.unit,2,'selected line comes out against that opponent line');
 assert.ok(m.s.events.some(e=>e.text.includes('Kedjematchning')));
 const copy=Match.restore(m.save());
 assert.deepEqual(copy.team(0).matchup,order);
 m.step(50);copy.step(50);assert.deepEqual(copy.save(),m.save());
});
test('icing, manual calls, short benches, low energy and numerical strength still take priority',()=>{
 const m=new Match(),t=m.team(0);
 m.setMatchup(0,order);
 m.whistle('Icing',0,10,8);m.step(1);assert.equal(t.unit,0);
 m.whistle('Blockering',0,10,8);m.queueLine(0,1);m.step(1);assert.equal(t.unit,1);
 for(const p of t.players.filter(p=>p.unit===3||p.unit===2))p.energy=35;
 m.whistle('Blockering',0,10,8);m.step(1);assert.equal(t.unit,1);
 m.team(1).penalties=[{id:m.team(1).players[0].id,left:120}];
 for(const p of t.players)p.energy=100;
 m.whistle('Blockering',0,10,8);m.step(1);assert.equal(t.unit,1);
});
test('opponent-specific matching is saved from the career board and enters only the intended fixture',()=>{
 const app=boot(),r=app.run;
 r("startCareerWithClub('HV71');state.calendar.date=calendarTarget();deskNavigate('tactics');tacticsTab('matching')");
 assert.equal(r("tacticsMatchingBoard().includes('Defensiv tekning')"),true);
 r("tacticsMatchingSet('line','2');tacticsMatchingSet('target','0');tacticsMatchingSet('draw','3');tacticsMatchingSet('rotation','topHeavy');tacticsMatchingSet('pair','1')");
 assert.deepEqual(JSON.parse(r('JSON.stringify(state.tacticsMatching.orders)')),order);
 r("createMatch();state.page='match';globalThis.window={location:{hostname:'127.0.0.1',protocol:'http:',search:'?icePilot=1'}};globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};");
 assert.equal(r('IceCareer.makeDraft()'),true);
 assert.ok(r("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].players.some(p=>p.role==='LD'&&p.units.includes(2)&&String(p.rosterId)===String(state.lines.defense[2]))"));
 assert.ok(r("state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].players.some(p=>p.role==='LD'&&p.units.includes(1)&&String(p.rosterId)===String(state.lines.defense[4]))"));
 assert.deepEqual(JSON.parse(r('JSON.stringify(state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].matchup)')),order);
 assert.equal(r('IceCareer.matchup("draw","1")'),true);
 assert.equal(r('state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].matchup.draw'),1);
 assert.equal(r('state.tacticsMatching.orders.draw'),3,'live orders do not rewrite the pregame plan');
 assert.deepEqual(spatialMatchupOf({line:'3',target:'-1',draw:28}),{line:null,target:null,draw:null,rotation:'rollFour'});
});
test('a fresh defensive draw line stays out ahead of opponent matching, on either side',()=>{
 for(const side of [0,1]){
  const m=new Match(),t=m.team(side),x=side?51:9;
  m.setMatchup(side,{line:2,target:0,draw:0});
  m.whistle('Blockering',side,x,8);
  const changes=t.totals.changes;
  m.step(1);
  assert.equal(t.unit,0,'configured defensive unit is already on the ice');
  assert.equal(t.totals.changes,changes,'keeping the unit does not count as a change');
  m.whistle('Blockering',side,30,8);m.step(1);
  assert.equal(t.unit,2,'opposition matching still works outside the defensive zone');
 }
});
