"use strict";

// Editorial club scenarios for the game, not statements about real club finances.
const CAREER_CLUBS = {
  'HV71': {code:'HV71',city:'Jönköping',color:'#efce63',group:'playoff',title:'Tillbaka bland de bästa.',pitch:'Vi vill bygga ett lag som Jönköping kan tro på. Ge våra unga en väg in i laget och gör oss till en slutspelsklubb.',cash:18000000,place:6,youth:2},
  'Brynäs IF': {code:'BIF',city:'Gävle',color:'#efb69a',group:'title',title:'Tradition förpliktigar.',pitch:'Här räcker det inte att delta. Vi vill se ett topplag, men framgången får inte köpas på bekostnad av nästa generation.',cash:22000000,place:4,youth:2},
  'Djurgårdens IF': {code:'DIF',city:'Stockholm',color:'#e99585',group:'build',title:'Bygg något som håller.',pitch:'Ge talangerna ansvar och skapa en hållbar grund. Vi accepterar tålamod på isen, men kräver disciplin utanför den.',cash:13000000,place:10,youth:3,economy:true},
  'Färjestad BK': {code:'FBK',city:'Karlstad',color:'#8ad3aa',group:'title',title:'Trycket är ett privilegium.',pitch:'Vi ger dig resurser att konkurrera i toppen. Du ger oss resultat, en stark trupp och kontroll över kostnaderna.',cash:28000000,place:4,youth:1},
  'Frölunda HC': {code:'FHC',city:'Göteborg',color:'#e9a19b',group:'title',title:'Nästa generation. Samma ambition.',pitch:'Talanger ska bli bärande spelare här. Utveckling och en placering i toppen är två delar av samma uppdrag.',cash:23000000,place:4,youth:3},
  'Linköping HC': {code:'LHC',city:'Linköping',color:'#9fbcec',group:'build',title:'En tydlig riktning framåt.',pitch:'Skapa ordning, håll i pengarna och bygg en identitet. Vi vill se unga spelare växa och laget nå den övre halvan.',cash:12000000,place:10,youth:2,economy:true},
  'Luleå Hockey': {code:'LHF',city:'Luleå',color:'#f0bd75',group:'title',title:'Hela vägen tillsammans.',pitch:'Vi förväntar oss ett lag som är svårt att möta varje kväll. Ta oss till toppen och se till att klubbens framtid får plats.',cash:24000000,place:4,youth:2},
  'Malmö Redhawks': {code:'MIF',city:'Malmö',color:'#ec928b',group:'build',title:'Gör mer av varje krona.',pitch:'Din viktigaste egenskap blir omdöme. Få ordning på lönerna, ge unga chansen och håll oss borta från botten.',cash:10000000,place:12,youth:2,economy:true},
  'Rögle BK': {code:'RBK',city:'Ängelholm',color:'#9bd8aa',group:'playoff',title:'Utveckling med riktning.',pitch:'Vi tror på spelare som kan ta nästa steg. Bygg ett utvecklande lag och säkra en direktplats i slutspelet.',cash:19000000,place:6,youth:3},
  'Skellefteå AIK': {code:'SAIK',city:'Skellefteå',color:'#ecd366',group:'title',title:'Framtiden spelar redan här.',pitch:'Låt unga spelare få verkligt ansvar. Vi vill konkurrera i toppen med en trupp som också blir bättre till nästa år.',cash:22000000,place:4,youth:3},
  'Timrå IK': {code:'TIK',city:'Timrå',color:'#e9a3a4',group:'playoff',title:'Ta nästa steg.',pitch:'Gör oss till ett stabilt slutspelslag. Förädla talangerna och håll tillräckliga marginaler för att kunna agera klokt.',cash:16000000,place:6,youth:2},
  'Växjö Lakers': {code:'VLH',city:'Växjö',color:'#f2b086',group:'title',title:'Detaljerna avgör.',pitch:'Vi förväntar oss genomtänkta beslut och ett lag för toppen. Varje värvning ska rymmas i en långsiktig plan.',cash:24000000,place:4,youth:1},
  'Örebro Hockey': {code:'ÖHK',city:'Örebro',color:'#eaa7a0',group:'build',title:'Sätt en ny standard.',pitch:'Ta kontroll över kostnaderna och gör oss konkurrenskraftiga. Spelare ska utvecklas här, inte bara passera igenom.',cash:12000000,place:10,youth:2,economy:true},
  'Björklöven': {code:'IFB',city:'Umeå',color:'#aedc80',group:'build',title:'Skriv nästa kapitel.',pitch:'Uppdraget börjar med att etablera laget. Vi vill ha en trygg ekonomi, modiga unga spelare och avstånd till botten.',cash:9000000,place:12,youth:2,economy:true}
};

