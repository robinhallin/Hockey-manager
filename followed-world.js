"use strict";
// An opt-in Swiss competition that shares the save's identity and statistics,
// but never enters the manager's domestic round cursor.
function followedLeague(id,s=state){return s?.world?.followed?.[id]||null;}
function followedSwiss(s=state){return followedLeague('CH_NL',s);}
function followedSwissSeason(year){
 const games=CompetitionFormat.roundRobin(SWISS_DATABASE.clubs.map(c=>c.name))
  .map(g=>({...g,date:swissRoundDate(g.round,year)}));
 return {year,games,series:[],stage:'regular',nextDate:games[0].date,champion:null,history:[]};
}
function followedSwissPrepare(s,club){
 const swiss=s.followSwissAtStart,finland=s.followLiigaAtStart,czech=s.followExtraligaAtStart;
 delete s.followSwissAtStart;delete s.followLiigaAtStart;delete s.followExtraligaAtStart;
 if(!(swiss||finland||czech)||swissClub(club))return;
 s.world={version:1,membership:leagueInitial(),tables:null,cups:null,movement:null,history:[],
  selected:ALLSVENSKAN_CLUBS.some(c=>c[0]===club)?'HA':'SHL',appliedYear:null,followed:{}};
 if(swiss)s.world.followed.CH_NL=followedSwissSeason(s.season.year);
 if(finland)followedLiigaPrepare(s);
 if(czech)s.world.followed.CZ_ELH=followedExtraligaSeason(s.season.year);
 if(swiss)for(const c of SWISS_DATABASE.clubs){
  s.world.membership[c.name]='CH_NL';
  s.clubRosters[c.name]=swissRoster(c.name);
  s.teams.push(followedSwissTeam(c.name));
 }
}
function followedSwissTeam(name){return {name,strength:77,style:'balanced',gp:0,w:0,l:0,otw:0,otl:0,pts:0,gf:0,ga:0};}
function followedSwissPlayoffs(l,date){
 const table=leagueTable('CH_NL').map(t=>t.name);
 const add=(stage,pairs,bestOf,aggregate=false)=>pairs.forEach(([a,b],i)=>{
  const [high,low]=[a,b].sort((x,y)=>table.indexOf(x)-table.indexOf(y));
  l.series.push({id:l.year+'-followed-NL-'+stage+'-'+i,league:'CH_NL',stage,high,low,bestOf,aggregate,winsHigh:0,winsLow:0,games:[],winner:null});
 });
 const current=l.series.filter(s=>s.stage===l.stage);
 if(l.stage==='regular'){
  if(l.games.some(g=>!g.played))return;
  l.stage='playin';add(l.stage,[[table[6],table[7]],[table[8],table[9]]],2,true);
 }else if(current.length&&current.every(s=>s.winner)){
  if(l.stage==='playin'){
   l.firstQualifier=current[0].winner;
   l.stage='playinFinal';add(l.stage,[[current[0].winner===current[0].high?current[0].low:current[0].high,current[1].winner]],2,true);
  }else if(l.stage==='final'){
   l.champion=current[0].winner;l.stage='finished';l.nextDate=null;return;
  }else{
   const next=l.stage==='playinFinal'?'quarter':l.stage==='quarter'?'semi':'final';
   const seeds=(next==='quarter'?[...table.slice(0,6),l.firstQualifier,current[0].winner]:current.map(s=>s.winner))
    .sort((a,b)=>table.indexOf(a)-table.indexOf(b));
   l.stage=next;add(next,seeds.slice(0,seeds.length/2).map((a,i)=>[a,seeds.at(-1-i)]),7);
  }
 }
 if(l.stage==='regular')return;
 const due=calAdd(date,2),round=l.games.at(-1).round+1;
 for(const s of l.series.filter(s=>s.stage===l.stage&&!s.winner)){
  if(l.games.some(g=>g.seriesId===s.id&&!g.played))continue;
  const n=s.games.length,highHome=s.aggregate?n===1:n%2===0;
  l.games.push({date:due,round,home:highHome?s.high:s.low,away:highHome?s.low:s.high,played:false,
   homeGoals:null,awayGoals:null,seriesId:s.id,stage:s.stage});
 }
}
function followedCompetitionGame(l,g){
 const s=l.series.find(s=>s.id===g.seriesId);
 // First leg can draw. On the return leg, sudden death is needed only if
 // regulation leaves the two-match aggregate tied, not when this leg is tied.
 const r=rivalSimulate(g);
 g.leaders=r.rows.filter(p=>p.goals||p.assists).sort((a,b)=>(b.goals+b.assists)-(a.goals+a.assists)||b.goals-a.goals)
  .slice(0,6).map(({id,club,name,goals,assists})=>({id,club,name,goals,assists}));
 if(!s){leagueApplyBackgroundResult(g,r);return;}
 Object.assign(g,{played:true,homeGoals:r.homeGoals,awayGoals:r.awayGoals,overtime:r.overtime,
  shootout:false,duration:r.duration,rivalRows:r.rows,rivalReports:r.reports});
 s.games.push({home:g.home,away:g.away,homeGoals:g.homeGoals,awayGoals:g.awayGoals,date:g.date});
 if(s.aggregate){s.winsHigh+=g.home===s.high?g.homeGoals:g.awayGoals;s.winsLow+=g.home===s.low?g.homeGoals:g.awayGoals;}
 else if((g.homeGoals>g.awayGoals?g.home:g.away)===s.high)s.winsHigh++;else s.winsLow++;
 if(s.aggregate?s.games.length===2:Math.max(s.winsHigh,s.winsLow)>s.bestOf/2)s.winner=s.winsHigh>s.winsLow?s.high:s.low;
 leagueRecordBackground(g);
}
function followedSwissDay(date){return followedCompetitionDay(followedSwiss(),date,followedSwissPlayoffs);}
function followedWorldDay(date){
 followedSwissDay(date);
 followedCompetitionDay(followedLeague('FI_LIIGA'),date,followedLiigaPlayoffs);
 followedExtraligaDay(date);
}
function followedCompetitionDay(l,date,advancePlayoffs,playGame=followedCompetitionGame){
 if(!l||l.year!==state.season.year||!l.nextDate||l.nextDate>date)return;
 if(!l.resultsOnly)ensureLeagueStatistics();
 // Work one date at a time; catching up after a calendar jump is idempotent.
 while(l.nextDate&&l.nextDate<=date){
  const day=l.nextDate;
  for(const g of l.games.filter(g=>!g.played&&g.date===day)){
   playGame(l,g);
   if(l.clubs)delete g.rivalReports; // Club reports and aggregate statistics were already committed.
  }
  advancePlayoffs(l,day);
  l.nextDate=l.games.find(g=>!g.played)?.date??null;
 }
}
function followedPlayerSeasonReset(clubs){
 for(const club of clubs)for(const p of state.clubRosters[club]||[]){
  for(const field of ['goals','assists','shots','pim','games','saves','goalsAgainst'])p[field]=0;
  p.fatigue=0;p.trainingBaseline={...p.attributes};
 }
}
function followedSwissNewYear(date){
 const l=followedSwiss();if(!l)return;
 followedSwissDay(date);
 const archive=[{year:l.year,champion:l.champion,table:leagueTable('CH_NL').map(t=>({...t})),series:l.series},...l.history].slice(0,8);
 state.world.followed.CH_NL=followedSwissSeason(l.year+1);
 state.world.followed.CH_NL.history=archive;
 followedPlayerSeasonReset(SWISS_DATABASE.clubs.map(c=>c.name));
 state.teams=state.teams.map(t=>state.world.membership[t.name]==='CH_NL'?followedSwissTeam(t.name):t);
}
function followedWorldGames(id){return followedLeague(id)?.games??state.schedule.filter(g=>leagueOf(g.home)===id&&leagueOf(g.away)===id);}
function followedWorldSeries(id){return followedLeague(id)?.series??state.season.series.filter(s=>(s.league||leagueOf(s.high))===id);}
function followedWorldPlayable(club){return !liigaClub(club)&&!(followedSwiss()&&leagueOf(club)==='CH_NL');}
function followedLeagueView(id){
 const l=followedLeague(id),now=state.calendar.date,names=l.clubs||SWISS_DATABASE.clubs.map(c=>c.name);
 const selected=leagueWorkspaceUI.fixtureClubs?.[id],club=names.includes(selected)?selected:'';
 const matches=club?l.games.filter(g=>g.home===club||g.away===club):l.games;
 const control=followedControlId(id);
 const rows=(games,result)=>games.map(g=>`<tr><td>${calText(g.date)}</td><th>${clubReference(g.home)}</th><td>${result?g.homeGoals+'–'+g.awayGoals:'–'}${g.shootout?' (str)':g.overtime?' (förl)':''}</td><th>${clubReference(g.away)}</th><td>${l.resultsOnly?(g.seriesId?SEASON_STAGES[g.stage]:'Grundserie'):result?g.leaders?.map(p=>playerReference(p.id,p.name)+' '+p.goals+'+'+p.assists).join(' · ')||'Inga registrerade poängspelare':'Ej spelad'}</td></tr>`).join('');
 const table=(title,games,result)=>`<section class="lg-panel"><h2>${title}</h2><div class="lg-scroll"><table><thead><tr><th>Datum</th><th>Hemma</th><th>Resultat</th><th>Borta</th><th>${l.resultsOnly?'Tävling':result?'Poängspelare':'Status'}</th></tr></thead><tbody>${rows(games,result)||'<tr><td colspan="5">Inga matcher att visa.</td></tr>'}</tbody></table></div></section>`;
 return `<section class="lg-followed-games" aria-label="${LEAGUE_NAMES[id]} – matcher"><div class="lg-context">${hmSelect(control,'Klubb',[['','Alla klubbar'],...names.map(name=>[name,name])],club,"followedLeagueClub('"+id+"',this.value)")}
 ${club&&!l.resultsOnly?`<button class="btn secondary" onclick="${trainingSafe('leagueStatsClub('+JSON.stringify(club)+')')}">Spelarstatistik →</button>`:''}</div>
 ${table('Senaste resultat',matches.filter(g=>g.played&&g.date<=now).slice(-12).reverse(),true)}
 ${table('Kommande matcher',matches.filter(g=>!g.played&&g.date>=now).slice(0,12),false)}</section>`;
}
function followedControlId(id){return {CH_NL:'hm-ch-club',FI_LIIGA:'hm-fi-club',CZ_ELH:'hm-cz-club'}[id];}
function followedLeagueClub(id,club){
 const l=followedLeague(id);if(!l||(club&&!(l.clubs||SWISS_DATABASE.clubs.map(c=>c.name)).includes(club)))return;
 (leagueWorkspaceUI.fixtureClubs??={})[id]=club;render();queueInterfaceSave();
 document.getElementById(followedControlId(id))?.focus?.({preventScroll:true});
}
function followedLeagueHistory(id){
 const l=followedLeague(id);
 return `<section class="lg-panel"><h2>${LEAGUE_NAMES[id]} · tidigare säsonger</h2>${l.history.map(h=>`<details><summary>${seasonLabel(h.year)} · ${trainingSafe(h.champion||'Ingen mästare registrerad')}</summary><table><thead><tr><th>Klubb</th><th>M</th><th>P</th></tr></thead><tbody>${h.table.map(t=>`<tr><th>${clubReference(t.name,{year:h.year,league:id})}${h.down?.includes(t.name)?' · Lämnade högstaligan':''}</th><td>${t.gp}</td><td>${t.pts}</td></tr>`).join('')}</tbody></table></details>`).join('')||'<p>Ingen tidigare säsong i denna karriär.</p>'}</section>`;
}
function followedSwissTransfers(){return followedLeagueTransfers('CH_NL');}
function followedLeagueTransfers(id){
 const match=id==='CH_NL'?swissClub:liigaClub;
 const deals=state.recruitment.history.filter(h=>match(h.seller)||match(h.buyer));
 return `<section class="lg-panel"><h2>${LEAGUE_NAMES[id]} · övergångar</h2><p>Genomförda affärer från samma historik som i Rekrytering.</p><div class="lg-scroll"><table><thead><tr><th>Säsong</th><th>Spelare</th><th>Från</th><th>Till</th><th>Avgift</th></tr></thead><tbody>${deals.map(h=>`<tr><td>${seasonLabel(h.year)}</td><th>${playerReference(h.playerId,h.name)}</th><td>${trainingSafe(h.seller)}</td><td>${trainingSafe(h.buyer)}</td><td>${careerMoney(h.fee)}</td></tr>`).join('')||'<tr><td colspan="5">Inga övergångar ännu.</td></tr>'}</tbody></table></div></section>`;
}
