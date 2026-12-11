"use strict";
// club identities from data/europe/catalog.json, no player records.
const EXTRALIGA_CLUBS=[{"id":"cz:karlovy-vary","name":"BYD Energie Karlovy Vary","code":"KVA"},{"id":"cz:kladno","name":"Rytíři Kladno","code":"KLA"},{"id":"cz:kometa","name":"HC Kometa Brno","code":"KOM"},{"id":"cz:liberec","name":"Bílí Tygři Liberec","code":"LIB"},{"id":"cz:litvinov","name":"HC VERVA Litvínov","code":"LIT"},{"id":"cz:mlada-boleslav","name":"BK Mladá Boleslav","code":"MBL"},{"id":"cz:motor","name":"Banes Motor České Budějovice","code":"CEB"},{"id":"cz:mountfield","name":"Mountfield HK","code":"MHK"},{"id":"cz:olomouc","name":"HC Olomouc","code":"OLO"},{"id":"cz:pardubice","name":"HC Dynamo Pardubice","code":"PCE"},{"id":"cz:plzen","name":"HC Škoda Plzeň","code":"PLZ"},{"id":"cz:sparta","name":"HC Sparta Praha","code":"SPA"},{"id":"cz:trinec","name":"HC Oceláři Třinec","code":"TRI"},{"id":"cz:vitkovice","name":"HC VÍTKOVICE RIDERA","code":"VIT"}];
function followedExtraligaClub(name){return followedLeague('CZ_ELH')?.clubs.includes(name)===true;}
function followedExtraligaSeason(year){
 const clubs=EXTRALIGA_CLUBS.map(c=>c.name),season=year+'-'+String(year+1).slice(-2);
 const games=CompetitionFormat.schedule({id:'CZ_ELH',season,regular:{teams:14,cycles:4,gamesPerClub:52,
  start:year+'-09-15',end:(year+1)+'-03-05'}},clubs,season);
 return {year,clubs,teams:clubs.map(followedSwissTeam),games,gamesPerClub:52,series:[],stage:'regular',
  nextDate:games[0].date,champion:null,history:[],resultsOnly:true};
}
function extraligaTeamStrength(name){
 // Club-level game estimate, not individual scouting or an imported roster.
 const id=EXTRALIGA_CLUBS.find(c=>c.name===name).id;
 return 2.45+(attrSeed(id+'-competition')-.5)*.8;
}
// Articles 416 / 417: while play is ongoing use the whole table; at
// completion build a single mini-table per group tied on overall points.
function followedExtraligaTable(l){
 const goals=(a,b)=>(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf;
 const compareOverall=(a,b)=>b.pts-a.pts||goals(a,b),table=l.teams.slice().sort(compareOverall);
 if(l.stage==='regular'&&l.games.some(g=>!g.played&&!g.seriesId))return table;
 const games=l.games.filter(g=>g.played&&!g.seriesId);
 const groups=(rows,cmp)=>{
  const result=[];
  for(const row of rows){const last=result.at(-1);if(last&&!cmp(last[0],row))last.push(row);else result.push([row]);}
  return result;
 };
 const mini=names=>{
  const rows=new Map(names.map(name=>[name,{pts:0,gf:0,ga:0}]));
  for(const g of games){
   const a=rows.get(g.home),b=rows.get(g.away);if(!a||!b)continue;
   a.gf+=g.homeGoals;a.ga+=g.awayGoals;b.gf+=g.awayGoals;b.ga+=g.homeGoals;
   const win=g.homeGoals>g.awayGoals?a:b,lose=win===a?b:a;
   win.pts+=g.overtime?2:3;if(g.overtime)lose.pts++;
  }
  return (a,b)=>compareOverall(rows.get(a.name),rows.get(b.name));
 };
 let offset=0;
 return groups(table,(a,b)=>b.pts-a.pts).flatMap(tied=>{
  const start=offset;offset+=tied.length;
  if(tied.length===1)return tied;
  const names=tied.map(t=>t.name),h2h=mini(names),order=(a,b)=>h2h(a,b)||goals(a,b);
  let split=groups(tied.sort(order),order);
  // If goals across the entire table are also even, expand the mini-table:
  // nearest higher seed first, then from the nearest lower seed downward.
  const neighbors=[...table.slice(0,start).reverse(),...table.slice(offset)];
  const extra=[];
  for(const t of neighbors){
   if(split.every(g=>g.length===1))break;
   extra.push(t.name);
   const expanded=mini([...names,...extra]);
   split=split.flatMap(g=>g.length===1?[g]:groups(g.sort(expanded),expanded));
  }
  // An exact tie at every step is stored in stable club order, with no
  // fictional on-ice tiebreaker result.
  return split.flat();
 });
}
function followedExtraligaGame(l,g){
 // Deterministic team-only score; no fitness, claims of player-led goals or
 // changes to the common random stream / player ledger.
 const rand=rivalRandom(l.year+':CZ_ELH:'+(g.seriesId||'regular')+':'+g.date+':'+g.home+':'+g.away);
 const poisson=mean=>{
  const threshold=Math.exp(-mean);let n=0,v=rand();
  while(v>threshold){v*=rand();n++;}
  return n;
 };
 const homeBase=extraligaTeamStrength(g.home),awayBase=extraligaTeamStrength(g.away);
 let h=poisson(homeBase+.3+(homeBase-awayBase)*.17),a=poisson(awayBase+(awayBase-homeBase)*.17);
 const overtime=h===a,series=l.series.find(s=>s.id===g.seriesId);
 const shootout=overtime&&(!series||series.stage==='playin'&&series.games.length<4)&&rand()<.49;
 if(overtime){if(rand()<.52+(homeBase-awayBase)*.11)h++;else a++;}
 Object.assign(g,{played:true,homeGoals:h,awayGoals:a,overtime,shootout});
 if(series){
  series.games.push({date:g.date,home:g.home,away:g.away,homeGoals:h,awayGoals:a});
  if((h>a?g.home:g.away)===series.high)series.winsHigh++;else series.winsLow++;
  if(Math.max(series.winsHigh,series.winsLow)>series.bestOf/2)
   series.winner=series.winsHigh>series.winsLow?series.high:series.low;
  return;
 }
 const home=l.teams.find(t=>t.name===g.home),away=l.teams.find(t=>t.name===g.away);
 home.gp++;away.gp++;home.gf+=h;home.ga+=a;away.gf+=a;away.ga+=h;
 const win=h>a?home:away,loss=h>a?away:home;
 if(overtime){win.otw++;loss.otl++;win.pts+=2;loss.pts++;}else{win.w++;loss.l++;win.pts+=3;}
}
function followedExtraligaDay(date){
 followedCompetitionDay(followedLeague('CZ_ELH'),date,(l,d)=>followedLiigaPlayoffs(l,d,'CZ_ELH'),followedExtraligaGame);
}
function followedExtraligaNewYear(date){
 const id='CZ_ELH',l=followedLeague(id);if(!l)return;
 followedExtraligaDay(date);
 const next=followedExtraligaSeason(l.year+1);
 next.history=[{year:l.year,champion:l.champion,table:leagueTable(id).map(t=>({...t})),series:l.series},...l.history].slice(0,8);
 state.world.followed[id]=next;
}
function extraligaRulesText(){
 return 'Lag 1–4 går direkt till kvartsfinal. Lag 5–12 spelar åttondel i bäst av fem; resten av slutspelet spelas i bäst av sju. Vid lika poäng i sluttabellen används inbördes matcher först. Resultat och matchdatum simuleras. Trupper och individuell statistik saknas, och kvalet mot Maxa liga simuleras inte.';
}
function followedExtraligaClubView(club,year){
 const l=followedLeague('CZ_ELH'),current=Number(year)===l.year,source=current?l:l.history.find(h=>h.year===Number(year));
 const t=(current?source?.teams:source?.table)?.find(t=>t.name===club);
 const latest=(current?l.games:[]).filter(g=>g.played&&[g.home,g.away].includes(club)).slice(-8).reverse();
 const next=(current?l.games:[]).filter(g=>!g.played&&[g.home,g.away].includes(club)).slice(0,8);
 const list=(label,gs)=>`<section class="lg-panel"><h2>${label}</h2><div class="lg-scroll"><table><thead><tr><th>Datum</th><th>Hemma</th><th>Resultat</th><th>Borta</th></tr></thead><tbody>${gs.map(g=>`<tr><td>${calText(g.date)}</td><th>${clubReference(g.home)}</th><td>${g.played?g.homeGoals+'–'+g.awayGoals:'–'}</td><th>${clubReference(g.away)}</th></tr>`).join('')||'<tr><td colspan="4">Inga matcher att visa.</td></tr>'}</tbody></table></div></section>`;
 return `<article class="league-workspace lg-followed"><header class="hm-page-heading"><button class="fm-back" onclick="deskBack('leagues')" aria-label="Tillbaka till föregående vy">←</button><div><h1>${trainingSafe(club)}</h1><p>Tipsport Extraliga · ${seasonLabel(year)}</p></div></header>
 <p>${t?t.gp+' matcher · '+t.pts+' poäng · '+t.gf+'–'+t.ga+' mål i grundserien. ':''}Följbar klubb. Spelartrupp och individuell statistik ingår inte.</p>
 ${current?list('Senaste resultat',latest)+list('Kommande matcher',next):'<p>Endast grundserietabell och slutspelsserier sparas för tidigare säsonger.</p>'}</article>`;
}
