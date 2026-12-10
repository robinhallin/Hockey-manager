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

// Exercise the live controls while repeatedly restoring the actually recorded
// match. The uninterrupted view runs the same clock, commands and start seed.
for(const [competition,group] of [['SHL',teams.slice(0,14)],['HA',teams.slice(14)]]){
 const byName=new Map(group.map(t=>[t.id,t]));
 const games=schedule(group,2).slice(48,52);
 let commands=0,restores=0,periods=0;
 for(const f of games){
  const fixture=makeFixture({id:'coach-restore-'+f.id,home:byName.get(f.home),away:byName.get(f.away),competition});
  let replay=new Match({...fixture,recordReplay:true});
  const plain=new Match(fixture);
  let changes=0,stops=0,saved=0;
  while(replay.s.phase!=='finished'){
   const live=replay.s.liveTicks;
   assert.equal(plain.s.phase,replay.s.phase);
   assert.ok(replay.s.tick<410000);
   if(replay.s.phase==='intermission'){
    for(const g of [replay,plain]){
     assert.ok(g.benchMessage(0,'calm','team',true));
     assert.ok(!g.benchMessage(0,'demand','team',true));
     assert.ok(g.startPeriod());
    }
    stops++;
   }
   if(replay.s.phase==='ice'&&live%5501===720){
    const select=changes%2===0;
    for(const g of [replay,plain]){
     assert.ok(g.setQuickOrder(changes%2,'tempo',select?'high':'low'));
     assert.ok(g.setQuickOrder(changes%2,'shot',select?'more':'selective'));
     assert.ok(g.setQuickOrder(changes%2,'defend',select?'slot':'wall'));
    }
    changes++;
   }
   replay.one();plain.one();
   if(replay.s.tick%2753===11){replay=Match.restore(replay.save());saved++;}
  }
  assert.deepEqual(replay.result(),plain.result());
  const shotGoals=replay.s.shotLog.filter(e=>e.outcome==='goal').length;
  assert.equal(shotGoals,replay.s.result.iceScore.reduce((a,b)=>a+b,0));
  assert.ok(replay.s.replay.clips.length>0&&replay.s.replay.clips.length<=8);
  assert.ok(changes>4&&stops>=2&&saved>20);
  commands+=changes*3;restores+=saved;periods+=stops;
 }
 console.log(JSON.stringify({competition,coachedGames:games.length,commands,restsCompared:periods,restores}));
}
