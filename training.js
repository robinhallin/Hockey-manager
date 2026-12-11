"use strict";

const TRAINING_SESSIONS = {
  recovery:{name:'Återhämtning',tag:'ÅTERSTÄLL',description:'Återfå ork. Ingen attributträning.',keys:[]},
  skills:{name:'Teknik & avslut',tag:'UTVECKLA',description:'Passningar, puckkontroll och avslut.',keys:['shooting','passing','puckControl']},
  physical:{name:'Skridskor & fysik',tag:'BYGG',description:'Skridskoåkning, uthållighet och arbetskapacitet.',keys:['skating','stamina','workRate']},
  tactics:{name:'Taktiskt samspel',tag:'SPELSÄTT',description:'Beslut, positionering och trygghet i matchplanen.',keys:['decisions','positioning','vision']},
  powerplay:{name:'Powerplay',tag:'SPECIAL TEAMS',description:'Passningsvägar, avslut och förberedelse i överläge.',keys:['passing','shooting','vision']},
  penaltykill:{name:'Boxplay',tag:'SPECIAL TEAMS',description:'Positionering, disciplin och förberedelse i underläge.',keys:['positioning','discipline','workRate']},
  matchprep:{name:'Matchförberedelse',tag:'MATCHDAG −1',description:'Lättare pass med fokus på nästa motståndare och matchplanen.',keys:['decisions','composure']}
};
const TRAINING_FOCUSES = {Balanserad:null,Skott:'shooting',Passningar:'passing',Försvar:'positioning',Fysik:'stamina',Skridskoåkning:'skating',Tekningar:'faceoffs',Spelförståelse:'vision',Disciplin:'discipline',Reflexer:'reflexes',Returkontroll:'reboundControl',Sidled:'movement'};
const DEVELOPMENT_ROLE_PLANS={
 creator:{name:'Bli spelfördelare',keys:['passing','vision','decisions'],target:'Skapa spel och fatta bättre puckbeslut.'},carrier:{name:'Bli pucktransportör',keys:['puckControl','skating','decisions'],target:'Klara press och transportera puck genom zoner.'},finisher:{name:'Bli avslutare',keys:['shooting','composure','positioning'],target:'Hitta och utnyttja bättre avslutslägen.'},retriever:{name:'Bli puckvinnare',keys:['workRate','checking','strength'],target:'Återvinna puck och hålla anfall vid liv.'},twoWay:{name:'Bli tvåvägsspelare',keys:['positioning','decisions','workRate'],target:'Ta större ansvar i båda riktningar.'},firstPass:{name:'Bli uppspelsback',keys:['passing','vision','decisions'],target:'Starta uppspel med bättre förstapass.'},anchor:{name:'Bli defensivt ankare',keys:['positioning','checking','decisions'],target:'Skydda mitten och säkra bakom pucken.'},activeD:{name:'Bli offensivt aktiv back',keys:['skating','puckControl','passing'],target:'Bidra högre upp i banan utan att tappa puckkontroll.'}
};
// Recommend an age-appropriate role from the player's current attributes.
// This is advisory: the manager's selected training plan remains unchanged.
function veteranRoleRecommendation(p){
 if(!p||p.age<32||p.pos==='MV')return null;
 const group=p.pos==='B'?'defense':'forwards',a=ensurePlayerAttributes(p);
 const candidates=Object.entries(DEVELOPMENT_ROLE_PLANS).filter(([key])=>PLAYER_TASKS[key]?.groups.includes(group)).map(([to,plan])=>({to,value:plan.keys.reduce((sum,key)=>sum+(a[key]||0),0)/plan.keys.length}));
 return candidates.sort((a,b)=>b.value-a.value)[0]||null;
}
function playerRoleSuitability(p,key){const plan=DEVELOPMENT_ROLE_PLANS[key];if(!plan)return 0;const a=ensurePlayerAttributes(p),keys=plan.keys.filter(k=>Object.hasOwn(a,k));return keys.length?keys.reduce((n,k)=>n+a[k],0)/keys.length:0;}
function youngRoleRecommendation(p){
 if(!p||p.pos==='MV'||p.age>24)return null;const group=p.pos==='B'?'defense':'forwards',keys=Object.keys(DEVELOPMENT_ROLE_PLANS).filter(k=>PLAYER_TASKS[k]?.groups.includes(group)),ranked=keys.map(k=>({key:k,value:playerRoleSuitability(p,k)})).sort((a,b)=>b.value-a.value),current=p.developmentRolePlan,currentValue=current?playerRoleSuitability(p,current):0;
 if(!ranked[0]||ranked[0].key===current||ranked[0].value<12.5||current&&ranked[0].value<currentValue+1)return null;
 const plan=DEVELOPMENT_ROLE_PLANS[ranked[0].key],growth=plan.keys.reduce((n,k)=>n+Math.max(0,(p.attributes?.[k]||0)-(p.developmentRoleBaseline?.[k]||p.developmentReview?.baseline?.[k]||p.trainingBaseline?.[k]||p.attributes?.[k]||0)),0);
 if(growth<2)return null;return {from:current,to:ranked[0].key,name:plan.name,value:ranked[0].value,growth,reason:`Spelarens egenskaper för ${plan.name.toLowerCase()} har utvecklats tydligt sedan senaste uppföljningen.`};
}
function youngRoleReview(p){
 const r=youngRoleRecommendation(p);if(!r||p.lastYoungRoleRecommendation===r.to)return;p.lastYoungRoleRecommendation=r.to;
 managerMessage(`young-role:${state.season.year}:${p.id}:${r.to}`,`${p.name}: rollen kan utvecklas`,`${r.reason} Staben rekommenderar att du överväger ${r.name}. Det är ett råd; nuvarande utvecklingsplan ändras inte automatiskt.`,'Spelarutveckling',{playerId:p.id,link:'training'});
}
function developmentRolePlan(p){return DEVELOPMENT_ROLE_PLANS[p.developmentRolePlan]||null;}
function setDevelopmentRolePlan(id,key){
 const p=findPlayerAnywhere(id),group=p?.pos==='B'?'defense':'forwards';
 if(!p||(!isOwnPlayer(p)&&!juniorPlayers().includes(p))||state.live&&!state.live.finished||key&&(!DEVELOPMENT_ROLE_PLANS[key]||p.pos==='MV'||!PLAYER_TASKS[key]?.groups.includes(group)))return false;
 developmentReviewMigrate(p);p.developmentRolePlan=key||null;
 p.developmentRoleBaseline={...p.attributes};p.developmentRoleDate=state.calendar.date;
 if(isOwnPlayer(p)&&(!p.developmentReview||p.developmentReview.club!==managerClub()))developmentReviewStart(p.id,false);
 save();render();return true;
}
function developmentRoleProgress(p){const plan=developmentRolePlan(p);if(!plan)return null;const a=ensurePlayerAttributes(p),values=plan.keys.filter(k=>Object.hasOwn(a,k)).map(k=>a[k]),baseline=p.developmentRoleBaseline||p.developmentReview?.baseline||p.trainingBaseline||a;return {plan,average:values.length?values.reduce((n,v)=>n+v,0)/values.length:0,changes:plan.keys.reduce((n,k)=>n+Math.max(0,(a[k]||0)-(baseline[k]||a[k]||0)),0)};}
const TRAINING_PRESETS = {
  balanced:{name:'Balanserad vecka',plan:[['recovery','light'],['skills','normal'],['matchprep','light']]},
  youth:{name:'Utveckla talanger',plan:[['skills','normal'],['physical','normal'],['matchprep','light']]},
  fresh:{name:'Fräscha ben',plan:[['recovery','light'],['tactics','light'],['recovery','light']]},
  special:{name:'Special teams',plan:[['recovery','light'],['powerplay','normal'],['penaltykill','light']]}
};
let trainingPosition='all';
function trainingClamp(n,lo=0,hi=100){return Math.max(lo,Math.min(hi,n));}
function trainingSignature(){const base=[state.tactic,state.tacticalPlan?.forecheck,state.tacticalPlan?.tempo].join(':');return state.tacticalPlan?.attackStyle&&state.tacticalPlan.attackStyle!=='control'?base+':'+state.tacticalPlan.attackStyle:base;}
function trainingPlan(name='balanced'){return TRAINING_PRESETS[name].plan.map(([type,intensity])=>({type,intensity}));}
function managerMessagePriority(m){
 if(m.decisionType&&!m.resolved)return 'decision';
 if(m.priority==='high'||['Styrelsen','Medicinskt team'].includes(m.category)&&m.required)return 'recommendation';
 if(['Veckoplanering','Motståndsanalys','Chefsscout','Junioransvarig','Spelarutveckling'].includes(m.category))return 'recommendation';
 return 'information';
}
function managerMessage(key,title,body,category='Tränarteam',extra={}){
  const t=state.training;if(!t||t.messages.some(m=>m.key===key))return;
  if(Array.isArray(title)){extra={...extra,titleParts:title};title=referencePlainText(title);}
  if(Array.isArray(body)){extra={...extra,bodyParts:body};body=body.map(part=>typeof part==='string'?part:part.text||'').join('');}
  t.messages.unshift({id:t.nextMessageId++,key,title,body,category,round:state.round,day:t.day,date:state.calendar?.date,read:false,...extra});
  if(t.messages.length>180){const index=t.messages.findLastIndex(m=>m.read&&!m.decisionType);if(index>=0)t.messages.splice(index,1);}
}
function ensureTrainingData(){
  if(!state.careerStarted)return;
  ensureAssessmentData();
  const initial=!state.training;
  if(initial)state.training={version:1,round:state.round,day:0,plan:trainingPlan(),logs:[],history:[],messages:[],nextMessageId:1,selectedMessage:null,promises:[],lastMatchRound:0,matchMinutes:{},familiarity:{[trainingSignature()]:45},powerplay:40,penaltykill:40};
  const t=state.training;
  // Migrate the older office flag once; the training owner is authoritative.
  t.recoveryOwner??=state.office2?.delegation?.training?'staff':'manager';
  for(const staff of state.staff)if(!Number.isFinite(staff.coaching))staff.coaching=staff.id==='goalie'?16:staff.id==='assistant'?14:8;
  for(const p of managerRoster()){
    ensurePlayerAttributes(p);
    if(!validPlayerFocus(p,p.developmentFocus))p.developmentFocus='Balanserad';
    if(!p.trainingProgress){p.trainingProgress={};if(p.developmentProgress>0)p.trainingProgress[trainingTarget(p)]=trainingClamp(p.developmentProgress,0,99.9);}
    if(!p.trainingBaseline)p.trainingBaseline={...p.attributes};
    if(!p.trainingLoad)p.trainingLoad='normal';
    developmentReviewMigrate(p);
  }
  if(t.round!==state.round){t.round=state.round;t.day=0;t.logs=[];t.lockedRound=null;}
  calendarTrainingPlan(t);
  if(initial){
    if(state.live&&!state.live.finished&&(state.live.running||state.live.minute>0||state.live.second>0||state.live.period>1)){t.day=trainingDays();t.lockedRound=state.round;}
    managerMessage('welcome','Välkommen till tränarvardagen','Mellan omgångarna har du daterade träningsdagar. Planera lagets pass och spelarnas individuella fokus. Kalendern visar hela månaden. Avsluta dagen genomför dagens pass och går exakt en dag framåt. Rapporter samlas i inkorgen och samtal som kräver svar stoppar tiden.','Assisterande tränare',{link:'training'});
  }
  if(!t.newsSeen)t.newsSeen=[...(state.news||[])];
  for(const text of (state.news||[]).slice(0,12).reverse()){
    if(typeof text!=='string'||t.newsSeen.includes(text))continue;
    t.newsSeen.unshift(text);
    const transfer=/bud|kontrakt|värv/i.test(text);
    managerMessage(`news:${t.nextMessageId}`,transfer?'Besked från sportchefen':'Nytt från klubben',text,transfer?'Sportchef':'Klubbnyheter',{link:transfer?'transfers':'news'});
  }
  t.newsSeen=t.newsSeen.slice(0,300);
  if(t.briefRound!==state.round){
    t.briefRound=state.round;
    if(opponent()!=='Ingen match'){
      const tired=managerRoster().filter(p=>p.fatigue>=60);
      managerMessage(`brief:${state.round}`,`Planera inför ${opponent()}`,`${tired.length} spelare har mindre än 40 % ork. ${tired.length?'Lägg in återhämtning eller individuell vila innan du höjer belastningen.':'Truppen är redo för en ny träningsperiod.'} Nästa motståndare: ${opponent()}.`,'Veckoplanering',{link:'training'});
      if(state.round>1&&state.round%3===1)createPlayerConversation();
      if(state.round>1&&state.round%4===1&&state.season?.phase==='regular'){
        const goals=boardProgress();
        managerMessage(`board:${state.round}`,'Styrelsens avstämning',goals.map(g=>`${g.title}: ${g.status}. ${g.detail}.`).join('\n'),'Styrelsen',{link:'board'});
      }
    }
  }
}
function currentTrainingFamiliarity(){const t=state.training;return t?(t.familiarity[trainingSignature()]??20):45;}
function trainingMatchBonus(){
  const t=state.training;if(!t)return 0;
  let bonus=(currentTrainingFamiliarity()-45)/25;
  const m=state.live;
  if(m&&StudioHockey.penaltyCount(m.penaltiesOpp)>StudioHockey.penaltyCount(m.penaltiesHV))bonus+=(t.powerplay-40)/30;
  if(m&&StudioHockey.penaltyCount(m.penaltiesHV)>StudioHockey.penaltyCount(m.penaltiesOpp))bonus+=(t.penaltykill-40)/30;
  return bonus;
}
function trainingOpen(page){deskNavigate(page);}
function validPlayerFocus(p,key){return key==='Balanserad'||Boolean(TRAINING_FOCUSES[key]&&Object.hasOwn(ensurePlayerAttributes(p),TRAINING_FOCUSES[key]));}
function focusOptions(p){return Object.keys(TRAINING_FOCUSES).filter(key=>validPlayerFocus(p,key));}
function trainingTarget(p,session='skills'){
  const a=ensurePlayerAttributes(p),focus=TRAINING_FOCUSES[p.developmentFocus],rolePlan=developmentRolePlan(p);
  if(rolePlan&&p.developmentFocus==='Balanserad'){const keys=rolePlan.keys.filter(k=>Object.hasOwn(a,k));if(keys.length)return keys.slice().sort((x,y)=>(p.trainingProgress?.[x]||0)-(p.trainingProgress?.[y]||0)||a[x]-a[y])[0];}
  if(p.academy&&p.developmentFocus==='Balanserad')return juniorTarget(p);
  if(focus&&Object.hasOwn(a,focus))return focus;
  const keys=p.pos==='MV'?['reflexes','positioning','reboundControl','movement','handling','composure']:TRAINING_SESSIONS[session].keys;
  const available=keys.filter(key=>Object.hasOwn(a,key));
  // A stable rotation avoids turning every balanced player into the same profile.
  return available.length?available[(state.round+state.training.day+Math.floor(attrSeed(p.id)*10))%available.length]:Object.keys(a)[0];
}
function trainingGrowth(p,key,points,source='Träningsarbete'){
  if(p.academy)p.academy.cursor++;
  if(!developmentAdvance(p,key,points,source))return false;
  const label=(p.pos==='MV'?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES)[key];
  assistantRecordGrowth(p,key);
  return true;
}
function developmentMatchContext(p,seconds,{level=null,roleFit=1,environment='senior',coach=13}={}){
 const ability=matchAttributeRating(p),target=level??(leagueOf(managerClub())==='SHL'?14:12),challenge=Math.max(.45,Math.min(1.2,1-Math.abs(ability-target)/18));
 const meaningful=Math.max(.35,Math.min(1.25,seconds/900)),fit=Math.max(.55,Math.min(1.15,roleFit));
 const age=p.age<=20?1.25:p.age<=23?1.12:p.age<=28?.8:.45,staff=Math.max(.75,Math.min(1.2,coach/13));
 return {factor:challenge*meaningful*fit*age*staff,challenge,meaningful,fit,age,staff,environment};
}
function developmentPathRecord(p,context,seconds,source){
 const d=ensureDevelopment(p);d.pathHistory??=[];
 d.pathHistory.unshift({date:state.calendar?.date||null,year:state.season?.year||2026,environment:context.environment,seconds,challenge:Math.round(context.challenge*100),roleFit:Math.round(context.fit*100),factor:Math.round(context.factor*100),source});
 d.pathHistory=d.pathHistory.slice(0,20);
}
function grantMatchDevelopment(p,seconds){
 if(!state.training||seconds<300)return;
 const key=trainingTarget(p),index=p.pos==='B'?state.lines.defense.findIndex(id=>samePlayerId(id,p.id)):state.lines.forwards.findIndex(id=>samePlayerId(id,p.id)),role=p.pos==='MV'?'G':lineupRole(p.pos==='B'?'defense':'forwards',Math.max(0,index)),roleFit=positionFit(p,role);
 const coach=state.staff.find(s=>s.id===(p.pos==='MV'?'goalie':'assistant'))?.coaching||13,context=developmentMatchContext(p,seconds,{level:leagueOf(managerClub())==='SHL'?14:12,roleFit,environment:'senior',coach});
 trainingGrowth(p,key,3.1*context.factor,'Matchvana (senior · roll och nivå)');developmentPathRecord(p,context,seconds,'A-lagsmatch');
}
function setTrainingSession(index,key,value){
  ensureTrainingData();const t=state.training;
  if(!t||!Number.isInteger(index)||index<t.day||index>=trainingDays()||t.lockedRound===state.round)return;
  if(key==='type'&&TRAINING_SESSIONS[value])t.plan[index].type=value;
  else if(key==='intensity'&&['light','normal','hard'].includes(value))t.plan[index].intensity=value;
  else return;
  if(state.calendar)state.calendar.plans[calAdd(state.calendar.date,index-t.day)]={...t.plan[index]};
  save();render();
}
function applyTrainingPreset(name){
  ensureTrainingData();if(!TRAINING_PRESETS[name]||state.training.lockedRound===state.round)return;
  const plan=trainingPlan(name);for(let i=state.training.day;i<trainingDays();i++)state.training.plan[i]={...plan[i%plan.length]};
  if(state.calendar)for(let i=state.training.day;i<trainingDays();i++)state.calendar.plans[calAdd(state.calendar.date,i-state.training.day)]={...state.training.plan[i]};
  save();render();
}
function setIndividualLoad(id,value){
  if(!['normal','light','rest'].includes(value))return;
  const p=managerRoster().find(p=>samePlayerId(p.id,id));if(!p)return;
  p.trainingLoad=value;p.trainingManualDate=state.calendar?.date;delete p.trainingReturn;save();render();
}
function pendingManagerDecision(){return state.training?.messages.find(m=>m.decisionType&&!m.resolved);}
function runTrainingSession(){
  if(!managerEmployed())return false;
  ensureTrainingData();const t=state.training;
  if(!t||t.day>=trainingDays()||t.lockedRound===state.round||state.live&&!state.live.finished||state.calendar?.completedMatchDate===state.calendar?.date||(opponent()==='Ingen match'&&state.season.phase!=='preseason')||pendingManagerDecision())return false;
  trainingReturnDay();assistantPrepareTraining();trainingDelegateRecovery();
  const session=t.plan[t.day],definition=TRAINING_SESSIONS[session.type];
  const projection=trainingTeamProjection(session),effects=new Map(projection.rows.map(r=>[String(r.player.id),r.effect]));
  const {trained,resting}=projection,before=projection.fatigueBefore,after=projection.fatigueAfter;
  let improvements=0;
  profileDevelopmentCapture();
  for(const {player:p,effect,before:previous} of projection.rows){
    p.fatigue=effect.fatigue;
    const key=effect.rest?null:trainingTarget(p,session.type);
    if(!effect.rest&&trainingGrowth(p,key,effect.points))improvements++;
    trainingPlanRecord(p,session,effect,previous,key);
  }
  t.familiarity[projection.signature]=projection.after.familiarity;
  t.powerplay=projection.after.powerplay;t.penaltykill=projection.after.penaltykill;
  const log={date:state.calendar?.date,round:state.round,day:t.day+1,type:session.type,intensity:session.intensity,trained,resting,before,after,improvements};
  coachTrainingDone(log);t.logs.push(log);t.history.unshift(log);t.history=t.history.slice(0,60);t.day++;
  rivalStoryTraining(session);
  trainSocialPairs(session);
  profileTraitPracticeSession(session,new Set(projection.rows.filter(row=>!row.effect.rest).map(row=>String(row.player.id))));
  juniorTraining(session,`${state.season.year}:${state.calendar?.date||state.round}:${t.day}`);
  medicalDay(session,effects);
  trainingRecordEvidence(log,projection);
  if(t.day===trainingDays())createOpponentBrief();
  if(state.calendar)calendarStep(true);
  return true;
}
function executeTrainingPeriod(){calendarContinue();}
function managerContinue(){calendarContinue();}
function lockTrainingForMatch(){
  ensureTrainingData();const t=state.training;if(!t||t.lockedRound===state.round)return;
  if(t.day<trainingDays())managerMessage(`skip:${state.round}`,'Du går direkt till match',`${trainingDays()-t.day} planerade träningspass genomfördes inte. De ger ingen träningseffekt. Du kan planera nästa period efter matchen.`,'Tränarteam');
  t.lockedRound=state.round;t.day=trainingDays();
}
function createOpponentBrief(){
 const name=opponent(),c=rivalsClubState(name);if(!c)return;
 managerMessage(`opponent:${state.round}`,`Inför ${name}`,rivalBriefText(name),'Motståndsanalys',{link:'opponents'});
}