let careerScreen = 'menu';
let careerDraft = null;
let careerChoice = 'HV71';
let careerFilter = 'all';
let careerLeague = 'all';
function careerVisibleClubs(){return Object.keys(CLUB_DATA).filter(name=>!liigaClub(name)&&(careerFilter==='all'||careerIdentity(name).group===careerFilter)&&(careerLeague==='all'||(swissClub(name)?'CH_NL':ALLSVENSKAN_CLUBS.some(c=>c[0]===name)?'HA':'SHL')===careerLeague));}
function setCareerLeague(value){if(!['all','SHL','HA','CH_NL'].includes(value))return;careerLeague=value;if(!careerVisibleClubs().includes(careerChoice))careerChoice=careerVisibleClubs()[0];render();}
let careerMessage = '';
const CAREER_SAVE_KEY = 'hockey_manager_alpha02';
const PREVIOUS_CAREER_KEY = 'hockey_manager_previous_career';

const CLUB_PALETTES={
 'HV71':['#093e78','#f2cf51'],'Brynäs IF':['#3b1720','#f3c882'],'Djurgårdens IF':['#17375d','#efbf65'],'Färjestad BK':['#15503f','#e0bf65'],'Frölunda HC':['#6d202e','#eeafaa'],'Linköping HC':['#163b70','#a8c9f6'],'Luleå Hockey':['#3c2025','#efc84f'],'Malmö Redhawks':['#69242d','#f3aea7'],'Rögle BK':['#155541','#b7dfb4'],'Skellefteå AIK':['#292821','#f0d143'],'Timrå IK':['#682630','#aacaef'],'Växjö Lakers':['#1e446b','#f5ab65'],'Örebro Hockey':['#6c242d','#f0b8b1'],'Björklöven':['#1a5940','#e3d16b'],
 'AIK':['#292923','#f0d668'],'Almtuna IS':['#6a2936','#efacb8'],'BIK Karlskoga':['#164c79','#c3e0f9'],'IK Oskarshamn':['#164a76','#f0ca5f'],'Kalmar HC':['#692b2e','#f0b8a1'],'Leksands IF':['#1a4778','#d7e9ff'],'MoDo Hockey':['#6c2730','#eeaaa6'],'Mora IK':['#67272d','#b4d99c'],'Nybro Vikings':['#602a2e','#efb789'],'Södertälje SK':['#184875','#edcc70'],'Vimmerby HC':['#302e21','#e9d27b'],'Visby/Roma':['#283c35','#d3e1cd'],'Västerås IK':['#302e22','#efd570'],'Östersunds IK':['#1c513c','#c9e4c3']
};
function careerIdentity(name){const c=CAREER_CLUBS[name]||liigaClubIdentity(name)||CAREER_CLUBS.HV71,p=CLUB_PALETTES[name]||['#233e50',c.color];return {...c,color:p[1],primary:p[0]};}
function applyClubTheme(){
 const club=careerScreen==='select'||careerScreen==='review'?careerChoice:managerClub(),c=careerIdentity(club);
 const shell=document.querySelector('.game-shell');shell?.setAttribute?.('style',`--club-primary:${c.primary};--club-accent:${c.color};--desk-accent:${c.color};--club-color:${c.color}`);shell?.setAttribute?.('data-club',club);
}

