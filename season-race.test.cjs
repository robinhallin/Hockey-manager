'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {hmRaceModel}=require('./season-race');
const names='ABCDEFGHIJKLMN'.split('');
const table=pts=>names.map((name,i)=>({name,pts:pts[i],gp:51}));
const game=(home,away,round=52)=>({home,away,round,date:'2027-03-20',played:false});
const points=[[3,0],[2,1],[1,2],[0,3]];
test('points-only rank bounds match independent exhaustive outcomes, with ties left open',()=>{
 const rows=table([100,99,93,91,88,84,83,82,81,80,80,79,75,72]);
 const fixtures=[game('J','K'),game('I','H'),game('L','M'),game('A','B'),game('C','D'),game('E','N'),game('F','G')];
 const snapshot=JSON.stringify({rows,fixtures});
 const model=hmRaceModel(rows,fixtures,'J','SHL');
 assert.ok(model.finalRound);
 assert.equal(model.cut.rank,10);
 assert.equal(model.opponent,'K');
 assert.ok(model.watch.some(x=>x.g.home==='L'));
 assert.ok(model.watch.every(x=>x.g.home!=='A'));
 for(const [gain,away] of points){
  let low=Infinity,high=0;
  const walk=(pending,p)=>{
   if(!pending.length){
    low=Math.min(low,1+Object.keys(p).filter(n=>n!=='J'&&p[n]>p.J).length);
    high=Math.max(high,1+Object.keys(p).filter(n=>n!=='J'&&p[n]>=p.J).length);
    return;
   }
   for(const [h,a] of points)walk(pending.slice(1),{...p,[pending[0].home]:p[pending[0].home]+h,[pending[0].away]:p[pending[0].away]+a});
  };
  const initial=Object.fromEntries(rows.map(t=>[t.name,t.pts]));initial.J+=gain;initial.K+=away;
  walk(fixtures.slice(1),initial);
  const o=model.options.find(x=>x.gain===gain);
  assert.deepEqual([o.best,o.worst],[low,high]);
 }
 assert.equal(JSON.stringify({rows,fixtures}),snapshot);
});

test('same rules on the road and do not invent a HA relegation cutoff',()=>{
 const rows=table([111,110,109,108,107,106,105,104,103,101,70,69,68,67]);
 const fixtures=[game('M','L'),game('N','K'),game('F','I')];
 const shl=hmRaceModel(rows,fixtures,'L','SHL');
 assert.equal(shl.cut.rank,12);
 assert.equal(shl.options[0].best,11);
 assert.equal(shl.options[3].worst,14);
 assert.equal(hmRaceModel(rows,fixtures,'L','HA').cut.rank,10);
 assert.equal(hmRaceModel(rows,fixtures,'L','SHL',{qualifier:false}).cut.rank,10);
 const other=hmRaceModel(rows,fixtures,'L','CH_NL');assert.equal(other,null);
});

test('played games, playoffs, unrelated leagues, absent fixtures and malformed rounds',()=>{
 const rows=table([100,99,93,91,88,84,83,82,81,80,80,79,75,72]);
 const cleaned=[game('J','K'),{...game('I','H'),played:true},{...game('J','M'),seriesId:'playin'},game('X','Y'),game('L','M',53)];
 const model=hmRaceModel(rows,cleaned,'J','SHL');
 assert.equal(model.finalRound,false);
 assert.equal(model.gamesLeft,1);
 assert.equal(model.watch.length,0);
 assert.equal(hmRaceModel(rows,[...cleaned,game('J','A')],'J','SHL'),null);
 assert.equal(hmRaceModel(rows,cleaned.slice(1),'J','SHL'),null);
 assert.equal(hmRaceModel(rows,Array.from({length:7},(_,i)=>game('J','K',46+i)),'J','SHL'),null);
});
