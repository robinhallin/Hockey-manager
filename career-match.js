"use strict";
// Career adapter. The shared fixed-step simulation alone decides what happens on the ice.
// Legacy unfinished saves retain their engine; every newly created fixture uses this adapter.
function studioActive(){return Boolean(state.live?.broadcast);}
let studioRosterCache=null;
const studioChemistryCache=new WeakMap();
function studioPlayer(side,id){
 if(studioRosterCache?.match!==state.live)studioRosterCache={match:state.live,maps:[managerRoster(),state.clubRosters[state.live.opponent]||[]].map(ps=>new Map(ps.map(p=>[String(p.id),p])))};
 return studioRosterCache.maps[side].get(String(id));
}
function studioPlayers(side,goalies=true){
 const e=studioEngine();return (e?.accountingActors||e?.actors||[]).filter(a=>a.side===side&&(goalies||a.role!=='G')).map(a=>studioPlayer(side,a.player.id)).filter(Boolean);
}
function studioEffort(side,id){const e=studioEngine(),a=(e.accountingActors||e.actors).find(a=>a.side===(side==='own'?0:1)&&samePlayerId(a.player.id,id));return a&&a.role!=='G'?.8+Math.min(.5,Math.hypot(a.vx,a.vy)/10):1;}
function studioKeeper(side){const a=(studioEngine()?.accountingActors||studioEngine()?.actors||[]).find(a=>a.side===side&&a.role==='G');return a?studioPlayer(side,a.player.id):null;}
// The same task that affects this actor's attributes is recorded for their ice time.
function studioActorTask(e,a){
 const group=['LD','RD'].includes(a.role)?'defense':'forwards',unit=group==='defense'?e.teams[a.side].pair:e.teams[a.side].line;
 const slot=group==='defense'?unit*2+(a.role==='RD'?1:0):unit*3+({LW:0,C:1,RW:2}[a.role]??0);
 return playerTask(group,slot);
}
function studioTaskAssignments(e){
 const actors=e.accountingActors||e.actors,skaters=side=>actors.filter(a=>a.side===side&&a.role!=='G');
 if(e.hasPowerPlay(0)||e.isShortHanded(0)||[0,1].some(side=>skaters(side).length!==5||!actors.some(a=>a.side===side&&a.role==='G')))return {};
 return Object.fromEntries(skaters(0).map(a=>[String(a.player.id),studioActorTask(e,a)]));
}
// Resolve the complete formation that is actually on the ice. During a partial
// change neither the outgoing nor the intended incoming line owns that exposure.
function studioFormationIndex(e,side,kind='forward'){
 const roles=kind==='forward'?['LW','C','RW']:['LD','RD'],size=roles.length;
 const ids=(e.accountingActors||e.actors).filter(a=>a.side===side&&roles.includes(a.role)).map(a=>String(a.player.id));
 const plan=e.teams[side].plan?.[kind==='forward'?'forwards':'defense']||[];
 if(ids.length!==size)return -1;
 for(let i=0;i<(kind==='forward'?4:3);i++){const unit=plan.slice(i*size,(i+1)*size).map(String);if(unit.length===size&&unit.every(id=>ids.includes(id)))return i;}
 return -1;
}
class CareerBroadcastMatch extends StudioHockey.Match {
 shiftTime(a){return state.live?.energy?.players?.[String(a.player.id)]?.shift??super.shiftTime(a);}
 // Career energy is authoritative. The lab's periodically synchronized player
 // copy can differ on resume and must not affect speed or the recorded pose.
 energyLevel(a){const p=studioPlayer(a.side,a.player.id);return p?matchEnergy(p):super.energyLevel(a);}
 unit(side,line=this.teams[side].line,pair=this.teams[side].pair){
  const t=this.teams[side],p=t.plan||{},short=this.isShortHanded(side),pp=this.hasPowerPlay(side);
  const eligible=x=>x.pos!=='MV'&&x.available!==false&&!this.penaltyList().some(p=>p.side===side&&samePlayerId(x.id,p.playerId));
  const pool=t.players.filter(eligible),find=id=>pool.find(x=>samePlayerId(x.id,id));
  const special=(t.specialIndex??line%2)+1;
  let ids=pp?p['pp'+special]:short?p['pk'+special]:null;
  if(!ids)ids=[...(p.forwards||[]).slice(line*3,line*3+3),...(p.defense||[]).slice(pair*2,pair*2+2)];
  let players=[...new Map([...ids.map(find).filter(Boolean),...pool].map(x=>[String(x.id),x])).values()];
  const count=this.strength(side);
  // Respect the rink editor's PP/PK slot order. Normal units keep center and defense roles.
  let roles=pp?['LD','LW','RW','RD','C']:short?['LD','RD','LW','RW']:['LW','C','RW','LD','RD'];
  if(side===1&&(pp||short)){
   const used=new Set();
   players=roles.map((role,i)=>{
    const candidates=pool.filter(p=>!used.has(String(p.id))).map(player=>({player,real:studioPlayer(side,player.id)}));
    const natural=candidates.filter(x=>x.real&&positionFit(x.real,role)>=.9);
    const ranked=(natural.length?natural:candidates).sort((a,b)=>
     (aiUnitScore(b.real,role,pp?'pp':'pk')+(samePlayerId(b.player.id,ids[i])?2:0))-
     (aiUnitScore(a.real,role,pp?'pp':'pk')+(samePlayerId(a.player.id,ids[i])?2:0)));
    const p=ranked[0]?.player;if(p)used.add(String(p.id));return p;
   }).filter(Boolean);
  }
  if(this.threeOnThree){
   if(!pp&&!short){const f=players.filter(x=>x.pos!=='B'),d=players.filter(x=>x.pos==='B');players=[...f.slice(0,2),...d.slice(0,2),...players];players=[...new Map(players.map(x=>[String(x.id),x])).values()];}
   roles=pp?['LD','LW','RW','C','RD']:short?['LD','RD','LW']:['LW','C','LD','RD','RW'];
  }else if(!pp&&!short){
   // The three forward and two defensive slots are the coach's actual roles.
   // Preserve order, including deliberately unfamiliar positions.
   if(count<5){players=[players[0],players[1],players[3],players[4]].filter(Boolean);roles=['LW','C','LD','RD'];}
  }

  let rows=players.slice(0,count).map((player,i)=>({role:roles[i],player}));
  if(t.pulled){const extra=pool.find(x=>!rows.some(r=>r.player===x));if(extra)rows.push({role:'X',player:extra});}
  return rows;
 }
 installUnit(side){
  super.installUnit(side);studioChemistryCache.delete(this);
  if(this.teams[side].pulled)this.actors=this.actors.filter(a=>a.side!==side||a.role!=='G');
 }
 nextUnit(side){
  const t=this.teams[side],seq=t.rotation||[0,1,2,3];
  if(t.nextLine!=null||t.nextPair!=null||t.nextSpecial!=null){
   if(t.nextLine!=null)t.line=t.nextLine;if(t.nextPair!=null)t.pair=t.nextPair;if(t.nextSpecial!=null)t.specialIndex=t.nextSpecial;
  }else{
   t.rotationIndex=(t.rotationIndex||0)+1;
   const energy=ids=>{const ps=(ids||[]).map(id=>studioPlayer(side,id)).filter(Boolean);return ps.length?ps.reduce((n,p)=>n+matchEnergy(p),0)/ps.length:0;};
   const lineEnergy=i=>energy((t.plan?.forwards||[]).slice(i*3,i*3+3));
   let preferred=seq[t.rotationIndex%seq.length];
   const matchup=t.matchup,opposing=studioFormationIndex(this,1-side);
   t.matchupReason='Följer kedjerotationen.';
   if(side===0&&!this.isShortHanded(side)&&!this.hasPowerPlay(side)&&!this.threeOnThree){
    const plan=state.tacticalPlan||{},defensive=this.phase==='faceoff'&&StudioHockey.progress(side,this.restartSpot?.x??30)<22,offensive=this.phase==='faceoff'&&StudioHockey.progress(side,this.restartSpot?.x??30)>38,icingOpponent=this.icingHold===1-side;
    const situational=icingOpponent?plan.tiredOpponentLine:defensive?plan.defensiveFaceoffLine:offensive?plan.offensiveFaceoffLine:null;
    if(['0','1','2','3'].includes(situational)&&lineEnergy(Number(situational))>=60){preferred=Number(situational);t.matchupReason=icingOpponent?`Utnyttjar deras icing med kedja ${preferred+1}.`:defensive?`Defensiv tekning: kedja ${preferred+1}.`:`Offensiv tekning: kedja ${preferred+1}.`;}
   }
   if(matchup&&!this.isShortHanded(side)&&!this.hasPowerPlay(side)&&!this.threeOnThree){
    const ids=(t.plan?.forwards||[]).slice(matchup.line*3,matchup.line*3+3),players=ids.map(id=>t.players.find(p=>samePlayerId(p.id,id)));
    const ready=ids.length===3&&players.every(p=>p&&p.available!==false)&&lineEnergy(matchup.line)>=65;
    const prolonged=this.skaters(side).some(a=>ids.some(id=>samePlayerId(a.player.id,id))&&this.shiftTime(a)>=(t.shiftLimit||43));
    if(opposing===matchup.target&&ready&&!prolonged){preferred=matchup.line;t.matchupReason=`Matchar kedja ${matchup.line+1} mot kedja ${matchup.target+1}.`;}
    else t.matchupReason=opposing!==matchup.target?'Inväntar motståndarkedjan; följer rotationen.':!ready?'Matchningskedjan behöver återhämtning eller saknar spelare.':'Matchningskedjan har redan gjort sitt byte; rotationen avlastar.';
   }
   t.line=lineEnergy(preferred)>=50?preferred:[...new Set(seq)].sort((a,b)=>lineEnergy(b)-lineEnergy(a))[0];
   const pair=(t.pair+1)%3,pairEnergy=i=>energy((t.plan?.defense||[]).slice(i*2,i*2+2));
   t.pair=pairEnergy(pair)>=50?pair:[0,1,2].sort((a,b)=>pairEnergy(b)-pairEnergy(a))[0];
   const special=t.rotationIndex%2,key=this.isShortHanded(side)?'pk':'pp';
   t.specialIndex=energy(t.plan?.[key+(special+1)])>=50?special:energy(t.plan?.[key+'1'])>=energy(t.plan?.[key+'2'])?0:1;
  }
  t.nextLine=null;t.nextPair=null;t.nextSpecial=null;
 }
 attribute(a,key){
  if(!a)return 10;const p=studioPlayer(a.side,a.player.id),energy=p?matchEnergy(p):a.player.energy;
  const fit=p?readinessFit(p,a.role||'X',Boolean(this.penalty)):1;
  let chemistry=50,extra=0,fitFactor=1;
  if(CHEMISTRY_ATTRIBUTES.has(key)){
   let cache=studioChemistryCache.get(this);
   if(!cache||cache.tick!==this.tick){
    const signature=this.actors.map(x=>x.side+':'+x.role+':'+x.player.id).join('|');
    if(!cache||cache.signature!==signature){
     const values=[0,1].map(side=>{
      const rows=this.actors.filter(x=>x.side===side&&x.role!=='G'),club=side===0?managerClub():state.live.opponent;
      return ['forward','defense'].map(group=>{const ids=rows.filter(x=>(['LD','RD'].includes(x.role)?'defense':'forward')===group).map(x=>x.player.id);return {chemistry:lineChemistry(ids,club).value,fit:lineTacticalFit(ids,group==='forward'?'forwards':'defense',club)};});
     });cache={signature,values};
    }
    cache.tick=this.tick;studioChemistryCache.set(this,cache);
   }
   if(a.role!=='G'){const group=['LD','RD'].includes(a.role)?1:0,row=cache.values[a.side][group];chemistry=row.chemistry;fitFactor=tacticalFitFactor(row.fit,key,group?'defense':'forwards');}
  }
  const physicality=a.side===0?state.tacticalPlan.physicality:state.live.aiTeam?.physicality;
  if(key==='discipline')extra+=physicality==='hard'?-4:physicality==='safe'?3:0;
  if(a.side===0&&key==='discipline')extra+=clubPriorityValue('discipline',0);
  if(key==='checking')extra+=physicality==='hard'?1:physicality==='safe'?-.6:0;
  if(a.side===0&&['passing','vision','positioning','faceoffs'].includes(key))extra+=(this.teamBonus||0)/4;
  if(p&&['decisions','composure','vision','positioning','passing'].includes(key))extra+=(a.side===0?matchFeedbackBonus([p]):0)*.15;
  let taskFactor=1;
   if(a.side===0&&a.role!=='G'&&!this.hasPowerPlay(a.side)&&!this.isShortHanded(a.side)){
    const task=studioActorTask(this,a);
    taskFactor=playerTaskFactor(task,key);
   }
   const collective=Math.max(.88,Math.min(1.12,fitFactor*taskFactor));
   return readinessAttribute(a.player.attributes[key]||10,key,energy,fit,chemistry,p?.morale??70,extra)*collective;
 }
 goalieTarget(side,puck=this.puck){
  const target=super.goalieTarget(side,puck);if(side!==0)return target;
  const instruction=GOALIE_INSTRUCTIONS[goalieInstruction()]||GOALIE_INSTRUCTIONS.balanced,sign=side===0?1:-1;
  target.x=Math.max(1,Math.min(59,target.x+instruction.depth*sign));return target;
 }
 reboundModel(goalie,context={}){
  const model=super.reboundModel(goalie,context);if(goalie?.side!==0)return model;
  const instruction=GOALIE_INSTRUCTIONS[goalieInstruction()]||GOALIE_INSTRUCTIONS.balanced;
  model.freeze=Math.max(.2,Math.min(.94,model.freeze+instruction.rebound));model.safe=Math.max(.15,Math.min(.9,model.safe+instruction.rebound*.35));return model;
 }
 attackTargets(side){
  super.attackTargets(side);const t=this.teams[side];
  if(this.hasPowerPlay(side)&&t.tactics.pp==='overload'&&this.phase==='attack'){
   const slots={LD:[42,15],LW:[47,6],RW:[51,9],RD:[48,24],C:[55,13]};
   for(const a of this.skaters(side)){const slot=slots[a.role]||[52,21];this.assign(a,{x:StudioHockey.progress(side,slot[0]),y:slot[1]},'Överbelastar ena sidan och söker korta passningar');}
  }
  if(this.penalty||this.phase!=='attack')return;
  for(const a of this.skaters(side))if(a.role.endsWith('D')&&a.id!==this.carrier){
   const delta=t.posture==='defense'?-2:t.posture==='attack'?1:0;a.target.x+=side===0?delta:-delta;
  }
 }
 defenseTargets(side){
  super.defenseTargets(side);
 }
 decide(){
  // Tempo changes the interval between hockey decisions, never the display clock.
  super.decide();const t=this.teams[this.owner];this.decision*=t.tempo==='high'?.88:t.tempo==='low'?1.12:1;
 }
 penaltyList(){
  // Migrate the previous single-penalty save format, retaining its remaining time.
  if(!this.penalties)this.penalties=this.penalty?[this.penalty]:[];
  return this.penalties;
 }
 penaltyCount(side){return StudioHockey.penaltyCount(this.penaltyList().filter(p=>p.side===side));}
 isShortHanded(side){return this.penaltyCount(side)>this.penaltyCount(1-side);}
 hasPowerPlay(side){return this.isShortHanded(1-side);}
 canGivePenalty(side){return this.skaters(side).length>0;}
 strength(side){
  const base=StudioHockey.strengthState(this.penaltyList(),this.threeOnThree)[side];
  return this.threeOnThree?Math.max(base,this.otCounts?.[side]||0):base;
 }
 syncPenalty(){this.penalty=this.penaltyList().find(p=>p.affectsStrength!==false)||null;}
 opportunityState(){return {power:[0,1].map(side=>this.hasPowerPlay(side)),active:[0,1].map(side=>StudioHockey.activePenalties(this.penaltyList(),side))};}
 recordOpportunities(before){
  for(const side of [0,1])if(this.hasPowerPlay(side)){
   const added=StudioHockey.activePenalties(this.penaltyList(),1-side).filter(p=>!before.active[1-side].includes(p)).length;
   for(let i=0;i<(added||(!before.power[side]?1:0));i++)studioRecordPowerplay(this,side);
  }
 }
 tickPenalties(dt){
  const before=this.opportunityState();
  const active=[...this.penaltyList().filter(p=>p.affectsStrength===false),...[0,1].flatMap(side=>StudioHockey.activePenalties(this.penaltyList(),side))];
  for(const p of active)p.remaining-=dt;
  for(const p of active)if(p.remaining<=1e-7)this.endPenalty(false,p,false);
  this.recordOpportunities(before);
 }
 goalPenalty(side){
  if(!this.hasPowerPlay(side))return;
  const first=StudioHockey.activePenalties(this.penaltyList(),1-side).filter(p=>p.releasable!==false).sort((a,b)=>a.remaining-b.remaining)[0];
  if(first)this.endPenalty(true,first);
 }
 givePenalty(side,reference,kind=null){
  const offender=StudioHockey.penaltyOffender(this,side,reference);if(!offender)return false;
  const types=['hakning','tripping','fasthållning','interference','slashing'];
  if(!types.includes(kind))kind=types[Math.floor(this.random()*types.length)];
  return this.addPenalty(side,{playerId:offender.player.id},'minor',kind);
 }
 addPenalty(side,reference,type,kind,label=kind){
  const offender=StudioHockey.penaltyOffender(this,side,reference);
  if(!offender||this.penaltyList().some(p=>p.side===side&&samePlayerId(p.playerId,offender.player.id)))return false;
  const p=StudioHockey.penaltyRecord(this,offender,type,kind,label);if(!p)return false;
  const before=this.opportunityState();this.penaltySequence=p.sequence;
  this.penaltyList().push(p);this.syncPenalty();this.otCounts=null;
  for(const i of [0,1])this.installUnit(i);
  this.stop('penalty',p.name+' utvisas '+p.minutes+' minuter för '+p.label+'.',{x:side===0?13:47,y:9});
  this.events.at(-1).penaltyDetails=StudioHockey.penaltyDetails(p);
  studioRecordPenalty(this,p);
  this.recordOpportunities(before);
  return p;
 }
 endPenalty(stopped=false,penalty=this.penaltyList()[0],countOpportunity=true){
  if(!penalty||!this.penaltyList().includes(penalty))return;const side=penalty.side,offender=penalty.playerId;
  const before=this.opportunityState();
  const previous=[0,1].map(i=>this.strength(i));
  this.penalties=this.penaltyList().filter(p=>p!==penalty);this.syncPenalty();
  if(countOpportunity)this.recordOpportunities(before);
  if(stopped){this.otExpanded=false;this.otCounts=null;for(const i of [0,1])this.installUnit(i);return;}
  if(this.threeOnThree&&penalty.affectsStrength!==false){this.otExpanded=true;this.otCounts=previous.map((n,i)=>Math.min(5,n+(i===side?1:0)));}
  // A queued third penalty starts now; that team must remain three skaters strong.
  const desired=this.strength(side)+(this.teams[side].pulled?1:0);
  const player=this.teams[side].players.find(p=>samePlayerId(p.id,offender)&&p.available!==false);
  const role=['LW','C','RW','LD','RD','X'].find(r=>!this.skaters(side).some(a=>a.role===r));
  if(this.skaters(side).length<desired&&player&&role){const actor=this.makeActor(side,{role,player},{x:30,y:29});actor.status='returning';this.actors.push(actor);}
  this.say('penalty-end',penalty.name+' har avtjänat sin utvisning.',side,true);
 }
 changeAtStoppage(){
  if(this.otExpanded){this.otExpanded=false;this.otCounts=null;for(const side of [0,1])this.installUnit(side);}
  const home=matchVenue().ownHome?0:1;
  // The visiting bench declares first; only then can the home bench respond.
  for(const side of [1-home,home]){
   const t=this.teams[side];
   if(this.icingHold===side)continue;
   // The coach's rotation target applies at whistles as well as in open play.
   // Icing locks and a coach's queued change still take precedence.
   const due=t.shift>=(t.shiftLimit||45);
   if(t.requested||due||t.change||t.changeQueue.length||t.needsSetup){
    if(t.requested&&!t.change&&!t.changeQueue.length)this.nextUnit(side);
    else if(due&&!t.needsSetup&&!t.change&&!t.changeQueue.length)this.nextUnit(side);
    this.installUnit(side);t.needsSetup=false;
   }
  }
 }
 resolveFlight(dt,startWall=this.wall-dt){
  const f=this.flight,landing=f?.kind==='shot';
  const actors=landing?this.actors.slice():null,penalty=landing?this.penaltyList().map(p=>({...p})):null,shots=this.shots.length;
  super.resolveFlight(dt,startWall);
  if(landing&&this.shots.length>shots){
   this.accountingActors=actors;studioRecordShot(this,f.shot,penalty);delete this.accountingActors;
  }
 }
 toJSON(){
  const data={...this,history:[],shotLeadIn:this.flight?.kind==='shot'||this.actor(this.carrier)?.shotPreparation?this.history.filter(f=>this.wall-f.wall<14):undefined,accountingActors:undefined};
  // Runtime interpolation is reproducible. Keep the last actual replay, not every frame.
  data.teams=this.teams.map(t=>({...t,forwards:t.forwards.map(p=>p.id),defense:t.defense.map(p=>p.id),goalie:t.goalie.id,
   change:t.change?{...t.change,row:{...t.change.row,player:t.change.row.player.id}}:null,
   changeQueue:t.changeQueue.map(r=>({...r,player:r.player.id}))}));
  data.actors=this.actors.map(a=>({...a,player:a.player.id}));return data;
 }
}
// Older saves can carry a player object, or only the stable side-prefixed actor ID.
function studioRestoreSavedParticipants(e){
 const missing=()=>Object.assign(new Error('En sparad matchspelare kunde inte identifieras.'),{code:'HM_MATCH_PLAYER_MISSING'});
 if(!Array.isArray(e.teams)||e.teams.length!==2||!Array.isArray(e.actors))throw missing();
 const plans=e.teams.map((team,side)=>{
  if(!Array.isArray(team?.players))throw missing();
  const players=team.players.slice();
  const resolve=(ref,actorKey=null)=>{
   const actorId=typeof actorKey==='string'&&actorKey.startsWith(side+':')?actorKey.slice(2):null;
   const ids=[typeof ref==='object'?ref?.id:ref,actorId].filter(id=>id!==null&&id!==undefined&&id!=='');
   // Prefer exact IDs before aliases, so a saved match keeps its own participants.
   for(const id of ids){
    const player=players.find(p=>p&&String(p.id)===String(id))||players.find(p=>p&&samePlayerId(p.id,id));
    if(player)return player;
   }
   for(const id of ids){
    const embedded=ref&&typeof ref==='object'&&String(ref.id)===String(id)&&ref.name&&ref.attributes?ref:null;
    const real=studioPlayer(side,id);
    if(!embedded&&!real)continue;
    const identity=embedded||real;
    const player=embedded||{id,name:identity.name,pos:identity.pos,shoots:identity.shoots||identity.research?.shoots||null,height:identity.height||identity.research?.height||null,weight:identity.weight||identity.research?.weight||null,attributes:{...ensurePlayerAttributes(real)},energy:state.live.energy?.players?.[String(id)]?.level??100,ice:0};
    players.push(player);
    return player;
   }
   throw missing();
  };
  return {resolve,players,forwards:team.forwards.map(ref=>resolve(ref)),defense:team.defense.map(ref=>resolve(ref)),goalie:resolve(team.goalie),change:team.change?resolve(team.change.row.player):null,queue:team.changeQueue.map(row=>resolve(row.player))};
 });
 const participants=e.actors.map(a=>plans[a.side]?.resolve(a.player,a.id));
 if(participants.some(p=>!p))throw missing();
 // Validate every reference before changing the saved frame in memory.
 for(let side=0;side<2;side++){
  const t=e.teams[side],p=plans[side];
  if(t.players.length!==p.players.length)t.players=p.players;
  t.forwards=p.forwards;t.defense=p.defense;t.goalie=p.goalie;
  if(t.change)t.change.row.player=p.change;
  t.changeQueue.forEach((row,i)=>{row.player=p.queue[i];});
 }
 e.actors.forEach((a,i)=>{a.player=participants[i];a.shift??=state.live.energy?.players?.[String(a.player.id)]?.shift||0;});
}
function studioEngine(){
 const e=state.live?.broadcast;if(!e)return null;
 if(!(e instanceof CareerBroadcastMatch)){
  studioRestoreSavedParticipants(e);
  Object.setPrototypeOf(e,CareerBroadcastMatch.prototype);
  e.upgrade();e.syncPenalty();e.history=e.shotLeadIn||[];delete e.shotLeadIn;
  // The career fatigue ledger is applied after the simulation's capture.
  // Hydration must retain an observed frame, not rewrite its energy values.
  const recorded=e.history.at(-1);if(!recorded||Math.abs((recorded.wall??recorded.time)-e.wall)>1e-7)e.capture();
 }
 return e;
}
function studioCreate(){
 studioPrevious=null;studioReplayState=null;
 const m=state.live;ensureLines();ensureSpecialTeams();rivalLiveSetup();
 const rosters=[managerClub(),m.opponent].map((club,side)=>{
  const source=side===0?managerRoster():state.clubRosters[club]||[];
  const plan=side===0?{...state.lines,...state.specialTeams}:{...m.aiTeam};
  const allowed=side===1?new Set([...(plan.forwards||[]),...(plan.defense||[]),...(plan.extras||[]),...(plan.goalies||[])].map(String)):null;
  const players=source.filter(p=>medicalReady(p)&&(!allowed||allowed.has(String(p.id)))).map(p=>({id:p.id,name:p.name,pos:p.pos,shoots:p.shoots||p.research?.shoots||null,height:p.height||p.research?.height||null,weight:p.weight||p.research?.weight||null,attributes:{...ensurePlayerAttributes(p)},fatigue:p.fatigue||0}));
  return {name:club,plan,players};
 });
 m.broadcast=new CareerBroadcastMatch(rosters,{seed:Math.floor(attrSeed(`${managerClub()}:${m.opponent}:${state.season.year}:${state.round}:${state.calendar.date}:broadcast`)*4294967296)});
 const e=m.broadcast;studioSyncPlans(e);for(const side of [0,1])e.installUnit(side);e.faceoffPositions();e.history=[];e.capture();studioMirror(e);
 m.rink.mode=Object.hasOwn(MATCH_VIEW_MODES,state.matchPlayback?.mode)?state.matchPlayback.mode:'highlights';m.onIceSpeed=studioOnIceRate(null);m.speed=studioFastChoice(null);
}
function studioSyncPlans(e=studioEngine()){
 if(!e)return;const m=state.live;ensureSpecialTeams();
 aiRepairMatchUnits(m);
 for(const t of e.teams){
  const side=t.side;for(const p of t.players){const real=studioPlayer(side,p.id);p.available=Boolean(real&&(side===0?medicalAvailable(real):medicalReady(real)&&(m.leagueBox?.players[m.opponent+':'+p.id]?.seconds||0)<medicalLimit(real)));}
  const nextPlan=side===0?{...state.lines,...state.specialTeams}:{...m.aiTeam};
  const signature=JSON.stringify(nextPlan);if(t.planSignature&&t.planSignature!==signature)t.needsSetup=true;t.planSignature=signature;t.plan=nextPlan;
  const plan=state.tacticalPlan||{},style=side===0?(plan.attackStyle||'control'):m.aiTeam?.style;
  t.matchup=side===0?(['0','1','2','3'].includes(plan.matchupLine)?{line:Number(plan.matchupLine),target:['0','1','2','3'].includes(plan.matchupTarget)?Number(plan.matchupTarget):0}:null):(t.plan.matchup?{line:t.plan.checkingLine??2,target:0}:null);
  t.tactics={mentality:style==='control'||side===0&&plan.shotChoice==='patient'?'control':style==='pressure'||style==='counter'||side===0&&plan.shotChoice==='shoot'?'direct':'balanced',pp:side===0?(['umbrella','overload'].includes(state.specialPlans?.pp)?state.specialPlans.pp:'131'):(m.aiTeam?.pp||'131'),pk:side===0?(state.specialPlans?.pk==='diamond'?'diamond':'box'):(m.aiTeam?.pk||'box')};
  t.defenseChemistry=lineChemistry((t.plan.defense||[]).slice(t.pair*2,t.pair*2+2),side===0?managerClub():m.opponent).value;
  t.chemistry=lineChemistry((t.plan.forwards||[]).slice(t.line*3,t.line*3+3),side===0?managerClub():m.opponent).value;
  t.attackStyle=style||'control';t.posture=side===0?state.tactic:(m.aiTeam?.posture||'balanced');t.tempo=side===0?plan.tempo:(m.aiTeam?.tempo||'normal');t.forecheck=side===0?plan.forecheck:(m.aiTeam?.forecheck||'balanced');
  t.coverage=side===1?(m.aiTeam?.coverage||'balanced'):'balanced';
  t.safeCounter=side===0&&state.specialPlans?.counter==='safe';
  t.rotation=aiCoachRotation(side===0?{rotation:plan.lineUsage}:m.aiTeam||{});
  t.shiftLimit=side===0?(plan.shiftLength==='short'?30:plan.shiftLength==='long'?60:45):(m.aiTeam?.shiftLimit||43);
  const goalie=t.players.find(p=>p.pos==='MV'&&p.available&&samePlayerId(p.id,side===0?state.lines.goalie:m.aiTeam?.keeper))||t.players.find(p=>p.pos==='MV'&&p.available);
  if(goalie&&t.goalie!==goalie){t.goalie=goalie;t.needsSetup=true;}
  const pulled=side===0?(t.wantPulled??m.goaliePulled):m.aiGoaliePulled;
  if(t.pulled!==Boolean(pulled)){t.pulled=Boolean(pulled);t.needsSetup=true;}
  if(e.actors.some(a=>a.side===side&&a.player.available===false))t.needsSetup=true;
  for(const p of t.players)if(m.energy?.players[p.id])p.energy=m.energy.players[p.id].level;
 }
 // An unavailable participant cannot stay on the ice until a routine shift.
 if(e.actors.some(a=>a.player.available===false)&&e.stoppage<=0)e.stop('stoppage','Spelet stoppas för spelarbyte.',{...e.puck});
 if(e.stoppage>0){e.changeAtStoppage();e.faceoffPositions();}

}
function studioMirror(e=studioEngine()){
 if(!e)return;const m=state.live;
 const r=m.rink||(m.rink={version:2,mode:'highlights',selected:null,oppFatigue:{},teamBonus:0});
 r.actors=(e.accountingActors||e.actors).map(a=>({key:rinkKey(a.side===0?'own':'opponent',a.player),id:a.player.id,name:a.player.name,pos:a.role==='G'?'MV':a.role==='LD'||a.role==='RD'?'B':a.player.pos,side:a.side===0?'own':'opponent',x:a.x/60*100,y:a.y/30*100,duty:a.duty}));
 r.puck={x:e.puck.x/60*100,y:e.puck.y/30*100};r.owner=e.owner===0?'own':'opponent';r.caption=e.caption;r.phase=e.eventType;r.carrier=e.carrier;r.frame=e.tick;r.passes={own:e.stats[0].passes,opponent:e.stats[1].passes};r.possession=e.possession||{own:0,opponent:0};
 r.hockey=r.hockey||{counts:{offside:{own:0,opponent:0},icing:{own:0,opponent:0},clear:{own:0,opponent:0}},icingHold:null,loose:null,stops:[]};
 r.hockey.counts.clear={own:e.stats[0].clears,opponent:e.stats[1].clears};
 m.goaliePulled=!(e.accountingActors||e.actors).some(a=>a.side===0&&a.role==='G');m.aiGoaliePulled=!(e.accountingActors||e.actors).some(a=>a.side===1&&a.role==='G');
 m.shotsHV=e.stats[0].shots;m.shotsOpp=e.stats[1].shots;
 m.faceoffsHV=e.stats[0].faceoffs;m.faceoffsOpp=e.stats[1].faceoffs;
 m.hitsHV=e.stats[0].hits||0;m.hitsOpp=e.stats[1].hits||0;
 m.currentLine=e.teams[0].line;m.currentDefensePair=e.teams[0].pair;m.rotationIndex=e.teams[0].specialIndex||0;m.shiftSeconds=e.teams[0].shift;
 for(const side of [0,1]){const active=StudioHockey.activePenalties(e.penaltyList(),side);m[side===0?'penaltiesHV':'penaltiesOpp']=e.penaltyList().filter(p=>p.side===side).map(p=>({id:p.id,player:p.name,playerId:p.playerId,seconds:Math.ceil(p.remaining),kind:p.kind,label:p.label,minutes:p.minutes??2,affectsStrength:p.affectsStrength!==false,releasable:p.releasable!==false,queued:p.affectsStrength!==false&&!active.includes(p)}));}
 const total=r.possession.own+r.possession.opponent;m.possessionHV=total?Math.round(r.possession.own/total*100):50;
}
function studioRecordShot(e,shot,penalty){
 const local=e.time-(e.periodStart||0);state.live.minute=Math.floor((local+1e-6)/60);state.live.second=Math.floor((local+1e-6)%60);
 const m=state.live,side=shot.side===0?'own':'opponent',id=shot.playerId.slice(2),own=shot.side===0;
 studioMirror(e);
 // A PP goal ends the penalty in the simulation before the ledger is written. Use impact strength.
 const impact=Array.isArray(penalty)?penalty:penalty?[penalty]:[];
 m.penaltiesHV=impact.filter(p=>p.side===0);m.penaltiesOpp=impact.filter(p=>p.side===1);
 if(shot.quality>=.09)m[own?'chancesHV':'chancesOpp']++;
 e.highlightUntil=e.wall+(shot.outcome==='goal'?5:1.5);
 const result=shot.outcome;
 recordAnalysisShot(side,shot.player,id,shot.quality>=.09,{x:StudioHockey.progress(shot.side,shot.x)/60*100,y:shot.y/30*100},shot.quality,result,result);
 const record=m.analysis?.shots.at(-1);if(record&&shot.context){record.shotType=shot.context.type;record.explanation=studioShotReasons(shot).join(' · ');}
 if(own&&['goal','save'].includes(shot.outcome)){const p=studioPlayer(0,id);p.shots=(p.shots||0)+1;}
 if(shot.outcome==='block')m[own?'blocksOpp':'blocksHV']++;
 if(shot.outcome==='goal'){
  e.pairResults??=[{},{}];for(const teamSide of [0,1]){const ps=(e.accountingActors||e.actors).filter(a=>a.side===teamSide&&a.role!=='G');for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){const key=dynamicsKey(ps[i].player.id,ps[j].player.id);e.pairResults[teamSide][key]=(e.pairResults[teamSide][key]||0)+(teamSide===shot.side?1:-1);}}
  m.hv=e.score[0];m.opp=e.score[1];analysisEvent('goal',side,shot.player,id);
  if(own){const p=studioPlayer(0,id);p.goals=(p.goals||0)+1;}
  if(StudioHockey.penaltyCount(impact.filter(p=>p.side!==shot.side))>StudioHockey.penaltyCount(impact.filter(p=>p.side===shot.side)))m[own?'ppGoalsHV':'ppGoalsOpp']++;
  const seen=new Set([String(id)]);
  for(const a of shot.assists){const aid=a.id.slice(2);if(seen.has(String(aid)))continue;seen.add(String(aid));const p=studioPlayer(shot.side,aid);if(!p)continue;
   if(own){p.assists=(p.assists||0)+1;analysisAssist(p);}else leagueTrackEvent('assist','opponent',p.id,p.name);
  }
  studioGoalMoment=studioGoalCardData(e,shot,id,own);
 }
 studioMirror(e);
}
function studioStep(){
 const m=state.live,e=studioEngine();if(!e||!m.running||m.finished)return;
 if(!e.started){depthLock();studioSyncPlans(e);for(const side of [0,1])e.installUnit(side);e.faceoffPositions();e.started=true;}
 if(e.tick%10===0)e.teamBonus=attrClamp(trainingMatchBonus()+lockerMatchBonus()+rivalPreparationBonus(),-6,6);
 const before=e.time,actors=e.actors.slice(),situation=analysisSituation(),tasks=studioTaskAssignments(e);e.step();const seconds=Math.max(0,e.time-before);
 const local=e.time-(e.periodStart||0);m.minute=Math.floor((local+1e-6)/60);m.second=Math.floor((local+1e-6)%60);
 if(seconds>0){
  e.pairSeconds??=[{},{}];
  for(const side of [0,1]){const skaters=actors.filter(a=>a.side===side&&a.role!=='G');for(let i=0;i<skaters.length;i++){const a=skaters[i],p=studioPlayer(side,a.player.id);if(p){p.positionExperience??={};p.positionExperience[a.role]=(p.positionExperience[a.role]||0)+seconds;}for(let j=i+1;j<skaters.length;j++){const key=dynamicsKey(a.player.id,skaters[j].player.id);e.pairSeconds[side][key]=(e.pairSeconds[side][key]||0)+seconds;}}}
  e.accountingActors=actors;m.accountingSituation=situation;studioMirror(e);trackIceTime(seconds,tasks);delete m.accountingSituation;delete e.accountingActors;
  e.possession=e.possession||{own:0,opponent:0};e.possession[e.owner===0?'own':'opponent']+=seconds;
 }
 // Drain events once. Reloading cannot award a goal or penalty a second time.
 for(const event of e.events){if(!['pass','loose','shot','finished','change'].includes(event.type))addEvent(event.text,event.type==='goal'?'goal':event.type==='penalty'?'penalty':event.type==='save'?'save':'strategy',event.penaltyDetails||{});if(['offside','icing'].includes(event.type))m.rink.hockey.counts[event.type][event.side===0?'own':'opponent']++;}
 studioObserveHighlightEvents(e,e.events,m);e.events=[];e.shots=[];
 matchApplyAutoPause();
 matchdayWatchTick(e);
 studioMirror(e);
 if(m.medicalPauseWanted){m.medicalPauseWanted=false;m.running=false;m.pauseReason='Spelarbesked måste hanteras.';studioSyncPlans(e);e.stop('stoppage','Spelet pausas för medicinsk bedömning.',{...e.puck});}
 if(e.tick%10===0){aiDecisions();studioSyncPlans(e);}
 if(m.period===4&&!liveNeedsOvertime()){e.finished=true;finishMatch(true);return;}
 if(e.finished){
  e.periodStart=e.time;
  if(m.period<3){matchRecover(180,`period:${m.period}`);addEvent(`Period ${m.period} är slut.`,'period');m.period++;m.minute=0;m.second=0;m.running=false;e.duration+=1200;}
  else if(m.period===3){if(!liveNeedsOvertime()){e.finished=true;finishMatch(false);return;}startOvertime();for(const t of e.teams){t.wantPulled=false;t.pulled=false;}e.threeOnThree=!isPlayoffMatch();e.duration+=e.threeOnThree?300:1200;}
  else if(isPlayoffMatch()){matchRecover(180,`overtime:${m.overtimePeriods||1}`);m.overtimePeriods=(m.overtimePeriods||1)+1;m.minute=0;m.second=0;m.running=false;e.duration+=1200;addEvent('Ny förlängningsperiod väntar.','period');}
  else{shootout();return;}
  matchPeriodPause();e.finished=false;e.stop('stoppage',m.period===4?'Förlängning väntar.':'Periodpaus. Nästa period väntar.');
  studioSyncPlans(e);for(const side of [0,1])e.installUnit(side);e.faceoffPositions();e.history=[];
 }
}
function studioRequestGoalie(){
 const e=studioEngine();if(!e||state.live.finished)return;const t=e.teams[0];t.wantPulled=!(t.wantPulled??t.pulled);studioSyncPlans(e);studioMirror(e);
 addEvent(t.wantPulled?'Målvaktsuttagning begärd till nästa avblåsning.':'Målvakten sätts tillbaka vid nästa avblåsning.','strategy');save();render();
}
function studioQueueUnit(kind,index){
 const e=studioEngine(),t=e?.teams[0];if(!t)return;
 if(kind==='forwards')t.nextLine=index;else if(kind==='defense')t.nextPair=index;else t.nextSpecial=index;
 t.requested=true;
 if(e.stoppage>0){e.nextUnit(0);e.installUnit(0);e.faceoffPositions();}
 studioMirror(e);matchNotice(e.stoppage>0?'Femman är redo för nedsläpp.':'Byte begärt. Spelarna byter vid ett säkert puckläge eller nästa avblåsning.');
}

