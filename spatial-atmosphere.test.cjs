'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function fresh(){
 const c=vm.createContext({NewIce:{STEP:.05}});
 vm.runInContext(fs.readFileSync('spatial-atmosphere.js','utf8'),c);
 const atm=vm.runInContext('SpatialAtmosphere',c);
 const s={mode:'league',phase:'live',period:1,elapsed:100,periodTicks:24000,liveTicks:100,eventSeq:0,events:[],teams:[{name:'HV71',totals:{goals:0}},{name:'AIK',totals:{goals:0}}]};
 const o={source:{},visible:true,playing:true,audio:true,now:100};
 return {s,o,draw:(time=100,extra={})=>atm.sample(s,{...o,now:time,...extra}),
 emit:(type,side)=>s.events.push({id:++s.eventSeq,type,side,period:s.period,time:s.elapsed*.05})};
}
test('uses actual home/away sides, reacts once, then returns to the current situation',()=>{
 const {s,draw,emit}=fresh();
 assert.equal(draw().cue,null);
 emit('save',0);emit('goal',1);
 const original=JSON.stringify(s),a=draw();
 assert.equal(a.scene.label,'Bortaklacken jublar');
 assert.equal(a.scene.detail,'AIK gör mål');
 assert.equal(a.cue.home,false);assert.equal(a.cue.tone,'goal');
 assert.equal(JSON.stringify(s),original);
 assert.equal(draw(200).cue,null);assert.equal(draw(200).scene.label,'Bortaklacken jublar');
 assert.equal(draw(4100).scene.label,'Matchen pågår');
 emit('goal',0);assert.equal(draw(4200).scene.label,'Hemmapubliken jublar');
});
test('muting leaves the visual cue; pause, rewind, hidden view and restoration do not replay events',()=>{
 const {s,draw,emit}=fresh();draw();
 emit('post',1);assert.equal(draw(300,{audio:false}).scene.label,'Stolpträff');
 assert.equal(draw(301).cue,null);
 emit('penalty',0);assert.equal(draw(400,{playing:false}).cue,null);
 assert.equal(draw(401).cue,null);
 emit('goal',0);assert.equal(draw(450,{visible:false}).cue,null);
 assert.equal(draw(451).cue,null);
 assert.equal(draw(500,{source:{}}).cue,null);
 s.eventSeq=0;s.events=[];assert.equal(draw(600).cue,null);
});
test('late tension, playoff and overtime are driven by real state, not attendance',()=>{
 const {s,draw}=fresh();s.mode='playoff';assert.equal(draw().scene.label,'Slutspel');
 s.period=3;s.elapsed=s.periodTicks-3601;assert.equal(draw().scene.label,'Slutspel');
 s.elapsed++;assert.equal(draw().scene.label,'Tätt i avslutningen');
 s.teams[0].totals.goals=2;assert.equal(draw().scene.label,'Slutspel');
 s.period=4;assert.equal(draw().scene.label,'Förlängning');
 s.phase='intermission';assert.equal(draw().scene.label,'Periodpaus');
});
