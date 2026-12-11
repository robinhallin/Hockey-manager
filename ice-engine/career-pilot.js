"use strict";
// Local opt-in only. One new, unstarted league fixture is owned by one engine.
(function(root){
 const format='hm-ice-pilot-v1';
 const {Match,STEP,tactics,coachPlanPulse,entryPlans,zonePlans,faceoffDots,specialPlans,matchTasks,quickOrders,benchTalks}=root.NewIce;
 const ticksPerSecond=Math.round(1/STEP);
 const playbackPaces=[.5,1,2,4,8,16,32];
 const defaultPace=8;
 const paceOf=m=>playbackPaces.includes(m.icePilot.speed)?m.icePilot.speed:defaultPace;
 const viewingModes={
  full:['Hela matchen','Visa rinken hela tiden.'],
  extended:['Omfattande höjdpunkter','Visa alla avslut från skottögonblicket, samt mål och utvisningar. Högst 2× när isen visas.'],
  expanded:['Utökade höjdpunkter','Visa farliga avslut, mål och utvisningar. Högst 2× när isen visas.'],
  key:['Viktiga höjdpunkter','Visa de farligaste skotten, mål och utvisningar. Högst 2× när isen visas.'],
  goals:['Endast mål','Visa rinken när mål registreras. Det här är live, inte en repris.'],
  text:['Textläge','Följ kommentarerna och siffrorna utan att rita rinken.']
 };
 const viewingOf=m=>Object.hasOwn(viewingModes,m.icePilot.viewing)?m.icePilot.viewing:'full';
 let spotlight=null;
 const hasSpotlight=(m,s)=>spotlight?.record===m.icePilot&&s.tick<=spotlight.until;
 const showsIce=(m,s)=>!(s.intermissionVersion===1&&s.phase==='intermission')&&(viewingOf(m)==='full'||(viewingOf(m)!=='text'&&hasSpotlight(m,s)));
 const betweenOf=m=>[4,8,16,32].includes(m.icePilot.betweenSpeed)?m.icePilot.betweenSpeed:16;
 const paceFor=(m,s)=>hasSpotlight(m,s)?Math.min(2,paceOf(m)):viewingOf(m)==='full'||viewingOf(m)==='text'?paceOf(m):betweenOf(m);
 const remainingSeconds=ticks=>Math.ceil(Math.max(0,ticks)/ticksPerSecond);
 const season=root.NewIceSeason;
 const roundEngine=root.NewIceRound;
 const clone=x=>JSON.parse(JSON.stringify(x));
 let cache=null,currentBatch=null,batchSerial=0,frameId=0,lastPaint=0,lastSync=0,carry=0,lastTime=null,transaction=false,notice='',watch=null;
 const isolated=()=>typeof iceCareerIsolation==='function'&&Boolean(iceCareerIsolation());
 const releaseAvailable=()=>!isolated()&&typeof careerSpatialReleaseAvailable==='function'&&careerSpatialReleaseAvailable();
 const wantsSpatial=()=>releaseAvailable()&&state.domesticMatchEngine==='spatial';
 const enabled=()=>isolated()||wantsSpatial();
 const owned=m=>m?.icePilot?.format===format&&(isolated()?m.icePilot.kind==null:
  releaseAvailable()&&m.icePilot.kind===careerSpatialMarker);
 const batchOwner=batch=>batch.record.standalone?state.icePilotPlayoffDay===batch.record:state.live?.icePilot===batch.record;
 const active=m=>owned(m)&&!m.finished;
 const fixtureKey=g=>JSON.stringify(g.friendlyId!=null?[state.season.year,'friendly',g.friendlyId,g.home,g.away,g.date]:
  g.seriesId?[state.season.year,'playoff',g.seriesId,g.round,g.home,g.away,g.date??null]:
  [state.season.year,g.round,g.home,g.away,g.date??null]);
 const domestic=club=>['SHL','HA'].includes(leagueOf(club));
 function liveFixture(m){
  if(!m||!domestic(managerClub())||!domestic(m.opponent))return null;
  if(m.friendly){
   const f=state.calendar?.friendlies?.find(x=>x.id===state.calendar.active);
   if(!f||state.season.phase!=='preseason'||f.club!==managerClub()||f.opponent!==m.opponent||f.played)return null;
   const {home,away}=matchVenue(m);
   return {g:{home,away,date:f.date,friendlyId:f.id},mode:'friendly',record:f};
  }
  const g=currentSeasonFixture();
  if(!g||g.played||g.statsRecorded||![g.home,g.away].includes(m.opponent)||leagueOf(g.home)!==leagueOf(g.away))return null;
  if(state.season.phase==='regular'&&!g.seriesId)return {g,mode:'league',record:g};
  if(state.season.phase==='playoffs'&&g.seriesId&&!aggregateSeries(g)){
   const series=state.season.series.find(x=>x.id===g.seriesId);
   if(series&&!series.winner&&[series.high,series.low].includes(g.home)&&[series.high,series.low].includes(g.away))return {g,mode:'playoff',record:g};
  }
  return null;
 }
 const cell=(n)=>Number.isFinite(n)?n:0;
 const round=(n)=>Math.round(n*100)/100;
 function saveNow(waitForCommit=false){return save({normalize:false,waitForCommit});}
 function beforePuckDrop(m){
  return Boolean(m&&!m.finished&&!m.running&&!owned(m)&&state.careerStarted&&
   m.period===1&&!m.minute&&!m.second&&!m.hv&&!m.opp&&!m.shotsHV&&!m.shotsOpp&&
   m.broadcast&&!m.broadcast.started&&!(m.broadcast.time>0)&&!(m.broadcast.tick>0)&&!m.analysis?.partial);
 }
 function available(m){
  return Boolean(enabled()&&beforePuckDrop(m)&&!medicalPending()&&medicalMatchReady()&&liveFixture(m));
 }

 const tacticsFor=(x,posture)=>['defense','defensive'].includes(posture)?'protect':x==='pressure'?'press':x==='counter'?'counter':'balanced';
 const spatialPresetKeys={control:'balanced',pressure:'press',counter:'counter',protect:'protect'};
 const shiftChoice=value=>value==='short'?30:value==='long'?60:45;
 function plannedCoach(brief){
  // A started classic match must always keep all of its original controls.
  const m=state.live;
  if(!wantsSpatial()||!domestic(managerClub()))return null;
  if(m){if(!beforePuckDrop(m)||!liveFixture(m))return null;}
  else {
   if(!brief||!domestic(brief.opponent))return null;
   if(brief.kind==='Träningsmatch'){if(state.season.phase!=='preseason')return null;}
   else {
    const g=currentSeasonFixture();
    if(!g||g.played||g.statsRecorded||![g.home,g.away].includes(brief.opponent)||leagueOf(g.home)!==leagueOf(g.away)||
     !(state.season.phase==='regular'&&!g.seriesId||state.season.phase==='playoffs'&&g.seriesId&&!aggregateSeries(g)))return null;
    if(g.seriesId){const series=state.season.series.find(x=>x.id===g.seriesId);if(!series||series.winner)return null;}
   }
  }
  const plan=tacticsFor(state.tacticalPlan?.attackStyle,state.tactic);
  return {plan,shiftSeconds:shiftChoice(state.tacticalPlan?.shiftLength),
   choices:Object.fromEntries(Object.entries(spatialPresetKeys).map(([key,id])=>[key,{active:plan===id,label:tactics[id].label,note:tacticalNotes[id]}]))};
 }
 function rosterFor(club,isOwn){
  const source=isOwn?managerRoster():state.clubRosters[club]||[];
  return source.filter(p=>isOwn?medicalAvailable(p):medicalReady(p)&&!Number.isFinite(medicalLimit(p))).map(p=>({...p,available:true,
   injuryRisk:Math.min(12,isOwn?(cell(medicalRisk(p))||1):1+cell(p.fatigue)/45+cell(p.health?.load)/60+medicalHistoryRisk(p)),
   ...(isOwn?{social:playerSocialIdentity(p)}:{}),
   ...(isOwn&&Number.isFinite(medicalLimit(p))?{medicalSeconds:medicalLimit(p)}:{}),
   attributes:p.attributes||ensurePlayerAttributes(p),fatigue:isOwn?100-matchEnergy(p):p.fatigue}));
 }
 function fixtureFor(m,g,mode){
  const own=managerClub(), ownSide=g.home===own?0:1,localPlan=state.tacticalPlan||{},rival=m.aiTeam||{};
  const create=(club)=>{
   const isOwn=club===own;
   const selected=isOwn?{...state.lines,...state.specialTeams,specialStyles:state.specialPlans}:{...rival,goalie:rival.keeper,
    specialStyles:{pp:rival.pp,pk:rival.pk}};
   if(isOwn){
    selected.matchTasks={};selected.phaseRoles={};
    const matchup=state.tacticsMatching;
    if(matchup?.club===own&&matchup.opponent===m.opponent&&matchup.date===state.calendar.date){
     const orders=root.NewIce.spatialMatchupOf(matchup.orders);
     if(orders.line!=null&&orders.target!=null)selected.backPairPreference={line:orders.line,pair:matchup.preferredPair};
    }
    for(const group of ['forwards','defense'])for(const [index,id] of (state.lines?.[group]??[]).entries()){
     const key=state.playerTasks?.[group]?.[index];
     if(id!=null)selected.phaseRoles[String(id)]=root.NewIce.phaseRolesOf(state.tacticsPhaseRoles?.[group]?.[index]);
     if(id!=null&&Object.hasOwn(matchTasks,key)&&PLAYER_TASKS[key]?.groups.includes(group))selected.matchTasks[String(id)]=key;
    }
   }
   const team=season.adaptClub(club,rosterFor(club,isOwn),selected);
   if(isOwn){
    const plan=state.tacticsMatching;
    if(plan?.club===own&&plan.opponent===m.opponent&&plan.date===state.calendar.date)team.matchup=root.NewIce.spatialMatchupOf(plan.orders);
    const lines=team.lines.map(x=>lineChemistry(x.map(p=>p.id),club).value);
    team.prep={training:currentTrainingFamiliarity(),chemistry:Math.round(lines.reduce((a,b)=>a+b,0)/lines.length),
     scouted:m.matchBrief?.opponent===m.opponent?m.matchBrief.scout?.count:null};
   }
   team.plan=isOwn?tacticsFor(localPlan.attackStyle,state.tactic):tacticsFor(rival.style,rival.posture);
   if(!isOwn)team.coachRisk=aiCoachTraits(club).risk;
   team.shiftSeconds=isOwn?shiftChoice(localPlan.shiftLength):[30,45,60].includes(rival.shiftLimit)?rival.shiftLimit:45;
   return team;
  };
  return {ownSide,args:season.makeFixture({id:fixtureKey(g),mode,competition:mode==='friendly'?null:leagueOf(g.home),home:create(g.home),away:create(g.away)})};
 }
 function backgroundGames(round,mode){
  if(mode==='friendly')return [];
  return state.schedule.filter(g=>g.round===round&&!g.played&&g.home!==managerClub()&&g.away!==managerClub()&&
   domestic(g.home)&&leagueOf(g.home)===leagueOf(g.away)&&(mode==='playoff'?g.seriesId&&!aggregateSeries(g):!g.seriesId));
 }
 function backgroundPlan(round,mode){
  const games=backgroundGames(round,mode);
  return games.map(g=>{
   const make=(club,opp)=>{
    const l=rivalLineup(club,opp),roster=rosterFor(club,false),legal=new Set(roster.map(p=>String(p.id)));
    const select=players=>players.every(p=>legal.has(String(p.id)))?players.map(p=>p.id):undefined;
    const input={allowShort:true,forwards:select(l.forwards),defense:select(l.defense),goalie:l.keeper&&legal.has(String(l.keeper.id))?l.keeper.id:null,
     pp1:l.pp1,pp2:l.pp2,pk1:l.pk1,pk2:l.pk2,specialStyles:{pp:l.plan.pp,pk:l.plan.pk}};
    const team=season.adaptClub(club,roster,input);
    team.plan=tacticsFor(l.plan.style,l.plan.posture);
    team.coachRisk=aiCoachTraits(club).risk;
    team.shiftSeconds=l.plan.shiftLimit>=52?60:l.plan.shiftLimit<=36?30:45;
    return {team,report:{club,style:l.plan.style,coachId:l.plan.coachId,coachName:l.plan.coachName}};
   };
   const h=make(g.home,g.away),a=make(g.away,g.home);
   return {fixture:season.makeFixture({id:fixtureKey(g),mode,competition:mode==='friendly'?null:leagueOf(g.home),home:h.team,away:a.team}),reports:[h.report,a.report]};
  });
 }
 function stopBatch(batch){
  if(!batch)return;
  for(const w of batch.workers)w.terminate();
  batch.workers=[];batch.generation++;
 }
 function batchDOM(batch){
  const node=document.getElementById('ice-pilot-round');
  if(node&&currentBatch===batch)node.textContent=batch.record.mode==='friendly'?'Träningsmatchen räknas inte i ligatabellen.':batch.error?'Övriga matcher kunde inte räknas klart. Försök igen utan att tappa din match.':
    batch.results.size===batch.plan.length?'Övriga matcher färdiga för rapportering.':`Omgångens övriga matcher: ${batch.results.size} av ${batch.plan.length} klara.`;
 }
 function startBatch(m){
  if(!active(m))return null;
  const record=m.icePilot;
  return startFrozenBatch(record);
 }
 function startFrozenBatch(record){
  if(currentBatch?.record===record)return currentBatch;
  stopBatch(currentBatch);
  record.roundPlan??=backgroundPlan(state.round,record.mode??'league');
  const batch=currentBatch={record,plan:record.roundPlan,results:new Map(),workers:[],generation:++batchSerial,next:0,error:null};
  // Durable jobs can be reconstructed from their frozen fixture inputs after a reload.
  if(Array.isArray(record.roundResults)&&record.roundResults.length===batch.plan.length){
   try{record.roundResults.forEach((v,i)=>batch.results.set(i,roundEngine.validate(v,batch.plan[i].fixture)));return batch;}
   catch{batch.results.clear();delete record.roundResults;}
  }
  if(!document.defaultView||!batch.plan.length)return batch;
  dispatchBatch(batch);
  return batch;
 }
 function batchResult(batch,i,result){
  if(currentBatch!==batch||!batchOwner(batch))return;
  batch.results.set(i,roundEngine.validate(result,batch.plan[i].fixture));batchDOM(batch);
  if(batch.results.size!==batch.plan.length)return;
  batch.record.roundResults=batch.plan.map((_,j)=>batch.results.get(j));
  stopBatch(batch);
  if(batch.record.standalone){commitPlayoffDay(batch);return;}
  if(batch.record.waiting){commit();return;}
  if(!state.live?.running)saveNow();
 }
 function fallbackBatch(batch){
  stopBatch(batch);batch.error=null;
  const token=batch.generation;
  let i=-1,job=null;
  const step=()=>{
   if(currentBatch!==batch||!batchOwner(batch)||token!==batch.generation)return;
   try{
    if(!job){i=batch.plan.findIndex((_,j)=>!batch.results.has(j));if(i<0)return;job=roundEngine.runner(batch.plan[i].fixture);}
    const result=job.slice(350);
    if(result){batchResult(batch,i,result);job=null;}
    if(batch.results.size<batch.plan.length)setTimeout(step,0);
   }catch(error){batch.error=error.message;batchDOM(batch);stopBatch(batch);
    if(batch.record.standalone&&batchOwner(batch)){state.calendar.notice='Slutspelsmatcherna kunde inte räknas färdigt. Försök igen.';render();}}
  };
  setTimeout(step,0);
 }
 function dispatchBatch(batch){
  if(typeof Worker==='undefined'){fallbackBatch(batch);return;}
  const token=batch.generation;
  function send(worker){
   if(token!==batch.generation||currentBatch!==batch||!batchOwner(batch))return;
   while(batch.results.has(batch.next))batch.next++;
   if(batch.next>=batch.plan.length)return;
   const index=batch.next++;worker.postMessage({token,index,fixture:batch.plan[index].fixture});
  }
  try{
   for(let j=0;j<Math.min(2,batch.plan.length);j++){
    const worker=new Worker('ice-engine/round-worker.js?v=hmquality20');
    batch.workers.push(worker);
    worker.onmessage=({data})=>{
     if(token!==batch.generation||data.token!==token||currentBatch!==batch)return;
     try{if(data.error)throw Error(data.error);batchResult(batch,data.index,data.result);send(worker);}
     catch{fallbackBatch(batch);}
    };
    worker.onerror=()=>{if(token===batch.generation)fallbackBatch(batch);};
    send(worker);
   }
  }catch{fallbackBatch(batch);}
 }
 function readyRound(m){
  const batch=startBatch(m);if(!batch)return null;
  // The headless career fixture has no browser event loop/worker. It exercises
  // the same model and commit with the small deterministic sync adapter.
  if(!document.defaultView)for(const [i,p] of batch.plan.entries())if(!batch.results.has(i))batch.results.set(i,roundEngine.validate(roundEngine.simulate(p.fixture),p.fixture));
  if(batch.results.size!==batch.plan.length){
   if(batch.error){batch.error=null;fallbackBatch(batch);}
   m.icePilot.waiting=true;notice='Din match är klar. Resten av omgången räknas färdigt.';
   saveNow();batchDOM(batch);return null;
  }
  return batch;
 }
 function backgroundRows(result){
  return result.players.flatMap((rows,side)=>{
   const club=result.teamIds[side],map=new Map((state.clubRosters[club]||[]).map(p=>[String(p.id),p]));
   return rows.map(p=>{
    const real=map.get(String(p.id));if(!real)throw Error('En låst bakgrundstrupp har förändrats');
    return {...leagueStatRow(real,club),seconds:round(p.iceTicks*STEP),ppSeconds:round(p.ppTicks*STEP),pkSeconds:round(p.pkTicks*STEP),
     goals:p.goals,assists:p.assists,shots:p.shots,pim:p.penaltyMinutes,saves:p.saves,against:p.goalsAgainst};
   });
  });
 }
 function recordInjuries(rows,teamIds,m=null){
  for(const injury of rows){
   const real=state.clubRosters[teamIds[injury.side]]?.find(p=>samePlayerId(p.id,injury.playerId));
   if(!medicalRecordSpatialInjury(real,injury))throw Error('En matchskada kunde inte föras in i spelarhistoriken.');
   if(m&&injury.side===m.icePilot.ownSide)m.medicalInjured.push(String(real.id));
  }
 }
 function commitBackground(){
  if(!transaction)return false;
  const batch=currentBatch;
  if(!batch||!batchOwner(batch)||batch.results.size!==batch.plan.length)throw Error('Bakgrundsmatcher är inte klara');
  // Preflight every look-up before writing any table row.
  const mode=batch.record.mode??'league',scheduled=new Map(backgroundGames(state.round,mode).map(g=>[fixtureKey(g),g]));
  if(scheduled.size!==batch.plan.length)throw Error('Omgångens matcher har förändrats');
  const pending=batch.plan.map(({fixture,reports},i)=>{
   const r=roundEngine.validate(batch.results.get(i),fixture),g=scheduled.get(r.fixtureId);
   if(!g||g.played||g.statsRecorded)throw Error('Bakgrundsmatchen saknas eller är redan registrerad');
   const rows=backgroundRows(r);
   const detail=reports.map((report,side)=>{
    const t=r.teams[side],club=report.club;
    const workload=Object.fromEntries(rows.filter(x=>x.club===club).map(x=>{
     const p=state.clubRosters[club].find(p=>samePlayerId(p.id,x.id));
     return [x.id,readinessWork(x.seconds,p?.attributes?.stamina??10,x.pos==='MV',1)];
    }));
    return {...report,shots:t.shots,attempts:t.attempts,pp:t.ppChances,ppGoals:t.ppGoals,
     strengthSeconds:Object.fromEntries(Object.entries(r.strengthTicks[side]).map(([k,n])=>[k,n*STEP])),workload};
   });
   return {g,injuries:r.injuries??[],teamIds:r.teamIds,data:{homeGoals:r.score[0],awayGoals:r.score[1],overtime:r.via!=='REG',shootout:r.via==='SO',duration:r.liveSeconds,rows,reports:detail}};
  });
  for(const {g,data,injuries,teamIds} of pending){
   recordInjuries(injuries,teamIds);
   if(!(mode==='playoff'?seasonApplyPlayoffResult(g,data):leagueApplyBackgroundResult(g,data))||!g.statsRecorded)throw Error('Bakgrundsmatchen kunde inte föras in i ligan');
   g.iceEngine='new-spatial';g.iceEngineId=fixtureKey(g);
  }
  return true;
 }
 function playoffDayEnabled(){
  return enabled()&&state.icePilotCareer===format&&state.season.phase==='playoffs'&&domestic(managerClub())&&!currentSeasonFixture();
 }
 function resumePlayoffDay(){
  if(!playoffDayEnabled()||transaction)return false;
  try{
   let record=state.icePilotPlayoffDay;
   if(!record||record.year!==state.season.year||record.round!==state.round){
    const roundPlan=backgroundPlan(state.round,'playoff');
    record=state.icePilotPlayoffDay={format,mode:'playoff',standalone:true,year:state.season.year,round:state.round,roundPlan};
   }
   const batch=startFrozenBatch(record);
   if(!document.defaultView)for(const [i,p] of batch.plan.entries())if(!batch.results.has(i))batch.results.set(i,roundEngine.validate(roundEngine.simulate(p.fixture),p.fixture));
   if(batch.results.size===batch.plan.length)return commitPlayoffDay(batch);
   if(batch.error)fallbackBatch(batch);
   state.calendar.notice='Övriga slutspelsmatcher räknas färdigt. Du kan fortsätta när resultaten är klara.';
   saveNow();return false;
  }catch(error){state.calendar.notice='Slutspelsdagen gick inte att starta: '+error.message;return false;}
 }
 function commitPlayoffDay(batch){
  if(!playoffDayEnabled()||!batchOwner(batch)||batch.record.round!==state.round||transaction||careerSlotBusy)return false;
  const previous=clone(state);transaction=true;
  const fail=error=>{
   transaction=false;state=previous;stopBatch(batch);currentBatch=null;
   state.calendar.notice='Resultaten sparades inte. Försök igen: '+error.message;
   render();return false;
  };
  try{
   if(!finishPlayoffDay())throw Error('Slutspelsdagen gick inte att spela klart.');
   delete state.icePilotPlayoffDay;
   state.calendar.notice='Slutspelsdagen är klar. Resultaten är registrerade.';
   transaction=false;
   const write=saveNow(true);if(!write)throw Error('Webbläsaren kunde inte spara slutspelsdagen.');
   return careerSlotOperation(write,()=>{stopBatch(batch);currentBatch=null;render();return true;},fail);
  }catch(error){return fail(error);}
 }
 function getMatch(m){
  if(!owned(m)||m.icePilot.snapshot?.fixtureId!==m.icePilot.fixtureId)return null;
  if(cache?.record===m.icePilot)return cache.match;
  const game=Match.restore(m.icePilot.snapshot);
  m.icePilot.snapshot=game.s;cache={record:m.icePilot,match:game};
  return game;
 }
 function makeDraft(){
  const m=state.live;
  if(!available(m)||careerSlotBusy)return false;
  try{
   ensureLines();ensureSpecialTeams();ensureAnalysis();
   const {g,mode}=liveFixture(m),{ownSide,args}=fixtureFor(m,g,mode),match=new Match({...args,recordReplay:true}),roundPlan=backgroundPlan(state.round,mode);
   const classic=m.broadcast,hadMarker=state.icePilotCareer,hadKind=state.icePilotKind,kind=isolated()?null:careerSpatialMarker;
   state.icePilotCareer=format;
   if(kind)state.icePilotKind=kind;
   m.icePilot={format,...(kind?{kind}:{}),mode,fixtureId:args.fixtureId,ownSide,snapshot:match.s,roundPlan,applied:false,armed:false};
   m.broadcast=null;
   cache={record:m.icePilot,match};notice='';
   const fail=()=>{m.broadcast=classic;delete m.icePilot;if(hadMarker)state.icePilotCareer=hadMarker;else delete state.icePilotCareer;if(hadKind)state.icePilotKind=hadKind;else delete state.icePilotKind;cache=null;notice='Det gick inte att spara testmatchen. Den gamla motorn är kvar.';render();return false;};
   const write=saveNow(true);if(!write)return fail();
   return careerSlotOperation(write,()=>{startBatch(m);render();paint();return true;},fail);
  }catch(error){notice='Testmotorn kunde inte starta: '+error.message;render();return false;}
 }
 function clockSeconds(value){const n=Math.floor(value);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
 function heading(s){
  if(s.phase==='shootout')return 'Straffläggning';
  if(s.period>3)return 'Förlängning';
  return 'Period '+s.period;
 }
 function clock(s){
  if(s.phase==='shootout')return 'Straffar '+s.shootout.goals.join('–');
  const sec=remainingSeconds(s.periodTicks-s.elapsed);
  return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
 }
 function mirror(m,game){
  const s=game.s,o=m.icePilot.ownSide,r=1-o;
  m.hv=s.teams[o].totals.goals;m.opp=s.teams[r].totals.goals;
  m.shotsHV=s.teams[o].totals.shots;m.shotsOpp=s.teams[r].totals.shots;
  m.period=Math.min(4,s.period);m.overtime=s.period>3;
  const elapsed=Math.floor(s.elapsed/ticksPerSecond);
  m.minute=Math.floor(elapsed/60);m.second=Math.floor(elapsed%60);
 }
 function prepareReport(m,game,result){
  const replay=game.s.replay;
  if(replay?.version===1)m.spatialReplay={players:replay.players,ownSide:m.icePilot.ownSide,clips:replay.clips,iceCells:replay.iceCells};
  ensureAnalysis();
  const o=m.icePilot.ownSide,r=1-o,s=game.s,asOwn=i=>i===o?'own':'opponent';
  const roster=club=>state.clubRosters[club]||[];
  const bySide=s.teams.map(t=>new Map(roster(t.name).map(p=>[String(p.id),p])));
  const a=m.analysis,box=m.leagueBox;
  if(!a||!box||box.saved||box.partial||a.saved)throw Error('Matchprotokollet kan inte föras in i karriären.');
  m.iceTime={};m.energy={version:1,players:{},breaks:[]};m.events=[];a.shots=[];a.events=[];a.flow=[];a.units={};
  a.taskUsagePartial=true;a.strengthPartial=false;a.ppEvidenceVersion=1;a.centerUsageVersion=result.centerUsageVersion||0;
  a.strengthSeconds=Object.fromEntries(Object.entries(result.strengthTicks[o]).map(([k,v])=>[k,v*STEP]));
  m.analysisShootout=result.via==='SO';m.overtime=result.via!=='REG';m.penaltiesHV=[];m.penaltiesOpp=[];
  [m.hv,m.opp]=[result.score[o],result.score[r]];
  m.overtimePeriods=Math.max(1,s.period-3);
  const own=s.teams[o].totals,opp=s.teams[r].totals;
  [m.shotsHV,m.shotsOpp]=[own.shots,opp.shots];[m.chancesHV,m.chancesOpp]=[own.chances,opp.chances];
  [m.faceoffsHV,m.faceoffsOpp]=[own.draws,opp.draws];[m.ppHV,m.ppOpp]=[own.ppChances,opp.ppChances];
  [m.ppGoalsHV,m.ppGoalsOpp]=[own.ppGoals,opp.ppGoals];
  [m.blocksHV,m.blocksOpp]=[s.shotLog.filter(q=>q.side===r&&q.outcome==='block').length,s.shotLog.filter(q=>q.side===o&&q.outcome==='block').length];
  const pos=own.timeWithPuck+opp.timeWithPuck;
  m.possessionHV=pos?Math.round(100*own.timeWithPuck/pos):50;
  m.rink.passes={own:own.completed,opponent:opp.completed};
  m.rink.possession={own:own.timeWithPuck,opponent:opp.timeWithPuck};
  m.rink.phase='finished';m.rink.caption='Slutsignal · ny matchmotor';m.rink.previous=[];m.rink.puckVia=null;
  const puck=m.rink.puck={x:(o===0?s.puck.x:60-s.puck.x)*100/60,y:(o===0?s.puck.y:30-s.puck.y)*100/30};
  m.rink.puckFrom={...puck};m.rink.carrier=null;
  m.rink.actors=s.actors.map(x=>{const p=game.player(x),side=asOwn(x.side);
   return {id:p.rosterId??p.id,key:side+':'+(p.rosterId??p.id),side,name:p.name,number:p.number,
    x:(o===0?x.x:60-x.x)*100/60,y:(o===0?x.y:30-x.y)*100/30,pos:bySide[x.side].get(String(p.rosterId??p.id))?.pos||x.role};});
  m.goaliePulled=s.teams[o].empty;m.aiGoaliePulled=s.teams[r].empty;m.timeoutUsed=s.teams[o].timeoutUsed;m.timeoutReports=[];m.medicalLimited=[];m.medicalInjured=[];
  for(const k of ['offside','icing'])m.rink.hockey.counts[k]={own:own[k],opponent:opp[k]};
  for(const i of [o,r]){
   const club=s.teams[i].name;
   for(const p of result.playerLines[i]){
    const real=bySide[i].get(String(p.id));
    if(!real)throw Error('En matchspelare saknas i den sparade karriären.');
    const seconds=round(p.iceTicks*STEP);
    if(!seconds&&!p.shots&&!p.penaltyMinutes&&!p.goals&&!p.assists)continue;
    const row={...leagueStatRow(real,club),seconds,ppSeconds:round(p.ppTicks*STEP),pkSeconds:round(p.pkTicks*STEP),goals:p.goals,assists:p.assists,shots:p.shots,pim:p.penaltyMinutes,saves:p.saves,against:p.goalsAgainst};
    box.players[club+':'+real.id]=row;
    if(i===o){
     m.iceTime[real.id]=seconds;
     if(p.limitTicks!=null&&p.iceTicks>=p.limitTicks)m.medicalLimited.push(String(real.id));
     if(real.health)real.health.load=trainingClamp(cell(real.health.load)+seconds/240);
     Object.assign(analysisPlayer(real),{seconds,profilePpSeconds:row.ppSeconds,ppSeconds:row.ppSeconds,pkSeconds:row.pkSeconds,centerC3Seconds:round((p.c3Ticks||0)*STEP),centerPkSeconds:row.pkSeconds,goals:p.goals,assists:p.assists,shots:p.shots,pim:p.penaltyMinutes});
     for(const [key,value] of Object.entries({goals:p.goals,assists:p.assists,shots:p.shots,pim:p.penaltyMinutes}))real[key]=cell(real[key])+value;
     const t=state.tacticalPlan,load=readinessLoad(t.tempo,t.forecheck,t.physicality);
     real.fatigue=Math.min(100,cell(real.fatigue)+readinessWork(seconds,real.attributes?.stamina??10,real.pos==='MV',load));
     m.energy.players[real.id]={level:p.energy,shift:0,seconds};
    }
   }
  }
  const injuryRows=roundEngine.validateInjuries(result.injuries??[],result.playerLines);
  recordInjuries(injuryRows,result.teamIds,m);
  for(const q of result.shotLog){
   const situation=q.side===o?q.situation:q.situation==='pp'?'pk':q.situation==='pk'?'pp':q.situation;
   a.shots.push({time:q.time,period:Math.min(4,q.period),side:asOwn(q.side),name:q.name,id:q.id,
    dangerous:q.dangerous,x:100*q.x/60,y:100*q.y/30,probability:Number.isFinite(q.xg)&&q.outcome!=='offside'?q.xg:null,outcome:q.outcome,situation});
  }
  let ownGoals=0,against=0;
  for(const e of result.timeline){
   const period=Math.min(4,e.period),absolute=(e.period<=3?(e.period-1)*1200:3600)+e.time;
   const stamp=Math.floor(e.time/60)+':'+String(Math.floor(e.time%60)).padStart(2,'0');
   const side=asOwn(e.side);
   if(e.type==='goal'){if(e.side===o)ownGoals++;else against++;}
   const type=e.type.startsWith('so-')||e.type==='coach-plan'||['entry-plan','zone-plan','special-plan','quick-order','bench-talk','period-talk','phase-order'].includes(e.type)?'strategy':e.type;
   m.events.unshift({type,text:e.text,time:stamp,period,side,playerId:e.scorerId??e.playerId});
   if(e.type==='goal')a.events.push({time:absolute,period,clock:stamp,type,side,text:e.text,scorerId:e.scorerId,
    scorer:bySide[e.side].get(String(e.scorerId))?.name||null,own:ownGoals,against,
    assists:(e.assistIds||[]).map(id=>({id,name:bySide[e.side].get(String(id))?.name||id}))});
   if(e.type==='timeout'){
    a.events.push({time:absolute,period,clock:stamp,type,side,text:e.text});
    m.timeoutReports.push({key:'ice-'+e.id,side,club:s.teams[e.side].name,time:absolute,seconds:e.seconds??30,players:e.recovery?.[o]??[]});
   }
   if(e.type==='coach-plan'){
    const pulse=side==='own'?coachPlanPulse(s,o,120,e.id):null;
    const evidence=pulse?{before:pulse.before,after:pulse.after,beforeSpecial:pulse.beforeSpecial,afterSpecial:pulse.afterSpecial,beforeReason:pulse.beforeReason,afterReason:pulse.afterReason}:null;
    a.events.push({time:absolute,period,clock:stamp,type:'strategy',side,text:e.text,coachPlan:true,...(e.aiCoach?{aiCoach:e.aiCoach}:{}),evidence});
   }
   if(['entry-plan','zone-plan','special-plan','quick-order','bench-talk','period-talk','phase-order'].includes(e.type))a.events.push({time:absolute,period,clock:stamp,type,side,text:e.text});
   if(e.type==='injury')a.events.push({time:absolute,period,clock:stamp,type:'injury',side,text:e.text,playerId:e.playerId});
   if(e.type==='medical-limit')a.events.push({time:absolute,period,clock:stamp,type:'strategy',side,text:e.text,playerId:e.playerId});
   if(e.type==='penalty')a.events.push({time:absolute,period,clock:stamp,type,side,text:e.text,minutes:2});
  }
  const used=s.teams[o].players.flatMap(p=>Object.entries(p.phaseUse??{}).flatMap(([key,ticks])=>{
   const [phase,role]=key.split(':');
   return root.NewIce.phaseRoles[phase]?.[role]&&Number.isInteger(ticks)&&ticks>0?[{name:p.name,phase,role,seconds:Math.round(ticks*STEP*10)/10}]:[];
  })).sort((a,b)=>b.seconds-a.seconds).slice(0,40);
  if(used.length)a.phaseRoleUse=used;
  if(m.analysisShootout){
   const text='Straffläggning: '+result.shootout.goals[o]+'–'+result.shootout.goals[r];
   a.events.push({time:result.liveSeconds,period:4,clock:gameTime(),type:'decider',side:asOwn(result.winner),text});
  }
 }
 function commit(){
  const m=state.live;if(!active(m)||m.icePilot.applied||transaction||careerSlotBusy)return false;
  const game=getMatch(m),result=game?.result(),scope=liveFixture(m),data=m.icePilot;
  if(!result||!scope||result.fixtureId!==data.fixtureId||fixtureKey(scope.g)!==data.fixtureId||
      result.teamIds[0]!==scope.g.home||result.teamIds[1]!==scope.g.away||result.mode!==(data.mode??'league')||result.mode!==scope.mode)return false;
  const {mode,record:g}=scope;
  if(mode==='friendly'&&!state.calendar?.stats)return false;
  m.running=false;watch=null;stopFrame();mirror(m,game);
  let batch;
  try{batch=readyRound(m);}
  catch(error){notice='Omgången kunde inte beräknas: '+error.message;render();return false;}
  if(!batch){render();paint();batchDOM(currentBatch);return false;}
  data.waiting=false;
  // Also keep the generated batch across a failed native save, allowing safe retry.
  data.roundResults=batch.plan.map((_,i)=>batch.results.get(i));
  const before=clone(state);transaction=true;
  const fail=error=>{
   transaction=false;state=before;cache=null;currentBatch=null;
   notice='Resultatet är inte registrerat. Prova att spara igen. '+error.message;
   render();paint();return false;
  };
  try{
   prepareReport(m,game,result);
   finishMatch(result.via!=='REG');
   if(state.live!==m||!m.finished||!g.played||!m.analysis.saved||
      (mode==='friendly'?(m.leagueBox.saved||g.own!==m.hv||g.against!==m.opp):(!g.statsRecorded||!m.leagueBox.saved)))throw Error('Resultatet blev inte registrerat i karriärens rapport.');
   data.applied=true;
   g.iceEngine='new-spatial';g.iceEngineId=data.fixtureId;
   delete data.roundPlan;delete data.roundResults;
   // One native save commits fixture, table and player aggregates together.
   transaction=false;
   const write=saveNow(true);if(!write)throw Error('Webbläsaren kunde inte spara resultatet.');
   return careerSlotOperation(write,()=>{stopBatch(batch);currentBatch=null;notice='';render();return true;},fail);
  }catch(error){return fail(error);}
 }
 function stopFrame(){if(frameId)cancelAnimationFrame(frameId);frameId=0;lastTime=null;carry=0;MatchAudio.silence();}
 function pause(reason='Matchen pausad.'){
  const m=state.live;if(!active(m))return false;
  m.running=false;m.pauseReason=reason;watch=null;stopFrame();const game=getMatch(m);if(game)mirror(m,game);
  saveNow();rerender();return true;
 }
 function arm(m){
  if(!m.icePilot.armed){
   depthLock();lockTrainingForMatch();markSocialPeriodStarted();m.icePilot.armed=true;
  }
 }
 function play(){
  const m=state.live;if(!active(m))return false;
  if(m.running)return pause();
  const game=getMatch(m);if(!game)return false;
  if(game.s.phase==='finished')return commit();
  startBatch(m);arm(m);if(game.s.phase==='intermission')game.startPeriod();
  m.running=true;m.pauseReason='';delete m.icePilot.injuryPending;lastSync=performance.now();saveNow();rerender();
  stopFrame();frameId=requestAnimationFrame(runFrame);return true;
 }
 function delegateStep(){
  const m=state.live;
  if(!active(m)||m.icePilot.mode!=='friendly'||!m.delegatedFriendly)return false;
  const game=getMatch(m);if(!game)return false;
  arm(m);m.running=true;
  if(game.s.phase==='intermission')game.startPeriod();
  if(game.s.phase!=='finished')game.step(100);
  if(game.s.phase==='finished'){commit();return false;}
  mirror(m,game);return true;
 }
 function fast(){
  const m=state.live;if(!active(m))return false;
  const game=getMatch(m);if(!game)return false;
  startBatch(m);watch=null;stopFrame();m.running=false;delete m.icePilot.injuryPending;arm(m);
  if(roundEngine.advance(game))return commit();
  pause('Matchen är ännu inte avgjord. Fortsätt spela eller snabbsimulera vidare.');return false;
 }
 function plan(key){
  const m=state.live,game=getMatch(m);if(!active(m)||!game||!game.plan(m.icePilot.ownSide,key))return;
  saveNow();updateControls();paint();
 }
 function entry(key){
  const m=state.live,game=getMatch(m);
  if(!active(m)||!game||!game.setEntryPlan(m.icePilot.ownSide,key))return false;
  saveNow();updateControls();return true;
 }
 function zone(part,key){
  const m=state.live,game=getMatch(m);
  if(!active(m)||!game||!game.setZonePlan(m.icePilot.ownSide,part,key))return false;
  saveNow();updateControls();return true;
 }
 const phaseDesk={owner:null,phase:'puck',unit:0,slot:1};
 function phaseRows(game,side,unit){
  const t=game.team(side),roles=['LW','C','RW','LD','RD'],opponent=game.team(1-side);
  const own=game.skaters(side),other=game.skaters(1-side);
  const onIce=t.unit===unit&&!t.lineChange&&!t.empty&&!opponent.empty&&
   ['ice','faceoff'].includes(game.s.phase)&&game.strength(side)===5&&game.strength(1-side)===5&&
   own.length===5&&other.length===5&&roles.every(role=>own.some(a=>a.role===role&&game.eligible(game.player(a))));
  const rows=onIce?roles.map(role=>game.player(own.find(a=>a.role===role))):
   roles.map(role=>t.players.find(p=>p.role===role&&(p.units??[p.unit]).includes(unit)&&game.eligible(p)&&
    !t.penalties.some(k=>k.id===p.id&&k.left>0))??null);
  return {rows,onIce};
 }
 function phaseBoard(field,value,source=null){
  const m=state.live,game=getMatch(m),host=document.getElementById('hm-native-phase-board');
  if(!active(m)||!game||!host||game.s.taskVersion!==1||['finished','shootout'].includes(game.s.phase))return false;
  const side=m.icePilot.ownSide,t=game.team(side);
  if(phaseDesk.owner!==m.icePilot)Object.assign(phaseDesk,{owner:m.icePilot,phase:'puck',unit:t.unit,slot:1});
  if(field==='phase'&&Object.hasOwn(root.NewIce.phaseRoles,value))phaseDesk.phase=value;
  if(field==='unit'&&Number.isInteger(value)&&value>=0&&value<4)phaseDesk.unit=value;
  if(field==='slot'&&Number.isInteger(value)&&value>=0&&value<5)phaseDesk.slot=value;
  const {phase,unit,slot}=phaseDesk,{rows,onIce}=phaseRows(game,side,unit);
  const key=JSON.stringify([phase,unit,slot,onIce,rows.map(p=>[p?.id,p?.phaseRoles?.[phase]])]);
  if(host.hmPhaseKey===key)return true;
  host.hmPhaseKey=key;
  const focused=host.contains?.(document.activeElement)?document.activeElement.id:null;
  host.innerHTML=tacticsLivePhaseRink(rows,phase,slot,unit,onIce);
  const id=source||(field?'hm-live-phase-'+field+(field==='unit'?'':'-'+value):focused);
  if(id)document.getElementById(id)?.focus?.({preventScroll:true});
  return true;
 }
 function phaseOrder(value,shownId,shownPhase){
  const m=state.live,game=getMatch(m);
  if(!active(m)||!game||phaseDesk.owner!==m.icePilot)return false;
  const side=m.icePilot.ownSide,{phase,unit,slot}=phaseDesk,p=phaseRows(game,side,unit).rows[slot];
  if(!p||shownId!==p.id||shownPhase!==phase){phaseBoard();return false;}
  if(!game.setPhaseRole(side,p.id,phase,value))return false;
  saveNow();phaseBoard();document.getElementById('hm-live-phase-order')?.focus?.({preventScroll:true});return true;
 }
 function matchup(key,value){
  const m=state.live,game=getMatch(m);
  if(!active(m)||!game||!Object.hasOwn({line:1,target:1,draw:1,rotation:1},key))return false;
  const side=m.icePilot.ownSide,orders=root.NewIce.spatialMatchupOf(game.team(side).matchup);
  const next=key==='rotation'?value:(value===''?null:Number(value));
  if(!game.setMatchup(side,{...orders,[key]:next}))return false;
  saveNow();updateControls();return true;
 }
 function line(i){
  const m=state.live,game=getMatch(m);if(!active(m)||!game||!game.queueLine(m.icePilot.ownSide,i))return;
  saveNow();updateControls();paint();
 }
 function special(kind,i){
  const m=state.live,g=getMatch(m);
  if(!active(m)||!g||!g.queueSpecial(m.icePilot.ownSide,kind,i))return false;
  saveNow();updateControls();paint();return true;
 }
 function specialPlan(kind,key){
  const m=state.live,g=getMatch(m);
  if(!active(m)||!g||!g.setSpecialPlan(m.icePilot.ownSide,kind,key))return false;
  saveNow();updateControls();return true;
 }
 function haRestart(edge){
  const m=state.live,g=getMatch(m);
  if(!active(m)||!g)return false;
  const side=m.icePilot.ownSide,changed=edge==='decline'?g.haDecline(side):g.chooseHaFaceoff(side,edge);
  if(!changed)return false;
  if(edge==='decline')m.pauseReason='Otillåtet zonutspel · välj tekningssida eller fortsätt.';
  saveNow();updateControls();paint();return true;
 }
 function faceoffSide(edge){
  const m=state.live,g=getMatch(m);
  if(!active(m)||!g||!g.chooseRestartSide(m.icePilot.ownSide,edge))return false;
  m.pauseReason='Tekningssida vald. Fortsätt till nedsläpp.';
  saveNow();updateControls();paint();return true;
 }
 function timeout(){
  const m=state.live,g=getMatch(m);
  if(!active(m)||!g||!g.takeTimeout(m.icePilot.ownSide))return false;
  // A requested timeout opens actual time to coach, even at 32×.
  return pause('Timeout · matchklocka och utvisningstid står stilla.');
 }
 function goalie(order){
  const m=state.live,g=getMatch(m);
  const orders={auto:null,pull:true,keep:false};
  if(!active(m)||!g||!Object.hasOwn(orders,order)||!g.requestGoalie(m.icePilot.ownSide,orders[order]))return false;
  saveNow();updateControls();paint();return true;
 }
 function quickOrder(group,key){
  const m=state.live,g=getMatch(m);
  if(!active(m)||!g||!g.setQuickOrder(m.icePilot.ownSide,group,key))return false;
  saveNow();updateControls();return true;
 }
 function benchTalk(key,target){
  const m=state.live,g=getMatch(m);
  if(!active(m)||!g||!g.benchMessage(m.icePilot.ownSide,key,target))return false;
  saveNow();updateControls();return true;
 }
 function periodTalk(key,target){
  const m=state.live,g=getMatch(m);
  if(!active(m)||!g||!g.benchMessage(m.icePilot.ownSide,key,target,true))return false;
  saveNow();updateControls();return true;
 }
 function applyBreakAdvice(){
  const m=state.live,g=getMatch(m),a=g?.breakAssessment(m.icePilot.ownSide)?.recommendation;
  return a?quickOrder(a.group,a.key):false;
 }
 function playUntil(mode){
  const m=state.live,g=getMatch(m);
  if(!active(m)||!g||!['whistle','period'].includes(mode)||['finished','shootout'].includes(g.s.phase))return false;
  if(watch?.record===m.icePilot&&watch.mode===mode){watch=null;updateControls();return true;}
  watch={record:m.icePilot,mode,whistles:g.s.whistles,liveTicks:g.s.liveTicks};
  if(!m.running)return play();
  updateControls();return true;
 }
 function setPace(p){
  const m=state.live;if(!active(m)||!playbackPaces.includes(p))return false;
  if(m.running&&p!==paceOf(m))lastTime=performance.now();
  m.icePilot.speed=p;saveNow();return true;
 }
 function setViewing(key){
  const m=state.live;if(!active(m)||!Object.hasOwn(viewingModes,key))return false;
  m.icePilot.viewing=key;spotlight=null;carry=0;if(m.running)lastTime=performance.now();
  saveNow();updateControls();paint();return true;
 }
 function setBetweenPace(p){
  const m=state.live;if(!active(m)||![4,8,16,32].includes(p))return false;
  m.icePilot.betweenSpeed=p;carry=0;if(m.running)lastTime=performance.now();
  saveNow();return true;
 }
 function runFrame(now){
  frameId=0;const m=state.live;
  if(!active(m)||!m.running){MatchAudio.silence();return;}
  const g=getMatch(m);if(!g){MatchAudio.silence();return;}
  // Presentation controls wall-clock pacing only. Feed the exact same fixed
  // simulation ticks as fast mode. Cap wall-clock debt so a backgrounded tab
  // does not burn through an unseen period when it wakes.
  if(lastTime!==null)carry=Math.min(160,carry+Math.min(250,Math.max(0,now-lastTime))*paceFor(m,g.s)*ticksPerSecond/1000);
  lastTime=now;let n=0;
  while(carry>=1&&n++<100){
   const h=g.s.haRegroup,wasAdv=h.advantage,wasFace=h.faceoffFor,before=g.s.eventSeq,beforeWhistles=g.s.whistles,shots=g.s.shotLog.length;
   g.one();carry--;
   if(g.s.phase==='finished'){
    const view=viewingOf(m),goal=g.s.eventSeq>before&&g.s.events.findLast(e=>e.id>before&&(e.type==='goal'||e.type==='so-goal'));
    if(goal&&view!=='full'&&view!=='text'){
     spotlight={record:m.icePilot,until:g.s.tick};
     pause(goal.text+' · '+g.s.reason);return;
    }
    commit();return;
   }
   if(g.s.phase==='intermission'){pause(g.s.reason);return;}
   const own=m.icePilot.ownSide;
   const injury=g.s.eventSeq>before&&g.s.events.findLast(e=>e.id>before&&e.type==='injury'&&e.side===own);
   if(injury){
    m.icePilot.injuryPending={text:injury.text,id:injury.playerId,role:injury.role};
    pause(injury.text+' · se ersättaren eller ändra kedja innan du fortsätter.');return;
   }
   const limit=g.s.teams[own].hasLimits&&g.s.eventSeq>before&&g.s.events.findLast(e=>e.id>before&&e.type==='medical-limit'&&e.side===own);
   if(limit){pause(limit.text+' · tränarstaben sätter in en spelklar ersättare.');return;}
   if(!wasAdv&&h.advantage?.side===1-own){pause('Fortsätt för att ta chansen, eller avstå och ta tekning.');return;}
   if(wasFace===null&&h.faceoffFor===own){pause('Otillåtet zonutspel · välj tekningssida eller fortsätt.');return;}
   if(watch?.record===m.icePilot&&watch.mode==='whistle'&&g.s.phase==='faceoff'&&g.s.liveTicks>watch.liveTicks&&g.s.whistles>watch.whistles){
    pause('Paus vid nästa avblåsning · '+g.s.reason);return;
   }
   const mode=viewingOf(m);
   if(mode!=='full'&&mode!=='text'){
    const event=g.s.eventSeq>before&&g.s.events.findLast(e=>e.id>before&&(e.type==='goal'||e.type==='so-goal'||mode!=='goals'&&e.type==='penalty'));
    const shot=mode!=='goals'&&g.s.shotLog.length>shots&&g.s.shotLog.at(-1);
    if(event||shot&&(mode==='extended'||mode==='expanded'&&(shot.dangerous||shot.xg>=.12)||mode==='key'&&(Number.isFinite(shot.xg)?shot.xg>=.20:shot.dangerous))){
     spotlight={record:m.icePilot,until:g.s.tick+ticksPerSecond*(event?5:3)};
     carry=0;mirror(m,g);updateControls();paint();arenaEffects(m,g,now);lastPaint=now;
    }
   }
   if(g.s.whistles>beforeWhistles&&g.s.restartChoice?.side===own){
    pause(g.s.reason+' · välj tekningssida eller fortsätt.');return;
   }
  }
  if(now-lastPaint>70){mirror(m,g);paint();arenaEffects(m,g,now);updateControls();lastPaint=now;}
  if(now-lastSync>5500){saveNow();lastSync=now;}
  frameId=requestAnimationFrame(runFrame);
 }
 const panels=['coach','bench','stats','log'];
 const filterLabels={all:'Alla',goal:'Mål',penalty:'Utvisningar',coach:'Spelsätt',stop:'Stopp & beslut'};
 const goalEvents=new Set(['goal','so-goal','so-miss']);
 const stopEvents=new Set(['quick-order','bench-talk','period-talk','special-plan','faceoff-choice','zone-plan','entry-plan','period','icing','offside','timeout','ha-regroup','medical-limit','injury','empty-net','goalie-back','coach-plan','coach','special-unit','change','fly-change']);
 let logFilter='all';
 function filterLog(value){
  if(!Object.hasOwn(filterLabels,value))return;
  logFilter=value;updateControls();
  const control=document.getElementById('ice-pilot-log-filter');if(control)control.value=logFilter;
 }

 const panelLabels={coach:'Taktik',bench:'Bänk',stats:'Statistik',log:'Händelser'};
 const tacticalNotes={balanced:'Standardtempo och avvägd risk.',press:'Hårdare forecheck i offensiv zon.',counter:'Högre tempo och större risk i anfallen.',protect:'Lägre risk och lugnare tempo.'};
 const spatialStats=[['attempts','Skottförsök'],['saves','Räddningar'],['draws','Vunna tekningar'],['completed','Lyckade passningar'],['offside','Offside'],['icing','Icing']];
 function showPanel(panel,focus=false){
  const m=state.live;
  if(!active(m)||!panels.includes(panel))return false;
  m.icePilot.panel=panel;updatePanels(panel);updateControls();saveNow();
  if(focus)document.getElementById('ice-pilot-tab-'+panel)?.focus?.();
  return true;
 }
 function updatePanels(panel){
  for(const name of panels){
   const selected=name===panel,t=document.getElementById('ice-pilot-tab-'+name),p=document.getElementById('ice-pilot-panel-'+name);
   if(t){t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1;}
   if(p)p.hidden=!selected;
  }
 }
 function panelsKey(event){
  const key=event.key;
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(key))return;
  const panel=state.live?.icePilot?.panel??'coach';
  event.preventDefault();
  const now=Math.max(0,panels.indexOf(panel));
  const next=key==='Home'?0:key==='End'?panels.length-1:(now+(key==='ArrowLeft'?-1:1)+panels.length)%panels.length;
  showPanel(panels[next],true);
 }
 function rerender(){
  const target=document.activeElement,root=document.getElementById('ice-pilot-root');
  const id=target?.id&&root?.contains?.(target)?target.id:null;
  render();paint();updateControls();
  if(id)document.getElementById(id)?.focus?.({preventScroll:true});
 }
 function eventLog(element,s,panel){
  if(panel!=='log'||!element||!document.defaultView)return;
  // Do not alarm or re-render for every pass. Only material events go in the log.
  const rows=(logFilter==='coach'?s.timeline:s.events).filter(e=>logFilter==='coach'?['coach-plan','entry-plan','zone-plan','special-plan','quick-order','bench-talk','period-talk','phase-order'].includes(e.type):logFilter==='goal'?goalEvents.has(e.type):logFilter==='penalty'?e.type==='penalty':logFilter==='stop'?stopEvents.has(e.type):e.type==='penalty'||Boolean(e.aiCoach)||goalEvents.has(e.type)||stopEvents.has(e.type)).slice(-20).reverse();
  const stamp=logFilter+':'+(rows[0]?.id??0);
  if(element.dataset.latest===stamp)return;
  element.dataset.latest=stamp;
  if(!rows.length){
   const li=document.createElement('li');li.textContent='Inga händelser att visa ännu.';element.replaceChildren(li);return;
  }
  element.replaceChildren(...rows.map(e=>{
   const li=document.createElement('li'),time=document.createElement('b'),caption=document.createElement('span');
   time.textContent=(e.period<=3?'P'+e.period:e.type.startsWith('so-')?'STR':'FÖRL')+' · '+clockSeconds(e.time);
   caption.textContent=(e.side===null?'':s.teams[e.side]?.name+' · ')+e.text;
   li.className='ice-pilot-event';li.append(time,caption);return li;
  }));
 }
 function updateControls(){
  const m=state.live,g=getMatch(m),el=id=>document.getElementById(id);if(!g||!el('ice-pilot-play'))return;
  const s=g.s,t=s.teams[m.icePilot.ownSide],text=(id,v)=>{const node=el(id);if(node&&node.textContent!==v)node.textContent=v;};
  text('ice-pilot-clock',heading(s)+' · '+clock(s));
  text('ice-pilot-score',(s.result?.score??s.teams.map(t=>t.totals.goals)).join(' – '));
  const [home,away]=s.teams.map(t=>t.totals),pair=k=>home[k]+' – '+away[k];
  const rinkStage=el('ice-pilot-stage'),brief=el('ice-pilot-live-summary'),show=showsIce(m,s);
  if(rinkStage)rinkStage.hidden=!show;
  if(brief)brief.hidden=show||s.intermissionVersion===1&&s.phase==='intermission';
   const modeKey=viewingOf(m);
  text('ice-pilot-view-note',viewingModes[modeKey][1]);
  const between=el('ice-pilot-between-wrap');if(between)between.hidden=modeKey==='full'||modeKey==='text';
  if(!show){
   text('ice-pilot-summary-title',modeKey==='text'?'Matchen i text':'Mellan höjdpunkterna');
   const elapsed=s.liveTicks*STEP;
   const first=Math.max(0,elapsed-300),shotPressure=[0,0],xgPressure=[0,0];
   for(const q of s.shotLog)if(q.time>=first&&q.outcome!=='offside'){
    if(q.outcome==='save'||q.outcome==='goal')shotPressure[q.side]++;
    if(Number.isFinite(q.xg))xgPressure[q.side]+=q.xg;
   }
   text('ice-pilot-recent-shots',shotPressure.join(' – '));
   text('ice-pilot-recent-xg',s.shotModelVersion===1?xgPressure.map(x=>x.toFixed(2).replace('.',',')).join(' – '):'Ej tillgängligt');
   text('ice-pilot-summary-event',s.timeline.findLast(e=>['goal','penalty','so-goal'].includes(e.type))?.text??'Inga mål eller utvisningar ännu.');
  }
  text('ice-pilot-shots',pair('shots'));text('ice-pilot-chances',pair('chances'));
  if(s.shotModelVersion===1&&el('ice-pilot-xg')){
   const estimated=[0,0];
   for(const q of s.shotLog)if(Number.isFinite(q.xg)&&q.outcome!=='offside')estimated[q.side]+=q.xg;
   text('ice-pilot-xg',estimated.map(x=>x.toFixed(2).replace('.',',')).join(' – '));
  }
  for(const [key] of spatialStats)text('ice-pilot-stat-'+key,pair(key));
  const progress=el('ice-pilot-segment');if(progress){progress.max=s.periodTicks||1;progress.value=s.elapsed;}
  const stage=el('ice-pilot-route');if(stage?.querySelectorAll){const phase=s.phase==='finished'?'finished':s.phase==='intermission'?'intermission':!s.liveTicks?'pregame':'running';for(const step of stage.querySelectorAll('[data-mdf-step]')){if(step.dataset.mdfStep===phase)step.setAttribute('aria-current','step');else step.removeAttribute('aria-current');}}
  text('ice-pilot-power',home.ppGoals+'/'+home.ppChances+' – '+away.ppGoals+'/'+away.ppChances);
  const penalty=s.teams.flatMap(club=>club.penalties.slice(0,2).map(p=>club.name+' '+clockSeconds(remainingSeconds(p.left))));
  text('ice-pilot-penalties',penalty.length?penalty.join(' · '):'Inga aktiva utvisningar');
  const panel=panels.includes(m.icePilot.panel)?m.icePilot.panel:'coach';
  eventLog(el('ice-pilot-log'),s,panel);
  for(const n of [10,30]){const replay=el('ice-pilot-replay-'+n);if(replay)replay.disabled=(s.replay?.ring.length??0)<2;}
  text('ice-pilot-line-status',t.lineChange&&!t.lineChange.kind?'Kedja '+(t.lineChange.unit+1)+' byter in':
   'Kedja '+(t.unit+1)+' på isen'+(t.pending==null?'':' · kedja '+(t.pending+1)+' köad'));
  text('ice-pilot-play',m.running?'Pausa':s.phase==='finished'?'Spara slutresultat':s.phase==='intermission'?'Fortsätt efter pausen':s.liveTicks?'Fortsätt spela':'Starta matchen');
  text('ice-pilot-info',notice||(!m.running&&s.liveTicks?m.pauseReason:null)||s.events.at(-1)?.text||'Redo för nedsläpp');
  const until=el('ice-pilot-until'),mode=el('ice-pilot-watch'),armed=watch?.record===m.icePilot;
  if(until){until.disabled=['finished','shootout'].includes(s.phase);until.setAttribute('aria-pressed',String(armed));}
  if(mode&&armed)mode.value=watch.mode;
  text('ice-pilot-until',armed?'Avbryt valt stopp':'Spela till');
  const locker=el('ice-pilot-break-room');
  if(locker){
   const evidence=g.breakAssessment(m.icePilot.ownSide);
   locker.hidden=!evidence;
   if(evidence){
    const {own,rival,dangerous,ownxg,rivalxg,rivalChange,recommendation}=evidence;
    const pair=(a,b)=>a+' – '+b, ownName=t.name, rivalName=s.teams[1-m.icePilot.ownSide].name;
    text('ice-pilot-break-title','Periodpaus · '+heading(s));
    text('ice-pilot-break-clubs',ownName+' först · '+rivalName+' därefter');
    text('ice-pilot-break-goals',pair(own.goals,rival.goals));text('ice-pilot-break-shots',pair(own.shots,rival.shots));
    text('ice-pilot-break-xg',s.shotModelVersion===1?pair(ownxg.toFixed(2).replace('.',','),rivalxg.toFixed(2).replace('.',',')):'Ej tillgängligt');
    text('ice-pilot-break-pp',pair(own.ppGoals+'/'+own.ppChances,rival.ppGoals+'/'+rival.ppChances));
    text('ice-pilot-break-rival',rivalChange?'Motståndaren ändrade: '+rivalChange.text:'Ingen registrerad taktisk ändring från motståndaren i perioden.');
    text('ice-pilot-break-advice',recommendation?.reason??'Inget tydligt skäl att ändra spelsättet utifrån periodens siffror.');
    const apply=el('ice-pilot-break-apply');apply.hidden=!recommendation;
    if(recommendation){const applied=t.quick?.[recommendation.group]===recommendation.key;apply.disabled=applied;text('ice-pilot-break-apply',applied?'Direktivet är aktivt':'Använd: '+quickOrders[recommendation.group][recommendation.key]);}
    const talk=t.benchVoice?.breakTalk,done=talk?.period===s.period;
    el('ice-pilot-break-send').disabled=done;
    text('ice-pilot-break-feedback',done?talk.reactions.map(x=>x.name+': '+x.response.toLowerCase()).join(' · '):'Ett pausprat per period. Spelarna kan reagera olika.');
   }
  }
  const summary=el('ice-pilot-period-summary');if(summary)summary.hidden=s.phase!=='intermission'||s.intermissionVersion===1;
  if(s.phase==='intermission'){
   const [a,b]=s.teams.map(t=>t.periodStats[s.period-1]);
   text('ice-pilot-period-title',heading(s)+' · summering');
   text('ice-pilot-period-goals',a.goals+' – '+b.goals);
   text('ice-pilot-period-shots',a.shots+' – '+b.shots);
   text('ice-pilot-period-power',a.ppGoals+'/'+a.ppChances+' – '+b.ppGoals+'/'+b.ppChances);
  }
  for(const key of Object.keys(tactics))el('ice-pilot-plan-'+key)?.setAttribute('aria-pressed',String(t.plan===key));
  if(t.quick){
   for(const [group,key] of Object.entries(t.quick)){
    const select=el('ice-pilot-quick-'+group);if(select){select.value=key;select.disabled=['finished','shootout'].includes(s.phase);}
   }
   const labels=Object.entries(t.quick).filter(([,key])=>key!=='balanced').map(([group,key])=>quickOrders[group][key]);
   text('ice-pilot-quick-active',labels.length?'Aktiva: '+labels.join(' · '):'Inga aktiva snabbdirektiv.');
   const talk=el('ice-pilot-talk-send'),b=t.benchVoice;
   if(talk){
    const waiting=Math.max(0,b.next-s.liveTicks);
    talk.disabled=!s.liveTicks||waiting>0||!['ice','faceoff'].includes(s.phase);
    text('ice-pilot-talk-state',waiting?'Nytt besked om '+clockSeconds(remainingSeconds(waiting))+' speltid.':s.phase==='intermission'?'Vänta till nästa period.':!s.liveTicks?'Tillgängligt efter nedsläpp.':'Välj vem du vill prata med.');
    text('ice-pilot-talk-response',b.last?b.last.reactions.map(x=>x.name+': '+x.response.toLowerCase()).join(' · '):'');
   }
  }
  const entrySelect=el('ice-pilot-entry-plan');if(entrySelect){entrySelect.value=t.entryPlan??'balanced';entrySelect.disabled=['finished','shootout'].includes(s.phase);text('ice-pilot-entry-note',entryPlans[entrySelect.value]?.note??'');}
  for(const part of ['attack','defense']){
   const select=el('ice-pilot-zone-'+part);
   if(select){select.value=t.zonePlans?.[part]??'balanced';select.disabled=['finished','shootout'].includes(s.phase);text('ice-pilot-zone-note-'+part,zonePlans[part][select.value]?.note??'');}
  }
  const own=m.icePilot.ownSide,kind=g.specialKind(own),status=t.specialState,held=g.lineLocked(own);
  if(panel==='coach'){
   const board=el('hm-native-phase-board');if(board?.parentElement?.open)phaseBoard();
   const orders=root.NewIce.spatialMatchupOf(t.matchup),finished=['finished','shootout'].includes(s.phase);
   for(const key of ['line','target','draw','rotation']){
    const select=el('hm-native-matchup-'+key);
    if(select){select.value=orders[key]??'';select.disabled=finished;}
   }
   const unitLabel=team=>g.specialKind(team.side)?'speciallag':team.lineChange?'pågående byte':'kedja '+(team.unit+1);
   const other=s.teams[1-own];
   text('hm-native-matching-status',t.name+': '+unitLabel(t)+' · '+other.name+': '+unitLabel(other));
  }
  text('ice-pilot-coach-note',s.phase==='intermission'?'Periodpaus. Välj spelsätt eller nästa formation innan du fortsätter.':held?'Nästa byte är låst fram till nedsläpp.':kind==='pp'?'Powerplay. Se pågående enhet och köa nästa nedan.':kind==='pk'?'Boxplay. Se pågående enhet och köa nästa nedan.':'Aktivt spelsätt: '+(tactics[t.plan]?.label||t.plan)+'. '+(tacticalNotes[t.plan]||''));
  if(panel==='coach'){
   const pulse=coachPlanPulse(s,own);
   const name=el('ice-pilot-coach-change');
   if(name){
    if(!pulse){name.hidden=true;}
    else{
     name.hidden=false;
     text('ice-pilot-change-plan',pulse.e.text);
     const label=(pair,special)=>pair.join(' – ')+(special?' · '+special+' i numerärt över-/underläge':'');
     text('ice-pilot-change-before',pulse.before?label(pulse.before,pulse.beforeSpecial):pulse.beforeReason==='change'?'Spelsättet ändrades i jämförelseperioden':'För tidigt i matchen');
     text('ice-pilot-change-after',pulse.after?label(pulse.after,pulse.afterSpecial):pulse.afterReason==='change'?'Nytt spelsätt bröt jämförelsen':pulse.afterReason==='ended'?'Matchen tog slut innan 2:00':`Väntar · ${clockSeconds(pulse.elapsed)} av 2:00`);
    }
   }
  }
  if(panel==='bench')text('ice-pilot-players-on',s.actors.filter(a=>a.side===own).map(a=>{const p=g.player(a);return p.name+(s.taskVersion===1&&matchTasks[p.matchTask]?' · '+matchTasks[p.matchTask].label:'')+' ('+Math.round(p.energy)+' %)';}).join(' · ')||'Spelarna visas när de går ut på isen.');
  if(panel==='bench'&&s.staminaVersion===1){
   const states={unavailable:'Saknas',special:'Speciallag',ice:'På isen',queued:'Köad',ready:'Tillgänglig'};
   for(const row of g.benchUsage(own)){
    text('ice-pilot-shift-'+row.unit,(row.seconds==null?'–':clockSeconds(row.seconds))+' · '+states[row.status]);
    text('ice-pilot-energy-'+row.unit,row.energy==null?'–':row.energy+' %');
    text('ice-pilot-load-'+row.unit,row.load==null?'–':row.load+' %');
   }
  }
  const ha=el('ice-pilot-ha-side'),adv=el('ice-pilot-ha-advantage');
  if(ha)ha.hidden=s.phase!=='faceoff'||s.haRegroup.faceoffFor!==own;
  const faceoff=el('ice-pilot-faceoff-side');if(faceoff)faceoff.hidden=s.phase!=='faceoff'||s.restartChoice?.side!==own;
  if(adv)adv.hidden=s.haRegroup.advantage?.side!==1-own;
  const timeout=el('ice-pilot-timeout'),goalie=el('ice-pilot-goalie'),opp=s.teams[1-own];
  if(timeout){timeout.disabled=!g.canTimeout(own);text('ice-pilot-timeout',t.timeoutUsed?'Timeout använd':'Ta timeout');}
  text('ice-pilot-timeout-note',t.timeoutUsed?'En timeout använd.':held?'Ingen timeout när laget inte får byta.':s.phase==='faceoff'&&s.liveTicks?'30 sekunders paus. Match- och utvisningsklockan står stilla.':'En timeout per match. Kan tas vid en avblåsning efter nedsläpp.');
  if(goalie){
   goalie.disabled=!g.canRequestGoalie(own);
   goalie.value=t.goalieRequest===null?'auto':t.goalieRequest?'pull':'keep';
   text('ice-pilot-goalie-note',s.period!==3?'Beslutet är tillgängligt i tredje perioden.':held?'Beslutet är låst fram till nedsläpp.':t.empty?
    (t.goalieRequest===false?'Tom kasse · målvakten återvänder när pucken är ur egen zon eller spelet blåses av.':'Tom kasse · en extra utespelare är på isen.'):
    t.goalieRequest===true?'Begärt · extra utespelare kommer när ni har pucken på anfallssidan och en spelare finns på bänken.':
    t.goalieRequest===false?'Målvakten stannar i kassen.':'Automatik vid sent underläge om laget har pucken på anfallssidan.');
  }
  text('ice-pilot-strength','Utespelare (hemma–borta): '+g.skaters(0).length+'–'+g.skaters(1).length+(t.empty?' · Egen kasse tom':'')+(opp.empty?' · Motståndarens kasse tom':''));
  const onIce=s.actors.filter(a=>a.side===own);
  for(let i=0;i<8;i++){
   const a=onIce[i],chip=el('ice-pilot-live-skater-'+i);
   if(chip)chip.hidden=!a;
   if(!a)continue;
   const p=g.player(a),line=s.playerStats[p.id],energy=Math.round(p.energy);
   text('ice-pilot-live-number-'+i,'#'+p.number);
   text('ice-pilot-live-name-'+i,p.name);
   const mood=p.benchFocus?.until>s.liveTicks?p.benchFocus.response:null;
   text('ice-pilot-live-role-'+i,(a.role==='G'?'MV':a.role)+(mood&&mood!=='Oförändrad'?' · '+mood.toLowerCase():''));
   text('ice-pilot-live-energy-'+i,energy+' %');
   text('ice-pilot-live-ice-'+i,clockSeconds((line?.iceTicks??0)*STEP));
   if(chip)chip.setAttribute('data-energy-level',energy<45?'low':energy<65?'medium':'good');
  }
  const medical=el('ice-pilot-medical');
  if(medical&&t.hasLimits){
   const rows=t.players.filter(p=>p.limitTicks!=null).map(p=>{
    const used=s.playerStats[p.id].iceTicks;
    return p.name+': '+clockSeconds(used*STEP)+' av '+clockSeconds(p.limitTicks*STEP)+(used>=p.limitTicks?' · spelar inte mer':'');
   });
   const signature=rows.join('|');
   if(medical.getAttribute('data-state')!==signature){
    medical.setAttribute('data-state',signature);
    medical.replaceChildren(...rows.map(value=>{const li=document.createElement('li');li.textContent=value;return li;}));
   }
  }
  const card=el('ice-pilot-injury'),injury=m.icePilot.injuryPending;
  if(card){
   card.hidden=!injury;
   const reserve=injury?.role==='G'?t.players[g.goalieIndex(own)]:null;
   text('ice-pilot-injury-text',injury?injury.text+'. '+(reserve?'Reservmålvakt: '+reserve.name+'.':'Välj nästa kedja i Taktik eller fortsätt med en spelklar ersättare.'):'');
  }
  const lock=el('ice-pilot-lock');
  if(lock){lock.hidden=!held;text('ice-pilot-lock',held?s.reason+': samma spelare står kvar':'');}
  const name=k=>k==='pp'?'PP':'BP';
  if(t.special&&s.specialPlanVersion===1)for(const kind of ['pp','pk']){
   const select=el('ice-pilot-special-style-'+kind);
   if(select){select.value=t.special.styles[kind];select.disabled=['finished','shootout'].includes(s.phase);text('ice-pilot-special-note-'+kind,specialPlans[kind][select.value]?.note??'');}
  }
  if(t.special){
   const activeUnit=kind?name(kind)+(status.unit[kind]+1):'Lika styrka';
   const queued=kind?(status.pending[kind]??(t.lineChange?.kind===kind?t.lineChange.unit:null)):null;
   text('ice-pilot-special-status',held?'Byte spärrat vid tekningen':activeUnit+(queued===null?'':' · '+name(kind)+(queued+1)+' väntar på byte'));
   text('ice-pilot-special-ice',kind?'På isen: '+g.skaters(m.icePilot.ownSide).map(a=>g.player(a).name).join(' · ')
    :'Välj vilken enhet som ska börja nästa powerplay eller boxplay.');
   for(const k of ['pp','pk'])for(const i of [0,1]){
    const b=el('ice-pilot-special-'+k+i);if(!b)continue;
    const queuedSelected=status.pending[k]===i,playing=kind===k&&status.kind===k&&status.unit[k]===i&&!held;
    b.setAttribute('aria-pressed',String(queuedSelected||playing));b.setAttribute('data-playing',String(playing));
    b.disabled=s.phase==='finished'||s.phase==='shootout';
   }
  }
  for(let i=0;i<4;i++){const b=el('ice-pilot-unit-'+i);if(b){b.disabled=i===t.unit&&!t.lineChange;b.setAttribute('aria-pressed',String(i===t.pending||i===t.lineChange?.unit));}}
 }
 function recentReplay(seconds){
  const m=state.live,g=getMatch(m),r=g?.s.replay;
  if(!active(m)||!r||![10,30].includes(seconds)||r.ring.length<2)return false;
  if(m.running)pause('Spelat förlopp · matchen är pausad.');
  const frames=r.ring.filter(f=>f.tick>=g.s.tick-seconds*ticksPerSecond&&root.NewIce.decodeReplayFrame(f.frame)?.period===g.s.period);
  return openIceReplay({label:'Senaste '+seconds+' sekunderna',frames},r.players,m.icePilot.ownSide);
 }
 function arenaEffects(m,g,now){
  const node=document.getElementById('hm-spatial-atmosphere'),visible=!!node&&!document.hidden&&state.page==='match';
  const playing=Boolean(m.running),audio=visible&&playing&&spatialCrowdOn()&&showsIce(m,g.s)&&paceFor(m,g.s)<=8;
  const {scene,cue,bed}=SpatialAtmosphere.sample(g.s,{source:m.icePilot,visible,playing,audio,now});
  SpatialAtmosphere.draw(node,scene);
  MatchAudio.spatial(audio,studioAudioPreferences().volume||.35,bed,cue);
 }
 function paint(){
  const m=state.live,g=getMatch(m),c=document.getElementById('ice-pilot-rink');if(!g||typeof c?.getContext!=='function')return;
  if(!showsIce(m,g.s))return;
  const s=g.s,ctx=c.getContext('2d');if(!ctx)return;
  ctx.setTransform(16,0,0,16,0,0);
  const surface=ctx.createLinearGradient(0,0,0,30);
  surface.addColorStop(0,'#c7e4f4');surface.addColorStop(.31,'#eefaff');surface.addColorStop(.67,'#e5f6fd');surface.addColorStop(1,'#c8dff1');
  ctx.fillStyle=surface;ctx.fillRect(0,0,60,30);
  const mark=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();};
  const dot=(x,y,r,color)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();};
  ctx.strokeStyle='#a85369';ctx.lineWidth=.11;
  for(const [x,y] of [[10,8],[10,22],[50,8],[50,22]]){mark(x,y,2.7);dot(x,y,.16,'#a85369');}
  if(s.restartVersion===1)for(const [x,y] of faceoffDots)if(x===24||x===36)dot(x,y,.16,'#a85369');
  ctx.strokeStyle='#316a9b';mark(30,15,2.7);dot(30,15,.15,'#316a9b');
  for(const [x,color] of [[4,'#b1475c'],[22,'#316a9b'],[30,'#b1475c'],[38,'#316a9b'],[56,'#b1475c']]){
   ctx.beginPath();ctx.strokeStyle=color;ctx.moveTo(x,0);ctx.lineTo(x,30);ctx.stroke();
  }
  for(const [x,d] of [[4,1],[56,-1]]){
   ctx.fillStyle='#b4dce9';ctx.fillRect(d>0?x:x-1.6,14,1.6,2);
   ctx.strokeStyle='#a85369';ctx.strokeRect(d>0?x-1:x,14.05,1,1.9);
  }
  ctx.strokeStyle='#507088';ctx.lineWidth=.22;ctx.strokeRect(.14,.14,59.72,29.72);
  for(const a of s.actors){
   const p=g.player(a),own=a.side===m.icePilot.ownSide,r=a.role==='G'?.70:.58;
   dot(a.x+.04,a.y+.11,r+.10,'#1b2b4d60');
   dot(a.x,a.y,r+.07,'#202d49');dot(a.x,a.y,r-.025,own?'#ffcd6d':'#2862a2');
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold .53px sans-serif';ctx.fillStyle=own?'#0c1820':'white';ctx.fillText(String(p.number),a.x,a.y);
   if(Number.isFinite(a.heading)&&Math.hypot(a.vx,a.vy)>.6){
    const u=Math.cos(a.heading),v=Math.sin(a.heading);
    for(const s of [-1,1])dot(a.x+u*(r-.11)-s*v*.15,a.y+v*(r-.11)+s*u*.15,.055,own?'#26384d':'#dcecff');
   }
  }
  dot(s.puck.x,s.puck.y,.27,'#f8feff');dot(s.puck.x,s.puck.y,.19,'#101720');
 }
 function view(){
  const m=state.live;if(!active(m))return null;
  let game;
  try{game=getMatch(m);}catch(error){return '<section class="ice-pilot" role="alert">Testmatchen kunde inte läsas. Den vanliga karriären är oförändrad.</section>';}
  if(!game)return '<section class="ice-pilot" role="alert">Testmatchen saknar en giltig sparning.</section>';
  const s=game.s,t=s.teams[m.icePilot.ownSide],panel=panels.includes(m.icePilot.panel)?m.icePilot.panel:'coach';
  requestAnimationFrame(now=>{
   if(state.live!==m||!active(m))return;
   paint();arenaEffects(m,game,now);updateControls();
   try{const batch=startBatch(m);if(batch){batchDOM(batch);if(m.icePilot.waiting&&batch.results.size===batch.plan.length)commit();}}
   catch(error){notice=error.message;updateControls();}
  });
  return `<section class="ice-pilot" id="ice-pilot-root">
   <div id="ice-pilot-route">${matchdayTimeline(!s.liveTicks?'pregame':s.phase==='intermission'?'intermission':s.phase==='finished'?'finished':'running')}</div>
   <div class="hm-spatial-fixture"><small>${m.icePilot.kind?'NY MATCHMOTOR':'ISOLERAD TESTKARRIÄR'} · ${s.mode==='friendly'?'TRÄNINGSMATCH UTAN LIGAPOÄNG':s.mode==='playoff'?'SLUTSPEL · SUDDEN DEATH':'GRUNDSERIE'} · ${trainingSafe(matchVenue(m).arena)}</small></div>
   <header class="ice-pilot-scoreboard" aria-label="Matchresultat hemma och borta">
    <strong class="ice-pilot-home">${clubCrest(s.teams[0].name)}<span>${trainingSafe(s.teams[0].name)} <small>Hemma</small></span></strong>
    <div><b id="ice-pilot-score">${(s.result?.score??s.teams.map(t=>t.totals.goals)).join(' – ')}</b><span id="ice-pilot-clock">${heading(s)} · ${clock(s)}</span><progress id="ice-pilot-segment" aria-label="Tid spelad i perioden" max="${s.periodTicks||1}" value="${s.elapsed}"></progress><small class="ice-pilot-clock-note hm-spatial-score-meta"><span id="ice-pilot-strength"></span><span id="ice-pilot-penalties"></span></small></div>
    <strong class="ice-pilot-away">${clubCrest(s.teams[1].name)}<span>${trainingSafe(s.teams[1].name)} <small>Borta</small></span></strong>
   </header>
   <div class="ice-pilot-controls hm-spatial-transport" aria-label="Spela matchen"><button class="btn" id="ice-pilot-play" onclick="IceCareer.play()">${s.liveTicks?'Fortsätt spela':'Starta matchen'}</button>
   <label>När ska spelet stanna? <select id="ice-pilot-watch"><option value="whistle">Nästa avblåsning</option><option value="period">Nästa periodpaus</option></select></label>
   <button class="btn secondary" id="ice-pilot-until" aria-pressed="false" onclick="IceCareer.playUntil(document.getElementById('ice-pilot-watch').value)">Spela till</button>
   <button class="btn secondary" id="ice-pilot-fast" onclick="IceCareer.fast()">Snabbsimulera till slutsignal</button>
   <label>Visningstempo <select id="ice-pilot-speed" onchange="IceCareer.setPace(Number(this.value))">${playbackPaces.map(x=>`<option value="${x}" ${x===paceOf(m)?'selected':''}>${String(x).replace('.',',')}×</option>`).join('')}</select></label>
   <label>Matchvisning <select id="ice-pilot-viewing" onchange="IceCareer.setViewing(this.value)">${Object.entries(viewingModes).map(([k,[label]])=>`<option value="${k}" ${k===viewingOf(m)?'selected':''}>${label}</option>`).join('')}</select></label>
   <label id="ice-pilot-between-wrap" hidden>Mellan lägen <select id="ice-pilot-between" onchange="IceCareer.setBetweenPace(Number(this.value))">${[4,8,16,32].map(x=>`<option value="${x}" ${x===betweenOf(m)?'selected':''}>${x}×</option>`).join('')}</select></label></div>
   ${t.hasLimits?'<section class="ice-pilot-medical" aria-labelledby="ice-pilot-medical-title"><h3 id="ice-pilot-medical-title">Begränsad comeback</h3><ul id="ice-pilot-medical"></ul></section>':''}
   <section id="ice-pilot-injury" class="ice-pilot-injury" hidden aria-labelledby="ice-pilot-injury-title">
    <strong id="ice-pilot-injury-title">Spelare skadad</strong>
    <p id="ice-pilot-injury-text"></p>
    <button class="btn secondary" onclick="matchArenaSetLayout('bench');IceCareer.showPanel('coach',true)">Se taktik och kedjor</button>
    <button class="btn" onclick="IceCareer.play()">Fortsätt med ersättaren</button>
   </section>
   <p id="ice-pilot-lock" hidden role="status"></p>
   <div id="ice-pilot-faceoff-side" hidden>Välj tekningssida i anfallszon: <button onclick="IceCareer.faceoffSide('left')">Vänster</button> <button onclick="IceCareer.faceoffSide('right')">Höger</button></div>
   <div id="ice-pilot-ha-side" hidden>Välj tekningssida i anfallszon: <button onclick="IceCareer.haRestart('left')">Vänster</button> <button onclick="IceCareer.haRestart('right')">Höger</button></div>
   <div id="ice-pilot-ha-advantage" hidden><button onclick="IceCareer.haRestart('decline')">Avstå från spel och ta tekning</button></div>
   <div class="ice-pilot-grid">
    <div class="ice-pilot-match">
     ${s.intermissionVersion===1?`<section class="hm-spatial-break-room" id="ice-pilot-break-room" aria-labelledby="ice-pilot-break-title" hidden>
      <header><small>OMKLÄDNINGSRUMMET</small><h2 id="ice-pilot-break-title"></h2><p id="ice-pilot-break-clubs"></p></header>
      <dl class="ice-pilot-stats"><div><dt>Mål i perioden</dt><dd id="ice-pilot-break-goals"></dd></div><div><dt>Skott på mål</dt><dd id="ice-pilot-break-shots"></dd></div>
      <div><dt>Beräknade xG</dt><dd id="ice-pilot-break-xg"></dd></div><div><dt>Powerplay</dt><dd id="ice-pilot-break-pp"></dd></div></dl>
      <section><h3>Assisterande tränaren</h3><p id="ice-pilot-break-rival"></p><p id="ice-pilot-break-advice"></p>
      <button class="btn secondary" id="ice-pilot-break-apply" onclick="IceCareer.applyBreakAdvice()" hidden></button></section>
      <section><h3>Pausprat</h3><form onsubmit="event.preventDefault();IceCareer.periodTalk(this.elements.words.value,this.elements.target.value)">
      <label>Besked <select name="words">${Object.entries(benchTalks).map(([k,label])=>`<option value="${k}">${label}</option>`).join('')}</select></label>
      <label>Till <select name="target"><option value="team">Hela laget</option>${t.players.map(p=>`<option value="player:${trainingSafe(p.id)}">${trainingSafe(p.name)}</option>`).join('')}</select></label>
      <button class="btn secondary" id="ice-pilot-break-send" type="submit">Håll pausprat</button></form>
      <p id="ice-pilot-break-feedback" role="status"></p></section>
     </section>`:''}
     <section class="hm-spatial-live-summary" id="ice-pilot-live-summary" aria-labelledby="ice-pilot-summary-title" hidden>
      <h2 id="ice-pilot-summary-title"></h2><p id="ice-pilot-view-note"></p>
      <p>${trainingSafe(s.teams[0].name)} först · ${trainingSafe(s.teams[1].name)} därefter.</p>
      <h3>Senaste fem minuterna av spelet</h3>
      <dl><div><dt>Skott på mål</dt><dd id="ice-pilot-recent-shots">0 – 0</dd></div><div><dt>Beräknade xG</dt><dd id="ice-pilot-recent-xg">–</dd></div></dl>
      <h3>Senaste större händelse</h3><p id="ice-pilot-summary-event"></p>
     </section>
     <div class="hm-spatial-stage" id="ice-pilot-stage"><canvas id="ice-pilot-rink" width="960" height="480" role="img" aria-label="Isrink: ditt lag i guld, motståndarna i blått"></canvas></div>
   <p class="ice-pilot-match-note" id="ice-pilot-info" role="status">${trainingSafe(notice||'Redo för nedsläpp')}</p>

     <section class="hm-spatial-player-strip" aria-label="Egna spelare på isen">
      ${Array.from({length:8},(_,i)=>`<article id="ice-pilot-live-skater-${i}" class="hm-spatial-skater" hidden>
       <span class="hm-spatial-player-nr" id="ice-pilot-live-number-${i}"></span><strong id="ice-pilot-live-name-${i}"></strong>
       <span id="ice-pilot-live-role-${i}"></span><b id="ice-pilot-live-energy-${i}" title="Ork"></b><small id="ice-pilot-live-ice-${i}" title="Istid"></small></article>`).join('')}
     </section>
     ${SpatialAtmosphere.view(matchVenue(m).arena)}
     <dl class="ice-pilot-stats" aria-label="Matchstatistik, hemma–borta">
      <div><dt>Skott på mål</dt><dd id="ice-pilot-shots">0 – 0</dd></div>
      <div><dt>Farliga lägen</dt><dd id="ice-pilot-chances">0 – 0</dd></div>
      ${s.shotModelVersion===1?'<div><dt title="Modell av chansernas kvalitet, inte en bonus eller målformel">Beräknade xG</dt><dd id="ice-pilot-xg">0,00 – 0,00</dd></div>':''}
      <div><dt>Powerplay <small>(mål/tillfällen)</small></dt><dd id="ice-pilot-power">0/0 – 0/0</dd></div>
     </dl>
   <section id="ice-pilot-period-summary" hidden aria-labelledby="ice-pilot-period-title"><h3 id="ice-pilot-period-title"></h3><dl class="ice-pilot-period"><div><dt>Mål</dt><dd id="ice-pilot-period-goals"></dd></div><div><dt>Skott på mål</dt><dd id="ice-pilot-period-shots"></dd></div><div><dt>Powerplay (mål/tillfällen)</dt><dd id="ice-pilot-period-power"></dd></div></dl></section>
     <p id="ice-pilot-round" role="status"></p>
    </div>
    <aside class="ice-pilot-desk" aria-label="Matchbänk"><header class="hm-spatial-desk-head"><div><small>COACHBÄNKEN</small><h2>Från båset</h2></div><span>${trainingSafe(t.name)}</span></header>
     <div class="ice-pilot-tabs" role="tablist" aria-label="Matchbänk" onkeydown="IceCareer.panelsKey(event)">
      ${panels.map(k=>`<button role="tab" id="ice-pilot-tab-${k}" aria-controls="ice-pilot-panel-${k}" aria-selected="${panel===k}" tabindex="${panel===k?0:-1}" onclick="IceCareer.showPanel('${k}')">${panelLabels[k]}</button>`).join('')}
     </div>
     <section role="tabpanel" id="ice-pilot-panel-coach" aria-labelledby="ice-pilot-tab-coach" ${panel==='coach'?'':'hidden'}>
      ${s.coachReadVersion===1&&t.readiness?`<p class="ice-pilot-match-note">Förberedelser vid nedsläpp: taktikvana ${t.readiness.training??'–'} · kedjekemi ${t.readiness.chemistry??'–'}${Number.isInteger(t.readiness.scouted)?' · '+t.readiness.scouted+' motståndarrapporter':''}. Taktikvana påverkar reaktionen med aggressiva order och kedjekemi påverkar passningar under press.</p>`:''}
      <p class="hm-spatial-coach-note" id="ice-pilot-coach-note"></p><section id="ice-pilot-coach-change" class="ice-pilot-coach-change" aria-label="Följ senaste taktikändringen" hidden><strong id="ice-pilot-change-plan"></strong><p>Skott på mål för–emot · 2 min speltid på var sida.</p><div><span>Före bytet <b id="ice-pilot-change-before"></b></span><span>Efter bytet <b id="ice-pilot-change-after"></b></span></div><small>Visar matchbilden, inte orsaken.</small></section><h3>Spelsätt</h3>
   <div class="ice-pilot-controls hm-spatial-plans" role="group" aria-label="Spelsätt">${Object.entries(tactics).map(([k,p])=>`<button id="ice-pilot-plan-${k}" aria-pressed="${t.plan===k}" onclick="IceCareer.plan('${k}')"><b>${trainingSafe(p.label)}</b><small>${trainingSafe(tacticalNotes[k])}</small></button>`).join('')}</div>
   ${s.entryVersion===1?`<div class="ice-pilot-controls"><label for="ice-pilot-entry-plan">Uppspel och inträde</label> <select id="ice-pilot-entry-plan" aria-describedby="ice-pilot-entry-note" onchange="IceCareer.entry(this.value)">${Object.entries(entryPlans).map(([k,p])=>`<option value="${k}" ${k===(t.entryPlan??'balanced')?'selected':''}>${trainingSafe(p.label)}</option>`).join('')}</select><p id="ice-pilot-entry-note" role="status">${trainingSafe(entryPlans[t.entryPlan??'balanced'].note)}</p></div>`:''}
   ${s.zoneVersion===1?`<div class="ice-pilot-controls">${['attack','defense'].map(part=>{
      const selected=t.zonePlans?.[part]??'balanced',id='ice-pilot-zone-'+part,label=part==='attack'?'Anfallszon':'Försvarszon';
      return `<label for="${id}">${label}</label> <select id="${id}" aria-describedby="ice-pilot-zone-note-${part}" onchange="IceCareer.zone('${part}',this.value)">${Object.entries(zonePlans[part]).map(([k,p])=>`<option value="${k}" ${k===selected?'selected':''}>${trainingSafe(p.label)}</option>`).join('')}</select><p id="ice-pilot-zone-note-${part}" role="status">${trainingSafe(zonePlans[part][selected]?.note??'')}</p>`;
   }).join('')}</div>`:''}
   ${s.benchVoiceVersion===1?`<details class="hm-spatial-on-ice"><summary>Snabbdirektiv och bänksnack</summary>
   <p id="ice-pilot-quick-active"></p>
   <div class="ice-pilot-controls">${Object.entries({shot:'Avslut',puck:'Puckspel',attack:'Anfallszon',defend:'Försvar',forecheck:'Forecheck',tempo:'Tempo',contact:'Närkamper'}).map(([group,label])=>`
    <label>${label} <select id="ice-pilot-quick-${group}" onchange="IceCareer.quickOrder('${group}',this.value)">${Object.entries(quickOrders[group]).map(([key,title])=>`<option value="${key}" ${key===t.quick[group]?'selected':''}>${title}</option>`).join('')}</select></label>`).join('')}</div>
   <form onsubmit="event.preventDefault();IceCareer.benchTalk(this.elements.words.value,this.elements.target.value)">
    <label>Besked <select name="words">${Object.entries(benchTalks).map(([k,label])=>`<option value="${k}">${label}</option>`).join('')}</select></label>
    <label>Till <select name="target"><option value="team">Hela laget</option><option value="goalie">Målvakterna</option>
    ${[0,1,2,3].map(i=>`<option value="line:${i}">Kedja ${i+1}</option><option value="defense:${i}">Backpar ${i+1}</option>`).join('')}
    ${t.players.map(p=>`<option value="player:${trainingSafe(p.id)}">${trainingSafe(p.name)}</option>`).join('')}</select></label>
    <button class="btn secondary" id="ice-pilot-talk-send" type="submit" disabled>Ge besked</button>
   </form><p id="ice-pilot-talk-state"></p><p id="ice-pilot-talk-response"></p></details>`:''}
   ${s.taskVersion===1?'<details class="hm-spatial-on-ice" ontoggle="if(this.open)IceCareer.phaseBoard()"><summary>Spelsystem vid fem mot fem</summary><div id="hm-native-phase-board"></div></details>':''}
   <details class="hm-spatial-on-ice"><summary>Matchning &amp; tekningar</summary><p id="hm-native-matching-status"></p>
   ${tacticsMatchingForm('hm-native-matchup',t.matchup,'IceCareer.matchup',false)}</details>
   <h3>Kedjor</h3><p id="ice-pilot-line-status"></p><div class="ice-pilot-controls" role="group" aria-label="Kedjor">${[0,1,2,3].map(i=>`<button id="ice-pilot-unit-${i}" onclick="IceCareer.line(${i})">Kedja ${i+1}</button>`).join('')}</div>
   ${t.special?`<section class="ice-pilot-special"><h3>Powerplay &amp; boxplay</h3><p id="ice-pilot-special-status" role="status">Lika styrka</p><p id="ice-pilot-special-ice"></p>
   ${s.specialPlanVersion===1?`<div class="ice-pilot-controls">${['pp','pk'].map(kind=>{
    const id='ice-pilot-special-style-'+kind,label=kind==='pp'?'Powerplayformation':'Boxplayformation',selected=t.special.styles[kind];
    return `<label for="${id}">${label}</label> <select id="${id}" aria-describedby="ice-pilot-special-note-${kind}" onchange="IceCareer.specialPlan('${kind}',this.value)">${Object.entries(specialPlans[kind]).map(([k,p])=>`<option value="${k}" ${k===selected?'selected':''}>${trainingSafe(p.label)}</option>`).join('')}</select><p id="ice-pilot-special-note-${kind}" role="status">${trainingSafe(specialPlans[kind][selected]?.note??'')}</p>`;
   }).join('')}</div>`:''}
   <div class="ice-pilot-controls" role="group" aria-label="Speciallagsenheter">${['pp','pk'].flatMap(kind=>[0,1].map(i=>{
    const names=t.special[kind][i].map(id=>t.players.find(p=>p.id===id)?.name).filter(Boolean).join(' · ');
    return `<button id="ice-pilot-special-${kind}${i}" aria-pressed="false" onclick="IceCareer.special('${kind}',${i})"><strong>${kind==='pp'?'PP':'BP'}${i+1}</strong> <small>${trainingSafe(names)}</small></button>`;
   })).join('')}</div></section>`:''}
     </section>
     <section role="tabpanel" id="ice-pilot-panel-bench" aria-labelledby="ice-pilot-tab-bench" ${panel==='bench'?'':'hidden'}>
   <section class="hm-spatial-on-ice"><h3>På isen just nu</h3><p id="ice-pilot-players-on"></p></section>
   ${s.staminaVersion===1?`<section class="hm-spatial-on-ice"><h3>Kedjornas ork</h3>
   <table aria-label="Kedjornas ork och matchtrötthet"><thead><tr><th scope="col">Kedja</th><th scope="col">Byte</th><th scope="col">Ork</th><th scope="col">Matchtrötthet</th></tr></thead><tbody>
   ${[0,1,2,3].map(i=>`<tr><th scope="row">Kedja ${i+1}</th><td id="ice-pilot-shift-${i}">–</td><td id="ice-pilot-energy-${i}">–</td><td id="ice-pilot-load-${i}">–</td></tr>`).join('')}</tbody></table>
   <small>Bänken återställer orken, men inte all upparbetad matchtrötthet.</small></section>`:''}
   <section class="ice-pilot-bench" aria-labelledby="ice-pilot-bench-title">
    <h3 id="ice-pilot-bench-title">Bänkcoachning</h3>
    <div><button id="ice-pilot-timeout" class="btn secondary" onclick="IceCareer.timeout()" aria-describedby="ice-pilot-timeout-note">Ta timeout</button><p id="ice-pilot-timeout-note"></p></div>
    <div><label for="ice-pilot-goalie">Målvaktsbeslut</label> <select id="ice-pilot-goalie" onchange="IceCareer.goalie(this.value)" aria-describedby="ice-pilot-goalie-note">
    <option value="auto">Automatiskt vid sent underläge</option><option value="pull">Ta ut målvakten</option><option value="keep">Behåll eller sätt tillbaka målvakten</option>
    </select><p id="ice-pilot-goalie-note" role="status"></p></div>
   </section>
     </section>
     <section role="tabpanel" id="ice-pilot-panel-stats" aria-labelledby="ice-pilot-tab-stats" tabindex="0" ${panel==='stats'?'':'hidden'}>
      <h3>Matchen i siffror</h3><p>${trainingSafe(s.teams[0].name)} först · ${trainingSafe(s.teams[1].name)} därefter.</p>
      <dl class="hm-spatial-metrics">${spatialStats.map(([key,label])=>`<div><dt>${label}</dt><dd id="ice-pilot-stat-${key}">0 – 0</dd></div>`).join('')}</dl>
     </section>
     <section role="tabpanel" id="ice-pilot-panel-log" aria-labelledby="ice-pilot-tab-log" tabindex="0" ${panel==='log'?'':'hidden'}>
      <h3>Matchhändelser</h3>${s.replay?`<div class="ice-pilot-controls" aria-label="Inspelat spel"><button id="ice-pilot-replay-10" onclick="IceCareer.recentReplay(10)">Senaste 10 sek.</button><button id="ice-pilot-replay-30" onclick="IceCareer.recentReplay(30)">Senaste 30 sek.</button></div>`:''}<label for="ice-pilot-log-filter">Visa</label> <select id="ice-pilot-log-filter" onchange="IceCareer.filterLog(this.value)">${Object.entries(filterLabels).map(([k,label])=>`<option value="${k}" ${k===logFilter?'selected':''}>${label}</option>`).join('')}</select><p>De senaste händelserna visas överst.</p>
      <ol class="ice-pilot-log" id="ice-pilot-log"><li>Inga händelser att visa ännu.</li></ol>
     </section>
    </aside>
   </div>
   </section>`;
 }
 function chooseEngine(value){
  const m=state.live;
  if(careerSlotBusy||!releaseAvailable()||!['classic','spatial'].includes(value)||!state.careerStarted||!domestic(managerClub())||active(m))return false;
  const previous=state.domesticMatchEngine;
  state.domesticMatchEngine=value;notice='';
  const fail=()=>{
   if(previous===undefined)delete state.domesticMatchEngine;else state.domesticMatchEngine=previous;
   notice='Matchmotorvalet kunde inte sparas.';render();return false;
  };
  const write=saveNow(true);if(!write)return fail();
  return careerSlotOperation(write,()=>{render();return true;},fail);
 }
 function engineSettings(){
  if(releaseAvailable()&&beforePuckDrop(state.live)&&liveFixture(state.live)){
   const spatial=wantsSpatial();
   return `<section class="mc-pause-settings ice-engine-settings"><h3>Matchmotor för din karriär</h3>
    <label>Välj motor <select id="ice-pilot-engine-choice" onchange="IceCareer.chooseEngine(this.value)">
     <option value="classic" ${spatial?'':'selected'}>Klassisk matchmotor</option>
     <option value="spatial" ${spatial?'selected':''}>Ny svensk 2D-motor</option>
    </select></label>
    <p>Valet används vid nedsläpp i nya matcher i SHL och HockeyAllsvenskan.</p>
    ${notice?'<p role="status">'+trainingSafe(notice)+'</p>':''}</section>`;
  }
  return '';
 }
 function offer(){
  if(!isolated()||!available(state.live))return '';
  return '<aside class="ice-pilot-offer"><b>Experiment: ny matchmotor</b><span>Endast en testkarriär på den här datorn. Matchen måste vara ospelad.</span><button class="btn" id="ice-pilot-activate" onclick="IceCareer.makeDraft()">Använd nya motorn för den här matchen</button>'+(notice?'<p role="status">'+trainingSafe(notice)+'</p>':'')+'</aside>';
 }
 root.IceCareer={enabled,wantsSpatial,plannedCoach,chooseEngine,engineSettings,active,owned,canDraft:available,offer,view,makeDraft,play,pause,fast,delegateStep,playUntil,plan,entry,zone,phaseBoard,phaseOrder,matchup,line,special,specialPlan,haRestart,faceoffSide,timeout,goalie,showPanel,filterLog,panelsKey,setPace,setViewing,setBetweenPace,quickOrder,benchTalk,periodTalk,applyBreakAdvice,recentReplay,commitBackground,playoffDayEnabled,resumePlayoffDay,committing:()=>transaction};
})(globalThis);
