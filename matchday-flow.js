"use strict";

// Playback instructions are single-use UI state, not part of a saved career.
let matchdayWatch=null;
const MATCHDAY_STEPS=[['pregame','Förbered'],['running','Spela'],['intermission','Periodpaus'],['finished','Följ upp']];
function matchdayTimeline(phase){
 const current=['pregame','intermission','finished'].includes(phase)?phase:'running';
 return '<ol class="mdf-steps" aria-label="Matchdagen">'+MATCHDAY_STEPS.map(([key,label],i)=>'<li data-mdf-step="'+key+'"'+(current===key?' aria-current="step"':'')+'><span>'+String(i+1).padStart(2,'0')+'</span>'+label+'</li>').join('')+'</ol>';
}
function matchdayLineSummary(){
 const ids=state.lines?.forwards?.slice(0,3)||[],back=state.lines?.defense?.slice(0,2)||[];
 const names=slots=>slots.map(id=>playerById(id)?.name).filter(Boolean).map(trainingSafe).join(' · ')||'Inte vald';
 const selections=[['Förstakedjan',names(ids)],['Första backparet',names(back)],['Målvakt',names([state.lines?.goalie])]];
 return '<dl class="mdf-selections">'+selections.map(([key,value])=>'<div><dt>'+key+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
}
function matchdayPreview(){
 const fixture=matchBriefFixture(),v=matchVenue(),ready=fixture?.date===state.calendar.date;
 if(fixture&&fixture.kind==='Träningsmatch'){v.home=fixture.venue==='Borta'?fixture.opponent:managerClub();v.away=fixture.venue==='Borta'?managerClub():fixture.opponent;v.arena=clubArena(v.home)?.name||v.home;}
 const friendly=ready&&fixture.kind==='Träningsmatch'?state.calendar.friendlies.find(f=>!f.played&&f.club===managerClub()&&f.date===fixture.date&&f.opponent===fixture.opponent):null;
 const spatial=globalThis.IceCareer?.plannedCoach(fixture);
 const race=fixture?.kind==='Liga'?hmSeasonRaceRead():null;
 const enter=friendly?'calendarPlayFriendly('+Number(friendly.id)+')':'createMatch()';
 return '<section class="mdf-preview" aria-label="Matchförberedelser">'+matchdayTimeline('pregame')+
 '<header><div><span class="career-eyebrow">'+trainingSafe(fixture?.kind||'Nästa match')+'</span><h1>'+trainingSafe(v.home)+' <span>–</span> '+trainingSafe(v.away)+'</h1><p>'+trainingSafe(v.arena)+(fixture?' · '+trainingSafe(calText(fixture.date)):'')+'</p>'+coachArenaIntro(fixture,v)+'</div>'+
 (ready?'<button class="btn mdf-primary" onclick="matchDesk.notice=\'\';'+enter+'">Till matchen →</button>':'<button class="btn secondary" onclick="deskNavigate(\'calendar\')">Öppna kalendern →</button>')+
 '</header><div class="mdf-preview-grid"><section><div class="mdf-kicker">01 · LAGET</div><h2>Vilka börjar?</h2>'+matchdayLineSummary()+
 '<button class="btn secondary" onclick="deskNavigate(\'tactics\')">Ändra laguttagningen</button> <button class="btn secondary" onclick="deskNavigate(\'medical\')">Se tillgänglighet</button> <button class="btn secondary" onclick="coachMatchBlueprintOpen()">Bedöm matchplanen</button></section>'+
 '<section><div class="mdf-kicker">02 · MATCHPLANEN</div><h2>Så vill du spela</h2><p>'+(spatial?'Ny svensk 2D-motor · Välj spelsätt och byteslängd.':'Välj ett startpaket eller öppna lagorderna för att finjustera.')+'</p><div class="mdf-presets">'+matchdayPresetButtons(spatial)+'</div>'+(spatial?matchSpatialOrdersView(spatial,false):'<details '+(matchDesk.prepOrders?'open':'')+' ontoggle="matchDesk.prepOrders=this.open"><summary>Alla lagorder</summary>'+matchOrdersView(false)+'</details>')+'</section><section class="hm-arena-brief"><div class="mdf-kicker">03 · MOTSTÅNDET</div><h2>'+trainingSafe(fixture?.opponent|| (v.ownHome?v.away:v.home))+'</h2><p>Se motståndarens aktuella prestation och hitta ett läge att utnyttja innan nedsläpp.</p><button class="btn secondary" '+(fixture?.opponent?'':'disabled')+' onclick="matchArenaOpponent()">Öppna motståndsanalysen</button></section></div>'+(race&&race.next.date===fixture.date&&race.opponent===fixture.opponent?hmSeasonRaceView(race,true):'')+'</section>';
}
function matchArenaOpponent(){
 const opponent=matchBriefFixture()?.opponent;if(opponent)matchesOpponent(opponent);
}
function matchdayPresetButtons(profile=null){
 return Object.entries(MATCH_PLANS).map(([key,p])=>{
  const spatial=profile?.choices[key];
  const chosen=spatial?.active??(state.tactic===p.tactic&&['attackStyle','forecheck','tempo'].every(k=>state.tacticalPlan?.[k]===p[k]));
  return '<button id="match-plan-'+key+'" class="mc-choice" aria-pressed="'+chosen+'" onclick="matchPlan(\''+key+'\')"><b>'+p.label+'</b><small>'+(spatial?.note||p.note)+'</small></button>';
 }).join('');
}
function matchdayPeriodRows(report,last){
 if(!Array.isArray(report?.shots)||report.partial||report.abandoned||last<1)return [];
 const periodOf=s=>s.period??(Number.isFinite(s.time)?Math.min(4,1+Math.floor(s.time/1200)):null);
 return Array.from({length:Math.min(4,last)},(_,i)=>{
 const period=i+1,rows=report.shots.filter(s=>periodOf(s)===period);
 const pair=fn=>{const values=['own','opponent'].map(side=>rows.filter(s=>s.side===side&&fn(s)).length);return report.home===false?values.reverse():values;};
 return {period,goals:pair(s=>s.outcome==='goal'),shots:pair(analysisOnTarget),danger:pair(s=>s.dangerous)};
 });
}
function matchdaySavedPeriods(m){
 const rows=matchdayPeriodRows(m,m.overtime?4:3);if(!rows.length)return '';
 const [home,away]=m.home===false?[m.opponent,m.club]:[m.club,m.opponent];
 return '<section class="mw-panel mdf-report" aria-label="Period för period"><h2>Period för period</h2><p>'+trainingSafe(home)+' först · '+trainingSafe(away)+' därefter'+(m.shootout?' · Straffavgörandet ingår inte':'')+'</p><table><thead><tr><th>Period</th><th>Mål</th><th>Skott på mål</th><th>Farliga lägen</th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+(r.period===4?'Förlängning':'Period '+r.period)+'</th><td>'+r.goals.join('–')+'</td><td>'+r.shots.join('–')+'</td><td>'+r.danger.join('–')+'</td></tr>').join('')+'</tbody></table></section>';
}
function matchdayCoachDecisions(m){
 const events=m?.events||[],rows=events.filter(e=>e.coachPlan&&e.side==='own');
 const rival=events.filter(e=>e.aiCoach&&e.side==='opponent');
 const opponent=rival.length?`<section class="mw-panel mdf-report" aria-label="Motståndarens spelsättsbyten"><h2>Motståndarens spelsättsbyten</h2><p>${trainingSafe(m.opponent||'Motståndaren')}</p><table><thead><tr><th scope="col">Matchtid</th><th scope="col">Beslut</th></tr></thead><tbody>${rival.slice(-8).reverse().map(e=>`<tr><th scope="row">${e.period>3?'Förl.':'P'+trainingSafe(String(e.period))} · ${trainingSafe(e.clock||'')}</th><td>${trainingSafe(e.text||'')}</td></tr>`).join('')}</tbody></table>${rival.length>8?'<p>De åtta senaste besluten visas. Fler finns under Händelser.</p>':''}</section>`:'';
 if(!rows.length)return opponent;
 const short=(pair,reason)=>{
  if(Array.isArray(pair)&&pair.length===2&&pair.every(Number.isFinite))return pair.join(' – ');
  if(reason==='change')return 'Nytt spelsätt i intervallet';
  if(reason==='short')return 'För tidigt i matchen';
  if(reason==='ended')return 'Matchen tog slut';
  return 'Saknar underlag';
 };
 return `<section class="mw-panel mdf-report" aria-label="Dina spelsättsbyten"><h2>Dina spelsättsbyten</h2><p>Skott på mål för–emot under två minuters speltid på var sida. Skott i numerärt över- eller underläge ingår; jämförelsen bevisar inte vad som orsakade förändringen.</p><table><thead><tr><th scope="col">Beslut</th><th scope="col">Före</th><th scope="col">Efter</th></tr></thead><tbody>${rows.slice(-8).reverse().map(e=>{const p=e.evidence??{};return `<tr><th scope="row">P${trainingSafe(String(e.period))} · ${trainingSafe(e.clock||'')}<br>${trainingSafe(e.text||'')}</th><td>${short(p.before,p.beforeReason)}</td><td>${short(p.after,p.afterReason)}</td></tr>`;}).join('')}</tbody></table>${rows.length>8?'<p>De åtta senaste besluten visas. Fler finns under Händelser.</p>':''}</section>`+opponent;
}
function matchdayPeriodSummary(period){
 const data=state.live.analysis;
 const r=matchdayPeriodRows(data&&{...data,home:matchVenue().ownHome},period).at(-1);if(!r)return '';
 return '<section class="mdf-period" aria-label="Period '+period+' i siffror"><h3>Period '+period+' i siffror</h3><div>'+
 [['Mål',r.goals],['Skott på mål',r.shots],['Farliga lägen',r.danger]].map(([label,score])=>matchStatCard(label,score)).join('')+
 '</div><p>Hemmalaget visas först. Siffrorna gäller perioden, inte hela matchen.</p></section>';
}
function matchdayQuick(phase){
 const action=(tab,label,note)=>'<button type="button" class="mdf-route" onclick="matchTab(\''+tab+'\')"><b>'+label+'</b><small>'+note+'</small></button>';
 if(phase==='pregame')return '<details class="mdf-start" open><summary>Startuppställning</summary>'+matchdayLineSummary()+'</details><div class="mdf-quick">'+action('tactics','Matchplan',globalThis.IceCareer?.plannedCoach(matchBriefFixture())?'Spelsätt och byteslängd':'Press, tempo och risk')+action('changes','Startformation','Byt kedja eller målvakt')+'</div>';
 if(phase==='intermission'||phase==='paused')return (phase==='intermission'?matchdayPeriodSummary(state.live.period-1):'')+'<div class="mdf-quick">'+action('tactics','Ändra matchplan','Byt spelidé utan att starta om')+action('changes','Nästa byte','Välj kedja, ta timeout eller byt målvakt')+'</div>';
 if(phase==='finished')return '<div class="mdf-quick">'+action('report','Vad avgjorde?','Prestation, formationer och tränarbeslut')+action('players','Vem spelade?','Istid och insatser för båda lagen')+'</div>'+matchdayPeriodSummary(Math.min(3,state.live.period));
 if(phase==='running')return '<div class="mdf-quick">'+action('tactics','Pausa och coacha','Ändra taktiken')+action('changes','Pausa och byt','Välj vem som går in')+'</div>';
 return '';
}
const MATCHDAY_WATCH_NAMES={whistle:'Nästa avblåsning',period:'Nästa periodpaus'};
function matchdayActiveWatch(){return matchdayWatch?.match===state.live&&state.live.running?matchdayWatch:null;}
function matchdayWatchView(){
 if(!studioActive()||!['running','paused','intermission'].includes(matchCommandPhase()))return '';
 const watch=matchdayActiveWatch();
 return '<section class="mdf-watch" aria-label="Spela till"><h3>Spela till</h3><div>'+Object.entries(MATCHDAY_WATCH_NAMES).map(([key,label])=>'<button class="btn secondary" id="mdf-watch-'+key+'" type="button" aria-describedby="mdf-watch-hint" aria-pressed="'+(watch?.mode===key)+'" onclick="matchdayRunTo(\''+key+'\')">'+label+'</button>').join('')+'</div><p id="mdf-watch-hint" class="mdf-sr-only">'+(watch?'Spelar till '+MATCHDAY_WATCH_NAMES[watch.mode].toLowerCase()+'. Tryck på samma val för att avbryta bevakningen.':'Matchen pausar när händelsen verkligen inträffar. Du kan pausa tidigare.')+'</p></section>';
}
function matchdayCancelWatch(){matchdayWatch=null;}
function matchdayRunTo(mode){
 const m=state.live,phase=matchCommandPhase();
 if(!Object.hasOwn(MATCHDAY_WATCH_NAMES,mode)||!studioActive()||!['running','paused','intermission'].includes(phase))return;
 if(matchdayActiveWatch()?.mode===mode){matchdayCancelWatch();render();matchFocus('mdf-watch-'+mode);return;}
 const e=studioEngine();
 if(!m.running)startMatch();
 if(state.live!==m||!m.running)return;
 matchdayWatch={match:m,mode,seenPlay:e.stoppage<=0&&e.phase!=='faceoff'};
 render();matchFocus('mdf-watch-'+mode);
}
function matchdayWatchTick(e){
 const w=matchdayWatch,m=state.live;
 if(!w||w.match!==m)return false;
 if(!m.running||m.finished){matchdayCancelWatch();return false;}
 if(w.mode!=='whistle')return false;
 if(e.stoppage<=0){if(e.phase!=='faceoff')w.seenPlay=true;return false;}
 if(!w.seenPlay)return false;
 matchdayCancelWatch();m.running=false;m.pauseReason='Paus vid nästa avblåsning.';clearTimeout(matchTimer);
 return true;
}
function matchdayWatchPeriod(){
 const w=matchdayWatch;
 if(!w||w.match!==state.live)return false;
 matchdayCancelWatch();
 return true;
}

// Presentation preferences are per device; they do not change a career or the engine.
const MATCH_ARENA_LAYOUTS={bench:'Matchbänk',ice:'Bara isen',data:'Bred bänk'};
let matchArenaLayout='bench';
try{const saved=localStorage.getItem('hm.matchArena.layout');if(Object.hasOwn(MATCH_ARENA_LAYOUTS,saved))matchArenaLayout=saved;}catch{}
function matchArenaSetLayout(value){
 if(!Object.hasOwn(MATCH_ARENA_LAYOUTS,value))return;
 matchArenaLayout=value;
 try{localStorage.setItem('hm.matchArena.layout',value);}catch{}
 const arena=document.querySelector('.hm-arena');
 if(!arena)return;
 arena.dataset.layout=value;
 arena.querySelectorAll('[data-arena-layout]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.arenaLayout===value)));
 // Canvas backing stores and simulation are left intact while changing layout.
}
function matchArenaJump(target){
 const arena=document.querySelector('.hm-arena'),m=state.live;
 if(!arena||!m||arena.dataset?.arenaStage==='room'||!['ice','coach','events'].includes(target))return false;
 const spatial=Boolean(globalThis.IceCareer?.active(m));
 let anchor;
 if(target==='coach'&&m.finished&&matchArenaFinishReport())return true;
 if(target==='ice')anchor=document.getElementById(spatial?'ice-pilot-play':'match-play');
 else if(spatial){
  const panel=target==='coach'?'coach':'log';
  IceCareer.showPanel(panel,true);
  anchor=document.getElementById('ice-pilot-tab-'+panel);
 }else{
  const tab=target==='events'?'events':m.finished?'report':'tactics';
  matchTab(tab);anchor=document.getElementById('match-tab-'+tab);
 }
 if(!anchor)return false;
 anchor.focus({preventScroll:true});anchor.scrollIntoView({block:'nearest',inline:'nearest'});
 return true;
}
function matchArenaFinishReport(){
 const m=state.live,id=m?.analysis?.id;
 if(!m?.finished||id==null||!(state.analysis?.matches||[]).some(report=>report.id===id&&report.finished))return false;
 matchesOpenReport(id);return true;
}
function matchArenaMobileTools(available){
 if(!available)return '';
 const m=state.live,finished=Boolean(m.finished);
 return `<nav class="hm-arena-mobile-tools" aria-label="Snabbvägar under matchen">
 <button type="button" onclick="matchArenaJump('ice')">Till spelkontrollen</button>
 <button type="button" onclick="matchArenaJump('coach')">${finished?'Följ upp':'Coacha'}</button>
 <button type="button" onclick="matchArenaJump('events')">Händelser</button></nav>`;
}
function matchArenaView(html){
 const room=html.includes('id="cj-match-room"');
 const preview=!state.live;
 const isSpatial=Boolean(globalThis.IceCareer?.active(state.live));
 const panels=!room&&!preview;
 const toolbar=room?'':`<header class="hm-arena-bar"><button type="button" class="hm-arena-back" onclick="deskNavigate('home')">← Klubbhuset</button>
 <div class="hm-arena-title"><strong>Matchdag</strong><span>${preview?'Förberedelser':state.live.finished?'Efter slutsignalen':isSpatial?'Svensk 2D-motor':'Klassisk matchmotor'}</span></div>
 ${panels?`<div class="hm-arena-choices" role="group" data-hm-axis aria-label="Matchlayout">${Object.entries(MATCH_ARENA_LAYOUTS).map(([k,label])=>`<button type="button" data-arena-layout="${k}" aria-pressed="${matchArenaLayout===k}" onclick="matchArenaSetLayout('${k}')">${label}</button>`).join('')}</div>`:''}
 ${state.live?.finished&&state.live.analysis?.id!=null&&state.analysis?.matches?.some(r=>r.id===state.live.analysis.id&&r.finished)?'<button type="button" onclick="matchArenaFinishReport()">Öppna matchrapport</button>':''}${isSpatial?spatialCrowdControl():''}<button type="button" class="hm-arena-full" onclick="matchFullscreen()" title="Växla webbläsarens helskärmsläge">Helskärm</button></header>`;
 return `<div class="hm-arena" data-layout="${matchArenaLayout}" data-arena-stage="${room?'room':preview?'preview':isSpatial?'spatial':'classic'}">${toolbar}${matchArenaMobileTools(panels)}${html}</div>`;
}