function createPlayerConversation(){
  if(pendingManagerDecision())return;
  const t=state.training;
  const candidate=managerRoster().filter(p=>p.pos!=='MV'&&!playerLoan(p)&&(!p.recruitmentPromise||p.recruitmentPromise.resolved)&&!t.promises.some(v=>samePlayerId(v.playerId,p.id)&&!v.resolved)).sort((a,b)=>(a.happiness||70)-(b.happiness||70)||(t.matchMinutes[a.id]||0)-(t.matchMinutes[b.id]||0)).find(p=>(p.happiness||70)<65||(p.age<=23&&(t.matchMinutes[p.id]||0)<1800));
  if(!candidate)return;
  managerMessage(`talk:${state.round}`,playerHeadline(candidate,' vill prata om sin roll'),'Jag vill få mer ansvar. Kan du ge mig minst 15 minuters istid i två av de tre kommande matcherna?','Spelarsamtal',{playerId:candidate.id,decisionType:'minutes'});
}
function answerPlayerConversation(id,answer){
  ensureTrainingData();const t=state.training,m=t.messages.find(x=>x.id===id);
  if(!m||m.resolved||m.decisionType!=='minutes'||!['promise','honest'].includes(answer))return;
  const p=managerRoster().find(p=>samePlayerId(p.id,m.playerId));
  if(!p){m.resolved=true;m.outcome='Spelaren har lämnat klubben.';save();render();return;}
  m.resolved=true;m.read=true;
  if(answer==='promise'&&((p.recruitmentPromise&&!p.recruitmentPromise.resolved)||t.promises.some(q=>samePlayerId(q.playerId,p.id)&&!q.resolved))){m.resolved=false;m.outcome='Ett istidslöfte följs redan upp. Välj ett ärligt besked eller följ upp avtalet först.';save();render();return;}
  if(answer==='promise'){
    t.promises.push({playerId:p.id,name:p.name,startRound:state.round,agreed:state.calendar.date,club:managerClub(),evidence:[],games:0,qualified:0,resolved:false});
    p.happiness=trainingClamp((p.happiness||70)+5,20,100);
    m.outcome='Du har lovat minst 15 minuter i två av de tre kommande matcherna. Löftet följs upp efter den tredje matchen.';
  }else{p.happiness=trainingClamp((p.happiness||70)-2,20,100);m.outcome='Du har förklarat att konkurrensen avgör laguttagningen. Spelaren är besviken, men du har inte lovat något du inte kan hålla.';}
  playerFollowupStart(p,answer==='promise'?'Löfte om istid':'Ärligt besked om konkurrensen');
  save();render();
}
function afterTrainingMatch(){
  ensureTrainingData();const t=state.training,m=state.live;
  if(!t||!m?.finished||t.lastMatchRound===state.round)return;
  t.lastMatchRound=state.round;
  managerCheckIn();
  followRecruitmentPromises(m);
  for(const p of managerRoster()){const seconds=m.iceTime?.[p.id]||0;t.matchMinutes[p.id]=(t.matchMinutes[p.id]||0)+seconds;}
  for(const promise of t.promises.filter(p=>!p.resolved)){
    const p=managerRoster().find(p=>samePlayerId(p.id,promise.playerId));
    if(!p){promise.resolved=true;promise.result='Spelaren har lämnat klubben';continue;}
    if(medicalExcused(p,900))continue;
    promise.games++;const seconds=m.iceTime?.[p.id]||0,qualified=seconds>=900;if(qualified)promise.qualified++;
    promise.evidence=[...(promise.evidence||[]),{key:m.analysis?.id||`${state.season.year}:${state.round}`,date:state.calendar.date,opponent:m.opponent,seconds,qualified}].slice(-3);
    if(promise.games>=3){
      const met=promise.qualified>=2;promise.resolved=true;promise.result=met?'Uppfyllt':'Brutet';
      p.happiness=trainingClamp((p.happiness||70)+(met?8:-12),20,100);
      managerMessage(`promise:${p.id}:${promise.startRound}`,`${p.name}: ${met?'löftet är uppfyllt':'ett brutet löfte'}`,`${p.name} fick minst 15 minuter i ${promise.qualified} av tre matcher. ${met?'Spelarens förtroende har stärkts.':'Spelarens trivsel har försämrats efter det brutna löftet.'}`,'Spelarsamtal',{playerId:p.id});
    }
  }
  const signature=trainingSignature();t.familiarity[signature]=trainingClamp((t.familiarity[signature]??20)+3,0,90);t.powerplay=Math.max(20,t.powerplay-3);t.penaltykill=Math.max(20,t.penaltykill-3);
  const used=managerRoster().filter(p=>(m.iceTime?.[p.id]||0)>0).sort((a,b)=>(m.iceTime[b.id]||0)-(m.iceTime[a.id]||0));
  managerMessage(`match:${state.round}`,`${managerClub()} ${m.hv}–${m.opp} ${m.opponent}`,`Skott: ${m.shotsHV}–${m.shotsOpp}. Powerplaymål: ${m.ppGoalsHV}.\n${used.filter(p=>p.pos!=='MV').slice(0,3).map(p=>`${p.name}: ${Math.floor(m.iceTime[p.id]/60)} min, ${Math.round(100-p.fatigue)} % ork kvar.`).join('\n')}\nMatchvana bidrar till utvecklingen för spelare med minst fem minuters istid. Planera återhämtningen innan nästa omgång.`,'Matchrapport',{link:'training'});
  afterLockerMatch();
  medicalAfterMatch();
  finishAnalysis();
  juniorFixture(`${state.season.year}:${state.round}`);

}
function openManagerMessage(id,source){
  ensureTrainingData();const message=state.training.messages.find(m=>m.id===id);if(!message)return;
  const entering=state.page!=='inbox';
  if(state.live?.running)pauseMatch();
  if(state.page==='inbox')inboxUI.listScroll=document.getElementById('inbox-message-list')?.scrollTop||0;
  // An explicit deep link owns the visible message, even after the agenda or
  // an unrelated filter was used. Never leave a different case on screen.
  if(entering||source!=='list'||inboxUI.filter==='agenda')inboxUI.filter='all';
  inboxUI.letterScroll=0;message.read=true;state.training.selectedMessage=message.id;inboxUI.detail=true;state.page='inbox';save();render();
  const list=document.getElementById('inbox-message-list');if(list)list.scrollTop=inboxUI.listScroll;
  const letter=document.getElementById('inbox-letter');if(letter){letter.scrollTop=0;letter.focus?.({preventScroll:true});}
  if(entering){const content=document.getElementById('content');if(content)content.scrollTop=0;}
  if(typeof window!=='undefined'&&window.matchMedia?.('(max-width:850px)').matches)window.scrollTo?.({top:0,behavior:'instant'});
}
function markManagerInboxRead(){ensureTrainingData();state.training.messages.forEach(m=>{if(!m.decisionType||m.resolved)m.read=true;});save();render();}
function trainingPlayerLink(id){const p=managerRoster().find(p=>samePlayerId(p.id,id));if(p)selectPlayer(p.id);}
function trainingSafe(text){return String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

function trainingPlayerPanel(p,compact=false){
  ensureTrainingData();const key=trainingTarget(p),fields=p.pos==='MV'?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES;
  const changes=Object.keys(p.attributes).filter(k=>p.attributes[k]>(p.trainingBaseline[k]||p.attributes[k]));
  const background=`${developmentPanel(p)}${p.lastPerformance?`<div class="player-last-performance"><strong>Senaste matchinsats</strong> ${performanceRating(p.lastPerformance)}<p>${calText(p.lastPerformance.date)} · ${trainingSafe(p.lastPerformance.opponent)} · ${trainingSafe(p.lastPerformance.reason)}</p></div>`:''}`;
  return `${compact?'':background}<div class="individual-training"><div class="training-individual-fields">${p.pos!=='MV'?`<label>Utvecklingsmål<select onchange="setDevelopmentRolePlan('${p.id}',this.value)"><option value="">Inget rollmål</option>${Object.entries(DEVELOPMENT_ROLE_PLANS).filter(([k])=>PLAYER_TASKS[k]?.groups.includes(p.pos==='B'?'defense':'forwards')).map(([k,d])=>`<option value="${k}" ${p.developmentRolePlan===k?'selected':''}>${d.name}</option>`).join('')}</select></label>`:''}<label>Individuellt fokus<select onchange="setDevelopmentFocus('${p.id}',this.value)">${focusOptions(p).map(f=>`<option ${p.developmentFocus===f?'selected':''}>${f}</option>`).join('')}</select></label><label>Träningsbelastning<select onchange="setIndividualLoad('${p.id}',this.value)">${[['normal','Följ lagets pass'],['light','Lätt träning'],['rest','Individuell vila']].map(([v,l])=>`<option value="${v}" ${p.trainingLoad===v?'selected':''}>${l}</option>`).join('')}</select></label></div><div class="training-progress-label"><span>Nästa fokus: ${fields[key]}</span><strong>${Math.floor(p.trainingProgress[key]||0)} %</strong></div><progress max="100" value="${p.trainingProgress[key]||0}" aria-label="Utvecklingsarbete inom ${fields[key]}"></progress><p>Framsteg mot nästa attributsteg. Utvecklingstakten beror på ålder, ork och tränarstöd. Individuell vila gäller tills du ändrar den eller din planerade återgång infaller.</p>${changes.length?`<p class="training-growth">Utvecklat sedan uppföljningen började: ${changes.map(k=>`${fields[k]} +${p.attributes[k]-p.trainingBaseline[k]}`).join(', ')}.</p>`:''}</div>${trainingPlanningPanel(p)}${compact?`<details class="dv-report"><summary>Utveckling & senaste matchinsats</summary>${background}</details>`:''}`;
}
function trainingAdvice(){
  const t=state.training,roster=managerRoster(),tired=roster.filter(p=>p.fatigue>=60),resting=roster.filter(p=>p.trainingLoad==='rest');
  if(tired.length)return `${tired.length} spelare har under 40 % ork. Överväg återhämtning för laget eller individuell vila. Hårda pass på en sliten trupp ger sämre utveckling.`;
  if(resting.length)return `${resting.length} spelare har individuell vila. De återhämtar sig men deltar inte i attributträningen. Ändra belastningen när de är redo.`;
  if(currentTrainingFamiliarity()<40)return 'Matchplanen är fortfarande ovan för laget. Taktiskt samspel eller matchförberedelse hjälper spelarna att bli tryggare i den.';
  return 'Truppen har utrymme att utvecklas. Varva individuellt arbete med lättare pass inför match och ge talangerna riktig istid.';
}
function trainingView(){return developmentWorkspaceView();}
function legacyTrainingView(){
  ensureTrainingData();const t=state.training;
  const roster=managerRoster(),filtered=roster.filter(p=>trainingPosition==='all'||(trainingPosition==='skater'?p.pos!=='MV':p.pos==='MV'));
  const condition=Math.round(roster.reduce((n,p)=>n+100-p.fatigue,0)/roster.length);
  const locked=t.lockedRound===state.round||(opponent()==='Ingen match'&&state.season.phase!=='preseason');
  return `<section class="training-page"><header class="daily-heading hm-page-heading"><div><span class="career-eyebrow">TRÄNARVARDAG · OMGÅNG ${state.round}</span><h1>Spelarutveckling</h1><p>${state.season.phase==='preseason'?'Försäsong: planera belastningen och prova din spelidé.':`${trainingDays()} träningsdagar inför ${opponent()}.`}</p></div><button class="btn secondary" onclick="trainingOpen('inbox')">Öppna inkorgen</button></header>
  ${coachFollowupView()}<div class="training-metrics"><div><span>GENOMSNITTLIG ORK</span><strong>${condition}<small>%</small></strong><p>${roster.filter(p=>p.fatigue>=60).length} spelare behöver extra återhämtning</p></div><div><span>SAMSPEL MED MATCHPLANEN</span><strong>${Math.round(currentTrainingFamiliarity())}<small>%</small></strong><p>Taktik och matchvana bygger trygghet</p></div><div><span>SPECIAL TEAMS · FÖRBEREDELSE</span><strong>${Math.round(t.powerplay)}<small> PP / </small>${Math.round(t.penaltykill)}<small> PK</small></strong><p>Skala 0–100 · påverkar special teams</p></div></div>
  <div class="training-layout"><div><section class="training-planner"><span class="career-eyebrow">LAGETS DAGSPROGRAM</span><h2>Lagets schema</h2><p class="training-note">Välj pass och belastning direkt på rätt datum. Här arbetar du med varje spelares utveckling och individuella vila.</p><button class="btn" onclick="deskNavigate('calendar')">Öppna månadskalendern →</button></section>
  <section class="training-individuals"><div class="daily-section-heading"><div><span class="career-eyebrow">INDIVIDEN I LAGET</span><h2>Utveckling & belastning</h2></div><label>Visa<select onchange="trainingPosition=this.value;render()"><option value="all" ${trainingPosition==='all'?'selected':''}>Hela truppen</option><option value="skater" ${trainingPosition==='skater'?'selected':''}>Utespelare</option><option value="goalie" ${trainingPosition==='goalie'?'selected':''}>Målvakter</option></select></label></div><p class="training-note">Individuell vila gäller tills du ändrar den eller din planerade återgång infaller. Lätt träning begränsar belastningen även om laget tränar hårt.</p><div class="individual-training-list">${filtered.map(p=>`<article class="training-player-row"><div class="training-player-title"><button onclick="trainingPlayerLink('${p.id}')"><strong>${p.name}</strong><span>${p.pos} · ${p.age} år</span></button><span class="player-readiness ${p.fatigue>=60?'tired':''}">${Math.round(100-p.fatigue)} % ork</span></div>${trainingPlayerPanel(p)}</article>`).join('')}</div></section></div>
  <aside class="training-sidebar"><section class="training-coach-note"><span class="career-eyebrow">ASSISTERANDE TRÄNAREN</span><h2>Min rekommendation</h2><p>${trainingAdvice()}</p><div class="row"><span>Isträning</span><strong>${state.staff.find(s=>s.id==='assistant')?.coaching||14}/20</strong></div><div class="row"><span>Målvaktsträning</span><strong>${state.staff.find(s=>s.id==='goalie')?.coaching||16}/20</strong></div></section><section class="training-promises"><span class="career-eyebrow">DITT ORD SPELAR ROLL</span><h2>Löften till spelarna</h2>${t.promises.filter(p=>!p.resolved).length?t.promises.filter(p=>!p.resolved).map(p=>`<article><strong>${p.name}</strong><p>${p.qualified}/2 matcher med minst 15 minuter. ${3-p.games} matcher kvar.</p></article>`).join(''):'<p>Inga aktiva löften. Spelare tar upp sin roll när de behöver mer förtroende.</p>'}</section><section class="training-history"><h2>Senaste passen</h2>${t.history.length?t.history.slice(0,6).map(l=>`<div><span>Omgång ${l.round} · dag ${l.day}</span><strong>${TRAINING_SESSIONS[l.type].name}</strong><p>Ork ${Math.round(100-l.before)} → ${Math.round(100-l.after)} %</p></div>`).join(''):'<p>Rapporterna visas när träningen har börjat.</p>'}</section></aside></div></section>`;
}
const inboxUI={filter:"all",detail:false,listScroll:0,letterScroll:0};
function inboxRestoreView(){
 for(const [id,key] of [['inbox-message-list','listScroll'],['inbox-letter','letterScroll']]){
  const el=document.getElementById(id);if(el)el.scrollTop=inboxUI[key]||0;
 }
}
function inboxFilter(value){if(!["all","unread","decisions","recommendations","reports","agenda"].includes(value))return;inboxUI.filter=value;inboxUI.detail=false;inboxUI.listScroll=0;inboxUI.letterScroll=0;render();}
function inboxBack(){inboxUI.detail=false;render();const list=document.getElementById("inbox-message-list");if(list)list.scrollTop=inboxUI.listScroll;(document.getElementById('inbox-selected-row')||document.getElementById('hm-inbox-filter-'+inboxUI.filter))?.focus?.({preventScroll:true});}
function inboxView(){
  if(inboxUI.filter==='agenda')return managerAgendaView();
  ensureTrainingData();const t=state.training,selected=t.messages.find(m=>m.id===t.selectedMessage)||t.messages[0];
  const unread=t.messages.filter(m=>!m.read).length,required=t.messages.filter(m=>managerMessagePriority(m)==='decision').length;
  const messages=t.messages.filter(m=>inboxUI.filter==='all'||inboxUI.filter==='unread'&&(!m.read||inboxUI.detail&&m.id===t.selectedMessage)||inboxUI.filter==='decisions'&&managerMessagePriority(m)==='decision'||inboxUI.filter==='recommendations'&&managerMessagePriority(m)==='recommendation'||inboxUI.filter==='reports'&&managerMessagePriority(m)==='information');
  return `<section class="manager-inbox inbox-workspace ${inboxUI.detail?'reading':''}"><header class="daily-heading hm-page-heading"><div><span class="career-eyebrow">KLUBBKONTORET</span><h1>Inkorg</h1><p>${unread} olästa meddelanden · ${required} kräver ditt svar</p></div><button class="btn secondary" onclick="markManagerInboxRead()">Markera rapporter som lästa</button></header><nav class="inbox-filters hm-view-tabs" data-hm-axis aria-label="Filtrera inkorgen">${[["agenda","Beslutslista",managerAgendaItems().length],["all","Alla",t.messages.length],["unread","Olästa",unread],["decisions","Beslut krävs",t.messages.filter(m=>managerMessagePriority(m)==='decision').length],["recommendations","Rekommendation",t.messages.filter(m=>managerMessagePriority(m)==='recommendation').length],["reports","Information",t.messages.filter(m=>managerMessagePriority(m)==='information').length]].map(([key,label,count])=>`<button id="hm-inbox-filter-${key}" aria-pressed="${inboxUI.filter===key}" onclick="inboxFilter('${key}')">${label} <span>${count}</span></button>`).join('')}</nav><div class="inbox-layout"><nav id="inbox-message-list" class="inbox-list" tabindex="0" onscroll="if(this.clientHeight)inboxUI.listScroll=this.scrollTop" aria-label="Meddelanden" data-hm-axis>${messages.map(m=>`<button ${m.id===selected?.id?'id="inbox-selected-row"':''} class="inbox-item ${m.id===selected?.id?'selected':''} ${m.read?'':'unread'}" data-priority="${managerMessagePriority(m)}" ${m.id===selected?.id?'aria-current="true"':''} onclick="openManagerMessage(${m.id},'list')"><span>${trainingSafe(m.category)}<small>${m.date?calText(m.date):`OMG ${m.round}`}</small></span><strong>${trainingSafe(m.title)}</strong><p>${managerMessagePriority(m)==='decision'?'BESLUT KRÄVS':managerMessagePriority(m)==='recommendation'?'REKOMMENDATION':'INFORMATION'} · ${m.read?'Läst':'Oläst'}</p></button>`).join('')||'<p class="inbox-empty">Inga meddelanden i detta urval.</p>'}</nav><article id="inbox-letter" tabindex="0" aria-label="Öppnat meddelande" onscroll="if(this.clientHeight)inboxUI.letterScroll=this.scrollTop" class="inbox-letter"><button class="inbox-back" onclick="inboxBack()">← Till meddelandelistan</button>${selected&&(inboxUI.detail||messages.some(m=>m.id===selected.id))?`<header class="as-letter-heading"><span class="as-eyebrow">${trainingSafe(selected.category)} · ${selected.date?calText(selected.date):`Omgång ${selected.round}`}</span>${selected.playerId!==undefined&&findPlayerAnywhere(selected.playerId)?`<div class="as-letter-sender">${squadPortrait(findPlayerAnywhere(selected.playerId))}<div><small>BERÖRD SPELARE</small><strong>${trainingSafe(findPlayerAnywhere(selected.playerId).name)}</strong></div><span class="as-status">${selected.decisionType&&!selected.resolved?'Ditt svar behövs':'Underlag'}</span></div>`:''}<h2>${selected.titleParts?playerReferenceText(selected.titleParts):selected.playerId!==undefined?playerReference(selected.playerId,selected.title):trainingSafe(selected.title)}</h2></header><div class="message-body">${playerReferenceText(selected.bodyParts||selected.body).split('\n').map(line=>`<p>${line}</p>`).join('')}</div>${selected.decisionType==='minutes'&&!selected.resolved?`<section class="manager-decision as-decision"><span class="as-eyebrow">DITT BESKED TILL SPELAREN</span><h3>Vad svarar du?</h3><div class="as-decision-options"><button class="as-choice" aria-labelledby="minutes-promise-title-${selected.id}" aria-describedby="minutes-promise-detail-${selected.id}" onclick="answerPlayerConversation(${selected.id},'promise')"><strong id="minutes-promise-title-${selected.id}">Jag lovar dig mer istid</strong><small id="minutes-promise-detail-${selected.id}">Minst 15 minuter i två av de tre kommande matcherna.</small><span aria-hidden="true">→</span></button><button class="as-choice" aria-labelledby="minutes-honest-title-${selected.id}" aria-describedby="minutes-honest-detail-${selected.id}" onclick="answerPlayerConversation(${selected.id},'honest')"><strong id="minutes-honest-title-${selected.id}">Jag kan inte lova en större roll</strong><small id="minutes-honest-detail-${selected.id}">Ge ett ärligt besked utan ett nytt istidslöfte.</small><span aria-hidden="true">→</span></button></div></section>`:''}${selected.outcome?`<div class="manager-outcome">${trainingSafe(selected.outcome)}</div>`:''}<footer>${messageActionView(selected)}</footer>`:'<div class="inbox-empty"><h2>Välj ett meddelande</h2><p>Rapporter och samtal samlas här. Välj ett urval och öppna det du vill läsa.</p></div>'}</article></div></section>`;
}
function dailyOverview(){
  ensureTrainingData();const t=state.training;if(!t)return '';
  const unread=t.messages.filter(m=>!m.read).length,pending=pendingManagerDecision();
  return `<section class="daily-overview"><div><span class="career-eyebrow">NÄSTA PÅ DITT BORD</span><h2>${opponent()==='Ingen match'?'Dags att utvärdera grundserien':pending?'Ett spelarsamtal väntar':t.day<trainingDays()?`Dag ${t.day+1}: ${TRAINING_SESSIONS[t.plan[t.day].type].name}`:'Laget är framme vid matchdag'}</h2><p>${unread} olästa meddelanden · ${t.day}/${trainingDays()} pass klara · samspel ${Math.round(currentTrainingFamiliarity())} %</p></div><div><button class="btn secondary" onclick="trainingOpen('training')">Planera träningen</button><button class="btn" onclick="trainingOpen('inbox')">Inkorg${unread?` (${unread})`:''} →</button></div></section>`;
}

// The persisted contact-message key includes the candidate, including in older saves.
function messageContactPlayerId(m){return m.link==='transfers'&&typeof m.key==='string'?/^sc-contact:(.+):\d{4}-\d{2}-\d{2}$/.exec(m.key)?.[1]:undefined;}
function openMessageContact(id){
 const p=findPlayerAnywhere(id),contact=scoutingOffice()?.contacts[String(id)];
 if(!p||contact?.owner&&contact.owner!==managerClub())return false;
 const deal=state.recruitment.deals.find(d=>d.status==='pending'&&(!d.buyer||d.buyer===managerClub())&&samePlayerId(d.playerId,p.id));
 if(deal){officeOpenDeal('transfer:'+deal.id);deskBrowserBefore();return true;}
 if(isOwnPlayer(p)||naActive(p)||playerLoan(p)){deskOpenPlayer(p.id);return true;}
 deskNavigate('transfers','overview');
 Object.assign(recruitHub,{player:p.id,reportDelivery:null,reportFocus:null});
 hubPanel('transfer');deskBrowserBefore();return true;
}
function messageActionView(m){return `${m.playerId!==undefined?'<p>Berörd spelare: '+playerReference(m.playerId)+'</p>':''}<button class="btn secondary" onclick="messageOpenContext(${m.id})">${m.centerReview?'Läs matchuppföljningen':m.scoutDelivery?'Läs scoutrapporten':messageContactPlayerId(m)?'Öppna spelarens villkor':m.trainingDate?'Öppna passrapport':'Öppna ärendet'} →</button>`;}
function messageOpenContext(id){
 const m=state.training.messages.find(m=>m.id===id);if(!m)return;
 if(m.centerReview){if(!centerBuildOpenReview(m.centerReview))deskNavigate('transfers','needs');return;}
 if(m.scoutDelivery){scoutingOpenDelivery(m.scoutDelivery);return;}
 const contactId=messageContactPlayerId(m);if(contactId&&openMessageContact(contactId))return;
 if(m.trainingDate&&m.trainingClub===managerClub()){matchesOpenDay(m.trainingDate);return;}
 if(m.feedbackBriefId){ensureManagerFeedback().selectedBrief=m.feedbackBriefId;deskNavigate('staffReview');return;}
 if(m.matchId||(m.key||'').startsWith('analysis:')){const match=state.analysis.matches.find(x=>x.id===(m.matchId||m.key.slice(9)));if(match){matchesOpenReport(match.id);return;}}
 if(m.incomingId&&state.recruitment.incoming.some(o=>o.id===m.incomingId)){officeOpenDeal('incoming:'+m.incomingId);return;}
 if(m.dealId&&state.recruitment.deals.some(d=>d.id===m.dealId)){officeOpenDeal('transfer:'+m.dealId);state.recruitment.focusDeal=m.dealId;return;}
 if(m.storyId){storiesOpen(m.storyId);return;}
 if(m.playerId!==undefined&&playerIdentity(m.playerId)){deskOpenPlayer(m.playerId);if(m.link==='scouting'){profileWorkspace.tab='overview';recruitHub.panel='report';render();deskBrowserBefore();}if(['medical','training','playerPersonal'].includes(m.link)){profileWorkspace.tab=m.link==='medical'?'health':m.link==='playerPersonal'?'person':'development';render();deskBrowserBefore();}return;}
 if(m.link==='statistics'){state.analysis.selected='latest';matchesUI.analysis='overview';deskNavigate('statistics');return;}
 if(m.link==='transfers'){deskNavigate('transfers','deals');return;}
 deskNavigate(m.link||'home');
}
