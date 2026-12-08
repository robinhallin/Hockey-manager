"use strict";
// Observed squad fit and preparation, built on the existing lineup, calendar and scouting.
const COACH_BLUEPRINT_AREAS={
  pressure:{label:'Forecheck',keys:['skating','workRate','checking','stamina'],session:'tactics',profile:'Checkingforward',note:'Stör uppspelet tidigt. Kräver fart och ork för att hålla ihop pressen.'},
  build:{label:'Uppspel',keys:['passing','puckControl','vision','decisions'],session:'skills',profile:'Spelfördelare',note:'Spela er ur press med första passet och tydliga passningsvägar.'},
  transition:{label:'Omställning',keys:['acceleration','skating','passing','puckControl'],session:'skills',profile:'Spelfördelare',note:'Utnyttja ytan direkt efter puckvinst, utan att rusa ifrån understödet.'},
  defend:{label:'Försvar i mitten',keys:['positioning','decisions','discipline','checking'],session:'tactics',profile:'Defensiv back',note:'Skydda ytan framför målet och tvinga avsluten utåt.'}
};
const COACH_PREP_DRILLS={
  skills:{label:'Med puck · teknik och avslut',intensity:'light'},
  tactics:{label:'Utan puck · positionering och samspel',intensity:'light'},
  powerplay:{label:'Special teams · powerplay',intensity:'light'},
  penaltykill:{label:'Special teams · boxplay',intensity:'light'}
};
const coachBlueprintUI={similar:null,notice:''};
function coachBlueprintSpatialPlan(){
 const live=state.live;
 if(globalThis.IceCareer?.active(live))return live.icePilot.snapshot.teams[live.icePilot.ownSide].plan;
 return globalThis.IceCareer?.plannedCoach(matchBriefFixture())?.plan||null;
}
function coachBlueprintArea(spatial=coachBlueprintSpatialPlan()){
 if(spatial)return ({balanced:'build',press:'pressure',counter:'transition',protect:'defend'})[spatial]||'build';
 const p=state.tacticalPlan||{};
 return ['defense','defensive'].includes(state.tactic)?'defend':p.attackStyle==='pressure'?'pressure':p.attackStyle==='counter'?'transition':p.forecheck==='aggressive'?'pressure':'build';
}
function coachBlueprintRead(){
 const list=managerRoster(),byId=new Map(list.map(p=>[String(p.id),p])),used=new Set();
 const slots=[['forwards',12],['defense',6]].flatMap(([type,count])=>Array.from({length:count},(_,index)=>{
  const id=state.lines?.[type]?.[index],p=byId.get(String(id));
  if(!p||used.has(String(id))||p.pos==='MV')return {type,index,p:null,ready:false};
  used.add(String(id));
  return {type,index,p,ready:medicalAvailable(p)};
 }));
 const available=slots.filter(s=>s.ready),group=available.map(s=>s.p),spatial=coachBlueprintSpatialPlan();
 const mean=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
 const areas=Object.entries(COACH_BLUEPRINT_AREAS).map(([id,a])=>{
  const rows=available.flatMap(s=>{
   const values=a.keys.map(k=>s.p.attributes?.[k]);
   if(values.some(v=>!Number.isFinite(v)))return [];
   return [{...s,score:mean(values),fit:positionFit(s.p,lineupRole(s.type,s.index))}];
  });
  return {id,...a,count:rows.length,score:mean(rows.map(x=>x.score)),placements:rows.filter(x=>x.fit<.9).length};
 });
 return {areas,ready:available.length,missing:slots.filter(s=>!s.p).length,unavailable:slots.filter(s=>s.p&&!s.ready).length,
  energy:mean(group.map(p=>readinessCeiling(p.fatigue||0))),familiarity:currentTrainingFamiliarity(),focus:coachBlueprintArea(spatial),spatial};
}
function coachPrepFixture(){
 if(!state.calendar||!state.training||!['regular','playoffs','preseason'].includes(state.season?.phase))return null;
 const f=matchBriefFixture(),today=state.calendar.date;
 if(state.season.phase==='preseason'&&f?.kind!=='Träningsmatch')return null;
 return f&&calGap(today,f.date)>=0&&calGap(today,f.date)<=7?f:null;
}
function coachPrepSlots(f=coachPrepFixture()){
 if(!f||state.live&&!state.live.finished||!managerEmployed()||state.training.lockedRound===state.round)return [];
 const t=state.training,c=state.calendar,manual=c.plans||{};
 const fixtures=calendarFixtures(),days=calGap(c.date,f.date),available=[];
 for(let i=days-1;i>=0;i--){
  const date=calAdd(c.date,i);
  if(i>=t.plan.length-t.day||c.completedMatchDate===date||t.history?.some(x=>x.date===date)||fixtures.some(g=>g.date===date))continue;
  const session=calendarSession(date);
  if(manual[date]||['recovery','matchprep'].includes(session.type))continue;
  available.push({date,current:session.type});
 }
 return available.reverse().slice(-3);
}
function coachPrepBook(date,type,fixtureKey){
 const f=coachPrepFixture(),slot=coachPrepSlots(f).find(x=>x.date===date);
 if(!f||matchBriefKey(f)!==fixtureKey||!slot||!Object.hasOwn(COACH_PREP_DRILLS,type))return false;
 const c=state.calendar,t=state.training,i=t.day+calGap(c.date,date),before=t.plan[i];
 const next={type,intensity:COACH_PREP_DRILLS[type].intensity};
 c.plans??={};c.plans[date]=next;t.plan[i]={...next};
 if(!save({normalize:false})){delete c.plans[date];t.plan[i]=before;coachBlueprintUI.fixture=fixtureKey;coachBlueprintUI.notice='Passet kunde inte sparas. Det förra passet behålls.';render();return false;}
 coachBlueprintUI.fixture=fixtureKey;coachBlueprintUI.notice=TRAINING_SESSIONS[type].name+' sparat '+calText(date)+'.';
 render();
 document.getElementById('hm-coach-prep-status')?.focus?.({preventScroll:true});
 return true;
}
function coachMatchBlueprintOpen(){
 deskNavigate('tactics');tacticsTab('blueprint');deskBrowserBefore();
 document.getElementById('tw-tab-blueprint')?.focus?.({preventScroll:true});
}
function coachPrepView(f=coachPrepFixture()){
 if(!f)return '<p>Ingen bekräftad match inom sju dagar.</p>';
 const c=state.calendar,key=matchBriefKey(f),slots=coachPrepSlots(f),suggested=COACH_BLUEPRINT_AREAS[coachBlueprintArea()].session;
 const done=state.training.history.filter(x=>x.date>=calAdd(c.date,-7)&&x.date<f.date&&Object.hasOwn(COACH_PREP_DRILLS,x.type)).slice(0,3);
 const planned=Object.entries(c.plans||{}).filter(([date,s])=>date>=c.date&&date<f.date&&COACH_PREP_DRILLS[s.type]);
 return `<section class="hm-coach-card" aria-label="Träningspass inför nästa match"><span class="desk-kicker">NÄSTA MATCH</span><h2>${trainingSafe(f.opponent)}</h2><p>${calText(f.date)} · ${trainingSafe(f.venue||f.kind||'Match')}</p><h3>Förberedelser på is</h3><p>Välj ett lätt pass på en ledig träningsdag. Redan bokade pass, återhämtning och ordinarie matchförberedelser ligger kvar.</p><p><strong>Förslag utifrån spelsättet:</strong> ${TRAINING_SESSIONS[suggested].name}.</p>
 ${slots.map(({date,current})=>`<form onsubmit="event.preventDefault();coachPrepBook('${date}',this.elements.drill.value,${trainingSafe(JSON.stringify(key))})"><div><strong>${calText(date)}</strong><small>Nu: ${TRAINING_SESSIONS[current]?.name||'Träning'}</small></div><label><span>Välj pass</span><select name="drill">${Object.entries(COACH_PREP_DRILLS).map(([id,d])=>`<option value="${id}" ${suggested===id?'selected':''}>${d.label}</option>`).join('')}</select></label><button type="submit" class="btn secondary">Planera</button></form>`).join('')||'<p>Inga lediga pass att ersätta inför den här matchen.</p>'}
 <p id="hm-coach-prep-status" tabindex="-1" role="status">${coachBlueprintUI.fixture===key?trainingSafe(coachBlueprintUI.notice):''}</p>
 ${planned.length?`<p><strong>I kalendern:</strong> ${planned.map(([date,s])=>`${calText(date)} · ${TRAINING_SESSIONS[s.type].name}`).join(' / ')}</p>`:''}
 ${done.length?`<p><strong>Genomfört senaste veckan:</strong> ${done.map(x=>`${TRAINING_SESSIONS[x.type].name} (${x.trained} deltog)`).join(' · ')}</p>`:''}
 ${deskLink('Öppna kalendern',{page:'calendar'})}</section>`;
}
function coachBlueprintView(){
 const x=coachBlueprintRead(),lead=x.areas.find(a=>a.id===x.focus),next=coachPrepFixture();
 return `<section class="hm-coach-board" aria-label="Matchplanens genomförbarhet"><header><span class="desk-kicker">TRUPP · SPELSÄTT · TRÄNING</span><h2>Har vi laget för matchplanen?</h2><p>Jämför dina kedjor, välj träningen inför nästa match och hitta spelartyperna som saknas.</p></header>
 <div class="hm-coach-metrics"><article><small>Spelklara utespelare i kedjorna</small><strong>${x.ready}/18</strong><span>${x.missing} lediga · ${x.unavailable} ej tillgängliga</span></article><article><small>Beräknad startenergi</small><strong>${x.energy==null?'–':Math.round(x.energy)+' %'}</strong><span>Genomsnitt bland tillgängliga</span></article><article><small>Tränad matchplansvana</small><strong>${Math.round(x.familiarity)}/100</strong><span>Från lagets träningshistorik</span></article></div>
 <div class="hm-coach-columns"><section class="hm-coach-card" aria-label="Jämför spelidéer"><span class="desk-kicker">TRUPPUNDERLAG</span><h2>${lead.label} är i fokus</h2>${x.spatial?`<p><strong>Svensk 2D · ${trainingSafe(NewIce.tactics[x.spatial].label)}</strong></p>`:''}<p>Stabens attributunderlag för uttagna, spelklara utespelare. Inte vinstchans eller ett nytt matchbetyg. Energi och positionsvana visas separat.</p><div class="hm-coach-styles">${x.areas.map(a=>`<article data-focus="${a.id===x.focus}"><header><h3>${a.label}</h3><strong>${a.score==null?'–':a.score.toLocaleString('sv-SE',{maximumFractionDigits:1})+'/20'}</strong></header><p>${a.note}</p><small>${a.count}/18 bedömda · ${a.placements} utanför van position</small><button type="button" class="desk-link" onclick="hubNeed('${a.profile}','role')">Sök ${a.profile.toLocaleLowerCase('sv-SE')} →</button></article>`).join('')}</div></section>
 ${coachPrepView(next)}</div></section>`;
}
function coachSimilarGroup(p){return p.pos==='MV'?'MV':p.pos==='B'?'B':'F';}
function coachSimilarFor(player){
 if(!player)return [];
 const reference=playerAssessment(player);
 if(!reference.known)return [];
 const group=coachSimilarGroup(player),role=reference.roles[0]?.name;
 const weights=PLAYER_ROLES[role],keys=Object.keys(weights||{}).filter(k=>Number.isFinite(reference.estimated[k])&&weights[k]>0);
 if(!keys.length)return [];
 const seen=new Set(),results=[];
 for(const raw of getTransferMarketPlayers()){
  const id=String(raw.id);if(seen.has(id)||samePlayerId(raw.id,player.id)||coachSimilarGroup(raw)!==group||!state.scoutReports?.[id]?.snapshot)continue;
  seen.add(id);
  const a=playerAssessment(raw);
  if(!a.known||keys.some(k=>!Number.isFinite(a.estimated[k])))continue;
  const distance=keys.reduce((sum,k)=>sum+weights[k]*Math.abs(a.estimated[k]-reference.estimated[k]),0)/keys.reduce((sum,k)=>sum+weights[k],0);
  results.push({p:raw,distance,familiarity:a.familiarity,role:a.roles[0]?.name});
 }
 return results.sort((a,b)=>a.distance-b.distance||b.familiarity-a.familiarity||a.p.name.localeCompare(b.p.name,'sv')).slice(0,5);
}
function coachSimilarToggle(id){
 coachBlueprintUI.similar=samePlayerId(coachBlueprintUI.similar,id)?null:id;render();
 document.getElementById('hm-similar-toggle')?.focus?.({preventScroll:true});
}
function coachSimilarView(p){
 if(!p)return '';
 const known=playerAssessment(p).known,open=samePlayerId(coachBlueprintUI.similar,p.id);
 if(!known)return '';
 const rows=open?coachSimilarFor(p):[];
 return `<section class="hm-coach-card hm-similar" aria-label="Liknande spelare"><button type="button" id="hm-similar-toggle" class="btn secondary" aria-expanded="${open}" aria-controls="hm-similar-results" onclick="coachSimilarToggle(${trainingSafe(JSON.stringify(p.id))})">Hitta liknande spelare</button><div id="hm-similar-results" ${open?'':'hidden'}>${open?`<p>Jämför bedömda rollegenskaper inom samma positionsgrupp. Bara spelare med scoutunderlag visas. Likhet betyder inte att spelaren är till salu.</p>${rows.length?`<ul>${rows.map(({p:q,role})=>`<li><div><strong>${trainingSafe(q.name)}</strong><small>${trainingSafe(q.team||'Kontraktslös')} · ${trainingSafe(role||q.pos)}</small></div><button type="button" class="desk-link" onclick="deskOpenPlayer(${trainingSafe(JSON.stringify(q.id))},true)">Öppna bedömning →</button></li>`).join('')}</ul>`:'<p>Inga observerade alternativ i samma positionsgrupp än. Beställ scouting för att jämföra fler.</p>'}`:''}</div></section>`;
}
function coachSeasonPulseRead(){
 const today=state.calendar.date,phase=state.season.phase,league=leagueOf(),club=managerClub();
 const all=calendarFixtures(),order=(a,b)=>a.date.localeCompare(b.date);
 const latest=all.filter(f=>f.played&&f.date<=today).sort((a,b)=>order(b,a))[0]||null;
 const next=all.filter(f=>!f.played&&f.date>=today&&(phase!=='preseason'||f.kind==='Träningsmatch')).sort(order)[0]||null;
 const ordered=leagueTable(league),index=ordered.findIndex(t=>t.name===club),own=ordered[index];
 const cutoff=['SHL','HA'].includes(league)&&phase==='regular'&&own?.gp>0&&ordered.length>=11
  ?{rank:index+1,points:own.pts,margin:index<10?own.pts-ordered[10].pts:own.pts-ordered[9].pts}:null;
 const due=Object.values(state.recruitment?.deals||[]).filter(d=>d.status==='pending'&&d.dueDate>=today);
 return {phase,club,latest,next:phase==='review'?null:next,cutoff,place:own?.gp?index+1:null,
  upcomingDeals:due.length,tradeDate:`${state.season.year+1}-02-15`,tradeOpen:calendarWindowOpen()};
}
function coachSeasonPulseView(){
 if(!state.calendar||!state.season)return '';
 const p=coachSeasonPulseRead(),phase={preseason:'Försäsong',regular:'Grundserie',playoffs:'Slutspel',review:'Säsongsavslut'}[p.phase]||'Säsong';
 const margin=p.cutoff?.margin;
 const place=p.place?'Plats '+p.place:'Ingen spelad grundserie ännu';
 const line=margin===undefined?place:
  place+' · '+(margin===0?'Samma poäng som lag på plats '+(p.cutoff.rank<=10?11:10):margin>0?margin+' poäng ned till plats 11':Math.abs(margin)+' poäng upp till plats 10');
 return `<details class="hm-coach-card hm-season-pulse" aria-label="Säsongspuls"><summary><strong>Säsongspuls</strong><small> · ${trainingSafe(phase)}${p.next?' · Nästa: '+trainingSafe(p.next.opponent):''}</small></summary><span class="desk-kicker">${trainingSafe(p.club)} · ${seasonLabel()}</span><div class="hm-coach-metrics">
 <article><small>Senast</small><h3>${p.latest?trainingSafe(p.latest.result+' mot '+p.latest.opponent):'Ingen färdig match'}</h3><span>${p.latest?calText(p.latest.date):'Resultat visas efter slutsignal.'}</span>${deskLink('Se matcherna',{page:'schedule'})}</article>
 <article><small>Just nu</small><h3>${phase} · ${trainingSafe(leagueName())}</h3><span>${line}</span>${deskLink('Öppna tabellen',{page:'table'})}</article>
 <article><small>Nästa</small><h3>${p.next?trainingSafe(p.next.opponent):'Ingen match schemalagd'}</h3><span>${p.next?calText(p.next.date)+' · '+trainingSafe(p.next.venue||p.next.kind):'Följ kalendern och säsongens beslut.'}</span>${deskLink('Öppna kalendern',{page:'calendar'})}</article>
 </div><p>${p.tradeOpen?'Värvningsfönstret stänger '+calText(p.tradeDate):'Stängt för omedelbara värvningar'} · ${p.upcomingDeals} pågående bud med kommande besked. ${deskLink('Bud & avtal',{page:'transfers',tab:'deals'})}</p></details>`;
}
function coachArenaIntro(f,venue){
 const capacity=clubArena(venue.home)?.capacity;
 const series=state.season.series?.find(s=>!s.winner&&[s.high,s.low].includes(venue.home)&&[s.high,s.low].includes(venue.away));
 const confirmed=series&&f?.kind!=='Träningsmatch';
 const context=confirmed?(SEASON_STAGES[series.stage]||'Slutspelsserie')+' · '+series.high+' '+series.winsHigh+'–'+series.winsLow+' '+series.low:f?.kind==='Träningsmatch'?'Försäsong · testa formationer':'Matchdag · '+leagueName(venue.home);
 return `<div class="hm-arena-intro"><div class="hm-arena-crests" aria-hidden="true">${clubCrest(venue.home,'small')}${clubCrest(venue.away,'small')}</div><div><strong>${trainingSafe(context)}</strong>${Number.isFinite(capacity)?`<small>Arenakapacitet: ${capacity.toLocaleString('sv-SE')} platser</small>`:''}</div></div>`;
}