let studioLastPulse=0,studioAccumulator=0,studioLastPaint=0,studioLastSave=0,studioPrevious=null,studioReplayState=null,studioRAF=false,studioCanvas=null,studioRenderCache=null,studioGoalMoment=null;
function studioGoalCardData(e,shot,id,own){
 const side=shot.side,player=studioPlayer(side,id),playerId=String(id),playerKey=value=>String(value??'').replace(/^\d+:/,''),sameId=value=>playerKey(value)===playerKey(playerId);
 const scored=(e.goals||[]).filter(g=>g.side===side&&playerKey(g.playerId)===playerKey(playerId)),assisted=(e.goals||[]).reduce((n,g)=>n+(g.side===side?(g.assists||[]).filter(a=>sameId(a.id)).length:0),0);
 const seasonGoals=Math.max(0,Number(player?.goals)||0)+(own?0:scored.length),seasonAssists=Math.max(0,Number(player?.assists)||0)+(own?0:assisted),event=state.live.analysis?.events?.at(-1),venue=matchVenue(),score=venue.ownHome?e.score:[e.score[1],e.score[0]],home=venue.ownHome?managerClub():state.live.opponent,away=venue.ownHome?state.live.opponent:managerClub();
 const scorer=player?.name||shot.player||'Målskytt',assists=(shot.assists||[]).map(a=>a.name).filter(Boolean);
 return {key:[state.live.analysis?.id||state.round,event?.period||state.live.period,event?.time??e.time,e.score.join('-'),shot.playerId].join(':'),scorerId:player?.id??id,scorer,team:side===0?managerClub():state.live.opponent,assists,seasonGoals,seasonAssists,seasonPoints:seasonGoals+seasonAssists,score:`${home} ${score[0]}–${score[1]} ${away}`,clock:event?.clock||gameTime(),period:event?.period||state.live.period,until:Date.now()+6500};
}
function studioGoalCardMarkup(g){
 const scorer=typeof playerReference==='function'?playerReference(g.scorerId,g.scorer):trainingSafe(g.scorer),assists=g.assists.length?g.assists.map(name=>trainingSafe(name)).join(' · '):'Utan assist';
 return `<div class="broadcast-goal-card__top"><span><i aria-hidden="true">✦</i> MÅL</span><small>${trainingSafe(g.clock)} · P${g.period}</small></div><div class="broadcast-goal-card__score">${trainingSafe(g.score)}</div><strong class="broadcast-goal-card__scorer">${scorer}</strong><div class="broadcast-goal-card__team">${trainingSafe(g.team)}</div><div class="broadcast-goal-card__stats"><div><b>${g.seasonGoals}</b><span>SÄSONGSMÅL</span></div><div><b>${g.seasonAssists}</b><span>ASSIST</span></div><div><b>${g.seasonPoints}</b><span>POÄNG</span></div></div><div class="broadcast-goal-card__assists"><span>ASSIST</span><strong>${assists}</strong></div>`;
}
function studioUpdateGoalCard(now=Date.now()){
 const node=document.getElementById('broadcast-goal-card'),g=studioGoalMoment;if(!node)return;
 if(g&&!studioReplayState&&!state.live.running&&!state.live.finished)g.until=Math.max(g.until,now+700);
 const visible=Boolean(g&&!studioReplayState&&now<g.until);node.hidden=!visible;
 if(visible&&node.dataset.goalKey!==g.key){node.innerHTML=studioGoalCardMarkup(g);node.dataset.goalKey=g.key;node.classList.remove('is-visible');void node.offsetWidth;node.classList.add('is-visible');}
}
function studioRenderFrame(e){if(studioRenderCache?.engine!==e||studioRenderCache.tick!==e.tick||studioRenderCache.wall!==e.wall)studioRenderCache={engine:e,tick:e.tick,wall:e.wall,frame:studioFrame(e)};return studioRenderCache.frame;}
function studioRestartClock(keepPresentation=false){studioLastPulse=Date.now();studioAccumulator=0;studioRenderCache=null;if(!keepPresentation){studioReplayState=null;studioHighlightWindow=null;}else {if(studioReplayState)studioReplayState.lastNow=null;if(studioHighlightWindow?.lead)studioHighlightWindow.lead.lastNow=null;}studioPrevious=studioEngine()?studioRenderFrame(studioEngine()):null;studioSyncPlans();}
function studioPulse(fromAnimation=false){
 const m=state.live,e=studioEngine();if(!e||!m.running||m.finished)return;
 // Foreground presentation and fixed-step simulation share one frame clock.
 // The timer remains a fallback for hidden windows and non-graphical clients.
 if(!fromAnimation&&studioRAF&&state.page==='match'&&!document.hidden){matchTimer=setTimeout(studioPulse,100);return;}
 // Keep elapsed foreground time through ordinary rendering hitches. The
 // fixed-step accumulator and work budget catch up without changing rules.
 // Visibility changes pause the match; cap only an exceptional one-second stall.
 const now=Date.now(),real=Math.min(1,Math.max(0,(now-studioLastPulse)/1000));studioLastPulse=now;
 studioTrackHighlight(e,m);
 if(studioHighlightWindow?.engine===e&&studioHighlightWindow.lead&&!studioReplayState){studioAccumulator=0;if(!fromAnimation)matchTimer=setTimeout(studioPulse,50);return;}
 studioAccumulator=Math.min(60,studioAccumulator+real*studioPlaybackRate(e,m));
 const goals=m.hv+m.opp,period=m.period,budget=Date.now();
 for(let i=0;studioAccumulator+1e-9>=StudioHockey.STEP&&i<600&&m.running&&!m.finished&&Date.now()-budget<(fromAnimation&&studioShouldShow(e,m)?8:24);i++){
  const focus=studioShouldShow(e,m);studioPrevious=studioRenderFrame(e);studioStep();studioRenderCache=null;studioAccumulator=Math.max(0,studioAccumulator-StudioHockey.STEP);studioTrackHighlight(e,m);
  if(!focus&&studioShouldShow(e,m)&&m.rink.mode!=='full'){studioAccumulator=0;break;}
 }
 if(goals!==m.hv+m.opp||period!==m.period||!m.running){render();studioLastPaint=now;}
 else if(now-studioLastPaint>500){studioRefresh();studioLastPaint=now;}
 if(now-studioLastSave>5000||!m.running){if(m.running)careerRequestAutosave();else save();studioLastSave=now;}
 if(!fromAnimation&&m.running&&!m.finished)matchTimer=setTimeout(studioPulse,50);
}
function studioFrame(e){return e.presentationFrame();}
function studioRecordedScoreboard(frame,homeSide=0){
 const period=frame.period??Math.min(4,1+Math.floor(Math.max(0,frame.time-1e-6)/1200));
 const elapsed=Math.max(0,frame.time-(frame.periodStart??(period-1)*1200));
 const count=frame.strength||[0,1].map(side=>frame.actors.filter(a=>a.side===side&&a.role!=='G').length);
 return {score:homeSide===0?frame.score:[...frame.score].reverse(),
  clock:(period===4?'Förlängning':'Period '+period)+' · '+analysisTime(elapsed),
  strength:count[0]+' mot '+count[1]+(count[0]>count[1]?' · Powerplay':count[0]<count[1]?' · Boxplay':''),
  penalties:frame.penalties?.length?frame.penalties.map(p=>p.name+' '+analysisTime(Math.ceil(p.remaining))).join(' · '):'Inga utvisningar'};
}
function studioPaintScoreboard(frame,homeSide){
 if(!frame.score)return;
 const b=studioRecordedScoreboard(frame,homeSide),score=document.querySelector('.mc-result>b');
 const html=b.score[0]+'<i>–</i>'+b.score[1];if(score&&score.innerHTML!==html)score.innerHTML=html;
 const text=(selector,value)=>{const node=document.querySelector(selector);if(node&&node.textContent!==value)node.textContent=value;};
 text('.mc-result>small',b.clock);text('.mc-situation strong',b.strength);
 const m=state.live,buffered=Boolean(studioReplayState||studioHighlightWindow?.lead);
 if(studioReplayState)text('.mc-result>span','REPRIS');else text('.mc-result>span',studioHighlightWindow?.lead?'HÖJDPUNKT':m.finished?'SLUTRESULTAT':m.running?'LIVE':m.minute===0&&m.second===0&&m.period>1?'PERIODPAUS':'PAUSAT');
 text('.mc-situation>span',buffered?b.penalties+(!frame.actors.some(a=>a.side===0&&a.role==='G')?' · Eget mål tomt':'')+(!frame.actors.some(a=>a.side===1&&a.role==='G')?' · Motståndarens mål tomt':''):matchPenaltyText()+(m.goaliePulled?' · Eget mål tomt':'')+(m.aiGoaliePulled?' · Motståndarens mål tomt':''));
 const scorers=document.querySelector('.mc-scorers');if(scorers){const markup=matchScoringView(frame.score[0]+frame.score[1]);const body=markup.slice(markup.indexOf('>')+1,markup.lastIndexOf('</section>'));if(scorers.innerHTML!==body)scorers.innerHTML=body;}
}
function studioShotReasons(shot){
 const c=shot.context;if(!c)return [];
 const reasons=[];
 if(shot.miss==='post')reasons.push('Stolpträff');else if(shot.miss==='bar')reasons.push('Ribbträff');else if(shot.miss==='high')reasons.push('Över ribban');else if(shot.saveStyle)reasons.push(({butterfly:'Butterflyräddning',glove:'Plockhandske',blocker:'Stöthandske',stick:'Klubbräddning',body:'Räddning med kroppen'})[shot.saveStyle]);
 if(c.oneTimer)reasons.push('Sidledspassning och direktskott');else if(c.rebound)reasons.push('Avslut på en lös retur');else reasons.push(c.type);
 if(c.screen>.3)reasons.push('Skymd sikt');
 if(c.pressure>.5)reasons.push('Hård press på skytten');else if(c.angle>.85)reasons.push('Snäv skottvinkel');else if(c.d<8)reasons.push('Nära mål');
 if(shot.alignment>.3)reasons.push('Målvakten hann inte täcka vinkeln');
 return reasons.slice(0,3);
}
function studioShotView(){
 const e=studioEngine(),shot=studioReplayState?studioReplayState.shot:e.lastShot;
 if(studioReplayState?.clip){const c=studioReplayState.clip;return `<span class="broadcast-shot-label">INSPELAD SITUATION · ${analysisTime(c.time)}</span><strong>${trainingSafe(matchClipLabel(c.kind))}</strong><p>${trainingSafe(e.teams[c.side].name)} · ${c.situation==='even'?'Lika styrka':c.situation==='ot'?'Förlängning':c.situation==='pp'?'Powerplay':'Boxplay'}</p><p>Se spelarnas faktiska positioner före och efter observationen.</p>`;}
 if(!shot?.context)return '<span class="broadcast-shot-label">SENASTE AVSLUTET</span><p>Här förklaras skottläget efter avslutet.</p>';
 const outcome=({goal:'Mål',save:'Räddning',block:'Blockerat',wide:'Utanför'})[shot.outcome]||'Avslut';
 return `<div><span class="broadcast-shot-label">${studioReplayState?'REPRIS':'SENASTE AVSLUTET'}</span><strong>${trainingSafe(shot.player)} <small>· ${trainingSafe(e.teams[shot.side].name)}</small></strong></div><b class="broadcast-shot-outcome ${shot.outcome==='goal'?'is-goal':''}">${outcome}</b><p>${studioShotReasons(shot).map(trainingSafe).join(' · ')}</p>`;
}
function studioDecisionView(){
 const last=studioEngine()?.decisionAudit?.recent?.at(-1);
 if(!last||studioReplayState)return '';
 const labels={carry:'Pucktransport',pass:'Passning',shoot:'Avslut',dump:'Dumpning',shield:'Puckskydd',clear:'Rensning'};
 return `<span class="broadcast-shot-label">SPELARVAL</span><p><strong>${trainingSafe(last.player)}</strong> · ${labels[last.kind]||'Spelval'}</p><p>${trainingSafe(last.reason)}.</p>`;
}
function studioPlaybackStatus(){
 const m=state.live,e=studioEngine(),rate=String(studioReplayState?studioReplayRate():studioOnIceRate(m)).replace('.',',')+'×';
 if(studioReplayState)return 'REPRIS · '+rate+' · MATCHEN PAUSAD';
 if(m.finished)return 'SLUTSIGNAL';if(!m.running)return 'PAUSAT · COACHA LAGET';
 if(m.rink.mode==='commentary')return 'SIMULERAR MATCHEN';
 if(!studioShouldShow(e,m))return 'SNABBSPOLAR TILL NÄSTA HÖJDPUNKT';
 if(studioHighlightWindow?.lead)return 'HÖJDPUNKT · UPPBYGGNAD · '+rate;
 if(studioHighlightMode(m)&&studioHighlightWindow?.label)return 'HÖJDPUNKT · '+studioHighlightWindow.label.toLocaleUpperCase('sv')+' · '+rate;
 return (m.rink.mode==='full'?'HELA MATCHEN':'HÖJDPUNKT')+' · '+rate;
}
function studioView(){
 const e=studioEngine(),m=state.live,t=e.teams[0];
 const changing=t.requested||t.change||t.changeQueue.length||t.needsSetup;
 return `<section class="broadcast-view"><header><div><span class="broadcast-dot"></span><strong>${studioPlaybackStatus()}</strong></div><span>${m.finished?'Matchen avslutad':studioHighlightWindow?.lead?'Uppbyggnad':changing?'Byte begärt · inväntar säkert läge':StudioHockey.PHASES[e.phase]}</span></header><div class="match-broadcast-tools"><span>2D · Överblick över hela isen</span>${studioAudioControl()}</div><div class="broadcast-surface"><canvas id="career-ice" width="1200" height="650" role="img" aria-label="Matchsändning. ${trainingSafe(managerClub())} anfaller åt höger. Namn och energi finns under rinken. Klicka på en spelare för att pausa och läsa uppgiften."></canvas>${studioReplayControls()}<div id="broadcast-overview" class="broadcast-overview" hidden><span>MATCHKLOCKAN GÅR SNABBARE</span><h3 id="broadcast-overview-title"></h3><p>Du kan pausa och coacha när du vill.</p><strong>${matchStats().shots[0]} – ${matchStats().shots[1]} <small>skott på mål</small></strong></div><div id="broadcast-goal-card" class="broadcast-goal-card" role="alert" aria-live="assertive" aria-atomic="true" hidden></div></div><div class="broadcast-caption" role="status"><strong id="broadcast-phase">${StudioHockey.PHASES[e.phase]}</strong><span id="broadcast-caption">${trainingSafe(studioHighlightShownFrame()?.caption||e.caption)}</span></div><footer><span>Klicka på en spelare för att läsa uppgiften. Matchen pausas.</span><button class="btn secondary" onclick="${studioReplayState?'studioExitReplay()':'studioReplay()'}" ${!studioReplayState&&!e.latestReplay?'disabled':''}>${studioReplayState?'Tillbaka till matchen':'↺ Senaste avslutet'}</button></footer></section>`;
}
function studioReplay(){const e=studioEngine();if(!e?.latestReplay)return;pauseMatch();studioReplayState={frames:e.latestReplay.frames,shot:e.latestReplay.shot,elapsed:0,lastNow:null,rate:studioReplayRate(null),paused:false,analysis:true};render();}
function studioExitReplay(){studioReplayState=null;render();}
function studioReplayControls(){
 const r=studioReplayState;if(!r)return '';
 return `<div class="broadcast-replay-controls" aria-label="Repriskontroller"><button onclick="studioPauseReplay()" id="replay-play">${studioReplayPlayLabel()}</button><button onclick="studioReplayMoment()">${r.clip?'Till observationen':'Till skottet'}</button><label>Reprisförlopp<input id="replay-position" aria-label="Reprisförlopp" type="range" min="0" max="${Math.max(.2,studioReplayDuration(r))}" step=".05" value="${r.elapsed}" oninput="studioSeekReplay(this.value)"></label><button id="replay-analysis" aria-pressed="${r.analysis!==false}" onclick="studioToggleReplayAnalysis()">Taktiska linjer</button></div>`;
}
function studioReplayPlayLabel(){const r=studioReplayState;if(!r)return '';return r.elapsed>=studioReplayDuration(r)?'Spela igen':r.paused?'Spela repris':'Pausa repris';}
function studioPauseReplay(){const r=studioReplayState;if(!r)return;if(r.elapsed>=studioReplayDuration(r)){r.elapsed=0;r.paused=false;}else r.paused=!r.paused;r.lastNow=null;}
function studioSeekReplay(value){const r=studioReplayState;if(!r||!Number.isFinite(Number(value)))return;r.elapsed=Math.max(0,Math.min(studioReplayDuration(r),Number(value)));r.paused=true;r.lastNow=null;MatchAudio.silence();}
function studioReplayMoment(){
 const r=studioReplayState;if(!r)return;
 if(r.clip){studioSeekReplay(r.clip.wall-r.frames[0].wall);return;}
 const shooter=r.shot?.originalShooter?.id||r.shot?.playerId;
 const first=r.frames.findIndex(f=>(!r.shot||f.time>=r.shot.time-1e-6)&&(f.flight?.kind==='shot'&&(!shooter||f.flight.from===shooter)||f.actors.some(a=>(!shooter||a.id===shooter)&&a.action?.kind==='shot')));
 const lead=first>0&&r.frames[first-1].actors.some(a=>a.windup&&(!shooter||a.id===shooter))?first-1:first;
 const firstFrame=r.frames[0],moment=r.frames[Math.max(0,lead)];
 studioSeekReplay(Math.max(0,(moment.wall??moment.time)-(firstFrame.wall??firstFrame.time)));
}
function studioToggleReplayAnalysis(){if(studioReplayState)studioReplayState.analysis=studioReplayState.analysis===false;}
function studioReplayFrame(now){
 const r=studioReplayState;if(!r?.frames.length)return null;
 const duration=studioReplayDuration(r),delta=r.lastNow==null?0:Math.max(0,(now-r.lastNow)/1000);
 r.elapsed=Math.min(duration,(r.elapsed||0)+(r.paused?0:delta*studioReplayRate(r)));r.lastNow=now;
 return studioRecordedFrame(r.frames,r.elapsed);
}
function studioRecordedFrame(frames,elapsed){
 const stamp=f=>f.wall??f.time,at=stamp(frames[0])+elapsed;let lo=0,hi=frames.length-1;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(stamp(frames[mid])<=at+1e-7)lo=mid;else hi=mid-1;}
 const previous=frames[lo],frame=frames[Math.min(lo+1,frames.length-1)],span=stamp(frame)-stamp(previous);
 return {frame,previous,blend:span>0?Math.max(0,Math.min(1,(at-stamp(previous))/span)):1};
}
function studioHighlightShownFrame(){
 const w=studioHighlightWindow,r=w?.engine===studioEngine()&&w.lead;if(!r||studioReplayState)return null;
 const sample=studioRecordedFrame(r.frames,r.elapsed);return MatchPresentation.sample(sample.frame,sample.previous,sample.blend);
}
function studioHighlightFrame(now){
 const w=studioHighlightWindow,r=w?.engine===studioEngine()&&w.lead;if(!r||studioReplayState)return null;
 const delta=r.lastNow==null?0:Math.max(0,(now-r.lastNow)/1000);r.lastNow=now;
 if(state.live.running)r.elapsed=Math.min(r.duration,r.elapsed+delta*studioOnIceRate());
 const sampled=studioRecordedFrame(r.frames,r.elapsed);
 if(r.elapsed>=r.duration){w.lead=null;studioLastPulse=Date.now();studioAccumulator=0;studioPrevious=studioRenderFrame(w.engine);}
 return sampled;
}
function studioMount(){
 if(typeof requestAnimationFrame!=='function'||studioRAF)return;studioRAF=true;
 const draw=now=>{
  if(!studioActive()||state.page!=='match'){MatchAudio.silence();studioRAF=false;return;}
  if(state.live.running&&!document.hidden&&!studioReplayState)studioPulse(true);
  const canvas=document.getElementById('career-ice'),e=studioEngine(),m=state.live;
  if(!canvas?.getContext){MatchAudio.silence();studioRAF=false;return;}
  if(canvas!==studioCanvas){studioRenderCache=null;studioCanvas=canvas;canvas.addEventListener('click',event=>{
   if(studioReplayState)return;const rect=canvas.getBoundingClientRect(),fit=Math.min(rect.width/1200,rect.height/650),x=(event.clientX-rect.left-(rect.width-1200*fit)/2)/fit,y=(event.clientY-rect.top-(rect.height-650*fit)/2)/fit,scale=1112/60;
   const point={x:(x-44)/scale,y:(y-(650-30*scale)/2)/scale};const a=e.actors.find(a=>StudioHockey.distance(a,point)<1.6);
  if(a){pauseMatch();matchNotice(a.player.name+' · '+a.duty+'. '+(a.role==='G'?'Förflyttning, positionering och reflexer avgör räddningen; puckhantering och returkontroll avgör vad som händer sedan.':a.role.endsWith('D')?'Positionering och beslut styr täckningen. Tacklingar, styrka och arbetskapacitet hjälper i puckduellerna.':'Spelförståelse och beslut hjälper spelaren välja. Passningar, puckkontroll och skott avgör utförandet.'));}
  });}
  let frame=studioRenderFrame(e),previous=studioPrevious,blend=m.running?Math.min(1,studioAccumulator/StudioHockey.STEP):1;
  const replay=studioReplayFrame(now);if(replay){({frame,previous,blend}=replay);}
  const lead=!replay&&studioHighlightFrame(now);if(lead){({frame,previous,blend}=lead);}
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)blend=1;
  const hiddenRink=!studioReplayState&&(m.rink.mode==='commentary'||m.running&&!studioShouldShow(e,m));
  const sampled=MatchPresentation.sample(frame,previous,blend),analysis=studioReplayState&&studioReplayState.analysis!==false?MatchPresentation.replayAnalysis(studioReplayState.frames,sampled,studioReplayState.clip):null;
  if(studioHighlightWindow?.engine===e&&studioShouldShow(e,m))studioHighlightWindow.lastShown=Math.max(studioHighlightWindow.lastShown,sampled.wall);
  const teams=[managerClub(),m.opponent].map(name=>({name,...careerIdentity(name)}));const venue=matchVenue();
  studioPaintScoreboard(sampled,venue.ownHome?0:1);
  const audio=studioAudioPreferences(),replayMoving=studioReplayState&&!studioReplayState.paused&&studioReplayState.elapsed<studioReplayDuration();
  MatchAudio.update(sampled,{source:studioReplayState||e,active:!document.hidden&&!hiddenRink&&Boolean(replayMoving||!studioReplayState&&m.running&&!m.finished),volume:audio.muted?0:audio.volume,homeSide:venue.ownHome?0:1});
  canvas.dataset.ready='true';
  if(!hiddenRink)MatchBroadcastRenderer.draw(canvas,frame,previous,blend,{teams,arena:venue.arena,homeCrest:matchIceCrest(venue.home),analysis});
  const overview=document.getElementById('broadcast-overview');if(overview){overview.hidden=!hiddenRink;overview.querySelector('span').textContent=m.running?'MATCHKLOCKAN GÅR SNABBARE':'MATCHEN ÄR PAUSAD';document.getElementById('broadcast-overview-title').textContent=m.rink.mode==='commentary'?(m.running?'Matchen simuleras utan rinkbild':'Simulering pausad'):'Snabbspolar till nästa höjdpunkt';}
  const playback=document.querySelector('.broadcast-view>header strong');if(playback)playback.textContent=studioPlaybackStatus();
  document.getElementById('broadcast-phase').textContent=studioReplayState?'REPRIS · '+analysisTime(frame.time):m.finished?'SLUTSIGNAL':StudioHockey.PHASES[sampled.phase];
  document.getElementById('broadcast-caption').textContent=m.finished&&!studioReplayState?matchVenue().home+' '+matchVenueScore().join('–')+' '+matchVenue().away+(m.analysisShootout?' · Efter straffar':''):analysis?analysis.notes.join(' '):frame.caption;
  const position=document.getElementById('replay-position');if(position&&document.activeElement!==position)position.value=studioReplayState.elapsed;
  const play=document.getElementById('replay-play');if(play)play.textContent=studioReplayPlayLabel();
  document.getElementById('replay-analysis')?.setAttribute('aria-pressed',String(studioReplayState?.analysis!==false));
  studioUpdateGoalCard();
  requestAnimationFrame(draw);
 };requestAnimationFrame(draw);
}
if(typeof window!=='undefined'){
 window.addEventListener('pagehide',()=>{MatchAudio.silence();if(studioActive()&&state.live.running){state.live.running=false;state.live.pauseReason='Matchen sparades när du lämnade spelet.';save();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&studioActive()&&state.live.running)pauseMatch('Spelet hamnade i bakgrunden.');});
}

