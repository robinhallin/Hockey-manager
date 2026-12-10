"use strict";

// Only named players tracked in this career, not the simulated anonymous depth.
function recruitAhlAvailable(p){
 return Boolean(p&&naActive(p)&&p.naContract.assignment==='AHL'&&state.northAmerica?.abroad?.includes(p)&&
  typeof p.naContract.end==='string'&&p.naContract.end>=state.calendar.date&&!playerLoan(p));
}
function recruitScreenPool(market){
 return market==='AHL'?(state.northAmerica?.abroad||[]).filter(recruitAhlAvailable):getTransferMarketPlayers();
}
function recruitAhlGames(p,date){
 if(!recruitAhlAvailable(p))return [];
 const club=naLocation(p),games=state.naLeagues?.season?.leagues?.AHL?.games||[],earliest=calAdd(date,-35),out=[];
 for(let i=games.length-1;i>=0&&out.length<8;i--){
  const g=games[i];if(!g.played||g.date<earliest||g.date>date||g.home!==club&&g.away!==club)continue;
  const r=g.players?.find(x=>x.club===club&&samePlayerId(x.id,p.id));if(!r||!(r.seconds>0))continue;
  out.push({key:'AHL:'+state.naLeagues.season.year+':'+g.date+':'+g.home+':'+g.away,date:g.date,club,seconds:r.seconds,opponent:g.home===club?g.away:g.home});
 }
 return out;
}
function recruitAhlRows(p){
 if(!Array.isArray(p?.naSeasons))return [];
 return p.naSeasons.filter(r=>r.year===recruitmentYear()&&['AHL','NHL'].includes(r.league)&&r.stage==='regular'&&r.games>0);
}
function recruitAhlOpenLoan(id){
 const p=findPlayerAnywhere(id);if(!recruitAhlAvailable(p)||!managerCanPlay()||naLocked()||!calendarWindowOpen())return false;
 recruitmentClose();naOpen('players');worldDeskOpen('borrow',p.id);return true;
}
function recruitAhlCandidateView(p){
 if(!recruitAhlAvailable(p))return '';
 return `<section class="sc-card" aria-label="Nordamerikansk rekryteringsväg"><h3>AHL · ${trainingSafe(naLocation(p))}</h3><p>NHL-klubben äger avtalet. Den vanliga europeiska köpvägen gäller inte. Formuläret för AHL-lån visar faktiska villkor i karriären före en eventuell förfrågan.</p>${calendarWindowOpen()?rfButton('Granska AHL-lån','recruitAhlOpenLoan',[String(p.id)]):'<p>Transferfönstret är stängt för nya lån.</p>'}</section>`;
}
