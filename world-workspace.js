"use strict";
// A home for the existing international simulation. No calendar or game data changes.
function worldOpenLeague(league){
 if(!['NHL','AHL'].includes(league))return;
 nasUI.league=league;nasUI.division='all';nasUI.club='all';nasUI.year='current';nasUI.tab='table';nasUI.game=null;
 nasOpen();
}
function worldWorkspaceView(){return worldDeskOverview();}

// A read-only view over the career's actual results and upcoming league matches.
function worldLeagueOptions(){return {...activeLeagueNames(),NHL:'NHL',AHL:'AHL'};}
function worldLeagueFollowing(){
 const list=worldWatchStore()?.leagues;
 return Array.isArray(list)?[...new Set(list.filter(id=>Object.hasOwn(worldLeagueOptions(),id)))]:[];
}
function worldLeagueSelected(){
 const chosen=worldWatchStore()?.league;
 return Object.hasOwn(worldLeagueOptions(),chosen)?chosen:worldLeagueFollowing()[0]||leagueOf();
}
function worldLeagueChoose(id){
 if(!Object.hasOwn(worldLeagueOptions(),id))return false;
 worldWatchStore(true).league=id;queueInterfaceSave();render();
 document.getElementById('world-league-select')?.focus?.({preventScroll:true});return true;
}
function worldLeagueToggle(id){
 if(!Object.hasOwn(worldLeagueOptions(),id))return false;
 const w=worldWatchStore(true),list=worldLeagueFollowing();
 const on=list.includes(id);w.league=id;w.leagues=on?list.filter(x=>x!==id):[...list,id];
 save();render();document.getElementById('world-league-follow')?.focus?.({preventScroll:true});return true;
}
function worldLeagueData(id){
 if(!Object.hasOwn(worldLeagueOptions(),id))return null;
 const north=id==='NHL'||id==='AHL',na=state.naLeagues?.season,l=north?na?.leagues[id]:null;
 const year=north?na?.year:state.season.year;
 const rows=north?(l?nasTable(l,id):[]):leagueTable(id);
 const ranked=rows.map((r,i)=>({name:r.club||r.name,rank:i+1,gp:r.gp,pts:r.pts}));
 const byClub=new Map(ranked.map(r=>[r.name,r]));
 const series=north?(l?.series||[]):followedWorldSeries(id);
 const bySeries=new Map(series.map(s=>[s.id,s]));
 const today=state.calendar.date;
 const games=(north?(l?.games||[]):followedWorldGames(id))
  .map(g=>({id:g.id||null,date:g.date||calRoundDate(g.round,year),home:g.home,away:g.away,played:g.played,
   h:north?g.hg:g.homeGoals,a:north?g.ag:g.awayGoals,overtime:g.overtime,shootout:g.shootout,series:bySeries.get(north?g.series:g.seriesId)}));
 const next=games.filter(g=>!g.played&&g.date>=today).sort((a,b)=>a.date.localeCompare(b.date));
 const upcoming=next[0]?next.filter(g=>g.date===next[0].date):[];
 const stageOf=s=>north?(s.group==='Final'?'Final':'Slutspel'):({playin:'Åttondelsfinal',quarter:'Kvartsfinal',semi:'Semifinal',final:'Final',playout:'Kval'})[s.stage]||'Slutspel';
 const info=g=>{
  const s=g.series;
  if(s){
   const stage=stageOf(s);
   if(s.aggregate)return stage+' · Dubbelmöte';
   const wins=north?s.wins:{[s.high]:s.winsHigh,[s.low]:s.winsLow};
   return stage+(Number.isInteger(wins?.[g.home])&&Number.isInteger(wins?.[g.away])?' · '+wins[g.home]+'–'+wins[g.away]+' i matcher':'');
  }
  const h=byClub.get(g.home),a=byClub.get(g.away);
  if(!h?.gp||!a?.gp)return 'Grundserie';
  const gap=Math.abs(h.pts-a.pts),max=north?2:3;
  const trailing=h.pts<a.pts?h:a;
  const stake=!gap?'Vinnaren går före motståndaren i poäng':gap===max?trailing.name+' kan nå lika många poäng vid seger under ordinarie tid':gap<max?trailing.name+' kan gå om i poäng vid seger under ordinarie tid':'';
  return 'Tabellplats '+h.rank+' mot '+a.rank+' · '+(gap?gap+' poäng skiljer':'lika många poäng')+(stake?' · '+stake:'');
 };
 const key=g=>{const h=byClub.get(g.home),a=byClub.get(g.away);return g.series?-1:h?.gp&&a?.gp?h.rank+a.rank:Infinity;};
 upcoming.sort((a,b)=>key(a)-key(b));
 const recent=games.filter(g=>g.played&&g.date<=today&&Number.isFinite(g.h)&&Number.isFinite(g.a)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
 const champion=north?l?.champion:(followedLeague(id)?.champion||state.world.cups?.[id]?.champion);
 const openSeries=series.filter(s=>!s.winner).map(s=>{const g={series:s,home:s.home||s.high,away:s.away||s.low};return {...g,label:info(g)};});
 return {year,north,resultsOnly:Boolean(followedLeague(id)?.resultsOnly),ranked:ranked.some(x=>x.gp>0)?ranked.slice(0,3):[],nextDate:next[0]?.date,upcoming:upcoming.slice(0,3).map(g=>({...g,label:info(g)})),roundRest:upcoming.slice(3).map(g=>({...g,label:info(g)})),count:upcoming.length,recent,champion,openSeries};
}
function worldLeagueRoute(id,target='table',game=null){
 if(!Object.hasOwn(worldLeagueOptions(),id)||!['table','games','playoffs','statistics'].includes(target))return false;
 if(followedLeague(id)?.resultsOnly){
  if(target==='statistics')return false;
  state.world.selected=id;leagueWorkspaceUI.tab={table:'clubs',games:'fixtures',playoffs:'playoffs'}[target];
  deskNavigate('leagues');save();render();return true;
 }
 if(id==='NHL'||id==='AHL'){
  if(target==='statistics')return false;
  deskNavigate('nhl');nhlUI.tab='leagues';
  Object.assign(nasUI,{league:id,tab:target,division:'all',club:'all',year:'current',game:null,stage:'regular'});
  if(game)nasSet('game',game);
 }else{
  const fixtures=followedLeague(id)&&target==='games';
  deskNavigate(target==='playoffs'||fixtures?'leagues':target==='statistics'?'leagueStats':'table');
  if(target==='statistics'){
   Object.assign(leagueStatsUI,{year:'current',stage:'regular',club:'all',query:'',minimum:0,limit:50});
  }
  setLeagueStats('league',id);
  if(target==='playoffs')leagueWorkspaceUI.tab='playoffs';
  if(fixtures)leagueWorkspaceUI.tab='fixtures';
 }
 render();deskBrowserBefore();queueInterfaceSave();return true;
}
function worldLeaguePulseView(){
 const id=worldLeagueSelected(),d=worldLeagueData(id);if(!d)return '';
 const safe=trainingSafe,opts=worldLeagueOptions(),follows=worldLeagueFollowing(),followed=follows.includes(id);
 const push=(label,target,game=null)=>`<button class="wd-link" onclick="${safe('worldLeagueRoute('+JSON.stringify(id)+','+JSON.stringify(target)+','+JSON.stringify(game)+')')}">${label} →</button>`;
 const domesticReport=g=>(state.analysis?.matches||[]).find(m=>m.finished&&!m.friendly&&!m.partial&&m.date===g.date&&(m.home?m.club===g.home&&m.opponent===g.away:m.club===g.away&&m.opponent===g.home));
 const reportLink=g=>{
  if(d.north&&g.id)return push('Läs matchrapport','games',g.id);
  const own=domesticReport(g);
  return own?rfButton('Läs vår matchanalys','matchesOpenReport',[own.id],'wd-link'):'';
 };
 const match=(g,result)=>`<li><small>${calText(g.date)}${result?(g.series?' · Slutspel/kval':''):(' · '+safe(g.label))}</small><strong>${safe(g.home)} ${result?g.h+'–'+g.a:'–'} ${safe(g.away)}</strong>${result&&g.overtime?'<small>'+ (g.shootout?'Straffar':'Förlängning')+'</small>':''}${result?reportLink(g):''}</li>`;
 return `<section class="wd-league-pulse" aria-label="Ligapuls"><header><div><span class="wd-eyebrow">UTANFÖR DEN EGNA KLUBBEN</span><h2>Ligapuls</h2><p>Tabeller och matcher från din karriär, inte det verkliga spelschemat. Följ en liga för att få en genväg hit.</p></div><div class="wd-league-controls"><label for="world-league-select">Visa liga<select id="world-league-select" onchange="worldLeagueChoose(this.value)">${recruitOptions(opts,id)}</select></label><button id="world-league-follow" aria-pressed="${followed}" onclick="worldLeagueToggle('${id}')">${followed?'Sluta följa':'Följ ligan'}</button></div></header>
 ${follows.length?`<nav class="wd-league-following" aria-label="Följda ligor">${follows.map(x=>`<button aria-pressed="${x===id}" onclick="worldLeagueChoose('${x}')">${safe(opts[x])}</button>`).join('')}</nav>`:''}
 <h3>${safe(opts[id])}${d.year?' · '+seasonLabel(d.year):''}</h3>
 ${d.champion?`<p><b>${id==='HA'?'Klara för SHL':'Mästare'}:</b> ${safe(d.champion)}</p>`:''}
 <div class="wd-league-grid">
 <div><h4>Tabelläget</h4>${d.ranked.length?`<ol>${d.ranked.map(r=>`<li><strong>${r.rank}. ${safe(r.name)}</strong><small>${r.pts} p · ${r.gp} matcher</small></li>`).join('')}</ol>`:'<p>Ingen grundseriematch spelad i den här säsongen.</p>'}${push('Öppna tabellen','table')}${d.north||d.resultsOnly?'':push('Spelarstatistik i ligan','statistics')}</div>
 <div><h4>Nästa matchdag</h4>${d.upcoming.length?`<ul>${d.upcoming.map(g=>match(g,false)).join('')}</ul><small>Visar ${d.upcoming.length} av ${d.count} matcher den dagen.</small>${d.roundRest.length?`<details class="wd-full-round"><summary>Visa hela matchdagen (${d.count})</summary><ul>${d.roundRest.map(g=>match(g,false)).join('')}</ul></details>`:''}`:d.openSeries.length?`<p>Nästa match är inte schemalagd ännu.</p><ul>${d.openSeries.slice(0,3).map(g=>`<li><small>${safe(g.label)}</small><strong>${safe(g.home)} – ${safe(g.away)}</strong></li>`).join('')}</ul>`:'<p>Inga kommande matcher schemalagda i den här säsongen.</p>'}${d.north||followedLeague(id)?push('Alla matcher','games'):''}${d.openSeries.length?push('Öppna slutspelet','playoffs'):''}</div>
 <div><h4>Senaste resultat</h4>${d.recent.length?`<ul>${d.recent.map(g=>match(g,true)).join('')}</ul>`:'<p>Inga resultat att visa ännu.</p>'}</div>
 </div></section>`;
}