// Keep live controls mounted. Replacing the whole page can interrupt a pointer/touch gesture.
function studioRefresh(){
 if(state.page!=='match')return;const m=state.live,e=studioEngine(),s=matchStats();
 const set=(selector,html)=>{const node=document.querySelector(selector);if(node)node.innerHTML=html;};
 set('.mc-result small',`${m.period===4?'Förlängning':'Period '+m.period} · ${gameTime()}`);
 set('.mc-result>span',m.running?'LIVE':'PAUSAT');
 if(m.running&&matchReadOnlyTab())matchDeskRefreshPanel();
 matchEvidencePatch();
 matchCommandRefresh();
 set('.mc-stats',matchDeskStats());
 set('.mc-situation strong',`${e.skaters(0).length} mot ${e.skaters(1).length}${e.isShortHanded(0)?' · Boxplay':e.hasPowerPlay(0)?' · Powerplay':''}`);
 set('.mc-situation>span',`${matchPenaltyText()}${m.goaliePulled?' · Eget mål tomt':''}${m.aiGoaliePulled?' · Motståndarens mål tomt':''}`);
 const t=e.teams[0],changing=t.requested||t.change||t.changeQueue.length||t.needsSetup;
 set('.broadcast-view>header strong',studioPlaybackStatus());set('.broadcast-view>header>span',studioHighlightWindow?.lead?'Uppbyggnad':changing?'Byte begärt · inväntar säkert läge':StudioHockey.PHASES[e.phase]);
 set('.mc-on-ice>span',matchDeskIceHeading());
 const ice=document.querySelector('.mc-on-ice>p');if(ice&&!ice.contains?.(document.activeElement))ice.innerHTML=matchDeskIcePlayers();
 set('.broadcast-overview>strong',`${s.shots[0]} – ${s.shots[1]} <small>skott på mål</small>`);
 set('.broadcast-shot',studioShotView());set('.broadcast-decision',studioDecisionView());
 const replay=document.querySelector('.broadcast-view footer button');if(replay)replay.disabled=!studioReplayState&&!e.latestReplay;
 const details=[...document.querySelectorAll('.mc-details')];
 for(const [i,node] of details.entries())if(node.open){
  const summary=node.querySelector('summary').outerHTML;
  node.innerHTML=summary+(i===0?matchDetailedStats():i===1?matchPlayersView():`<div class="mc-events">${m.events.map(event=>`<p><time>P${event.period} · ${event.time}</time><span>${matchEventReference(event)}</span></p>`).join('')}</div>`);
 }
}

