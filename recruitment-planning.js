"use strict";

// The planning horizon is a contract snapshot, not an automatic selection or offer.
const RECRUIT_PLAN_ROWS={
 F1:['Förstacenter','Spelfördelande center','C',0],F2:['Andracenter','Spelfördelande center','C',1],
 F3:['Tredjecenter','Defensiv center','C',2],MV1:['Förstemålvakt','Målvakt','MV',0],
 MV2:['Reservmålvakt','Målvakt','MV',1],BO:['Offensiv back','Powerplayback','B',0],
 BD:['Defensiv back','Defensiv back','B',0],G:['Målskytt på kanten','Målskytt','W',0]
};
const RECRUIT_PLAN_MARKETS={ALL:'Alla tillgängliga marknader',FIN:'Finland',HA:'Hockeyallsvenskan',SHL:'SHL',SUI:'Schweiz',GER:'Tyskland',AHL:'AHL · registrerade spelare'};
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
 if(market==='AHL')return recruitAhlAvailable(findPlayerAnywhere(p.id));
 return market==='ALL'||(['HA','SHL'].includes(market)?scoutingLeague(p)===market:scoutingRegion(p)===market);
}
const RECRUIT_SCREEN_PRIORITIES={standard:'Normal',high:'Hög',ongoing:'Löpande'};
function recruitScreenQuote(ids,method,person,screen){
 const q=scoutingQuote(ids,method,person);if(!q||screen?.priority!=='high')return q;
 const interval=Math.max(7,q.interval-2);
 return {...q,interval,days:interval*q.m.steps,fee:Math.ceil(q.fee*1.25)};
}
function recruitScreenAttrs(profile){
 return RECRUIT_PROFILES[profile]?.positions.includes('MV')?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES;
}
function recruitScreenSettings(f,market,maxSalary,settings={}){
 const limit=Number(maxSalary),minAge=Number(settings.minAge??18),maxAge=Number(settings.maxAge??45);
 const attribute=settings.attribute||'',minimum=Number(settings.minimum??10),priority=settings.priority||'standard',budget=Number(settings.budget||0);
 if(!Object.hasOwn(RECRUIT_PLAN_MARKETS,market)||!Number.isInteger(limit)||limit<10000||!Number.isInteger(minAge)||!Number.isInteger(maxAge)||minAge<18||maxAge>45||minAge>maxAge||
  !Object.hasOwn(RECRUIT_SCREEN_PRIORITIES,priority)||attribute&&(!Object.hasOwn(recruitScreenAttrs(f.profile),attribute)||!Number.isInteger(minimum)||minimum<1||minimum>20)||
  !Number.isInteger(budget)||budget<0||budget>2000000||priority==='ongoing'&&budget<10000)return null;
 return {market,maxSalary:limit,minAge,maxAge,attribute,minimum,priority,budget:priority==='ongoing'?budget:0};
}
function recruitScreenFit(p,c){
 const a=playerAssessment(p),cost=scoutingCost(p);
 if(p.age<(c.minAge??18)||p.age>(c.maxAge??45))return {key:'miss',msg:'Utanför åldersspannet'};
 if(cost.low>c.maxSalary)return {key:'miss',msg:'Över löneramen'};
 if(!a.known)return {key:'unknown',msg:'Utreds · observation saknas'};
 let near=cost.high>c.maxSalary?'löneintervallet korsar gränsen':'';
 if(c.attribute){
  const n=a.estimated[c.attribute];
  if(!Number.isFinite(n))return {key:'unknown',msg:'Utreds · attributunderlag saknas'};
  const b=assessmentBounds(n,a.uncertainty);
  if(b.high<c.minimum)return {key:'miss',msg:'Attributkravet nås inte i rapporten'};
  if(b.low<c.minimum)near=near?near+' och attributet är osäkert':'attributintervallet korsar gränsen';
 }
 return near?{key:'near',msg:'Nära · '+near}:{key:'match',msg:'Matchar scoutuppdragets krav'};
}
function recruitScreenCandidates(f,c,limit,automatic=false){
 const rank={match:3,near:2,unknown:1};
 return recruitScreenPool(c.market).filter(p=>(!automatic||recruitStaffMarketAllowed(p))&&rfMatches(f,p)&&recruitPlanMarketMatch(p,c.market)&&!isOwnPlayer(p)&&!p.futureContract&&!scoutPending(p.id)&&!scoutingOffice()?.declined?.[p.id]&&!f.candidates.some(x=>samePlayerId(x.id,p.id)))
   .map(p=>({p,fit:recruitScreenFit(p,c)})).filter(x=>x.fit.key!=='miss')
   .sort((a,b)=>rank[b.fit.key]-rank[a.fit.key]||recruitRoleValue(b.p,f.profile)-recruitRoleValue(a.p,f.profile)||String(a.p.id).localeCompare(String(b.p.id)))
   .slice(0,limit).map(x=>x.p);
}
function recruitPlanMarketDraft(id,market,maxSalary,settings={}){
 const f=rfRows().find(row=>row.id===Number(id)&&rfCurrent(row));
 if(!f||rfActive()?.id!==f.id||!managerCanPlay()||loanLocked())return false;
 const c=recruitScreenSettings(f,market,maxSalary,settings);
 if(!c){recruitMessage('Kontrollera åldersspann, attribut, löneram och budget.');return false;}
 const available=RF_CAP-f.candidates.length;if(available<=0){recruitMessage('Fokuset har fyra kandidater. Ta bort en innan du kartlägger fler.');return false;}
 const picks=recruitScreenCandidates(f,c,Math.min(3,available));
 if(!picks.length){recruitMessage('Inga nya kandidater i urvalet. Prova en annan marknad eller andra krav.');return false;}
 const staff=recruitStaffPick(picks);if(!staff){recruitMessage('Ingen ledig scout kan ta uppdraget just nu.');return false;}
 scoutDesk.draft={players:picks.map(p=>p.id),method:'screen',person:scoutingPerson(staff),profile:f.profile,horizon:rfHorizon(f),focusId:f.id,marketScreen:c};
 deskNavigate('transfers','missions');
 return true;
}
function recruitPlanMarketForm(f){
 const budget=managerRecruitmentBudget(),room=rfHorizon(f)==='now'?budget.wageRoom:budget.futureRoom;
 const value=Math.max(10000,Math.floor(Math.min(3300000,room)/10000)*10000),c=f.marketCampaign,formArg='Object.fromEntries(new FormData(this))';
 return `<details class="sc-card" ${c?'open':''}><summary>Kartlägg en marknad för fokuset</summary>${c?`<p><strong>Löpande bevakning:</strong> ${trainingSafe(RECRUIT_PLAN_MARKETS[c.market])} · ${c.paused?'pausad':c.next?'nästa kontroll '+calText(c.next):'inväntar datum'} · ${scoutingCash(c.spent)} av ${scoutingCash(c.budget)} i extra scoutkostnad.</p>${rfButton(c.paused?'Återuppta bevakning':'Pausa fortsatta uppdrag','recruitScreenToggle',[f.id])}`:''}<form class="sc-fields" aria-label="Marknadsuppdrag för aktivt fokus" onsubmit="event.preventDefault();recruitPlanMarketDraft(${f.id},this.elements.market.value,this.elements.salary.value,${formArg})"><label>Marknad<select name="market" aria-label="Marknad">${recruitOptions(RECRUIT_PLAN_MARKETS,c?.market||'FIN')}</select></label><label>Högsta tänkta årslön (kr)<input type="number" name="salary" min="10000" step="10000" value="${c?.maxSalary||value}" required></label><label>Lägsta ålder<input type="number" name="minAge" min="18" max="45" value="${c?.minAge??18}" required></label><label>Högsta ålder<input type="number" name="maxAge" min="18" max="45" value="${c?.maxAge??45}" required></label><label>Attributkrav<select name="attribute" aria-label="Attributkrav">${recruitOptions({'':'Inget extra krav',...recruitScreenAttrs(f.profile)},c?.attribute||'')}</select></label><label>Minsta nivå (1–20)<input type="number" name="minimum" min="1" max="20" value="${c?.minimum??10}" required></label><label>Prioritet<select name="priority" aria-label="Prioritet">${recruitOptions(RECRUIT_SCREEN_PRIORITIES,'standard')}</select></label><label>Tak för fortsatta scoutuppdrag (kr)<input type="number" name="budget" min="0" max="2000000" step="10000" value="0" required></label><p>Granska namn, ansvarig scout, datum och kostnad innan du startar. Hög prioritet kortar res- och väntetiden där det går och kostar 25 % mer. Löpande kräver ett extra budgettak. Det tar fram högst en ny kandidat per kontroll, aldrig ett bud. Bevakningen väntar om fokuset är fullt.</p><button class="rd-outline">Granska scoutuppdrag</button></form></details>`;
}
function recruitPlanAcceptDraft(draft,officeIds,automatic=false){
 if(!draft.marketScreen)return null;
 const f=rfRows().find(row=>row.id===draft.focusId&&rfCurrent(row)),ps=officeIds.map(findPlayerAnywhere),screen=draft.marketScreen;
 const c=f&&recruitScreenSettings(f,screen.market,screen.maxSalary,screen);
 if(!f||!c||(!automatic&&rfActive()?.id!==f.id)||(automatic&&(f.marketCampaign!==draft.continuation||f.marketCampaign.paused))||f.profile!==draft.profile||rfHorizon(f)!==draft.horizon||
   f.candidates.length+ps.length>RF_CAP||ps.some(p=>!rfMatches(f,p)||p.futureContract||!recruitPlanMarketMatch(p,c.market)||recruitScreenFit(p,c).key==='miss'||f.candidates.some(x=>samePlayerId(x.id,p.id))))return false;
 return {f,ps,c};
}
function recruitScreenToggle(id){
 const f=rfRows().find(row=>row.id===Number(id)&&rfCurrent(row)),c=f?.marketCampaign;
 if(!c||!managerCanPlay()||loanLocked())return false;
 c.paused=!c.paused;if(!c.paused)c.next=calAdd(state.calendar.date,1);
 save();render();return true;
}
function recruitScreenReview(date){
 const rows=rfRows().filter(f=>rfCurrent(f)&&f.marketCampaign&&!f.marketCampaign.paused&&f.marketCampaign.next<=date).sort((a,b)=>a.marketCampaign.next.localeCompare(b.marketCampaign.next)||a.id-b.id);
 for(const f of rows){
  const c=f.marketCampaign;
  c.next=calAdd(date,14);
  if(!Number.isInteger(c.spent)||c.spent<0||c.spent>=c.budget||f.candidates.length>=RF_CAP||scoutingOffice().jobs.some(j=>j.focusId===f.id&&j.status==='active'))continue;
  const c2=recruitScreenSettings(f,c.market,c.maxSalary,c);if(!c2)continue;
  const p=recruitScreenCandidates(f,c2,1,true)[0],staff=p&&recruitStaffPick([p],'screen',true);if(!p||!staff)continue;
  const draft={players:[p.id],method:'screen',person:scoutingPerson(staff),profile:f.profile,horizon:rfHorizon(f),focusId:f.id,marketScreen:c2,continuation:c};
  const q=scoutingQuote(draft.players,draft.method,draft.person);
  if(q&&c.spent+q.fee<=c.budget&&scoutingStart(draft,true))c.spent+=q.fee;
 }
}
function recruitPlanPublicStats(p){
 const rows=[...Object.values(state.leagueStatistics?.rows||{}).filter(r=>r.stage==='regular'&&samePlayerId(r.id,p.id)&&r.games>0),...recruitAhlRows(p)];
 if(!rows.length)return 'Inga registrerade grundseriematcher';
 return rows.map(r=>{
  const points=r.goals+r.assists,per60=r.seconds>=3600&&!r.partial?new Intl.NumberFormat('sv-SE',{maximumFractionDigits:2}).format(3600*points/r.seconds):null;
  return trainingSafe(`${r.league} · ${r.club}: ${r.games} M, ${points} P${per60==null?' · otillräcklig istid för P/60':' · '+per60+' P/60'}`);
 }).join('<br>');
}
function recruitPlanCandidateStatus(p,f){
 const j=scoutingOffice()?.jobs.find(x=>x.focusId===f.id&&x.marketScreen&&x.players.some(id=>samePlayerId(p.id,id)));
 if(scoutPending(p.id))return 'Utreds · scoutuppdrag pågår';
 return !j?(playerAssessment(p).known?'Rapport finns · inga sparade marknadskrav':'Utreds · observation saknas'):recruitScreenFit(p,j.marketScreen).msg;
}
function recruitDecisionPhase(p,phase){
 if(p.pos==='MV')return 'Se målvaktsbedömningen';
 const a=playerAssessment(p);if(!a.known)return 'Ej observerad';
 const attack=phase==='with',plan=state.tacticalPlan||{};
 const weights=attack?(plan.attackStyle==='counter'?{skating:3,acceleration:3,passing:2,puckControl:2,decisions:2}:{passing:4,vision:3,puckControl:3,decisions:2}):
  (plan.forecheck==='aggressive'?{skating:3,acceleration:2,workRate:4,stamina:3,positioning:2}:{positioning:4,decisions:3,discipline:2,workRate:2});
 const relevant=Object.keys(weights);
 if(relevant.some(k=>!Number.isFinite(a.estimated[k])))return 'Otillräckligt scoutunderlag';
 const range=assessmentBounds(attributeWeighted(a.estimated,weights),a.uncertainty);
 return `${range.low}–${range.high}/20 · ${relevant.slice(0,2).map(k=>trainingSafe(SKATER_ATTRIBUTES[k]||k)).join(', ')}`;
}
function recruitDecisionTwoYears(p){
 if(recruitAhlAvailable(p))return 'AHL-lån prövas via NHL-klubben, inget tvåårsköp.';
 const c=scoutingContactKnown(p);
 if(!c||!Number.isFinite(c.fee)||!Number.isFinite(c.salary))return 'Kontaktbesked behövs för en fast jämförelse';
 const b=managerCommitmentPreview(p,c.fee,c.salary,2),terms=2>=c.minYears&&2<=c.maxYears;
 return `<strong>${careerMoney(b.total)}</strong> totalt · ${terms?'två år inom uppgivet intervall':'två år utanför spelarens uppgivna intervall'}<br><small>Kassa: ${careerMoney(b.cashAfter)} kvar · löneutrymme i år: ${careerMoney(b.wageAfter)}/år · nästa säsong: ${careerMoney(b.futureAfter)}/år. Räkneexempel för ett köp nu, inget avtal.</small>`;
}
function recruitDecisionJuniors(f){
 const options=managerJ20PathPlayers().filter(p=>rfMatches(f,p)&&!isOwnPlayer(p)&&!managerJ20PathLoan(p))
  .sort((a,b)=>recruitRoleValue(b,f.profile)-recruitRoleValue(a,f.profile)).slice(0,2);
 return `<div class="sc-card"><h3>Internt alternativ</h3><p>${options.length?options.map(p=>trainingSafe(p.name)+' ('+p.age+' år)').join(' · ')+' kan bedömas i samma roll. En värvning gör inte att juniorerna automatiskt flyttas.':'Inga tillgängliga junioralternativ i just den här spelartypen.'}</p>${rfButton('Granska egna juniorer','deskNavigate',['juniors'],'rd-link')}</div>`;
}
