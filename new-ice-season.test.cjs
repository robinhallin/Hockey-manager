'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {Match,NET,BLUE,STEP}=require('./ice-engine/match');
const {makeFixture,simulate,standings,commitResult,schedule,adaptClub}=require('./ice-engine/season');
const clubs=require('./ice-engine/demo-rosters');
const home=clubs.find(t=>t.id==='HV71'),away=clubs.find(t=>t.id==='Björklöven');
const fixture=(extra={})=>makeFixture({id:'all-1',home,away,periodSeconds:7,overtimeSeconds:6,...extra});
function tieAtEnd(m,period){
 while(m.s.period<period){m.closePeriod();assert.ok(m.startPeriod());}
 m.closePeriod();
}
function score(m,side,keeper=true){
 const s=m.s, a=m.skaters(side)[0];m.recordControl(a,'faceoff');
 if(!keeper)s.actors=s.actors.filter(a=>a.side===side||a.role!=='G');
 Object.assign(s.puck,{x:side===0?NET-.09:60-NET+.09,y:15,vx:side===0?20:-20,vy:0,owner:null,mode:'shot',side,release:{quality:.65,from:a.id}});
 m.add(side,'attempts');m.credit(a.id,'attempts');
 const rand=m.rnd;m.rnd=()=>.999;m.advancePuck();m.rnd=rand;
 return a;
}
test('a regulation win ends at three periods and awards 3/0',()=>{
 const m=new Match(fixture());m.s.phase='ice';
 score(m,0);tieAtEnd(m,3);
 assert.deepEqual(m.result().points,[3,0]);assert.equal(m.result().via,'REG');
 assert.deepEqual(m.result().score,[1,0]);
 assert.equal(m.startPeriod(),false);
});
test('league overtime is 3x3 with a five-minute limit and sudden death; 2/1 points',()=>{
 const args=fixture();delete args.overtimeSeconds;
 const m=new Match(args);tieAtEnd(m,3);assert.ok(m.startPeriod());
 assert.equal(m.s.periodTicks,300/STEP);assert.equal(m.s.period,4);
 assert.equal(m.skaters(0).length,3);assert.equal(m.skaters(1).length,3);
 m.s.phase='ice';const a=score(m,1);
 const result=m.result();
 assert.equal(m.s.phase,'finished');assert.equal(result.via,'OT');assert.deepEqual(result.points,[1,2]);assert.equal(result.score[1],1);
 assert.equal(result.playerLines[1].find(p=>p.id===m.player(a).rosterId).goals,1);
 assert.equal(result.periods[1][3].goals,1);
});
test('late league minors produce 4 on 3, not 3 on 2',()=>{
 const m=new Match(fixture());tieAtEnd(m,3);
 const a=m.skaters(0)[0];m.team(0).penalties=[{id:a.id,left:200}];
 assert.ok(m.startPeriod());assert.equal(m.skaters(0).length,3);assert.equal(m.skaters(1).length,4);
 assert.equal(m.actor(a.id),undefined);
});
test('shootout starts with away team and records only the decisive scoreboard goal',()=>{
 const m=new Match(fixture());tieAtEnd(m,4);assert.ok(m.startPeriod());
 assert.equal(m.s.phase,'shootout');const clock=m.s.elapsed;
 const sequence=[.80,.4,.12,.4,.13,.4,.85,.4,.86,.4];
 m.rnd=()=>sequence.shift()??.9;
 m.step(200);assert.equal(m.s.elapsed,clock);
 const r=m.result();
 assert.equal(r.via,'SO');assert.deepEqual(r.score,[1,0]);assert.deepEqual(r.iceScore,[0,0]);assert.deepEqual(r.points,[2,1]);
 assert.equal(r.shootout.attempts[0].side,1);assert.equal(r.shootout.attempts.length,4);
 assert.equal(r.shootout.goals[0],2);assert.equal(r.periods[0].flatMap(p=>p.shots).reduce((a,b)=>a+b,0),0);
 assert.ok(r.shootout.deciding.shooterId);
});
test('shootout sudden death requires the same number of shots and survives save/reload',()=>{
 const m=new Match(fixture());tieAtEnd(m,4);m.startPeriod();
 const pattern=[.95,.5,.95,.5,.95,.5,.95,.5,.95,.5,.95,.5,.02,.5,.9,.5];
 m.rnd=()=>pattern.shift()??.9;
 for(let i=0;i<6;i++)m.step(m.s.pause);
 assert.equal(m.s.shootout.attempts.length,6);
 const copy=Match.restore(m.save());copy.rnd=()=>.99;assert.deepEqual(copy.save(),m.save());
 m.step(m.s.pause);assert.equal(m.s.phase,'shootout');
 m.step(m.s.pause);assert.equal(m.result().winner,1);assert.equal(m.result().shootout.attempts.length,8);
});
test('playoffs use repeated five-on-five overtime and never use league points',()=>{
 const m=new Match(fixture({mode:'playoff'}));tieAtEnd(m,3);m.startPeriod();
 m.closePeriod();m.startPeriod();
 assert.equal(m.s.period,5);assert.equal(m.skaters(0).length,5);
 m.s.phase='ice';score(m,0);
 assert.equal(m.result().via,'OT');assert.equal(m.result().points,null);
});
test('offside dump is delayed, tags up, or whistles on attacking touch',()=>{
 const setup=()=>{
  const m=new Match(fixture());m.s.phase='ice';
  const [a,b]=m.skaters(0);b.x=BLUE+2;a.x=BLUE-.8;
  Object.assign(m.s.puck,{x:BLUE-.18,y:15,vx:9,vy:0,side:0,owner:null,mode:'dump',release:{icing:false,from:a.id},flightTicks:0});
  m.advancePuck();assert.equal(m.s.phase,'ice');assert.equal(m.s.delayedOffside,0);return {m,b};
 };
 const {m,b}=setup();m.recordControl(b,'pickup');
 assert.equal(m.s.reason,'Offside');assert.equal(m.team(0).totals.offside,1);
 const other=setup();for(const a of other.m.skaters(0))a.x=BLUE-1;
 other.m.advancePuck();assert.equal(other.m.s.delayedOffside,null);assert.equal(other.m.s.phase,'ice');
});
test('a delayed minor is called on offending control and falls on a goal at even strength',()=>{
 const m=new Match(fixture()),a=m.skaters(0)[0];
 m.s.phase='ice';m.s.delayedPenalty={id:a.id,side:0,name:m.player(a).name};
 m.recordControl(a,'duel');assert.equal(m.s.reason,'Utvisning');assert.equal(m.team(0).penalties.length,1);
 assert.equal(m.s.playerStats[a.id].penaltyMinutes,2);
 const n=new Match(fixture()),b=n.skaters(0)[0];n.s.phase='ice';n.s.delayedPenalty={id:b.id,side:0,name:n.player(b).name};
 score(n,1);assert.equal(n.s.reason,'Mål');assert.equal(n.team(0).penalties.length,0);assert.equal(n.s.delayedPenalty,null);
});
test('a goalie pull replaces the keeper with one real extra skater and allows an empty-net goal',()=>{
 const m=new Match(fixture());tieAtEnd(m,2);m.startPeriod();m.s.phase='ice';
 assert.ok(m.requestGoalie(0,true));const a=m.skaters(0)[0];m.recordControl(a,'faceoff');m.s.puck.x=44;
 m.setGoalies();assert.equal(m.skaters(0).length,6);assert.ok(m.team(0).empty);
 assert.equal(m.s.actors.filter(a=>a.side===0&&a.role==='G').length,0);
 score(m,1,false);assert.ok(m.s.events.find(e=>e.type==='goal').emptyNet);
});
test('live, quick sim and a restored fixture agree on player and scoreboard results',()=>{
 const args=fixture(),m=new Match(args);
 m.step(100);const saved=m.save();const a=simulate(args),b=simulate(args,saved);
 assert.deepEqual(a.result,b.result);assert.deepEqual(a.snapshot,b.snapshot);
 for(const side of [0,1]){
  const team=a.result.playerLines[side];
  assert.ok(team.every(p=>Number.isFinite(p.iceTicks)&&p.iceTicks>=0));
  assert.equal(team.reduce((sum,p)=>sum+p.goals,0),a.result.iceScore[side]);
  assert.equal(team.reduce((sum,p)=>sum+p.shots,0),a.result.periods[side].reduce((sum,p)=>sum+p.shots,0));
 }
 assert.throws(()=>simulate({...args,fixtureId:'other'},saved),/annan match/);
 const initial=[];const ledger=commitResult(initial,a.result);assert.deepEqual(initial,[]);
 assert.equal(commitResult(ledger,a.result),ledger);
 assert.throws(()=>commitResult(ledger,{...a.result,score:[19,0]}),/annat registrerat/);
 assert.equal(standings([home,away],ledger).reduce((s,t)=>s+t.points,0),3);
});
test('28 existing game clubs can start a fixture and 14 teams receive 52 rounds',()=>{
 assert.equal(clubs.length,28);
 for(let i=0;i<clubs.length;i+=2){
  const m=new Match(makeFixture({home:clubs[i],away:clubs[i+1],id:'short'+i}));
  assert.equal(m.skaters(0).length,5);assert.equal(m.skaters(1).length,5);
  assert.equal(m.team(0).players.length,19);
 }
 const schedule52=schedule(clubs.slice(0,14));assert.equal(schedule52.length,364);
 for(const c of clubs.slice(0,14)){
  assert.equal(schedule52.filter(f=>f.home===c.id).length,26);
  assert.equal(schedule52.filter(f=>f.away===c.id).length,26);
 }
});
test('the legacy roster adapter retains IDs, respects selection and rejects missing players without mutating input',()=>{
 const roster=home.lines.flat().filter((p,i,l)=>l.findIndex(q=>q.id===p.id)===i).map((p,i)=>({id:p.id,name:p.name,pos:i%5<3?'F':'B',overall:75,attributes:{shooting:12}}));
 // Rebuild position tags from the actual roles, for shared defenders as well.
 for(const line of home.lines)for(let i=0;i<5;i++)roster.find(p=>p.id===line[i].id).pos=['C','VF','HF','B','B'][i];
 roster.push({id:home.goalie.id,name:home.goalie.name,pos:'MV',overall:82,attributes:{reflexes:15}});
 const evidence=JSON.stringify(roster);
 const f=home.lines.flatMap(l=>[l[1].id,l[0].id,l[2].id]),d=home.lines.slice(0,3).flatMap(l=>l.slice(3).map(p=>p.id));
 const team=adaptClub('HV71',roster,{forwards:f,defense:d,goalie:home.goalie.id});
 assert.equal(team.lines[0][0].id,f[1]);assert.equal(team.goalie.skill.save,.75);assert.equal(JSON.stringify(roster),evidence);
 assert.throws(()=>adaptClub('HV71',roster,{forwards:['missing',...f.slice(1)],defense:d}),/Spelaren saknas/);
});

