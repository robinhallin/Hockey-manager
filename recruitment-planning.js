"use strict";

// The planning horizon is a contract snapshot, not an automatic selection or offer.
const RECRUIT_PLAN_ROWS={
 F1:['Förstacenter','Spelfördelande center','C',0],F2:['Andracenter','Spelfördelande center','C',1],
 F3:['Tredjecenter','Defensiv center','C',2],MV1:['Förstemålvakt','Målvakt','MV',0],
 MV2:['Reservmålvakt','Målvakt','MV',1],BO:['Offensiv back','Powerplayback','B',0],
 BD:['Defensiv back','Defensiv back','B',0],G:['Målskytt på kanten','Målskytt','W',0]
};
const RECRUIT_PLAN_MARKETS={ALL:'Alla tillgängliga marknader',FIN:'Finland',HA:'Hockeyallsvenskan',SHL:'SHL',SUI:'Schweiz',GER:'Tyskland'};
function recruitPlanContract(row,year,club=managerClub()){
 const p=row.p,now=recruitmentYear(),f=p.futureContract;
 if(year===now)return managerRoster().some(q=>samePlayerId(q.id,p.id));
 const loan=playerLoan(p);
 if(loan&&loan.owner!==club&&!f)return false;
 if(f){
  const starts=f.joinYear;
  if(!Number.isInteger(starts)||starts<=now)return false;
  if(year>=starts)return f.buyer===club&&Number.isInteger(f.years)&&year<starts+f.years;
 }
 return (loan?.owner===club||isOwnPlayer(p))&&Number(p.contractYears)>year-now;
}
function recruitPlanDepth(){
 const scenarios=[0,1,2].map(n=>recruitmentYear()+n);
 const source=squadNextSeason().rows;
 return scenarios.map(year=>{
  const rows=source.filter(row=>recruitPlanContract(row,year)).map(row=>row.p);
  const position=(p,key)=>key==='W'?['F','VF','HF'].includes(p.pos):p.pos===key;
  const value=(p,profile)=>recruitRoleValue(p,profile,!isOwnPlayer(p));
  const centers=rows.filter(p=>position(p,'C')).sort((a,b)=>value(b,'Spelfördelande center')-value(a,'Spelfördelande center'));
  return {year,lines:Object.fromEntries(Object.entries(RECRUIT_PLAN_ROWS).map(([id,[label,profile,pos,rank]])=>{
   const pool=pos==='C'?centers:rows.filter(p=>position(p,pos)).sort((a,b)=>value(b,profile)-value(a,profile));
   return [id,{label,profile,player:pool[rank]||null,count:pool.length}];
  }))};
 });
}
function recruitPlanStart(id,year){
 const role=Object.hasOwn(RECRUIT_PLAN_ROWS,id)&&RECRUIT_PLAN_ROWS[id];
 const horizon=['now','next','later'][Number(year)-recruitmentYear()];
 return role&&horizon?rfNew(role[1],horizon,id):false;
}
function recruitPlanView(){
 const columns=recruitPlanDepth();
 return `<section class="sc-card" aria-label="Truppplan tre säsonger"><h2>Truppplan · tre säsonger</h2><p>Avtalen avgör vilka platser som är täckta. Namnen är avtalade alternativ, inte en laguttagning. Ett pågående bud eller en junior utan senioravtal fyller ingen lucka.</p><div class="workspace-table" tabindex="0" role="region" aria-label="Avtal och truppplatser"><table><thead><tr><th scope="col">Truppplats</th>${columns.map(c=>`<th scope="col">${seasonLabel(c.year)}</th>`).join('')}</tr></thead><tbody>${Object.keys(RECRUIT_PLAN_ROWS).map(id=>`<tr><th scope="row">${columns[0].lines[id].label}</th>${columns.map(c=>{const row=c.lines[id],p=row.player;return `<td>${p?trainingSafe(p.name):'<strong>Lucka</strong>'}<br>${!p||id==='F1'?rfButton('Sök '+row.label.toLowerCase(),'recruitPlanStart',[id,c.year],'rd-link'):''}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div><p>Offensiv och defensiv back är rollalternativ; samma spelare kan passa i båda rollerna.</p></section>`;
}
function recruitPlanMarketMatch(p,market){
 return market==='ALL'||(['HA','SHL'].includes(market)?scoutingLeague(p)===market:scoutingRegion(p)===market);
}
function recruitPlanMarketDraft(id,market,maxSalary){
 const f=rfRows().find(row=>row.id===Number(id)&&rfCurrent(row));
 const limit=Number(maxSalary),staff=scoutingStaff().find(s=>!scoutingBusy(s));
 if(!f||rfActive()?.id!==f.id||!managerCanPlay()||loanLocked()||!Object.hasOwn(RECRUIT_PLAN_MARKETS,market)||!Number.isInteger(limit)||limit<10000||!staff)return false;
 const used=f.candidates.length,available=RF_CAP-used;if(available<=0){recruitMessage('Fokuset har fyra kandidater. Ta bort en innan du kartlägger fler.');return false;}
 const picks=getTransferMarketPlayers().filter(p=>rfMatches(f,p)&&recruitPlanMarketMatch(p,market)&&!isOwnPlayer(p)&&!p.futureContract&&!scoutPending(p.id)&&!scoutingOffice()?.declined?.[p.id]&&!f.candidates.some(c=>samePlayerId(c.id,p.id))&&scoutingCost(p).low<=limit)
  .sort((a,b)=>recruitRoleValue(b,f.profile)-recruitRoleValue(a,f.profile)||String(a.id).localeCompare(String(b.id))).slice(0,Math.min(3,available));
 if(!picks.length){recruitMessage('Inga nya kandidater i urvalet. Prova en annan marknad eller löneram.');return false;}
 scoutDesk.draft={players:picks.map(p=>p.id),method:'screen',person:scoutingPerson(staff),profile:f.profile,horizon:rfHorizon(f),focusId:f.id,marketScreen:{market,maxSalary:limit}};
 deskNavigate('transfers','missions');
 return true;
}
function recruitPlanMarketForm(f){
 const budget=managerRecruitmentBudget(),room=rfHorizon(f)==='now'?budget.wageRoom:budget.futureRoom;
 const value=Math.max(10000,Math.floor(Math.min(3300000,room)/10000)*10000);
 return `<details class="sc-card"><summary>Kartlägg en marknad för fokuset</summary><form class="sc-fields" aria-label="Marknadsuppdrag för aktivt fokus" onsubmit="event.preventDefault();recruitPlanMarketDraft(${f.id},this.elements.market.value,this.elements.salary.value)"><label>Marknad<select name="market" aria-label="Marknad">${recruitOptions(RECRUIT_PLAN_MARKETS,'FIN')}</select></label><label>Högsta tänkta årslön (kr)<input type="number" name="salary" min="10000" step="10000" value="${value}" required></label><p>Granska namn, ansvarig scout, datum och kostnad innan du startar. Okända spelare väljs med uppskattningar, inte dolda betyg.</p><button class="rd-outline">Granska scoutuppdrag</button></form></details>`;
}
function recruitPlanAcceptDraft(draft,officeIds){
 if(!draft.marketScreen)return null;
 const f=rfActive(),ps=officeIds.map(findPlayerAnywhere),{market,maxSalary}=draft.marketScreen;
 if(!f||f.id!==draft.focusId||f.profile!==draft.profile||rfHorizon(f)!==draft.horizon||!Object.hasOwn(RECRUIT_PLAN_MARKETS,market)||!Number.isInteger(maxSalary)||maxSalary<10000||
   f.candidates.length+ps.length>RF_CAP||ps.some(p=>!rfMatches(f,p)||p.futureContract||!recruitPlanMarketMatch(p,market)||scoutingCost(p).low>maxSalary||f.candidates.some(c=>samePlayerId(c.id,p.id))))return false;
 return {f,ps};
}
function recruitPlanPublicStats(p){
 const rows=Object.values(state.leagueStatistics?.rows||{}).filter(r=>r.stage==='regular'&&samePlayerId(r.id,p.id)&&r.games>0);
 if(!rows.length)return 'Inga registrerade grundseriematcher';
 return rows.map(r=>{
  const points=r.goals+r.assists,per60=r.seconds>=3600&&!r.partial?new Intl.NumberFormat('sv-SE',{maximumFractionDigits:2}).format(3600*points/r.seconds):null;
  return trainingSafe(`${r.league} · ${r.club}: ${r.games} M, ${points} P${per60==null?' · otillräcklig istid för P/60':' · '+per60+' P/60'}`);
 }).join('<br>');
}
function recruitPlanCandidateStatus(p,f){
 const a=playerAssessment(p),j=scoutingOffice()?.jobs.find(x=>x.focusId===f.id&&x.marketScreen&&x.players.some(id=>samePlayerId(p.id,id)));
 if(!a.known||scoutPending(p.id))return 'Utreds eller saknar observation';
 if(!j)return 'Rapport finns · inga sparade marknadskrav';
 const cost=scoutingCost(p),limit=j.marketScreen.maxSalary;
 return cost.low>limit?'Över löneramen':cost.high>limit?'Nära · löneintervallet korsar gränsen':'Löneunderlaget ryms i ramen';
}
