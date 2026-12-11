"use strict";

// Presentation only: routes share the existing career state and game actions.
const deskFolds = {iceTime:false,contracts:false};
const DESK_AREAS = [
  {id:'overview',label:'Klubbkontoret',icon:'home',pages:[['home','Klubbkontoret'],['calendar','Kalender']],details:{stories:'home',press:'home',schedule:'calendar',round:'calendar',opponents:'home',match:'home'}},
  {id:'team',label:'Laget',icon:'team',pages:[['squad','Trupp'],['lines','Taktik & laguttagning'],['locker','Omklädningsrum']],details:{player:'squad',specialTeams:'lines',tactics:'lines',statistics:'lines'}},
  {id:'training',label:'Utveckling',icon:'training',pages:[['training','Spelarutveckling'],['juniors','Juniorer'],['medical','Medicinskt team']]},
  {id:'recruitment',label:'Rekrytering',icon:'search',pages:[['transfers','Rekrytering']],details:{marketPlayer:'transfers',scouting:'transfers'}},
  {id:'club',label:'Klubben',icon:'club',pages:[['finance','Ekonomi'],['board','Styrelse'],['staff','Personal'],['staffReview','Stab & uppföljning'],['manager','Min karriär']]},
  {id:'world',label:'Världen',icon:'globe',pages:[['world','Nyheter & bevakning'],['leagues','Ligor & resultat'],['international','Landslag & JVM'],['nhl','NHL & draft'],['season','Säsong & historik']],details:{news:'world',table:'leagues',leagueStats:'leagues',clubDetail:'leagues'}}
];
const DESK_RECRUIT_TABS = [['overview','Översikt'],['needs','Truppplanering'],['search','Spelarsök & scouting'],['deals','Bud & avtal']];
const DESK_RECRUIT_MORE = [['missions','Scouting'],['shortlist','Bevakning'],['loans','Lånecentralen'],['history','Övergångar'],['world','Spelarvärlden']];

