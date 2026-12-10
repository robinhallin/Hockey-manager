"use strict";

// Club enquiries are expressions of availability, never reservations or bids.
const RECRUIT_DESK_KINDS={loan:'Lån',transfer:'Permanent',both:'Lån eller permanent'};
const RECRUIT_DEMAND_ROLES={goalie:'Målvakt',defense:'Back',center:'Center',forward:'Forward'};
function recruitDeskRequests(){
 const a=state.recruitment?.clubEnquiries;
 return Array.isArray(a)?a.filter(x=>x&&x.club===managerClub()&&Number.isInteger(x.id)&&Object.hasOwn(RECRUIT_DESK_KINDS,x.kind)&&Object.hasOwn(RECRUIT_PLAN_MARKETS,x.market)&&Array.isArray(x.replies)):[];
}
function recruitDeskRequest(focusId,kind,market){
 const f=rfActive(),r=state.recruitment;
 if(!f||f.id!==Number(focusId)||!managerCanPlay()||loanLocked()||!Object.hasOwn(RECRUIT_DESK_KINDS,kind)||(!Object.hasOwn(RECRUIT_PLAN_MARKETS,market)||market==='AHL'))return false;
 if(recruitDeskRequests().some(x=>x.focusId===f.id&&x.state==='pending')||recruitDeskRequests().filter(x=>x.state==='pending').length>=3)return false;
 const a=r.clubEnquiries??=[];
 const id=a.reduce((n,x)=>Math.max(n,Number.isInteger(x?.id)?x.id:0),0)+1;
 a.unshift({id,club:managerClub(),focusId:f.id,year:f.year,kind,market,created:state.calendar.date,due:calAdd(state.calendar.date,3),state:'pending',replies:[]});
 r.clubEnquiries=a.filter((x,i)=>i<24||x.state==='pending');save();render();return true;
}
function recruitDeskResponseKind(p,owner,kind){
 if(!p||!owner||owner===managerClub()||isOwnPlayer(p)||p.futureContract||playerLoan(p)||marketAvailability(p)==='keep')return null;
 if(kind!=='transfer'&&state.world?.membership?.[owner]&&loanCanLeave(p,owner)&&
    (p.loanListed||!p.transferListed&&p.age<=23))return 'loan';
 if(kind!=='loan'&&p.transferListed&&recruitCanSell(p,owner))return 'transfer';
 return null;
}
function recruitDeskCandidates(x,f){
 const used=new Set();
 return getTransferMarketPlayers().filter(p=>rfMatches(f,p)&&recruitPlanMarketMatch(p,x.market))
  .map(p=>{const owner=marketClub(p.id);return {p,owner,type:recruitDeskResponseKind(p,owner,x.kind)};})
  .filter(row=>row.type).sort((a,b)=>Number(b.p.loanListed||b.p.transferListed)-Number(a.p.loanListed||a.p.transferListed)||recruitRoleValue(b.p,f.profile)-recruitRoleValue(a.p,f.profile)||String(a.p.id).localeCompare(String(b.p.id))).filter(row=>{
    if(used.has(row.owner))return false;used.add(row.owner);return true;
  }).slice(0,4).map(({p,owner,type})=>({id:String(p.id),name:p.name,owner,type}));
}
function recruitDeskMarketDay(){
 for(const x of recruitDeskRequests().filter(q=>q.state==='pending'&&q.due<=state.calendar.date)){
  const f=rfRows().find(f=>f.id===x.focusId&&f.year===x.year&&rfCurrent(f));
  if(!f){x.state='closed';continue;}
  x.replies=recruitDeskCandidates(x,f);x.state='answered';x.answered=state.calendar.date;
  managerMessage(`club-enquiry:${x.club}:${x.id}`,'Svar på klubbförfrågan',`${rfName(f)} · ${seasonLabel(f.year)}: ${x.replies.length?x.replies.length+' förslag från klubbar':'inga aktuella förslag'}. Se Klubbar söker under Rekrytering. Inget bud har skickats.`,'Sportchefen',{link:'transfers'});
 }
}
function recruitDeskReplyAvailable(row,x){
 const p=findPlayerAnywhere(row.id);
 return p&&marketClub(p.id)===row.owner&&recruitDeskResponseKind(p,row.owner,x.kind)===row.type;
}
function recruitDeskOpenReply(requestId,playerId){
 const f=rfActive(),x=recruitDeskRequests().find(q=>q.id===Number(requestId)&&q.state==='answered'&&q.focusId===f?.id),row=x?.replies.find(q=>samePlayerId(q.id,playerId)),p=row&&findPlayerAnywhere(playerId);
 if(!p||!rfMatches(f,p)||marketClub(p.id)!==row.owner||recruitDeskResponseKind(p,row.owner,x.kind)!==row.type)return false;
 recruitHub.player=p.id;recruitHub.reportFocus={id:f.id,playerId:p.id,club:f.club};
 hubPanel('report');return true;
}
function recruitDeskClubNeeds(){
 const now=recruitmentYear();
 if(!calendarWindowOpen())return [];
 const league=leagueOf(),rows=[];
 for(const club of Object.keys(state.world?.membership||{})){
  if(club===managerClub()||!['SHL','HA'].includes(leagueOf(club)))continue;
  const need=aiSquadNeeds(club).find(n=>Object.hasOwn(RECRUIT_DEMAND_ROLES,n.role)&&n.missing>0&&!n.shortTerm);
  if(!need)continue;
  rows.push({club,role:need.role,need:need.missing,available:need.count,target:need.target,year:now,preferred:leagueOf(club)===league});
 }
 return rows.sort((a,b)=>Number(b.preferred)-Number(a.preferred)||b.need-a.need||a.club.localeCompare(b.club,'sv')).slice(0,8);
}
function recruitDeskLoanOptions(club,role){
 return managerRoster().filter(p=>aiRoleFits(p,role)&&loanCanLeave(p,managerClub())&&loanFit(p,club).interested)
  .sort((a,b)=>a.age-b.age||a.name.localeCompare(b.name,'sv')).slice(0,5);
}
function recruitDeskLoanRoute(club,role,id){
 const p=recruitDeskClubNeeds().some(n=>n.club===club&&n.role===role)&&recruitDeskLoanOptions(club,role).find(p=>samePlayerId(p.id,id));
 if(!p||loanLocked()||!managerCanPlay())return false;
 hubStartLoan(p.id);recruitHub.marketLoanPick={club:managerClub(),id:p.id,destination:club};render();return true;
}
function recruitDeskShowLoanNeeds(id){
 const f=rfActive();if(!f||f.id!==Number(id))return false;
 const visible=recruitHub.marketBoard?.club===f.club&&recruitHub.marketBoard.id===f.id;
 recruitHub.marketBoard=visible?null:{club:f.club,id:f.id};render();return true;
}
function recruitDeskMarketView(f){
 const rows=recruitDeskRequests().filter(x=>x.focusId===f.id).slice(0,4),visible=recruitHub.marketBoard?.club===f.club&&recruitHub.marketBoard.id===f.id,needs=visible?recruitDeskClubNeeds():[];
 return `<details class="sc-card" ${visible?'open':''}><summary>Klubbar söker & svarar</summary><p>Efterlys en spelartyp hos andra klubbar. Svar handlar om tillgänglighet, inte pris eller garanterad övergång. Köp och lån godkänns i befintliga förhandlingar.</p>
 <form class="sc-fields" aria-label="Sök via klubbar" onsubmit="event.preventDefault();recruitDeskRequest(${f.id},this.elements.kind.value,this.elements.market.value)"><label>Affärstyp<select name="kind" aria-label="Affärstyp">${recruitOptions(RECRUIT_DESK_KINDS,'both')}</select></label><label>Marknad<select name="market" aria-label="Klubbmarknad">${recruitOptions(Object.fromEntries(Object.entries(RECRUIT_PLAN_MARKETS).filter(([id])=>id!=='AHL')),'ALL')}</select></label><button class="rd-outline" ${rows.some(x=>x.state==='pending')?'disabled':''}>Skicka klubbförfrågan</button></form>
 ${rows.map(x=>`<section class="sc-card"><h3>${trainingSafe(RECRUIT_DESK_KINDS[x.kind])} · ${trainingSafe(RECRUIT_PLAN_MARKETS[x.market])}</h3>${x.state==='pending'?'<p>Svar tidigast '+calText(x.due)+'.</p>':x.replies.length?`<ul>${x.replies.map(r=>`<li>${trainingSafe(r.owner)} · ${trainingSafe(r.name)} · ${r.type==='loan'?'öppen för lån':'på transferlistan'} ${recruitDeskReplyAvailable(r,x)?rfButton('Granska '+r.name,'recruitDeskOpenReply',[x.id,r.id],'rd-link'):'<small>Inte längre tillgänglig</small>'}</li>`).join('')}</ul>`:'<p>Inga aktuella förslag.</p>'}</section>`).join('')}
 ${rfButton(visible?'Dölj aktuella lånebehov':'Visa aktuella lånebehov','recruitDeskShowLoanNeeds',[f.id])}
 ${visible?`<h3>Klubbar som kan behöva låna</h3><p>Behoven räknas från tillgängliga trupper och ändras över tid. Klubben och spelaren prövar ett eventuellt erbjudande. Löneutrymme frigörs först när lånet är klart.</p>
 ${needs.length?needs.map((n,i)=>{const ps=recruitDeskLoanOptions(n.club,n.role);return `<details><summary>${trainingSafe(n.club)} · ${RECRUIT_DEMAND_ROLES[n.role]} · ${n.available}/${n.target} spelklara</summary>${ps.length?`<form onsubmit="event.preventDefault();recruitDeskLoanRoute(${trainingSafe(JSON.stringify(n.club))},'${n.role}',this.elements.player.value)"><label for="rm-loan-${i}">Egen spelare</label><select id="rm-loan-${i}" name="player">${recruitOptions(Object.fromEntries(ps.map(p=>[String(p.id),p.name])),ps[0].id)}</select><button class="rd-outline">Granska lånevillkor</button></form>`:'<p>Ingen egen spelare är tillgänglig för den här klubben.</p>'}</details>`;}).join(''):'<p>Inga aktuella lånebehov i det här urvalet. Behov kan uppstå när trupper förändras.</p>'}`:''}</details>`;
}
function recruitDeskContactCompetition(p){
 const seller=marketClub(p.id);
 const offer=aiCompetitionFor(p,seller)||aiCompetitionFor(p,seller,'future');
 return offer?{club:offer.club,date:state.calendar.date}:null;
}
function recruitDeskContactCompetitionText(p){
 const c=scoutingContactKnown(p),r=c?.rivalNotice;
 if(!c)return 'Inget aktuellt kontaktbesked.';
 return r&&typeof r.club==='string'?`Konkurrerande bud från ${r.club} uppgavs ${calText(c.date)}. Läget kan ha ändrats sedan beskedet.`:'Inget konkurrerande bud uppgavs vid kontakten.';
}
