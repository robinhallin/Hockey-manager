/* Independent spatial simulation; no DOM, no career state, no system clock. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NewIce=api;})(globalThis,function(){
'use strict';
const INJURY_PROFILES={contusion:[3,9],muscle:[5,14],joint:[8,20]};
const STEP=.05, LENGTH=60, WIDTH=30, BLUE=38, NET=56, GOAL_HALF=.91;
const HA_REGROUP='Otillåtet zonutspel';
const shortOvertime=s=>s.mode==='league'||s.mode==='friendly';
const SHOT_COMMIT=.70, KEEPER_REACH=.995, KEEPER_CONTACT=.95;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)), distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// Earliest entry of a moving puck into a skater's stick radius during
// this tick. Resolved in segment order, not nearest to the end of the tick.
function contactFraction(from,to,skater,radius){
 const x=from.x-skater.x,y=from.y-skater.y,dx=to.x-from.x,dy=to.y-from.y;
 const c=x*x+y*y-radius*radius;if(c<=0)return 0;
 const a=dx*dx+dy*dy;if(a<1e-10)return Infinity;
 const b=x*dx+y*dy;if(b>=0)return Infinity;
 const disc=b*b-a*c;if(disc<0)return Infinity;
 const t=(-b-Math.sqrt(disc))/a;return t<=1?Math.max(0,t):Infinity;
}
const attack=(side,x)=>side===0?x:LENGTH-x, xy=(side,x,y)=>({x:attack(side,x),y:side===0?y:WIDTH-y});
// SIF 2026/27 rules 76.2, 81.2 and 83.6. Coordinates on the
// existing 60x30 simulation rink, shared by renderer and restarts.
const faceoffDots=[[10,8],[10,22],[24,8],[24,22],[30,15],[36,8],[36,22],[50,8],[50,22]];
const nearY=y=>y<=15?8:22;
function restartDot(reason,side,x,y){
 if(reason==='Mål')return {x:30,y:15};
 if((reason==='Icing'||reason==='Utvisning')&&[0,1].includes(side))
  return {x:attack(side,10),y:nearY(y)};
 // For neutral stoppages use an off-center neutral dot, not unpainted ice.
 if(x>=22&&x<=38)return {x:x<=30?24:36,y:nearY(y)};
 return {x:x<22?10:50,y:nearY(y)};
}
const bench=side=>xy(side,30,1.3);
const fits=(p,unit)=>p.units?p.units.includes(unit):p.unit===unit;
const dir=side=>side===0?1:-1, copy=x=>JSON.parse(JSON.stringify(x));
const roles=['C','LW','RW','LD','RD'];
const specialRoles={pp:['LD','LW','RW','RD','C'],pk:['LD','RD','LW','RW']};
const unitLabel=(kind,unit)=>(kind==='pp'?'PP':'BP')+(unit+1);
const defaultSpecialState=()=>({kind:null,unit:{pp:0,pk:0},pending:{pp:null,pk:null},seconds:0,restoreEven:false});
const ticksFor=seconds=>Math.round(seconds/STEP);
const tactics={
 balanced:{label:'Balanserat',forecheck:1,risk:.45,dump:.16,shot:0,tempo:1,physical:.48},
 press:{label:'Hög press',forecheck:2,risk:.45,dump:.16,shot:0,tempo:1,physical:.48},
 counter:{label:'Kontra',forecheck:1,risk:.80,dump:.29,shot:.02,tempo:1.04,physical:.48},
 protect:{label:'Säkra mitten',forecheck:1,risk:.34,dump:.20,shot:-.03,tempo:.98,physical:.40}
};
const entryPlans={
 balanced:{label:'Efter läget',note:'Spelsättet styr passningar och dumpningar som vanligt.'},
 carry:{label:'Kontrollerat inträde',note:'Behåll pucken längre genom mittzon och ta färre djupa puckar.'},
 dump:{label:'Dumpa och jaga',note:'Spela tidigt djupt efter rödlinjen och följ upp med forecheck.'},
 stretch:{label:'Längre förstapass',note:'Sök ett spelbart alternativ längre fram i banan.'}
};
const zonePlans={
 attack:{balanced:{label:'Efter läget',note:'Anfallarna håller sina ordinarie spelvägar.'},
   cycle:{label:'Cykla längs sargen',note:'Närmaste forward erbjuder ett kortare stöd längs sargen.'},
   net:{label:'Trafik framför mål',note:'Bortre forward går närmare kassen men ger mindre bredd.'}},
 defense:{balanced:{label:'Efter läget',note:'Laget försvarar enligt sitt vanliga spelsätt.'},
   slot:{label:'Skydda slottet',note:'I egen zon håller de som inte pressar tätare centralt.'},
   wall:{label:'Tryck mot sargen',note:'En andra spelare får hjälpa till vid sargen, med mer utrymme i mitten som följd.'}}
};
const specialPlans={
 pp:{'131':{label:'1–3–1',note:'Spelfördelare, två flanker och en spelare framför mål.'},
  umbrella:{label:'Paraply',note:'Tre höga passningsalternativ splittrar boxen från blålinjen.'},
  overload:{label:'Överbelasta en sida',note:'Samla spelare på ena sidan för kortare passningar.'}},
 pk:{box:{label:'Box',note:'Fyra spelare skyddar ytorna kring slottet.'},
  diamond:{label:'Diamant',note:'En hög spelare, två flanker och en framför mål.'},
  press:{label:'Aggressiv press',note:'En spelare går högre mot puckhållaren. Slottet får mindre täckning.'}}
};
const quickOrders={
 shot:{balanced:'Efter läget',more:'Skjut oftare',selective:'Sök bättre lägen'},
 puck:{balanced:'Efter läget',simple:'Spela enklare',risk:'Våga spela genom mitten',dump:'Dumpa och jaga'},
 attack:{balanced:'Efter läget',net:'Trafik framför mål',cycle:'Cykla längs sargen'},
 forecheck:{balanced:'Efter läget',high:'Öka forecheckingen',low:'Falla hem'},
 defend:{balanced:'Efter läget',slot:'Skydda slottet',wall:'Styr mot sargen'},
 tempo:{balanced:'Efter läget',high:'Höj tempot',low:'Sänk tempot'},
 contact:{balanced:'Efter läget',physical:'Spela fysiskt',disciplined:'Undvik utvisningar'}
};
const benchTalks={support:'Uppmuntra',demand:'Kräv mer',calm:'Lugna ned',focus:'Kräv fokus'};
const coachPlan=t=>{
 const plan=tactics[t.plan],q=t.quick;
 if(!q||Object.values(q).every(v=>v==='balanced'))return plan;
 return {...plan,
  forecheck:q.forecheck==='high'?2:q.forecheck==='low'?1:q.puck==='dump'?Math.max(2,plan.forecheck):plan.forecheck,
  shot:plan.shot+(q.shot==='more'?.11:q.shot==='selective'?-.08:0),
  tempo:plan.tempo*(q.tempo==='high'?1.09:q.tempo==='low'?.92:1),
  physical:clamp(plan.physical+(q.contact==='physical'?.25:q.contact==='disciplined'?-.30:0),0,1),
  risk:clamp(plan.risk+(q.puck==='simple'?-.23:q.puck==='risk'?.22:0),.05,.95)};
};
const statLine=()=>({goals:0,shots:0,attempts:0,saves:0,posts:0,chances:0,passes:0,completed:0,picks:0,ozWins:0,entries:0,dumps:0,offside:0,icing:0,draws:0,penalties:0,ppGoals:0,ppChances:0,timeWithPuck:0,changes:0,flyChanges:0,flySkaters:0});
const speed=p=>4.65+(p.skill.skate??.5)*2.1;
const energyCeiling=p=>100-(p.matchLoad??0);
const restoreEnergy=(p,amount)=>clamp(p.energy+amount,0,energyCeiling(p));
// An outcome-independent shot-quality estimate, not the goal resolver.
// x and y use the attacking team's 60x30 meter orientation.
function shotExpectation(x,y,{traffic=0,pressure=0,empty=false}={}){
 const dx=NET-x,dy=Math.abs(y-15),distance=Math.hypot(dx,dy);
 if(dx<.2)return .006;
 const angle=dx/Math.max(.5,distance);
 const logOdds=-1.73-.106*distance+1.05*(angle-1)
   -.43*clamp(pressure,0,1)-.37*clamp(traffic,0,1)+(empty?1.95:0);
 return Math.round(clamp(1/(1+Math.exp(-logOdds)),.006,empty?.85:.55)*1000)/1000;
}
function puckDecisionProfile(player,space){
 const {vision=.65,decisions=.65,control=.65,pass=.65}=player.skill;
 const pressure=clamp(1.05-space/2.5,0,1),tired=1-clamp(player.energy,0,100)/100;
 return {reading:vision-.65,judgment:decisions-.65,
  // Reaction changes are small in absolute time and never stop the clock.
  delay:Math.round(((.65-decisions)*6+tired*2.7)*(.48+pressure*.46)),
  // A read opens an option; puck control and passing affect the delivery.
  error:pressure*(.10+(.65-control)*.28+(.65-pass)*.20+tired*.12)};
}
// Small preference offsets; talent, space and opposing pressure still decide the play.
const PUCK_TRAITS={quickShot:{shot:1.16,pass:-.035,dump:0},extraPass:{shot:.84,pass:.12,dump:0},holdPuck:{shot:1,pass:-.11,dump:-.055}};
// Optional per-slot instructions are frozen into a new match's selected roster.
const phaseRoles={
 puck:{support:'Kom djupt i uppspelet',width:'Håll bredd',net:'Sök ytan framför mål'},
 loss:{press:'Pressa puckhållaren',cover:'Skydda mitten'},
 defend:{cover:'Skydda mitten',press:'Pressa nära spelare'}
};
function phaseRolesOf(value){
 return Object.fromEntries(Object.entries(phaseRoles).flatMap(([phase,roles])=>Object.hasOwn(roles,value?.[phase])?[[phase,value[phase]]]:[]));
}
function spatialMatchupOf(value){
 const unit=v=>Number.isInteger(v)&&v>=0&&v<4?v:null;
 const line=unit(value?.line),target=unit(value?.target);
 return {line,target,draw:unit(value?.draw),rotation:value?.rotation==='topHeavy'?'topHeavy':'rollFour'};
}
const hasMatchup=p=>p.line!=null||p.target!=null||p.draw!=null||p.rotation==='topHeavy';
const hasPhaseRoles=team=>team.players.some(p=>p.phaseRoles);
const matchTasks={
 creator:{label:'Spelfördelare',pass:.07,shot:.94},carrier:{label:'Pucktransportör',pass:-.05,dump:-.035},
 finisher:{label:'Avslutare',shot:1.10,pass:-.025},retriever:{label:'Puckvinnare',chase:true},
 twoWay:{label:'Tvåvägsansvar',cover:true},firstPass:{label:'Förstapass',breakout:.10},
 anchor:{label:'Defensivt ankare',cover:true},activeD:{label:'Aktiv offensiv back',support:true}
};
const skaterLine=()=>({iceTicks:0,ppTicks:0,pkTicks:0,c3Ticks:0,goals:0,assists:0,shots:0,attempts:0,penaltyMinutes:0,goalsAgainst:0,saves:0,puckWins:0});
function roster(side,name){
 const home=[['Hepojärvi','Eriksson','Myšák','Borgman','Fransson'],['Kero','Ang','Tedenby','Lagerberg','Hansson'],['Sandberg','Lindström','Persson','Sjöholm','Berg'],['Nyman','Nyberg','Wärn','Karlsson','Nilsson']];
 const away=[['Wallmark','Possler','Dower Nilsson','Wikland','Björk'],['Liss','Weigel','Forsberg','Hutchings','Flood'],['Stål Lyrenäs','Berger','Lundberg','Svensson','Olofsson'],['Svanlund','Friberg','Bengtsson','Andersson','Gustafsson']];
 const list=side===0?home:away;
 return {name,players:list.flatMap((line,l)=>line.map((n,i)=>({name:n,id:side+':'+l+':'+i,unit:l,number:l*7+i+9,role:roles[i],energy:100,skill:{skate:.58+(i%3)*.10-l*.045,pass:.63+(i===0?.12:0)-l*.054,shot:.66+(i===2?.12:0)-l*.074,check:.60+(i>=3?.14:0),discipline:.71-l*.025}}))).concat({name:side===0?'Sandström':'Voutilainen',id:side+':G',unit:-1,number:side===0?31:35,role:'G',energy:100,skill:{skate:.67,save:.78}})};
}
function formatTeam(side,team) {
 if(!team||typeof team.name!=='string'||!team.name.trim()||!team.id||!Array.isArray(team.lines)||team.lines.length!==4)throw TypeError('Ogiltigt lag eller fyra saknade kedjor');
 const players=[], seen=new Map();
 const player=(v,unit,role,index)=>{
  if(!v||typeof v.id!=='string'||!v.id.trim()||typeof v.name!=='string'||!v.name.trim())throw TypeError('Ogiltigt spelar-ID');
  const prev=seen.get(v.id);
  if(prev){
   if(!roles.includes(role)||prev.role!==role||prev.units.includes(unit)||prev.name!==v.name)throw TypeError('Samma spelare står på två oförenliga platser');
   prev.units.push(unit);return;
  }
  const rating=(key,defaultValue)=>{
   const n=v.skill?.[key];if(n===undefined)return defaultValue;
   if(!Number.isFinite(n)||n<0||n>1)throw RangeError('Spelarbetyg utanför 0–1: '+key);
   return n;
  };
  const cap=v.medicalSeconds==null?null:Math.floor(v.medicalSeconds/STEP+1e-8);
  if(cap!==null&&(!Number.isFinite(v.medicalSeconds)||cap<1||cap>36000))throw RangeError('Ogiltig medicinsk istidsgräns');
  const risk=v.injuryRisk??0;
  if(!Number.isFinite(risk)||risk<0||risk>12)throw RangeError('Ogiltig skaderisk i matchtruppen');
  const entry={id:side+':'+v.id,rosterId:v.id,name:v.name,unit,units:[unit],role,number:Number.isInteger(v.number)?v.number:index+1,
   energy:Number.isFinite(v.energy)?clamp(v.energy,0,100):100,...(Object.hasOwn(PUCK_TRAITS,v.puckTrait)?{puckTrait:v.puckTrait}:{}),...(role!=='G'&&Object.hasOwn(matchTasks,v.matchTask)?{matchTask:v.matchTask}:{}),...(role!=='G'&&Object.keys(phaseRolesOf(v.phaseRoles)).length?{phaseRoles:phaseRolesOf(v.phaseRoles)}:{}),...(v.social?{social:{sensitivity:clamp(Number(v.social.sensitivity)||10,1,20),trust:clamp(Number.isFinite(v.social.trust)?v.social.trust:60,0,100)}}:{}),...(cap===null?{}:{limitTicks:cap}),...(risk?{injuryRisk:risk}:{}),
   skill:{skate:rating('skate',.63),acceleration:rating('acceleration',.64),edgework:rating('edgework',.64),balance:rating('balance',.64),vision:rating('vision',.65),decisions:rating('decisions',.65),control:rating('control',.65),lateral:rating('lateral',.65),stamina:rating('stamina',.65),pass:rating('pass',.58),shot:rating('shot',.60),check:rating('check',.59),discipline:rating('discipline',.70),save:rating('save',.78)}};
  seen.set(v.id,entry);players.push(entry);
 };
 team.lines.forEach((line,l)=>{
  if(!Array.isArray(line)||line.length!==5)throw RangeError('Varje kedja behöver C, LW, RW, LD och RD');
  line.forEach((v,i)=>player(v,l,roles[i],l*5+i));
 });
 if(team.extras!==undefined&&(!Array.isArray(team.extras)||team.extras.length>8))throw TypeError('Ogiltiga extraskaters');
 for(const [i,p] of (team.extras||[]).entries()){
  if(!roles.includes(p?.role)||seen.has(p.id))throw TypeError('Ogiltig eller dubbel extra utespelare');
  player(p,-2,p.role,20+i);
 }
 player(team.goalie,-1,'G',30);
 if(team.backupGoalie){
  if(seen.has(team.backupGoalie.id)||team.backupGoalie.medicalSeconds!=null)throw TypeError('Reservmålvakten måste vara spelklar utan minutgräns');
  player(team.backupGoalie,-2,'G',31);
 }
 const hasLimits=players.some(p=>p.limitTicks!=null);
 if(hasLimits){
  const uncapped=players.filter(p=>p.limitTicks==null);
  if(!uncapped.some(p=>p.role==='G')||uncapped.filter(p=>['LD','RD'].includes(p.role)).length<2||uncapped.filter(p=>['C','LW','RW'].includes(p.role)).length<3)
   throw RangeError('Truppen behöver en spelklar målvakt och fem spelklara utespelare utan minutgräns.');
 }
 let special=null;
 if(team.special){
  special={styles:{pp:['131','umbrella','overload'].includes(team.special.styles?.pp)?team.special.styles.pp:'131',
   pk:team.special.styles?.pk==='diamond'?'diamond':'box'}};
  for(const kind of ['pp','pk']){
   const list=team.special[kind],size=specialRoles[kind].length;
   if(!Array.isArray(list)||list.length!==2)throw TypeError('Två PP- och två BP-enheter krävs');
   special[kind]=list.map(ids=>{
    if(!Array.isArray(ids)||ids.length!==size||new Set(ids).size!==size||ids.some(id=>!seen.has(id)||seen.get(id).role==='G'))throw TypeError('Ogiltig speciallagsenhet');
    return ids.map(id=>seen.get(id).id);
   });
  }
 }
 const plan=team.plan??'balanced';
 if(!Object.hasOwn(tactics,plan))throw TypeError('Ogiltigt spelsätt');
 const length=team.shiftSeconds??45;
 if(![30,45,60].includes(length))throw RangeError('Ogiltig bytestid');
 const risk=team.coachRisk;
 const coach=Number.isFinite(risk)&&risk>=0&&risk<=1?{risk,base:plan}:null;
 const prep=team.prep;
 const bounded=v=>Number.isFinite(v)?clamp(Math.round(v),0,100):null;
 const readiness=prep?{training:bounded(prep.training),chemistry:bounded(prep.chemistry),scouted:Number.isInteger(prep.scouted)?clamp(prep.scouted,0,500):null}:null;
 const matchup=spatialMatchupOf(team.matchup);
 return {id:String(team.id),name:team.name,players,plan,length,special,hasLimits,...(hasMatchup(matchup)?{matchup}:{}),hasHealth:players.some(p=>p.injuryRisk>0),...(coach?{coach}:{}),...(readiness?{readiness}:{})};
}
function newMatch({seed=7126,periodSeconds=1200,overtimeSeconds=null,mode='regulation',competition=null,teams=null,fixtureId=null,movementVersion=0,puckPhysicsVersion=0,decisionVersion=0,offPuckVersion=0,entryVersion=0,zoneVersion=0,shotModelVersion=0,restartVersion=0,staminaVersion=0,specialPlanVersion=0,taskVersion=0,coachReadVersion=0,benchVoiceVersion=0,intermissionVersion=0,calibrationVersion=0,orderFairnessVersion=0}={}){
 const ticks=seconds=>{
  const n=Math.round(Number(seconds)/STEP);
  if(!Number.isInteger(n)||n<100||n>36000)throw RangeError('Ogiltig periodlängd');
  return n;
 };
 if(![null,'SHL','HA'].includes(competition))throw RangeError('Ogiltig liga');
 if(!['regulation','league','playoff','friendly'].includes(mode))throw RangeError('Ogiltig tävlingsform');
 const periodTicks=ticks(periodSeconds), overtimeTicks=ticks(overtimeSeconds??(mode==='playoff'?1200:300));
 if(teams!==null&&(!Array.isArray(teams)||teams.length!==2||String(teams[0]?.id)===String(teams[1]?.id)))throw TypeError('Matchen behöver två olika lag');
 const clubs=teams?teams.map((team,side)=>formatTeam(side,team)):[roster(0,'HV71'),roster(1,'Björklöven')];
 if(staminaVersion===1)for(const club of clubs)for(const p of club.players)p.matchLoad=0;
 return {version:2,centerUsageVersion:1,...(movementVersion===1?{movementVersion}:{}),...(puckPhysicsVersion===1?{puckPhysicsVersion}:{}),...(decisionVersion===1?{decisionVersion}:{}),...(offPuckVersion===1?{offPuckVersion}:{}),...(entryVersion===1?{entryVersion}:{}),...(zoneVersion===1?{zoneVersion}:{}),...(shotModelVersion===1?{shotModelVersion}:{}),...(restartVersion===1?{restartVersion,restartChoice:null}:{}),...(staminaVersion===1?{staminaVersion}:{}),...(specialPlanVersion===1?{specialPlanVersion}:{}),...(taskVersion===1?{taskVersion}:{}),...(coachReadVersion===1?{coachReadVersion}:{}),...(benchVoiceVersion===1?{benchVoiceVersion}:{}),...(intermissionVersion===1?{intermissionVersion}:{}),...(calibrationVersion===1?{calibrationVersion}:{}),...(orderFairnessVersion===1?{orderFairnessVersion}:{}),fixtureId:fixtureId==null?null:String(fixtureId),mode,competition,medicalRng:(Number(seed)^0x91c6abed)>>>0,injuries:[],withdrawn:{},haRegroup:{exit:null,advantage:null,violations:[0,0],faceoffFor:null},rng:Number(seed)>>>0,period:1,periodTicks,regulationTicks:periodTicks,overtimeTicks,elapsed:0,tick:0,liveTicks:0,phase:'faceoff',pause:20,reason:'Nedsläpp',whistles:0,focus:null,restart:{x:30,y:15},clockStop:'pregame',
  teams:clubs.map((r,side)=>({id:side===0?'hv71':'bjorkloven',...r,side,unit:0,pending:null,lineChange:null,...(entryVersion===1?{entryPlan:'balanced'}:{}),...(zoneVersion===1?{zonePlans:{attack:'balanced',defense:'balanced'}}:{}),...(benchVoiceVersion===1?{quick:Object.fromEntries(Object.keys(quickOrders).map(k=>[k,'balanced'])),benchVoice:{next:0,last:null}}:{}),specialState:defaultSpecialState(),empty:false,goalieRequest:null,timeoutUsed:false,shift:0,length:r.length??45,plan:r.plan??'balanced',penalties:[],totals:statLine(),periodStats:[statLine(),statLine(),statLine()]})),
  actors:[],puck:{x:30,y:15,vx:0,vy:0,mode:'loose',owner:null,side:null,target:null,flightTicks:0,release:null},
  playerStats:Object.fromEntries(clubs.flatMap(t=>t.players.map(p=>[p.id,skaterLine()]))),lastControl:{side:null,ids:[]},delayedPenalty:null,
  timeline:[],shotLog:[],strengthTicks:[{even:0,pp:0,pk:0,ot:0},{even:0,pp:0,pk:0,ot:0}],nextDecision:0,contactUntil:0,looseSince:0,cycleSince:0,eventSeq:0,events:[],shootout:null,result:null,delayedOffside:null};
}
// Record observations, never simulation inputs. A bounded ring and a small set
// of compact clips are save-safe; background fixtures do not opt in.
const replaySampleTicks=2,replayHistory=300,replayClipCount=8;
const replayCoord=n=>32+Math.round(n*100);
const replayNumber=n=>32+Math.max(0,Math.min(50000,Math.floor(n)));
function replayFrame(s,ids){
 const bits=[replayNumber(s.period),replayNumber(s.elapsed),replayNumber(s.teams[0].totals.goals),
  replayNumber(s.teams[1].totals.goals),replayCoord(s.puck.x),replayCoord(s.puck.y)];
 for(const a of s.actors)bits.push(replayNumber(ids.indexOf(a.id)),replayCoord(a.x),replayCoord(a.y));
 return String.fromCharCode(...bits);
}
function decodeReplayFrame(frame){
 if(typeof frame!=='string'||frame.length<6||frame.length>6+3*16||(frame.length-6)%3)return null;
 const n=i=>frame.charCodeAt(i)-32,actors=[];
 for(let i=6;i<frame.length;i+=3)actors.push({index:n(i),x:n(i+1)/100,y:n(i+2)/100});
 return {period:n(0),time:n(1)*STEP,score:[n(2),n(3)],puck:{x:n(4)/100,y:n(5)/100},actors};
}
class Match{
 constructor(options={}){this.s=newMatch(options);this.setFaceoff();if(options.recordReplay===true)this.enableReplay();}
 save(){return copy(this.s);}
 static restore(v){
  if(![1,2].includes(v?.version)||!Array.isArray(v.teams)||v.teams.length!==2||!Array.isArray(v.actors)||!Number.isInteger(v.periodTicks)||!['ice','faceoff','intermission','shootout','finished'].includes(v.phase))throw Error('Ogiltig motorsparning');
  const g=Object.create(Match.prototype);g.s=copy(v);
  const s=g.s;s.version=2;s.mode??='regulation';s.fixtureId??=null;s.competition??=null;s.injuries??=[];s.withdrawn??={};s.medicalRng??=(s.rng^0x91c6abed)>>>0;s.haRegroup??={exit:null,advantage:null,violations:[0,0],faceoffFor:null};
  s.regulationTicks??=s.periodTicks;s.overtimeTicks??=6000;s.shootout??=null;s.result??=null;s.delayedOffside??=null;s.lastControl??={side:null,ids:[]};s.delayedPenalty??=null;s.timeline??=[];s.shotLog??=[];s.strengthTicks??=[{even:0,pp:0,pk:0,ot:0},{even:0,pp:0,pk:0,ot:0}];s.playerStats??=Object.fromEntries(s.teams.flatMap(t=>t.players.map(p=>[p.id,skaterLine()])));
  for(const t of s.teams){
   t.id??=t.side===0?'hv71':'bjorkloven';
   t.lineChange??=null;t.specialState??=defaultSpecialState();t.empty??=false;t.goalieRequest??=null;t.timeoutUsed??=false;
   for(const line of [t.totals,...t.periodStats]){line.flyChanges??=0;line.flySkaters??=0;line.ozWins??=0;line.ppChances??=0;}
  }
  for(const line of Object.values(s.playerStats)){line.ppTicks??=0;line.pkTicks??=0;line.c3Ticks??=0;}
  if(s.phase==='finished'&&!s.result)g.finish('REG',g.leader(),false);
  return g;
 }
 rnd(){let s=this.s;s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}
 emit(type,side,text,extra={}){
  const s=this.s,row={id:++s.eventSeq,type,side,period:s.period,time:s.elapsed*STEP,text,...extra};
  if(s.events.length>=240)s.events.shift();s.events.push(row);
  if(['goal','penalty','timeout','so-goal','so-miss','medical-limit','injury','coach-plan','entry-plan','zone-plan','special-plan','quick-order','bench-talk','period-talk','phase-order'].includes(type)){
   if(['entry-plan','zone-plan','special-plan','quick-order','bench-talk','period-talk','phase-order'].includes(type)&&s.timeline.filter(e=>e.type===type).length>=30)
    s.timeline.splice(s.timeline.findIndex(e=>e.type===type),1);
    if(['quick-order','bench-talk','period-talk'].includes(type)&&s.timeline.filter(e=>e.type===type).length>=50)
    s.timeline.splice(s.timeline.findIndex(e=>e.type===type),1);
   if(type==='coach-plan'&&s.timeline.filter(e=>e.type==='coach-plan').length>=60){
    const [lost]=s.timeline.splice(s.timeline.findIndex(e=>e.type==='coach-plan'),1);
    s.coachPlanFloor=lost.liveAt;
   }
   s.timeline.push(row);
  }
 }
 add(side,key,n=1){const t=this.s.teams[side];t.totals[key]+=n;t.periodStats[this.s.period-1][key]+=n;}
 plan(side,key,decision=null){
  const t=this.team(side);if(this.s.phase==='finished'||!Object.hasOwn(tactics,key)||!t)return false;
  const previous=t.plan;if(previous===key)return true;t.plan=key;
  const label=tactics[previous].label+' → '+tactics[key].label;
  this.emit('coach-plan',side,decision?label+'. '+decision.reason:'Spelsätt: '+label,
   {previous,plan:key,liveAt:this.s.liveTicks*STEP,...(decision?{aiCoach:decision.kind}:{})});
  return true;
 }
 setEntryPlan(side,key){
  const s=this.s,t=s.teams[side];
  if(s.entryVersion!==1||!t||['finished','shootout'].includes(s.phase)||!Object.hasOwn(entryPlans,key))return false;
  const previous=t.entryPlan??'balanced';
  if(previous===key)return true;
  t.entryPlan=key;
  this.emit('entry-plan',side,'Uppspel och inträde: '+entryPlans[key].label,{previous,plan:key,liveAt:s.liveTicks*STEP});
  return true;
 }
 setZonePlan(side,zone,key){
  const s=this.s,t=s.teams[side];
  if(s.zoneVersion!==1||!t||['finished','shootout'].includes(s.phase)
     ||!Object.hasOwn(zonePlans,zone)||!Object.hasOwn(zonePlans[zone],key))return false;
  const orders=t.zonePlans??={attack:'balanced',defense:'balanced'},previous=orders[zone];
  if(previous===key)return true;
  orders[zone]=key;
  this.emit('zone-plan',side,(zone==='attack'?'Anfallszon: ':'Försvarszon: ')+zonePlans[zone][key].label,{previous,plan:key,zone,liveAt:s.liveTicks*STEP});
  return true;
 }
 reviewAICoaches(overtime=false){
  const s=this.s,remaining=(s.periodTicks-s.elapsed)*STEP;
  // Strategic orders apply at stoppages, not in PP/BP or to the icing-locked bench.
  if(s.coachReadVersion===1&&!overtime&&s.phase==='faceoff'&&s.period===2&&remaining>=30&&
    this.strength(0)===5&&this.strength(1)===5){
   const cutoff=s.liveTicks*STEP-120;
   const recent=s.shotLog.filter(e=>e.time>=cutoff&&e.situation==='even'&&['save','goal'].includes(e.outcome));
   const shots=[recent.filter(e=>e.side===0).length,recent.filter(e=>e.side===1).length];
   for(const t of s.teams){
    const c=t.coach;if(!c||c.earlyReviewDone||this.lineLocked(t.side)||t.plan!=='balanced')continue;
    const opp=this.team(1-t.side),f=shots[t.side],a=shots[1-t.side],trails=t.totals.goals<opp.totals.goals;
    if(trails&&c.risk>=.5&&a>=5&&a-f>=4){
     c.earlyReviewDone=true;
     this.plan(t.side,'counter',{kind:'counter-pressure',reason:'Spelar för omställningar efter '+f+'–'+a+' i skott på mål vid lika styrka senaste två spelminuterna.'});
    }
   }
   return;
  }
  if(!s.teams.some(t=>t.coach)||s.phase!=='faceoff'||(!overtime&&(s.period!==3||remaining<=0||
    this.strength(0)!==5||this.strength(1)!==5)))return;
  for(const t of s.teams){
   const c=t.coach;if(!c||!Object.hasOwn(tactics,c.base)||!Number.isFinite(c.risk)||this.lineLocked(t.side))continue;
   const diff=t.totals.goals-this.team(1-t.side).totals.goals;
   // Higher-risk coaches chase earlier and wait longer to protect. Scale down for short games.
   const cap=s.regulationTicks*STEP*.45,chase=Math.min(cap,270+c.risk*160+(diff<=-2?120:0)),protect=Math.min(cap,420-c.risk*210);
   if(overtime)this.plan(t.side,c.base,{kind:'reset',reason:'Tillbaka till grundplanen inför förlängningen.'});
   else if(diff<0&&remaining<=chase)this.plan(t.side,'press',{kind:'chase',reason:'Höjer forechecken i underläge.'});
   else if(diff>0&&remaining<=protect)this.plan(t.side,'protect',{kind:'protect',reason:'Sänker risken för att hålla ledningen.'});
   else this.plan(t.side,c.base,{kind:'reset',reason:diff===0?'Tillbaka till grundplanen vid lika ställning.':'Tillbaka till grundplanen i det nya matchläget.'});
  }
 }
 shiftLength(side,seconds){if(this.s.phase==='finished'||![30,45,60].includes(seconds)||!this.s.teams[side])return false;this.s.teams[side].length=seconds;return true;}
 setQuickOrder(side,group,key){
  const s=this.s,t=s.teams[side];
  if(s.benchVoiceVersion!==1||!t?.quick||!Object.hasOwn(quickOrders,group)||!Object.hasOwn(quickOrders[group],key)||['finished','shootout'].includes(s.phase))return false;
  if(t.quick[group]===key)return true;
  t.quick[group]=key;this.emit('quick-order',side,key==='balanced'?'Snabbdirektiv återställt: '+group:'Snabbdirektiv: '+quickOrders[group][key],{group,key});return true;
 }
 benchMessage(side,key,target='team',atBreak=false){
  const s=this.s,t=s.teams[side],b=t?.benchVoice;
  if(!b||!Object.hasOwn(benchTalks,key)||!s.liveTicks)return false;
  if(atBreak?(s.intermissionVersion!==1||s.phase!=='intermission'||b.periodSpoken===s.period)
    :(!['ice','faceoff'].includes(s.phase)||s.liveTicks<b.next))return false;
  const players=t.players.filter(p=>!s.withdrawn[p.id]&&(target==='team'||target==='goalie'&&p.role==='G'||/^line:[0-3]$/.test(target)&&!['G','LD','RD'].includes(p.role)&&(p.units??[p.unit]).includes(Number(target.at(-1)))||/^defense:[0-3]$/.test(target)&&['LD','RD'].includes(p.role)&&(p.units??[p.unit]).includes(Number(target.at(-1)))||target==='player:'+p.id));
  if(!players.length)return false;
  const differential=t.totals.goals-s.teams[1-side].totals.goals;
  const reactions=players.map(p=>{
   const sensitivity=((p.social?.sensitivity??10)-10)/10,trust=((p.social?.trust??60)-60)/100;
   const hit={support:.20+sensitivity*.38+trust*.28, demand:.18-sensitivity*.78+trust*.3+(differential<0?.08:-.14),
    calm:.09+sensitivity*.43+(differential<0?.12:0),focus:.20-sensitivity*.24+trust*.24}[key];
   const response=hit>.15?'Fokuserad':hit<-.15?'Spänd':'Oförändrad';
   p.benchFocus={value:clamp(hit,-.65,.65),until:s.liveTicks+ticksFor(90),response};
   return {id:p.id,name:p.name,response};
  });
  if(atBreak){b.periodSpoken=s.period;b.breakTalk={period:s.period,key,target,reactions};}
  else b.next=s.liveTicks+ticksFor(120);
  b.last={key,target,reactions};
  const counts=reactions.reduce((o,e)=>(o[e.response]=(o[e.response]??0)+1,o),{});
  this.emit(atBreak?'period-talk':'bench-talk',side,(atBreak?'Pausprat: ':'')+benchTalks[key]+' · '+Object.entries(counts).map(([k,v])=>v+' '+k.toLowerCase()).join(', '),{key,target});return true;
 }
 breakAssessment(side){
  const s=this.s,t=s.teams[side],r=s.teams[1-side];
  if(s.intermissionVersion!==1||s.phase!=='intermission'||!t||!r)return null;
  const own=t.periodStats[s.period-1],rival=r.periodStats[s.period-1];
  if(!own||!rival)return null;
  const periodShots=s.shotLog.filter(e=>e.period===s.period&&e.outcome!=='offside');
  const dangerous=periodShots.filter(e=>e.side!==side&&(e.dangerous||e.xg>=.15)).length;
  const tired=this.skaters(side).filter(a=>this.player(a).energy<48).length;
  const rivalChange=s.timeline.findLast(e=>e.period===s.period&&e.side===1-side&&e.aiCoach);
  const ownxg=periodShots.filter(e=>e.side===side).reduce((a,e)=>a+(e.xg??0),0);
  const rivalxg=periodShots.filter(e=>e.side!==side).reduce((a,e)=>a+(e.xg??0),0);
  const recommendation=dangerous>=4?{group:'defend',key:'slot',reason:'Motståndaren fick '+dangerous+' farliga avslut. Skydda slottet inför nästa period.'}
   :tired>=3?{group:'tempo',key:'low',reason:tired+' utespelare på isen hade mindre än 48 % ork vid signalen. Överväg lägre tempo.'}
   :rival.shots-own.shots>=5?{group:'puck',key:'simple',reason:'Vi förlorade skotten '+own.shots+'–'+rival.shots+'. Prova enklare uppspel; skottsiffran säger inte varför vi hamnade i underläge.'}
   :null;
  return {own,rival,ownxg,rivalxg,dangerous,tired,rivalChange,recommendation};
 }
 queueLine(side,unit){const t=this.s.teams[side];if(!t||!Number.isInteger(unit)||unit<0||unit>3||(unit===t.unit&&!t.lineChange)||unit===t.lineChange?.unit||unit===t.pending||this.s.phase==='finished')return false;t.pending=unit;this.emit('coach',side,'Kedja '+(unit+1)+' begärd');if(this.s.phase==='faceoff'&&!this.specialKind(side)&&!this.lineLocked(side)){this.changeAtWhistle();this.setFaceoff();}return true;}
 team(side){return this.s.teams[side];}
 specialKind(side){
  if(!this.team(side)?.special)return null;
  const n=this.strength(side),r=this.strength(1-side);
  return n>r?'pp':n<r?'pk':null;
 }
 setSpecialPlan(side,kind,key){
  const s=this.s,t=s.teams[side];
  if(s.specialPlanVersion!==1||!t?.special||['finished','shootout'].includes(s.phase)
     ||!Object.hasOwn(specialPlans,kind)||!Object.hasOwn(specialPlans[kind],key))return false;
  const previous=t.special.styles[kind];
  if(previous===key)return true;
  t.special.styles[kind]=key;
  this.emit('special-plan',side,(kind==='pp'?'Powerplay: ':'Boxplay: ')+specialPlans[kind][key].label,{previous,plan:key,kind});
  return true;
 }
 queueSpecial(side,kind,index){
  const t=this.team(side),s=this.s;
  if(!t?.special?.[kind]||![0,1].includes(index)||['finished','shootout'].includes(s.phase))return false;
  const st=t.specialState,live=this.specialKind(side)===kind;
  if((live&&st.kind===kind&&st.unit[kind]===index&&!t.lineChange&&st.pending[kind]===null)||st.pending[kind]===index)return false;
  st.pending[kind]=index;this.emit('coach',side,unitLabel(kind,index)+' begärd');
  if(live&&s.phase==='faceoff'&&!this.lineLocked(side)){this.changeAtWhistle();this.setFaceoff();}
  return true;
 }
 regularRoles(side){
  const evenOT=shortOvertime(this.s)&&this.s.period===4&&this.strength(0)===3&&this.strength(1)===3;
  return this.strength(side)===3?(evenOT?['C','LW','LD']:['C','LD','RD']):this.strength(side)===4?['C','LW','LD','RD']:roles;
 }
 unitRows(side,kind,unit){
  const t=this.team(side),count=this.strength(side),used=new Set();
  const available=(p)=>p.role!=='G'&&this.eligible(p)&&!used.has(p.id)&&!t.penalties.some(k=>k.id===p.id&&k.left>0);
  const preferred=kind?t.special[kind][unit]:null,medicalFallback=t.hasLimits||t.hasWithdrawals;
  // Reserve every valid nominated player before filling any slot, so a backup
  // cannot steal the ice from a later nominated skater in the same unit.
  const selected=new Set(preferred?.slice(0,count).filter(id=>t.players.some(p=>p.id===id&&available(p)))||[]);
  const rank=(a,b)=>a-b,group=x=>['LD','RD'].includes(x)?'D':'F';
  const slots=kind?specialRoles[kind].slice(0,count):this.regularRoles(side);
  if(!kind&&medicalFallback){
   // Reserve every valid assigned slot before filling an earlier gap.
   for(const role of slots){
    const p=t.players.find(p=>p.role===role&&fits(p,unit)&&available(p));
    if(p)selected.add(p.id);
   }
  }
  return slots.flatMap((role,i)=>{
   let idx=preferred?t.players.findIndex(p=>p.id===preferred[i]&&available(p)):
    medicalFallback?t.players.findIndex(p=>p.role===role&&fits(p,unit)&&available(p)):-1;
   if(idx<0){
    const fill=t.players.map((p,j)=>({p,j})).filter(({p})=>available(p)&&!selected.has(p.id));
    if(kind){
     const score=p=>Math.abs(p.role===role?0:1)*.25-p.energy/500-(kind==='pk'?p.skill.check*.4+p.skill.discipline*.35:p.skill.pass*.4+p.skill.shot*.35);
     fill.sort((a,b)=>score(a.p)-score(b.p)||rank(a.j,b.j));
    }else{
     fill.sort((a,b)=>(a.p.role===role?0:!medicalFallback||group(a.p.role)===group(role)?2:5)-(b.p.role===role?0:!medicalFallback||group(b.p.role)===group(role)?2:5)+(fits(a.p,unit)?0:1)-(fits(b.p,unit)?0:1)||rank(a.j,b.j));
    }
    idx=fill[0]?.j??-1;
   }
   if(idx<0)return [];
   used.add(t.players[idx].id);
   return [{id:t.players[idx].id,index:idx,role}];
  });
 }
 prepareSpecialWhistle(t){
  if(!t.special)return false;
  const st=t.specialState,kind=this.specialKind(t.side),previous=st.kind;
  if(kind){
   const old=st.unit[kind],pending=st.pending[kind],change=t.lineChange;
   const due=previous===kind&&st.seconds>=t.length;
   st.unit[kind]=pending??(change?.kind===kind?change.unit:due?1-old:old);
   if(previous!==kind||st.unit[kind]!==old){
    this.emit('special-unit',t.side,unitLabel(kind,st.unit[kind])+' går in vid avblåsningen',{kind,unit:st.unit[kind]});
    this.add(t.side,'changes');
   }
   st.kind=kind;st.pending[kind]=null;st.restoreEven=false;t.lineChange=null;
   if(previous!==kind||st.unit[kind]!==old)st.seconds=0;
   return true;
  }
  if(previous||st.restoreEven){
   st.restoreEven=false;st.seconds=0;t.shift=0;t.lineChange=null;
   this.emit('special-even',t.side,'Tillbaka till ordinarie kedjor');
  }
  st.kind=null;return false;
 }
 situation(side){
  const n=this.s.phase==='ice'?this.skaters(side).filter(a=>a.role!=='X').length:this.strength(side);
  const r=this.s.phase==='ice'?this.skaters(1-side).filter(a=>a.role!=='X').length:this.strength(1-side);
  return n>r?'pp':n<r?'pk':this.s.period>3&&shortOvertime(this.s)?'ot':'even';
 }
 trackShot(a,release){
  const s=this.s,p=this.player(a);release.shotId=s.shotLog.length;
  const x=attack(a.side,a.x),y=a.side===0?a.y:WIDTH-a.y;
  let xg;
  if(s.shotModelVersion===1){
   const goal=goalPoint(a.side),opp=this.skaters(1-a.side),nearest=Math.min(6,...opp.map(q=>distance(a,q)));
   const lane=this.lane(a,goal.x,goal.y,a.side);
   xg=shotExpectation(x,y,{traffic:1-lane/1.5,pressure:1-nearest/2.5,empty:this.team(1-a.side).empty});
  }
  s.shotLog.push({side:a.side,period:s.period,elapsed:s.elapsed*STEP,time:s.liveTicks*STEP,
   id:p.rosterId??p.id,name:p.name,x,y,
   dangerous:release.danger,quality:release.quality,situation:this.situation(a.side),outcome:'wide',...(xg===undefined?{}:{xg})});
 }
 shotOutcome(outcome){
  const s=this.s,i=s.puck.release?.shotId;
  if(Number.isInteger(i)&&s.shotLog[i])s.shotLog[i].outcome=outcome;
 }
 player(a){return this.team(a.side).players[a.index];}
 credit(id,key,n=1){const line=this.s.playerStats[id];if(line)line[key]+=n;}
 goalCredits(side,scorer,keeper){
  const chain=this.s.lastControl,team=this.team(side),idFor=id=>{const p=team.players.find(p=>p.id===id);return p?.rosterId??id;};
  this.credit(scorer,'goals');this.credit(scorer,'shots');if(keeper)this.credit(keeper.id,'goalsAgainst');
  const assists=chain.side===side?[...new Set(chain.ids.filter(id=>id!==scorer))].reverse().slice(0,2):[];
  for(const id of assists)this.credit(id,'assists');
  return {scorerId:idFor(scorer),assistIds:assists.map(idFor),emptyNet:!keeper};
 }
 canTimeout(side){
  const t=this.team(side),s=this.s;
  return Boolean(t&&s.phase==='faceoff'&&s.liveTicks&&!t.timeoutUsed&&!this.lineLocked(side));
 }
 takeTimeout(side){
  if(!this.canTimeout(side))return false;
  const t=this.team(side),s=this.s;t.timeoutUsed=true;s.pause+=Math.round(30/STEP);
  const onIce=new Set(s.actors.map(a=>a.id));
  const recovery=s.teams.map(club=>club.players.filter(p=>p.role!=='G').map(p=>({
   id:p.rosterId??p.id,name:p.name,before:p.energy,after:restoreEnergy(p,5.5),onIce:onIce.has(p.id)
  })));
  for(const club of s.teams)for(const p of club.players)p.energy=restoreEnergy(p,5.5);
  this.emit('timeout',side,t.name+' tar timeout',{seconds:30,recovery});return true;
 }
 canRequestGoalie(side){
  const s=this.s;
  return Boolean(this.team(side)&&['ice','faceoff'].includes(s.phase)&&s.period===3&&s.mode!=='regulation'&&!this.lineLocked(side));
 }
 requestGoalie(side,empty){
  if(![null,true,false].includes(empty)||!this.canRequestGoalie(side))return false;
  const t=this.team(side);
  if(t.goalieRequest===empty)return false;
  t.goalieRequest=empty;return true;
 }
 setGoalies(){
  const s=this.s,p=s.puck;
  if(s.period!==3||s.mode==='regulation')return;
  const left=(s.periodTicks-s.elapsed)*STEP;
  for(const t of s.teams){
   const side=t.side,diff=this.team(1-side).totals.goals-t.totals.goals;
   const want=t.goalieRequest??(diff>0&&diff<=2&&left<=(diff===2?125:90));
   if(want===t.empty)continue;
   const controlled=p.side===side&&attack(side,p.x)>=34&&['carry','pass','dump'].includes(p.mode);
   if(want&&(!controlled||t.lineChange))continue;
   const keep=s.actors.find(a=>a.side===side&&a.role==='G'),extra=s.actors.find(a=>a.side===side&&a.role==='X');
   if(want&&keep){
    const index=t.players.findIndex(k=>k.role!=='G'&&this.eligible(k)&&!this.actor(k.id)&&!t.penalties.some(z=>z.id===k.id&&z.left>0));
    if(index<0)continue;
    s.actors[s.actors.indexOf(keep)]={id:t.players[index].id,index,role:'X',side,...bench(side),vx:0,vy:0};
    t.empty=true;this.emit('empty-net',side,t.name+' tar ut målvakten för en extra utespelare');
   }else if(!want&&extra&&extra.id!==p.owner&&extra.id!==p.target&&extra.id!==p.release?.from&&
     (t.goalieRequest===null||p.mode!=='shot'&&attack(side,p.x)>24)){
    const index=this.goalieIndex(side);
    s.actors[s.actors.indexOf(extra)]={id:t.players[index].id,index,role:'G',side,...xy(side,4.35,15),vx:0,vy:0};
    t.empty=false;this.emit('goalie-back',side,'Målvakten är tillbaka');
   }
  }
 }
 medicalRandom(){
  const s=this.s;s.medicalRng=(Math.imul(s.medicalRng,1664525)+1013904223)>>>0;
  return s.medicalRng/4294967296;
 }
 eligible(p){return !this.s.withdrawn[p.id]&&(p.limitTicks==null||this.s.playerStats[p.id].iceTicks<p.limitTicks);}
 canWithdraw(actor){
  const t=this.team(actor.side),p=this.player(actor);
  if(!t||!p||!this.eligible(p))return false;
  const eligible=t.players.filter(v=>v.id!==p.id&&this.eligible(v));
  if(actor.role==='G')return eligible.some(v=>v.role==='G'&&v.limitTicks==null);
  const skaters=eligible.filter(v=>v.role!=='G');
  // Do not withdraw a skater if there is no lawful bench relief now, or no
  // five-skater line after designated comebacks and penalties end.
  return skaters.filter(v=>v.limitTicks==null).length>=5&&
   skaters.filter(v=>!t.penalties.some(k=>k.id===v.id&&k.left>0)).length>=this.strength(actor.side);
 }
 recordInjury(actor,profile,days){
  const s=this.s,span=Object.hasOwn(INJURY_PROFILES,profile)?INJURY_PROFILES[profile]:null;
  if(!['ice','faceoff'].includes(s.phase)||!actor||!this.actor(actor.id)||!span||
     !Number.isInteger(days)||days<span[0]||days>span[1]||!this.canWithdraw(actor))return false;
  const p=this.player(actor),injury={side:actor.side,playerId:p.rosterId??p.id,profile,days,role:actor.role,period:s.period,time:s.elapsed*STEP};
  s.withdrawn[p.id]=true;this.team(actor.side).hasWithdrawals=true;s.injuries.push(injury);
  this.emit('injury',actor.side,p.name+' lämnar isen skadad',{playerId:injury.playerId,role:actor.role,profile,days});
  if(s.phase==='ice')this.whistle('Skadestopp',actor.side,s.puck.x,s.puck.y);
  s.actors=s.actors.filter(a=>a.id!==actor.id);
  return true;
 }
 rollInjury(exposed){
  const s=this.s;
  if(!['ice','faceoff'].includes(s.phase)||s.elapsed>=s.periodTicks)return;
  for(const a of exposed){
   const p=this.player(a);
   if(!p.injuryRisk||!this.eligible(p)||s.playerStats[p.id].iceTicks%60!==0)continue;
   const odds=.00018*3/60*p.injuryRisk*(p.energy<38?1.35:1);
   if(this.medicalRandom()>=odds||!this.canWithdraw(a))continue;
   const draw=this.medicalRandom(),profile=draw<.45?'contusion':draw<.78?'muscle':'joint';
   const [min,max]=INJURY_PROFILES[profile],days=min+Math.floor(this.medicalRandom()*(max-min+1));
   if(this.recordInjury(a,profile,days))return;
  }
 }
 goalieIndex(side){return this.team(side).players.findIndex(p=>p.role==='G'&&this.eligible(p));}
 actor(id){return this.s.actors.find(a=>a.id===id);}
 skaters(side){return this.s.actors.filter(a=>a.side===side&&a.role!=='G');}
 strength(side){
  const count=i=>Math.min(this.team(i).penalties.filter(p=>p.left>0).length,2);
  return shortOvertime(this.s)&&this.s.period===4?3+Math.max(0,count(1-side)-count(side)):5-count(side);
 }
 leader(){
  const [a,b]=this.s.teams.map(t=>t.totals.goals);return a===b?null:a>b?0:1;
 }
 finish(via,winner,emit=true){
  const s=this.s,iceScore=s.teams.map(t=>t.totals.goals),score=[...iceScore];
  if(via==='SO')score[winner]++;
  const points=s.mode!=='league'?null:winner===null?[1,1]:[0,1].map(side=>side===winner?(via==='REG'?3:2):(via==='REG'?0:1));
  const attempts=s.shootout?.attempts??[];
  const deciding=via==='SO'?attempts.filter(x=>x.side===winner&&x.scored)[s.shootout.goals[1-winner]]??null:null;
  s.result={fixtureId:s.fixtureId,mode:s.mode,competition:s.competition,teamIds:s.teams.map(t=>t.id),via,winner,score,iceScore,points,
   liveSeconds:s.liveTicks*STEP,centerUsageVersion:s.centerUsageVersion||0,timeline:copy(s.timeline),injuries:copy(s.injuries),shotLog:copy(s.shotLog),strengthTicks:copy(s.strengthTicks),periods:s.teams.map(t=>copy(t.periodStats)),
   playerLines:s.teams.map(t=>t.players.map(p=>({id:p.rosterId??p.id,role:p.role,energy:p.energy,...(p.limitTicks==null?{}:{limitTicks:p.limitTicks}),...s.playerStats[p.id]}))),
   shootout:via==='SO'?{goals:[...s.shootout.goals],attempts:copy(attempts),deciding:copy(deciding)}:null};
  s.phase='finished';s.reason='Slutsignal';s.puck.mode='dead';s.puck.owner=null;s.puck.release=null;
  if(emit){s.whistles++;this.emit('period',null,'Slutsignal');}
 }
 result(){return this.s.result?copy(this.s.result):null;}
 closePeriod(){
  const s=this.s,w=this.leader();this.enforceDelayed();
  if(s.period>=3&&((s.period===3&&s.mode==='regulation')||w!==null)){this.finish(s.period>3?'OT':'REG',w);return;}
  s.haRegroup.exit=null;s.haRegroup.advantage=null;s.haRegroup.faceoffFor=null;
  s.phase='intermission';s.reason=s.period<3?'Periodpaus':s.period===3?'Inför förlängning':shortOvertime(s)?'Inför straffar':'Inför nästa förlängning';s.whistles++;
  s.puck.mode='dead';s.puck.owner=null;s.puck.release=null;s.delayedOffside=null;
  this.emit('period',null,s.reason);
 }
 startShootout(){
  const s=this.s;s.phase='shootout';s.pause=24;s.reason='Straffläggning';s.actors=[];
  Object.assign(s.puck,{x:30,y:15,vx:0,vy:0,mode:'dead',owner:null,side:null,target:null,release:null});
  const candidates=s.teams.map(t=>t.players.filter(p=>p.role!=='G'&&this.eligible(p)&&!t.penalties.some(k=>k.id===p.id&&k.left>0))
   .sort((a,b)=>(b.skill.shot*.8+b.skill.skate*.2)-(a.skill.shot*.8+a.skill.skate*.2)).map(p=>p.id));
  s.shootout={goals:[0,0],count:[0,0],attempts:[],candidates};
  this.emit('period',null,'Straffläggning · bortalaget börjar');return true;
 }
 advanceShootout(){
  const s=this.s,so=s.shootout;if(--s.pause>0)return;
  const n=so.attempts.length,side=n<6?[1,0,0,1,1,0][n]:n%2===0?1:0;
  const taken=so.count[side],list=so.candidates[side],t=this.team(side),def=this.team(1-side);
  const idx=t.players.findIndex(p=>p.id===list[taken<3?taken:0]),gidx=this.goalieIndex(1-side);
  const shooter=t.players[idx],keeper=def.players[gidx];
  const chance=clamp(.27+.48*(shooter.skill.shot-.60)+.14*(shooter.skill.skate-.62)-.52*(keeper.skill.save-.78),.12,.62);
  const scored=this.rnd()<chance;
  const target=xy(side,scored?NET+.15:NET-.75,15+(this.rnd()-.5)*(scored?1.6:2.1));
  s.actors=[{id:shooter.id,index:idx,side,role:shooter.role,...xy(side,51,15),vx:0,vy:0},{id:keeper.id,index:gidx,side:1-side,role:'G',...xy(1-side,4.7,15),vx:0,vy:0}];
  Object.assign(s.puck,target);
  so.goals[side]+=Number(scored);so.count[side]++;
  so.attempts.push({side,shooterId:shooter.rosterId??shooter.id,goalieId:keeper.rosterId??keeper.id,scored});
  this.emit(scored?'so-goal':'so-miss',side,shooter.name+(scored?' sätter straffen':' missar straffen'));
  const [a,b]=so.goals,[i,j]=so.count;
  if((n<6&&(a>b+3-j||b>a+3-i))||(i===j&&i>=3&&a!==b)){this.finish('SO',a>b?0:1);return;}
  s.pause=30;
 }
 lineLocked(side){
  const s=this.s,f=s.haRegroup.faceoffFor;
  return s.phase==='faceoff'&&((s.reason==='Icing'&&s.focus===side)||(f!==null&&1-f===side));
 }
 haRule(){
  const s=this.s;return s.competition==='HA'&&s.mode==='league'&&s.period===4&&s.phase==='ice'&&this.situation(0)==='ot';
 }
 // SIF 84.6: only an attacking club's own play across its blue line is tracked.
 // Direct control by the other team cancels it. Loose rebounds do not.
 haCheckControl(a,why){
  const s=this.s,h=s.haRegroup,p=s.puck;
  if(!this.haRule()){
   h.exit=null;h.advantage=null;
   return false;
  }
  if(h.advantage){
   if(a.side===1-h.advantage.side){h.advantage=null;h.exit=null;return false;}
   return true;
  }
  if(h.exit===null)return false;
  if(a.side!==h.exit){h.exit=null;return false;}
  if(attack(a.side,p.x)>=BLUE){h.exit=null;return false;}
  // A contested one-touch play can leave the puck available to a rival
  // moving forward. A skater carrying the puck has no such loose-puck grace.
  if(why!=='carry'){
   const rival=this.skaters(1-a.side).find(b=>distance(b,p)<.95&&dir(b.side)*b.vx>1&&attack(b.side,b.x)<=attack(b.side,p.x)+.20&&dir(b.side)*p.vx>0);
   if(rival){
    h.advantage={side:a.side,until:s.liveTicks+12};
    p.mode='loose';p.owner=null;p.side=null;p.target=null;p.release=null;s.looseSince=s.liveTicks;
    this.emit('ha-regroup-advantage',1-a.side,'Spel vidare om laget kan anfalla · annars tekning i anfallszon');
    return true;
   }
  }
  this.haRegroupWhistle(a.side);
  return true;
 }
 haRegroupWhistle(side){
  const s=this.s,h=s.haRegroup,t=this.team(side),opponent=1-side;
  const y=s.puck.y<=15?8:22;
  const count=++h.violations[side];
  this.emit('ha-regroup',side,'Otillåtet zonutspel i förlängningen · laget får inte byta',{count});
  this.whistle(HA_REGROUP,side,attack(side,10),y);
  s.reason=HA_REGROUP;s.restart={x:attack(side,10),y};
  h.faceoffFor=opponent;
  if(count>1){
   // A nominated bench skater serves the team minor. It is not a personal PIM.
   const eligible=p=>p.role!=='G'&&this.eligible(p)&&!t.penalties.some(k=>k.id===p.id);
   const server=t.players.find(p=>eligible(p)&&!this.actor(p.id))??t.players.find(eligible);
   if(!server)throw Error('Lagstraffet saknar en spelare som kan avtjäna det');
   t.penalties.push({id:server.id,left:Math.round(120/STEP),bench:true});
   this.add(side,'penalties');
   if(t.penalties.length<=2&&this.strength(opponent)>this.strength(side))this.add(opponent,'ppChances');
   this.emit('penalty',side,t.name+' får lagstraff 2:00 för otillåtet zonutspel',{bench:true});
  }
 }
 haDecline(side){
  const pending=this.s.haRegroup.advantage;
  if(!pending||!this.haRule()||pending.side===side||![0,1].includes(side))return false;
  this.haRegroupWhistle(pending.side);return true;
 }
 chooseHaFaceoff(side,edge){
  const s=this.s;
  if(s.phase!=='faceoff'||s.haRegroup.faceoffFor!==side||!['left','right'].includes(edge))return false;
  const left=side===0?8:22;
  s.restart.y=edge==='left'?left:30-left;this.setFaceoff();return true;
 }
 recordControl(a,why){
  const s=this.s,p=s.puck,other=p.side!==null&&p.side!==a.side;
  if(s.delayedPenalty?.side===a.side){this.whistle('Utvisning',a.side,attack(a.side,10),p.y);return;}
  if(s.delayedOffside===a.side&&attack(a.side,p.x)>=BLUE){this.offside(a.side);return;}
  if(this.haCheckControl(a,why))return;
  if(p.mode==='pass'&&!other)this.add(a.side,'completed');
  if(other){this.add(a.side,'picks');this.credit(a.id,'puckWins');if(attack(a.side,p.x)>=BLUE)this.add(a.side,'ozWins');if(why!=='faceoff')this.emit('turnover',a.side,this.player(a).name+' tar pucken');}
  const chain=s.lastControl;
  if(why==='faceoff'){for(const team of s.teams)if(team.phaseLossTick!=null)delete team.phaseLossTick;}
  else if(chain.side!=null&&chain.side!==a.side){
   const lost=this.team(chain.side);
   if(hasPhaseRoles(lost))lost.phaseLossTick=s.liveTicks;
  }
  if(chain.side!==a.side||why==='faceoff'){chain.side=a.side;chain.ids=[];}
  chain.ids=chain.ids.filter(id=>id!==a.id).concat(a.id).slice(-3);
  if(other||p.side===null)s.cycleSince=s.liveTicks;
  Object.assign(p,{mode:'carry',owner:a.id,side:a.side,vx:0,vy:0,flightTicks:0,release:null,target:null});
  s.nextDecision=s.liveTicks+Math.round(11+(why==='faceoff'?16:0)+this.rnd()*12);s.contactUntil=s.liveTicks+10;
 }
 offside(side){
  const s=this.s,p=s.puck;
  this.add(side,'offside');this.emit('offside',side,'Offside vid blålinjen');
  const from=s.restartVersion===1&&p.owner===null&&p.release?.x!=null?attack(side,p.release.x):null;
  // A played-in puck can bring the faceoff back to the origin zone.
  const x=from===null?attack(side,BLUE-2.2):attack(side,Math.min(BLUE-2.2,from));
  this.whistle('Offside',side,x,p.y);
 }
 chooseRestartSide(side,edge){
  const s=this.s;
  if(s.restartVersion!==1||s.phase!=='faceoff'||s.restartChoice?.side!==side||!['left','right'].includes(edge))return false;
  const left=side===0?8:22;
  s.restart.y=edge==='left'?left:30-left;
  this.emit('faceoff-choice',side,'Tekning vald: '+(edge==='left'?'vänster':'höger'),{reason:s.reason});
  s.restartChoice=null;this.setFaceoff();return true;
 }
 setFaceoff(){
  const s=this.s,p=s.puck;
  const lockedSide=[0,1].find(i=>this.lineLocked(i));
  const held=lockedSide!==undefined?this.skaters(lockedSide).filter(a=>a.role!=='X').map(a=>({id:a.id,index:a.index,role:a.role})):null;
  const locked=held?.length?new Set(held.filter(a=>this.eligible(this.team(lockedSide).players[a.index])&&!this.team(lockedSide).penalties.some(k=>k.id===a.id&&k.left>0)).slice(0,this.strength(lockedSide)).map(a=>a.id)):null;
  s.actors=[];
  Object.assign(p,{x:s.restart.x,y:s.restart.y,vx:0,vy:0,mode:'dot',owner:null,side:null,target:null,flightTicks:0,release:null});
  for(const t of s.teams){
   const side=t.side,x=attack(side,p.x),y=side===0?p.y:WIDTH-p.y;
   t.empty=false;
   const kind=this.specialKind(side),st=t.specialState;
   if(s.haRegroup.faceoffFor!==null&&kind&&side===lockedSide)st.kind=kind;
   const shape=this.regularRoles(side);
   if(t.special||t.hasLimits||t.hasHealth||t.hasWithdrawals||t.players.filter(p=>p.role==='G').length>1){
    const rows=held?.length&&side===lockedSide
     ?held.filter(a=>this.eligible(t.players[a.index])&&!t.penalties.some(k=>k.id===a.id&&k.left>0)).slice(0,this.strength(side))
     :this.unitRows(side,kind,kind?st.unit[kind]:t.unit);
    if(held?.length&&side===lockedSide&&rows.length<this.strength(side)){
     for(const a of this.unitRows(side,kind,kind?st.unit[kind]:t.unit)){
      if(rows.length>=this.strength(side))break;
      if(rows.every(x=>x.id!==a.id)){const role=shape.find(r=>!rows.some(x=>x.role===r));rows.push({...a,role:role??a.role});}
     }
    }
    const index=this.goalieIndex(side);
    rows.push({id:t.players[index].id,index,role:'G'});
    for(const a of rows){
     const j=roles.indexOf(a.role),center=rows.some(x=>x.role==='C')?a.role==='C':a===rows[0];
     const pos=a.role==='G'?xy(side,4.35,15):xy(side,clamp(x-(center?.86:j>2?6.5:2.4),1.6,58.4),clamp(y+(center?0:j%2===1?-4.3:4.3),1.25,28.75));
     s.actors.push({...a,side,...pos,vx:0,vy:0});
    }
    continue;
   }
   t.players.forEach((v,i)=>{
    const role=v.role,j=roles.indexOf(role);
    if(role!=='G'){
     if(locked?.size&&side===lockedSide){if(!locked.has(v.id))return;}
     else if(!fits(v,t.unit)||!shape.includes(role))return;
    }
    if(t.penalties.some(k=>k.id===v.id&&k.left>0))return;
    const pos=role==='G'?xy(side,4.35,15):xy(side,clamp(x-(j===0?.86:j>2?6.5:2.4),1.6,58.4),clamp(y+(j===0?0:j%2===1?-4.3:4.3),1.25,28.75));
    s.actors.push({id:v.id,index:i,side,role,...pos,vx:0,vy:0});
   });
   // A penalised skater is omitted; fill from another unit if strength allows.
   for(const role of shape){
    if(this.skaters(side).length>=this.strength(side)||s.actors.some(a=>a.side===side&&a.role===role))continue;
    const i=t.players.findIndex(v=>v.role===role&&!t.penalties.some(k=>k.id===v.id&&k.left>0));
    if(i>=0){const v=t.players[i];s.actors.push({id:v.id,index:i,side,role,...xy(side,clamp(x-4.5,1.6,58.4),clamp(y+(roles.indexOf(role)%2?5:-5),1.25,28.75)),vx:0,vy:0});}
   }
  }
 }
 enforceDelayed(){
  const f=this.s.delayedPenalty;if(!f)return null;
  this.s.delayedPenalty=null;this.team(f.side).penalties.push({id:f.id,left:Math.round(120/STEP)});
  this.add(f.side,'penalties');this.credit(f.id,'penaltyMinutes',2);
  if(this.strength(1-f.side)>this.strength(f.side))this.add(1-f.side,'ppChances');
  this.emit('penalty',f.side,f.name+' utvisas 2:00 för fasthållning');
  return f;
 }
 whistle(reason,side=null,x=this.s.puck.x,y=this.s.puck.y){
  const s=this.s;
  const foul=this.enforceDelayed();
  if(foul&&reason!=='Mål'){reason='Utvisning';side=foul.side;x=attack(side,10);}
  for(const t of s.teams)if(t.lineChange)t.lineChange.leaving=null;
  s.haRegroup.exit=null;s.haRegroup.advantage=null;s.haRegroup.faceoffFor=null;
  s.delayedOffside=null;s.phase='faceoff';s.pause=24;s.reason=reason;s.whistles++;s.focus=side;
  if(s.restartVersion===1){
   s.restart=restartDot(reason,side,x,y);
   s.restartChoice=[0,1].includes(side)&&(reason==='Icing'||(reason==='Utvisning'&&foul))?{side:1-side}:null;
  }else s.restart={x:clamp(x,10,50),y:Math.abs(y-15)<3?15:y<15?8:22};
  Object.assign(s.puck,{owner:null,vx:0,vy:0,mode:'dead',release:null,flightTicks:0});
  this.reviewAICoaches();
 }
 startPeriod(){
  const s=this.s;if(s.phase!=='intermission')return false;
  if(shortOvertime(s)&&s.period===4)return this.startShootout();
  s.period++;s.elapsed=0;s.phase='faceoff';s.pause=16;s.restart={x:30,y:15};s.focus=null;
  if(s.restartVersion===1)s.restartChoice=null;
  s.reason=s.period>3?'Förlängning':'Nästa period';
  if(s.period>3){s.periodTicks=s.overtimeTicks;for(const t of s.teams)t.periodStats.push(statLine());if(s.period===4)this.reviewAICoaches(true);}
  for(const t of s.teams){t.shift=0;t.players.forEach(p=>{
   if(s.staminaVersion===1)p.matchLoad=Math.max(0,(p.matchLoad??0)-1.4);
   p.energy=restoreEnergy(p,22);
  });}
  this.changeAtWhistle();this.setFaceoff();return true;
 }
 setPhaseRole(side,id,phase,key){
  const t=this.team(side),p=t?.players.find(v=>v.id===id);
  if(!p||p.role==='G'||!this.eligible(p)||this.s.taskVersion!==1||['finished','shootout'].includes(this.s.phase)||
    !Object.hasOwn(phaseRoles,phase)||(key!==''&&!Object.hasOwn(phaseRoles[phase],key)))return false;
  const roles=phaseRolesOf(p.phaseRoles);
  if((roles[phase]??'')===key)return false;
  if(key)roles[phase]=key;else delete roles[phase];
  if(Object.keys(roles).length)p.phaseRoles=roles;else delete p.phaseRoles;
  const label={puck:'Med puck',loss:'Vid pucktapp',defend:'Utan puck'}[phase];
  this.emit('phase-order',side,p.name+' · '+label+': '+(phaseRoles[phase][key]||'Lagets grundplan'),{playerId:id,phase,role:key});
  return true;
 }
 setMatchup(side,orders){
  const t=this.team(side);if(!t||['finished','shootout'].includes(this.s.phase))return false;
  const to=spatialMatchupOf(orders),from=spatialMatchupOf(t.matchup);
  if(JSON.stringify(to)===JSON.stringify(from))return false;
  if(hasMatchup(to))t.matchup=to;else delete t.matchup;
  this.emit('coach',side,'Matchningsplan uppdaterad',{matchup:to});
  return true;
 }
 evenShiftLimit(t){
  return t.length+(t.matchup?.rotation==='topHeavy'?[8,4,-4,-8][t.unit]:0);
 }
 matchedUnit(t,atWhistle){
  const other=this.team(1-t.side),order=t.matchup;
  if(!order||t.empty||other.empty||this.strength(t.side)!==5||this.strength(other.side)!==5)return null;
  const opposition=atWhistle&&!this.lineLocked(other.side)?
   (other.pending??other.lineChange?.unit??(other.shift>=this.evenShiftLimit(other)?(other.unit+1)%4:other.unit)):
   (other.lineChange?null:other.unit);
  const draw=atWhistle&&attack(t.side,this.s.restart.x)<20;
  const selections=[[draw?order.draw:null,'Defensiv tekning'],[order.target!=null&&opposition===order.target?order.line:null,'Kedjematchning']];
  for(const [unit,reason] of selections){
   const hold=unit===t.unit;
   if(unit==null||(hold&&!(reason==='Defensiv tekning'&&t.shift<this.evenShiftLimit(t))))continue;
   const healthy=t.players.filter(p=>['C','LW','RW'].includes(p.role)&&fits(p,unit)&&this.eligible(p)&&
     p.energy>=55&&!t.penalties.some(k=>k.id===p.id&&k.left>0));
   if(new Set(healthy.map(p=>p.role)).size===3)return {unit,reason,...(hold?{hold}: {})};
  }
  return null;
 }
 changeAtWhistle(){
  const s=this.s;
  for(const t of s.teams){
   if(this.lineLocked(t.side))continue;
   if(this.prepareSpecialWhistle(t))continue;
   if(t.matchup&&t.pending!==null)t.manualMatchupWhistle=s.whistles;
   const assigned=t.pending===null&&!t.lineChange&&t.manualMatchupWhistle!==s.whistles?this.matchedUnit(t,true):null;
   if(assigned?.hold)continue;
   if(t.pending!==null||t.lineChange||assigned||t.shift>=this.evenShiftLimit(t)){
    t.unit=t.pending??t.lineChange?.unit??assigned?.unit??((t.unit+1)%4);
    t.pending=null;t.lineChange=null;t.shift=0;this.add(t.side,'changes');
    this.emit('change',t.side,(assigned?assigned.reason+': ':'')+'Kedja '+(t.unit+1)+' kommer in vid avblåsningen');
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
  const c=t.lineChange;
  if(c.kind||c.restoreEven){
   const rows=this.unitRows(t.side,c.kind,c.unit);
   return rows.some(x=>x.id===a.id)?-1:rows.find(x=>!this.actor(x.id))?.index??-1;
  }
  return t.players.findIndex(p=>fits(p,c.unit)&&p.role===a.role&&this.eligible(p)
   &&!this.actor(p.id)&&!t.penalties.some(k=>k.id===p.id&&k.left>0));
 }
 setChanges(){
  const s=this.s,p=s.puck;
  for(const t of s.teams){
   const safe=this.safeToChange(t),door=bench(t.side),kind=this.specialKind(t.side),st=t.specialState;
   if(t.special&&st.kind!==kind){
    if(!kind&&st.kind)st.restoreEven=true;
    st.kind=kind;st.seconds=0;t.lineChange=null;
   }
   if(!safe){if(t.lineChange)t.lineChange.leaving=null;continue;}
   if(t.special&&this.skaters(t.side).filter(a=>a.role!=='X').length!==this.strength(t.side))continue;
   if(!t.lineChange){
    if(kind){
     const next=st.pending[kind]??(st.seconds>=t.length?1-st.unit[kind]:null);
     if(next===null)continue;
     // Keep the manual order until the full unit has gone on or a legal whistle.
     t.lineChange={kind,unit:next,leaving:null,readyAt:s.liveTicks};
    }else if(st.restoreEven){
     t.lineChange={restoreEven:true,unit:t.pending??t.unit,leaving:null,readyAt:s.liveTicks};
    }else{
     if(t.pending===null&&t.shift<this.evenShiftLimit(t))continue;
     const assigned=t.pending===null?this.matchedUnit(t,false):null;
     t.lineChange={unit:t.pending??assigned?.unit??((t.unit+1)%4),leaving:null,readyAt:s.liveTicks,...(assigned?{matchupReason:assigned.reason}:{})};
     t.pending=null;
    }
   }else if(kind&&st.pending[kind]!==null&&t.lineChange.unit!==st.pending[kind]){
    t.lineChange={kind,unit:st.pending[kind],leaving:null,readyAt:s.liveTicks};
   }
   const c=t.lineChange;
   const eligible=a=>a.role!=='X'&&a.id!==p.owner&&a.id!==p.target&&a.id!==p.release?.from&&distance(a,p)>4.4
    &&(c.kind||c.restoreEven||!fits(this.player(a),c.unit))&&this.nextOn(t,a)>=0;
   if(this.finishUnit(t))continue;
   const active=this.actor(c.leaving);
   if(active&&eligible(active))continue;
   c.leaving=null;
   if(s.liveTicks<c.readyAt)continue;
   const next=this.skaters(t.side).filter(eligible).sort((a,b)=>distance(a,door)-distance(b,door))[0];
   if(next)c.leaving=next.id;
  }
 }
 finishUnit(t){
  const c=t.lineChange,players=this.skaters(t.side).filter(b=>b.role!=='X');
  if(c.kind||c.restoreEven){
   const chosen=this.unitRows(t.side,c.kind,c.unit);
   if(players.length!==chosen.length||!players.every(a=>chosen.some(x=>x.id===a.id)))return false;
   for(const a of players)a.role=chosen.find(x=>x.id===a.id).role;
   const st=t.specialState;
   if(c.kind){
    st.unit[c.kind]=c.unit;st.pending[c.kind]=null;st.seconds=0;
    this.emit('special-unit',t.side,unitLabel(c.kind,c.unit)+' är inne efter flygande byte',{kind:c.kind,unit:c.unit});
   }else{
    st.restoreEven=false;t.unit=c.unit;t.pending=null;t.shift=0;this.emit('special-even',t.side,'Ordinarie kedja åter på isen');
   }
  }else{
   if(!players.every(a=>fits(this.player(a),c.unit)))return false;
   t.unit=c.unit;t.shift=0;
   this.emit('fly-change',t.side,(c.matchupReason?c.matchupReason+': ':'')+'Kedja '+(t.unit+1)+' är inne efter flygande byte');
  }
  t.lineChange=null;this.add(t.side,'changes');this.add(t.side,'flyChanges');return true;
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
   this.finishUnit(t);
  }
 }
 advanceFaceoff(){
  const s=this.s;if(s.pause===24)this.changeAtWhistle();
  if(s.pause===10)this.setFaceoff();
  if(--s.pause>0)return;
  s.phase='ice';s.haRegroup.faceoffFor=null;
  if(s.restartVersion===1)s.restartChoice=null;
  const centres=[0,1].map(side=>this.skaters(side).find(a=>a.role==='C')||this.skaters(side)[0]);
  const win=this.rnd()<.5+(this.player(centres[0]).skill.pass-this.player(centres[1]).skill.pass)*.3?0:1;
  this.add(win,'draws');this.recordControl(centres[win],'faceoff');this.emit('faceoff',win,this.player(centres[win]).name+' vinner tekningen');
 }
 drive(a,goal,pace=1,backward=false,accelerationScale=1){
  const p=this.player(a),dx=goal.x-a.x,dy=goal.y-a.y,d=Math.hypot(dx,dy);
  const modern=this.s.movementVersion===1&&a.role!=='G';
  const v=Math.min(Math.max(0,d-.07)*2.45,(a.role==='G'?3.45:speed(p))*(.63+p.energy*.0037)*pace*(modern&&backward?.97:1));
  const ax=d>.001?dx/d*v:0,ay=d>.001?dy/d*v:0,rate=a.role==='G'?9*accelerationScale:10.1;
  if(!modern){
   // Older saves and frozen pre-upgrade worker fixtures keep their original ice.
   a.vx+=clamp(ax-a.vx,-rate*STEP,rate*STEP);a.vy+=clamp(ay-a.vy,-rate*STEP,rate*STEP);
  }else{
   const {acceleration=.64,edgework=.64,balance=.64}=p.skill;
   const stamina=.88+p.energy*.0012,mag=Math.hypot(a.vx,a.vy);
   const fx=ax-a.vx,fy=ay-a.vy;
   let sx=clamp(fx,-rate*STEP,rate*STEP),sy=clamp(fy,-rate*STEP,rate*STEP);
   if(mag<1.6){
    // Individual first steps share one acceleration budget on diagonal paths.
    const first=(9.0+acceleration*4.5)*stamina*STEP;
    const k=Math.max(1,Math.hypot(fx,fy)/first);
    sx=fx/k;sy=fy/k;
   }else if(d>.15&&v>.25){
    const ux=a.vx/mag,uy=a.vy/mag,forward=(ax*ux+ay*uy)/v;
    if(forward<.1&&mag>=2.2){
     const u=sx*ux+sy*uy,w=sy*ux-sx*uy;
     const stop=(8.6+balance*3)*stamina*STEP;
     const edge=(8.9+edgework*5)*stamina*STEP/(1+mag*.05);
     const along=Math.max(-stop,u),across=clamp(w,-edge,edge);
     sx=ux*along-uy*across;sy=uy*along+ux*across;
    }
   }
   a.vx+=sx;a.vy+=sy;
   if(d>.15){
    const toward=Math.atan2(backward?-dy:dy,backward?-dx:dx);
    const heading=Number.isFinite(a.heading)?a.heading:toward;
    const turn=Math.atan2(Math.sin(toward-heading),Math.cos(toward-heading));
    const next=heading+clamp(turn,-(2.7+edgework*2.7)*STEP,(2.7+edgework*2.7)*STEP);
    a.heading=Math.atan2(Math.sin(next),Math.cos(next));
   }
   a.backward=backward;
  }
  const x=a.x+a.vx*STEP,y=a.y+a.vy*STEP;
  a.x=clamp(x,a.role==='G'?3.4:.75,a.role==='G'?56.6:59.25);a.y=clamp(y,.75,29.25);
  if(a.x!==x)a.vx=0;if(a.y!==y)a.vy=0;
 }
 spendEnergy(p,effort){
  if(this.s.staminaVersion!==1){p.energy=clamp(p.energy-STEP*effort,0,100);return;}
  const endurance=p.skill.stamina??.65;
  p.matchLoad=clamp((p.matchLoad??0)+STEP*effort*(.039+(1-endurance)*.027),0,13);
  p.energy=clamp(p.energy-STEP*effort*(1.09-endurance*.14),0,energyCeiling(p));
 }
 benchUsage(side){
  const t=this.team(side);if(!t)return [];
  return [0,1,2,3].map(unit=>{
   const players=t.players.filter(p=>p.role!=='G'&&fits(p,unit)&&this.eligible(p));
   const average=field=>players.length?Math.round(players.reduce((n,p)=>n+(p[field]??0),0)/players.length):null;
   const pending=t.pending===unit||(!t.lineChange?.kind&&t.lineChange?.unit===unit);
   const active=t.unit===unit;
   const special=this.specialKind(side);
   return {unit,energy:average('energy'),load:average('matchLoad'),seconds:active&&!special?t.shift:null,
    status:!players.length?'unavailable':special?'special':active?'ice':pending?'queued':'ready'};
  });
 }
 move(){
  const s=this.s,p=s.puck,carrier=this.actor(p.owner),focus=p.mode==='shot'?1-p.side:carrier?.side;
  const wallSetup=s.offPuckVersion===1&&carrier&&s.liveTicks-s.cycleSince>=24;
  for(let side=0;side<2;side++){
   const off=focus===side,t=this.team(side),plan=coachPlan(t),ownX=attack(side,p.x),ownY=side===0?p.y:WIDTH-p.y,men=this.skaters(side);
   const opponents=this.skaters(1-side),free=!carrier,rank=men.slice().sort((a,b)=>distance(a,p)-distance(b,p));
   const five=men.length===5&&opponents.length===5&&!t.empty&&!this.team(1-side).empty;
   // Only a confirmed change of possession starts the short transition.
   // Passes and loose pucks keep their normal reception and retrieval rules.
   const rolePhase=five&&s.taskVersion===1&&carrier?(off?'puck':
    (t.phaseLossTick!=null&&s.liveTicks-t.phaseLossTick<Math.round(3/STEP)?'loss':'defend')):null;
   const wallFive=wallSetup&&five,zoneOrder=s.zoneVersion===1&&five?t.quick?{
    attack:t.quick.attack!=='balanced'?t.quick.attack:t.zonePlans.attack,
    defense:t.quick.defend!=='balanced'?t.quick.defend:t.zonePlans.defense
   }:t.zonePlans:null;
   const puckWall=Math.abs(ownY-15)>5.5;
   // Pick an available forward other than the carrier, not a second high back.
   const wallOutlet=off&&zoneOrder?.attack==='cycle'&&puckWall&&ownX>44?rank.find(a=>a!==carrier&&roles.indexOf(a.role)<3):null;
   for(const a of s.actors.filter(a=>a.side===side)){
    const j=a.role==='X'?0:roles.indexOf(a.role);let x,y;
    if(a.role==='G'){
     const angle=(ownY-15)*clamp(3.2/Math.max(4,ownX-4),.05,.44);
     const tracking=p.mode==='shot'&&p.side!==side&&p.flightTicks>=3&&ownX<17&&Math.abs(p.vx)>1;
     const arrival=tracking?p.y+p.vy*((a.x-p.x)/p.vx):null;
     const read=tracking?clamp((side===0?arrival:30-arrival)-15,-1.02,1.02):clamp(angle,-1.65,1.65);
     const keeper=this.player(a),lateral=keeper.skill.lateral??.65;
     const calm=keeper.benchFocus?.until>s.liveTicks?keeper.benchFocus.value*.045:0;
     const adjustment=tracking&&s.shotModelVersion===1?(lateral-.65)*.24+calm:0;
     this.drive(a,xy(side,4.28+clamp((16-ownX)*.045,0,.8),15+read),tracking?1.26+adjustment:1,false,1+adjustment);continue;
    }
    const player=this.player(a);
    const task=s.taskVersion===1&&five?matchTasks[player.matchTask]:null,phaseRole=rolePhase?player.phaseRoles?.[rolePhase]:null;
    let usedPhaseRole=false;
    if(s.delayedOffside===side&&attack(side,a.x)>BLUE-.35){
     this.drive(a,xy(side,BLUE-1.6,side===0?a.y:WIDTH-a.y));this.spendEnergy(player,.19);continue;
    }
    if(t.lineChange?.leaving===a.id){
     this.drive(a,bench(side),1);
     this.spendEnergy(player,.20);continue;
    }
    if(a===carrier){
     const close=opponents.reduce((near,b)=>!near||distance(b,a)<distance(near,a)?b:near,null);
     const pressured=close&&distance(close,a)<2.7;
     x=ownX>51?52.5:Math.min(53.3,ownX+11);
     const lane=j===1?8:j===2?22:14.5;
     y=pressured?clamp(ownY+(ownY>(side===0?close.y:30-close.y)?3.8:-3.8),2.2,27.8):ownX>43?15+(lane-15)*.55:lane;
    }else if(p.mode==='pass'&&p.target===a.id){
     x=attack(side,p.x+p.vx*.12);y=side===0?p.y+p.vy*.12:WIDTH-p.y-p.vy*.12;
    }else if(free&&rank[0]===a&&p.mode!=='shot'){
     const lead=p.mode==='loose'?.18:.08;
     x=attack(side,p.x+p.vx*lead);y=side===0?p.y+p.vy*lead:WIDTH-p.y-p.vy*lead;
    }else if(off&&ownX>39&&men.length>opponents.length){
     // A compact 1–3–1: high point, flanks, bumper, net front.
     const seats=t.special?.styles?.pp==='umbrella'?[[47,15],[43,7.5],[43,22.5],[39,15],[52.6,15]]
      :t.special?.styles?.pp==='overload'?[[48,12],[48,6],[52.1,18],[41,11],[53.2,9]]
      :[[46,15],[47,5.8],[47,24.2],[40.6,15],[53.5,15]];
     const [px,py]=seats[j]??[51,12];
     x=px;y=py;
    }else if(!off&&ownX<23&&men.length<opponents.length){
     // Protect the middle in the box/triangle; do not chase behind the goal.
     const defenders=men.slice().sort((a,b)=>roles.indexOf(a.role)-roles.indexOf(b.role)),k=defenders.indexOf(a);
     const diamond=t.special?.styles?.pk==='diamond'&&men.length===4;
     const press=s.specialPlanVersion===1&&t.special?.styles?.pk==='press'&&men.length===4;
     if(press&&rank[0]===a){x=clamp(ownX-.45,9.5,20);y=clamp(ownY,3,27);}
     else if(diamond){
      x=[15.6,11.1,11.1,7.8][k]+clamp((ownX-15)*.14,-1.3,1.3);
      y=clamp(15+(ownY-15)*.18+[0,-4.8,4.8,0][k],6,24);
     }else{
      x=k<2?clamp(12.8+(ownX-15)*.27,8.5,17):8.3;
      y=clamp(15+(ownY-15)*.23+(men.length===3&&k===2?0:k%2?-4:4),6,24);
     }
    }else if(off){
     x=clamp(ownX+(j>2?-8:j===0?4:6.5),4,53.7);
     // Hold the blue line until the puck has actually crossed.
     if(ownX<BLUE-.15&&ownX>27&&plan.risk<.75)x=Math.min(x,BLUE-.4);
     y=j>2?(j===3?9:21):j===0?15:j===1?6.4:23.6;
     if(wallFive&&ownX>47&&Math.abs(ownY-15)>7.3){
      // With the puck on a wall, the center stays available inside,
      // the far winger gives depth and one back stays at the blue line.
      // Ease into the role shape instead of abandoning every prior lane.
      const nearWall=ownY<15,flank=nearWall?2:1,wall=nearWall?1:2;
      if(j===0){
       const options=nearWall?[[46.5,12],[48,16]]:[[46.5,18],[48,14]];
       const openness=([sx,sy])=>{const target=xy(side,sx,sy);return Math.min(7,...opponents.map(b=>distance(b,target)))+.4*this.lane(carrier,target.x,target.y,side);};
       const support=openness(options[0])>=openness(options[1])?options[0]:options[1];
       x=x*.68+support[0]*.32;y=y*.58+support[1]*.42;
      }else if(j===flank){
       x=x*.73+52.3*.27;y=y*.70+(nearWall?19:11)*.30;
      }else if(j===wall)x=x*.78+45.2*.22;
      else if(j===(nearWall?4:3))x=Math.min(x,43.5);
     }
     if(task?.support&&j>2&&ownX>37){x=Math.min(48,x+2.6);}
     if(task?.cover&&j>2)x=Math.min(x,43.7);
     if(a===wallOutlet){x=x*.55+clamp(ownX-3,43,52)*.45;y=y*.48+clamp(ownY,3,27)*.52;}
     if(zoneOrder?.attack==='net'&&ownX>43&&puckWall&&j===(ownY<15?2:1)){
      x=x*.46+54.1*.54;y=y*.50+(ownY<15?17:13)*.50;
     }
     if(phaseRole==='support'&&ownX<36){
      x=Math.min(x,clamp(ownX-3,5,39));y=y*.64+clamp(ownY+(j===2||j===4?5:-5),5,25)*.36;usedPhaseRole=true;
     }else if(phaseRole==='width'){y=j===2||j===4?25:5;usedPhaseRole=true;}
     else if(phaseRole==='net'&&ownX>39){x=Math.max(x,51);y=15+(y-15)*.27;usedPhaseRole=true;}
    }else{
     const wallHelp=zoneOrder?.defense==='wall'&&ownX<19&&puckWall;
     const chasers=(plan.forecheck===2&&ownX>BLUE)||wallHelp?2:1, index=rank.indexOf(a);
     const hunts=task?.chase&&index===chasers&&ownX>BLUE&&distance(a,p)<3.2;
     const assignedChase=phaseRole==='press'&&index<2&&distance(a,p)<(rolePhase==='loss'?8:4.5);
     if(phaseRole!=='cover'&&(index<chasers||hunts||assignedChase)&&ownX>=5){usedPhaseRole=assignedChase;x=ownX-.35;y=ownY+(index===0?0:ownY>15?-1.4:1.4);}
     else{
      const compact=t.plan==='protect';
      x=clamp(5.5+(ownX-5)*(compact?.58:.64)+(j<3?2.3:-1.6),6.2,42);
      y=clamp(15+(ownY-15)*.27+(j%2?-4.8:4.8)*(j<3?1.32:1)*(compact?.66:1),3,27);
      if(wallFive&&j===0&&ownX<13&&Math.abs(ownY-15)>7.3){
       const threat=opponents.find(b=>b!==carrier&&attack(side,b.x)<16&&Math.abs(b.y-15)<4);
       if(threat){
        // No second chase to the boards: protect the immediate slot pass.
        const dangerY=side===0?threat.y:WIDTH-threat.y;
        y=y*.73+clamp(dangerY,12,18)*.27;
       }
      }
      if(phaseRole==='cover'){x=Math.max(6,Math.min(x-2,ownX-2));y=15+(y-15)*.28;usedPhaseRole=true;}
      else if(task?.cover&&ownX<30)y=15+(y-15)*.86;
      if(zoneOrder?.defense==='slot'&&ownX<22){y=15+(y-15)*.64;x=x*.81+Math.min(x,12.5)*.19;}
     }
    }
    if(usedPhaseRole&&rolePhase){
     const key=rolePhase+':'+phaseRole,use=player.phaseUse??={};
     use[key]=(use[key]||0)+1;
    }
    // Neighbours without the puck seek separate lanes instead of stacking.
    for(const b of men){if(a===b||distance(a,b)>.98)continue;y+=(a.y<=b.y?-1:1)*.66;}
    const retreat=!off&&j>2&&attack(side,a.x)>x+.8&&ownX>attack(side,a.x);
    this.drive(a,xy(side,clamp(x,1,58.8),clamp(y,1.1,28.9)),plan.tempo*(a===carrier?.93:1),retreat);
    this.spendEnergy(player,(.105+Math.hypot(a.vx,a.vy)*.023)*(plan.tempo+(plan.forecheck-1)*.10));
   }
   for(const v of t.players)if(!s.actors.some(a=>a.id===v.id)&&!t.penalties.some(k=>k.id===v.id&&k.left>0))v.energy=restoreEnergy(v,STEP*.28);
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
  const s=this.s,side=a.side,t=this.team(side),plan=coachPlan(t),p=this.player(a),x=attack(side,a.x),y=side===0?a.y:30-a.y;
  const rivals=this.skaters(1-side),space=Math.min(9,...rivals.map(b=>distance(a,b)));
  const read=s.decisionVersion===1?puckDecisionProfile(p,space):null;
  if(read&&s.coachReadVersion===1&&t.readiness){
   const {training,chemistry}=t.readiness;
   if(training!=null&&['press','counter'].includes(t.plan))
    read.delay+=Math.round((45-training)*.033);
   if(chemistry!=null)read.error*=clamp(1+(50-chemistry)*.003,.85,1.15);
  }
  if(read&&p.benchFocus?.until>s.liveTicks){
   read.delay-=Math.round(p.benchFocus.value*2);
   read.error*=1-p.benchFocus.value*.14;
  }
  const entry=s.entryVersion===1&&this.strength(side)===5&&this.strength(1-side)===5&&!t.empty&&!this.team(1-side).empty?(t.quick?.puck==='dump'?'dump':t.entryPlan):'balanced';
  const py=Math.abs(y-15),slot=x>44&&py<7.6,age=(s.liveTicks-s.cycleSince)*STEP;
  const goal=xy(side,NET,15),lane=this.lane(a,goal.x,goal.y,side);
  const trait=Object.hasOwn(PUCK_TRAITS,p.puckTrait)?PUCK_TRAITS[p.puckTrait]:null;
  const task=s.taskVersion===1&&this.strength(side)===5&&this.strength(1-side)===5&&!t.empty&&!this.team(1-side).empty?matchTasks[p.matchTask]:null;
  const shotRate=s.calibrationVersion===1&&s.competition==='SHL'?.98:1;
  const commit=(SHOT_COMMIT+(s.competition==='HA'? .085:0))*shotRate*(trait?.shot??1)*(task?.shot??1);
  const positionValue=.05+(x-37)*.046-py*.031+(space-1)*.033;
  const value=clamp(positionValue+plan.shot,0,.84);
  // A new instruction changes which shot is attempted, not the physical
  // quality of the exact same position, pressure, release and skater.
  const quality=s.orderFairnessVersion===1&&t.quick?.shot!=='balanced'&&t.quick?.shot!=null
   ?clamp(positionValue+tactics[t.plan].shot,0,.84):value;
  // From a clean slot, shoot promptly. From the boards, look inside first.
  if(x>37.7&&((slot&&lane>.85&&this.rnd()<value*commit)||age>14&&this.rnd()<value*.7*commit)){
   const open=slot&&lane>1.10&&x>46&&space>1.55, target=xy(side,NET,15+(this.rnd()-.5)*(open?2.24:3.45));
   this.add(side,'attempts');this.credit(a.id,'attempts');if(open)this.add(side,'chances');this.fire(a,'shot',target,17+p.skill.shot*10,{quality:clamp(quality+(open?.15:0),.08,.94),danger:open});
   this.trackShot(a,s.puck.release);
   this.emit('shot',side,p.name+(open?' skjuter från slottet':' skjuter utifrån'),{player:a.id});return read?.delay;
  }
  if(entry==='dump'&&x>=30.25&&x<BLUE+1.1&&this.rnd()<(space<3.6?.66:.30)){
   this.add(side,'dumps');this.fire(a,'dump',xy(side,59,y<15?2:28),17,{icing:false});
   this.emit('dump',side,p.name+' följer direktivet och dumpar efter rödlinjen');return read?.delay;
  }
  const stretch=entry==='stretch'&&x<29;
  const opts=this.skaters(side).filter(b=>b!==a&&distance(a,b)>2&&distance(a,b)<(stretch?26:22)).map(b=>{
   const dx=attack(side,b.x)-x, yb=side===0?b.y:WIDTH-b.y, clear=this.lane(a,b.x,b.y,side);
   const targetSpace=Math.min(8,...rivals.map(q=>distance(q,b)));
   const illegal=x<BLUE&&x>27&&attack(side,b.x)>BLUE&&plan.risk<.7;
   // With a real lane, vision helps a player notice forward support.
   // Under pressure, judgment favors an available outlet over a covered target.
   const adjustment=read?(clear>.9?read.reading*clamp(dx*.021,-.20,.32):0)
     +read.judgment*(space<2.8?clamp((targetSpace-2)*.10,-.23,.23):0):0;
   const stretchLane=stretch&&dx>5&&clear>1.8?Math.min(.48,(dx-5)*.032):0;
   const safeSupport=entry==='carry'&&x>25&&x<BLUE&&Math.abs(dx)<9&&clear>1.2?.14:0;
   const centerOutlet=t.quick?.puck==='risk'&&clear>1&&dx>1?clamp((Math.abs(y-15)-Math.abs(yb-15))*.032,-.25,.25):0;
   return {b,score:illegal?-20:clear*.30+targetSpace*.15+dx*(.035+plan.risk*.045)+(x>37?(py-Math.abs(yb-15))*.085:0)+this.rnd()*.16+adjustment+stretchLane+safeSupport+centerOutlet};
  }).sort((a,b)=>b.score-a.score);
  const best=opts[0],pass=best&&best.score>(space<2.1?.74:1.50)&&this.rnd()<clamp(.44+(space<2?.36:0)+plan.risk*.22+(trait?.pass??0)+(task?.pass??0)+(x<25?(task?.breakout??0):0),0,1);
  if(pass){
   const b=best.b,v=11+p.skill.pass*5,lead=clamp(distance(a,b)/v,.12,.65);this.add(side,'passes');
   const target={x:b.x+b.vx*lead,y:b.y+b.vy*lead};
   if(read&&read.error>.001){
    const dx=target.x-a.x,dy=target.y-a.y,d=Math.hypot(dx,dy)||1;
    const scatter=(this.rnd()*2-1)*Math.max(0,read.error);
    target.x-=dy/d*scatter;target.y+=dx/d*scatter;
   }
   this.fire(a,'pass',target,v,{target:b.id});return read?.delay;
  }
  const clearing=x<21&&space<2.1,short=this.strength(side)<this.strength(1-side);
  if((x>28.5&&x<BLUE+1.5&&space<3.2&&this.rnd()<clamp(plan.dump+(trait?.dump??0)+(task?.dump??0)-(entry==='carry'&&space>1.5?.14:0),0,1))
    ||(clearing&&this.rnd()<(short?.52:.16))){
   this.add(side,'dumps');this.fire(a,'dump',xy(side,59, y<15?2:28),17,{icing:x<30&&this.strength(side)>=this.strength(1-side)});
   this.emit('dump',side,p.name+(clearing?' spelar ut pucken ur egen zon':' dumpar bakom backarna'));return read?.delay;
  }
  s.nextDecision=s.liveTicks+Math.round(11+this.rnd()*17);
  return read?read.delay+2:undefined;
 }
 freeze(keeper){
  const p=this.player(keeper);this.emit('freeze',keeper.side,p.name+' blockerar pucken');this.whistle('Blockering',keeper.side,attack(keeper.side,9),keeper.y);
 }
 shotSave(keeper,onTarget){
  const p=this.s.puck,side=p.side,quality=p.release.quality,original=p.release.from;
  this.shotOutcome(onTarget?'save':'wide');
  if(onTarget){this.add(side,'shots');this.add(keeper.side,'saves');this.credit(original,'shots');this.credit(keeper.id,'saves');}
  this.emit(onTarget?'save':'collect',keeper.side,this.player(keeper).name+(onTarget?' räddar':' tar hand om pucken utanför målramen'),{from:original});
  if(this.rnd()<.51-quality*.22){this.freeze(keeper);return;}
  Object.assign(p,{mode:'loose',owner:null,side:null,vx:dir(keeper.side)*(4+this.rnd()*2.2),vy:(this.rnd()-.5)*8,flightTicks:0,release:null});
  this.s.looseSince=this.s.liveTicks;this.emit('rebound',keeper.side,'Retur framför kassen');
 }
 icingRace(side,p){
  const lane=xy(side,58.4,clamp(p.y+p.vy*.10,.6,29.4));
  const nearest=skaters=>Math.min(Infinity,...skaters.map(a=>{
   const dx=lane.x-a.x,dy=lane.y-a.y,d=Math.hypot(dx,dy),toward=d>.01?(a.vx*dx+a.vy*dy)/d:0;
   const player=this.player(a),travel=speed(player)*(.63+player.energy*.0037);
   return d/Math.max(1.6,travel)+clamp((travel-toward)*.025,0,.32);
  }));
  // The model cannot infer a linesman's judgment; ties favor the defender.
  return nearest(this.skaters(side))+.20<nearest(this.skaters(1-side));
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
  if(s.delayedOffside!==null){
   const tagged=s.delayedOffside;
   if(attack(tagged,p.x)<BLUE||!this.skaters(tagged).some(a=>attack(tagged,a.x)>BLUE-.30)){
    s.delayedOffside=null;this.emit('tag-up',tagged,'Spelarna rensar zonen · spel vidare');
   }
  }
  const side=p.side,shot=p.mode==='shot',dump=p.mode==='dump',regroup=this.haRule();
  if(!regroup&&(s.haRegroup.exit!==null||s.haRegroup.advantage)){
   s.haRegroup.exit=null;s.haRegroup.advantage=null;
  }
  if(side!==null){
   const startX=attack(side,before.x),endX=attack(side,p.x);
   if(regroup&&(owner||p.mode==='pass'||dump)){
    const origin=!owner&&p.flightTicks===1&&p.release?attack(side,p.release.x):startX;
    if(origin>=BLUE&&endX<BLUE)s.haRegroup.exit=side;
    if(owner&&this.haCheckControl(owner,'carry'))return;
   }
   if(startX<BLUE&&endX>=BLUE){
    const from=p.owner||p.release?.from, early=this.skaters(side).some(a=>a.id!==from&&attack(side,a.x)>BLUE+.55);
    if(early){
     if(owner||shot){if(shot)this.shotOutcome('offside');this.offside(side);return;}
     s.delayedOffside=side;this.emit('delayed-offside',side,'Avvaktande offside · spelarna måste ur zonen');
    }else this.add(side,'entries');
   }
   if(dump&&p.release.icing&&startX<NET&&endX>=NET){
    if(this.icingRace(side,p)){
     p.release.icing=false;this.emit('icing-waved',side,'Ingen icing · anfallaren bedöms hinna först');
    }else{
     this.add(side,'icing');this.emit('icing',side,'Icing · laget får inte byta');this.whistle('Icing',side,attack(side,9),p.y);return;
    }
   }
   if(shot){
    const keeper=s.actors.find(a=>a.role==='G'&&a.side!==side);
    const near=distance(p,goalPoint(side))<4.2;
    let screened=false;
   if(s.competition&&keeper&&near&&Math.abs(p.vx)>1&&this.situation(side)==='pp'){
    screened=this.skaters(side).some(a=>{
     const dx=attack(side,keeper.x)-attack(side,a.x);
     return dx>.35&&dx<2.8&&Math.abs(a.y-(p.y+p.vy*(a.x-p.x)/p.vx))<.70;
    });
   }
   const extraReach=s.calibrationVersion===1&&(s.competition==='SHL'||s.competition==='HA')&&this.situation(side)!=='pp'?.037:0;
   if(keeper&&near&&distance(p,keeper)<KEEPER_REACH+extraReach+this.player(keeper).skill.save*.42-p.release.quality*.34&&this.rnd()<KEEPER_CONTACT-(screened?.07:0)){
     const progress=endX-startX;
     const onTarget=progress>0&&startX<NET&&Math.abs(before.y+(p.y-before.y)*(NET-startX)/progress-15)<GOAL_HALF;
     this.shotSave(keeper,onTarget);return;
    }
    if(startX<NET&&endX>=NET){
     const fraction=(NET-startX)/(endX-startX),atY=before.y+(p.y-before.y)*fraction,offset=Math.abs(atY-15);
     if(offset<GOAL_HALF){
      this.shotOutcome('goal');this.add(side,'goals');this.add(side,'shots');
      const other=this.team(1-side),minor=other.penalties.find(k=>k.left>0);
      if(s.delayedPenalty?.side===1-side&&!minor){s.delayedPenalty=null;this.emit('penalty-cancelled',1-side,'Avvaktande tvåa faller efter mål');}
      if(this.skaters(side).filter(a=>a.role!=='X').length>this.skaters(1-side).filter(a=>a.role!=='X').length&&minor){this.add(side,'ppGoals');other.penalties=other.penalties.filter(k=>k!==minor);}
      const scorer=this.actor(p.release.from);
      this.emit('goal',side,'MÅL · '+(scorer?this.player(scorer).name:'Målskytt'),{from:p.release.from,...this.goalCredits(side,p.release.from,keeper)});
      if(s.period>3){this.enforceDelayed();this.finish('OT',side);}else this.whistle('Mål',side,30,15);
      return;
     }
     if(offset<GOAL_HALF+.16){this.shotOutcome('post');this.add(side,'posts');this.emit('post',side,'Träff i stolpen');p.vx*=-.42;p.vy*=.75;p.mode='loose';p.side=null;s.looseSince=s.liveTicks;}
    }
    if(!near&&p.flightTicks>3){
     const block=this.skaters(1-side).find(a=>distance(a,p)<.21);
     if(block&&this.rnd()<.50){this.shotOutcome('block');p.mode='loose';p.vx*=-.12;p.vy=(this.rnd()-.5)*6;p.side=null;s.looseSince=s.liveTicks;return;}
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
   const canCollect=a=>a.role!=='G'&&(p.flightTicks>8||a.id!==p.release?.from);
   // Preserve the usual catch/pick-up at the tick's end. For a hard
   // pass that has outrun the endpoint check, look for a clear fly-through
   // of a stationary stick lane, rather than enlarging all pickup circles.
   let candidate=s.actors.filter(a=>canCollect(a)&&distance(a,p)<radius).sort((a,b)=>distance(a,p)-distance(b,p))[0];
   let intercept=Infinity;
   if(!candidate&&s.puckPhysicsVersion===1&&p.mode==='pass'&&velocity>=13.5){
    const sweepRadius=radius*.98;
    for(const a of s.actors){
     if(!canCollect(a)||distance(a,before)<=sweepRadius||distance(a,p)<=sweepRadius)continue;
     const t=contactFraction(before,p,a,sweepRadius);
     if(t<intercept){candidate=a;intercept=t;}
    }
   }
   if(candidate){
    const clean=p.mode!=='pass'||candidate.id===p.target||velocity<12.5;
    if(clean||this.rnd()<this.player(candidate).skill.pass*.42){
     if(intercept<1){p.x=before.x+(p.x-before.x)*intercept;p.y=before.y+(p.y-before.y)*intercept;}
     this.recordControl(candidate,'pickup');
    }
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
  const bp=this.player(b),ap=this.player(a),t=this.team(b.side),plan=coachPlan(t);
  const risk=(.005+plan.physical*.013)*(1.08-bp.skill.discipline*.46);
  if(!s.delayedPenalty&&t.penalties.length<2&&this.rnd()<risk){
   s.delayedPenalty={id:b.id,side:b.side,name:bp.name};
   this.emit('delayed-penalty',b.side,'Avvaktande utvisning på '+bp.name);return;
  }
  if(this.rnd()<clamp(.19+(bp.skill.check-ap.skill.skate)*.29+(.8-ap.energy*.008)*.16,.11,.39))this.recordControl(b,'duel');
 }
 enableReplay(){
  if(this.s.replay||this.s.liveTicks)return false;
  const players=this.s.teams.flatMap(t=>t.players.map(p=>({id:p.id,name:p.name,number:p.number,side:t.side})));
  this.s.replay={version:1,players,ring:[],clips:[],iceCells:Array(30).fill(0)};return true;
 }
 recordReplayTick(beforeEvents,beforeShots,beforeLive){
  const s=this.s,r=s.replay;
  if(s.liveTicks>beforeLive&&s.liveTicks%20===0){const x=clamp(Math.floor(s.puck.x/10),0,5),y=clamp(Math.floor(s.puck.y/6),0,4);r.iceCells[y*6+x]++;}
  const goal=s.eventSeq>beforeEvents?s.events.findLast(e=>e.id>beforeEvents&&e.type==='goal'):null;
  const q=s.shotLog.length>beforeShots?s.shotLog.at(-1):null;
  const chance=q&&(q.dangerous||q.xg>=.16);
  if(s.tick%replaySampleTicks!==0&&!goal&&!chance)return;
  const frame=replayFrame(s,r.players.map(p=>p.id));
  r.ring.push({tick:s.tick,frame});
  if(r.ring.length>replayHistory+4)r.ring.shift();
  if(s.tick%replaySampleTicks===0||goal){
   for(const c of r.clips)if(c.end>=s.tick&&c.tick<s.tick)c.frames.push({tick:s.tick,frame});
  }
  if(goal||chance){
   const existing=goal?r.clips.findLast(c=>c.kind==='chance'&&c.period===s.period&&c.shotIndex===s.shotLog.length-1&&s.shotLog.at(-1)?.outcome==='goal'&&s.tick-c.tick<=32):null;
   if(existing){existing.kind='goal';existing.label=goal.text;existing.end=s.tick+24;}
   else {
    r.clips.push({kind:goal?'goal':'chance',period:s.period,time:s.elapsed*STEP,tick:s.tick,end:s.tick+36,
     label:goal?.text??q.name+' · Farligt avslut',shotIndex:s.shotLog.length-1,frames:r.ring.filter(f=>s.tick-f.tick<=100)});
    if(r.clips.length>replayClipCount){const firstChance=r.clips.findIndex((c,i)=>i<r.clips.length-1&&c.kind==='chance');r.clips.splice(firstChance===-1?0:firstChance,1);}
   }
  }
 }
 one(){
  const s=this.s;
  if(!s.replay)return this.simulationTick();
  const beforeEvents=s.eventSeq,beforeShots=s.shotLog.length,beforeLive=s.liveTicks,tick=s.tick;
  const more=this.simulationTick();
  if(s.tick>tick)this.recordReplayTick(beforeEvents,beforeShots,beforeLive);
  return more;
 }
 simulationTick(){
  const s=this.s;if(s.phase==='finished'||s.phase==='intermission')return false;s.tick++;
  if(s.phase==='faceoff'){this.advanceFaceoff();return true;}
  if(s.phase==='shootout'){this.advanceShootout();return true;}
  s.liveTicks++;s.elapsed++;
  for(const t of s.teams){
   const expired=t.penalties.slice(0,2).filter(p=>--p.left<=0);
   if(expired.length){
    t.penalties=t.penalties.filter(p=>p.left>0);
    for(const k of expired){
     const index=t.players.findIndex(p=>p.id===k.id),v=t.players[index];
     if(v&&this.eligible(v)&&(this.skaters(t.side).length<this.strength(t.side)||(shortOvertime(s)&&s.period===4&&this.skaters(t.side).length<5))&&!this.actor(k.id))s.actors.push({id:v.id,index,side:t.side,role:v.role,...xy(t.side,30,2.4),vx:0,vy:0});
    }
    if(t.hasLimits||t.hasHealth){
     const n=this.strength(t.side),skaters=()=>this.skaters(t.side).filter(a=>a.role!=='X'),kind=this.specialKind(t.side);
     for(const a of this.unitRows(t.side,kind,kind?t.specialState.unit[kind]:t.unit)){
      if(skaters().length>=n)break;
      if(!this.actor(a.id))s.actors.push({...a,side:t.side,...bench(t.side),vx:0,vy:0});
     }
    }
    this.emit('penalty-end',t.side,'Utvisningen är avtjänad');
   }
  }
  const situations=[this.situation(0),this.situation(1)];
  for(const t of s.teams){
   const key=situations[t.side];s.strengthTicks[t.side][key]++;
   if(t.specialState.kind===key)t.specialState.seconds+=STEP;
  }
  this.setGoalies();
  const five=situations[0]==='even'&&s.actors.length===12&&!s.teams[0].empty&&!s.teams[1].empty;
  const limited=[],exposed=s.teams.some(t=>t.hasHealth)?s.actors.slice():null;
  for(const a of s.actors){
   this.credit(a.id,'iceTicks');
   const p=this.player(a);
   if(five&&a.role==='C'&&(p.units?.length>1?p.units.includes(2)&&s.teams[a.side].unit===2:p.unit===2))this.credit(a.id,'c3Ticks');
   if(p.limitTicks!=null&&s.playerStats[p.id].iceTicks===p.limitTicks)limited.push(a);
   if(['pp','pk'].includes(situations[a.side]))this.credit(a.id,situations[a.side]+'Ticks');
  }
  this.setChanges();this.move();this.advancePuck();
  const advantage=s.haRegroup.advantage;
  if(s.phase==='ice'&&advantage&&s.liveTicks>=advantage.until)this.haRegroupWhistle(advantage.side);
  let a=this.actor(s.puck.owner);
  if(a&&s.phase==='ice'){this.add(a.side,'timeWithPuck',STEP);this.contact(a);}
  a=this.actor(s.puck.owner);
  if(a&&s.phase==='ice'&&s.liveTicks>=s.nextDecision){const delay=this.decision(a)??0;s.nextDecision=s.liveTicks+Math.max(7,9+Math.round(this.rnd()*14)+delay);}
  if(s.phase==='ice')this.finishChanges();
  if(limited.length&&s.phase!=='finished'){
   for(const out of limited){
    const p=this.player(out);
    this.emit('medical-limit',out.side,p.name+' har nått sin istidsgräns och spelar inte mer',{playerId:p.rosterId??p.id,seconds:p.limitTicks*STEP,role:out.role});
   }
   if(s.phase==='ice'&&s.elapsed<s.periodTicks)this.whistle('Medicinskt byte',limited[0].side,s.puck.x,s.puck.y);
  }
  if(exposed)this.rollInjury(exposed);
  if(s.phase!=='finished'&&s.elapsed>=s.periodTicks)this.closePeriod();
  return true;
 }
 step(n=1){if(!Number.isInteger(n)||n<0||n>250000)throw RangeError('Ogiltiga steg');for(let i=0;i<n;i++)if(!this.one())break;return this.s;}
}
function coachPlanPulse(s,side,windowSeconds=120,eventId=null){
 const rows=(s.timeline||[]).filter(e=>e.type==='coach-plan'&&Number.isFinite(e.liveAt));
 const e=eventId===null?rows.findLast(x=>x.side===side):rows.find(x=>x.id===eventId&&x.side===side);
 if(!e)return null;
 const start=e.liveAt-windowSeconds,end=e.liveAt+windowSeconds,now=s.liveTicks*STEP;
 const count=(a,b)=>{
  const pair=[0,0];let special=0;
  for(const q of s.shotLog||[])if(q.time>=a&&q.time<b&&['goal','save'].includes(q.outcome)){
   pair[q.side===side?0:1]++;
   if(q.situation==='pp'||q.situation==='pk')special++;
  }
  return {pair,special};
 };
 const invalidBefore=rows.some(x=>x.id<e.id&&x.liveAt>start)||(Number.isFinite(s.coachPlanFloor)&&s.coachPlanFloor>start);
 const invalidAfter=rows.some(x=>x.id>e.id&&x.liveAt<end);
 const beforeData=start>=0&&!invalidBefore?count(start,e.liveAt):null;
 const afterData=!invalidAfter&&s.liveTicks>=Math.round(end/STEP)?count(e.liveAt,end):null;
 return {e,before:beforeData?.pair??null,after:afterData?.pair??null,beforeSpecial:beforeData?.special??null,
  afterSpecial:afterData?.special??null,beforeReason:start<0?'short':invalidBefore?'change':null,
  afterReason:invalidAfter?'change':afterData?null:s.phase==='finished'?'ended':'waiting',
  elapsed:Math.min(windowSeconds,Math.max(0,now-e.liveAt))};
}
function goalPoint(side){return xy(side,NET,15);}
return {Match,STEP,LENGTH,WIDTH,BLUE,NET,GOAL_HALF,tactics,INJURY_PROFILES,coachPlanPulse,puckDecisionProfile,entryPlans,zonePlans,shotExpectation,faceoffDots,specialPlans,matchTasks,phaseRoles,phaseRolesOf,spatialMatchupOf,quickOrders,benchTalks,decodeReplayFrame};
});
