"use strict";

// First end-to-end squad-building slot. The plan never changes the real lineup or sends an offer.
const CENTER_BUILD_SLOT=7,CENTER_BUILD_ROLE='Defensiv center',CENTER_BUILD_MATCHES=10;
function centerBuildRows(){return (state.recruitment?.centerBuilds||[]).filter(x=>x.club===managerClub());}
function centerBuildFind(year){return centerBuildRows().find(x=>x.year===Number(year));}
function centerBuildCovers(year,start,years){
 return Number.isInteger(start)&&Number.isInteger(years)&&years>0&&year>=start&&year<start+years;
}
function centerBuildArrival(plan){
 const a=plan?.arrival;if(!a)return null;
 if(Number.isInteger(a.season))return centerBuildCovers(plan.year,a.season,a.years)?a:null;
 // Only reinterpret legacy plans when an exact registration and its recorded
 // signed term agree on the player, buyer and date. Preserve any match history.
 if(plan.games?.length)return a;
 const registration=state.recruitment.history?.find(h=>h.date===a.date&&h.buyer===plan.club&&samePlayerId(h.playerId,plan.playerId));
 const review=scoutingOffice()?.reviews?.find(v=>v.date===a.date&&v.club===plan.club&&samePlayerId(v.id,plan.playerId));
 if(Number.isInteger(registration?.year)&&Number.isInteger(review?.years)&&review.years>0&&!centerBuildCovers(plan.year,registration.year,review.years))return null;
 return a;
}
function centerBuildFuture(p,year){
 const f=p?.futureContract;
 return f?.buyer===managerClub()&&centerBuildCovers(year,f.joinYear,f.years)?f:null;
}
function centerBuildFocus(year){return rfRows().find(f=>f.year===year&&f.profile===CENTER_BUILD_ROLE&&rfCurrent(f));}
function centerBuildYears(){
 const now=recruitmentYear();
 return [...new Set([now,now+1,...centerBuildRows().filter(x=>centerBuildArrival(x)).map(x=>x.year)])].sort((a,b)=>a-b);
}
function centerBuildEditable(year){return [recruitmentYear(),recruitmentYear()+1].includes(year)&&managerCanPlay()&&!loanLocked()&&!centerBuildArrival(centerBuildFind(year));}
function centerBuildRemember(year){(state.recruitment.centerBuildYears??={})[managerClub()]=year;}
function centerBuildSetYear(value){
 const year=Number(value);if(!centerBuildYears().includes(year))return false;
 centerBuildRemember(year);queueInterfaceSave();render();document.getElementById('center-build-year')?.focus?.({preventScroll:true});return true;
}
function centerBuildOpenFocus(year){
 if(!centerBuildEditable(year))return false;
 centerBuildRemember(year);return rfNew(CENTER_BUILD_ROLE,year===recruitmentYear()?'now':'next');
}
function centerBuildBack(year){
 centerBuildRemember(Number(year));deskNavigate('transfers','needs');
 document.getElementById('center-build')?.scrollIntoView?.({block:'start'});return true;
}
function centerBuildSave(year,id){
 year=Number(year);
 if(!centerBuildEditable(year))return false;
 const r=state.recruitment,existing=centerBuildFind(year),focus=centerBuildFocus(year);
 const p=id&&findPlayerAnywhere(id);
 if(id&&(!p||isOwnPlayer(p)||p.pos!=='C'||!focus?.candidates.some(c=>samePlayerId(c.id,id))))return false;
 if(existing&&centerBuildFuture(findPlayerAnywhere(existing.playerId),year)&&!samePlayerId(existing.playerId,id))return false;
 r.centerBuilds=(r.centerBuilds||[]).filter(x=>x!==existing);
 if(p){
  const old=centerBuildIncumbent(year);
  const baseline=old?{name:old.p.name,fit:centerBuildAssessment(old.p),status:old.status,salary:old.salary??old.p.salary,secured:old.secured??null}:null;
  r.centerBuilds.push({year,club:managerClub(),playerId:String(p.id),name:p.name,focusId:focus.id,created:state.calendar.date,baseline});
 }
 centerBuildRemember(year);save();render();return true;
}
function centerBuildIncumbent(year){
 const id=scoutingOffice()?.lineupPlans?.[year]?.['forwards:7']??state.lines?.forwards?.[CENTER_BUILD_SLOT];
 if(!id)return null;
 if(year===recruitmentYear()){
  const p=managerRoster().find(p=>samePlayerId(p.id,id));return p?{p,status:'I din trupp den här säsongen'}:null;
 }
 if(year===recruitmentYear()+1)return squadNextSeason().rows.find(row=>samePlayerId(row.p.id,id))||null;
 return null;
}
function centerBuildAssessment(p){
 if(!p||!playerAssessment(p).known)return 'Ej observerad';
 const fit=recruitRoleAssessment(p,CENTER_BUILD_ROLE);
 return fit?`${fit.low}–${fit.high} / 20`:'Inte bedömd för rollen';
}
function centerBuildScout(year){
 const f=centerBuildFocus(year),plan=centerBuildFind(year),p=plan&&findPlayerAnywhere(plan.playerId);
 if(!f||!p||isOwnPlayer(p)||scoutPending(p.id)||!f.candidates.some(c=>samePlayerId(c.id,p.id)))return false;
 rfOpen(f.id);rfScout(p.id);return true;
}
function centerBuildReport(year){
 const row=centerBuildFind(year),p=row&&findPlayerAnywhere(row.playerId);
 if(!p||isOwnPlayer(p)||p.pos!=='C')return false;
 const f=centerBuildFocus(year);if(f&&f.candidates.some(c=>samePlayerId(c.id,p.id))){deskNavigate('transfers','needs',true,{recruitmentFocus:f.id});recruitHub.reportFocus={id:f.id,playerId:p.id,club:f.club};}
 recruitHub.player=p.id;hubPanel('report');return true;
}
function centerBuildTactics(){
 deskNavigate('lines');lineupWorkspace='even';lineupUI.line=2;lineupPickSlot('forwards',CENTER_BUILD_SLOT);deskBrowserBefore();return true;
}
function centerBuildBoxplaySpots(p){
 return ['pk1','pk2'].flatMap(key=>(state.specialTeams?.[key]||[]).flatMap((id,index)=>samePlayerId(id,p.id)?[{key,index}]:[]));
}
function centerBuildBoxplay(year){
 const plan=centerBuildFind(year),p=plan&&managerRoster().find(q=>samePlayerId(q.id,plan.playerId));
 if(!centerBuildArrival(plan)||!p||Number(year)!==recruitmentYear())return false;
 const place=centerBuildBoxplaySpots(p)[0]||{key:'pk1',index:2};
 deskNavigate('specialTeams');specialSelect(place.key,place.index);deskBrowserBefore();return true;
}
function centerBuildUsageActions(year,p){
 if(!p||!isOwnPlayer(p)||year!==recruitmentYear())return '';
 const spots=centerBuildBoxplaySpots(p);
 const inSlot=samePlayerId(state.lines?.forwards?.[CENTER_BUILD_SLOT],p.id);
 return `<div class="cb-actions"><p>Uttagning nu: ${inSlot?'center i tredjekedjan':'inte uttagen som tredjecenter'} · ${spots.length?spots.map(x=>'BP'+x.key.slice(-1)).join(' och '):'inte uttagen i boxplay'}.</p>${rfButton('Granska centerplatsen i Taktik','centerBuildTactics',[],'rd-outline')}${rfButton('Granska boxplay i Taktik','centerBuildBoxplay',[year],'rd-outline')}</div>`;
}
function centerBuildOnArrival(p,salary,years,season){
 for(const x of centerBuildRows())if(samePlayerId(x.playerId,p.id)&&!centerBuildArrival(x)&&centerBuildCovers(x.year,season,years)){
  x.arrival={date:state.calendar.date,salary,years,season};x.games=[];
 }
}
function centerBuildRecord(s){
 if(!s||s.friendly||s.partial||s.abandoned)return;
 for(const x of centerBuildRows()){
  const arrival=centerBuildArrival(x);
  if(!arrival||s.club!==x.club||s.year!==x.year||s.date<arrival.date||!Array.isArray(x.games)||x.games.length>=CENTER_BUILD_MATCHES||x.games.some(g=>g.id===s.id))continue;
  const p=s.players.find(r=>samePlayerId(r.id,x.playerId)&&r.seconds>0);
  if(!p)continue;
  x.games.push({id:s.id,opponent:s.opponent,date:s.date,seconds:p.seconds,goals:p.goals||0,assists:p.assists||0,c3:s.centerUsageVersion?p.centerC3Seconds||0:null,pk:s.centerUsageVersion||Number.isFinite(p.centerPkSeconds)?p.centerPkSeconds||0:null,result:{own:s.own,against:s.against,home:s.home,stage:s.stage}});
  if(x.games.length===CENTER_BUILD_MATCHES)centerBuildReviewReady(x);
 }
}
function centerBuildInternalOptions(year,excluded=[]){
 const current=recruitmentYear();
 if(year!==current&&year!==current+1)return [];
 const rows=year===current?managerRoster().map(p=>({p,salary:p.salary,status:'I din trupp'})):squadNextSeason().rows.filter(row=>row.secured);
 return rows.filter(row=>row.p.pos==='C'&&!excluded.some(id=>samePlayerId(id,row.p.id)))
  .map(row=>({...row,fit:playerAssessment(row.p).known?recruitRoleAssessment(row.p,CENTER_BUILD_ROLE):null}))
  .sort((a,b)=>(b.fit?.low??-1)-(a.fit?.low??-1)||a.p.name.localeCompare(b.p.name,'sv')).slice(0,3);
}
function centerBuildInternalView(year,p,incumbent){
 if(year<recruitmentYear())return '';
 const alternatives=centerBuildInternalOptions(year,[p?.id,incumbent?.p.id].filter(id=>id!=null));
 const horizon=year===recruitmentYear()?'Spelare i din trupp':'Endast spelare med avtal för säsongen';
 return `<details class="cb-alternatives"><summary>Jämför med egna alternativ</summary><p>${horizon}. Rollpassningen visas som intervall. Överlappande intervall räcker inte för att rangordna två spelare säkert.</p>${alternatives.length?`<ul>${alternatives.map(row=>`<li>${playerReference(row.p.id,row.p.name)} · ${centerBuildAssessment(row.p)} · ${careerMoney(row.salary)}/år · ${trainingSafe(row.status)}</li>`).join('')}</ul>`:'<p>Inga ytterligare centrar med den här säsongens förutsättningar.</p>'}</details>`;
}
function centerBuildReviewReady(x){
 const rows=x.games,total=rows.reduce((n,g)=>n+g.seconds,0),points=rows.reduce((n,g)=>n+g.goals+g.assists,0);
 managerMessage(`center-review:${x.club}:${x.year}:${x.playerId}`,`Truppbygget: ${x.name} har spelat tio matcher`,
  `${seasonLabel(x.year)} · ${analysisTime(total/rows.length)} min/match · ${points} poäng. Läs hur han har använts i tredjekedjan och boxplay.`,
  'Matchanalytiker',{centerReview:{club:x.club,year:x.year,playerId:x.playerId}});
}
function centerBuildOpenReview(link){
 if(!link||link.club!==managerClub())return false;
 const x=centerBuildFind(link.year);
 if(!x||!samePlayerId(x.playerId,link.playerId)||(x.games?.length||0)<CENTER_BUILD_MATCHES)return false;
 return centerBuildBack(x.year);
}
function centerBuildMatchList(x){
 const matches=new Map((state.analysis?.matches||[]).filter(m=>m.club===x.club).map(m=>[m.id,m]));
 const time=(value)=>Number.isFinite(value)?analysisTime(value):'saknas';
 return `<details class="cb-match-evidence"><summary>Visa matcherna bakom siffrorna</summary><ol>${x.games.map(g=>{
  const m=matches.get(g.id),result=g.result||m;
  const score=result&&Number.isFinite(result.own)&&Number.isFinite(result.against)?` · ${result.own}–${result.against} (${result.own>result.against?'V':result.own<result.against?'F':'O'})`:'';
  const venue=typeof result?.home==='boolean'?(result.home?'Hemma':'Borta'):null;
  return `<li><strong>${trainingSafe(g.opponent)}${score}</strong><small>${calText(g.date)}${venue?' · '+venue:''}${result?.stage?' · '+trainingSafe(result.stage):''}</small><p>Istid ${time(g.seconds)} · C3 ${time(g.c3)} · BP ${time(g.pk)} · ${g.goals} mål + ${g.assists} assist</p>${m?`<button type="button" class="rd-link" data-center-match="${trainingSafe(g.id)}" onclick="${rfAction('matchesOpenReport',g.id,'center-build')}">Öppna matchanalys</button>`:'<small>Matchanalysen finns inte längre i arkivet.</small>'}</li>`;
 }).join('')}</ol></details>`;
}
function centerBuildFormatFit(p){
 return `<strong>${trainingSafe(p.name)}</strong><small>Rollpassning: ${centerBuildAssessment(p)}</small>`;
}
function centerBuildEvidence(x){
 const rows=x.games||[],sum=key=>rows.reduce((n,r)=>n+(r[key]||0),0),known=rows.filter(g=>g.c3!==null),pkKnown=rows.filter(g=>g.pk!==null),pk=rows.filter(g=>g.pk>0).length;
 const ended=x.year<recruitmentYear();
 return `<div class="cb-evidence"><h3>På isen · ${rows.length}/${CENTER_BUILD_MATCHES} spelade tävlingsmatcher</h3>${rows.length?`<p>${analysisTime(sum('seconds')/rows.length)} min/match · ${sum('goals')} mål och ${sum('assists')} assist.</p><p>${known.length?`${analysisTime(sum('c3'))} på centerplats i tredjekedjan i spel 5 mot 5${known.length<rows.length?' (underlag från '+known.length+' matcher)':''}.`:'Centerplatsen saknar mätunderlag i de här matcherna.'} ${pkKnown.length?`${analysisTime(sum('pk'))} i boxplay (${pk} matcher med BP-istid${pkKnown.length<rows.length?', underlag från '+pkKnown.length+' matcher':''}).`:'BP-istid saknar mätunderlag.'}</p>`:ended?'<p>Ingen tävlingsmatch med istid registrerades för den här planen.</p>':'<p>Följs från första tävlingsmatchen med istid under planens säsong. Träningsmatcher räknas inte.</p>'}
 ${ended&&rows.length<CENTER_BUILD_MATCHES?'<p>Säsongen är avslutad. Inga fler matcher räknas till den här planen.</p>':''}
 ${rows.length?centerBuildMatchList(x):''}
 ${rows.length===CENTER_BUILD_MATCHES?'<p>De första tio är klara. Bedöm roll och användning innan du drar slutsatser av poängen.</p>':''}</div>`;
}
function centerBuildPanel(){
 const years=centerBuildYears(),chosen=state.recruitment?.centerBuildYears?.[managerClub()],year=years.includes(chosen)?chosen:recruitmentYear()+1,plan=centerBuildFind(year),focus=centerBuildFocus(year),editable=centerBuildEditable(year);
 const incumbent=centerBuildIncumbent(year),p=plan&&findPlayerAnywhere(plan.playerId),arrival=centerBuildArrival(plan),future=centerBuildFuture(p,year);
 const options={'':'Ingen planerad kandidat'};
 for(const c of focus?.candidates||[]){const candidate=findPlayerAnywhere(c.id);if(candidate?.pos==='C'&&!isOwnPlayer(candidate))options[c.id]=candidate.name;}
 if(plan&&!Object.hasOwn(options,plan.playerId))options[plan.playerId]=plan.name;
 return `<section class="sc-card center-build" id="center-build" aria-label="Truppbygget"><header><div><span class="sc-label">TRUPPBYGGET</span><h2>Tredjekedjan · center</h2><p>Planera en defensiv center och följ hur han faktiskt används. Planen ändrar inte laguttagningen eller lägger något bud.</p></div><div><label for="center-build-year">Säsong</label><select id="center-build-year" onchange="centerBuildSetYear(this.value)">${recruitOptions(Object.fromEntries(years.map(y=>[y,seasonLabel(y)])),year)}</select></div></header>
 <div class="cb-columns"><div><h3>${plan?'Utgångsläge när planen sparades':year===recruitmentYear()?'Nuvarande center':'Vem har vi till platsen?'}</h3>${plan?.baseline?`<strong>${trainingSafe(plan.baseline.name)}</strong><small>Rollpassning: ${trainingSafe(plan.baseline.fit)}</small><small>${trainingSafe(plan.baseline.status)} · ${careerMoney(plan.baseline.salary)}/år</small>`:!plan&&incumbent?`${centerBuildFormatFit(incumbent.p)}<small>${trainingSafe(incumbent.status)} · ${careerMoney(incumbent.salary??incumbent.p.salary)}/år</small>${incumbent.secured===false&&year>recruitmentYear()?'<small>Platsen är inte säkrad med det här avtalet.</small>':''}`:'<p>Ingen spelare är inplanerad eller tillgänglig som jämförelse.</p>'}</div>
 <div><h3>Planerad kandidat</h3>${p?`${centerBuildFormatFit(p)}<small>${arrival?`Anslöt ${calText(arrival.date)} · ${careerMoney(arrival.salary)}/år`:future?`Klar för ${seasonLabel(future.joinYear)} · ${careerMoney(future.salary)}/år`:isOwnPlayer(p)?year>recruitmentYear()&&(p.contractYears<=year-recruitmentYear()||p.futureContract)?'I din trupp nu. Avtalet täcker inte den här säsongen.':'I din trupp. Ingen registrerad värvning för den här planen.':`Bedömd årslön: ${scoutingMoneyRange(p)}/år · övergång: ${scoutingMoneyRange(p,'fee')}`}</small>`:plan?`<p>${trainingSafe(plan.name)} är inte längre tillgänglig i spelardatabasen.</p>`:'<p>Ingen kandidat är vald till platsen.</p>'}</div></div>
 ${editable?`<div class="cb-actions">${rfButton(focus?'Öppna centerfokus':'Starta centerfokus','centerBuildOpenFocus',[year],'rd-outline')}${focus?`<form onsubmit="event.preventDefault();centerBuildSave(${year},this.elements.candidate.value)"><div><label for="center-build-candidate">Kandidat från centerfokus</label><select id="center-build-candidate" name="candidate">${recruitOptions(options,plan?.playerId||'')}</select></div><button class="rd-outline" type="submit" ${Object.keys(options).length<2||future?'disabled':''}>Spara kandidat i lagplanen</button></form>`:''}${p&&!isOwnPlayer(p)&&focus?.candidates.some(c=>samePlayerId(c.id,p.id))&&!scoutPending(p.id)&&!playerAssessment(p).known?rfButton('Beställ scouting för centerplatsen','centerBuildScout',[year],'rd-outline'):''}${p&&!isOwnPlayer(p)?rfButton('Öppna spelarunderlag','centerBuildReport',[year],'rd-link'):''}</div>`:''}
 ${centerBuildInternalView(year,p,incumbent)}
 ${arrival?`${centerBuildUsageActions(year,p)}${centerBuildEvidence(plan)}`:''}</section>`;
}
function centerBuildFocusLink(f){
 if(f.profile!==CENTER_BUILD_ROLE)return '';
 return rfButton('Till tredjekedjans lagplan','centerBuildBack',[f.year],'rd-link');
}
