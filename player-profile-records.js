"use strict";

const PROFILE_MATCH_PHASES={friendly:'Träningsmatch',regular:'Grundserie',playoffs:'Slutspel / kval'};
const profileRecordFilterOwners=new WeakMap();
function profileMatchFilters(id){
 let byId=profileRecordFilterOwners.get(state);
 if(!byId){byId=new Map();profileRecordFilterOwners.set(state,byId);}
 const key=String(id);if(!byId.has(key))byId.set(key,{year:'all',stage:'all',venue:'all',opponent:'all',limit:'10'});
 return byId.get(key);
}
function profileMatchSide(m,r){
 if(typeof m.home!=='boolean'||!r.club||m.club===m.opponent)return null;
 if(r.club===m.club)return {opponent:m.opponent,home:m.home};
 if(r.club===m.opponent)return {opponent:m.club,home:!m.home};
 return null;
}
function profileMatchContext({match:m,row:r}){
 let side=profileMatchSide(m,r);
 if(!side&&r.club&&m.club!==m.opponent){
  if(r.club===m.club)side={opponent:m.opponent,home:null};
  else if(r.club===m.opponent)side={opponent:m.club,home:null};
 }
 const stage=m.friendly===true||m.stage==='Träningsmatch'?'friendly':m.stage==='Grundserie'?'regular':Object.hasOwn(PROFILE_MATCH_PHASES,m.stage)?m.stage:Object.values(SEASON_STAGES).includes(m.stage)&&m.stage?'playoffs':null;
 return {year:Number.isInteger(m.year)?String(m.year):null,stage,
  opponent:side?.opponent||null,venue:side?.home===true?'home':side?.home===false?'away':null};
}
function profileMatchSelection(p){
 const raw=playerMatchRecords(p.id).map(x=>({...x,context:profileMatchContext(x)}));
 const set=key=>[...new Set(raw.map(r=>r.context[key]).filter(Boolean))];
 const menus={year:{all:'Alla säsonger',...Object.fromEntries(set('year').sort((a,b)=>Number(b)-Number(a)).map(year=>[year,seasonLabel(Number(year))]))},
  stage:{all:'Alla tävlingar',...PROFILE_MATCH_PHASES},venue:{all:'Hemma & borta',home:'Hemma',away:'Borta'},
  opponent:{all:'Alla motståndare',...Object.fromEntries(set('opponent').sort((a,b)=>a.localeCompare(b,'sv')).filter(k=>k!=='all').map(k=>[k,k]))},
  limit:{5:'Senaste 5',10:'Senaste 10',all:'Alla i arkivet'}};
 const f=profileMatchFilters(p.id);
 const chosen=Object.fromEntries(Object.keys(menus).map(k=>[k,Object.hasOwn(menus[k],f[k])?f[k]:k==='limit'?'10':'all']));
 const rows=raw.filter(r=>['year','stage','venue','opponent'].every(k=>chosen[k]==='all'||r.context[k]===chosen[k])).sort((a,b)=>(b.match.date||'').localeCompare(a.match.date||'')||(b.match.year||0)-(a.match.year||0));
 return {menus,chosen,available:raw.length,rows:chosen.limit==='all'?rows:rows.slice(0,Number(chosen.limit))};
}
function profileMatchFilterSet(key,value){
 if(!['player','marketPlayer'].includes(state.page))return false;
 const p=findPlayerAnywhere(state.page==='player'?state.selectedPlayer:state.selectedMarketPlayer);
 if(!p)return false;
 const {menus}=profileMatchSelection(p);
 if(!Object.hasOwn(menus,key)||!Object.hasOwn(menus[key],value))return false;
 profileMatchFilters(p.id)[key]=value;
 render();document.getElementById('profile-match-'+key)?.focus?.({preventScroll:true});return true;
}
function profileMatchAggregate(rows){
 const complete=rows.filter(({match,row,performance})=>!match.partial&&!match.abandoned&&!match.performance?.partial&&!row.partial&&Number.isFinite(row.seconds)&&row.seconds>0&&Number.isInteger(row.goals)&&Number.isInteger(row.assists));
 const sum=key=>complete.reduce((n,x)=>n+x.row[key],0);
 const games=complete.length,seconds=sum('seconds'),goals=sum('goals'),assists=sum('assists');
 const measured=key=>games&&complete.every(x=>Number.isFinite(x.performance?.[key]))?complete.reduce((n,x)=>n+x.performance[key],0):null;
 const shots=games&&complete.every(x=>Number.isInteger(x.row.shots))?sum('shots'):null;
 return {games,seconds,goals,assists,shots,xG:measured('xG'),xGA:measured('xGA'),passes:measured('passes'),attempts:measured('passAttempts'),blocks:measured('blocks'),hits:measured('hits'),points60:seconds>=3600?(goals+assists)*3600/seconds:null};
}
function profileSeasonStats(p){
 // This table supplements the EU league archive; North American season rows already
 // have native year/club/league/phase keys and must not be added to Europa totals.
 const rows=Array.isArray(p?.naSeasons)?p.naSeasons.filter(r=>Number.isInteger(r.year)&&['AHL','NHL'].includes(r.league)&&Number.isInteger(r.games)&&r.games>0):[];
 if(!rows.length)return '';
 return `<section class="fm-panel"><h2>Registrerade säsonger i Nordamerika</h2><p>Inga anonyma ersättningsspelare eller saknade matcher räknas in.</p><div class="workspace-table"><table><thead><tr><th>Säsong</th><th>Liga</th><th>Klubb</th><th>Fas</th><th>M</th><th>G</th><th>A</th><th>Istid</th></tr></thead><tbody>${rows.slice().sort((a,b)=>b.year-a.year).map(r=>`<tr><td>${seasonLabel(r.year)}</td><td>${r.league}</td><td>${trainingSafe(r.club||'Ej registrerad')}</td><td>${r.stage==='regular'?'Grundserie':r.stage==='playoffs'?'Slutspel':'Ej registrerad'}${r.partial?' · Delvis registrerad':''}</td><td>${r.games}</td><td>${Number.isInteger(r.goals)?r.goals:'—'}</td><td>${Number.isInteger(r.assists)?r.assists:'—'}</td><td>${Number.isFinite(r.seconds)?analysisTime(r.seconds):'—'}</td></tr>`).join('')}</tbody></table></div></section>`;
}
function profileStatsWorkspace(p){
 const {menus,chosen,available,rows}=profileMatchSelection(p),a=profileMatchAggregate(rows);
 const labels={year:'Säsong',stage:'Tävlingsfas',venue:'Spelplats',opponent:'Motståndare',limit:'Antal matcher'};
 const fmt=n=>new Intl.NumberFormat('sv-SE',{maximumFractionDigits:2}).format(n);
 const extra=p.pos==='MV'?[['Förväntade insläppta',a.xGA]]:[['xG',a.xG],['Passningar lyckade/försök',a.attempts>0&&a.passes!==null?a.passes+'/'+a.attempts:null],['Blockeringar',a.blocks],['Tacklingar',a.hits]];
 const measured=extra.filter(([,v])=>v!==null).map(([label,v])=>label+': '+(typeof v==='number'?fmt(v):v));
 const numbers=a.games?`<p><b>${a.games} kompletta matcher</b> · ${a.goals} mål · ${a.assists} assist · ${analysisTime(a.seconds)} istid${a.shots!==null?' · '+a.shots+' skott':''}${p.pos!=='MV'&&a.points60!==null?' · '+fmt(a.points60)+' P/60':''}</p>`:'<p>Inga kompletta matcher i urvalet. Delrapporter räknas inte i summeringen.</p>';
 return `<section class="fm-panel"><h2>Matchurval</h2><p>Filtrerar spelarens registrerade matchrapporter, inte hela säsongens ligastatistik. En match med okänd spelplats ingår inte i Hemma eller Borta.</p><div class="sc-fields">${Object.entries(menus).map(([k,opts])=>`<label>${labels[k]}<select id="profile-match-${k}" onchange="profileMatchFilterSet('${k}',this.value)">${recruitOptions(opts,chosen[k])}</select></label>`).join('')}</div>${numbers}${measured.length?'<p>'+measured.join(' · ')+'</p>':''}<small>${rows.length} av ${available} rapporter i arkivet visas. P/60 visas först vid minst 60 minuters komplett registrerad istid. Avancerade värden visas bara när samtliga kompletta rapporter i urvalet har mätvärdet. Corsi och uppdelning på PP/BP visas inte här.</small></section>${playerPerformanceView(p.id,rows)}${profileSeasonStats(p)}`;
}
function profileHealthWorkspace(p){
 if(!isOwnPlayer(p))return '';
 const reports=(state.medical?.history||[]).filter(r=>r.playerId!=null&&samePlayerId(r.playerId,p.id)&&(!r.club||r.club===managerClub()));
 const games=p.health&&state.calendar?.date?playerMatchRecords(p.id).filter(({match,row})=>row.club===managerClub()&&match.date&&match.date<=state.calendar.date&&calGap(match.date,state.calendar.date)<14).length:null;
 return `<section class="fm-panel"><h2>Medicinsk översikt</h2>${medicalPlayerPanel(p)}<p>${games===null?'Matchbelastning saknar underlag.':games+' registrerade matcher i arkivet senaste 14 dagarna.'} Belastning och risk avser karriärens simulering.</p></section><section class="fm-panel"><h2>Medicinska rapporter</h2><p>Endast rapporter märkta med spelarens ID. Äldre rapporter saknar ibland kalenderdatum.</p>${reports.length?`<ol>${reports.map(r=>`<li><small>${r.date?trainingSafe(calText(r.date)):'Återhämtningsdag '+trainingSafe(String(r.day??'—'))}</small> · <strong>${trainingSafe(r.title)}</strong><p>${trainingSafe(r.body)}</p></li>`).join('')}</ol>`:'<p>Inga rapporter registrerade för spelaren.</p>'}</section>`;
}
