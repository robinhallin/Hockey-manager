'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {Match,BLUE}=require('./ice-engine/match');
const {makeFixture}=require('./ice-engine/season');
const clubs=require('./ice-engine/demo-rosters');
const game=(competition='HA',mode='league',period=4)=>{
 const g=new Match(makeFixture({id:'ot',home:clubs[14],away:clubs[15],mode,competition}));
 g.s.period=period;g.s.elapsed=0;g.s.liveTicks=20;
 for(const t of g.s.teams)if(period===4)t.periodStats.push({...t.periodStats[0]});
 g.setFaceoff();g.s.phase='ice';
 return g;
};
function release(g){
 const a=g.skaters(0)[0];Object.assign(a,{x:BLUE+.15,y:12,vx:-2,vy:0});
 const b=g.skaters(0)[1];Object.assign(b,{x:BLUE-1.6,y:12});
 const p=g.s.puck;
 Object.assign(p,{owner:a.id,side:0,mode:'carry',x:BLUE+.2,y:12});
 g.fire(a,'pass',{x:BLUE-3,y:12},12,{target:b.id});g.advancePuck();
 return b;
}
function carry(g,side){
 const a=g.skaters(side)[0],p=g.s.puck;
 const x=side===0?BLUE:60-BLUE,s=side===0?1:-1;
 Object.assign(a,{x:x+.15*s,y:12,vx:-2*s,vy:0});
 Object.assign(p,{owner:a.id,side,mode:'carry',x:x+.2*s,y:12});
 g.advancePuck();
}
test('HA own carry out stops immediately; offending skaters and queued changes stay locked',()=>{
 const g=game(),ids=g.skaters(0).map(a=>a.id);
 carry(g,0);assert.equal(g.s.phase,'faceoff');assert.equal(g.s.restart.x,10);
 assert.equal(g.s.haRegroup.violations[0],1);assert.equal(g.team(0).penalties.length,0);
 assert.equal(g.chooseHaFaceoff(0,'right'),false);
 assert.equal(g.chooseHaFaceoff(1,'left'),true);assert.equal(g.s.restart.y,22);
 assert.equal(g.chooseHaFaceoff(1,'right'),true);assert.equal(g.s.restart.y,8);
 assert.equal(g.queueLine(0,2),true);assert.equal(g.takeTimeout(0),false);
 g.step(16);assert.equal(g.team(0).pending,2);
 assert.deepEqual(g.skaters(0).map(a=>a.id),ids);
 assert.equal(g.lineLocked(0),true);
 g.step(8);assert.equal(g.s.haRegroup.faceoffFor,null);assert.equal(g.s.phase,'ice');
});
test('HA an exiting pass is not the violation; opponent play cancels it, a teammate playing it after reload does not',()=>{
 const g=game(),b=release(g);
 assert.equal(g.s.phase,'ice'); assert.equal(g.s.haRegroup.exit,0);
 const restored=Match.restore(g.save());assert.equal(restored.s.competition,'HA');
 restored.recordControl(restored.actor(b.id),'pickup');assert.equal(restored.s.phase,'faceoff');
 g.recordControl(g.skaters(1)[0],'pickup');assert.equal(g.s.haRegroup.exit,null);assert.equal(g.s.phase,'ice');
 g.recordControl(b,'duel');assert.deepEqual(g.s.haRegroup.violations,[0,0]);
});
test('HA repeated infractions are per club, create a 4-on-3 bench minor, and do not assign player PIM',()=>{
 const g=game();carry(g,0);g.step(24);carry(g,1);
 assert.deepEqual(g.s.haRegroup.violations,[1,1]);assert.equal(g.s.restart.x,50);
 g.step(24);const ids=g.skaters(0).map(a=>a.id);carry(g,0);
 assert.deepEqual(g.s.haRegroup.violations,[2,1]);assert.ok(g.team(0).penalties[0].bench);
 assert.equal(g.team(0).penalties[0].left,2400);assert.equal(g.team(1).totals.ppChances,1);
 assert.equal(Object.values(g.s.playerStats).reduce((a,p)=>a+p.penaltyMinutes,0),0);
 g.step(16);assert.deepEqual(g.skaters(0).map(a=>a.id),ids);
 assert.equal(g.skaters(1).length,4);assert.equal(g.skaters(0).length,3);
});
test('HA a contested touch gives the attacking opportunity to the opponent, who can play or decline',()=>{
 const first=game(),b=release(first),d=first.skaters(1)[0],p=first.s.puck;
 Object.assign(d,{x:p.x+.52,y:p.y,vx:-2,vy:0});
 first.recordControl(b,'pickup');
 assert.equal(first.s.haRegroup.advantage?.side,0);assert.equal(first.s.phase,'ice');assert.equal(p.owner,null);
 const declined=Match.restore(first.save());assert.equal(declined.haDecline(0),false);
 assert.equal(declined.haDecline(1),true);assert.equal(declined.s.phase,'faceoff');assert.equal(declined.s.haRegroup.faceoffFor,1);
 const timed=Match.restore(first.save());timed.s.haRegroup.advantage.until=timed.s.liveTicks+1;
 Object.assign(timed.actor(d.id),{x:10,y:15});
 timed.one();assert.equal(timed.s.phase,'faceoff');
 first.recordControl(d,'pickup');assert.equal(first.s.haRegroup.advantage,null);assert.equal(first.s.phase,'ice');
 assert.equal(p.owner,d.id);assert.deepEqual(first.s.haRegroup.violations,[0,0]);
});
test('SHL, friendlies, playoffs, regulation and previous snapshots do not use HA overtime rule',()=>{
 for(const g of [game('SHL'),game('HA','friendly'),game('HA','playoff'),game('HA','league',3),game(null)]){
  carry(g,0);assert.equal(g.s.phase,'ice');assert.deepEqual(g.s.haRegroup.violations,[0,0]);
 }
 const old=game().save();delete old.competition;delete old.haRegroup;
 const restored=Match.restore(old);carry(restored,0);assert.equal(restored.s.phase,'ice');
});
test('HA OT regroup is exempt in either direction at unequal strength and must not leave a pending exit',()=>{
 for(const penalized of [0,1])for(const carrying of [0,1]){
  const g=game(),bad=g.skaters(penalized)[0];
  g.team(penalized).penalties.push({id:bad.id,left:200});
  g.s.phase='faceoff';g.setFaceoff();g.s.phase='ice';
  assert.equal(g.skaters(1-penalized).length,4);
  assert.equal(g.skaters(penalized).length,3);
  g.s.haRegroup.exit=carrying;
  carry(g,carrying);
  assert.equal(g.s.phase,'ice');assert.deepEqual(g.s.haRegroup.violations,[0,0]);
  assert.equal(g.s.haRegroup.exit,null);assert.equal(g.s.haRegroup.advantage,null);
 }
});
test('a missed shot curling out of the attack zone is not a deliberate HA regroup',()=>{
 const g=game(),a=g.skaters(0)[0],p=g.s.puck;
 Object.assign(p,{x:BLUE+.25,y:2,vx:-10,vy:0,owner:null,side:0,mode:'shot',flightTicks:50,release:{x:50,from:a.id}});
 g.advancePuck();
 assert.equal(g.s.haRegroup.exit,null);
 g.recordControl(a,'pickup');assert.equal(g.s.phase,'ice');assert.deepEqual(g.s.haRegroup.violations,[0,0]);
});
