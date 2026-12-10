"use strict";
let saveFileNotice='',saveFilePreview=null;
function downloadUnreadableCareer(){
 if(careerUnreadableSave===null)return;
 try{
  const url=URL.createObjectURL(new Blob([careerUnreadableSave],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download='hockey-manager-ursprunglig-sparning.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }catch{saveFileNotice='Kunde inte ladda ner originalet. Det ligger kvar i webbläsaren.';render();}
}
function showSaveFiles(){betaCaptureContext();if(state.live?.running)pauseMatch();careerScreen='files';render();}
function saveExportText(){
 if(state.live?.running)pauseMatch();
 return JSON.stringify({format:'hockey-manager-career',formatVersion:1,exportedAt:new Date().toISOString(),career:state},null,0);
}
function downloadCareer(){
 try{
  const blob=new Blob([saveExportText()],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=`hockey-manager-${managerClub().replace(/[^a-z0-9]/gi,'-')}-${state.season.year}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  saveFileNotice='Sparfilen är skapad. Spara den i Filer på mobilen eller på datorn.';
 }catch{saveFileNotice='Kunde inte skapa filen. Försök igen med spelet öppet i Safari eller Chrome.';}
 render();
}
function validateSaveText(text){
 if(typeof text!=='string'||text.length>CAREER_TEXT_LIMIT)throw Error('Filen är för stor. Gränsen är 96 miljoner tecken.');
 // A recovery download can contain the browser's original compressed save.
 const data=careerRead(text),s=data?.format==='hockey-manager-career'?data.career:data;
 if(!careerCanReadIceSave(s))throw Error(s.icePilotKind===careerSpatialMarker?'Sparfilen använder en annan version av matchmotorn.':'En testkarriär kan inte öppnas som en vanlig sparfil.');
 if(data?.format&&data.formatVersion!==1)throw Error('Sparfilens formatversion stöds inte.');
 if(!s||s.version!=='0.2'||s.careerStarted!==true||!CLUB_DATA[s.managerClub]||!s.clubRosters||!Array.isArray(s.clubRosters[s.managerClub])||!Array.isArray(s.schedule)||!Array.isArray(s.teams)||!Number.isInteger(s.round)||s.round<1||!Number.isFinite(s.money))throw Error('Filen innehåller ingen giltig Hockey Manager-karriär.');
 if(s.rosterStartDate!==undefined&&(typeof s.rosterStartDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s.rosterStartDate)||!Number.isFinite(Date.parse(s.rosterStartDate))||new Date(s.rosterStartDate).toISOString().slice(0,10)!==s.rosterStartDate))throw Error('Truppdatabasens startdatum är ogiltigt.');
 const walk=(value,depth=0)=>{
  if(depth>70)throw Error('Sparfilens struktur är för djup.');
  if(typeof value==='number'&&!Number.isFinite(value))throw Error('Ogiltiga tal i sparfilen.');
  if(typeof value==='string'&&(/<\s*[!a-z/]/i.test(value)||value.length>200000))throw Error('Ogiltigt textinnehåll i sparfilen.');
  if(value&&typeof value==='object')for(const [k,v] of Object.entries(value)){if(/^(id|playerId|selectedPlayer|selectedMarketPlayer|personId)$/.test(k)&&typeof v==='string'&&!/^[-\p{L}\p{N} _.:/]+$/u.test(v))throw Error('Ogiltig identitet i sparfilen.');if(['__proto__','prototype','constructor'].includes(k))throw Error('Ogiltig struktur i sparfilen.');walk(v,depth+1);}
 };
 walk(s);
 haRepairClubIdentity(s);
 const ids=new Set();
 for(const [club,roster] of [...Object.entries(s.clubRosters),...(s.playerWorld?[[WORLD_FREE,s.playerWorld.freeAgents]]:[])]){
  if(!/^[\p{L}\p{N} .&/-]+$/u.test(club)||!Array.isArray(roster)||roster.length>(club===WORLD_FREE?1000:200))throw Error('Ogiltig klubb eller trupp.');
  for(const p of roster){
   if(!p||!['MV','B','C','VF','HF','F'].includes(p.pos)||typeof p.name!=='string'||!Number.isFinite(p.age)||p.age<10||p.age>100||!Number.isFinite(p.salary)||p.salary<0||!Number.isInteger(p.contractYears)||!/^[-\p{L}\p{N} _.:/]+$/u.test(String(p.id))||ids.has(String(p.id)))throw Error('Spelardata eller spelaridentiteter är felaktiga.');
   if(p.attributes&&Object.values(p.attributes).some(n=>!Number.isFinite(n)||n<1||n>20))throw Error('Ogiltiga attribut.');
   ids.add(String(p.id));
  }
 }
 if(s.loans){
  if(![1,2].includes(s.loans.version)||!Array.isArray(s.loans.active)||!Array.isArray(s.loans.history)||!Array.isArray(s.loans.external)||!Number.isInteger(s.loans.nextId))throw Error('Lånehistoriken är felaktig.');
  if(s.loans.offers!==undefined){
   if(!Array.isArray(s.loans.offers)||!Number.isInteger(s.loans.nextOffer))throw Error('Låneförhandlingarna är felaktiga.');
   const seen=new Set(),date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d));
   const terms=t=>t&&[0,.25,.5,.75,1].includes(t.share)&&[0,28,56].includes(t.days)&&['starter','regular','rotation'].includes(t.role)&&['anytime','day28'].includes(t.recall);
   for(const o of s.loans.offers){if(!o||!Number.isInteger(o.id)||seen.has(o.id)||!terms(o)||o.counter&&!terms(o.counter)||!date(o.due)||!date(o.date)||o.status==='counter'&&!date(o.expires)||!['pending','counter','agreed','rejected','expired','cancelled'].includes(o.status)||!s.clubRosters[o.owner]||!s.clubRosters[o.borrower]||o.owner===o.borrower)throw Error('Ett låneförslag innehåller ogiltiga villkor.');seen.add(o.id);}
  }
  const loanIds=new Set(),borrowed=new Set();
  for(const l of s.loans.active){
   const p=(l.external?s.loans.external:s.clubRosters[l.borrower])?.find(p=>String(p.id)===String(l.playerId));
   if(l.external&&s.clubRosters[l.borrower]||!Number.isInteger(l.id)||loanIds.has(l.id)||borrowed.has(String(l.playerId))||!p||p.loanId!==l.id||p.club!==l.borrower||typeof l.owner!=='string'||l.owner===l.borrower||!Number.isFinite(l.share)||l.share<0||l.share>1||!/^\d{4}-\d{2}-\d{2}$/.test(l.until)||!Number.isFinite(Date.parse(l.until))||!Array.isArray(l.appearances))throw Error('Låneavtalet stämmer inte med spelarens klubb.');
   loanIds.add(l.id);borrowed.add(String(l.playerId));
  }
  for(const roster of [...Object.values(s.clubRosters),s.loans.external])for(const p of roster)if(p.loanId&&!borrowed.has(String(p.id)))throw Error('Spelaren saknar sitt låneavtal.');
  for(const p of s.loans.external){if(!p||ids.has(String(p.id))||typeof p.name!=='string'||typeof p.club!=='string')throw Error('En återvänd spelare är dubbelregistrerad.');ids.add(String(p.id));}
 }
 if(s.training&&(!Array.isArray(s.training.plan)||s.training.plan.some(p=>!p||!TRAINING_SESSIONS[p.type]||!['light','normal','hard'].includes(p.intensity))||!Array.isArray(s.training.messages)||!Array.isArray(s.training.history)||!Number.isInteger(s.training.day)||s.training.day<0))throw Error('Träningsplanen är felaktig.');
 validateClubAISave(s,ids);validateMarketSave(s);validateAcademySeasonSave(s);validateManagerFeedbackSave(s);validateAICoachSave(s);validateSpatialMatchSave(s);validateDynamicsSave(s);validateManagerSystemsSave(s);validatePlayerJourneys(s);validateProfileDevelopment(s);validateProfilePromises(s);validateProfileTraits(s);validateCalendarPace(s);validateTransferWeek(s);validatePersonalMatch(s);
 for(const data of [s,...Object.values(s.managerCareer?.bank||{})])validateClubVisionOffice(data.clubOffice);
 if(s.season&&!['regular','playoffs','review','preseason'].includes(s.season.phase))throw Error('Ogiltig säsongsfas.');
 for(const g of s.schedule)if(!Number.isInteger(g.round)||g.round<1||!s.clubRosters[g.home]||!s.clubRosters[g.away])throw Error('Spelschemat är felaktigt.');
 if(s.calendar&&(!/^\d{4}-\d{2}-\d{2}$/.test(s.calendar.date)||!Number.isFinite(Date.parse(s.calendar.date))))throw Error('Ogiltigt kalenderdatum.');
 if(s.calendar?.plans&&(!s.calendar.plans||typeof s.calendar.plans!=='object'||Array.isArray(s.calendar.plans)||Object.entries(s.calendar.plans).some(([date,p])=>!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||!p||!TRAINING_SESSIONS[p.type]||!['light','normal','hard'].includes(p.intensity))))throw Error('Ogiltig daterad träningsplan.');
 if(s.live)s.live.running=false;
 return s;
}
async function readCareerFile(file){
 saveFilePreview=null;
 try{if(!file) return;if(file.size>CAREER_TEXT_LIMIT*3)throw Error('Filen är större än 288 MB.');saveFilePreview=validateSaveText(await file.text());saveFileNotice='Kontrollera karriären nedan innan du läser in den.';}
 catch(e){saveFileNotice='Kunde inte läsa filen: '+e.message;}
 render();
 saveSettingsFocusImport();
}
function applyCareerImport(){
 if(!saveFilePreview||careerSlotBusy)return;
 const old=state,oldScreen=careerScreen;
 const fail=error=>{state=old;careerScreen=oldScreen;saveFileNotice='Importen avbröts. Din nuvarande karriär behålls. '+error.message+(error.careerBackupRestoreFailed?' Den tidigare säkerhetskopian kunde inte återställas.':'');saveFilePreview=null;render();};
 try{
  if(state.live?.running)pauseMatch();
  careerCancelAutosave();
  state=saveFilePreview;haRepairClubIdentity(state);syncManagerRoster();ensureManagementData();normalizeCareerState();
  // Validate the primary views before replacing the device's active save.
  state.page='settings';careerScreen=null;calendarView();render();
  const encoded=JSON.stringify(state);
  return careerSlotOperation(careerReplaceStored(encoded,old.careerStarted?JSON.stringify(old):null),()=>{
   careerLoadIssue=null;careerUnreadableSave=null;careerSaveError=false;careerSaveErrorCode='';
   careerScreen=null;careerDraft=null;saveFilePreview=null;saveFileNotice='Karriären är inläst.'+(old.careerStarted?' Din tidigare karriär finns kvar som föregående sparning i huvudmenyn.':'');render();
  },fail);
 }catch(error){fail(error);}
}
function saveSettingsMode(mode){
 if(!['classic','coach','living'].includes(mode))return false;
 const previous=careerScreen;careerScreen=null;
 if(!clubhouseAvailable()){careerScreen=previous;return false;}
 if(mode==='classic'){clubhouseMode(false);deskNavigate('home');}
 else if(mode==='coach')coachWorkspaceEnter();
 else clubhouseGo('office');
 return true;
}
function presentationPreferencesView(){
 const mode=clubhousePreference('mode','classic');
 const choices=[
  ['classic','Klubbkontoret',"saveSettingsMode('classic')"],
  ['coach','Tränaröversikten',"saveSettingsMode('coach')"],
  ['living','Klubbhuset',"saveSettingsMode('living')"]
 ];
 return `<section class="club-office-preferences"><h2>Spelvy</h2><div role="group" aria-label="Välj spelvy" data-hm-axis>${choices.map(([id,label,action])=>`<button type="button" id="hm-save-view-${id}" class="btn secondary" aria-pressed="${mode===id}" onclick="${action}">${label}</button>`).join('')}</div></section>`;
}
function saveSettingsFocusImport(){
 if(!saveFilePreview)return;
 const preview=document.getElementById('hm-save-import-preview');
 preview?.focus?.({preventScroll:true});preview?.scrollIntoView?.({block:'nearest'});
}
function saveSettingsJump(section){
 if(!['files','preferences','help'].includes(section))return false;
 const el=document.getElementById('hm-save-'+section);if(!el)return false;
 el.focus?.({preventScroll:true});el.scrollIntoView?.({block:'start'});return true;
}
function saveSettingsReturn(){
 if(!state.careerStarted)return false;
 if(careerScreen==='files'){
  if(state.page==='settings')state.page='home';
  resumeCareer();
 }else deskBack('home');
 return true;
}
function saveSettingsView(){
 return `<section class="calendar-page hm-save-workspace"><header class="daily-heading hm-page-heading"><div><span class="career-eyebrow">DIN KARRIÄR</span><h1>Sparfiler & inställningar</h1><p>${desktopBridge()?'Spelet sparas automatiskt i en separat mapp på din dator. Installationsmappen kan uppdateras utan att karriären raderas.':'Spelet sparas automatiskt i den här webbläsaren. Ha bara en flik med spelet öppen så att en äldre flik inte skriver över din senaste sparning.'} Exportera en fil för att flytta karriären eller behålla en egen säkerhetskopia.</p></div><div class="hm-save-return">${state.careerStarted?'<button class="btn secondary" onclick="saveSettingsReturn()">Tillbaka till karriären</button>':''}<button class="btn secondary" onclick="showCareerMenu()">Till huvudmenyn</button></div></header><nav class="hm-save-jumps" data-hm-axis aria-label="Delar av inställningarna"><button type="button" onclick="saveSettingsJump('files')">Sparfiler</button>${state.careerStarted?'<button type="button" onclick="saveSettingsJump(\'preferences\')">Spelvy & matchval</button>':''}<button type="button" onclick="saveSettingsJump('help')">Hjälp & felsökning</button></nav>${rosterDatabaseNotice()}<section class="hm-save-section" id="hm-save-files" tabindex="-1" aria-labelledby="hm-save-files-title"><h2 id="hm-save-files-title">Sparfiler</h2><div class="calendar-save-grid"><section><h2>Säkerhetskopiera</h2><p>${trainingSafe(managerClub())} · ${seasonLabel()}${state.calendar?` · ${calText(state.calendar.date)}`:''}</p><button class="btn" ${state.careerStarted?'':'disabled'} onclick="downloadCareer()">Exportera sparfil</button><p>Spara JSON-filen på en plats du hittar igen. Den kan importeras i både Windows-versionen och webbläsarspelet.</p></section><section><h2>Läs in en karriär</h2><label>Välj sparfil<input type="file" accept=".json,application/json" onchange="readCareerFile(this.files[0])"></label><p>Importen ersätter den aktiva karriären efter din granskning. Nuvarande karriär sparas som föregående karriär.</p>${saveFilePreview?`<div class="calendar-import" id="hm-save-import-preview" tabindex="-1"><strong>${trainingSafe(saveFilePreview.managerClub)} · ${saveFilePreview.season?.year||2026}</strong><p>Omgång ${saveFilePreview.round} · ${careerMoney(saveFilePreview.money)}</p><button class="btn" onclick="applyCareerImport()">Läs in denna karriär</button><button class="btn secondary" onclick="saveFilePreview=null;render()">Avbryt</button></div>`:''}</section></div>${saveFileNotice?`<p role="status">${trainingSafe(saveFileNotice)}</p>`:''}</section>${state.careerStarted?`<section class="hm-save-section" id="hm-save-preferences" tabindex="-1" aria-labelledby="hm-save-preferences-title"><h2 id="hm-save-preferences-title">Spelvy & matchval</h2>${presentationPreferencesView()}${hmNavigationPreferencesView()}${matchPreferencesView()}</section>`:''}<section class="hm-save-section" id="hm-save-help" tabindex="-1" aria-labelledby="hm-save-help-title"><h2 id="hm-save-help-title">Hjälp & felsökning</h2>${betaSupportView()}</section></section>`;
}
