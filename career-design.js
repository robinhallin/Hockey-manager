"use strict";

// Presentation only. Shortcuts refer to reusable screens, never a player,
// save slot, exact date, pending offer, or game action.
const HM_CAREER_MARK_KEY='hockey-manager-career-bookmarks-1';
const HM_CAREER_MARK_MAX=6;
const HM_CAREER_MARKS=Object.freeze({
 home:['Klubbkontoret','home'],inbox:['Inkorg','inbox'],calendar:['Kalender','calendar'],
 squad:['Spelartrupp','squad','status'],contracts:['Utgående kontrakt','squad','contracts'],
 lines:['Kedjor · fem mot fem','tactics'],pp1:['Powerplay 1','lines'],pp2:['Powerplay 2','lines'],pk1:['Boxplay 1','lines'],pk2:['Boxplay 2','lines'],blueprint:['Matchplan','lines'],locker:['Omklädningsrum','locker'],
 training:['Spelarutveckling','training'],juniors:['Juniorer','juniors'],medical:['Medicinskt team','medical'],
 recruit:['Rekrytering · översikt','transfers','overview'],needs:['Truppplanering','transfers','needs'],search:['Spelarsök & scouting','transfers','search'],
 missions:['Scoutkontoret','transfers','missions'],shortlist:['Bevakning','transfers','shortlist'],deals:['Bud & avtal','transfers','deals'],
 loans:['Lånecentralen','transfers','loans'],history:['Övergångar','transfers','history'],market:['Spelarvärlden','transfers','world'],
 finance:['Ekonomi','finance'],board:['Styrelse','board'],staff:['Personal','staff'],staffReview:['Stab & uppföljning','staffReview'],manager:['Min karriär','manager'],
 world:['Nyheter & bevakning','world'],leagues:['Ligor & resultat','leagues'],table:['Tabell','table'],leagueStats:['Spelarstatistik','leagueStats'],
 international:['Landslag & JVM','international'],nhl:['NHL & draft','nhl'],season:['Säsong & historik','season'],
 schedule:['Matchlista','schedule'],statistics:['Matchrapporter','statistics'],opponents:['Motstånd','opponents']
});
const HM_CAREER_RECRUIT_MARKS=Object.freeze({overview:'recruit',needs:'needs',search:'search',missions:'missions',shortlist:'shortlist',deals:'deals',loans:'loans',history:'history',world:'market'});
function hmCareerReadMarks(){
 let list;
 try{list=JSON.parse(localStorage.getItem(HM_CAREER_MARK_KEY)||'[]');}catch{}
 return Array.isArray(list)?[...new Set(list.map(key=>key==='special'?'pp1':key).filter(key=>typeof key==='string'&&Object.hasOwn(HM_CAREER_MARKS,key)))].slice(0,HM_CAREER_MARK_MAX):[];
}
let hmCareerMarks=hmCareerReadMarks(),hmCareerMarkStatus='';
function hmCareerMarkCurrent(){
 if(state.page==='transfers'){
  const tab=state.recruitment?.tab;
  return Object.hasOwn(HM_CAREER_RECRUIT_MARKS,tab)?HM_CAREER_RECRUIT_MARKS[tab]:null;
 }
 if(state.page==='lines')return lineupWorkspace==='special'?specialUI.unit:lineupWorkspace==='even'?'lines':lineupWorkspace==='blueprint'?'blueprint':null;
 if(state.page==='squad')return squadUI.tab==='contracts'?(squadUI.status==='expiring'?'contracts':null):squadUI.tab==='status'?'squad':null;
 return Object.hasOwn(HM_CAREER_MARKS,state.page)?state.page:null;
}
function hmCareerToolsEnabled(){
 return Boolean(!careerScreen&&state.careerStarted&&state.page!=='match'&&clubhousePreference('mode','classic')==='classic');
}
function hmCareerOpenMark(key){
 if(!Object.hasOwn(HM_CAREER_MARKS,key))return false;
 if(TACTICS_UNITS.includes(key)||key==='blueprint'){
  deskHistorySync();const before=deskSnapshot();
  if(hmCareerMarkCurrent()===key)return true;
  deskBrowserBefore(before);deskHistory.push(before);if(deskHistory.length>30)deskHistory.shift();
  if(state.page!=='lines')deskNavigate('lines',undefined,false);
  if(key==='blueprint')tacticsTab('blueprint');
  else{lineupWorkspace='special';lineupUI.picker=false;lineupUI.slot=null;specialSelect(key,0);}
  deskBrowserAfter();queueInterfaceSave();return true;
 }
 deskNavigate(...HM_CAREER_MARKS[key].slice(1));return true;
}
function hmCareerToggleMark(){
 const key=hmCareerMarkCurrent();
 if(!key||!hmCareerToolsEnabled())return false;
 const already=hmCareerMarks.includes(key),label=HM_CAREER_MARKS[key][0];
 if(!already&&hmCareerMarks.length>=HM_CAREER_MARK_MAX){
  hmCareerMarkStatus='Max sex fästa vyer. Öppna en fäst vy och lossa den först.';
 }else{
  hmCareerMarks=already?hmCareerMarks.filter(k=>k!==key):[...hmCareerMarks,key];
  try{
   localStorage.setItem(HM_CAREER_MARK_KEY,JSON.stringify(hmCareerMarks));
   hmCareerMarkStatus=already?label+' lossades.':label+' fästes.';
  }catch{hmCareerMarkStatus='Ändringen gäller tills du laddar om. Enheten kunde inte spara den.';}
 }
 const book=document.getElementById('hm-career-bookmarks'),pin=document.getElementById('hm-career-pin');
 if(book)book.innerHTML=hmCareerBookmarkItems(key);
 if(pin){
  pin.setAttribute('aria-pressed',String(hmCareerMarks.includes(key)));
  pin.innerHTML=hmCareerPinText(hmCareerMarks.includes(key));
 }
 const status=document.getElementById('hm-career-mark-status');
 if(status)status.textContent=hmCareerMarkStatus;
 return true;
}
function hmCareerPinText(on){return `<span aria-hidden="true">${on?'★':'☆'}</span><span>Fäst vy</span>`;}
function hmCareerBookmarkItems(current){
 return hmCareerMarks.length?`<nav class="hcd-bookmarks" data-hm-axis aria-label="Fästa vyer"><span aria-hidden="true">Fästa vyer</span>${hmCareerMarks.map(key=>`<button type="button" id="hm-career-mark-${key}" ${key===current?'aria-current="page"':''} onclick="hmCareerOpenMark('${key}')">${trainingSafe(HM_CAREER_MARKS[key][0])}</button>`).join('')}</nav>`:'';
}
function hmCareerBookmarkBar(){
 if(!hmCareerToolsEnabled())return '';
 return `<div id="hm-career-bookmarks">${hmCareerBookmarkItems(hmCareerMarkCurrent())}</div><span class="hcd-sr-only" id="hm-career-mark-status" role="status"></span>`;
}
const HM_CAREER_ACTIONS=Object.freeze({
 overview:[['agenda','Dagens beslut',"managerOpenAgenda()"],['day','Dagens program',"officeOpenDay(state.calendar.date)"]],
 squad:[['lineup','Laguttagning',"deskNavigate('tactics')"],['contracts','Utgående kontrakt',"hmCareerOpenMark('contracts')"]],
 lines:[['blueprint','Matchplan',"hmCareerOpenMark('blueprint')"],['opponent','Motståndsrapport',"deskNavigate('opponents')"]],
 locker:[['squad','Truppstatus',"deskNavigate('squad')"],['medical','Medicinskt team',"deskNavigate('medical')"]],
 training:[['week','Träningskalender',"officeOpenDay(state.calendar.date)"],['medical','Medicinskt team',"deskNavigate('medical')"]],
 recruitment:[['squad-plan','Truppplanering',"hmCareerOpenMark('needs')"],['budget','Löneutrymme',"deskNavigate('finance')"]],
 club:[['offers','Bud & avtal',"hmCareerOpenMark('deals')"],['contracts','Utgående kontrakt',"hmCareerOpenMark('contracts')"]],
 world:[['leagues','Ligor & resultat',"deskNavigate('leagues')"],['search','Spelarsök',"hmCareerOpenMark('search')"]],
 matches:[['prepare','Laguttagning',"deskNavigate('tactics')"],['trends','Laganalys',"matchesOpenTrends()"]]
});
const HM_CAREER_CLUB_ACTIONS=Object.freeze({
 finance:[['offers','Bud & avtal',"hmCareerOpenMark('deals')"],['contracts','Utgående kontrakt',"hmCareerOpenMark('contracts')"]],
 staff:[['mandates','Stab & uppföljning',"deskNavigate('staffReview')"],['staff-budget','Klubbekonomi',"deskNavigate('finance')"]],
 staffReview:[['staff','Personalen',"deskNavigate('staff')"],['training','Träningsplanering',"deskNavigate('training')"]],
 board:[['board-finance','Klubbekonomi',"deskNavigate('finance')"],['board-table','Ligatabellen',"deskNavigate('table')"]],
 manager:[['board','Styrelsens uppdrag',"deskNavigate('board')"],['season','Säsongsutvärdering',"deskNavigate('season')"]]
});
const HM_CAREER_FOCUSED_ACTIONS=Object.freeze({
 training:[['week','Träningskalender',"officeOpenDay(state.calendar.date)"],['load','Hög belastning',"developmentOpenMedicalFilter('high')"]],
 juniors:[['j20calendar','Juniormatcher',"developmentOpenJuniorCalendar()"],['senior','A-lagets träning',"deskNavigate('training')"]],
 medical:[['rehab','Rehab & återgång',"developmentOpenMedicalFilter('rehab')"],['load','Hög belastning',"developmentOpenMedicalFilter('high')"]],
 world:[['tracked','Tabell för vald liga',"worldLeagueRoute(worldLeagueSelected(),'table')"],['world-leagues','Ligavärlden',"deskNavigate('leagues')"]],
 leagues:[['table','Tabell',"deskNavigate('table')"],['stats','Spelarstatistik',"deskNavigate('leagueStats')"]],
 table:[['stats','Spelarstatistik i ligan',"worldLeagueRoute(leagueStatLeague(),'statistics')"],['world','Ligapuls',"deskNavigate('world')"]],
 leagueStats:[['table','Tabell i ligan',"deskNavigate('table')"],['world','Ligapuls',"deskNavigate('world')"]],
 international:[['juniors','Klubbens juniorer',"deskNavigate('juniors')"],['international-world','Ligapuls',"deskNavigate('world')"]],
 nhl:[['nhl-table','NHL-tabellen',"worldLeagueRoute('NHL','table')"],['ahl-table','AHL-tabellen',"worldLeagueRoute('AHL','table')"]],
 season:[['schedule','Matchlista',"deskNavigate('schedule')"],['board','Styrelsens uppdrag',"deskNavigate('board')"]]
});
function hmCareerActionRow(){
 if(!hmCareerToolsEnabled())return '';
 const key=hmCareerMarkCurrent(),on=hmCareerMarks.includes(key),actions=HM_CAREER_FOCUSED_ACTIONS[state.page]||HM_CAREER_CLUB_ACTIONS[state.page]||HM_CAREER_ACTIONS[deskCurrentPrimary()]||[];
 if(!actions.length&&!key)return '';
 return `<div class="hcd-actions" role="group" aria-label="Arbetsytans åtgärder"><span class="hcd-action-label" aria-hidden="true">Arbeta med</span>${actions.map(([id,label,action])=>`<button type="button" id="hm-career-action-${id}" onclick="${trainingSafe(action)}">${trainingSafe(label)} ${deskIcon('arrow')}</button>`).join('')}${key?`<button type="button" id="hm-career-pin" class="hcd-pin" title="Fäst eller lossa den här vyn" aria-pressed="${on}" onclick="hmCareerToggleMark()">${hmCareerPinText(on)}</button>`:''}</div>`;
}