function validateSpatialMatchSave(s){
 const e=s.live?.broadcast;if(!e)return;
 const bad=()=>{throw Error('Matchens spelarbeslut är felaktiga.');};
 const height=v=>Number.isFinite(v)&&v>=0&&v<=30;
 if(e.presentationReset!==undefined&&(!Number.isSafeInteger(e.presentationReset)||e.presentationReset<0))bad();
 if(e.puck?.z!==undefined&&!height(e.puck.z))bad();
 if(e.puckVelocity?.z!==undefined&&(!Number.isFinite(e.puckVelocity.z)||Math.abs(e.puckVelocity.z)>80))bad();
 if(e.flight?.vertical&&(!height(e.flight.vertical.z)||!Number.isFinite(e.flight.vertical.vz)||Math.abs(e.flight.vertical.vz)>80))bad();
 if(e.shotLeadIn!==undefined&&(!Array.isArray(e.shotLeadIn)||e.shotLeadIn.length>142||e.shotLeadIn.some(f=>!Number.isFinite(f?.time)||!Number.isFinite(f?.wall)||!Array.isArray(f.actors))))bad();
 if(e.penaltySequence!==undefined&&(!Number.isSafeInteger(e.penaltySequence)||e.penaltySequence<0))bad();
 const penaltyIds=new Set();
 for(const p of e.penalties||(e.penalty?[e.penalty]:[]))if(p.version!==undefined){
  const minutes=p.type==='minor'?2:p.type==='major'?5:p.type==='misconduct'?10:null;
  if(p.version!==1||!minutes||p.minutes!==minutes||!Number.isSafeInteger(p.sequence)||p.sequence<1||!(p.sequence<=e.penaltySequence)||p.id!=='penalty:'+p.sequence||penaltyIds.has(p.id)||![0,1].includes(p.side)||!Number.isFinite(p.remaining)||p.remaining<=0||p.remaining>minutes*60||!Number.isFinite(p.seconds)||p.seconds<0||p.affectsStrength!==(p.type!=='misconduct')||p.releasable!==(p.type==='minor')||!e.teams[p.side].players.some(q=>String(q.id)===String(p.playerId)))bad();
  penaltyIds.add(p.id);
 }
 const kinds=['carry','pass','shoot','dump','shield','clear'];
 const observationKinds=['diagonal','turnover','support','marking','pp-rotation','pk-press'];
 const rinkPoint=p=>p&&Number.isFinite(p.x)&&p.x>=0&&p.x<=60&&Number.isFinite(p.y)&&p.y>=0&&p.y<=30;
 if(e.puckPath!==undefined&&(!Array.isArray(e.puckPath)||e.puckPath.length>32||e.puckPath.some((p,i)=>!rinkPoint(p)||!height(p.z)||!Number.isFinite(p.at)||p.at<0||p.at>e.wall+.001||i&&p.at<e.puckPath[i-1].at)))bad();
 const observation=o=>o&&Number.isSafeInteger(o.id)&&o.id>0&&observationKinds.includes(o.kind)&&[0,1].includes(o.side)&&['even','pp','pk','ot'].includes(o.situation)&&Number.isFinite(o.time)&&o.time>=0&&o.time<=e.time+.1&&Number.isFinite(o.wall)&&o.wall>=0&&o.wall<=e.wall+.1&&Array.isArray(o.players)&&o.players.length<=4&&o.players.every(id=>typeof id==='string')&&rinkPoint(o.spot)&&(!o.from||rinkPoint(o.from));
 if(e.observationSequence!==undefined&&(!Number.isSafeInteger(e.observationSequence)||e.observationSequence<0))bad();
 if(e.tacticalObservations!==undefined&&(!Array.isArray(e.tacticalObservations)||e.tacticalObservations.length>96||e.tacticalObservations.some(o=>!observation(o)||o.id>e.observationSequence)))bad();
 if(e.tacticalClips!==undefined){
  if(!Array.isArray(e.tacticalClips)||e.tacticalClips.length>6)bad();
  for(const c of e.tacticalClips){
   if(!observation(c)||!Number.isFinite(c.until)||c.until<c.wall||c.until-c.wall>1.01||!Array.isArray(c.frames)||!c.frames.length||c.frames.length>30)bad();
   for(let i=0;i<c.frames.length;i++){
    const f=c.frames[i];if(!f||!Number.isFinite(f.time)||!Number.isFinite(f.wall)||f.wall<0||f.wall>e.wall+.1||i&&f.wall<=c.frames[i-1].wall||!rinkPoint(f.puck)||!Array.isArray(f.actors)||f.actors.length>24)bad();
    for(const a of f.actors){if(typeof a.id!=='string'||![0,1].includes(a.side)||!rinkPoint(a)||!Number.isFinite(a.vx)||!Number.isFinite(a.vy))bad();for(const key of ['action','windup'])if(a[key]&&(!Number.isFinite(a[key].at)||!rinkPoint(a[key].target)||key==='action'&&!rinkPoint(a[key].origin)))bad();if(a.contactAction&&(!Number.isFinite(a.contactAction.at)||!rinkPoint(a.contactAction.spot)))bad();}
    if(f.flight&&(!rinkPoint(f.flight.start)||!rinkPoint(f.flight.end)||!Number.isFinite(f.flight.duration)||f.flight.duration<=0||!Number.isFinite(f.flight.elapsed)))bad();
   }
  }
 }
 if(e.decisionAudit){const a=e.decisionAudit;if(!a.counts||!Array.isArray(a.recent)||a.recent.length>30)bad();for(const [k,v] of Object.entries(a.counts))if(!kinds.includes(k)||!Number.isInteger(v)||v<0)bad();for(const r of a.recent)if(!r||!kinds.includes(r.kind)||!Number.isFinite(r.time)||r.time<0||![0,1].includes(r.side)||typeof r.player!=='string'||typeof r.reason!=='string'||!Array.isArray(r.alternatives)||r.alternatives.length>3||r.alternatives.some(o=>!o||!kinds.includes(o.kind)||!Number.isFinite(o.value)))bad();}
 for(const a of e.actors||[])if(a.balanceState){const b=a.balanceState;if(!['at','until','level','direction'].every(k=>Number.isFinite(b[k]))||b.at<0||b.until<=b.at||b.until-b.at>2||b.level<0||b.level>1||Math.abs(b.direction)>Math.PI)bad();}
 for(const a of e.actors||[])if(a.keeperBody){const b=a.keeperBody;if(!['at','drop','facing','load','post'].every(k=>Number.isFinite(b[k]))||b.at<0||b.at>e.wall+.1||b.drop<0||b.drop>1||Math.abs(b.facing)>Math.PI+.001||Math.abs(b.load)>1||![-1,0,1].includes(b.post)||!['ready','tracking','post','butterfly','butterfly-slide','recovering'].includes(b.mode))bad();}
 for(const a of e.actors||[])if(a.skateState){const s=a.skateState;if(!Number.isFinite(s.at)||s.at<0||s.at>e.wall+.1||!Number.isFinite(s.heading)||Math.abs(s.heading)>Math.PI+.001||typeof s.backward!=='boolean')bad();}
 for(const a of e.actors||[])if(a.stickControl){const s=a.stickControl;if(!['at','heading','forward','lateral'].every(k=>Number.isFinite(s[k]))||s.at<0||s.at>e.wall+.1||Math.abs(s.heading)>Math.PI+.001||s.forward<0||s.forward>1.2||Math.abs(s.lateral)>.8||!['forehand','backhand','protect'].includes(s.mode))bad();}
 for(const a of e.actors||[])if(a.netFront){const s=a.netFront;if(!Number.isFinite(s.at)||s.at<0||s.at>e.wall+.1||!Number.isFinite(s.until)||s.until>e.time+1||!['screen','boxout','rebound'].includes(s.kind)||s.opponent!==null&&typeof s.opponent!=='string')bad();}
 for(const a of e.actors||[])if(a.motion)for(const key of ['drive','brake','curve'])if(a.motion[key]!==undefined&&(!Number.isFinite(a.motion[key])||a.motion[key]<(key==='curve'?-1:0)||a.motion[key]>1))bad();
 for(const a of e.actors||[])if(a.motion)for(const key of ['phase','distance'])if(a.motion[key]!==undefined&&(!Number.isFinite(a.motion[key])||a.motion[key]<0))bad();
 for(const a of e.actors||[])if(a.motion){const m=a.motion;if(m.start!==undefined&&(!Number.isFinite(m.start)||m.start<0||m.start>1))bad();if(m.stopSide!==undefined&&![-1,1].includes(m.stopSide))bad();}
 for(const a of e.actors||[])if(a.motion)for(const key of ['upperHeading','gazeHeading'])if(a.motion[key]!==undefined&&(!Number.isFinite(a.motion[key])||Math.abs(a.motion[key])>Math.PI+.001))bad();
 if(e.battle?.support&&(!Array.isArray(e.battle.support)||e.battle.support.length>2||new Set(e.battle.support.map(r=>r.side)).size!==e.battle.support.length||e.battle.support.some(r=>typeof r.id!=='string'||![0,1].includes(r.side)||!Number.isFinite(r.at)||r.at<0||r.at>e.time+.1)))bad();
 for(const t of e.teams||[])if(t.markingPlan){const p=t.markingPlan;if(!Number.isFinite(p.at)||!Number.isFinite(p.readAt)||p.at<0||p.readAt<p.at||p.readAt-p.at>1||!Array.isArray(p.marks)||p.marks.length>6||p.marks.some(r=>typeof r.id!=='string'||typeof r.threat!=='string')||new Set(p.marks.map(r=>r.id)).size!==p.marks.length||new Set(p.marks.map(r=>r.threat)).size!==p.marks.length)bad();}
 for(const t of e.teams||[])if(t.transitionSupport){const p=t.transitionSupport;if(typeof p.carrier!=='string'||!Number.isFinite(p.at)||p.at<0||!Number.isFinite(p.until)||p.until<p.at||p.until-p.at>1||!Array.isArray(p.players)||p.players.length!==2||p.players.some(id=>typeof id!=='string')||new Set(p.players).size!==2)bad();}
 for(const a of e.actors||[])if(a.keeperState){const k=a.keeperState;if(!['at','elapsed','seen','screen','drop','facing','recovery','error'].every(key=>Number.isFinite(k[key]))||k.at<0||k.elapsed<0||k.seen<0||k.drop<0||k.drop>1||k.screen<0||k.screen>1||['glove','blocker'].some(hand=>!k[hand]||!Number.isFinite(k[hand].lateral)||Math.abs(k[hand].lateral)>2||!Number.isFinite(k[hand].z)||k[hand].z<0||k[hand].z>2))bad();}
 for(const t of e.teams||[])if(t.attackPattern){const p=t.attackPattern;if(!['low-high','cycle','diagonal','give-go'].includes(p.kind)||!Number.isFinite(p.at)||!Number.isFinite(p.until)||p.until<p.at||p.until-p.at>(p.version===2?14:6)||!Number.isInteger(p.stage)||p.stage<0||p.stage>(p.version===2?6:2)||!Array.isArray(p.players)||p.players.length>(p.version===2?6:3)||p.players.some(id=>typeof id!=='string')||p.runnerTarget&&(!Number.isFinite(p.runnerTarget.x)||!Number.isFinite(p.runnerTarget.y)||p.runnerTarget.x<0||p.runnerTarget.x>60||p.runnerTarget.y<0||p.runnerTarget.y>30)||![-1,1].includes(p.lane))bad();}
 for(const t of e.teams||[]){const p=t.specialPlay;if(p&&(!['press','flank-swap','low-cycle'].includes(p.kind)||!Number.isFinite(p.at)||!Number.isFinite(p.until)||p.until<p.at||p.until-p.at>5||!Array.isArray(p.players)||p.players.length>2||p.players.some(id=>typeof id!=='string')||p.targets?.some(q=>!Number.isFinite(q.x)||!Number.isFinite(q.y)||q.x<0||q.x>60||q.y<0||q.y>30)))bad();}
 for(const a of e.actors||[])for(const key of ['supportPlan','carryPlan'])if(a[key]){const p=a[key];if(!Number.isFinite(p.until)||!p.target||!Number.isFinite(p.target.x)||!Number.isFinite(p.target.y)||p.target.x<0||p.target.x>60||p.target.y<0||p.target.y>30)bad();}
 for(const a of e.actors||[])if(a.supportPlan?.breakout){const p=a.supportPlan;if(p.breakout!==true||!p.anchor||!Number.isFinite(p.anchor.x)||!Number.isFinite(p.anchor.y)||p.anchor.x<0||p.anchor.x>60||p.anchor.y<0||p.anchor.y>30)bad();}
}
