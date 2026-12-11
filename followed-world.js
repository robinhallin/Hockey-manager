"use strict";
// An opt-in Swiss competition that shares the save's identity and statistics,
// but never enters the manager's domestic round cursor.
function followedSwiss(s=state){return s?.world?.followed?.CH_NL||null;}
function followedSwissSeason(year){
 const games=CompetitionFormat.roundRobin(SWISS_DATABASE.clubs.map(c=>c.name))
  .map(g=>({...g,date:swissRoundDate(g.round,year)}));
 return {year,games,series:[],stage:'regular',nextDate:games[0].date,champion:null,history:[]};
}
function followedSwissPrepare(s,club){
 const enabled=s.followSwissAtStart;
 delete s.followSwissAtStart;
 if(!enabled||swissClub(club))return;
 s.world={version:1,membership:leagueInitial(),tables:null,cups:null,movement:null,history:[],
  selected:ALLSVENSKAN_CLUBS.some(c=>c[0]===club)?'HA':'SHL',appliedYear:null,followed:{CH_NL:followedSwissSeason(s.season.year)}};
 for(const c of SWISS_DATABASE.clubs){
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
function followedSwissGame(l,g){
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
function followedSwissDay(date){
 const l=followedSwiss();if(!l||l.year!==state.season.year||!l.nextDate||l.nextDate>date)return;
 ensureLeagueStatistics();
 // Work one date at a time; catching up after a calendar jump is idempotent.
 while(l.nextDate&&l.nextDate<=date){
  const day=l.nextDate;
  for(const g of l.games.filter(g=>!g.played&&g.date===day))followedSwissGame(l,g);
  followedSwissPlayoffs(l,day);
  l.nextDate=l.games.find(g=>!g.played)?.date??null;
 }
}
function followedSwissNewYear(date){
 const l=followedSwiss();if(!l)return;
 followedSwissDay(date);
 const archive=[{year:l.year,champion:l.champion,table:leagueTable('CH_NL').map(t=>({...t})),series:l.series},...l.history].slice(0,8);
 state.world.followed.CH_NL=followedSwissSeason(l.year+1);
 state.world.followed.CH_NL.history=archive;
 state.teams=state.teams.map(t=>state.world.membership[t.name]==='CH_NL'?followedSwissTeam(t.name):t);
}
function followedWorldGames(id){return id==='CH_NL'&&followedSwiss()?followedSwiss().games:state.schedule.filter(g=>leagueOf(g.home)===id&&leagueOf(g.away)===id);}
function followedWorldSeries(id){return id==='CH_NL'&&followedSwiss()?followedSwiss().series:state.season.series.filter(s=>(s.league||leagueOf(s.high))===id);}
function followedWorldPlayable(club){return !followedSwiss()||leagueOf(club)!=='CH_NL';}
function followedSwissView(){
 const l=followedSwiss(),now=state.calendar.date;
 const all=l.games.filter(g=>g.home===leagueWorkspaceUI.fixtureClub||g.away===leagueWorkspaceUI.fixtureClub);
 const club=all.length?leagueWorkspaceUI.fixtureClub:'';
 const matches=club?all:l.games;
 const rows=(games,result)=>games.map(g=>`<tr><td>${calText(g.date)}</td><th>${clubReference(g.home)}</th><td>${result?g.homeGoals+'–'+g.awayGoals:'–'}${g.shootout?' (str)':g.overtime?' (förl)':''}</td><th>${clubReference(g.away)}</th><td>${result?g.leaders?.map(p=>playerReference(p.id,p.name)+' '+p.goals+'+'+p.assists).join(' · ')||'Inga registrerade poängspelare':'Ej spelad'}</td></tr>`).join('');
 const table=(title,games,result)=>`<section class="lg-panel"><h2>${title}</h2><div class="lg-scroll"><table><thead><tr><th>Datum</th><th>Hemma</th><th>Resultat</th><th>Borta</th><th>${result?'Poängspelare':'Status'}</th></tr></thead><tbody>${rows(games,result)||'<tr><td colspan="5">Inga matcher att visa.</td></tr>'}</tbody></table></div></section>`;
 return `<section class="lg-followed-games" aria-label="National League – matcher"><div class="lg-context">${hmSelect('hm-ch-club','Klubb',[['','Alla klubbar'],...SWISS_DATABASE.clubs.map(c=>[c.name,c.name])],club,'followedSwissClub(this.value)')}
 ${club?`<button class="btn secondary" onclick="${trainingSafe('leagueStatsClub('+JSON.stringify(club)+')')}">Spelarstatistik →</button>`:''}</div>
 ${table('Senaste resultat',matches.filter(g=>g.played&&g.date<=now).slice(-12).reverse(),true)}
 ${table('Kommande matcher',matches.filter(g=>!g.played&&g.date>=now).slice(0,12),false)}</section>`;
}
function followedSwissClub(club){
 if(club&&!swissClub(club))return;
 leagueWorkspaceUI.fixtureClub=club;render();queueInterfaceSave();
 document.getElementById('hm-ch-club')?.focus?.({preventScroll:true});
}
function followedSwissHistory(){
 const l=followedSwiss();
 return `<section class="lg-panel"><h2>National League · tidigare säsonger</h2>${l.history.map(h=>`<details><summary>${seasonLabel(h.year)} · ${trainingSafe(h.champion||'Ingen mästare registrerad')}</summary><table><thead><tr><th>Klubb</th><th>M</th><th>P</th></tr></thead><tbody>${h.table.map(t=>`<tr><th>${clubReference(t.name)}</th><td>${t.gp}</td><td>${t.pts}</td></tr>`).join('')}</tbody></table></details>`).join('')||'<p>Ingen tidigare säsong i denna karriär.</p>'}</section>`;
}
function followedSwissTransfers(){
 const deals=state.recruitment.history.filter(h=>swissClub(h.seller)||swissClub(h.buyer));
 return `<section class="lg-panel"><h2>National League · övergångar</h2><p>Genomförda affärer från samma historik som i Rekrytering.</p><div class="lg-scroll"><table><thead><tr><th>Säsong</th><th>Spelare</th><th>Från</th><th>Till</th><th>Avgift</th></tr></thead><tbody>${deals.map(h=>`<tr><td>${seasonLabel(h.year)}</td><th>${playerReference(h.playerId,h.name)}</th><td>${trainingSafe(h.seller)}</td><td>${trainingSafe(h.buyer)}</td><td>${careerMoney(h.fee)}</td></tr>`).join('')||'<tr><td colspan="5">Inga övergångar ännu.</td></tr>'}</tbody></table></div></section>`;
}
