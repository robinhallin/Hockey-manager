'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {Match,STEP,coachPlanPulse}=require('./ice-engine/match');
const {makeFixture}=require('./ice-engine/season');
const round=require('./ice-engine/round');

const teams=(risks=[.25,.7])=>new Match().s.teams.map((t,i)=>({
 id:t.id,name:t.name,coachRisk:risks[i],
 lines:[0,1,2,3].map(unit=>t.players.filter(p=>p.unit===unit)),goalie:t.players.find(p=>p.role==='G')
}));
function at(remaining,score,risks,old=false){
 const [home,away]=teams(risks),fixture=makeFixture({id:'coach-logic',home,away,competition:'SHL'});
 const fresh=new Match(fixture);
 const s=fresh.save();
 if(old)for(const t of s.teams)delete t.coach;
 s.period=3;s.phase='ice';
 s.elapsed=Math.round((1200-remaining)/STEP);s.liveTicks=48000+s.elapsed;
 s.teams.forEach((t,i)=>{t.totals.goals=score[i];t.periodStats[2].goals=score[i]});
 return Match.restore(s);
}
const events=g=>g.s.timeline.filter(e=>e.aiCoach);
const plans=g=>g.s.teams.map(t=>t.plan);
test('changes occur at an eligible whistle and use score, time and temperament',()=>{
 const g=at(300,[1,0]);
 g.reviewAICoaches();assert.deepEqual(plans(g),['balanced','balanced']);
 g.whistle('Icing',1);
 assert.deepEqual(plans(g),['protect','balanced'],'icing locks only the offending side');
 g.whistle('Offside',1);
 assert.deepEqual(plans(g),['protect','press']);
 assert.deepEqual(events(g).map(e=>[e.period,e.side,e.aiCoach]),[[3,0,'protect'],[3,1,'chase']]);
 g.whistle('Blockering',0);assert.equal(events(g).length,2);
 g.team(1).totals.goals=1;g.whistle('Mål',1);
 assert.deepEqual(plans(g),['balanced','balanced']);
 assert.equal(events(g).length,4);
 const flipped=at(300,[0,1],[.7,.25]);flipped.whistle('Offside');
 assert.deepEqual(plans(flipped),['press','protect']);
 const careful=at(350,[0,1],[.25,.7]);careful.whistle('Offside');
 assert.deepEqual(plans(careful),['balanced','balanced']);
 const twoDown=at(400,[0,2],[.25,.7]);twoDown.whistle('Offside');
 assert.deepEqual(plans(twoDown),['press','balanced']);
});

test('user tactics, older snapshots and special teams are not overridden',()=>{
 const player=at(200,[0,1],[undefined,.35]);player.plan(0,'counter');
 player.whistle('Blockering',0);
 assert.deepEqual(plans(player),['counter','protect']);
 assert.equal(coachPlanPulse(player.s,0).afterReason,'change');
 const old=at(200,[0,1],undefined,true);old.whistle('Blockering',0);
 assert.deepEqual(plans(old),['balanced','balanced']);assert.equal(events(old).length,0);
 const pk=at(200,[0,1]);pk.team(1).penalties.push({id:pk.team(1).players[0].id,left:500});
 pk.whistle('Blockering',0);
 assert.deepEqual(plans(pk),['balanced','balanced']);
 const second=at(200,[0,1]);second.s.period=2;second.whistle('Offside');
 assert.equal(events(second).length,0);
 const final=at(0,[0,1]);final.whistle('Offside');
 assert.equal(events(final).length,0);
});

test('reload around the whistle is exact and overtime starts on the base plan',()=>{
 const g=at(180,[1,0]), before=Match.restore(g.save());
 for(const m of [g,before])m.whistle('Blockering',0);
 assert.deepEqual(g.save(),before.save());
 const after=Match.restore(g.save());assert.deepEqual(after.save(),g.save());
 after.s.phase='intermission';after.team(1).totals.goals=1;after.startPeriod();
 assert.deepEqual(plans(after),['balanced','balanced']);
 assert.ok(events(after).slice(-2).every(e=>e.period===4&&e.aiCoach==='reset'));
});

test('full SHL fixture: watched steps, restore, quick finish and background agree',()=>{
 const [home,away]=teams();let sawDecision=false;
 // A specific seed may no longer lead to an eligible third-period whistle
 // when the simulation improves. Check a fixed sample, retaining parity for
 // every run and requiring at least one real AI match intervention.
 for(const seed of [10,7,31]){
  const fixture=makeFixture({id:'coach-parity',home,away,seed,competition:'SHL'});
  let watched=new Match(fixture);const quick=new Match(fixture);
  while(watched.s.phase!=='finished'){
   if(watched.s.phase==='intermission')watched.startPeriod();
   watched.step(1000);
   if(watched.s.period===3&&watched.s.phase==='faceoff')watched=Match.restore(watched.save());
  }
  sawDecision||=events(watched).length>0;
  assert.ok(round.advance(quick));
  assert.deepEqual(watched.result(),quick.result());
  const background=round.validate(round.simulate(fixture),fixture);
  assert.deepEqual(background,round.summarize(watched));
 }
 assert.ok(sawDecision,'the controlled sample must exercise a real AI match decision');
});

test('AI reacts early only to sustained recorded even-strength pressure at a legal whistle',()=>{
 const prepare=(risk,situation='even')=>{
  const [home,away]=teams([risk,.8]),f=makeFixture({id:'coach-early-read',competition:'SHL',home,away});
  const m=new Match(f),s=m.s;s.period=2;s.elapsed=7000;s.liveTicks=s.regulationTicks+s.elapsed;
  s.phase='ice';m.team(1).totals.goals=1;
  s.shotLog=[0,1,1,1,1,1].map((side,i)=>({side,situation,outcome:'save',time:s.liveTicks*STEP-12-i*5}));
  return m;
 };
 const live=prepare(.66),quiet=prepare(.22),fromSpecial=prepare(.66,'pp');
 for(const g of [live,quiet,fromSpecial])g.whistle('Blockering',0);
 assert.equal(quiet.team(0).plan,'balanced');assert.equal(fromSpecial.team(0).plan,'balanced');
 assert.equal(live.team(0).plan,'counter');assert.match(events(live).at(-1).text,/1–5 i skott/);
 const restored=Match.restore(live.save());restored.whistle('Blockering',0);
 assert.equal(events(restored).filter(e=>e.aiCoach==='counter-pressure').length,1);
});
