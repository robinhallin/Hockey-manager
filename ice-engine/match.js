/* Independent spatial simulation; no DOM, no career state, no system clock. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NewIce=api;})(globalThis,function(){
'use strict';
const STEP=.05, LENGTH=60, WIDTH=30, BLUE=38, NET=56, GOAL_HALF=.91;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)), distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const attack=(side,x)=>side===0?x:LENGTH-x, xy=(side,x,y)=>({x:attack(side,x),y:side===0?y:WIDTH-y});
const bench=side=>xy(side,30,1.3);
const dir=side=>side===0?1:-1, copy=x=>JSON.parse(JSON.stringify(x));
const roles=['C','LW','RW','LD','RD'];
const tactics={
 balanced:{label:'Balanserat',forecheck:1,risk:.45,dump:.16,shot:0,tempo:1,physical:.48},
 press:{label:'Hög press',forecheck:2,risk:.45,dump:.16,shot:0,tempo:1,physical:.48},
 counter:{label:'Kontra',forecheck:1,risk:.80,dump:.29,shot:.02,tempo:1.04,physical:.48},
 protect:{label:'Säkra mitten',forecheck:1,risk:.34,dump:.20,shot:-.03,tempo:.98,physical:.40}
};
const statLine=()=>({goals:0,shots:0,attempts:0,saves:0,posts:0,chances:0,passes:0,completed:0,picks:0,ozWins:0,entries:0,dumps:0,offside:0,icing:0,draws:0,penalties:0,ppGoals:0,timeWithPuck:0,changes:0,flyChanges:0,flySkaters:0});
const speed=p=>4.65+(p.skill.skate||.5)*2.1;
function roster(side,name){
 const home=[['Hepojärvi','Eriksson','Myšák','Borgman','Fransson'],['Kero','Ang','Tedenby','Lagerberg','Hansson'],['Sandberg','Lindström','Persson','Sjöholm','Berg'],['Nyman','Nyberg','Wärn','Karlsson','Nilsson']];
 const away=[['Wallmark','Possler','Dower Nilsson','Wikland','Björk'],['Liss','Weigel','Forsberg','Hutchings','Flood'],['Stål Lyrenäs','Berger','Lundberg','Svensson','Olofsson'],['Svanlund','Friberg','Bengtsson','Andersson','Gustafsson']];
 const list=side===0?home:away;
 return {name,players:list.flatMap((line,l)=>line.map((n,i)=>({name:n,id:side+':'+l+':'+i,unit:l,number:l*7+i+9,role:roles[i],energy:100,skill:{skate:.58+(i%3)*.10-l*.045,pass:.63+(i===0?.12:0)-l*.054,shot:.66+(i===2?.12:0)-l*.074,check:.60+(i>=3?.14:0),discipline:.71-l*.025}}))).concat({name:side===0?'Sandström':'Voutilainen',id:side+':G',unit:-1,number:side===0?31:35,role:'G',energy:100,skill:{skate:.67,save:.78}})};
}
function newMatch({seed=7126,periodSeconds=1200}={}){
 const periodTicks=Math.round(Number(periodSeconds)/STEP);
 if(!Number.isInteger(periodTicks)||periodTicks<100||periodTicks>36000)throw RangeError('Ogiltig periodlängd');
 return {version:1,rng:Number(seed)>>>0,period:1,periodTicks,elapsed:0,tick:0,liveTicks:0,phase:'faceoff',pause:20,reason:'Nedsläpp',whistles:0,focus:null,restart:{x:30,y:15},clockStop:'pregame',
  teams:[roster(0,'HV71'),roster(1,'Björklöven')].map((r,side)=>({...r,side,unit:0,pending:null,lineChange:null,shift:0,length:45,plan:'balanced',penalties:[],totals:statLine(),periodStats:[statLine(),statLine(),statLine()]})),
  actors:[],puck:{x:30,y:15,vx:0,vy:0,mode:'loose',owner:null,side:null,target:null,flightTicks:0,release:null},
  nextDecision:0,contactUntil:0,looseSince:0,cycleSince:0,eventSeq:0,events:[]};
}
class Match{
 constructor(options={}){this.s=newMatch(options);this.setFaceoff();}
 save(){return copy(this.s);}
 static restore(v){
  if(v?.version!==1||!Array.isArray(v.teams)||v.teams.length!==2||!Array.isArray(v.actors)||!Number.isInteger(v.periodTicks)||!['ice','faceoff','intermission','finished'].includes(v.phase))throw Error('Ogiltig motorsparning');
  const g=Object.create(Match.prototype);g.s=copy(v);for(const t of g.s.teams){
   t.lineChange??=null;
   for(const line of [t.totals,...t.periodStats]){line.flyChanges??=0;line.flySkaters??=0;line.ozWins??=0;}
  }
  return g;
 }
 rnd(){let s=this.s;s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}
 emit(type,side,text,extra={}){
  const s=this.s,row={id:++s.eventSeq,type,side,period:s.period,time:s.elapsed*STEP,text,...extra};
  if(s.events.length>=240)s.events.shift();s.events.push(row);
 }
 add(side,key,n=1){const t=this.s.teams[side];t.totals[key]+=n;t.periodStats[this.s.period-1][key]+=n;}
 plan(side,key){if(this.s.phase==='finished'||!Object.hasOwn(tactics,key)||!this.s.teams[side])return false;if(this.s.teams[side].plan===key)return true;this.s.teams[side].plan=key;this.emit('coach',side,'Spelsätt: '+tactics[key].label);return true;}
 shiftLength(side,seconds){if(this.s.phase==='finished'||![30,45,60].includes(seconds)||!this.s.teams[side])return false;this.s.teams[side].length=seconds;return true;}
 queueLine(side,unit){const t=this.s.teams[side];if(!t||!Number.isInteger(unit)||unit<0||unit>3||(unit===t.unit&&!t.lineChange)||unit===t.lineChange?.unit||unit===t.pending||this.s.phase==='finished')return false;t.pending=unit;this.emit('coach',side,'Kedja '+(unit+1)+' begärd');if(this.s.phase==='faceoff'&&!(this.s.reason==='Icing'&&this.s.focus===side)){this.changeAtWhistle();this.setFaceoff();}return true;}
 team(side){return this.s.teams[side];}
 player(a){return this.team(a.side).players[a.index];}
 actor(id){return this.s.actors.find(a=>a.id===id);}
 skaters(side){return this.s.actors.filter(a=>a.side===side&&a.role!=='G');}
 strength(side){return 5-Math.min(this.team(side).penalties.filter(p=>p.left>0).length,2);}
 recordControl(a,why){
  const s=this.s,p=s.puck,other=p.side!==null&&p.side!==a.side;
  if(p.mode==='pass'&&!other)this.add(a.side,'completed');
  if(other){this.add(a.side,'picks');if(attack(a.side,p.x)>=BLUE)this.add(a.side,'ozWins');if(why!=='faceoff')this.emit('turnover',a.side,this.player(a).name+' tar pucken');}
  if(other||p.side===null)s.cycleSince=s.liveTicks;
  Object.assign(p,{mode:'carry',owner:a.id,side:a.side,vx:0,vy:0,flightTicks:0,release:null,target:null});
  s.nextDecision=s.liveTicks+Math.round(11+(why==='faceoff'?16:0)+this.rnd()*12);s.contactUntil=s.liveTicks+10;
 }
 setFaceoff(){
  const s=this.s,p=s.puck;
  const locked=s.reason==='Icing'?new Set(this.skaters(s.focus).map(a=>a.id)):null;
  s.actors=[];
  Object.assign(p,{x:s.restart.x,y:s.restart.y,vx:0,vy:0,mode:'dot',owner:null,side:null,target:null,flightTicks:0,release:null});
  for(const t of s.teams){
   const side=t.side,x=attack(side,p.x),y=side===0?p.y:WIDTH-p.y;
   t.players.forEach((v,i)=>{
    const role=v.role,j=roles.indexOf(role);
    if(role!=='G'){
     if(locked?.size&&side===s.focus){if(!locked.has(v.id))return;}
     else if(v.unit!==t.unit||j>=this.strength(side))return;
    }
    if(t.penalties.some(k=>k.id===v.id&&k.left>0))return;
    const pos=role==='G'?xy(side,4.35,15):xy(side,clamp(x-(j===0?.86:j>2?6.5:2.4),1.6,58.4),clamp(y+(j===0?0:j%2===1?-4.3:4.3),1.25,28.75));
    s.actors.push({id:v.id,index:i,side,role,...pos,vx:0,vy:0});
   });
   // A penalised skater is omitted; fill from another unit if strength allows.
   for(const role of roles.slice(0,this.strength(side))){
    if(this.skaters(side).length>=this.strength(side)||s.actors.some(a=>a.side===side&&a.role===role))continue;
    const i=t.players.findIndex(v=>v.role===role&&!t.penalties.some(k=>k.id===v.id&&k.left>0));
    if(i>=0){const v=t.players[i];s.actors.push({id:v.id,index:i,side,role,...xy(side,clamp(x-4.5,1.6,58.4),clamp(y+(roles.indexOf(role)%2?5:-5),1.25,28.75)),vx:0,vy:0});}
   }
  }
 }
 whistle(reason,side=null,x=this.s.puck.x,y=this.s.puck.y){
  const s=this.s;for(const t of s.teams)if(t.lineChange)t.lineChange.leaving=null;
  s.phase='faceoff';s.pause=24;s.reason=reason;s.whistles++;s.focus=side;s.restart={x:clamp(x,10,50),y:Math.abs(y-15)<3?15:y<15?8:22};
  Object.assign(s.puck,{owner:null,vx:0,vy:0,mode:'dead',release:null,flightTicks:0});
 }
 startPeriod(){
  const s=this.s;if(s.phase!=='intermission')return false;
  s.period++;s.elapsed=0;s.phase='faceoff';s.pause=16;s.restart={x:30,y:15};s.reason='Nästa period';
  for(const t of s.teams){t.shift=0;t.players.forEach(p=>p.energy=clamp(p.energy+22,0,100));}
  this.changeAtWhistle();this.setFaceoff();return true;
 }
 changeAtWhistle(){
  const s=this.s;
  for(const t of s.teams){
   if(s.reason==='Icing'&&s.focus===t.side)continue;
   if(t.pending!==null||t.lineChange||t.shift>=t.length){
    t.unit=t.pending??t.lineChange?.unit??((t.unit+1)%4);
    t.pending=null;t.lineChange=null;t.shift=0;this.add(t.side,'changes');
    this.emit('change',t.side,'Kedja '+(t.unit+1)+' kommer in vid avblåsningen');
   }
  }
 }
 // Change one skater at a time; the incoming player starts at the bench.
 safeToChange(t){
  const p=this.s.puck,x=attack(t.side,p.x);
  // The team can start a change with possession beyond centre, or while
  // the puck is deep and far from the bench lane. Never abandon the own end.
  return (x>=29.9&&p.side===t.side&&['carry','pass','dump'].includes(p.mode))
   ||(x>=44&&p.mode!=='shot');
 }
 nextOn(t,a){
  return t.players.findIndex(p=>p.unit===t.lineChange.unit&&p.role===a.role
   &&!this.actor(p.id)&&!t.penalties.some(k=>k.id===p.id&&k.left>0));
 }
 setChanges(){
  const s=this.s,p=s.puck;
  for(const t of s.teams){
   const safe=this.safeToChange(t),door=bench(t.side);
   if(!safe){if(t.lineChange)t.lineChange.leaving=null;continue;}
   if(!t.lineChange){
    if(t.pending===null&&t.shift<t.length)continue;
    t.lineChange={unit:t.pending??((t.unit+1)%4),leaving:null,readyAt:s.liveTicks};
    t.pending=null;
   }
   const c=t.lineChange;
   const eligible=a=>a.id!==p.owner&&a.id!==p.target&&a.id!==p.release?.from&&distance(a,p)>4.4
    &&this.player(a).unit!==c.unit&&this.nextOn(t,a)>=0;
   const active=this.actor(c.leaving);
   if(active&&eligible(active))continue;
   c.leaving=null;
   if(s.liveTicks<c.readyAt)continue;
   const next=this.skaters(t.side).filter(eligible).sort((a,b)=>distance(a,door)-distance(b,door))[0];
   if(next)c.leaving=next.id;
  }
 }
 finishChanges(){
  const s=this.s,p=s.puck;
  for(const t of s.teams){
   const c=t.lineChange,a=this.actor(c?.leaving),door=bench(t.side);
   if(!a||!this.safeToChange(t)||a.id===p.owner||a.id===p.target||a.id===p.release?.from||distance(a,p)<=4.4||distance(a,door)>.66)continue;
   const index=this.nextOn(t,a);
   if(index<0)continue;
   const incoming=t.players[index];
   s.actors[s.actors.indexOf(a)]={id:incoming.id,index,side:t.side,role:a.role,...door,vx:0,vy:0};
   c.leaving=null;c.readyAt=s.liveTicks+9;
   this.add(t.side,'flySkaters');
   this.emit('fly-skater',t.side,incoming.name+' ersätter '+this.player(a).name+' i farten',{player:incoming.id});
   if(this.skaters(t.side).every(b=>this.player(b).unit===c.unit)){
    t.unit=c.unit;t.lineChange=null;t.shift=0;this.add(t.side,'changes');this.add(t.side,'flyChanges');
    this.emit('fly-change',t.side,'Kedja '+(t.unit+1)+' är inne efter flygande byte');
   }
  }
 }
 advanceFaceoff(){
  const s=this.s;if(s.pause===24)this.changeAtWhistle();
  if(s.pause===10)this.setFaceoff();
  if(--s.pause>0)return;
  s.phase='ice';
  const centres=[0,1].map(side=>this.skaters(side).find(a=>a.role==='C')||this.skaters(side)[0]);
  const win=this.rnd()<.5+(this.player(centres[0]).skill.pass-this.player(centres[1]).skill.pass)*.3?0:1;
  this.add(win,'draws');this.recordControl(centres[win],'faceoff');this.emit('faceoff',win,this.player(centres[win]).name+' vinner tekningen');
 }
 drive(a,goal,pace=1){
  const p=this.player(a),dx=goal.x-a.x,dy=goal.y-a.y,d=Math.hypot(dx,dy),v=Math.min(Math.max(0,d-.07)*2.45,(a.role==='G'?3.45:speed(p))*(.63+p.energy*.0037)*pace);
  const ax=d>.001?dx/d*v:0,ay=d>.001?dy/d*v:0,rate=a.role==='G'?9:10.1;
  a.vx+=clamp(ax-a.vx,-rate*STEP,rate*STEP);a.vy+=clamp(ay-a.vy,-rate*STEP,rate*STEP);
  const x=a.x+a.vx*STEP,y=a.y+a.vy*STEP;
  a.x=clamp(x,a.role==='G'?3.4:.75,a.role==='G'?56.6:59.25);a.y=clamp(y,.75,29.25);
  if(a.x!==x)a.vx=0;if(a.y!==y)a.vy=0;
 }
 move(){
  const s=this.s,p=s.puck,carrier=this.actor(p.owner),focus=p.mode==='shot'?1-p.side:carrier?.side;
  for(let side=0;side<2;side++){
   const off=focus===side,t=this.team(side),plan=tactics[t.plan],ownX=attack(side,p.x),ownY=side===0?p.y:WIDTH-p.y,men=this.skaters(side);
   const free=!carrier,rank=men.slice().sort((a,b)=>distance(a,p)-distance(b,p));
   for(const a of s.actors.filter(a=>a.side===side)){
    const j=roles.indexOf(a.role);let x,y;
    if(a.role==='G'){
     const angle=(ownY-15)*clamp(3.2/Math.max(4,ownX-4),.05,.44);
     const tracking=p.mode==='shot'&&p.side!==side&&p.flightTicks>=3&&ownX<17&&Math.abs(p.vx)>1;
     const arrival=tracking?p.y+p.vy*((a.x-p.x)/p.vx):null;
     const read=tracking?clamp((side===0?arrival:30-arrival)-15,-1.02,1.02):clamp(angle,-1.65,1.65);
     this.drive(a,xy(side,4.28+clamp((16-ownX)*.045,0,.8),15+read),tracking?1.26:1);continue;
    }
    const player=this.player(a);
    if(t.lineChange?.leaving===a.id){
     this.drive(a,bench(side),1);
     player.energy=clamp(player.energy-STEP*.20,0,100);continue;
    }
    if(a===carrier){
     const close=this.skaters(1-side).reduce((near,b)=>!near||distance(b,a)<distance(near,a)?b:near,null);
     const pressured=close&&distance(close,a)<2.7;
     x=ownX>51?52.5:Math.min(53.3,ownX+11);
     const lane=j===1?8:j===2?22:14.5;
     y=pressured?clamp(ownY+(ownY>(side===0?close.y:30-close.y)?3.8:-3.8),2.2,27.8):ownX>43?15+(lane-15)*.55:lane;
    }else if(p.mode==='pass'&&p.target===a.id){
     x=attack(side,p.x+p.vx*.12);y=side===0?p.y+p.vy*.12:WIDTH-p.y-p.vy*.12;
    }else if(free&&rank[0]===a&&p.mode!=='shot'){
     const lead=p.mode==='loose'?.18:.08;
     x=attack(side,p.x+p.vx*lead);y=side===0?p.y+p.vy*lead:WIDTH-p.y-p.vy*lead;
    }else if(off){
     x=clamp(ownX+(j>2?-8:j===0?4:6.5),4,53.7);
     // Hold the blue line until the puck has actually crossed.
     if(ownX<BLUE-.15&&ownX>27&&plan.risk<.75)x=Math.min(x,BLUE-.4);
     y=j>2?(j===3?9:21):j===0?15:j===1?6.4:23.6;
    }else{
     const chasers=plan.forecheck===2&&ownX>BLUE?2:1, index=rank.indexOf(a);
     if(index<chasers&&ownX>=5){x=ownX-.35;y=ownY+(index===0?0:ownY>15?-1.4:1.4);}
     else{
      const compact=t.plan==='protect';
      x=clamp(5.5+(ownX-5)*(compact?.58:.64)+(j<3?2.3:-1.6),6.2,42);
      y=clamp(15+(ownY-15)*.27+(j%2?-4.8:4.8)*(j<3?1.32:1)*(compact?.66:1),3,27);
     }
    }
    // Neighbours without the puck seek separate lanes instead of stacking.
    for(const b of men){if(a===b||distance(a,b)>.98)continue;y+=(a.y<=b.y?-1:1)*.66;}
    this.drive(a,xy(side,clamp(x,1,58.8),clamp(y,1.1,28.9)),plan.tempo*(a===carrier?.93:1));
    player.energy=clamp(player.energy-STEP*(.105+Math.hypot(a.vx,a.vy)*.023)*(plan.tempo+(plan.forecheck-1)*.10),0,100);
   }
   for(const v of t.players)if(!s.actors.some(a=>a.id===v.id)&&!t.penalties.some(k=>k.id===v.id&&k.left>0))v.energy=clamp(v.energy+STEP*.28,0,100);
   t.shift+=STEP;
  }
 }
 lane(a,x,y,side){
  const vx=x-a.x,vy=y-a.y,den=vx*vx+vy*vy;if(den<.001)return 0;
  let closest=8;
  for(const b of this.skaters(1-side)){
   const t=((b.x-a.x)*vx+(b.y-a.y)*vy)/den;
   if(t>.12&&t<.96)closest=Math.min(closest,Math.hypot(b.x-a.x-vx*t,b.y-a.y-vy*t));
  }
  return closest;
 }
 fire(a,mode,target,v,extra={}){
  const p=this.s.puck,dx=target.x-a.x,dy=target.y-a.y,len=Math.hypot(dx,dy)||1;
  Object.assign(p,{x:a.x+dx/len*.38,y:a.y+dy/len*.38,vx:dx/len*v,vy:dy/len*v,mode,owner:null,side:a.side,target:extra.target??null,flightTicks:0,release:{x:a.x,y:a.y,at:this.s.liveTicks,from:a.id,...extra}});
 }
 decision(a){
  const s=this.s,side=a.side,t=this.team(side),plan=tactics[t.plan],p=this.player(a),x=attack(side,a.x),y=side===0?a.y:30-a.y;
  const rivals=this.skaters(1-side),space=Math.min(9,...rivals.map(b=>distance(a,b)));
  const py=Math.abs(y-15),slot=x>44&&py<7.6,age=(s.liveTicks-s.cycleSince)*STEP;
  const goal=xy(side,NET,15),lane=this.lane(a,goal.x,goal.y,side);
  const value=clamp(.05+(x-37)*.046-py*.031+(space-1)*.033+plan.shot,0,.84);
  // From a clean slot, shoot promptly. From the boards, look inside first.
  if(x>37.7&&((slot&&lane>.85&&this.rnd()<value)||age>14&&this.rnd()<value*.7)){
   const open=slot&&lane>1.10&&x>46&&space>1.55, target=xy(side,NET,15+(this.rnd()-.5)*(open?2.24:3.45));
   this.add(side,'attempts');if(open)this.add(side,'chances');this.fire(a,'shot',target,17+p.skill.shot*10,{quality:clamp(value+(open?.15:0),.08,.94),danger:open});
   this.emit('shot',side,p.name+(open?' skjuter från slottet':' skjuter utifrån'),{player:a.id});return;
  }
  const opts=this.skaters(side).filter(b=>b!==a&&distance(a,b)>2&&distance(a,b)<22).map(b=>{
   const dx=attack(side,b.x)-x, yb=side===0?b.y:WIDTH-b.y, clear=this.lane(a,b.x,b.y,side);
   const targetSpace=Math.min(8,...rivals.map(q=>distance(q,b)));
   const illegal=x<BLUE&&x>27&&attack(side,b.x)>BLUE&&plan.risk<.7;
   return {b,score:illegal?-20:clear*.30+targetSpace*.15+dx*(.035+plan.risk*.045)+(x>37?(py-Math.abs(yb-15))*.085:0)+this.rnd()*.16};
  }).sort((a,b)=>b.score-a.score);
  const best=opts[0],pass=best&&best.score>(space<2.1?.74:1.50)&&this.rnd()<clamp(.44+(space<2?.36:0)+plan.risk*.22,0,1);
  if(pass){
   const b=best.b,v=11+p.skill.pass*5,lead=clamp(distance(a,b)/v,.12,.65);this.add(side,'passes');
   this.fire(a,'pass',{x:b.x+b.vx*lead,y:b.y+b.vy*lead},v,{target:b.id});return;
  }
  if(x>28.5&&x<BLUE+1.5&&space<3.2&&this.rnd()<plan.dump){
   this.add(side,'dumps');this.fire(a,'dump',xy(side,59, y<15?2:28),17,{icing:x<30&&this.strength(side)>=this.strength(1-side)});
   this.emit('dump',side,p.name+' dumpar bakom backarna');return;
  }
  s.nextDecision=s.liveTicks+Math.round(11+this.rnd()*17);
 }
 freeze(keeper){
  const p=this.player(keeper);this.emit('freeze',keeper.side,p.name+' blockerar pucken');this.whistle('Blockering',keeper.side,attack(keeper.side,9),keeper.y);
 }
 shotSave(keeper,onTarget){
  const p=this.s.puck,side=p.side,quality=p.release.quality,original=p.release.from;
  if(onTarget){this.add(side,'shots');this.add(keeper.side,'saves');}
  this.emit(onTarget?'save':'collect',keeper.side,this.player(keeper).name+(onTarget?' räddar':' tar hand om pucken utanför målramen'),{from:original});
  if(this.rnd()<.51-quality*.22){this.freeze(keeper);return;}
  Object.assign(p,{mode:'loose',owner:null,side:null,vx:dir(keeper.side)*(4+this.rnd()*2.2),vy:(this.rnd()-.5)*8,flightTicks:0,release:null});
  this.s.looseSince=this.s.liveTicks;this.emit('rebound',keeper.side,'Retur framför kassen');
 }
 advancePuck(){
  const s=this.s,p=s.puck,before={x:p.x,y:p.y};const owner=this.actor(p.owner);
  if(owner){
   const d=Math.hypot(owner.vx,owner.vy),direction=dir(owner.side);
   p.x=clamp(owner.x+(d>.5?owner.vx/d:direction)*.46,.1,59.9);p.y=clamp(owner.y+(d>.5?owner.vy/d:0)*.46,.1,29.9);
  }else{
   p.x+=p.vx*STEP;p.y+=p.vy*STEP;p.flightTicks++;
   const friction=p.mode==='loose'?.972:p.mode==='pass'?.994:.998;
   p.vx*=friction;p.vy*=friction;
  }
  const side=p.side,shot=p.mode==='shot',dump=p.mode==='dump';
  if(side!==null){
   const startX=attack(side,before.x),endX=attack(side,p.x);
   if(startX<BLUE&&endX>=BLUE){
    const from=p.owner||p.release?.from, early=this.skaters(side).some(a=>a.id!==from&&attack(side,a.x)>BLUE+.55);
    if(early){this.add(side,'offside');this.emit('offside',side,'Offside vid blålinjen');this.whistle('Offside',side,attack(side,BLUE-2.2),p.y);return;}
    this.add(side,'entries');
   }
   if(dump&&p.release.icing&&startX<NET&&endX>=NET){
    this.add(side,'icing');this.emit('icing',side,'Icing · laget får inte byta');this.whistle('Icing',side,attack(side,9),p.y);return;
   }
   if(shot){
    const keeper=s.actors.find(a=>a.role==='G'&&a.side!==side);
    const near=distance(p,goalPoint(side))<4.2;
    if(keeper&&near&&distance(p,keeper)<.99+this.player(keeper).skill.save*.42-p.release.quality*.34&&this.rnd()<.93){
     const progress=endX-startX;
     const onTarget=progress>0&&startX<NET&&Math.abs(before.y+(p.y-before.y)*(NET-startX)/progress-15)<GOAL_HALF;
     this.shotSave(keeper,onTarget);return;
    }
    if(startX<NET&&endX>=NET){
     const fraction=(NET-startX)/(endX-startX),atY=before.y+(p.y-before.y)*fraction,offset=Math.abs(atY-15);
     if(offset<GOAL_HALF){
      this.add(side,'goals');this.add(side,'shots');
      const other=this.team(1-side),minor=other.penalties.find(k=>k.left>0);
      if(this.strength(side)>this.strength(1-side)&&minor){this.add(side,'ppGoals');other.penalties=other.penalties.filter(k=>k!==minor);}
      this.emit('goal',side,'MÅL · '+this.player(this.actor(p.release.from)).name,{from:p.release.from});this.whistle('Mål',side,30,15);return;
     }
     if(offset<GOAL_HALF+.16){this.add(side,'posts');this.emit('post',side,'Träff i stolpen');p.vx*=-.42;p.vy*=.75;p.mode='loose';p.side=null;s.looseSince=s.liveTicks;}
    }
    if(!near&&p.flightTicks>3){
     const block=this.skaters(1-side).find(a=>distance(a,p)<.21);
     if(block&&this.rnd()<.50){p.mode='loose';p.vx*=-.12;p.vy=(this.rnd()-.5)*6;p.side=null;s.looseSince=s.liveTicks;return;}
    }
   }
  }
  if(!owner&&(p.x<.18||p.x>59.82||p.y<.18||p.y>29.82)){
   if(p.x<.18||p.x>59.82)p.vx*=-.65;if(p.y<.18||p.y>29.82)p.vy*=-.68;
   p.x=clamp(p.x,.18,59.82);p.y=clamp(p.y,.18,29.82);
   if(p.mode!=='dump'||!p.release?.icing){p.mode='loose';p.side=null;s.looseSince=s.liveTicks;}
  }
  if(!owner&&p.mode!=='shot'&&p.flightTicks>=3){
   const velocity=Math.hypot(p.vx,p.vy), radius=p.mode==='pass'?.72:.81;
   const candidate=s.actors.filter(a=>a.role!=='G'&&distance(a,p)<radius&&(p.flightTicks>8||a.id!==p.release?.from)).sort((a,b)=>distance(a,p)-distance(b,p))[0];
   if(candidate){
    const clean=p.mode!=='pass'||candidate.id===p.target||velocity<12.5;
    if(clean||this.rnd()<this.player(candidate).skill.pass*.42)this.recordControl(candidate,'pickup');
   }else if(p.mode==='loose'&&s.liveTicks-s.looseSince>105&&velocity<1.6){
    this.emit('stoppage',null,'Pucken låses vid sargen');this.whistle('Låst puck');
   }
   if(!p.owner&&p.mode!=='loose'&&p.flightTicks>64){p.mode='loose';p.side=null;s.looseSince=s.liveTicks;}
  }
 }
 contact(a){
  const s=this.s;if(s.liveTicks<s.contactUntil)return;
  const nearby=this.skaters(1-a.side).filter(b=>distance(a,b)<1.02).sort((a,b)=>distance(a,b)-distance(a,b));
  const b=nearby[0];if(!b)return;
  s.contactUntil=s.liveTicks+15;
  const bp=this.player(b),ap=this.player(a),t=this.team(b.side),plan=tactics[t.plan];
  const risk=(.005+plan.physical*.013)*(1.08-bp.skill.discipline*.46);
  if(t.penalties.length<2&&this.rnd()<risk){
   t.penalties.push({id:b.id,left:Math.round(120/STEP)});this.add(b.side,'penalties');
   this.emit('penalty',b.side,bp.name+' utvisas 2:00 för fasthållning');this.whistle('Utvisning',b.side,attack(b.side,10),b.y);return;
  }
  if(this.rnd()<clamp(.19+(bp.skill.check-ap.skill.skate)*.29+(.8-ap.energy*.008)*.16,.11,.39))this.recordControl(b,'duel');
 }
 one(){
  const s=this.s;if(s.phase==='finished'||s.phase==='intermission')return false;s.tick++;
  if(s.phase==='faceoff'){this.advanceFaceoff();return true;}
  s.liveTicks++;s.elapsed++;
  for(const t of s.teams){
   const expired=t.penalties.filter(p=>--p.left<=0);
   if(expired.length){
    t.penalties=t.penalties.filter(p=>p.left>0);
    for(const k of expired){
     const index=t.players.findIndex(p=>p.id===k.id),v=t.players[index];
     if(v&&this.skaters(t.side).length<this.strength(t.side)&&!this.actor(k.id))s.actors.push({id:v.id,index,side:t.side,role:v.role,...xy(t.side,30,2.4),vx:0,vy:0});
    }
    this.emit('penalty-end',t.side,'Utvisningen är avtjänad');
   }
  }
  this.setChanges();this.move();this.advancePuck();
  let a=this.actor(s.puck.owner);
  if(a&&s.phase==='ice'){this.add(a.side,'timeWithPuck',STEP);this.contact(a);}
  a=this.actor(s.puck.owner);
  if(a&&s.phase==='ice'&&s.liveTicks>=s.nextDecision){this.decision(a);s.nextDecision=s.liveTicks+9+Math.round(this.rnd()*14);}
  if(s.phase==='ice')this.finishChanges();
  if(s.elapsed>=s.periodTicks){
   s.phase=s.period===3?'finished':'intermission';s.reason=s.period===3?'Slutsignal':'Periodpaus';s.whistles++;s.puck.mode='dead';s.puck.owner=null;
   this.emit('period',null,s.reason);
  }
  return true;
 }
 step(n=1){if(!Number.isInteger(n)||n<0||n>250000)throw RangeError('Ogiltiga steg');for(let i=0;i<n;i++)if(!this.one())break;return this.s;}
}
function goalPoint(side){return xy(side,NET,15);}
return {Match,STEP,LENGTH,WIDTH,BLUE,NET,GOAL_HALF,tactics};
});
