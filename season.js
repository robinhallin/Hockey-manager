"use strict";
const SEASON_STAGES={playin:'Åttondelsfinal',quarter:'Kvartsfinal',semi:'Semifinal',final:'Final',playout:'SHL-kval',playinFinal:'Play-in: sista platsen'};
function seasonLabel(year=state.season?.year||2026){return `${year}/${String(year+1).slice(-2)}`;}
function ensureSeason(){if(!state.careerStarted)return;if(!state.season)state.season={version:1,year:2026,phase:'regular',series:[],archive:[],freeAgents:[]};}
function regularTable(){return leagueTable();}
function isPlayoffMatch(){return state.season?.phase==='playoffs'&&Boolean(state.schedule.find(g=>g.round===state.round&&g.seriesId&&(g.home===managerClub()||g.away===managerClub())));}
function currentSeasonFixture(){return state.schedule.find(g=>!g.played&&g.round===state.round&&(g.home===managerClub()||g.away===managerClub()));}
function seasonRank(name){return (Object.values(state.world?.tables||{}).find(rows=>rows.some(t=>t.name===name))||(state.season.standings?.some(t=>t.name===name)?state.season.standings:leagueTable(leagueOf(name)))).findIndex(t=>t.name===name)+1;}
function addSeries(stage,names,league=leagueOf()){
 const s=state.season,ordered=[...names].sort((a,b)=>seasonRank(a)-seasonRank(b));s.stage=stage;
 for(let i=0;i<ordered.length/2;i++)s.series.push({id:`${s.year}-${league}-${stage}-${i}`,league,stage,high:ordered[i],low:ordered[ordered.length-1-i],winsHigh:0,winsLow:0,bestOf:stage==='playin'?3:7,games:[],winner:null});
}
function schedulePlayoffDay(){
 const s=state.season;
 for(const series of s.series.filter(x=>!x.winner&&(x.stage==='playout'||x.stage===(state.world?.cups?.[x.league]?.stage||s.stage)))){
  if(state.schedule.some(g=>g.seriesId===series.id&&!g.played))continue;
  const index=series.games.length,homeHigh=series.aggregate?index===1:series.league==='CH_NL'?index%2===0:(series.bestOf===3?[false,true,true]:[true,true,false,false,true,false,true])[index];
  state.schedule.push({round:state.round,home:homeHigh?series.high:series.low,away:homeHigh?series.low:series.high,played:false,homeGoals:null,awayGoals:null,seriesId:series.id,stage:series.stage});
 }
}
function enterPlayoffs(){
 ensureSeason();const s=state.season;if(s.phase!=='regular'||state.schedule.some(g=>!g.seriesId&&!g.played))return false;
 s.standings=JSON.parse(JSON.stringify(regularTable()));s.boardResult=JSON.parse(JSON.stringify(boardProgress()));s.phase='playoffs';
 s.regularStats=managerRoster().map(p=>({id:p.id,name:p.name,pos:p.pos,goals:p.goals||0,assists:p.assists||0,games:p.games||0}));
 state.round=Math.max(53,state.round);state.live=null;
 if(!leagueStartPlayoffs()){addSeries('playin',s.standings.slice(6,10).map(t=>t.name));schedulePlayoffDay();}
 managerMessage(`playoffs:${s.year}`,'Grundserien är avslutad',`Du slutade på plats ${seasonRank(managerClub())}. Styrelsens grundseriemål har utvärderats. Följ slutspelsträdet under Säsong.`,'Tävlingsledning',{link:'season'});
 state.page='season';save();render();return true;
}
function recordSeriesGame(game,homeGoals,awayGoals){
 if(aggregateSeries(game))return aggregateRecord(game,homeGoals,awayGoals);
 if(game.played||homeGoals===awayGoals)return false;
 const series=state.season.series.find(s=>s.id===game.seriesId);if(!series||series.winner)return false;
 game.played=true;game.homeGoals=homeGoals;game.awayGoals=awayGoals;
 const winner=homeGoals>awayGoals?game.home:game.away;
 if(winner===series.high)series.winsHigh++;else series.winsLow++;
 series.games.push({home:game.home,away:game.away,homeGoals,awayGoals});
 if(Math.max(series.winsHigh,series.winsLow)>series.bestOf/2)series.winner=series.winsHigh>series.winsLow?series.high:series.low;
 return true;
}
function simulatePlayoffGame(game){
 if(game.played)return;
 return seasonApplyPlayoffResult(game,rivalSimulate(game));
}
function seasonApplyPlayoffResult(game,result){
 if(game.played)return false;
 Object.assign(game,{overtime:result.overtime,shootout:false,duration:result.duration,rivalRows:result.rows,rivalReports:result.reports});
 if(!recordSeriesGame(game,result.homeGoals,result.awayGoals))return false;
 leagueRecordBackground(game);return true;
}

