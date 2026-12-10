"use strict";
// Abstract game simulation, not real medical estimates or advice.
function ensureMedical(){
 if(!state.careerStarted)return;
 if(!state.medical)state.medical={version:1,day:0,nextId:1,history:[],message:'',rng:Math.floor(attrSeed(`${managerClub()}:medical`)*4294967296),staff:{doctor:'Lagläkare',physio:'Fysioterapeut',skill:15}};
 for(const roster of [...Object.values(state.clubRosters),state.playerWorld?.freeAgents||[],state.juniors?.roster||[],aiAcademyPlayers()])for(const p of roster)if(!p.health)p.health={load:0,injury:null,clearance:'rest'};
}
function medicalRoll(){const s=state.medical;s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}
function medicalReady(p){return Boolean(p&&!internationalAway(p)&&(!p.health?.injury||(p.health.injury.remaining===0&&p.health.clearance!=='rest')));}
function medicalLimit(p){if(!p.health?.injury||p.health.clearance!=='limited')return Infinity;if(!MEDICAL_PROFILES[p.health.injury.type])return p.pos==='MV'?1800:600;const base=medicalProfile(p.health.injury).limited;return p.pos==='MV'?Math.max(1200,base*2):base;}
function medicalAvailable(p){return medicalReady(p)&&depthEligible(p)&&(!state.live||state.live.finished||(state.live.iceTime?.[p.id]||0)<medicalLimit(p));}
function medicalCanTrain(p){return !internationalAway(p)&&!p.health?.injury;}
function medicalExcused(p,required=900){return internationalAway(p)||Boolean(p.health?.injury||state.live?.medicalInjured?.includes(String(p.id)))&&(state.live?.iceTime?.[p.id]||0)<required;}
function medicalStatus(p){if(internationalAway(p))return 'På landslagsuppdrag';const i=p.health?.injury;if(!i)return 'Spelklar';return i.remaining>2?'Skadad':i.remaining>0?'Rehabilitering':p.health.clearance==='rest'?'Återgångsträning':p.health.clearance==='limited'?'Begränsad comeback':'Full comeback · förhöjd risk';}
function medicalRisk(p,hard=false){const h=p.health||{load:0},profile=h.injury?medicalProfile(h.injury):null,project=Math.max(-.25,Math.min(.1,clubProjectEffect('medicalRisk',0)));return Math.max(.5,1+(p.fatigue||0)/45+h.load/60+(hard?1:0)+(h.injury?(h.clearance==='full'?4:2)*(profile?.risk||1):0)+medicalHistoryRisk(p)+project);}
function medicalRiskLabel(p){const r=medicalRisk(p);return r>=4?'Hög':r>=2.5?'Förhöjd':'Normal';}
const MEDICAL_PROFILES={muscle:{name:'Muskelbesvär',min:5,max:14,rehab:0.9,limited:720,risk:1.35},joint:{name:'Ledbesvär',min:8,max:20,rehab:0.75,limited:540,risk:1.55},contusion:{name:'Kontusionsskada',min:3,max:9,rehab:1.15,limited:900,risk:1.15}};
function medicalProfile(i){return MEDICAL_PROFILES[i?.type]||MEDICAL_PROFILES.contusion;}
function medicalHistoryRisk(p){return Math.min(2,(p.health?.injuryHistory||[]).filter(x=>x.type&&x.type!=='contusion').length*.18);}