function deskIcon(name){
  const paths={globe:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0ZM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z',home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',team:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m8-7a4 4 0 0 1 0 8',training:'M12 3v3m0 12v3M3 12h3m12 0h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',calendar:'M4 5h16v16H4Zm3-3v6m10-6v6M4 11h16m-12 4h2m4 0h2',search:'M21 21l-5-5M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15',club:'M3 21h18M5 21V9h14v12M3 9l9-6 9 6M9 13v4m6-4v4',trophy:'M8 3h8v7a4 4 0 0 1-8 0ZM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 2v6m-4 1h8',mail:'M3 5h18v14H3Zm0 1 9 7 9-7',menu:'M4 6h16M4 12h16M4 18h16',arrow:'M5 12h14m-5-5 5 5-5 5',settings:'M4 7h16M4 17h16M8 4v6m8 4v6'};
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.arrow}"/></svg>`;
}
function deskArea(page=state.page){return DESK_AREAS.find(a=>a.pages.some(([p])=>p===page)||a.details?.[page]);}
const deskHistory=[];
let deskHistoryOwner=null,deskProfileOrigin=null;
const DESK_MATCH_VIEWS=['match','schedule','statistics','opponents','round'];
function deskPrimaryKey(page){
 if(DESK_MATCH_VIEWS.includes(page))return 'matches';
 if(['lines','locker','squad'].includes(page))return page;
 if(page==='player')return 'squad';
 if(page==='inbox')return 'overview';
 return deskArea(page)?.id||page;
}
function deskCurrentPrimary(){
 return (['player','marketPlayer'].includes(state.page)&&deskProfileOrigin?.primary)||deskPrimaryKey(state.page);
}
let deskSaveTimer=null,deskSaveOwner=null,deskBrowserToken=null,deskBrowserIndex=0,deskBrowserEnd=0;
function queueInterfaceSave(){
 clearTimeout(deskSaveTimer);deskSaveOwner=state;
 deskSaveTimer=setTimeout(()=>{deskSaveTimer=null;if(deskSaveOwner===state){deskBrowserBefore();save({normalize:false});}deskSaveOwner=null;},700);
}
function flushInterfaceSave(){
 if(deskSaveOwner===state){clearTimeout(deskSaveTimer);deskSaveTimer=null;deskSaveOwner=null;save({normalize:false});}
}
function deskHistorySync(){
 if(deskHistoryOwner!==state){
  deskHistory.length=0;deskProfileOrigin=null;deskHistoryOwner=state;deskBrowserIndex=deskBrowserEnd=0;
  deskBrowserToken=String(Date.now())+':'+Math.random();
  if(typeof window!=='undefined'&&window.history?.replaceState)window.history.replaceState({hm:deskBrowserToken,index:0,view:deskSnapshot()},'');
 }
}
function deskBrowserBefore(view=deskSnapshot()){
 if(typeof window!=='undefined'&&window.history?.replaceState)window.history.replaceState({hm:deskBrowserToken,index:deskBrowserIndex,view},'');
}
function deskBrowserAfter(){
 if(typeof window!=='undefined'&&window.history?.pushState){
  deskBrowserEnd=++deskBrowserIndex;
  window.history.pushState({hm:deskBrowserToken,index:deskBrowserIndex,view:deskSnapshot()},'');
  deskUpdateHistoryControls();
 }
}
function deskRestore(previous){
 if(previous.overviewUI)Object.assign(overviewUI,previous.overviewUI);
 deskRestoreWorkspace(previous.workspace);
 if(previous.officeFixtures)officeUI.fixtures=previous.officeFixtures;
 if(previous.officePanel)officeUI.panel=previous.officePanel;
 if(previous.staffReviewTab)staffReviewUI.tab=previous.staffReviewTab;
 if(previous.leagueWorkspaceUI)Object.assign(leagueWorkspaceUI,previous.leagueWorkspaceUI);
 if(previous.rivalsSelected!==undefined)rivalsSelected=previous.rivalsSelected;
 if(previous.clubUI)Object.assign(clubUI,previous.clubUI);
 if(previous.matchesUI)Object.assign(matchesUI,previous.matchesUI);
 if(previous.developmentUI)Object.assign(developmentUI,previous.developmentUI);
 if(previous.lockerUI)Object.assign(lockerUI,previous.lockerUI);
 if(previous.squadUI)Object.assign(squadUI,previous.squadUI);
 if(previous.recruitHub)Object.assign(recruitHub,previous.recruitHub);
 if(previous.recruitmentFocus!==undefined&&typeof rfSelect==='function')rfSelect(previous.recruitmentFocus);
 if(previous.lineupUI)lineupUI={...previous.lineupUI,slot:previous.lineupUI.slot?{...previous.lineupUI.slot}:null};
 if(previous.specialUI)specialUI={...previous.specialUI};
 if(previous.phaseUI)Object.assign(tacticsPhaseUI,previous.phaseUI);
 deskProfileOrigin=previous.profileOrigin||null;
 if(previous.profileTab)profileWorkspace.tab=previous.profileTab;
 if(previous.loanPlayer!==undefined)state.loans.selected=previous.loanPlayer;
 if(previous.juniorPlayer!==undefined)state.juniors.selected=previous.juniorPlayer;
 if(previous.leagueStats)Object.assign(leagueStatsUI,previous.leagueStats);
 if(previous.focusDeal!==undefined)state.recruitment.focusDeal=previous.focusDeal;
 if(state.managerFeedback){state.managerFeedback.selectedBrief=previous.feedbackBrief;state.managerFeedback.filter=previous.feedbackFilter||'all';}
 state.selectedPlayer=previous.player;state.selectedMarketPlayer=previous.market;lineupWorkspace=previous.lineup;
 if(previous.filters)state.recruitment.filters={...previous.filters};
 deskNavigate(previous.page,previous.tab,false);
 if(previous.inboxView&&previous.page==='inbox'){
  const {message,...view}=previous.inboxView;
  Object.assign(inboxUI,view);
  if(state.training.messages.some(m=>m.id===message))state.training.selectedMessage=message;
 }else inboxUI.detail=previous.inboxDetail;
 render();
 deskRestoreWorkspaceDOM(previous.workspace);
 const content=document.getElementById('content');if(content)content.scrollTop=previous.scroll;
 if(typeof window!=='undefined')window.scrollTo?.({top:previous.windowScroll||0,behavior:'instant'});
 if(previous.centerMatchId!==undefined){
  const link=[...document.querySelectorAll('#center-build [data-center-match]')].find(el=>el.dataset.centerMatch===previous.centerMatchId);
  const disclosure=link?.closest('details');if(disclosure){disclosure.open=true;link.focus?.();}
 }
 if(previous.tacticsFocus){
  const panel=document.getElementById(previous.tacticsFocus.panel);
  const links=panel?.querySelectorAll('a[data-player-id]')||[];
  [...links].find(link=>link.dataset.playerId===previous.tacticsFocus.player&&Boolean(link.closest('.tw-current'))===previous.tacticsFocus.current)?.focus?.({preventScroll:true});
 }
}
if(typeof window!=='undefined'){
 window.addEventListener('popstate',event=>{
  if(event.state?.hm!==deskBrowserToken||deskHistoryOwner!==state)return;
  deskBrowserIndex=event.state.index;deskRestore(event.state.view);
 });
 window.addEventListener('pagehide',flushInterfaceSave);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flushInterfaceSave();});
}
function deskSnapshot(){
 const list=document.getElementById('inbox-message-list'),letter=document.getElementById('inbox-letter');
 return {profileOrigin:deskProfileOrigin,overviewUI:{...overviewUI},workspace:deskWorkspaceContext(),officePanel:officeUI.panel||'today',officeFixtures:officeUI.fixtures,staffReviewTab:staffReviewUI.tab,leagueWorkspaceUI:{...leagueWorkspaceUI},rivalsSelected,clubUI:{...clubUI},matchesUI:{...matchesUI},developmentUI:{...developmentUI},lockerUI:{...lockerUI},squadUI:{...squadUI,scroll:document.getElementById('squad-table-scroll')?.scrollTop??squadUI.scroll},recruitHub:{...recruitHub},recruitmentFocus:typeof rfActive==='function'?(rfActive()?.id??null):undefined,lineupUI:{...lineupUI,slot:lineupUI.slot?{...lineupUI.slot}:null},specialUI:{...specialUI},phaseUI:{...tacticsPhaseUI},profileTab:profileWorkspace.tab,loanPlayer:state.loans?.selected,juniorPlayer:state.juniors?.selected,leagueStats:{...leagueStatsUI},focusDeal:state.recruitment?.focusDeal,feedbackBrief:state.managerFeedback?.selectedBrief,feedbackFilter:state.managerFeedback?.filter,page:state.page,tab:state.recruitment?.tab,player:state.selectedPlayer,market:state.selectedMarketPlayer,lineup:lineupWorkspace,filters:state.recruitment?{...state.recruitment.filters}:null,scroll:document.getElementById('content')?.scrollTop||0,windowScroll:typeof window!=='undefined'?window.scrollY:0,inboxDetail:inboxUI.detail,inboxView:state.page==='inbox'?{...inboxUI,message:state.training?.selectedMessage,listScroll:list?.clientHeight?list.scrollTop:inboxUI.listScroll,letterScroll:letter?.clientHeight?letter.scrollTop:inboxUI.letterScroll}:null};}
