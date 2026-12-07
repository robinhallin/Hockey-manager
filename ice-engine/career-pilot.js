"use strict";
// Local opt-in only. One new, unstarted league fixture is owned by one engine.
(function(root){
 const format='hm-ice-pilot-v1';
 const {Match,STEP,tactics}=root.NewIce;
 const season=root.NewIceSeason;
 const clone=x=>JSON.parse(JSON.stringify(x));
 let cache=null,frameId=0,lastPaint=0,lastSync=0,carry=0,lastTime=null,transaction=false,notice='';
 const enabled=()=>typeof iceCareerIsolation==='function'&&Boolean(iceCareerIsolation());
 const owned=m=>enabled()&&m?.icePilot?.format===format;
 const active=m=>owned(m)&&!m.finished;
 const fixtureKey=g=>JSON.stringify([state.season.year,g.round,g.home,g.away,g.date??null]);
 const cell=(n)=>Number.isFinite(n)?n:0;
 const round=(n)=>Math.round(n*100)/100;
 function saveNow(){return save({normalize:false});}
 function available(m){
  if(!enabled()||!m||m.friendly||m.finished||m.running||owned(m)||!state.careerStarted||
   state.season.phase!=='regular'||!['SHL','HA'].includes(leagueOf())||m.period!==1||m.minute||m.second||m.hv||m.opp||m.shotsHV||m.shotsOpp||
   !m.broadcast||m.broadcast.started||m.broadcast.time>0||m.broadcast.tick>0||m.analysis?.partial||
   medicalPending()||!medicalMatchReady())return false;
  const g=currentSeasonFixture();
  return Boolean(g&&!g.seriesId&&!g.statsRecorded&&(g.home===m.opponent||g.away===m.opponent));
 }
 function fixtureFor(m,g){
  const own=managerClub(), ownSide=g.home===own?0:1;
  const localPlan=state.tacticalPlan||{},rival=m.aiTeam||{};
  const tactic=(x,posture)=>posture==='defensive'?'protect':x==='pressure'?'press':x==='counter'?'counter':'balanced';
  const create=(club)=>{
   const isOwn=club===own,source=isOwn?managerRoster():state.clubRosters[club]||[];
   const selected=isOwn?{...state.lines,...state.specialTeams,specialStyles:state.specialPlans}:{...rival,goalie:rival.keeper,
    specialStyles:{pp:rival.pp,pk:rival.pk}};
   const roster=source.filter(p=>(isOwn?medicalAvailable(p):medicalReady(p))&&!Number.isFinite(medicalLimit(p))).map(p=>({...p,available:true,
    attributes:p.attributes||ensurePlayerAttributes(p),fatigue:isOwn?100-matchEnergy(p):p.fatigue}));
   const team=season.adaptClub(club,roster,selected);
   team.plan=isOwn?tactic(localPlan.attackStyle,state.tactic):tactic(rival.style,rival.posture);
   team.shiftSeconds=isOwn?(localPlan.shiftLength==='short'?30:localPlan.shiftLength==='long'?60:45):[30,45,60].includes(rival.shiftLimit)?rival.shiftLimit:45;
   return team;
  };
  return {ownSide,args:season.makeFixture({id:fixtureKey(g),home:create(g.home),away:create(g.away)})};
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
  if(!available(m))return false;
  try{
   ensureLines();ensureSpecialTeams();ensureAnalysis();
   const g=currentSeasonFixture(),{ownSide,args}=fixtureFor(m,g),match=new Match(args);
   const classic=m.broadcast,hadMarker=state.icePilotCareer;
   state.icePilotCareer=format;
   m.icePilot={format,fixtureId:args.fixtureId,ownSide,snapshot:match.s,applied:false,armed:false};
   m.broadcast=null;
   cache={record:m.icePilot,match};notice='';
   if(!saveNow()){m.broadcast=classic;delete m.icePilot;if(hadMarker)state.icePilotCareer=hadMarker;else delete state.icePilotCareer;cache=null;notice='Det gick inte att spara testmatchen. Den gamla motorn är kvar.';render();return false;}
   render();paint();return true;
  }catch(error){notice='Testmotorn kunde inte starta: '+error.message;render();return false;}
 }
 function heading(s){
  if(s.phase==='shootout')return 'Straffläggning';
  if(s.period>3)return 'Förlängning';
  return 'Period '+s.period;
 }
 function clock(s){
  if(s.phase==='shootout')return 'Straffar '+s.shootout.goals.join('–');
  const sec=Math.ceil((s.periodTicks-s.elapsed)*STEP);
  return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
 }
 function mirror(m,game){
  const s=game.s,o=m.icePilot.ownSide,r=1-o;
  m.hv=s.teams[o].totals.goals;m.opp=s.teams[r].totals.goals;
  m.shotsHV=s.teams[o].totals.shots;m.shotsOpp=s.teams[r].totals.shots;
  m.period=Math.min(4,s.period);m.overtime=s.period>3;
  const elapsed=Math.round(s.elapsed*STEP*100)/100;
  m.minute=Math.floor(elapsed/60);m.second=Math.floor(elapsed%60);
 }
 function prepareReport(m,game,result){
  ensureAnalysis();
  const o=m.icePilot.ownSide,r=1-o,s=game.s,asOwn=i=>i===o?'own':'opponent';
  const roster=club=>state.clubRosters[club]||[];
  const bySide=s.teams.map(t=>new Map(roster(t.name).map(p=>[String(p.id),p])));
  const a=m.analysis,box=m.leagueBox;
  if(!a||!box||box.saved||box.partial||a.saved)throw Error('Matchprotokollet kan inte föras in i karriären.');
  m.iceTime={};m.energy={version:1,players:{},breaks:[]};m.events=[];a.shots=[];a.events=[];a.flow=[];a.units={};
  a.taskUsagePartial=true;a.strengthPartial=false;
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
  m.goaliePulled=s.teams[o].empty;m.aiGoaliePulled=s.teams[r].empty;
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
     Object.assign(analysisPlayer(real),{seconds,ppSeconds:row.ppSeconds,pkSeconds:row.pkSeconds,goals:p.goals,assists:p.assists,shots:p.shots,pim:p.penaltyMinutes});
     for(const [key,value] of Object.entries({goals:p.goals,assists:p.assists,shots:p.shots,pim:p.penaltyMinutes}))real[key]=cell(real[key])+value;
     const t=state.tacticalPlan,load=readinessLoad(t.tempo,t.forecheck,t.physicality);
     real.fatigue=Math.min(100,cell(real.fatigue)+readinessWork(seconds,real.attributes?.stamina??10,real.pos==='MV',load));
     m.energy.players[real.id]={level:p.energy,shift:0,seconds};
    }
   }
  }
  for(const q of result.shotLog){
   const situation=q.side===o?q.situation:q.situation==='pp'?'pk':q.situation==='pk'?'pp':q.situation;
   a.shots.push({time:q.time,period:Math.min(4,q.period),side:asOwn(q.side),name:q.name,id:q.id,
    dangerous:q.dangerous,x:100*q.x/60,y:100*q.y/30,probability:null,outcome:q.outcome,situation});
  }
  let ownGoals=0,against=0;
  for(const e of result.timeline){
   const period=Math.min(4,e.period),absolute=(e.period<=3?(e.period-1)*1200:3600)+e.time;
   const stamp=Math.floor(e.time/60)+':'+String(Math.floor(e.time%60)).padStart(2,'0');
   const side=asOwn(e.side);
   if(e.type==='goal'){if(e.side===o)ownGoals++;else against++;}
   const type=e.type.startsWith('so-')?'strategy':e.type;
   m.events.unshift({type,text:e.text,time:stamp,period,side,playerId:e.scorerId});
   if(e.type==='goal')a.events.push({time:absolute,period,clock:stamp,type,side,text:e.text,scorerId:e.scorerId,
    scorer:bySide[e.side].get(String(e.scorerId))?.name||null,own:ownGoals,against,
    assists:(e.assistIds||[]).map(id=>({id,name:bySide[e.side].get(String(id))?.name||id}))});
   if(e.type==='penalty')a.events.push({time:absolute,period,clock:stamp,type,side,text:e.text,minutes:2});
  }
  if(m.analysisShootout){
   const text='Straffläggning: '+result.shootout.goals[o]+'–'+result.shootout.goals[r];
   a.events.push({time:result.liveSeconds,period:4,clock:gameTime(),type:'decider',side:asOwn(result.winner),text});
  }
 }
 function commit(){
  const m=state.live;if(!active(m)||m.icePilot.applied||transaction)return false;
  const game=getMatch(m),result=game?.result(),g=currentSeasonFixture(),data=m.icePilot;
  if(!result||!g||g.played||g.statsRecorded||result.fixtureId!==data.fixtureId||fixtureKey(g)!==data.fixtureId||
      result.teamIds[0]!==g.home||result.teamIds[1]!==g.away||result.mode!=='league')return false;
  m.running=false;stopFrame();mirror(m,game);
  const before=clone(state);transaction=true;
  try{
   prepareReport(m,game,result);
   finishMatch(result.via!=='REG');
   if(state.live!==m||!m.finished||!g.played||!g.statsRecorded||!m.leagueBox.saved||!m.analysis.saved)throw Error('Resultatet blev inte registrerat i karriärens rapport.');
   data.applied=true;
   // One native save commits fixture, table and player aggregates together.
   transaction=false;
   if(!saveNow())throw Error('Webbläsaren kunde inte spara resultatet.');
   notice='';render();return true;
  }catch(error){
   transaction=false;state=before;cache=null;
   notice='Resultatet är inte registrerat. Prova att spara igen. '+error.message;
   render();paint();return false;
  }
 }
 function stopFrame(){if(frameId)cancelAnimationFrame(frameId);frameId=0;lastTime=null;carry=0;}
 function pause(reason='Matchen pausad.'){
  const m=state.live;if(!active(m))return false;
  m.running=false;m.pauseReason=reason;stopFrame();const game=getMatch(m);if(game)mirror(m,game);
  saveNow();render();paint();return true;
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
  arm(m);if(game.s.phase==='intermission')game.startPeriod();
  m.running=true;m.pauseReason='';lastSync=performance.now();saveNow();render();paint();
  stopFrame();frameId=requestAnimationFrame(runFrame);return true;
 }
 function fast(){
  const m=state.live;if(!active(m))return false;
  const game=getMatch(m);if(!game)return false;
  stopFrame();m.running=false;arm(m);
  for(let i=0;i<8&&game.s.phase!=='finished';i++){
   if(game.s.phase==='intermission')game.startPeriod();
   game.step(60000);
  }
  if(game.s.phase==='finished')return commit();
  pause('Testmatchen har pausats av säkerhetstaket.');return false;
 }
 function plan(key){
  const m=state.live,game=getMatch(m);if(!active(m)||!game||!game.plan(m.icePilot.ownSide,key))return;
  saveNow();updateControls();paint();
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
 function setPace(p){
  const m=state.live;if(!active(m)||![1,8,32].includes(p))return;
  m.icePilot.speed=p;saveNow();
 }
 function runFrame(now){
  frameId=0;const m=state.live;
  if(!active(m)||!m.running)return;
  const g=getMatch(m);if(!g)return;
  if(lastTime!==null)carry+=Math.min(.075,Math.max(0,(now-lastTime)/1000))*(m.icePilot.speed||8);
  lastTime=now;let n=0;
  while(carry>=STEP&&n++<100){
   g.one();carry-=STEP;
   if(g.s.phase==='finished'){commit();return;}
   if(g.s.phase==='intermission'){pause(g.s.reason);return;}
  }
  if(now-lastPaint>70){mirror(m,g);paint();updateControls();lastPaint=now;}
  if(now-lastSync>5500){saveNow();lastSync=now;}
  frameId=requestAnimationFrame(runFrame);
 }
 function updateControls(){
  const m=state.live,g=getMatch(m),el=id=>document.getElementById(id);if(!g||!el('ice-pilot-play'))return;
  const s=g.s,t=s.teams[m.icePilot.ownSide],text=(id,v)=>{const node=el(id);if(node&&node.textContent!==v)node.textContent=v;};
  text('ice-pilot-clock',heading(s)+' · '+clock(s));
  text('ice-pilot-score',(s.result?.score??s.teams.map(t=>t.totals.goals)).join(' – '));
  text('ice-pilot-play',m.running?'Pausa':s.phase==='finished'?'Spara slutresultat':s.phase==='intermission'?'Fortsätt efter pausen':s.liveTicks?'Fortsätt spela':'Starta matchen');
  text('ice-pilot-info',notice||s.events.at(-1)?.text||'Redo för nedsläpp');
  for(const key of Object.keys(tactics))el('ice-pilot-plan-'+key)?.setAttribute('aria-pressed',String(t.plan===key));
  const kind=g.specialKind(m.icePilot.ownSide),status=t.specialState,held=s.phase==='faceoff'&&s.reason==='Icing'&&s.focus===m.icePilot.ownSide;
  const name=k=>k==='pp'?'PP':'BP';
  if(t.special){
   const activeUnit=kind?name(kind)+(status.unit[kind]+1):'Lika styrka';
   const queued=kind?(status.pending[kind]??(t.lineChange?.kind===kind?t.lineChange.unit:null)):null;
   text('ice-pilot-special-status',held?'Icing: samma spelare står kvar':activeUnit+(queued===null?'':' · '+name(kind)+(queued+1)+' väntar på byte'));
   text('ice-pilot-special-ice',kind?'På isen: '+g.skaters(m.icePilot.ownSide).map(a=>g.player(a).name).join(' · ')
    :'Välj vilken enhet som ska börja nästa powerplay eller boxplay.');
   for(const k of ['pp','pk'])for(const i of [0,1]){
    const b=el('ice-pilot-special-'+k+i);if(!b)continue;
    const queuedSelected=status.pending[k]===i,playing=kind===k&&status.kind===k&&status.unit[k]===i&&!held;
    b.setAttribute('aria-pressed',String(queuedSelected||playing));b.dataset.playing=String(playing);
    b.disabled=s.phase==='finished'||s.phase==='shootout';
   }
  }
  for(let i=0;i<4;i++){const b=el('ice-pilot-unit-'+i);if(b){b.disabled=i===t.unit&&!t.lineChange;b.setAttribute('aria-pressed',String(i===t.pending||i===t.lineChange?.unit));}}
 }
 function paint(){
  const m=state.live,g=getMatch(m),c=document.getElementById('ice-pilot-rink');if(!g||typeof c?.getContext!=='function')return;
  const s=g.s,ctx=c.getContext('2d');if(!ctx)return;
  ctx.setTransform(16,0,0,16,0,0);ctx.fillStyle='#e2f5fc';ctx.fillRect(0,0,60,30);
  ctx.strokeStyle='#b1475c';ctx.lineWidth=.14;ctx.beginPath();ctx.arc(30,15,2.7,0,Math.PI*2);ctx.stroke();
  for(const [x,color] of [[4,'#b1475c'],[22,'#316a9b'],[30,'#b1475c'],[38,'#316a9b'],[56,'#b1475c']]){
   ctx.beginPath();ctx.strokeStyle=color;ctx.moveTo(x,0);ctx.lineTo(x,30);ctx.stroke();
  }
  const dot=(x,y,r,color)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();};
  for(const a of s.actors){const p=g.player(a);dot(a.x,a.y,a.role==='G'?.71:.55,a.side===m.icePilot.ownSide?'#e7a522':'#396b9b');
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='.47px sans-serif';ctx.fillStyle=a.side===m.icePilot.ownSide?'#0c1820':'white';ctx.fillText(String(p.number),a.x,a.y);}
  dot(s.puck.x,s.puck.y,.21,'#101720');
 }
 function view(){
  const m=state.live;if(!active(m))return null;
  let game;
  try{game=getMatch(m);}catch(error){return '<section class="ice-pilot" role="alert">Testmatchen kunde inte läsas. Den vanliga karriären är oförändrad.</section>';}
  if(!game)return '<section class="ice-pilot" role="alert">Testmatchen saknar en giltig sparning.</section>';
  const s=game.s,t=s.teams[m.icePilot.ownSide];
  requestAnimationFrame(()=>{paint();updateControls();});
  return `<section class="ice-pilot" id="ice-pilot-root">
   <nav><button class="btn secondary" onclick="deskNavigate('home')">← Klubbhuset</button><small>ISOLERAD TESTKARRIÄR · vanliga sparfiler används inte</small></nav>
   <h2>${trainingSafe(s.teams[0].name)} – ${trainingSafe(s.teams[1].name)}</h2>
   <header><b id="ice-pilot-score">${(s.result?.score??s.teams.map(t=>t.totals.goals)).join(' – ')}</b><span id="ice-pilot-clock">${heading(s)} · ${clock(s)}</span></header>
   <div class="ice-pilot-controls"><button class="btn" id="ice-pilot-play" onclick="IceCareer.play()">${s.liveTicks?'Fortsätt spela':'Starta matchen'}</button>
   <button class="btn secondary" id="ice-pilot-fast" onclick="IceCareer.fast()">Snabbsimulera till slutsignal</button>
   <label>Visningstempo <select id="ice-pilot-speed" onchange="IceCareer.setPace(Number(this.value))">${[1,8,32].map(x=>`<option value="${x}" ${x===(m.icePilot.speed||8)?'selected':''}>${x}×</option>`).join('')}</select></label></div>
   <canvas id="ice-pilot-rink" width="960" height="480" aria-label="Testmatchen visas i 2D"></canvas>
   <p id="ice-pilot-info" role="status">${trainingSafe(notice||'Redo')}</p>
   <div class="ice-pilot-controls" role="group" aria-label="Spelsätt">${Object.entries(tactics).map(([k,p])=>`<button id="ice-pilot-plan-${k}" aria-pressed="${t.plan===k}" onclick="IceCareer.plan('${k}')">${trainingSafe(p.label)}</button>`).join('')}</div>
   <div class="ice-pilot-controls" role="group" aria-label="Kedjor">${[0,1,2,3].map(i=>`<button id="ice-pilot-unit-${i}" onclick="IceCareer.line(${i})">Kedja ${i+1}</button>`).join('')}</div>
   ${t.special?`<section class="ice-pilot-special"><h3>Powerplay &amp; boxplay</h3><p id="ice-pilot-special-status" role="status">Lika styrka</p><p id="ice-pilot-special-ice"></p>
   <div class="ice-pilot-controls" role="group" aria-label="Speciallagsenheter">${['pp','pk'].flatMap(kind=>[0,1].map(i=>{
    const names=t.special[kind][i].map(id=>t.players.find(p=>p.id===id)?.name).filter(Boolean).join(' · ');
    return `<button id="ice-pilot-special-${kind}${i}" aria-pressed="false" onclick="IceCareer.special('${kind}',${i})"><strong>${kind==='pp'?'PP':'BP'}${i+1}</strong> <small>${trainingSafe(names)}</small></button>`;
   })).join('')}</div></section>`:''}
   </section>`;
 }
 function offer(){
  if(!available(state.live))return '';
  return '<aside class="ice-pilot-offer"><b>Experiment: ny matchmotor</b><span>Endast en testkarriär på den här datorn. Matchen måste vara ospelad.</span><button class="btn" id="ice-pilot-activate" onclick="IceCareer.makeDraft()">Använd nya motorn för den här matchen</button>'+(notice?'<p role="status">'+trainingSafe(notice)+'</p>':'')+'</aside>';
 }
 root.IceCareer={enabled,active,owned,offer,view,makeDraft,play,pause,fast,plan,line,special,setPace,committing:()=>transaction};
})(globalThis);
