"use strict";
// Independent calendar, rosters and competition rules for the Finnish highest division.
function liigaClub(name){return LIIGA_DATABASE.clubs.find(c=>c.name===name);}
// Keep followable teams out of the playable club registry. The identities
// remain available to opponent, market and profile views without a job offer.
function liigaRegisterCrests(){
 for(const c of LIIGA_DATABASE.clubs)CLUB_CRESTS[c.name]=c.crest;
}
function liigaClubInfo(name){
 if(!liigaClub(name))return null;
 return {name,strength:75,style:'balanced',reputation:75,budget:10000000,wageBudget:24000000,fans:5000,boardExpectation:'Bygg en slutspelsklubb'};
}
function liigaClubIdentity(name){
 const c=liigaClub(name);if(!c)return null;
 return {code:c.code,city:'Finland',color:'#88bbee',group:'playoff',place:8,cash:10000000,youth:2,title:'Bygg ett slutspelslag.'};
}
function liigaRoster(name){
 const club=liigaClub(name);if(!club)return [];
 return LIIGA_DATABASE.players.filter(p=>p.clubId===club.id).map(row=>{
  const model=row.attributes?{attributes:row.attributes,potential:row.potential}:evidenceProfile({...row,stats:row.stats||[]});
  const attributes={...model.attributes},values=Object.values(attributes),overall=Math.round(45+2.5*values.reduce((a,b)=>a+b,0)/values.length),growth=model.potential.central;
  return {id:row.id,name:row.name,club:name,pos:row.position==='G'?'MV':row.position==='D'?'B':'F',age:haAge(row.birth,LIIGA_DATABASE.checked),
   nationality:row.nationality,fictional:false,attributes,overall,potential:overall+Math.round(growth*2.5),attributeGrowth:growth,
   developmentForecast:[model.potential.low,model.potential.high],shooting:overall,passing:overall,defense:overall,physical:overall,
   salary:Math.round(Math.max(180000,(overall-53)*35000)/10000)*10000,value:Math.max(200000,(overall-58)*100000),
   contractYears:1+Math.floor(attrSeed(row.id+':liiga-contract')*3),goals:0,assists:0,games:0,pim:0,shots:0,morale:70,happiness:70,fatigue:0,form:0,transferListed:false,
   research:{version:LIIGA_DATABASE.version,checked:LIIGA_DATABASE.checked,club:name,birth:row.birth,position:row.position,
    shoots:row.shoots,height:row.height,weight:row.weight,registration:'Klubbtillhörighet från spelarlistan. Spelkontrakt är simulerat.',
    source:row.source,stats:JSON.parse(JSON.stringify(row.stats)),liiga:true}};
 });
}
function followedLiigaSeason(year,clubs){
 const key=year+'-'+String(year+1).slice(-2),gamesPerClub=(clubs.length-1)*4;
 const games=CompetitionFormat.schedule({id:'FI_LIIGA',season:key,regular:{teams:clubs.length,cycles:4,gamesPerClub,
  start:year+'-09-10',end:(year+1)+'-03-10'}},clubs,key);
 return {year,clubs,gamesPerClub,games,series:[],stage:'regular',nextDate:games[0].date,champion:null,history:[]};
}
function followedLiigaPrepare(s){
 const clubs=LIIGA_DATABASE.clubs.map(c=>c.name);
 s.world.followed.FI_LIIGA=followedLiigaSeason(s.season.year,clubs);
 for(const name of clubs){
  s.world.membership[name]='FI_LIIGA';
  s.clubRosters[name]=liigaRoster(name);
  s.teams.push(followedSwissTeam(name));
 }
}
function followedLiigaPlayoffs(l,date,id='FI_LIIGA'){
 const czech=id==='CZ_ELH',table=leagueTable(id).map(t=>t.name);
 const add=(stage,seeds,bestOf)=>seeds.slice(0,seeds.length/2).forEach((high,i)=>{
  l.series.push({id:l.year+(czech?'-followed-CZ-':'-followed-FI-')+stage+'-'+i,league:id,stage,high,low:seeds.at(-1-i),bestOf,winsHigh:0,winsLow:0,games:[],winner:null});
 });
 const current=l.series.filter(s=>s.stage===l.stage);
 if(l.stage==='regular'){
  if(l.games.some(g=>!g.played))return;
  l.stage='playin';add(l.stage,table.slice(4,12),5);
 }else if(current.length&&current.every(s=>s.winner)){
  if(l.stage==='final'){
   l.champion=current[0].winner;l.stage='finished';l.nextDate=null;return;
  }
  const next={playin:'quarter',quarter:'semi',semi:'final'}[l.stage];
  const seeds=[...(next==='quarter'?table.slice(0,4):[]),...current.map(s=>s.winner)].sort((a,b)=>table.indexOf(a)-table.indexOf(b));
  l.stage=next;add(next,seeds,next==='quarter'&&!czech?5:7);
 }
 if(l.stage==='regular')return;
 const due=calAdd(date,2),round=l.games.at(-1).round+1;
 for(const s of l.series.filter(s=>s.stage===l.stage&&!s.winner)){
  if(l.games.some(g=>g.seriesId===s.id&&!g.played))continue;
  const highHome=czech?[true,true,false,false,true,false,true][s.games.length]:s.games.length%2===0;
  l.games.push({date:due,round,home:highHome?s.high:s.low,away:highHome?s.low:s.high,played:false,
   homeGoals:null,awayGoals:null,seriesId:s.id,stage:s.stage});
 }
}
function followedLiigaNewYear(date){
 const id='FI_LIIGA',l=followedLeague(id);if(!l)return;
 followedCompetitionDay(l,date,followedLiigaPlayoffs);
 const table=leagueTable(id).map(t=>({...t}));
 const down=l.year===2026?table.slice(14).map(t=>t.name):[];
 for(const club of down)state.world.membership[club]='FI_LOWER';
 followedPlayerSeasonReset(l.clubs);
 const clubs=l.clubs.filter(name=>!down.includes(name)),next=followedLiigaSeason(l.year+1,clubs);
 next.history=[{year:l.year,champion:l.champion,table,series:l.series,down},...l.history].slice(0,8);
 state.world.followed[id]=next;
 state.teams=state.teams.filter(t=>!down.includes(t.name)).map(t=>state.world.membership[t.name]===id?followedSwissTeam(t.name):t);
}
function liigaRulesText(l){
 return l.year===2026?'Lag 1–4 går direkt till kvartsfinal. Lag 5–12 spelar åttondel; åttondel och kvart spelas bäst av fem, semi och final bäst av sju. Lag 15–17 lämnar högstaligan till 2027/28. Matchdatum genereras av spelet.':
  '14 klubbar i högstaligan. Den lägre nivån simuleras inte. Matchdatum och fortsatt tävlingsformat är spelantaganden.';
}