function deskNavigate(page,tab,record=true,{recruitmentFocus}={}){
 if(page==='settings'&&typeof betaCaptureContext==='function')betaCaptureContext();
 if(typeof clubhouseNavigation==='function')clubhouseNavigation(page);
 if(record)navigationUI.searchOpen=false;
 const overviewSection=['stories','press'].includes(page)?page:null;
 if(overviewSection){overviewUI[overviewSection]=true;page='home';}
 deskHistorySync();deskActionNotice='';const previousPage=state.page,previousTab=state.recruitment?.tab;let nextLineup,nextAvailability;
 if(page==='tactics'){page='lines';nextLineup='even';}
 if(page==='specialTeams'){page='lines';nextLineup='special';}
 if(page==='scouting'){page='transfers';tab='missions';}
 if(page==='transfers'&&tab==='reports')tab='missions';
 if(page==='transfers'&&tab==='free'){tab='search';nextAvailability='free';}
 if(!DESK_AREAS.some(a=>a.pages.some(([p])=>p===page)||a.details?.[page])&&!['inbox','news','settings'].includes(page))return;
 if(state.live?.running)pauseMatch('Du lämnade matchvyn.');
 const focusChange=page==='transfers'&&recruitmentFocus!==undefined&&typeof rfSelect==='function';
 const browserPush=record&&(focusChange&&recruitmentFocus!==rfActive()?.id||page!==state.page||tab&&tab!==state.recruitment?.tab||nextLineup!==undefined&&nextLineup!==lineupWorkspace||nextAvailability!==undefined&&nextAvailability!==recruitFilters().availability);
 if(browserPush)deskBrowserBefore();
 if(browserPush){deskHistory.push(deskSnapshot());if(deskHistory.length>30)deskHistory.shift();}
 if(focusChange)rfSelect(recruitmentFocus);
 if(!['player','marketPlayer'].includes(page))deskProfileOrigin=null;
 if(record&&(focusChange||page!==previousPage||tab&&tab!==previousTab)){recruitHub.drawer=null;recruitHub.reportDelivery=null;recruitHub.reportFocus=null;recruitHub.needSearch=null;}
 if(record&&page!==previousPage)worldUI.drawer=null;
 if(record&&page!==previousPage){clubUI.drawer=null;developmentUI.drawer=null;if(page==='medical')developmentUI.medicalDetail=false;if(page==='training')developmentUI.detail=false;if(page==='juniors')developmentUI.juniorDetail=false;}
 if(page==='staffReview'&&record&&page!==previousPage)staffReviewUI.tab='planning';
 if(nextLineup!==undefined)lineupWorkspace=nextLineup;
 if(nextAvailability!==undefined)recruitFilters().availability=nextAvailability;
 if(tab&&page==='transfers'&&[...DESK_RECRUIT_TABS,...DESK_RECRUIT_MORE].some(([t])=>t===tab))state.recruitment.tab=tab;
 if(page==='squad'&&tab==='contracts'){squadUI.tab='contracts';squadUI.status='expiring';squadUI.query='';squadUI.position='all';}
 if(page==='squad'&&tab==='status')Object.assign(squadUI,{tab:'status',status:'all',query:'',position:'all',sort:'position',direction:1,scroll:0});
 if(page==='inbox'&&state.page!=='inbox')inboxUI.detail=false;
 if(['table','leagueStats'].includes(page)&&state.page==='leagues'){leagueStatsUI.league=state.world.selected||leagueOf();if(page==='leagueStats'){leagueStatsUI.club='all';leagueStatsUI.query='';leagueStatsUI.minimum=0;leagueStatsUI.year='current';}}
 if(page==='table'&&['home','board'].includes(state.page))leagueStatsUI.league=leagueOf();
 if(page==='leagues'&&['table','leagueStats'].includes(state.page))state.world.selected=leagueStatLeague();
 if(page!==previousPage||tab&&tab!==previousTab)deskClearWorkspaceNotices();
 state.page=page;queueInterfaceSave();render();
 const content=document.getElementById('content'),surface=document.getElementById('hm-career-surface');if(surface)surface.scrollTop=0;if(content){content.scrollTop=0;content.focus?.({preventScroll:true});}
 if(typeof window!=='undefined')window.scrollTo?.({top:0,behavior:'instant'});
 if(page==='squad'&&tab==='contracts')document.getElementById('squad-contracts')?.scrollIntoView?.({block:'start'});
 if(browserPush)deskBrowserAfter();
 if(overviewSection)document.getElementById('overview-'+overviewSection)?.scrollIntoView?.({block:'start'});
}
function deskUpdateHistoryControls(){
 const back=document.getElementById('hm-history-back'),forward=document.getElementById('hm-history-forward');
 if(back)back.disabled=deskBrowserIndex<=0;
 if(forward)forward.disabled=deskBrowserIndex>=deskBrowserEnd;
}
function deskForward(){
 if(deskBrowserIndex<deskBrowserEnd)window.history.forward();
}
function deskBack(fallback='home'){
 deskHistorySync();
 if(typeof window!=='undefined'&&window.history?.back&&deskBrowserIndex>0){window.history.back();return;}
 const previous=deskHistory.pop();if(!previous){deskNavigate(fallback,undefined,false);return;}
 deskRestore(previous);
}
function deskOpenPlayer(id,market=false){
 navigationUI.searchOpen=false;
 deskHistorySync();
 const old=deskSnapshot();
 const focus=document.activeElement,origin=focus?.closest?.('#lineupCandidates,#specialCandidates');
 if(old.page==='lines'&&origin&&focus?.dataset?.playerId===String(id))old.tacticsFocus={panel:origin.id,player:String(id),current:Boolean(focus.closest('.tw-current'))};
 deskBrowserBefore(old);
 const allowed=new Set(['overview','squad','lines','locker','training','recruitment','club','world','matches']);
 const primary=deskCurrentPrimary();
 if(!['player','marketPlayer'].includes(old.page))deskProfileOrigin=allowed.has(primary)?{primary,page:old.page,tab:old.tab}:null;
 if(market)state.selectedMarketPlayer=id;else state.selectedPlayer=id;
 // Capture the previous profile tab before selecting a new identity.
 profileWorkspace.tab='overview';
 const active=findPlayerAnywhere(id);
 market=!active||!isOwnPlayer(active);
 state.selectedPlayer=id;state.selectedMarketPlayer=id;
 deskHistory.push(old);if(deskHistory.length>30)deskHistory.shift();deskNavigate(market?'marketPlayer':'player',undefined,false);deskBrowserAfter();
}
function deskAction(action){if(action.deal)return `officeOpenDeal(${JSON.stringify(action.deal)})`;if(action.contactId!==undefined)return `officeOpenContact(${JSON.stringify(action.contactId)})`;return action.messageId!==undefined?`openManagerMessage(${JSON.stringify(action.messageId)})`:`deskNavigate(${JSON.stringify(action.page)}${action.tab?','+JSON.stringify(action.tab):''})`;}
function deskLink(label,action,cls='desk-link'){return `<button class="${cls}" onclick="${trainingSafe(deskAction(action))}">${trainingSafe(label)}${deskIcon('arrow')}</button>`;}
// The career shell owns exactly seven destinations. Keep internal route keys
// separate: profiles and older save files still refer to the original views.
const HM_SHELL_GROUPS=[
 ['overview','Hem','home','home'],
 ['squad','Trupp','team','squad'],
 ['lines','Taktik','settings','lines'],
 ['recruitment','Rekrytering','search','transfers'],
 ['training','Utveckling','training','training'],
 ['club','Klubb','club','finance'],
 ['world','Världen','globe','world']
];
function hmShellOrigin(){
 return ['player','marketPlayer'].includes(state.page)?deskProfileOrigin:null;
}
function hmShellGroup(page=hmShellOrigin()?.page||state.page,primary=hmShellOrigin()?.primary||deskCurrentPrimary()){
 if(page==='manager'||page==='news')return 'overview';
 if(primary==='locker'||page==='medical')return 'squad';
 if(['matches','tactics'].includes(primary))return ['match','statistics','opponents','tactics'].includes(page)?'lines':'overview';
 return HM_SHELL_GROUPS.some(([key])=>key===primary)?primary:'overview';
}
function deskPrimaryNav(){
 const current=hmShellGroup();
 return HM_SHELL_GROUPS.map(([key,label,icon,page])=>`<button type="button" class="nav-item ${current===key?'active':''}" ${current===key?'aria-current="page"':''} onclick="${Object.hasOwn(HM_NAV_LANDINGS,key)?`hmOpenPrimary('${key}','${page}')`:`deskNavigate('${page}')`}" id="hm-main-${key}"><span class="nav-icon">${deskIcon(icon)}</span><span>${label}</span></button>`).join('');
}
function deskSubnav(){
  const origin=hmShellOrigin(),context=origin?.page||state.page;
  const area=deskArea(context),page=area?.details?.[context]||context;
  if(area?.id==='recruitment'){
    const tab=context==='scouting'?'missions':origin?.tab||state.recruitment.tab;
    const active=['loans','history'].includes(tab)?'deals':['world','free'].includes(tab)?'search':tab;
    if(hmCareerToolsEnabled()){
      const slots=[...DESK_RECRUIT_TABS.slice(0,3),['missions','Scoutkontoret'],['shortlist','Rapporter & bevakning'],DESK_RECRUIT_TABS[3]];
      return `<nav class="desk-subnav hm-recruit-route" data-hm-axis aria-label="Rekrytering">${slots.map(([id,label])=>`<button id="hm-recruit-view-${id}" ${active===id?'aria-current="page"':''} onclick="deskNavigate('transfers','${id}')">${label}</button>`).join('')}</nav>`;
    }
    const grouped=['missions','shortlist'].includes(active)?'search':active;
    return `<nav class="desk-subnav" data-hm-axis aria-label="Rekrytering">${DESK_RECRUIT_TABS.map(([id,label])=>`<button ${grouped===id?'aria-current="page"':''} onclick="deskNavigate('transfers','${id}')">${label}</button>`).join('')}</nav>`;
  }
  const group=hmShellGroup();
  const menus={
    overview:[['home','Översikt'],['inbox','Inkorg'],['calendar','Kalender'],['news','Nyheter'],['schedule','Matchlista'],['manager','Min karriär']],
    squad:[['squad','Spelartrupp'],['locker','Omklädningsrum'],['medical','Medicinskt']],
    lines:[['lines','Laguppställning'],['opponents','Motstånd'],['statistics','Matchrapporter']],
    training:[['training','Spelarutveckling'],['juniors','Juniorer']],
    club:[['finance','Ekonomi'],['board','Styrelse'],['staff','Personal'],['staffReview','Stab & uppföljning']],
    world:[['world','Nyheter & bevakning'],['leagues','Ligor & resultat'],['international','Landslag & JVM'],['nhl','NHL & draft'],['season','Säsong & historik']]
  };
  if(group==='lines'&&state.live&&!state.live.finished)menus.lines.push(['match','Pågående match']);
  const pages=menus[group]||[];
  const label=HM_SHELL_GROUPS.find(([id])=>id===group)?.[1]||'Hem';
  const active=context==='round'?'schedule':DESK_MATCH_VIEWS.includes(context)?context:['tactics','specialTeams'].includes(context)?'lines':context==='player'?'squad':page;
  return `<nav class="desk-subnav" data-hm-axis aria-label="${label}">${pages.map(([id,text])=>`<button type="button" id="hm-section-${id}" ${active===id?'aria-current="page"':''} onclick="deskNavigate('${id}')">${text}</button>`).join('')}</nav>`;

}
function deskClearWorkspaceNotices(){
 for(const key of ['clubOffice','recruitment','loans','juniors','medical'])if(state[key])state[key].message='';
}
// A page's visual template is independent of its route and the career data.
const HM_WORKSPACE_TEMPLATES=Object.freeze({
 home:'overview',calendar:'overview',world:'overview',season:'overview',training:'overview',
 board:'overview',staffReview:'overview',international:'overview',nhl:'overview',settings:'overview',
 squad:'database',juniors:'database',medical:'database',table:'database',leagueStats:'database',
 finance:'database',staff:'database',schedule:'database',round:'database',leagues:'database',
 player:'profile',marketPlayer:'profile',clubDetail:'profile',manager:'profile',
 inbox:'inbox',news:'inbox',locker:'inbox',scouting:'inbox',
 lines:'tactics',tactics:'tactics',specialTeams:'tactics',opponents:'tactics',statistics:'tactics',
 match:'match'
});
function hmWorkspaceTemplate(page=state.page,tab=state.recruitment?.tab){
 if(page==='transfers')return tab==='overview'?'overview':['deals','missions'].includes(tab)?'inbox':'database';
 return HM_WORKSPACE_TEMPLATES[page]||'overview';
}
// The desktop scroll region is deliberately separate from navigation and plays no role in saves.
function hmDeskSurfaceKey(){
 const page=state.page;
 const sub=page==='lines'?(lineupWorkspace==='special'?specialUI.unit:lineupWorkspace):page==='player'||page==='marketPlayer'?profileWorkspace.tab:page==='statistics'?matchesUI.analysis:page==='calendar'?matchesUI.calendar:page==='schedule'?matchesUI.fixtures:page==='leagues'?leagueWorkspaceUI.tab:page==='inbox'?inboxUI.filter:'';
 return page+':'+(sub||'');
}
function hmDeskSurfaceMount(){
 hmDeskSurfaceMount.observer?.disconnect();
 hmDeskSurfaceMount.observer=null;
 const surface=document.getElementById('hm-career-surface');
 const view=surface?.firstElementChild;
 if(!view||!surface.querySelectorAll)return;
 // Only potential leading controls are pinned; headings within lists and cards stay in flow.
 const groups=[...view.children].filter(el=>el.matches('.hm-page-heading,.profile-mast,.profile-quick,.tw-navigation,.fm-profile-header,.fm-tabs,.mw-tabs,.mw-selection,.cal-toolbar,nav[data-hm-axis]'));
 if(!groups.length||surface.matches(':has(>.development-desk,>.club-desk,>.world-desk,>.locker-desk,>.league-standings,>.league-statistics)'))return;
 const place=()=>{
  if(!surface.isConnected)return;
  let height=0;
  const max=surface.clientHeight*.49;
  for(const group of groups){
   const h=group.offsetHeight;
   const pin=h>0&&height+h<=max;
   group.classList.toggle('hm-pane-pinned',pin);
   if(pin){group.style.setProperty('--hm-pin-top',height+'px');height+=h;}
  }
  surface.style.setProperty('--hm-pin-height',height+'px');
 };
 place();
 if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(()=>{if(!surface.isConnected)observer.disconnect();else place();});
  for(const group of groups)observer.observe(group);
  observer.observe(surface);
  hmDeskSurfaceMount.observer=observer;
 }
}
function deskFrame(html){
 if(careerScreen||state.page==='clubSelect')return html;
 const careerTools=hmCareerToolsEnabled();
 const related=state.page!=='match'?hmWorkspaceRelated():'';
 const fixed=careerTools&&Boolean(document.getElementById('hm-workspace-strip')?.dataset);
 const tools=fixed?(related?`<div class="desk-tools">${related}</div>`:''):
  state.page==='match'?deskSubnav()+playerSearchView():`<div class="desk-tools">${deskSubnav()}${related}${playerSearchView()}</div>`;
 const specialized=['squad','transfers','scouting'].includes(state.page)||state.page==='inbox'&&inboxUI.filter!=='agenda';
 const shared=careerTools&&!specialized;
 const body=shared?`<div class="hm-career-surface" id="hm-career-surface" data-desk-key="${trainingSafe(hmDeskSurfaceKey())}" role="region" aria-label="Aktuell arbetsyta" tabindex="0">${html}</div>`:html;
 return `<div class="desk-page" data-area="${deskArea()?.id||'other'}" data-page="${state.page}" data-template="${hmWorkspaceTemplate()}"${shared?' data-hm-fixed-desk':''}>${tools}${deskLeagueNavigation()}${careerTools?hmCareerActionRow()+hmCareerBookmarkBar():''}${body}</div>`;
}
function deskCloseMenu(restoreFocus=false){
  document.querySelector('.game-shell')?.classList.toggle('mobile-nav-open',false);
  document.getElementById('mobileMenu')?.setAttribute?.('aria-expanded','false');
  const area=document.querySelector('.game-area');if(area)area.inert=false;
  if(restoreFocus)document.getElementById('mobileMenu')?.focus?.();
}
function deskToggleMenu(){
  if(state.live?.running)pauseMatch();
  const open=document.querySelector('.game-shell')?.classList.toggle('mobile-nav-open');
  document.getElementById('mobileMenu')?.setAttribute?.('aria-expanded',String(Boolean(open)));
  const area=document.querySelector('.game-area');if(area)area.inert=Boolean(open);
  if(open)document.querySelector('.manager-nav button')?.focus?.();
}
document.addEventListener?.('keydown',event=>{
  if(!document.querySelector('.game-shell')?.classList.contains?.('mobile-nav-open'))return;
  if(event.key==='Escape'){deskCloseMenu(true);event.preventDefault();}
  if(event.key==='Tab'){
    const buttons=document.querySelector('.sidebar')?.querySelectorAll?.('button:not([disabled]), a[href]');
    if(!buttons?.length)return;
    const first=buttons[0],last=buttons[buttons.length-1];
    if(event.shiftKey&&document.activeElement===first){last.focus();event.preventDefault();}
    else if(!event.shiftKey&&document.activeElement===last){first.focus();event.preventDefault();}
  }
});
if(typeof window!=='undefined')window.matchMedia?.('(min-width: 761px)').addEventListener?.('change',event=>{if(event.matches)deskCloseMenu();});

