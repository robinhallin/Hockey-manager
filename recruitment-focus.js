"use strict";

// A saved recruitment focus connects existing decisions, not a second transfer engine.
const RF_HORIZONS={now:'Den här säsongen',next:'Nästa säsong',later:'Om två säsonger'};
const RF_CAP=4;
function rfHorizon(f){return ['now','next','later'][Math.max(0,Math.min(2,f.year-recruitmentYear()))];}
function rfRows(){
 const rows=state.recruitment?.focuses;
 return Array.isArray(rows)?rows.filter(f=>f?.club===managerClub()&&Object.hasOwn(RECRUIT_PROFILES,f.profile)&&
  Number.isInteger(f.id)&&Number.isInteger(f.year)&&Array.isArray(f.candidates)): [];
}
function rfCurrent(f){return !f.closed&&f.year>=recruitmentYear();}
function rfActive(){
 const open=rfRows().filter(rfCurrent);
 return open.find(f=>f.id===state.recruitment?.activeFocusId)||open.at(-1)||null;
}
function rfSelect(id){
 if(!state.recruitment)return;
 state.recruitment.activeFocusId=rfRows().find(f=>f.id===id&&rfCurrent(f))?.id??null;
}
function rfOpen(id){
 const f=rfRows().find(f=>f.id===Number(id)&&rfCurrent(f));if(!f)return false;
 deskNavigate('transfers','overview',true,{recruitmentFocus:f.id});
 return true;
}
function rfNew(profile,horizon,slot=null){
 if(slot!==null&&(!Object.hasOwn(RECRUIT_PLAN_ROWS,slot)||RECRUIT_PLAN_ROWS[slot][1]!==profile))return false;
 if(!Object.hasOwn(RECRUIT_PROFILES,profile)||!Object.hasOwn(RF_HORIZONS,horizon)||!managerCanPlay()||loanLocked())return false;
 const year=recruitmentYear()+({now:0,next:1,later:2}[horizon]),r=state.recruitment;
 const rows=rfRows(),existing=rows.find(f=>f.profile===profile&&f.year===year&&(f.slot??null)===slot&&rfCurrent(f));
 if(existing)return rfOpen(existing.id);
 if(rows.filter(rfCurrent).length>=8)return recruitMessage('Du kan ha åtta öppna fokus. Avsluta ett innan du startar ett nytt.');
 const stored=r.focuses??=[];if(!Array.isArray(stored))return false;
 const id=stored.reduce((n,f)=>Number.isInteger(f?.id)?Math.max(n,f.id):n,0)+1;
 stored.push({id,club:managerClub(),profile,year,...(slot===null?{}:{slot}),created:state.calendar.date,candidates:[]});
 rfOpen(id);save();return true;
}
function rfClose(id){
 const f=rfRows().find(x=>x.id===Number(id)&&rfCurrent(x));if(!f||loanLocked()||!managerCanPlay())return false;
 f.closed=state.calendar.date;if(state.recruitment.activeFocusId===f.id)rfSelect(null);
 save();render();return true;
}
function rfMatches(f,p){return Boolean(f&&p&&Object.hasOwn(RECRUIT_PROFILES,f.profile)&&RECRUIT_PROFILES[f.profile].positions.includes(p.pos));}
function rfCandidate(id,add=true){
 const f=rfActive();if(!f||loanLocked()||!managerCanPlay())return false;
 const key=String(id),index=f.candidates.findIndex(c=>String(c.id)===key);
 if(!add){if(index<0)return false;f.candidates.splice(index,1);}
 else{
  const p=findPlayerAnywhere(id);if(!rfMatches(f,p)||isOwnPlayer(p)||index>=0||f.candidates.length>=RF_CAP)return false;
  f.candidates.push({id:key,name:p.name});
 }
 save();render();return true;
}
function rfSearch(id){
 const f=rfRows().find(f=>f.id===Number(id)&&rfCurrent(f));if(!f)return false;
 return hubNeed(f.profile,f.year>recruitmentYear()?'future':'role',{recruitmentFocus:f.id});
}
function rfAction(fn,...args){return trainingSafe(fn+'('+args.map(a=>JSON.stringify(a)).join(',')+')');}
function rfName(f){return typeof f.slot==='string'&&Object.hasOwn(RECRUIT_PLAN_ROWS,f.slot)?RECRUIT_PLAN_ROWS[f.slot][0]+' · '+f.profile:f.profile;}
function rfButton(label,fn,args=[],cls='rd-outline'){
 return `<button type="button" class="${cls}" onclick="${rfAction(fn,...args)}">${trainingSafe(label)}</button>`;
}
function rfAssessment(f,c,affairs=hubAffairRows()){
 const p=findPlayerAnywhere(c.id);
 const deal=affairs.find(x=>samePlayerId(x.d.playerId,c.id)&&['pending','counter','active'].includes(x.status));
 if(deal)return {p,label:hubDealStatus(deal),detail:deal.d.dueDate?'Besked '+calText(deal.d.dueDate):deal.type,deal};
 if(!p)return {label:'Inte längre tillgänglig',detail:'Spelaren finns inte på den aktiva marknaden.'};
 if(isOwnPlayer(p))return {p,label:'I din trupp',detail:'Följ upp spelarens roll i laget.'};
 if(p.futureContract?.buyer===managerClub())return {p,label:'Klar till nästa säsong',detail:'Framtida avtal är registrerat.'};
 const job=scoutingOffice()?.jobs.find(j=>j.club===f.club&&j.status==='active'&&j.players.some(id=>samePlayerId(id,c.id)));
 if(scoutPending(p.id))return {p,label:'Scouting pågår',detail:job?.next?'Nästa observation '+calText(job.next):'Se uppdragen i Scoutkontoret.',job};
 if(recruitAhlAvailable(p)&&playerAssessment(p).known)return {p,label:'AHL · låneväg',detail:'Granska rapport eller lånevillkor via NHL-klubben.',known:true};
 const step=hubCandidateStep(p),known=playerAssessment(p).known;
 return {p,label:step.title.replace(/^\d+\. /,''),detail:step.text,known};
}
function rfGoCandidate(id){
 const f=rfActive(),p=findPlayerAnywhere(id);if(!f||!p||!f.candidates.some(c=>samePlayerId(c.id,id)))return false;
 if(isOwnPlayer(p)){selectPlayer(p.id);return true;}
 recruitHub.player=p.id;recruitHub.reportFocus={id:f.id,playerId:p.id,club:f.club};hubPanel('report');return true;
}
function rfScout(id){
 const f=rfActive(),p=findPlayerAnywhere(id);if(!f||!p||!f.candidates.some(c=>samePlayerId(c.id,id)))return false;
 return scoutingDraft([p.id],{profile:f.profile,horizon:rfHorizon(f),focusId:f.id});
}
function rfScoutFromDesk(id){
 const p=findPlayerAnywhere(id);if(!p||isOwnPlayer(p))return false;
 const f=rfActive(),hub=recruitHub,search=hub.needSearch,report=hub.reportFocus,delivery=hub.reportDelivery;
 const inSearch=state.recruitment.tab==='search'&&search?.club===managerClub()&&search.focusId===f?.id;
 const inReport=hub.drawer==='player'&&(
  report?.club===managerClub()&&report.id===f?.id&&samePlayerId(report.playerId,id)||
  delivery?.club===managerClub()&&delivery.focusId===f?.id&&samePlayerId(delivery.playerId,id));
 if(state.page==='transfers'&&(inSearch||inReport)&&f?.candidates.some(c=>samePlayerId(c.id,id)))return rfScout(p.id);
 return scoutingDraft([p.id]);
}
function rfScoutContext(tab){
 const f=rfActive();if(!f||tab==='overview')return '';
 return `<div class="rf-context" aria-label="Aktivt rekryteringsfokus"><span>Fokus: <strong>${trainingSafe(rfName(f))}</strong> · ${seasonLabel(f.year)}</span>${rfButton('Tillbaka till fokus','rfOpen',[f.id],'rd-link')}</div>`;
}
function rfCandidateControl(p){
 const f=rfActive();if(!rfMatches(f,p)||isOwnPlayer(p))return '';
 const added=f.candidates.some(c=>samePlayerId(c.id,p.id));
 return added?`<small>Med i fokus: ${trainingSafe(f.profile)}</small>`:
 f.candidates.length>=RF_CAP?'<small>Fokuslistan är full (4 kandidater).</small>':rfButton('Lägg till i fokus','rfCandidate',[String(p.id)]);
}
function rfCompare(){
 const f=rfActive();if(!f)return '';
 const ps=f.candidates.map(c=>findPlayerAnywhere(c.id)).filter(Boolean);
 if(ps.length<2)return '<p>Lägg till minst två tillgängliga kandidater.</p>';
 const format=n=>n.toLocaleString('sv-SE',{maximumFractionDigits:1});
 return `<section class="rf-compare" aria-label="Jämförelse för aktivt fokus"><h2>${trainingSafe(f.profile)}</h2><p>Rapporterna jämför samma spelartyp. Överlappande intervall betyder att bedömningen ännu inte skiljer spelarna åt. ≈ = uppskattning.</p><div class="workspace-table" tabindex="0" role="region" aria-label="Jämförelsetabell"><table><thead><tr><th scope="col">Underlag</th>${ps.map(p=>`<th scope="col">${trainingSafe(p.name)}</th>`).join('')}</tr></thead><tbody>${[
 ['Klubb och position',p=>trainingSafe(getPlayerClub(p.id)+' · '+p.pos)],
 ['Bedömd rollpassning',p=>{const fit=playerAssessment(p).known&&recruitRoleAssessment(p,f.profile);return fit?format(fit.low)+'–'+format(fit.high)+' / 20':'Ej observerad';}],
 ['Matchning mot vår taktik',p=>{const t=scoutingTacticalProfile(p);return t?`${trainingSafe(t.style)} · ${t.fit.low}–${t.fit.high}/20`:'Ej observerad';}],
 ['Grundserie · poäng och istid',recruitPlanPublicStats],
 ['Scoutens beslutsunderlag',p=>trainingSafe(recruitPlanCandidateStatus(p,f))],
 ['Scouting',p=>trainingSafe(recruitmentKnowledge(p))],['Årslön',p=>scoutingMoneyRange(p)],['Övergång',p=>scoutingMoneyRange(p,'fee')],
 ['Spelarens intresse',p=>trainingSafe(scoutingCost(p).interest||'Obekräftat')],
 ['Konkurrens i kontaktbeskedet',p=>trainingSafe(recruitDeskContactCompetitionText(p))],
 ['Med puck',p=>recruitDecisionPhase(p,'with')],
 ['Utan puck',p=>recruitDecisionPhase(p,'without')],
 ['Tvåårsköp · beslutsunderlag',recruitDecisionTwoYears],
 ['Nästa beslut',p=>rfButton('Granska '+p.name,'rfGoCandidate',[String(p.id)],'rd-link')]
 ].map(([label,fn])=>`<tr><th scope="row">${label}</th>${ps.map(p=>`<td>${fn(p)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${recruitDecisionJuniors(f)}</section>`;
}
function rfBoard(){
 const f=rfActive(),rows=rfRows(),active=rows.filter(rfCurrent),archive=rows.filter(x=>!rfCurrent(x)).slice(-8).reverse();
 const priority=recruitmentPriorities(),p=priority[0],affairs=hubAffairRows();
 const profile=Object.fromEntries(Object.keys(RECRUIT_PROFILES).map(k=>[k,k]));
 const row=c=>{
  const x=rfAssessment(f,c,affairs),name=x.p?.name||c.name;
  return `<li><div><h3>${trainingSafe(name)}</h3><span>${trainingSafe(x.label)}</span><p>${trainingSafe(x.detail)}</p></div><div class="rf-row-actions">${x.deal?rfButton('Följ affären','officeOpenDeal',[x.deal.key]):x.job?rfButton('Följ uppdraget','deskNavigate',['transfers','missions']):x.p?rfButton('Öppna underlag','rfGoCandidate',[c.id]):''}${x.p&&!x.deal&&!x.job&&!isOwnPlayer(x.p)&&!x.p.futureContract&&!scoutPending(x.p.id)&&(!x.known||scoutReportAge(state.scoutReports[String(x.p.id)])>=60)&&!scoutingOffice()?.declined?.[c.id]?rfButton(x.known?'Uppdatera scouting':'Beställ scouting','rfScout',[c.id],'rd-link'):''}${rfButton('Ta bort','rfCandidate',[c.id,false],'rd-link')}</div></li>`;
 };
 return `<section class="rf-board" aria-label="Rekryteringsfokus"><header><span class="rd-eyebrow">SPORTKONTORET</span><h2>Sök efter en viss roll</h2><p>Samla kandidater och scoutuppdrag för en position du vill förstärka.</p></header>
 <details class="rf-new" ${recruitHub.focusFormOpen?'open':''} ontoggle="if(this.isConnected)recruitHub.focusFormOpen=this.open"><summary>Skapa en kandidatlista för en roll</summary><form class="rf-form" onsubmit="event.preventDefault();rfNew(this.elements.profile.value,this.elements.horizon.value)"><label>Spelartyp<select name="profile">${recruitOptions(profile,p?.name)}</select></label><label>När behövs förstärkningen?<select name="horizon">${recruitOptions(RF_HORIZONS,p?.futureNeed&&!p?.need?'next':'now')}</select></label><button class="btn" type="submit">Starta fokus</button></form></details>
 ${p?`<p class="rf-need"><strong>Stabens första prioritet: ${trainingSafe(p.label||p.name)}.</strong> ${p.need?'Se först vilka som kan komma tillbaka eller täcka luckan.':p.futureNeed?'Truppen har en lucka i kontrakten inför nästa säsong.':'Undersök kvalitet och rollpassning innan du går ut på marknaden.'} ${rfButton('Se truppplaneringen','deskNavigate',['transfers','needs'],'rd-link')}</p>`:''}
 ${active.length?`<nav class="rf-tabs" aria-label="Öppna rekryteringsfokus">${active.map(x=>`<button type="button" aria-pressed="${x===f}" onclick="${rfAction('rfOpen',x.id)}">${trainingSafe(rfName(x))} · ${seasonLabel(x.year)}</button>`).join('')}</nav>`:''}
 ${f?`<section class="rf-active" aria-label="Aktivt fokus"><header><div><h2>${trainingSafe(rfName(f))} · ${seasonLabel(f.year)}</h2><p>${f.candidates.length}/${RF_CAP} kandidater · ${RF_HORIZONS[rfHorizon(f)]}</p></div><div class="rf-row-actions">${rfButton('Hitta kandidater','rfSearch',[f.id])}${centerBuildFocusLink(f)}<button type="button" class="rd-link" onclick="recruitmentOpen('focusCompare')" ${f.candidates.map(c=>findPlayerAnywhere(c.id)).filter(Boolean).length<2?'disabled':''}>Jämför fokusets kandidater</button></div></header>
 ${recruitPlanMarketForm(f)}${recruitDeskMarketView(f)}
 ${f.candidates.length?`<ul class="rf-people">${f.candidates.map(row).join('')}</ul>`:'<p>Fokuslistan är tom. Välj en spelare i söklistan och lägg till i fokus.</p>'}
 <details><summary>Avsluta fokus?</summary><p>Scoutrapporter, uppdrag och bud finns kvar.</p>${rfButton('Avsluta fokus','rfClose',[f.id],'rd-link')}</details></section>`:''}
 ${archive.length?`<details class="rf-archive"><summary>Avslutade och äldre fokus</summary><ul>${archive.map(x=>`<li><strong>${trainingSafe(rfName(x))} · ${seasonLabel(x.year)}</strong><small> ${x.candidates.map(c=>trainingSafe(findPlayerAnywhere(c.id)?.name||c.name)).join(', ')||'Inga kandidater'}</small></li>`).join('')}</ul></details>`:''}</section>`;
}