function careerMoney(value){return `${(value/1000000).toLocaleString('sv-SE',{maximumFractionDigits:1})} mkr`;}
function careerGroup(group){return {title:'Titelutmanare',playoff:'Slutspelsjakt',build:'Byggprojekt'}[group];}
function careerBadge(name,size=''){const c=careerIdentity(name);return `<span class="career-badge ${size}" style="--club-color:${c.color}">${clubCrest(name,size)}</span>`;}
function careerOffer(name,rosters){
  const c=leagueCareerOffer(careerIdentity(name),name,rosters),roster=rosters[name]||(swissClub(name)?swissRoster(name):[]);
  const wages=roster.reduce((n,p)=>n+(p.salary||0),0);
  const youth=roster.filter(p=>p.age<=23).length;
  return {...c,name,wages,wageLimit:Math.round(wages*(c.economy?.95:1.12)/10000)*10000,youthCount:Math.min(c.youth,youth),youthGames:12,cashFloor:Math.round(c.cash*(c.economy?.5:.2))};
}
function careerGoalDefinitions(offer){
  return [
    {id:'league',category:'RESULTAT',title:offer.place===4?'Etablera oss i toppen':offer.place===6?'Ta en direktplats i slutspelet':'Bygg trygghet i tabellen',text:`Avsluta grundserien på plats ${offer.place} eller bättre.`,priority:'Avgörande'},
    ...(offer.youthCount?[{id:'youth',category:'UTVECKLING',title:'Ge talangerna verklig istid',text:`${offer.youthCount} spelare, högst 23 år vid första observationen, ska spela minst ${offer.youthGames} matcher med minst fem minuters istid.`,priority:'Viktigt'}]:[]),
    {id:'finance',category:'EKONOMI',title:offer.economy?'Få ordning på ekonomin':'Behåll ekonomiskt handlingsutrymme',text:`Håll årslönerna inom ${careerMoney(offer.wageLimit)} och ha minst ${careerMoney(offer.cashFloor)} kvar i klubbkassan vid grundseriens slut.`,priority:offer.economy?'Avgörande':'Viktigt'}
  ];
}
function initializeBoardPlan(offer=null){
  if(state.boardPlan)return;
  const chosen=offer||careerOffer(managerClub(),state.clubRosters);
  // Older careers keep their existing financial room and start observation now.
  if(!offer){chosen.wageLimit=getClub()?.wageBudget||chosen.wageLimit;chosen.cashFloor=Math.max(0,Math.min(chosen.cashFloor,state.money));}
  const total=state.schedule.filter(g=>!g.seriesId&&(g.home===managerClub()||g.away===managerClub())).length;
  const played=team(managerClub())?.gp||0;
  chosen.youthGames=Math.min(12,Math.max(1,total-played));
  state.boardPlan={version:1,club:managerClub(),offer:chosen,startPlayed:played,youthAppearances:{},lastRecordedRound:0};
}
function recordBoardMatch(){
  if(state.season?.phase && state.season.phase!=="regular")return;
  initializeBoardPlan();
  const b=state.boardPlan,m=state.live;
  if(!m?.finished||b.lastRecordedRound===state.round)return;
  for(const p of managerRoster()){
    const entry=b.youthAppearances[String(p.id)];
    if((entry||p.age<=23)&&(m.iceTime?.[String(p.id)]||0)>=300){
      b.youthAppearances[String(p.id)]={name:p.name,games:(entry?.games||0)+1};
    }
  }
  b.lastRecordedRound=state.round;
}
function boardProgress(){
  if(state.season?.boardResult)return state.season.boardResult;
  initializeBoardPlan();
  const b=state.boardPlan,offer=b.offer;
  const table=leagueTable();
  const own=team(managerClub()),played=state.season?.phase==='preseason'?0:own?.gp||0;
  const total=state.schedule.filter(g=>!g.seriesId&&(g.home===managerClub()||g.away===managerClub())).length;
  const ended=played>=total;
  const position=table.findIndex(t=>t.name===managerClub())+1;
  const youngsters=Object.values(b.youthAppearances).sort((a,z)=>z.games-a.games);
  const qualified=youngsters.filter(p=>p.games>=offer.youthGames).length;
  const youthProgress=youngsters.slice(0,offer.youthCount).reduce((sum,p)=>sum+Math.min(p.games,offer.youthGames),0)/Math.max(1,offer.youthCount*offer.youthGames);
  const wages=annualWageCost(),cash=state.money;
  const finances=wages<=offer.wageLimit&&cash>=offer.cashFloor;
  return careerGoalDefinitions(offer).map(g=>{
    const met=g.id==='league'?played>0&&position<=offer.place:g.id==='youth'?qualified>=offer.youthCount:finances;
    const progress=g.id==='league'?(played?Math.min(1,offer.place/position):0):g.id==='youth'?youthProgress:((wages<=offer.wageLimit?1:offer.wageLimit/Math.max(1,wages))+(cash>=offer.cashFloor?1:Math.max(0,cash)/Math.max(1,offer.cashFloor)))/2;
    const detail=g.id==='league'?(played?`Plats ${position} · ${played} av ${total} matcher`:'Säsongen har inte börjat'):g.id==='youth'?`${qualified} av ${offer.youthCount} spelare klara · ${offer.youthGames} matcher per spelare`:`Löner ${careerMoney(wages)} / ${careerMoney(offer.wageLimit)} · Kassa ${careerMoney(cash)}`;
    const status=ended?(met?'Uppnått':'Ej uppnått'):g.id==='league'&&!played?'Ej bedömt':g.id==='youth'?(met?'Uppnått':'Pågår'):met?'På rätt väg':'Behöver förbättras';
    return {...g,progress,detail,status,met,ended};
  });
}
function boardGoalsHTML(goals,tracked=false){return `<div class="board-goals">${goals.map((g,i)=>`<article class="board-goal"><div class="board-goal-number">0${i+1}</div><div class="board-goal-body"><div class="board-goal-meta"><span>${g.category}</span><span>${g.priority}</span></div><h3>${g.title}</h3><p>${g.text}</p>${tracked?`<div class="goal-status ${g.met?'goal-positive':''}"><strong>${g.status}</strong><span>${g.detail}</span></div><progress max="1" value="${g.progress}" aria-label="Utveckling mot målet: ${g.title}"></progress>`:''}</div></article>`).join('')}</div>`;}
function boardView(){return clubBoardWorkspace();}
function legacyBoardView(){
  const goals=boardProgress(),c=careerIdentity(managerClub());
  const youngsters=Object.values(state.boardPlan.youthAppearances).sort((a,b)=>b.games-a.games);
  return `<section class="board-page"><header class="career-page-heading"><div><span class="career-eyebrow">KLUBBLEDNING · ${seasonLabel()}</span><h1>Styrelsens uppdrag</h1><p>Det här kom ni överens om. Resultat och ekonomi utvärderas vid grundseriens slut.</p></div>${careerBadge(managerClub(),'large')}</header><div class="board-letter"><span class="career-eyebrow">FRÅN STYRELSERUMMET</span><h2>${c.title}</h2><p>”${c.pitch}”</p><span class="letter-signature">Styrelsen · ${managerClub()}</span></div>${boardGoalsHTML(goals,true)}<section class="board-youth"><h2>Talanger som fått förtroende</h2><p>En match räknas först vid minst fem minuters registrerad istid, även i powerplay och boxplay.</p>${youngsters.length?youngsters.map(p=>`<div class="row"><span>${p.name}</span><strong>${p.games} / ${state.boardPlan.offer.youthGames} matcher</strong></div>`).join(''):'<p class="muted">Ingen spelare har nått fem minuters istid i en avslutad match ännu.</p>'}</section></section>`;
}
function boardOverview(){
  const goals=boardProgress();
  return `<section class="board-overview"><div><span class="career-eyebrow">DITT UPPDRAG</span><h2>Styrelsen följer ditt arbete</h2></div><div class="board-overview-goals">${goals.map(g=>`<div><span>${g.category}</span><strong>${g.status}</strong></div>`).join('')}</div><button class="btn secondary" onclick="state.page='board';render()">Se styrelsens mål →</button></section>`;
}
function beginCareerSelection(){
  if(state.live?.running)pauseMatch();
  careerDraft=newState();careerChoice=managerClub();careerFilter='all';careerLeague='all';careerScreen='select';careerMessage='';render();
}
function chooseCareerClub(name){if(!CLUB_DATA[name])return;const offset=document.querySelector('.career-club-grid')?.scrollLeft||0;careerChoice=name;render();const grid=document.querySelector('.career-club-grid');if(grid)grid.scrollLeft=offset;}
function setCareerFilter(value){if(!['all','title','playoff','build'].includes(value))return;careerFilter=value;if(value!=='all'&&careerIdentity(careerChoice).group!==value)careerChoice=careerVisibleClubs()[0];render();}
function showCareerMenu(){if(state.live?.running)pauseMatch();careerScreen='menu';careerMessage='';render();}
function resumeCareer(){if(!state.careerStarted)return;deskClearWorkspaceNotices();careerScreen=null;if(['clubSelect','menu'].includes(state.page))state.page='home';render();}
function careerReview(){if(!careerDraft||!CLUB_DATA[careerChoice])return;careerScreen='review';render();}
function acceptCareer(){
 if(careerSlotBusy||careerScreen!=='review'||!careerDraft||!CLUB_DATA[careerChoice])return;
 const old=state,oldScreen=careerScreen,oldDraft=careerDraft;
 const loadIssue=careerLoadIssue,unreadable=careerUnreadableSave;
 const fail=()=>{
  state=old;careerDraft=oldDraft;careerScreen=oldScreen;careerLoadIssue=loadIssue;careerUnreadableSave=unreadable;
  careerMessage='Den nya karriären kunde inte sparas. Din tidigare karriär behålls.';render();
 };
 try{
  careerCancelAutosave();
  startCareerWithClub(careerChoice,{prepareOnly:true});
  normalizeCareerState();render();
  return careerSlotOperation(careerReplaceStored(JSON.stringify(state),old.careerStarted?JSON.stringify(old):null),()=>{
   careerSaveError=false;careerSaveErrorCode='';render();
  },fail);
 }catch{fail();}
}
function previousCareer(){
 if(careerSlotBusy)return false;
 const currentState=state,currentScreen=careerScreen;
 const fail=error=>{state=currentState;careerScreen=currentScreen;careerMessage='Den föregående karriären kunde inte öppnas. Din aktiva karriär behålls.'+(error.careerBackupRestoreFailed?' Den tidigare säkerhetskopian kunde inte återställas.':'');render();};
 try{
  const previous=careerRead(careerStorage.getItem(PREVIOUS_CAREER_KEY));
  if(!previous||previous.version!=='0.2'||!previous.clubRosters||!CLUB_DATA[previous.managerClub])return;
  if(!careerCanReadIceSave(previous)){careerMessage='Den föregående karriären använder en annan matchmotorversion. Din aktiva karriär behålls.';return false;}
  if(state.live?.running)pauseMatch();
  const current=JSON.stringify(state);
  careerCancelAutosave();
  state=previous;state.careerStarted=true;if(state.live)state.live.running=false;
  syncManagerRoster();ensureManagementData();normalizeCareerState();state.page='home';careerScreen=null;
  render();
  return careerSlotOperation(careerReplaceStored(JSON.stringify(state),currentState.careerStarted?current:null),()=>{
   careerLoadIssue=null;careerUnreadableSave=null;careerSaveError=false;careerSaveErrorCode='';
   careerDraft=null;careerScreen=null;render();
  },fail);
 }catch(error){fail(error);}
}
function previousCareerName(){try{const p=careerRead(careerStorage.getItem(PREVIOUS_CAREER_KEY));return p?.careerStarted&&CLUB_DATA[p.managerClub]&&careerCanReadIceSave(p)?p.managerClub:null;}catch{return null;}}
function careerHeader(step=''){return `<header class="career-top"><button class="career-wordmark" onclick="showCareerMenu()" aria-label="Hockey Manager huvudmeny"><b>HM<span>26</span></b><span>HOCKEY<br>MANAGER</span></button>${step?`<nav class="career-steps" aria-label="Karriärstart"><span class="${step==='select'?'current':''}">01 <b>Välj klubb</b></span><span class="${step==='review'?'current':''}">02 <b>Ditt uppdrag</b></span></nav>`:'<span class="career-season">SÄSONG 2026/27</span>'}${step?'<button class="career-text-button" onclick="showCareerMenu()">Till huvudmenyn</button>':''}</header>`;}
function careerMenuView(){
  const previous=previousCareerName();
  return `<section class="career-menu">${careerHeader()}<div class="career-menu-body"><div class="career-menu-copy"><span class="career-eyebrow">SVENSK HOCKEY. DITT NÄSTA KAPITEL.</span><h1>DITT LAG.<br>DIN <em>VARDAG.</em></h1><p>Kliv in i klubbhuset. Bygg laget, forma vardagen och följ matcherna från tränarbänken.</p><div class="career-menu-actions">${state.careerStarted?`<button class="career-resume" onclick="resumeCareer()"><span><small>FORTSÄTT KARRIÄR</small><strong>${managerClub()}</strong><span>${seasonLabel()} · Omgång ${state.round} · ${state.live&&!state.live.finished?'Match pausad':'Klubbkontoret'}</span></span><b aria-hidden="true">↗</b></button>`:''}<button class="career-primary" onclick="beginCareerSelection()">Starta ny karriär <span aria-hidden="true">→</span></button><button class="career-text-button" onclick="showSaveFiles()">Sparfiler, spelguide & felrapport</button>${previous?`<button class="career-text-button previous-career" onclick="previousCareer()">Öppna föregående karriär · ${previous}</button>`:''}<details class="hm-career-database"><summary>Startdata och trupper</summary><p class="career-database-note">NY STARTDATABAS · ${PLAYER_EVIDENCE_DATA.coverage.rosterPlayers} verkliga spelare i SHL och Allsvenskan + ${PLAYER_EVIDENCE_DATA.coverage.freeAgents} scoutbara kontraktslösa · truppunderlag från 23 september 2026, simulerad karriärstart 1 augusti · attributmodell granskad 23 september. Officiellt kompletterande statistikunderlag för ${PLAYER_EVIDENCE_DATA.coverage.officialPlayers} spelare. Fem träningsmatcher före ett nytt simulerat serieschema med premiär 10 september; verkliga resultat importeras inte. Gäller nya karriärer; din sparade karriär behålls.</p></details></div>${careerMessage?`<p role="alert">${careerMessage}</p>`:''}</div><div class="arena-caption"><span>01 / FÖRE NEDSLÄPP</span><p>Allt börjar<br>med ett beslut.</p></div></div><footer class="career-menu-footer"><span>42 KLUBBAR <i>•</i> 52 OMGÅNGAR <i>•</i> DIN IDENTITET</span><span>HOCKEY MANAGER / BETA ${HOCKEY_BETA_VERSION}</span></footer></section>`;
}
function careerClubSelectView(){
  if(!careerDraft)careerDraft=newState();
  const offer=careerOffer(careerChoice,careerDraft.clubRosters);
  const clubs=careerVisibleClubs();
  return `<section class="career-selection">${careerHeader('select')}<div class="career-select-heading"><span class="career-eyebrow">ETT NYTT JOBB. ETT NYTT ANSVAR.</span><h1>Välj din klubb.</h1><p>Olika resurser. Olika förväntningar. Samma dröm om att vinna.</p></div><div class="career-selection-layout"><section class="career-club-list" aria-label="Tillgängliga klubbar"><div class="career-filters" aria-label="Välj liga">${[['all','Alla ligorna'],...Object.entries(LEAGUE_NAMES).filter(([id])=>['SHL','HA','CH_NL'].includes(id))].map(([id,label])=>`<button class="${careerLeague===id?'active':''}" aria-pressed="${careerLeague===id}" onclick="setCareerLeague('${id}')">${label}</button>`).join('')}</div><div class="career-filters">${[['all','Alla klubbar'],['title','Titelstrid'],['playoff','Slutspel'],['build','Byggprojekt']].map(([id,label])=>`<button class="${careerFilter===id?'active':''}" aria-pressed="${careerFilter===id}" onclick="setCareerFilter('${id}')">${label}</button>`).join('')}</div><div class="career-club-grid">${clubs.map(name=>{const c=careerIdentity(name);return `<button class="career-club-card ${name===careerChoice?'selected':''}" style="--club-color:${c.color}" aria-pressed="${name===careerChoice}" onclick="chooseCareerClub('${name}')">${careerBadge(name)}<span><strong>${name}</strong><small>${c.city}</small><span>${swissClub(name)?'NL':ALLSVENSKAN_CLUBS.some(c=>c[0]===name)?'HA':'SHL'} · ${careerGroup(c.group)}</span></span><b class="club-selected-mark" aria-hidden="true">${name===careerChoice?'✓':'↗'}</b></button>`;}).join('')}</div></section><section class="career-club-brief" style="--club-color:${offer.color}" aria-label="Klubbens uppdrag"><div class="club-brief-hero"><div><span class="career-eyebrow">${offer.city.toUpperCase()} · ${swissClub(offer.name)?'National League':ALLSVENSKAN_CLUBS.some(c=>c[0]===offer.name)?'Hockeyallsvenskan':'SHL'}</span><h2>${offer.name}</h2><span class="career-tag">${careerGroup(offer.group)}</span></div>${careerBadge(offer.name,'large')}</div><div class="club-brief-content"><h3>${offer.title}</h3>${!swissClub(offer.name)?`<label class="hm-field"><span>Ligavärld</span><select id="hm-career-world" onchange="careerDraft.followSwissAtStart=['swiss','both'].includes(this.value);careerDraft.followLiigaAtStart=['finland','both'].includes(this.value)"><option value="sweden">Sverige · två spelbara ligor</option><option value="swiss" ${careerDraft.followSwissAtStart&&!careerDraft.followLiigaAtStart?'selected':''}>Sverige + Schweiz</option><option value="finland" ${careerDraft.followLiigaAtStart&&!careerDraft.followSwissAtStart?'selected':''}>Sverige + Finland</option><option value="both" ${careerDraft.followLiigaAtStart&&careerDraft.followSwissAtStart?'selected':''}>Sverige + Schweiz + Finland</option></select><small>Utländska ligor är följbara. Schweiz och Finland delar också spelarmarknad med Sverige. Befintliga sparfiler ändras inte.</small></label><label class="hm-field"><span><input id="hm-career-czech" type="checkbox" ${careerDraft.followExtraligaAtStart?'checked':''} onchange="careerDraft.followExtraligaAtStart=this.checked"> Följ också Tjeckiens Extraliga</span><small>14 klubbar. Matcher, tabell och slutspel, utan spelartrupper.</small></label>`:''}<p class="club-pitch">”${offer.pitch}”</p><div class="career-finances"><div><span>Klubbkassa vid start</span><strong>${careerMoney(offer.cash)}</strong></div><div><span>Lönebudget / år</span><strong>${careerMoney(offer.wageLimit)}</strong></div></div><div class="brief-section-title"><h3>Styrelsens förväntningar</h3><span>2026/27</span></div>${boardGoalsHTML(careerGoalDefinitions(offer))}<button class="career-primary" onclick="careerReview()">Möt styrelsen i ${offer.name} <span aria-hidden="true">→</span></button><p class="career-scenario-note">${swissClub(offer.name)?swissRulesText():'Klubbarnas mål och resurser är utformade för spelets karriärläge.'} ${ALLSVENSKAN_CLUBS.some(c=>c[0]===offer.name)?'Riktiga spelare i starttruppen 2026/27. Kontrollerad 5 september 2026. Attribut och ekonomi är speluppskattningar.':''}</p></div></section></div></section>`;
}
function careerReviewView(){
  if(!careerDraft)return careerMenuView();
  const offer=careerOffer(careerChoice,careerDraft.clubRosters);
  return `<section class="career-review">${careerHeader('review')}<div class="career-contract"><div class="contract-heading"><div><span class="career-eyebrow">ERBJUDANDE OM HUVUDTRÄNARJOBBET</span><h1>Välkommen till<br>${offer.name}.</h1><p>Styrelsens uppdrag · säsongen 2026/27</p></div>${careerBadge(offer.name,'large')}</div><div class="board-letter"><span class="career-eyebrow">DET HÄR TROR VI PÅ</span><h2>${offer.title}</h2><p>”${offer.pitch}”</p><span class="letter-signature">Styrelsen · ${offer.name}</span></div>${boardGoalsHTML(careerGoalDefinitions(offer))}<div class="career-contract-footer"><p>${state.careerStarted?`Din karriär med ${managerClub()} bevaras som föregående karriär. Du kan öppna den från huvudmenyn.`:'När du accepterar börjar din första dag på klubbkontoret.'}</p><div><button class="career-text-button" onclick="careerScreen='select';render()">← Byt klubb</button><button class="career-primary" onclick="acceptCareer()">Acceptera uppdraget <span aria-hidden="true">→</span></button></div>${careerMessage?`<p role="alert">${careerMessage}</p>`:''}</div></div></section>`;
}
function applyCareerShell(){
  applyClubTheme();
  const shell=document.querySelector('.game-shell');
  shell?.classList.toggle('career-mode',Boolean(careerScreen));
  deskCloseMenu();
}
function toggleManagerMenu(){deskToggleMenu();}