function hmWorkspaceStrip(){
 const strip=document.getElementById('hm-workspace-strip');
 if(!strip?.dataset)return;
 const active=hmCareerToolsEnabled();
 strip.hidden=!active;
 if(!active){strip.innerHTML='';return;}
 // Do not replace the search field during a content-only update.
 const next=deskSubnav();
 const submenu=strip.querySelector?.('.desk-subnav');
 if(!submenu){strip.innerHTML=next+playerSearchView();strip.dataset.nav=next;return;}
 if(strip.dataset.nav!==next){submenu.outerHTML=next;strip.dataset.nav=next;}
 const search=strip.querySelector?.('.entity-search');
 if(search&&search.open!==Boolean(navigationUI.searchOpen))search.open=Boolean(navigationUI.searchOpen);
 const input=document.getElementById('desk-search-input');
 const query=state.playerSearchQuery||'';
 if(input&&document.activeElement!==input&&input.value!==query)input.value=query;
 const results=document.getElementById('desk-live-results');
 if(results)results.innerHTML=playerSearchResultMarkup(query);
}
function deskRefreshShell(){
  const shell=document.querySelector('.game-shell');
  shell?.classList.toggle('match-mode',state.page==='match'&&!careerScreen);
  shell?.classList.toggle('club-office',Boolean(state.careerStarted&&!careerScreen&&clubhousePreference('mode','classic')==='classic'));
  hmWorkspaceStrip();
  const nav=document.querySelector('.manager-nav');if(nav)nav.innerHTML=deskPrimaryNav();
  const date=document.querySelector('.season-info strong');if(date)date.textContent=state.calendar?calText(state.calendar.date):seasonLabel();
  const season=document.querySelector('.season-info span');if(season)season.textContent=seasonLabel();
  const section=document.querySelector('.current-section');
  const area=deskArea();if(section)section.innerHTML=deskLocationView(area);
  const unread=state.training?.messages.filter(m=>!m.read).length||0,mail=document.getElementById('deskInbox');
  if(mail){mail.innerHTML=`${deskIcon('mail')}<span class="desk-inbox-label">Inkorg</span>${unread?`<span class="desk-count">${unread>99?'99+':unread}</span>`:''}`;mail.setAttribute?.('aria-label',`Inkorg, ${unread} olästa meddelanden`);mail.setAttribute?.('aria-current',state.page==='inbox'?'page':'false');}
  const menu=document.getElementById('mobileMenu');if(menu)menu.innerHTML=deskIcon('menu')+'<span>Meny</span>';
  const next=document.getElementById('continueGame');if(next){next.disabled=Boolean(careerScreen||!state.careerStarted);next.textContent=calendarActionLabel();next.title=state.calendar?`${calText(state.calendar.date)} · ${calendarActionLabel()}`:'Fortsätt';}
}