function advancePlayoffStage(){
 if(leagueAdvanceCups())return;
 const s=state.season,current=s.series.filter(x=>x.stage===s.stage);if(current.some(x=>!x.winner)){schedulePlayoffDay();return;}
 const winners=current.map(x=>x.winner);
 if(s.stage==='final'){s.champion=winners[0];closeSeason();return;}
 const next=s.stage==='playin'?'quarter':s.stage==='quarter'?'semi':'final';
 addSeries(next,s.stage==='playin'?[...s.standings.slice(0,6).map(t=>t.name),...winners]:winners);schedulePlayoffDay();
 managerMessage(`stage:${s.year}:${next}`,`${SEASON_STAGES[next]}erna är klara`,`${state.season.series.filter(x=>x.stage===next).map(x=>`${x.high} – ${x.low}`).join('\n')}`,'Tävlingsledning',{link:'season'});
}
function finishPlayoffDay(){
 if(!calendarToMatch())return false;
 if(globalThis.IceCareer?.committing())globalThis.IceCareer.commitBackground();
 else if(globalThis.IceCareer?.playoffDayEnabled())return globalThis.IceCareer.resumePlayoffDay();
 for(const game of state.schedule.filter(g=>g.round===state.round&&g.seriesId&&!g.played)){
  if(game.home===managerClub()||game.away===managerClub())return false;
  simulatePlayoffGame(game);
 }
 if(!calendarToMatch())return false;state.round++;calendarAfterFixture();advancePlayoffStage();return true;
}
function finishPlayoffMatch(){
 const m=state.live,g=currentSeasonFixture();if(!m||m.finished||!g||(!aggregateSeries(g)&&m.hv===m.opp))return;
 if(!recordSeriesGame(g,g.home===managerClub()?m.hv:m.opp,g.home===managerClub()?m.opp:m.hv))return;
 m.running=false;m.finished=true;clearTimeout(matchTimer);
 for(const p of managerRoster()){
  const seconds=m.iceTime?.[p.id]||0;if(seconds>0)p.games=(p.games||0)+1;
  grantMatchDevelopment(p,seconds);p.happiness=trainingClamp((p.happiness||70)+(m.hv>m.opp?1:-1),20,100);
 }
 state.history.unshift(`${SEASON_STAGES[g.stage]}: ${managerClub()} ${m.hv}–${m.opp} ${m.opponent}`);
 clubSettleMatch();afterTrainingMatch();
 const series=state.season.series.find(s=>s.id===g.seriesId);
 managerMessage(`series:${g.seriesId}:${series.games.length}`,`${series.high} ${series.winsHigh}–${series.winsLow} ${series.low}`,`${series.winner?`${series.winner} vinner serien.`:`Nästa match blir match ${series.games.length+1}.`} Återhämtning, kedjor och matchplan kan justeras inför nästa möte.`,'Slutspelsrapport',{link:'season'});
 finishPlayoffDay();state.page="match";save();render();
}
function seasonLeagueRows(league='SHL',stage='regular'){
 ensureLeagueStatistics();const source=state.leagueStatistics,rows=Object.values(source?.rows||{}).filter(r=>r.stage===stage&&leagueOf(r.club)===league);
 const by=new Map();for(const r of rows){const key=String(r.id),o=by.get(key)||{id:r.id,name:r.name,pos:r.pos,clubs:new Set(),games:0,goals:0,assists:0,shots:0,pim:0,seconds:0,saves:0,against:0,shutouts:0};o.clubs.add(r.club);for(const k of LEAGUE_STAT_FIELDS)o[k]+=Number(r[k]||0);by.set(key,o);}
 return [...by.values()].map(r=>({...r,clubs:[...r.clubs],points:r.goals+r.assists,savePct:r.saves+r.against?r.saves/(r.saves+r.against):0}));
}
function seasonAwardPlayer(row,title,detail){
 const p=findPlayerAnywhere(row.id);if(p){p.honours??=[];if(!p.honours.some(h=>h.year===state.season.year&&h.title===title))p.honours.unshift({year:state.season.year,title,detail});careerHistoryEvent('award',{player:p,club:row.clubs?.[0],title,detail});}
 return {id:row.id,name:row.name,club:row.clubs?.join(' / ')||'',title,detail};
}
function seasonAwards(){
 const rows=seasonLeagueRows(swissCareer()?'CH_NL':'SHL','regular'),skaters=rows.filter(r=>r.pos!=='MV'&&r.games>=10),goalies=rows.filter(r=>r.pos==='MV'&&r.games>=8);
 const points=[...skaters].sort((a,b)=>b.points-a.points||b.goals-a.goals)[0],goals=[...skaters].sort((a,b)=>b.goals-a.goals||b.points-a.points)[0],goalie=[...goalies].sort((a,b)=>b.savePct-a.savePct||b.shutouts-a.shutouts)[0],rookie=[...skaters].filter(r=>(findPlayerAnywhere(r.id)?.age||99)<=21).sort((a,b)=>b.points-a.points)[0],def=[...skaters].filter(r=>r.pos==='B').sort((a,b)=>b.points-a.points||b.games-a.games)[0];
 const awards=[];if(points)awards.push(seasonAwardPlayer(points,'Årets spelare',`${points.points} poäng på ${points.games} matcher.`));if(goalie)awards.push(seasonAwardPlayer(goalie,'Årets målvakt',`${(goalie.savePct*100).toFixed(1)} % räddningar · ${goalie.shutouts} nollor.`));if(def)awards.push(seasonAwardPlayer(def,'Årets back',`${def.points} poäng på ${def.games} matcher.`));if(rookie)awards.push(seasonAwardPlayer(rookie,'Årets rookie',`${rookie.points} poäng vid ${findPlayerAnywhere(rookie.id)?.age||'ung'} års ålder.`));if(points)awards.push(seasonAwardPlayer(points,'Poängkung',`${points.points} poäng.`));if(goals)awards.push(seasonAwardPlayer(goals,'Skytteligavinnare',`${goals.goals} mål.`));
 const recordLeague=swissCareer()?'nl':'shl',recordLabel=swissCareer()?'National League':'SHL';
 for(const r of skaters){careerRecord(`${recordLeague}-career-games`,`Flest registrerade ${recordLabel}-matcher`,r.games,r.name,{playerId:r.id,club:r.clubs[0]});careerRecord(`${recordLeague}-season-points`,`Flest ${recordLabel}-poäng under en säsong`,r.points,r.name,{playerId:r.id,club:r.clubs[0]});careerRecord(`${recordLeague}-season-goals`,`Flest ${recordLabel}-mål under en säsong`,r.goals,r.name,{playerId:r.id,club:r.clubs[0]});}
 return awards;
}
function seasonRecordHighlights(record){
 const current=record?.records||{},archive=state.season.archive?.[0]?.records||{},rows=Object.values(current).filter(r=>r?.year===state.season.year||r?.date?.startsWith?.(String(state.season.year))).slice(0,6);
 return rows.length?rows:Object.values(current).filter(r=>['shl-season-points','shl-season-goals','manager-season-points','manager-season-goals'].includes(r.key)).slice(0,6);
}
function seasonAwardsShowcase(awards){
 return `<section class="season-awards-showcase"><span class="career-eyebrow">${swissCareer()?'NATIONAL LEAGUE':'SHL'} AWARDS · ${seasonLabel()}</span><h2>Säsongens utmärkelser</h2><div class="season-awards-grid">${(awards||[]).map(a=>`<article><small>${trainingSafe(a.title)}</small><h3>${playerReference(a.id,a.name)}</h3><p>${trainingSafe(a.club)} · ${trainingSafe(a.detail)}</p></article>`).join('')||'<p>Inga fullständiga statistikunderlag för utmärkelser.</p>'}</div></section>`;
}
function seasonReviewPackage(record){
 const expired=managerRoster().filter(p=>p.contractYears<=0),world=state.playerWorld?.summaries?.find(s=>s.year===state.season.year),project=clubProjectState();
 return {awards:record.awards||[],expired:expired.map(p=>({id:p.id,name:p.name,pos:p.pos})),world,movement:record.movement,project:{name:CLUB_PRIORITIES[project.id]?.name||project.id,maturity:project.maturity||0,milestone:clubProjectChoice(project.id)?.name||null}};
}
function closeSeason(){
 boardDialogueClose('Säsongen avslutades före fullständig uppföljning.');
 const s=state.season;if(s.phase==='review')return;s.phase='review';
 const promises=state.training?.promises||[];for(const p of promises.filter(p=>!p.resolved)){p.resolved=true;p.result='Säsongen avslutad – för få matcher för slutbedömning';}
 const playerStats=managerRoster().map(p=>({id:p.id,name:p.name,pos:p.pos,goals:p.goals||0,assists:p.assists||0,games:p.games||0,development:Object.keys(p.attributes||{}).reduce((n,k)=>n+Math.max(0,p.attributes[k]-(p.trainingBaseline?.[k]??p.attributes[k])),0)}));
 const awards=seasonAwards();
 for(const p of managerRoster())careerPlayerMilestones(p,managerClub());
 const leaders=[...playerStats].sort((a,b)=>(b.goals+b.assists)-(a.goals+a.assists)),goalLeaders=[...playerStats].sort((a,b)=>b.goals-a.goals);
 if(leaders[0])careerRecord('manager-season-points','Flest poäng under en säsong',leaders[0].goals+leaders[0].assists,leaders[0].name,{club:managerClub(),playerId:leaders[0].id});
 if(goalLeaders[0])careerRecord('manager-season-goals','Flest mål under en säsong',goalLeaders[0].goals,goalLeaders[0].name,{club:managerClub(),playerId:goalLeaders[0].id});
 if(s.champion)careerHistoryEvent('champion',{club:s.champion,title:`${s.champion} blir mästare`,detail:`Vann mästerskapet ${seasonLabel()}.`});
 const record={year:s.year,champion:s.champion,club:managerClub(),position:seasonRank(managerClub()),standings:JSON.parse(JSON.stringify(s.standings)),series:JSON.parse(JSON.stringify(s.series)),players:playerStats,regularPlayers:s.regularStats,goals:s.boardResult,money:state.money,league:leagueOf(),movement:state.world?.movement?{...state.world.movement}:null,awards,records:JSON.parse(JSON.stringify(ensureCareerHistory().records))};
 record.decisions=seasonDecisionRows();
 if(!s.archive.some(a=>a.year===s.year))s.archive.unshift(record);
 managerMessage(`review:${s.year}`,`${s.champion} är mästare ${seasonLabel()}`,`Säsongen är avslutad. Din placering i grundserien: ${record.position}. Styrelsens mål: ${record.goals.filter(g=>g.met).length} av ${record.goals.length} uppnådda. Öppna Säsong för utvärdering och nästa försäsong.`,'Säsongsutvärdering',{link:'season'});
 managerSeasonReview();
 clubVisionCloseYear();
 state.page='season';
}
function seasonContinue(){
 ensureSeason();const s=state.season;if(!s)return false;
 if(s.phase==='regular')return enterPlayoffs();
 if(s.phase==='review'||s.phase==='preseason'){state.page='season';save();render();return true;}
 if(s.phase==='playoffs'&&!currentSeasonFixture()){finishPlayoffDay();state.page='season';save();render();return true;}
 return false;
}
function watchRemainingPlayoffs(){
 if(state.season?.phase!=='playoffs'||currentSeasonFixture())return;
 calendarContinue();
}
function beginPreseason(){
 const s=state.season;if(s?.phase!=='review')return;
 followedSwissNewYear(`${s.year+1}-07-31`);
 followedLiigaNewYear(`${s.year+1}-07-31`);
 followedExtraligaNewYear(`${s.year+1}-07-31`);
 clubCashflowAccrue(`${s.year+1}-08-01`);clubCashflowFlush(`${s.year+1}-08-01`);
 juniorAnnualReview(s.year);
 nasOffseason();nhlOffseason();
 loansNewYear();s.phase='preseason';s.year++;squadScenariosNewYear();ensureCalendar();scoutingPruneEvidence();s.departures=[];if(state.recruitment)state.recruitment.weeks=0;
 for(const [club,roster] of Object.entries(state.clubRosters))for(const p of roster){
  developmentBirthday(p);p.contractYears=Math.max(0,(p.contractYears||1)-1);


  p.fatigue=0;
 }
 const fulfilled=s.boardResult.filter(g=>g.met).length/Math.max(1,s.boardResult.length);
 s.nextWageLimit=Math.round(wageBudget()*(.95+.1*fulfilled)/10000)*10000;
 s.grant=Math.round(careerIdentity(managerClub()).cash*(.4+.2*fulfilled));
 clubNewYear();clubPost("grant",s.grant,"Styrelsens försäsongstilldelning");
 juniorNewYear();
 leagueApplyMovement();
 naNewYear();nasNewYear();
 playerWorldNewYear();
 managerPreseason();
 state.live=null;state.contractNegotiation=null;state.transferNegotiation=null;state.transferOffers=[];
 nhlDay();naDay();
 preseasonStart();save();render();
}
function releaseExpiredPlayer(id){
 const s=state.season,p=managerRoster().find(p=>samePlayerId(p.id,id));if(s?.phase!=='preseason'||!p||p.contractYears>0)return;
 state.clubRosters[managerClub()]=managerRoster().filter(x=>!samePlayerId(x.id,id));worldRelease(p,managerClub(),'Klubben avslutade avtalet');s.departures.push(p.name);syncManagerRoster();state.lines=null;state.specialTeams=null;save();render();
}
function recruitAcademyPlayer(pos){if(state.season?.phase==='preseason')juniorEmergency(pos);}