function medicalReport(title,body,playerId){const s=state.medical;s.history.unshift({id:s.nextId++,day:s.day,date:state.calendar?.date??null,club:managerClub(),title,body,playerId});s.history=s.history.slice(0,70);managerMessage(`medical:${s.nextId}`,title,body,'Medicinskt team',{link:'medical',...(playerId!==undefined?{playerId}:{})});}
function medicalNotice(text){state.medical.message=text;save();render();}
function injurePlayer(p,source='match',days=null){
 ensureMedical();if(!p||p.health.injury?.remaining>0)return false;
 if(source==='match')medicalQueueDecision(p,'injury');
 const setback=Boolean(p.health.injury),types=['muscle','joint','contusion'],type=setback?(p.health.injury.type||'muscle'):types[Math.floor(medicalRoll()*types.length)],profile=MEDICAL_PROFILES[type],duration=days??(profile.min+Math.floor(medicalRoll()*(profile.max-profile.min+1)));
 p.health.injuryHistory??=[];if(p.health.injury)p.health.injuryHistory.unshift({type:p.health.injury.type||type,date:state.calendar?.date||null,setback:true});p.health.injuryHistory=p.health.injuryHistory.slice(0,8);
 p.health.injury={type,name:setback?'Bakslag · '+profile.name:profile.name,remaining:duration,initial:duration,readiness:type==='joint'?45:type==='muscle'?50:60,source};p.health.clearance='rest';
 if(state.live&&!state.live.finished&&source==='match'){
   if(!state.live.medicalInjured)state.live.medicalInjured=[];state.live.medicalInjured.push(String(p.id));state.live.medicalPauseWanted=true;
   addEvent(`${p.name} måste lämna isen. Medicinska teamet tar över.`,'injury');
 }
 medicalReport(`${p.name}: ${setback?'bakslag':'skaderapport'}`,`${p.health.injury.name}. Preliminärt ${Math.max(1,duration-1)}–${duration+2} återhämtningsdagar till återgångsträning, därefter gradvis comeback. Prognosen följs upp dagligen.`,p.id);
 repairMedicalLines();return true;
}
// The spatial match already selected this game incident and its outcome.
// Write it without rolling again, pausing the old motor, or queuing a duplicate.
function medicalRecordSpatialInjury(p,event){
 const profile=Object.hasOwn(MEDICAL_PROFILES,event.profile)?MEDICAL_PROFILES[event.profile]:null;
 if(!p||!profile||!Number.isInteger(event.days)||event.days<profile.min||event.days>profile.max)return false;
 ensureMedical();
 if(p.health.injury?.remaining>0)return false;
 const type=event.profile,duration=event.days,prior=p.health.injury;
 p.health.injuryHistory??=[];
 if(prior)p.health.injuryHistory.unshift({type:prior.type||type,date:state.calendar?.date||null,setback:true});
 p.health.injuryHistory=p.health.injuryHistory.slice(0,8);
 p.health.injury={type,name:prior?'Bakslag · '+profile.name:profile.name,remaining:duration,initial:duration,
  readiness:type==='joint'?45:type==='muscle'?50:60,source:'match'};
 p.health.clearance='rest';
 if(isOwnPlayer(p))medicalReport(p.name+': '+(prior?'bakslag':'skaderapport'),
  p.health.injury.name+'. Spelaren lämnar matchtruppen; följ rehabiliteringen under Medicinskt team.',p.id);
 return true;
}
function medicalDay(session=null,sessionEffects=null){
 ensureMedical();const s=state.medical;ensureClub();s.day++;
 for(const p of [...Object.values(state.clubRosters).flat(),...(state.playerWorld?.freeAgents||[]),...(state.juniors?.roster||[]),...aiAcademyPlayers()]){
   if(internationalAway(p))continue;
   const h=p.health;
   if(!isOwnPlayer(p)){h.load*=.8;if(h.injury){if(h.injury.remaining>0)h.injury.remaining--;else{h.injury.readiness=Math.min(100,h.injury.readiness+15);if(h.injury.readiness===100){h.injury=null;h.clearance='rest';}}}continue;}
   // Use the participation decided before the pass. Post-pass fatigue must not
   // retroactively turn a completed hard session into delegated rest.
   const exposure=sessionEffects?.get(String(p.id))||(session?trainingSessionEffect(p,session):{rest:true,hard:false});
   const {rest,hard}=exposure;
   h.load=trainingClamp(h.load*(.8+(15-s.staff.skill)*.008)+(rest?0:hard?12:5));
   if(h.injury){const i=h.injury;
     if(i.remaining>0){i.remaining--;p.fatigue=Math.max(0,p.fatigue-12);if(i.remaining===0)medicalReport(`${p.name}: återgångsträning`,`${p.name} kan börja återgångsträna. Fortsatt återhämtning är det lugnaste alternativet. Du kan också välja en begränsad comeback under Medicinskt team.`,p.id);}
     else{const profile=medicalProfile(i);i.readiness=Math.min(100,i.readiness+(rest?15:10)*(.7+s.staff.skill/50)*profile.rehab);p.fatigue=Math.max(0,p.fatigue-10);
       if(i.readiness===100){h.injury=null;h.clearance='rest';medicalReport(`${p.name} är fullt återställd`,'Spelaren kan träna och spela normalt igen. Håll fortsatt koll på belastningen.',p.id);}
     }
   }else if(!rest&&medicalRoll()<.0004*medicalRisk(p,hard)){injurePlayer(p,'träning');}
 }
 repairMedicalLines();
}
function medicalAfterMatch(){
 // One abstract recovery day after the match; direct match play cannot freeze rehab.
 medicalDay();
}
function medicalExposure(players,seconds){
 const m=state.live;if(!m||m.finished||!Number.isFinite(seconds)||seconds<=0)return;
 let availabilityChanged=false;
 for(const p of players){
   if(!p.health||p.health.injury?.remaining>0)continue;
   p.health.load=trainingClamp(p.health.load+seconds/240);
   if(medicalRoll()<.00018*seconds/60*medicalRisk(p))injurePlayer(p,'match');
   else if((m.iceTime?.[p.id]||0)>=medicalLimit(p)){
     if(!m.medicalLimited)m.medicalLimited=[];
     if(!m.medicalLimited.includes(String(p.id))){availabilityChanged=true;medicalQueueDecision(p,'limit');m.medicalLimited.push(String(p.id));m.medicalPauseWanted=true;addEvent(`${p.name} har nått comebackens istidsgräns och vilar resten av matchen.`,'strategy');}
   }
 }
 if(availabilityChanged)repairMedicalLines();
}
function repairMedicalLines(){
 if(!state.lines)return;const used=new Set(),pool=managerRoster().filter(p=>p.pos!=='MV'&&medicalAvailable(p));
 for(const [key,size] of [['forwards',12],['defense',6]])state.lines[key]=Array.from({length:size},(_,i)=>{const p=pool.find(p=>samePlayerId(p.id,state.lines[key]?.[i]));if(!p||used.has(String(p.id)))return null;used.add(String(p.id));return p.id;});
 for(const key of ['forwards','defense'])for(let i=0;i<state.lines[key].length;i++)if(state.lines[key][i]===null){const p=pool.find(p=>!used.has(String(p.id))&&(key==='defense'?p.pos==='B':p.pos!=='B'));if(p){state.lines[key][i]=p.id;used.add(String(p.id));}}
 const selected=managerRoster().find(p=>samePlayerId(p.id,state.lines.goalie));
 if(!selected||selected.pos!=='MV'||!medicalAvailable(selected))state.lines.goalie=managerRoster().find(p=>p.pos==='MV'&&medicalAvailable(p))?.id??null;
}

