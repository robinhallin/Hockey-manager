"use strict";

// Point outcomes in a completed Swedish league game, home/away.
// The display deliberately does not guess scorelines or a tiebreaker.
const HM_RACE_OUTCOMES=[[3,0,'Seger under ordinarie tid'],[2,1,'Seger i förlängning eller på straffar'],
 [1,2,'Förlust i förlängning eller på straffar'],[0,3,'Förlust under ordinarie tid']];
const HM_RACE_CUTS=[
 {rank:6,label:'Direktplats till kvartsfinal'},
 {rank:10,label:'Plats i slutspelet'},
 {rank:12,label:'Undvika SHL-kval'}
];
function hmRaceModel(table,schedule,club,league,{qualifier=true}={}){
 if(!['SHL','HA'].includes(league)||table.length!==14)return null;
 const pts=new Map(table.map(t=>[t.name,t.pts])),own=pts.get(club),rank=table.findIndex(t=>t.name===club)+1;
 if(pts.size!==table.length||!rank||!table[rank-1].gp||[...pts.values()].some(p=>!Number.isInteger(p)||p<0))return null;
 const has=g=>pts.has(g.home)&&pts.has(g.away);
 const remaining=schedule.filter(g=>!g.played&&!g.seriesId&&has(g)&&Number.isInteger(g.round)&&g.round>0);
 const mine=remaining.filter(g=>g.home===club||g.away===club).sort((a,b)=>a.round-b.round);
 if(!mine.length||mine.length>6)return null;
 const next=mine[0],round=remaining.filter(g=>g.round===next.round),teams=new Set(round.flatMap(g=>[g.home,g.away]));
 // An old/custom schedule with multiple games per team in one round is not independent.
 if(teams.size!==round.length*2)return null;
 const opponent=next.home===club?next.away:next.home,others=round.filter(g=>g!==next);
 const idle=[...pts.keys()].filter(name=>!teams.has(name));
 const options=HM_RACE_OUTCOMES.map(([gain,oppGain,label])=>{
  const target=own+gain,opp=pts.get(opponent)+oppGain;
  const games=others.map(g=>{
   const outcomes=HM_RACE_OUTCOMES.map(([h,a])=>[pts.get(g.home)+h,pts.get(g.away)+a]);
   const strict=outcomes.map(p=>p.filter(x=>x>target).length);
   const loose=outcomes.map(p=>p.filter(x=>x>=target).length);
   return {g,above:Math.min(...strict),tiedOrAbove:Math.max(...loose),moves:new Set(strict).size>1||new Set(loose).size>1};
  });
  const best=1+Number(opp>target)+idle.filter(n=>pts.get(n)>target).length+games.reduce((n,g)=>n+g.above,0);
  const worst=1+Number(opp>=target)+idle.filter(n=>pts.get(n)>=target).length+games.reduce((n,g)=>n+g.tiedOrAbove,0);
  return {gain,label,points:target,best,worst,games};
 });
 const choices=HM_RACE_CUTS.filter(c=>c.rank!==12||league==='SHL'&&qualifier).map(c=>{
  const rival=table[c.rank-(rank<=c.rank?0:1)],gap=Math.abs(own-rival.pts);
  const flip=rank<=c.rank?options.some(o=>o.worst>c.rank):options.some(o=>o.best<=c.rank);
  return {...c,gap,flip,rival:rival.name,rivalPts:rival.pts};
 });
 choices.sort((a,b)=>Number(b.flip)-Number(a.flip)||a.gap-b.gap||Math.abs(rank-a.rank)-Math.abs(rank-b.rank));
 const cut=choices[0];
 const watch=others.flatMap(g=>{
  const rivals=[g.home,g.away].filter(name=>options.some(o=>{
   // Relevant to the selected cut, and a result can move this club across
   // our points in a scenario that is not already decided on points alone.
   return o.best<=cut.rank&&o.worst>cut.rank&&o.games.find(x=>x.g===g)?.moves&&pts.get(name)<=o.points&&pts.get(name)+3>=o.points;
  }));
  return rivals.length?[{g,rivals:rivals.map(name=>({name,points:pts.get(name)})),gap:Math.min(...rivals.map(n=>Math.abs(pts.get(n)-own)))}]:[];
 }).sort((a,b)=>a.gap-b.gap);
 return {club,league,rank,own,opponent,next,cut,options:options.map(({games,...o})=>o),
  gamesLeft:mine.length,watch,finalRound:!remaining.some(g=>g.round>next.round)};
}
function hmSeasonRaceRead(){
 if(state.season?.phase!=='regular'||!state.calendar)return null;
 const league=leagueOf();
 if(!['SHL','HA'].includes(league))return null;
 return hmRaceModel(leagueTable(league),state.schedule,managerClub(),league,{qualifier:!state.world?.legacyCup});
}
function hmRaceOpenTable(){
 const league=leagueOf();if(typeof leagueStatsUI!=='undefined')leagueStatsUI.league=league;
 deskNavigate('table');
}
function hmSeasonRaceView(model=hmSeasonRaceRead(),compact=false){
 if(!model)return '';
 const {club,rank,own,opponent,next,cut,options,gamesLeft,watch,finalRound}=model;
 const fmt=p=>p.best===p.worst?String(p.best):p.best+'–'+p.worst;
 const title=finalRound?'Sista omgången':'Streckstriden · omgång '+next.round;
 const sum=cut.label+' · plats '+cut.rank;
 const info=rank<=cut.rank?'Just nu på rätt sida':'Just nu utanför';
 const watchHTML=watch.length?`<ul>${watch.slice(0,3).map(({g,rivals})=>`<li><strong>${trainingSafe(g.home)} – ${trainingSafe(g.away)}</strong><small>${rivals.map(x=>trainingSafe(x.name)+' · '+x.points+' p').join(' / ')}</small></li>`).join('')}</ul>${watch.length>3?`<small>Visar 3 av ${watch.length} matcher i omgången.</small>`:''}`:'<p>Inga andra ospelade matcher i omgången pekas ut för det här strecket.</p>';
 const body=`<div class="hm-race-heading"><h3>${title}</h3><span>${gamesLeft} kvar för ${trainingSafe(club)}</span></div><p><strong>${sum}</strong> · ${info}. ${trainingSafe(club)} ligger på plats ${rank} med ${own} p. Jämförelse: ${trainingSafe(cut.rival)} (${cut.rivalPts} p).</p>
 <div class="hm-race-grid"><div><h4>Ditt resultat mot ${trainingSafe(opponent)}</h4><table aria-label="Möjlig placering efter omgången"><thead><tr><th scope="col">Ditt resultat</th><th scope="col">Plats</th><th scope="col">Strecket</th></tr></thead><tbody>${options.map(o=>`<tr><th scope="row">${o.label} <small>+${o.gain} p</small></th><td>${fmt(o)}</td><td>${o.worst<=cut.rank?'Innanför':o.best>cut.rank?'Utanför':'Kan avgöras av andra resultat eller skiljeregler'}</td></tr>`).join('')}</tbody></table></div>
 <div><h4>Andra matcher att följa</h4>${watchHTML}</div></div><p class="hm-race-note">Spannet räknas på möjliga poäng efter den här omgången. Vid lika poäng kan målskillnad eller skiljeregler avgöra.</p><button type="button" class="desk-link" onclick="hmRaceOpenTable()">Se ${trainingSafe(LEAGUE_NAMES[model.league])}-tabellen</button>`;
 return compact?`<details class="hm-season-race"><summary>${title} · ${sum}</summary>${body}</details>`:`<section class="hm-season-race" aria-label="Streckstriden">${body}</section>`;
}
if(typeof module==='object'&&module.exports)module.exports={hmRaceModel};
