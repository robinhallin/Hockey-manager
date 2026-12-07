'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {Match,STEP}=require('./ice-engine/match');
const {makeFixture}=require('./ice-engine/season');
const {validate,summarize}=require('./ice-engine/round');
const clubs=require('./ice-engine/demo-rosters');
const setup=(mode='league')=>{
 const home=structuredClone(clubs[0]),away=structuredClone(clubs[1]);
 home.goalie.medicalSeconds=2;home.backupGoalie={...home.goalie,id:'second-goalie',name:'Reserv',medicalSeconds:null};
 home.lines[0][0].medicalSeconds=.5;
 return makeFixture({id:'limited',competition:'SHL',mode,home,away,periodSeconds:15,overtimeSeconds:6});
};
const run=g=>{for(let i=0;i<12&&g.s.phase!=='finished';i++){if(g.s.phase==='intermission')g.startPeriod();g.step(20000);}return g.result();};
test('field and goalie comeback limits stop exactly; the same real backup starts after reload',()=>{
 const fixture=setup(),g=new Match(fixture),starter=g.team(0).players.find(p=>p.role==='G'),forward=g.team(0).players[0];
 for(let i=0;i<50&&!g.s.timeline.some(e=>e.type==='medical-limit');i++)g.step(1);
 assert.equal(g.s.playerStats[forward.id].iceTicks,10);
 assert.equal(g.s.phase,'faceoff');
 const resume=Match.restore(g.save());assert.deepEqual(resume.save(),g.save());
 const result=run(g);
 assert.deepEqual(run(resume),result);
 assert.deepEqual(result.timeline.filter(e=>e.type==='medical-limit').map(e=>[e.playerId,e.seconds]),[[forward.rosterId,.5],[starter.rosterId,2]]);
 const lines=result.playerLines[0],ice=lines.filter(x=>x.role==='G');
 assert.equal(ice[0].iceTicks,40);
 assert.ok(ice[1].iceTicks>200);
 assert.equal(lines.find(p=>p.id===forward.rosterId).iceTicks,10);
 assert.equal(ice.reduce((n,x)=>n+x.iceTicks,0)*STEP,result.liveSeconds);
 assert.equal(validate(summarize(g),fixture).players[0].filter(x=>x.role==='G').length,2);
});
test('a limited goalkeeper needs a cleared reserve and dressing two cannot put both on the rink',()=>{
 const fixture=setup(),g=new Match(fixture);
 assert.equal(g.s.actors.filter(a=>a.side===0&&a.role==='G').length,1);
 const noReserve=structuredClone(fixture);delete noReserve.teams[0].backupGoalie;
 assert.throws(()=>new Match(noReserve),/minutgräns/);
 fixture.teams[0].backupGoalie.medicalSeconds=100;
 assert.throws(()=>new Match(fixture),/Reservmålvakten/);
});
test('a capped skater is never restored by an icing lock or put in a shootout lineup',()=>{
 const g=new Match(setup()),p=g.team(0).players[0];
 g.s.playerStats[p.id].iceTicks=p.limitTicks;
 g.s.phase='ice';g.whistle('Icing',0,10,8);
 g.step(16);
 assert.equal(g.skaters(0).length,5);
 assert.equal(g.actor(p.id),undefined);
 assert.ok(g.skaters(0).every((a,i,arr)=>arr.findIndex(b=>b.id===a.id)===i));
 g.s.period=4;g.startShootout();
 assert.ok(g.s.shootout.candidates[0].every(id=>id!==p.id));
});
test('a configured powerplay replaces the capped nominee without moving its four eligible nominees',()=>{
 const f=setup(),t=f.teams[0],x=t.lines[0];
 t.special={pp:[[x[0].id,x[1].id,x[2].id,x[3].id,x[4].id],t.lines[1].map(p=>p.id)],
  pk:[t.lines[0].slice(0,4).map(p=>p.id),t.lines[1].slice(0,4).map(p=>p.id)]};
 const g=new Match(f),old=g.team(0).players.find(p=>p.rosterId===x[0].id);
 const bad=g.skaters(1)[0];g.team(1).penalties.push({id:bad.id,left:2000});
 g.s.playerStats[old.id].iceTicks=old.limitTicks;
 g.changeAtWhistle();g.setFaceoff();
 const ids=g.skaters(0).map(a=>g.player(a).rosterId);
 assert.equal(ids.length,5);assert.ok(!ids.includes(x[0].id));
 assert.deepEqual(ids.slice(1),x.slice(1).map(p=>p.id));
});