function medicalUnit(players,size,position){
 const result=players.filter(medicalAvailable);
 if(result.length>=size)return result.slice(0,size);
 const pool=managerRoster().filter(p=>medicalAvailable(p)&&(position==='B'?p.pos==='B':!['MV','B'].includes(p.pos)));
 for(const p of pool)if(result.length<size&&!result.some(q=>samePlayerId(q.id,p.id)))result.push(p);
 return result;
}
function medicalMatchReady(){const ps=managerRoster().filter(medicalAvailable);return ps.some(p=>p.pos==='MV')&&ps.filter(p=>p.pos==='B').length>=2&&ps.filter(p=>!['MV','B'].includes(p.pos)).length>=3;}
function setMedicalClearance(id,mode){
 const p=managerRoster().find(p=>samePlayerId(p.id,id));if(!p?.health?.injury||p.health.injury.remaining>0||!['rest','limited','full'].includes(mode))return;
 if(state.live&&!state.live.finished)return medicalNotice('Comebackplanen låses under matchen. Justera den mellan matcher.');
 if(mode==='full'&&p.health.injury.readiness<85)return medicalNotice('Full comeback kräver minst 85 % matchberedskap. Välj mer återgångsträning eller begränsad istid.');
 p.health.injury.managerPlan={club:managerClub(),mode,date:state.calendar?.date||null};
 p.health.clearance=mode;repairMedicalLines();medicalNotice(`${p.name}: ${medicalStatus(p)}. ${mode==='limited'?`Högst ${p.pos==='MV'?30:10} minuter per match.`:mode==='full'?'Förhöjd risk för bakslag kvarstår tills spelaren är fullt återställd.':'Spelaren står över matcher tills du ändrar planen eller rehabiliteringen är klar.'}`);
}
function medicalCallUp(pos){
 if(!['MV','B','C','VF','HF'].includes(pos))return;
 if(state.live&&!state.live.finished)return medicalNotice('Juniorer ansluter mellan matcher.');
 const group=p=>pos==='MV'?p.pos==='MV':pos==='B'?p.pos==='B':!['MV','B'].includes(p.pos),limit=pos==='MV'?2:pos==='B'?6:12;
 if(managerRoster().filter(p=>group(p)&&medicalReady(p)).length>=limit)return medicalNotice('Du har redan tillräckligt många tillgängliga spelare i den positionsgruppen.');
 juniorEmergency(pos);
}
function medicalConcede(){
 const m=state.live;if(!m||m.finished||medicalMatchReady())return;
 m.analysisAbandoned=true;analysisEvent('decider','opponent','Matchen avbröts på grund av spelarbrist.');
 m.opp=Math.max(5,m.hv+1,m.opp);addEvent('Matchen avbryts: för få tillgängliga spelare. Förlust registreras.','period');finishMatch(false);
}
function medicalPlayerPanel(p){
 if(!isOwnPlayer(p)&&!(state.juniors?.roster||[]).some(q=>samePlayerId(q.id,p.id)))return '<p>Medicinska uppgifter är inte tillgängliga för externa spelare.</p>';
 const h=p.health;if(!h)return '';const i=h.injury;
 return `<section class="medical-player-panel"><h3>${medicalStatus(p)}</h3><p>Belastning ${Math.round(h.load)}/100 · Skaderisk: ${medicalRiskLabel(p)}</p>${i?`<p>${i.name} · ${i.remaining>0?`Ungefär ${Math.max(1,i.remaining-1)}–${i.remaining+2} återhämtningsdagar till återgångsträning.`:`Matchberedskap ${i.readiness} %. Fortsatt återgångsträning förbättrar beredskapen.`}</p>${i.remaining===0&&isOwnPlayer(p)?`<div class="medical-actions">${[['rest','Vila vidare'],['limited','Begränsad comeback'],['full','Full comeback']].map(([mode,label])=>`<button class="btn secondary" onclick="setMedicalClearance('${p.id}','${mode}')" ${mode==='full'&&i.readiness<85?'disabled':''}>${label}</button>`).join('')}</div>`:''}`:'<p>Följ ork och belastning. Återhämtning minskar risken men kan inte förhindra alla skador.</p>'}</section>`;
}
function medicalView(){return developmentMedicalView();}
function legacyMedicalView(){
 ensureMedical();const ps=managerRoster(),injured=ps.filter(p=>p.health.injury),s=state.medical;
 return `<section class="medical-page"><header class="daily-heading"><div><span class="career-eyebrow">MEDICINSKT TEAM</span><h1>Tillbaka till isen.</h1><p>${s.staff.doctor} och ${s.staff.physio} följer belastning, rehabilitering och comeback.</p></div><button class="btn secondary" onclick="trainingOpen('training')">Planera återhämtning</button></header><div class="medical-summary"><div><span>Tillgängliga</span><strong>${ps.filter(medicalReady).length} / ${ps.length}</strong></div><div><span>Skada eller återgång</span><strong>${injured.length}</strong></div><div><span>Hög belastningsrisk</span><strong>${ps.filter(p=>medicalRiskLabel(p)==='Hög').length}</strong></div></div>${s.message?`<p class="medical-notice" role="status">${trainingSafe(s.message)}</p>`:''}<p>Rehabiliteringen går framåt med träningsdagar, matchdagar och försäsongsveckor. Prognoserna är ungefärliga. Spelare i rehabilitering följer ett eget lätt program i stället för lagets hårda pass.</p>${state.live&&!state.live.finished&&!medicalMatchReady()?'<div class="medical-notice"><p>För få tillgängliga spelare för att fortsätta: minst en målvakt, två backar och tre forwards krävs.</p><button class="btn" onclick="medicalConcede()">Avbryt matchen – registrera förlust</button></div>':''}<h2>Skador & comeback</h2>${injured.map(p=>`<article class="medical-case"><header><h3>${playerReference(p.id,p.name)} · ${p.pos}</h3><button class="btn secondary" onclick="selectPlayer('${p.id}')">Spelarprofil</button></header>${medicalPlayerPanel(p)}</article>`).join('')||'<p>Ingen spelare är skadad eller under återgång just nu.</p>'}<h2>Belastningsöversikt</h2><div class="medical-workload">${[...ps].sort((a,b)=>medicalRisk(b)-medicalRisk(a)).map(p=>`<div><button onclick="selectPlayer('${p.id}')">${trainingSafe(p.name)}</button><span>${Math.round(100-p.fatigue)} % ork</span><span>${Math.round(p.health.load)}/100 belastning</span><strong>${medicalRiskLabel(p)}</strong></div>`).join('')}</div><section class="medical-reserves"><h2>Ge juniorerna chansen</h2><p>Vid färre än två tillgängliga målvakter, sex backar eller tolv forwards kan du flytta upp en tillgänglig spelare ur ditt juniorlag. Avtal och löneutrymme kontrolleras under Juniorer & talanger. Ett kortare lag kan spela, men belastningen fördelas på färre spelare.</p><div class="medical-actions">${['MV','B','C','VF','HF'].map(pos=>`<button class="btn secondary" onclick="medicalCallUp('${pos}')">Flytta upp ${pos}</button>`).join('')}</div><button class="btn secondary" onclick="trainingOpen('lines')">Se över kedjorna</button></section><h2>Medicinska rapporter</h2>${s.history.slice(0,15).map(e=>`<article class="medical-report"><span>Återhämtningsdag ${e.day}</span><h3>${trainingSafe(e.title)}</h3><p>${trainingSafe(e.body)}</p></article>`).join('')||'<p>Här samlas skadebesked och uppföljningar.</p>'}<p class="training-note">Skador, tidsprognoser och risknivåer är förenklade speldata. Även motståndarnas skador simuleras.</p></section>`;
}

