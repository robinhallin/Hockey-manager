'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const draft=require('./ice-engine/draft-mode');
const round=require('./ice-engine/round');

test('same draft seed, valid options, exclusive picks and balanced coach order',()=>{
 const s=draft.make(761,['HV71','AIK']),t=draft.make(761,['HV71','AIK']),order=[];
 assert.equal(draft.pick(s,'not offered'),false);
 assert.throws(()=>draft.fixture(s),/inte färdig/);
 assert.throws(()=>draft.make(761,['HV71','hV71']),/olika lagnamn/);
 while(!draft.status(s).done){
  const options=draft.offers(s);
  assert.equal(options.length,5);
  assert.deepEqual(options.map(x=>x.id),draft.offers(t).map(x=>x.id));
  order.push(draft.status(s).side);
  assert.ok(draft.pick(s,options[0].id));
  assert.ok(draft.pick(t,options[0].id));
  assert.equal(draft.pick(s,options[0].id),false);
 }
 assert.deepEqual(order.slice(0,8),[0,1,1,0,0,1,1,0]);
 assert.equal(new Set(s.picks.map(x=>x.id)).size,22);
 for(const side of [0,1])assert.deepEqual(draft.roster(s,side).map(x=>x.role),['C','LW','RW','LD','RD','G','C','LW','RW','LD','RD']);
});

test('both drafted teams and coaching styles enter the real match engine',()=>{
 const s=draft.make(934333,['Guld','Blå']);
 while(!draft.status(s).done)draft.pick(s,draft.offers(s)[0].id);
 assert.equal(draft.plan(s,2,'press'),false);
 assert.equal(draft.plan(s,0,'fake'),false);
 assert.ok(draft.plan(s,1,'protect'));
 const f=draft.fixture(s);
 assert.equal(f.teams[1].plan,'protect');
 const v=round.validate(round.simulate(f),f);
 assert.ok(v.score[v.winner]>v.score[1-v.winner]);
 assert.deepEqual(v.players.map(p=>p.length),[11,11]);
 assert.ok(v.liveSeconds>=540);
});