function preseasonRenew(id){const p=managerRoster().find(p=>samePlayerId(p.id,id));if(!p)return;state.selectedPlayer=p.id;state.page='player';openContractNegotiation(p.id);}
function seasonLaunchChecklist(){
 const players=managerRoster(),counts={MV:0,B:0,F:0};
 for(const p of players)counts[p.pos==='MV'||p.pos==='B'?p.pos:'F']++;
 const offers=(state.recruitment?.deals||[]).filter(d=>d.status==='pending').length;
 const friendlies=(state.calendar?.friendlies||[]).filter(f=>f.club===managerClub()&&!f.played).length;
 const contracts=players.filter(p=>p.contractYears<=0).length;
 const date=calendarLaunchDate(),ready=(state.calendar?.date||'')>=date;
 return [
  {key:'offers',title:'Pågående transferbud',done:!offers,detail:offers?`${offers} bud återstår`:'Inga pågående bud',message:'Invänta eller återkalla pågående transferbud under Rekrytering innan premiären.',page:'transfers',tab:'deals',label:'Granska buden'},
  {key:'friendlies',title:'Träningsmatcher',done:!friendlies,detail:friendlies?`${friendlies} matcher kvar`:'Alla träningsmatcher är spelade eller avbokade',message:'Spela eller avboka återstående träningsmatcher under Kalender före seriepremiären.',page:'calendar',label:'Öppna kalendern'},
  {key:'contracts',title:'Utgående kontrakt',done:!contracts,detail:contracts?`${contracts} avtal återstår`:'Alla spelare har giltiga kontrakt',message:'Förnya eller avsluta samtliga utgående avtal innan premiären.',page:'season',label:'Hantera avtalen'},
  {key:'roster',title:'Truppstorlek',done:counts.MV>=2&&counts.B>=6&&counts.F>=12,detail:`Målvakter ${counts.MV}/2 · Backar ${counts.B}/6 · Forwards ${counts.F}/12`,message:'Premiärtruppen behöver minst två målvakter, sex backar och tolv forwards. Du kan flytta upp juniorer.',page:'juniors',label:'Öppna juniortruppen'},
  {key:'date',title:'Datum för serieöppning',done:ready,detail:ready?'Speldatumet är uppnått':`Godkänn från ${calText(date)}`,message:'Fortsätt en dag i taget. Grundserien kan startas från 7 september.',page:'calendar',label:'Till dagens program'}
 ];
}
function seasonLaunchBlocker(){return seasonLaunchChecklist().find(x=>x.key!=='date'&&!x.done)||null;}
function seasonLaunchChecklistView(){
 const checks=seasonLaunchChecklist(),done=checks.filter(x=>x.done).length;
 return `<section class="season-readiness" aria-labelledby="season-readiness-title"><header><h3 id="season-readiness-title">Redo för seriepremiären?</h3><span>${done} av ${checks.length} klara</span></header><ul>${checks.map(x=>`<li data-season-check="${x.key}"><div><strong>${x.title}</strong><span>${x.detail}</span></div><b class="${x.done?'is-ready':''}">${x.done?'Klart':'Kvar'}</b>${!x.done?(x.key==='contracts'?'<a href="#preseason-contracts">Hantera avtalen</a>':`<button type="button" class="btn secondary" onclick='${deskAction(x)}'>${x.label}</button>`):''}</li>`).join('')}</ul></section>`;
}
function seasonMovementView(movement){
 if(!movement)return '';
 const rows=[['Flyttas upp till SHL',movement.up],['Flyttas ned till HockeyAllsvenskan',movement.down],['SHL-mästare',movement.shlChampion]].filter(([,club])=>club);
 return rows.length?`<section aria-label="Serieomflyttning"><h3>Serieomflyttning</h3><dl class="season-movement">${rows.map(([label,club])=>`<div><dt>${label}</dt><dd>${trainingSafe(club)}</dd></div>`).join('')}</dl></section>`:'';
}
function launchSeason(){
 if(!managerCanPlay())return;
 const s=state.season;if(s?.phase!=='preseason')return;
 const blocker=seasonLaunchBlocker();
 if(blocker){s.message=blocker.message;if(blocker.page==='calendar')save();render();return;}
 if(!calendarLaunch()){state.page='calendar';calendarNotify('Fortsätt en dag i taget. Grundserien kan startas från 7 september.');return;}
 for(const [club,roster] of Object.entries(state.clubRosters)){
  if(followedLeague(leagueOf(club)))continue;
  for(const p of roster){for(const key of ['goals','assists','shots','pim','games','saves','goalsAgainst'])p[key]=0;p.fatigue=0;p.trainingBaseline={...p.attributes};}
 }
 state.teams=leagueTeamRows(state.world.membership).map(([name,strength,style])=>followedLeague(leagueOf(name))&&team(name)||{name,strength:Math.round(state.clubRosters[name].reduce((n,p)=>n+matchAttributeRating(p),0)/state.clubRosters[name].length),style,gp:0,w:0,l:0,otw:0,otl:0,pts:0,gf:0,ga:0});
 state.managerCareer.startGames=0;state.managerCareer.lastReview=null;
 state.schedule=createSchedule(state.world.membership);leagueReset();state.round=1;state.selectedRound=1;state.live=null;
 const oldTraining=state.training;
 state.training=null;state.scoutReports=state.scoutReports||{};
 for(const report of Object.values(state.scoutReports))delete report.dueRound;
 state.boardPlan=null;const offer=careerOffer(managerClub(),state.clubRosters);offer.wageLimit=s.nextWageLimit;offer.cashFloor=Math.min(offer.cashFloor,Math.max(0,state.money));initializeBoardPlan(offer);
 s.phase='regular';s.series=[];delete s.standings;delete s.boardResult;delete s.champion;s.message='';
 ensureTrainingData();if(oldTraining){state.training.plan=oldTraining.plan;state.training.familiarity=oldTraining.familiarity;for(const key of ['recoveryOwner','assistantOwner','reporting','history','messages','nextMessageId'])if(oldTraining[key]!=null)state.training[key]=oldTraining[key];}
 state.news.unshift(`Säsongen ${seasonLabel()} börjar. Nya styrelsemål och ett nytt spelschema väntar.`);state.page='home';save();render();
}
function seasonMatchPanel(){
 if(!isPlayoffMatch())return '';const g=currentSeasonFixture()||state.schedule.find(g=>g.round===state.round&&g.seriesId);if(!g)return '';
 const series=state.season.series.find(s=>s.id===g.seriesId);
 return `<section class="season-banner"><span>${SEASON_STAGES[g.stage]} · MATCH ${series.games.length+1} · ${seriesFormat(series)}</span><h2>${series.high} <b>${series.winsHigh}–${series.winsLow}</b> ${series.low}</h2><p>${g.home===managerClub()?'Hemmaplan':'Bortaplan'} · ${series.aggregate?'Första matchen slutar efter 60 minuter. Returen får sudden death bara vid lika sammanlagt resultat.':'Förlängning avgörs med sudden death, utan straffläggning.'}</p><button class="btn secondary" onclick="trainingOpen('training')">Återhämtning & matchplanering</button></section>`;
}
function careerRecordsView(){
 const h=ensureCareerHistory(),rows=Object.values(h.records||{}).sort((a,b)=>b.value-a.value);
 return `<section class="season-archive"><h2>Karriärrekord</h2>${rows.map(r=>`<div class="row"><span>${trainingSafe(r.label)}</span><strong>${trainingSafe(r.holder)} · ${Number(r.value).toLocaleString('sv-SE')}${r.club?' · '+trainingSafe(r.club):''}</strong></div>`).join('')||'<p>Rekord börjar registreras när karriären producerar nya milstolpar.</p>'}<h3>Senaste historiska händelser</h3>${h.events.slice(0,12).map(e=>`<p>${e.date?calText(e.date):seasonLabel(e.year)} · ${trainingSafe(e.title)}${e.detail?' · '+trainingSafe(e.detail):''}</p>`).join('')||'<p>Inga händelser registrerade ännu.</p>'}</section>`;
}
function seasonOverview(){ensureSeason();const s=state.season;if(!s)return '';return `<section class="season-strip"><span>${state.calendar?calText(state.calendar.date)+' · ':''}${seasonLabel()} · ${s.phase==='regular'?'GRUNDSERIE':s.phase==='playoffs'?SEASON_STAGES[s.stage]:s.phase==='preseason'?'FÖRSÄSONG':'SÄSONGSAVSLUT'}</span><button class="btn secondary" onclick="trainingOpen('season')">Säsong & karriärhistorik →</button></section>`;}
function seasonView(){
 if(preseasonPlan()?.pending)return preseasonPlanningView();
 if(state.live?.delegatedFriendly&&!state.live.finished)return preseasonProgressView();
 ensureSeason();const s=state.season;
 const series=(s.series||[]).filter(x=>(x.league||leagueOf(x.high))===leagueOf()),latest=s.archive[0],current=series.filter(x=>x.stage===s.stage);
 return `<section class="season-page"><header class="daily-heading hm-page-heading"><div><span class="career-eyebrow">DIN KARRIÄR · ${seasonLabel()}</span><h1>${s.phase==='preseason'?'Bygg nästa års lag.':s.phase==='review'?'En säsong att minnas.':s.phase==='playoffs'?'Vägen till guldet.':'En lång säsong. Ett mål.'}</h1><p>${s.phase==='regular'?'52 omgångar, sedan väntar slutspelet.':s.phase==='playoffs'?'Följ serierna, justera matchplanen och fördela krafterna.':s.phase==='review'?`${s.champion} är mästare ${seasonLabel()}.`:'Förnya avtal, värva och ge nästa generation chansen.'}</p></div><button class="btn secondary" onclick="trainingOpen('home')">Klubbkontoret</button></header>
 ${s.phase==='regular'?`<div class="season-banner"><h2>Grundserien</h2><p>${team(managerClub()).gp} av 52 matcher spelade. Plats ${regularTable().findIndex(t=>t.name===managerClub())+1}.</p><button class="btn" onclick="managerContinue()">Fortsätt säsongen →</button></div>`:''}
 ${s.phase==='playoffs'?`<div class="season-banner"><h2>${SEASON_STAGES[s.stage]}</h2><p>${currentSeasonFixture()?`Nästa motståndare: ${opponent()}.`:'Ditt lag spelar inte i nästa slutspelsomgång.'}</p><button class="btn" onclick="${currentSeasonFixture()?'managerContinue()':'watchRemainingPlayoffs()'}">${currentSeasonFixture()?'Förbered nästa match':'Följ slutspelet till nästa händelse'} →</button></div>`:''}
 ${series.length?`<div class="season-bracket">${Object.entries(SEASON_STAGES).map(([stage,name])=>`<section><h2>${name}</h2>${series.filter(x=>x.stage===stage).map(x=>`<article class="series-card ${[x.high,x.low].includes(managerClub())?'own-series':''}"><div><strong>${x.high}</strong><b>${x.winsHigh}</b></div><div><strong>${x.low}</strong><b>${x.winsLow}</b></div><p>${x.winner?`${x.winner} ${x.stage==='final'?'är mästare':'vidare'}`:seriesFormat(x)}</p><details><summary>Matcher</summary>${x.games.map(g=>`<p>${g.home} ${g.homeGoals}–${g.awayGoals} ${g.away}</p>`).join('')||'<p>Ingen match spelad.</p>'}</details></article>`).join('')||'<p>Avgörs efter föregående omgång.</p>'}</section>`).join('')}</div>`:''}
 ${s.phase==='review'?(()=>{const review=seasonReviewPackage(latest||{});return `<section class="season-review"><h2>Säsongsavslutning</h2>${seasonAwardsShowcase(review.awards)}<h3>Styrelsens utvärdering</h3>${boardGoalsHTML(s.boardResult,true)}<h3>Inför sommaren</h3><div class="career-finances"><div><span>Utgående kontrakt</span><strong>${review.expired.length}</strong></div><div><span>Klubbprojekt</span><strong>${trainingSafe(review.project.name)} · ${review.project.maturity}%</strong></div><div><span>Spelarvärlden</span><strong>${review.world?review.world.retired+' pensioneringar':'Avslutas vid säsongsskiftet'}</strong></div></div>${seasonMovementView(review.movement)}${review.project.milestone?`<p>Projektets valda milstolpe: <strong>${trainingSafe(review.project.milestone)}</strong>.</p>`:''}<details><summary>Rekordbild efter säsongen</summary>${careerRecordsView()}</details><button class="btn" onclick="beginPreseason()">Inled offseason ${seasonLabel(s.year+1)} →</button></section>`})():''}
 ${s.phase==='preseason'?preseasonDeskView()+preseasonView():preseasonPlan()?.report?preseasonDeskView():''}
 <details class="league-season-archive"><summary>Tidigare säsonger & karriärhistorik</summary>${careerHistoryView()}${careerRecordsView()}<section class="season-archive"><h2>Karriärhistorik</h2>${s.archive.map(a=>`<details><summary>${seasonLabel(a.year)} · Mästare: ${a.champion} · ${a.club}, plats ${a.position}</summary><p>Styrelsens mål: ${a.goals.filter(g=>g.met).length}/${a.goals.length} uppnådda. Spelarstatistiken nedan omfattar hela säsongen inklusive slutspel.</p>${a.awards?.length?`<h3>Utmärkelser</h3>${a.awards.map(x=>`<div class="row"><span>${trainingSafe(x.title)}</span><strong>${trainingSafe(x.name)} · ${trainingSafe(x.club)}</strong></div>`).join('')}`:''}${[...a.players].sort((p,q)=>(q.goals+q.assists)-(p.goals+p.assists)).map(p=>`<div class="row"><span>${p.name}</span><strong>${p.goals} mål · ${p.assists} assist · ${p.development} attributsteg</strong></div>`).join('')}<h3>Sluttabell</h3>${a.standings.map((t,i)=>`<div class="row"><span>${i+1}. ${t.name}</span><b>${t.pts} p</b></div>`).join('')}</details>`).join('')||'<p>Avslutade säsonger sparas här.</p>'}</section></details><p class="training-note">${swissCareer()?swissRulesText():'SHL och Hockeyallsvenskan spelar parallellt. Allsvenska mästaren går upp; förloraren i SHL-kvalet går ned. Se Ligavärlden för båda tabellerna.'}</p></section>`;
}
function preseasonView(){const s=state.season,expired=managerRoster().filter(p=>p.contractYears<=0);return `<section class="season-review"><h2>Försäsong ${seasonLabel()}</h2><div class="career-finances"><div><span>Ny tilldelning</span><strong>${careerMoney(s.grant)}</strong></div><div><span>Ny lönebudget</span><strong>${careerMoney(s.nextWageLimit)}</strong></div></div><p>Nuvarande årslöner: ${careerMoney(annualWageCost())}. ${annualWageCost()>s.nextWageLimit?'Du ligger över lönebudgeten. Du kan starta säsongen, men styrelsens ekonomimål kräver att lönerna minskar.':''} ${s.archive.length?'Spelarna har blivit ett år äldre. ':''}</p>${seasonLaunchChecklistView()}<h3 id="preseason-contracts">Utgående kontrakt</h3>${expired.map(p=>`<div class="preseason-player"><strong>${p.name} · ${p.pos}</strong><div><button class="btn secondary" onclick="preseasonRenew('${p.id}')">Förhandla nytt avtal</button><button class="btn secondary" onclick="releaseExpiredPlayer('${p.id}')">Avsluta avtalet</button></div></div>`).join('')||'<p>Alla spelare har giltiga kontrakt.</p>'}<h3>Flytta upp juniorer</h3><p>Treårsavtal, 350 000 kr per år. Juniorerna är skapade spelare.</p><div class="training-presets">${['MV','B','C','VF','HF'].map(pos=>`<button onclick="recruitAcademyPlayer('${pos}')">+ ${pos}</button>`).join('')}</div><h3>Gemensam marknad för kontraktslösa</h3>${s.freeAgents.slice(0,12).map(p=>`<div class="preseason-player"><span>${p.name} · ${p.pos}</span><button class="btn secondary" onclick="signSeasonFreeAgent('${p.id}')">Förhandla avtal</button></div>`).join('')||'<p>Inga spelare i listan.</p>'}<button class="btn secondary" onclick="trainingOpen('transfers')">Öppna rekrytering</button><p role="status">${s.message||''}</p><p>Grundserien kan startas från 7 september. Fram till dess följer du lagets dagsprogram i kalendern.</p><button class="btn" onclick="launchSeason()" ${seasonLaunchChecklist().some(x=>!x.done)?'disabled':''}>Godkänn truppen och starta grundserien →</button></section>`;}

function signSeasonFreeAgent(id){if(state.season?.phase!=='preseason'||!worldIsFree(id))return;recruitOpen(id);}