// Keep the coach's decision across navigation and saved matches. Line repair is
// provisional: the clock cannot restart until every incident is acknowledged.
function medicalPending(){return !state.live?.finished?state.live?.medicalDecisions?.[0]:null;}
function medicalQueueDecision(p,reason){
 const m=state.live;if(!m||m.finished||!isOwnPlayer(p))return;
 const slots=[];
 for(const key of ['forwards','defense'])for(const [index,id] of (state.lines?.[key]||[]).entries())if(samePlayerId(id,p.id))slots.push({key,index});
 if(samePlayerId(state.lines?.goalie,p.id))slots.push({key:'goalie',index:0});
 const used=new Set([...(state.lines?.forwards||[]),...(state.lines?.defense||[]),state.lines?.goalie].map(String));
 const special={};for(const key of ['pp1','pp2','pk1','pk2'])if((state.specialTeams?.[key]||[]).some(id=>samePlayerId(id,p.id)))special[key]=[...state.specialTeams[key]];
 m.medicalDecisions??=[];
 if(!m.medicalDecisions.some(d=>samePlayerId(d.playerId,p.id)))m.medicalDecisions.push({playerId:p.id,name:p.name,pos:p.pos,reason,slots,special,bench:managerRoster().filter(q=>!used.has(String(q.id))&&medicalAvailable(q)).map(q=>q.id)});
 m.medicalEditing=false;m.medicalPauseWanted=true;
}
function medicalDecisionCandidates(d){return managerRoster().filter(p=>medicalAvailable(p)&&!samePlayerId(p.id,d.playerId)&&(d.pos==='MV'?p.pos==='MV':d.pos==='B'?p.pos==='B':!['MV','B'].includes(p.pos)));}
function medicalDecisionOpen(){if(!medicalPending())return;state.live.running=false;clearTimeout(matchTimer);state.live.medicalEditing=false;save();render();}
function medicalDecisionEdit(page){if(!['lines','tactics'].includes(page)||!medicalPending())return;state.live.running=false;state.live.medicalEditing=true;deskNavigate(page);}
function medicalDecisionAccept(id=null){
 const d=medicalPending();if(!d)return;
 if(id!==null){
  const p=medicalDecisionCandidates(d).find(p=>samePlayerId(p.id,id));if(!p)return;
  for(const slot of d.slots){
   if(slot.key==='goalie'){state.lines.goalie=p.id;continue;}
   const row=state.lines[slot.key],other=row.findIndex(v=>samePlayerId(v,p.id));
   if(other>=0)[row[slot.index],row[other]]=[row[other],row[slot.index]];else row[slot.index]=p.id;
  }
  // Keep other coaching edits. Replace the injured role when still present,
  // otherwise replace the provisional addition made by special-unit repair.
  for(const [key,before] of Object.entries(d.special||{})){
   const row=state.specialTeams[key];if(!row||row.some(v=>samePlayerId(v,p.id)))continue;
   let index=row.findIndex(v=>samePlayerId(v,d.playerId));
   if(index<0)index=row.findIndex(v=>!before.some(id=>samePlayerId(id,v)));
   if(index<0)index=Math.min(before.findIndex(v=>samePlayerId(v,d.playerId)),row.length-1);
   if(index>=0)row[index]=p.id;
  }
 }
 repairMedicalLines();ensureSpecialTeams();
 state.live.medicalDecisions.shift();state.live.medicalEditing=false;state.live.running=false;state.live.medicalPauseWanted=false;
 if(studioActive())studioSyncPlans();
 save();render();
}
function medicalRenderDecision(){
 const root=document.getElementById('medical-decision-root');if(!root)return;
 const previous=document.getElementById('medical-decision-dialog');if(previous?.open&&previous.close)previous.close();
 const d=medicalPending();root.innerHTML='';if(!d||careerScreen)return;
 state.live.running=false;
 if(state.live.medicalEditing){root.innerHTML='<aside class="medical-decision-reminder"><strong>Matchen är pausad – spelarbyte behöver bekräftas.</strong> <button onclick="medicalDecisionOpen()">Tillbaka till skaderutan</button></aside>';return;}
 const p=managerRoster().find(p=>samePlayerId(p.id,d.playerId)),candidates=medicalDecisionCandidates(d);
 const slots=d.slots.map(s=>s.key==='goalie'?'Målvakt':s.key==='defense'?`Backpar ${Math.floor(s.index/2)+1}`:`Kedja ${Math.floor(s.index/3)+1}`).join(', ');
 const current=d.slots.map(s=>s.key==='goalie'?state.lines.goalie:state.lines[s.key][s.index]).map(id=>managerRoster().find(p=>samePlayerId(p.id,id))?.name||'Tom plats').join(', ');
 const bench=candidates.filter(p=>d.bench.some(id=>samePlayerId(id,p.id)));
 const choice=bench.length?`<label for="medical-replacement">Välj en bänkspelare</label><select id="medical-replacement">${bench.map(p=>`<option value="${haEscape(p.id)}">${haEscape(p.name)} · ${haEscape(p.pos)}</option>`).join('')}</select><button class="primary" onclick="medicalDecisionAccept(document.getElementById('medical-replacement').value)">Sätt in vald spelare</button>`:'<p>Ingen tillgänglig bänkspelare på samma position. Du kan ändra kedjorna och fördela om istiden.</p>';
 root.innerHTML=`<dialog id="medical-decision-dialog" class="medical-decision" aria-labelledby="medical-decision-title" oncancel="event.preventDefault()"><p class="medical-decision-kicker">MATCHEN ÄR PAUSAD</p><h2 id="medical-decision-title">${haEscape(d.name)} ${d.reason==='limit'?'måste vila':'är skadad'}</h2><p>${d.reason==='limit'?'Spelaren har nått comebackens istidsgräns.':haEscape(p?.health?.injury?.name||'Medicinsk bedömning pågår')+'.'} Spelaren kan inte fortsätta matchen.</p><p>${haEscape(slots||'Matchtruppen')}. ${current?'Nuvarande ersättare: '+haEscape(current)+'.':''}</p>${choice}<div class="medical-decision-actions"><button onclick="medicalDecisionEdit('lines')">Ändra kedjor och laguppställning</button><button onclick="medicalDecisionEdit('tactics')">Ändra taktik</button><button onclick="medicalDecisionAccept()">Bekräfta nuvarande uppställning</button></div><p>Matchen förblir pausad efter ditt val. ${state.live.medicalDecisions.length>1?`${state.live.medicalDecisions.length} spelarbesked behöver hanteras.`:''}</p></dialog>`;
 const dialog=document.getElementById('medical-decision-dialog');
 try{if(dialog?.showModal)dialog.showModal();else dialog?.setAttribute('open','');}
 catch{dialog?.setAttribute('open','');}
}