function deskFixtures(){
  const club=managerClub(),phase=state.season.phase;
  const games=state.schedule.filter(g=>g.home===club||g.away===club).map(g=>({date:g.date||calRoundDate(g.round),played:g.played,opponent:g.home===club?g.away:g.home,venue:g.home===club?'Hemma':'Borta',own:g.home===club?g.homeGoals:g.awayGoals,against:g.home===club?g.awayGoals:g.homeGoals,type:g.stage?'Slutspel':leagueName(),round:g.round}));
  const friendlies=(state.calendar?.friendlies||[]).filter(f=>f.club===club).map(f=>({...f,type:'Träningsmatch',venue:'Träningsmatch'}));
  const all=[...games,...friendlies];
  return {
    upcoming:all.filter(g=>!g.played&&g.date>=state.calendar.date&&(phase!=='review')&&(phase!=='preseason'||g.type==='Träningsmatch')).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,3),
    recent:all.filter(g=>g.played).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3)
  };
}
function deskTasks(){
  const tasks=[],roster=managerRoster(),pending=pendingManagerDecision(),r=state.recruitment;
  if(pending)tasks.push({title:pending.title,detail:'Ett samtal behöver ditt svar innan kalendern kan gå vidare.',action:{messageId:pending.id},tag:'Beslut',tone:'amber'});
  const loanReplies=(state.loans?.offers||[]).filter(o=>o.status==='counter');
  if(loanReplies.length)tasks.push({title:`${loanReplies.length} motbud om lån`,detail:'Klubb och spelare föreslår nya villkor. Ditt svar behövs inom sju dagar.',action:{page:'transfers',tab:'loans'},tag:'Låneavtal',tone:'amber'});
  const counters=r.deals.filter(d=>d.status==='pending'&&d.counter);if(counters.length)tasks.push({title:`${counters.length} motbud om värvningar`,detail:'Granska agentens förslag innan giltighetstiden går ut.',action:{page:'transfers',tab:'deals'},tag:'Avtal',tone:'amber'});
  const offers=r.incoming.filter(o=>o.status==='pending'&&o.expires>=r.tick);
  if(offers.length)tasks.push({title:`${offers.length} bud på dina spelare`,detail:'Granska villkoren och välj om klubben ska sälja.',action:{page:'transfers',tab:'deals'},tag:'Bud',tone:'amber'});
  if(state.season.phase==='review')tasks.push({title:'Säsongen ska utvärderas',detail:'Läs styrelsens besked och förbered nästa säsong.',action:{page:'season'},tag:'Säsong',tone:'amber'});
  const unavailable=roster.filter(p=>!medicalReady(p));
  if(unavailable.length)tasks.push({title:`${unavailable.length} spelare saknas till match`,detail:unavailable.slice(0,2).map(p=>p.name).join(', ')+(unavailable.length>2?' med flera.':'.'),action:{page:'medical'},tag:'Medicinskt',tone:'amber'});
  const wageRoom=wageBudget()-annualWageCost();
  if(wageRoom<0||state.money<0)tasks.push({title:'Ekonomin behöver åtgärdas',detail:wageRoom<0?'Lönekostnaden överstiger styrelsens lönebudget.':'Klubbkassan är negativ.',action:{page:'finance'},tag:'Ekonomi',tone:'amber'});
  const tired=roster.filter(p=>medicalReady(p)&&p.fatigue>=35);
  if(tired.length)tasks.push({title:`${tired.length} spelare har hög belastning`,detail:'Se över återhämtning och planera kommande pass.',action:{page:'training'},tag:'Träning',tone:'blue'});
  const expiring=roster.filter(contractNeedsDecision);
  if(expiring.length)tasks.push({title:`${expiring.length} kontrakt på sista året`,detail:'Ta ställning till vilka spelare du vill behålla.',action:{page:'squad',tab:'contracts'},tag:'Trupp',tone:'blue'});
  return tasks;
}
function deskNextMatch(next){
  const live=state.live,active=live&&!live.finished,phase=state.season.phase;
  if(active)return {eyebrow:live.running?'Match pågår':'Matchen är pausad',title:`${managerClub()} – ${live.opponent}`,detail:`Period ${live.period} · ${live.minute}:${String(live.second||0).padStart(2,'0')} · ${live.friendly?'Träningsmatch':leagueName()}`,score:`${live.hv} – ${live.opp}`,action:{page:'match'},label:'Till matchen'};
  if(phase==='review')return {eyebrow:'Säsongsavslutning',title:'Dags att summera säsongen',detail:'Styrelsens utvärdering och planeringen inför nästa år väntar.',action:{page:'season'},label:'Öppna säsongsrapporten'};
  if(next)return {eyebrow:next.type==='Träningsmatch'?'Nästa träningsmatch':'Nästa match',title:`${managerClub()} – ${next.opponent}`,detail:`${calText(next.date)} · ${next.venue} · ${next.type}`,action:{page:'lines'},label:'Förbered laget'};
  if(phase==='preseason')return {eyebrow:'Försäsong',title:'Forma laget inför premiären',detail:'Boka träningsmatcher och ge laget tid att hitta samspelet.',action:{page:'calendar'},label:'Planera försäsongen'};
  return {eyebrow:phase==='playoffs'?'Slutspel':'Spelschema',title:'Inväntar nästa match',detail:'Följ säsongens avgörande och se när nästa omgång är klar.',action:{page:'season'},label:'Följ säsongen'};
}
function managerDeskView(){return managerOfficeView();}