test('timeout stops play, is saved, and cannot get the offending team out of icing',()=>{
 const m=new Match(fixture());m.step(50);
 m.whistle('Icing',0);assert.equal(m.takeTimeout(0),false);
 const ticks=m.s.elapsed;assert.equal(m.takeTimeout(1),true);
 assert.equal(m.takeTimeout(1),false);const copy=Match.restore(m.save());
 copy.step(120);assert.equal(copy.s.elapsed,ticks);assert.equal(copy.s.phase,'faceoff');
});
test('hybrid race waves icing when the attacker is clearly first to the puck',()=>{
 const m=new Match(fixture()),s=m.s,a=m.skaters(0)[0];s.phase='ice';
 Object.assign(a,{x:53.4,y:3,vx:5,vy:0});
 for(const b of m.skaters(1))Object.assign(b,{x:40,y:20,vx:0,vy:0});
 Object.assign(s.puck,{x:NET-.2,y:3,vx:12,vy:0,mode:'dump',side:0,release:{icing:true,from:a.id}});
 m.advancePuck();
 assert.equal(s.phase,'ice');assert.equal(s.puck.release.icing,false);
 assert.equal(m.team(0).totals.icing,0);
 assert.ok(s.events.some(e=>e.type==='icing-waved'));
});
test('domestic table preserves point/goal precedence before a tied mini-league',()=>{
 const {domesticTableOrder}=require('./ice-engine/season');
 const rows=[
  {name:'Först',pts:22,gf:14,ga:9},{name:'Sist',pts:21,gf:50,ga:45},
  {name:'A',pts:22,gf:22,ga:17},{name:'B',pts:22,gf:22,ga:17},{name:'C',pts:22,gf:22,ga:17}
 ];
 const g=(home,away,homeGoals,awayGoals,opts={})=>({played:true,home,away,homeGoals,awayGoals,...opts});
 const games=[g('A','B',3,2,{overtime:true}),g('B','C',3,1),g('C','A',2,1),g('A','B',9,0,{seriesId:'x'}),
  g('Först','C',9,0),g('A','B',9,0,{played:false})];
 // B=4, C=3, A=2 in the mini-league; the overall goals and points remain decisive outside it.
 assert.deepEqual(domesticTableOrder(rows,games,2027).map(t=>t.name),['B','C','A','Först','Sist']);
 assert.equal(rows[0].name,'Först');
});
