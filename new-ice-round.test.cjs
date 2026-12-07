'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {Match}=require('./ice-engine/match');
const {makeFixture,schedule,standings,adaptClub}=require('./ice-engine/season');
const Round=require('./ice-engine/round');
const clubs=require('./ice-engine/demo-rosters');
const fixture=(extra={})=>makeFixture({id:'s1-r1-1',home:clubs[0],away:clubs[1],periodSeconds:70,overtimeSeconds:12,...extra});
test('background output equals the watched engine and splits into the same result at different chunk sizes',()=>{
 const f=fixture(),chunked=Round.runner(f),single=Round.simulate(f);
 let result;while(!(result=chunked.slice(80))){}
 assert.deepEqual(result,single);
 const m=new Match(f);while(m.s.phase!=='finished'){
  if(m.s.phase==='intermission')m.startPeriod();
  m.step(733);
 }
 assert.deepEqual(Round.validate(single,f),Round.summarize(m));
 const corrupted={...result,points:[5,5]};
 assert.throws(()=>Round.validate(corrupted,f),/stämmer inte/);
 const impossible=JSON.parse(JSON.stringify(result));impossible.players[0][0].ppTicks=9999999;
 assert.throws(()=>Round.validate(impossible,f),/ogiltig spelarrad/);
 assert.throws(()=>Round.validate(result,{...f,fixtureId:'other'}),/stämmer inte/);
});
test('a complete paired domestic round can finish out of order without changing table or player lines',()=>{
 const legs=[clubs.slice(0,14),clubs.slice(14)],all=[];
 for(const teams of legs){
  const pool=new Map(teams.map(t=>[t.id,t]));
  const jobs=schedule(teams,1).filter(f=>f.round===1).map(f=>fixture({id:teams[0].id+f.id,home:pool.get(f.home),away:pool.get(f.away)}));
  for(const f of [...jobs].reverse())all.push(Round.validate(Round.simulate(f),f));
 }
 const table=standings(clubs,all);
 assert.equal(table.length,28);assert.ok(table.every(x=>x.games===1));
 assert.equal(table.reduce((s,t)=>s+t.points,0),42);
 assert.equal(table.reduce((s,t)=>s+t.gf-t.ga,0),0);
 assert.deepEqual(table,standings(clubs,[...all].reverse()));
 assert.throws(()=>standings(clubs,[...all,all[0]]),/upprepat/);
});
test('injury-depleted background teams use the available skaters without inventing substitutes',()=>{
 const roster=[
  ...Array.from({length:7},(_,i)=>({id:'f'+i,name:'Forward '+i,pos:['C','VF','HF'][i%3],overall:70+i})),
  ...Array.from({length:4},(_,i)=>({id:'b'+i,name:'Back '+i,pos:'B',overall:76+i})),
  {id:'m0',name:'Målvakt',pos:'MV',overall:75},
  {id:'hurt',name:'Skadad utespelare',pos:'C',overall:98,available:false}
 ];
 const club=adaptClub('Kort bänk',roster,{allowShort:true,pk1:['hurt','f1']});
 const f=fixture({home:club}),m=new Match(f);
 assert.equal(m.team(0).players.length,12);assert.equal(m.skaters(0).length,5);
 assert.equal(m.team(0).players.some(p=>p.rosterId==='hurt'),false);
 assert.ok(club.lines.every(line=>new Set(line.map(p=>p.id)).size===5));
 assert.equal(Round.validate(Round.simulate(f),f).players[0].length,12);
 assert.throws(()=>adaptClub('Skador',roster.filter(p=>p.pos!=='B'),{allowShort:true}),/För få friska/);
});
test('quick play goes past eight periods when needed without making up a playoff winner',()=>{
 const {advance}=require('./ice-engine/round');
 const match={s:{phase:'intermission',period:3,tick:0},elapsed:0,
  startPeriod(){this.s.phase='ice';this.s.period++;this.elapsed=0;return true;},
  step(n){
   const used=Math.min(n,400-this.elapsed);
   this.s.tick+=used;this.elapsed+=used;
   if(this.elapsed===400)this.s.phase=this.s.period===12?'finished':'intermission';
  }};
 assert.equal(advance(match,3250),false);
 assert.equal(match.s.period,12);
 assert.equal(match.s.tick,3250);
 assert.equal(match.s.phase,'ice');
 assert.equal(advance(match,350),true);
 assert.equal(match.s.period,12);
 assert.equal(match.s.tick,3600);
});
