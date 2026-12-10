'use strict';
// Each tick checks the same motor as the browser and quick-sim, but disposable.
const assert=require('node:assert/strict');
const {Match,STEP}=require('./match');
const {makeFixture,schedule}=require('./season');
const teams=require('./demo-rosters');
const cases=Number(process.argv[2]??6);
if(!Number.isInteger(cases)||cases<2||cases>128)throw Error('Use 2–128 games per league');
for(const [league,source] of [['SHL',teams.slice(0,14)],['HA',teams.slice(14)]]){
 const byName=new Map(source.map(t=>[t.id,t]));
 const games=schedule(source,4).filter((_,i)=>i%Math.floor(364/cases)===0).slice(0,cases);
 let ticks=0,stoppages=0,objectSamples=0;
 for(const f of games){
  const game=new Match(makeFixture({id:'invariants-'+league+'-'+f.id,home:byName.get(f.home),away:byName.get(f.away),competition:league}));
  while(game.s.phase!=='finished'){
   const before=game.s;
   if(before.phase==='intermission'||before.phase==='shootout'){
    if(before.phase==='intermission') assert.ok(game.startPeriod());
    else game.one();
    continue;
   }
   const live=before.liveTicks,phase=before.phase,clock=before.elapsed,prior=before.whistles;
   assert.ok(game.one());
   const s=game.s;
   assert.ok(++ticks<400000*cases);
   if(phase==='faceoff'){assert.equal(s.liveTicks,live);assert.equal(s.elapsed,clock);}
   else if(phase==='ice'){assert.equal(s.liveTicks,live+1);assert.equal(s.elapsed,clock+1);}
   if(s.whistles>prior)stoppages++;
   if(s.liveTicks%10===0){
    objectSamples++;
    const ids=s.actors.map(x=>x.id);
    assert.equal(new Set(ids).size,ids.length);
    assert.ok(s.puck.x>=0&&s.puck.x<=60&&s.puck.y>=0&&s.puck.y<=30,JSON.stringify(s.puck));
    assert.ok(s.actors.every(a=>a.x>=0&&a.x<=60&&a.y>=0&&a.y<=30));
    assert.ok(s.puck.owner===null||ids.includes(s.puck.owner));
    for(const a of s.actors){assert.ok(Number.isFinite(a.vx)&&Number.isFinite(a.vy));}
   }
   if(s.tick===2477){
    const hydrated=Match.restore(game.save());
    hydrated.step(13);game.step(13);
    assert.deepEqual(hydrated.save(),game.save());
   }
  }
  const r=game.result();
  for(let i=0;i<2;i++){
   const shots=r.shotLog.filter(e=>e.side===i&&['save','goal'].includes(e.outcome));
   const goals=shots.filter(e=>e.outcome==='goal').length;
   assert.equal(goals,r.iceScore[i]);
   assert.equal(goals,r.timeline.filter(e=>e.side===i&&e.type==='goal').length);
   assert.equal(shots.length,r.periods[i].reduce((n,p)=>n+p.shots,0));
   assert.equal(shots.length,r.playerLines[i].reduce((n,p)=>n+p.shots,0));
   assert.equal(r.playerLines[i].reduce((n,p)=>n+p.goals,0),goals);
  }
  assert.equal(r.liveSeconds,game.s.liveTicks*STEP);
 }
 console.log(JSON.stringify({league,games:games.length,ticks,stoppages,objectSamples}));
}
