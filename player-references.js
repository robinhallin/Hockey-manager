"use strict";

// Presentation resolver only. Never use an archived identity to authorize a deal.
function playerIdentity(id){
 const active=findPlayerAnywhere(id);
 if(active)return {player:active,active:true,club:getPlayerClub(id)};
 const junior=(state.juniors?.roster||[]).find(p=>samePlayerId(p.id,id));
 if(junior)return {player:junior,active:true,junior:true,club:managerClub()};
 for(const [club,team] of Object.entries(state.clubAI?.clubs||{})){
  const player=(team.academy?.roster||[]).find(p=>samePlayerId(p.id,id));
  if(player)return {player,active:true,restricted:true,club};
 }
 const pool=(state.international?.pool||[]).find(p=>samePlayerId(p.id,id));
 if(pool)return {player:pool,active:true,restricted:true,club:'Internationell juniorpool'};
 const external=(state.loans?.external||[]).find(p=>samePlayerId(p.id,id));
 if(external)return {player:external,active:false,external:true,club:external.club};
 const archived=Object.values(state.playerArchive||{}).find(p=>samePlayerId(p.id,id));
 if(archived)return {player:archived,active:false,club:archived.club};
 // Old saves: recover only evidence carrying an ID; never infer identity from names.
 const event=(state.playerWorld?.events||[]).find(p=>samePlayerId(p.id,id));
 if(event)return {player:event,active:false,club:event.club};
 for(const ledger of [state.leagueStatistics,...(state.leagueStatistics?.archives||[])]){
  const row=Object.values(ledger?.rows||{}).find(p=>samePlayerId(p.id,id));
  if(row)return {player:row,active:false,club:row.club};
 }
 for(const match of state.analysis?.matches||[]){
  const row=[...(match.performance?.rows||[]),...(match.players||[])].find(p=>samePlayerId(p.id,id));
  if(row)return {player:{id:row.id,name:row.name,pos:row.pos},active:false,club:row.club||match.club};
 }
 for(const match of state.juniors?.matches||[]){
  const row=(match.players||[]).find(p=>samePlayerId(p.id,id));
  if(row)return {player:{id:row.id,name:row.name,pos:row.pos},active:false,club:match.club||null};
 }
 for(const draft of [state.nhl?.draft,...(state.nhl?.history||[])]){
  const pick=(draft?.picks||[]).find(p=>samePlayerId(p.id,id));
  if(pick)return {player:{id:pick.id,name:pick.name,pos:pick.pos},active:false,club:pick.origin};
 }
 return null;
}

function playerReference(id,label){
 const identity=playerIdentity(id),name=label??identity?.player.name??'Okänd spelare';
 if(id===null||id===undefined)return trainingSafe(name);
 const action=`deskOpenPlayer(${JSON.stringify(id)});return false;`;
 return `<a class="player-reference" href="#player/${encodeURIComponent(String(id))}" data-player-id="${trainingSafe(String(id))}" onclick="${trainingSafe(action)}">${trainingSafe(name)}</a>`;
}

// Structured prose is explicit: [{text:'...'}, {playerId:'...',text:'Name'}].
// Legacy strings stay text. No name matching or generated markup is interpreted.
function playerReferenceText(parts){
 if(!Array.isArray(parts))return trainingSafe(parts??'');
 return parts.map(part=>typeof part==='string'?trainingSafe(part):part?.playerId!==undefined?playerReference(part.playerId,part.text):trainingSafe(part?.text??'')).join('');
}
function playerMention(p){return {playerId:p.id,text:p.name};}
function playerHeadline(p,suffix){return [playerMention(p),suffix];}
function referencePlainText(parts){return Array.isArray(parts)?parts.map(p=>typeof p==='string'?p:p?.text??'').join(''):String(parts??'');}
function matchEventReference(e){
 if(e.type==='penalty'&&e.penaltyId&&e.playerId!=null)return playerReference(e.playerId,e.playerName)+' · '+e.minutes+' min · '+trainingSafe(e.label||e.kind)+(e.affectsStrength===false?' · personlig utvisning':'');
 if(e.type==='goal')return (e.scorerId!=null?playerReference(e.scorerId,e.scorer||'Målskytt'):playerReferenceText(e.textParts||e.text))+(Number.isFinite(e.own)&&Number.isFinite(e.against)?' · '+e.own+'–'+e.against:'')+(e.assists?.length?' · Assist: '+e.assists.map(p=>playerReference(p.id,p.name)).join(', '):'');
 return playerReferenceText(e.textParts||e.text)+(e.playerId!=null?' · '+playerReference(e.playerId,e.playerName):'');
}
function playerMatchRecords(id){
 return (state.analysis?.matches||[]).filter(m=>m.finished).flatMap(match=>{
  const performance=match.performance?.rows?.find(p=>samePlayerId(p.id,id));
  const row=performance||(match.players||[]).find(p=>samePlayerId(p.id,id));
  return row&&row.seconds>0?[{match,row,performance}]:[];
 });
}
function playerPerformanceView(id,selection=null){
 const records=selection??playerMatchRecords(id).slice(0,10);
 return '<section class="fm-panel"><h2>'+ (selection?'Registrerade matcher i urvalet':'Senaste registrerade matcher')+'</h2><p>'+(selection?'Avslutade matcher som matchar dina filter.':'Högst tio avslutade matcher ur ditt rapportarkiv, inklusive träningsmatcher.')+' Urvalet är inte hela spelarens karriär. Betygen avser respektive match, inte spelarens förmåga eller potential.</p>'+
 (records.length?'<div class="workspace-table"><table><thead><tr><th>Match / rapport</th><th>Representerad klubb</th><th>Sammanhang</th><th>Istid</th><th>Mål + assist</th><th>Skott</th><th>Matchbetyg</th></tr></thead><tbody>'+records.map(({match:m,row:r,performance:p})=>{
  const action='matchesOpenReport('+JSON.stringify(m.id)+');return false;';
  return '<tr><td><a class="player-reference" href="#match/'+encodeURIComponent(m.id)+'" onclick="'+trainingSafe(action)+'">'+trainingSafe(m.club)+' '+m.own+'–'+m.against+' '+trainingSafe(m.opponent)+'</a><small>'+trainingSafe(m.date||String(m.year))+'</small></td><td>'+clubReference(r.club||m.club,{year:m.year})+'</td><td>'+trainingSafe(String(m.year))+' · '+trainingSafe(m.stage||'Tävlingsfas saknas')+(m.partial?' · Delvis registrerad':'')+'</td><td>'+analysisTime(r.seconds)+'</td><td>'+(r.goals??'—')+' + '+(r.assists??'—')+'</td><td>'+(r.shots??'—')+'</td><td>'+performanceRating(p)+'</td></tr>';
 }).join('')+'</tbody></table></div>':'<p>Inga matchrapporter med registrerad istid för den här spelaren.</p>')+'<p>Spelformsspecifik istid saknas i detta underlag; inga PP/BP-minuter uppskattas.</p></section>';
}

function playerJuniorHistoryView(id){
 const records=(state.juniors?.matches||[]).flatMap(m=>{const p=(m.players||[]).find(p=>samePlayerId(p.id,id));return p&&p.seconds>0?[{m,p}]:[];});
 if(!records.length)return '';
 return '<h3>Registrerade juniormatcher</h3><ul>'+records.map(({m,p})=>'<li>'+trainingSafe(m.date||String(m.year??'År saknas'))+' · '+(m.club?clubReference(m.club,{year:m.year}):'Representerad klubb ej registrerad')+' · Mot '+trainingSafe(m.opponent||'Motstånd saknas')+' · '+Math.floor(p.seconds/60)+' min · '+(p.goals??'—')+' mål + '+(p.assists??'—')+' assist</li>').join('')+'</ul>';
}

function playerHistoryView(id){
 const rows=[];
 for(const ledger of [state.leagueStatistics,...(state.leagueStatistics?.archives||[])]){
  for(const [key,row] of Object.entries(ledger?.rows||{})){
   if(!samePlayerId(row.id,id))continue;
   let context=[];try{context=JSON.parse(key);}catch{}
   rows.push({year:ledger.year,stage:context[0],league:context[1],...row});
  }
 }
 const player=findPlayerAnywhere(id),events=(state.playerWorld?.events||[]).filter(e=>samePlayerId(e.id,id)),career=careerHistoryPlayer(player||{id,careerEvents:[]}).filter(e=>e.type!=='trait'||e.club===managerClub()&&profileTraitPlayer(id)),honours=player?.honours||[];
 const pickEntries=[state.nhl?.draft,...(state.nhl?.history||[])].flatMap(d=>(d?.picks||[]).filter(p=>samePlayerId(p.id,id)).map(p=>[String(p.year)+':'+String(p.overall),p]));
 const picks=[...new Map(pickEntries).values()];
 const draftHistory=picks.length?'<h3>Registrerad NHL-draft</h3><ul>'+picks.map(p=>'<li>'+trainingSafe(String(p.year??'År saknas'))+' · '+trainingSafe(p.club||'Klubb saknas')+' · Val '+trainingSafe(String(p.overall??'saknas'))+' · Från '+trainingSafe(p.origin||'Klubb saknas')+'</li>').join('')+'</ul>':'';
 return `<section class="fm-panel"><h2>Registrerad historik</h2><p>Klubben nedan är den spelaren representerade då. Saknade säsonger och uppgifter fylls inte i efterhand.</p>${draftHistory}${playerJuniorHistoryView(id)}${rows.length?`<div class="workspace-table"><table><thead><tr><th>Säsong</th><th>Liga / fas</th><th>Klubb</th><th>Matcher</th><th>Mål</th><th>Assist</th><th>Istid totalt</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${trainingSafe(String(r.year))}</td><td>${leagueReference(r.league,r.year)} · ${r.stage==='regular'?'Grundserie':r.stage==='playoffs'?'Slutspel / kval':'Ej registrerad'}</td><td>${clubReference(r.club,{year:r.year,league:r.league})}</td><td>${r.games??'—'}</td><td>${r.goals??'—'}</td><td>${r.assists??'—'}</td><td>${Number.isFinite(r.seconds)?Math.round(r.seconds/60)+' min':'—'}</td></tr>`).join('')}</tbody></table></div>`:'<p>Ingen säsongsstatistik registrerad i det europeiska ligaregistret.</p>'}${honours.length?`<h3>Meriter</h3><ul>${honours.map(h=>`<li>${seasonLabel(h.year)} · <strong>${trainingSafe(h.title)}</strong>${h.detail?' · '+trainingSafe(h.detail):''}</li>`).join('')}</ul>`:''}${career.length?`<h3>Karriärminnen</h3><ul>${career.map(e=>`<li>${e.date?calText(e.date):seasonLabel(e.year)} · ${e.club?clubReference(e.club,{year:e.year}):''} · <strong>${trainingSafe(e.title)}</strong>${e.detail?' · '+trainingSafe(e.detail):''}</li>`).join('')}</ul>`:''}${events.length?`<h3>Spelarvärld</h3><ul>${events.map(e=>`<li>${e.year} · ${clubReference(e.club,{year:e.year})} · ${trainingSafe(e.reason)}</li>`).join('')}</ul>`:'<p>Inga övriga registrerade händelser.</p>'}</section>`;
}

function historicalPlayerView(id){
 const identity=playerIdentity(id),p=identity?.player;
 if(identity?.junior)return '<article class="fm-profile"><button class="fm-back" onclick="deskBack(\'juniors\')" aria-label="Tillbaka till föregående vy">←</button>'+juniorProfile(p)+profileDevelopmentChart(p)+profileTraitPanel(p)+playerHistoryView(p.id)+'</article>';
 if(identity?.restricted)return '<article class="fm-profile"><button class="fm-back" onclick="deskBack(\'nhl\')" aria-label="Tillbaka till föregående vy">←</button><h1>'+trainingSafe(p.name)+'</h1><p>'+trainingSafe(identity.club)+' · '+trainingSafe(p.pos)+' · '+p.age+' år</p><p>Spelaren finns i juniorvärlden men ingår inte i seniorernas rekryteringsmarknad. Interna attribut, potential, träningsdata och hälsa är inte tillgängliga här.</p>'+playerPerformanceView(id)+playerHistoryView(id)+'</article>';
 return `<article class="fm-profile"><header class="fm-profile-header"><button class="fm-back" onclick="deskBack('leagueStats')" aria-label="Tillbaka till föregående vy">←</button><div><h1>${trainingSafe(p?.name||'Spelaruppgifter saknas')}</h1><p>${p?trainingSafe(p.pos||'Position ej registrerad')+' · Senast registrerad klubb: '+trainingSafe(identity.club||'Saknas'):'Spelar-ID: '+trainingSafe(String(id))}</p></div></header><p>${p?.status==='retire'?'Pensionerad.':p?.status==='inactive'?'Lämnat den bevakade marknaden.':identity?.external?'Registrerad utanför den svenska rekryteringsmarknaden.':'Ingen aktiv spelarpost finns tillgänglig.'} Aktuell form, hälsa, attribut och avtal är inte tillgängliga. ${playerLoan(p)?'Följ eller återkalla lånet i lånecentralen.':'Inga spelaråtgärder kan utföras här.'}</p>${playerLoan(p)?loanPlayerPanel(p):''}${p?.research?haResearchPanel(p):''}${playerPerformanceView(id)}${playerHistoryView(id)}</article>`;
}

const PROFILE_PANELS=[
 ['overview','Översikt'],['attributes','Egenskaper'],['report','Rapporter'],
 ['performance','Statistik'],['development','Utveckling'],['health','Hälsa'],
 ['person','Personligt'],['contract','Kontrakt'],['history','Historik']
];

function playerProfilePeers(p,club){
 const team=state.clubRosters?.[club]||(naActive(p)?(state.northAmerica?.abroad||[]).filter(q=>naActive(q)&&naLocation(q)===club):[]);
 const roster=team.some(q=>samePlayerId(q.id,p.id))?team:[];
 return [...roster].sort((a,b)=>a.name.localeCompare(b.name,'sv')||String(a.id).localeCompare(String(b.id)));
}
function playerProfileStep(direction){
 if(![-1,1].includes(direction)||!['player','marketPlayer'].includes(state.page))return false;
 const p=findPlayerAnywhere(state.page==='player'?state.selectedPlayer:state.selectedMarketPlayer);
 if(!p)return false;
 const peers=playerProfilePeers(p,getPlayerClub(p.id));
 const next=peers[peers.findIndex(q=>samePlayerId(q.id,p.id))+direction];
 if(!next)return false;
 // Browsing a roster replaces the current profile, keeping Back tied to the originating list.
 state.selectedPlayer=next.id;state.selectedMarketPlayer=next.id;
 state.page=isOwnPlayer(next)?'player':'marketPlayer';
 render();deskBrowserBefore();queueInterfaceSave();
 const intended=document.getElementById(direction<0?'profile-prev':'profile-next');
 (intended&&!intended.disabled?intended:document.getElementById('profile-player-name'))?.focus?.({preventScroll:true});
 return true;
}
function playerProfileHeader(p,club){
 const own=isOwnPlayer(p),peers=playerProfilePeers(p,club),position=peers.findIndex(q=>samePlayerId(q.id,p.id));
 const nation={SWE:'🇸🇪',FIN:'🇫🇮',CAN:'🇨🇦',USA:'🇺🇸',CZE:'🇨🇿',NOR:'🇳🇴',SUI:'🇨🇭',GER:'🇩🇪',SVK:'🇸🇰',DEN:'🇩🇰'}[p.nationality]||'';
 const height=p.heightCm??p.research?.height,weight=p.weightKg??p.research?.weight,hand=scoutingHand(p);
 const facts=[p.pos, Number.isFinite(p.age)?p.age+' år':'',p.nationality,nation,
  Number.isFinite(height)?height+' cm':'',Number.isFinite(weight)?weight+' kg':'',
  p.handedness==='L'?'Vänsterfattad':p.handedness==='R'?'Högerfattad':''].filter(Boolean).map(trainingSafe).join(' · ');
 const privateStatus=own?`<div class="profile-private"><small>Fysisk status</small><strong>${Number.isFinite(p.fatigue)?Math.round(100-Math.max(0,Math.min(100,p.fatigue)))+' %':'Ej registrerad'}</strong><small>Trivsel</small><strong>${Number.isFinite(p.happiness)?Math.round(p.happiness)+' %':'Ej registrerad'}</strong></div>`:'';
 const term=own&&Number.isInteger(p.contractYears)&&p.contractYears>0?`<small>Avtal · ${p.contractYears} år kvar</small>`:'';
 return `<header class="fm-profile-header profile-identity"><button type="button" class="fm-back" onclick="deskBack('squad')" aria-label="Tillbaka till föregående vy">←</button>${playerAvatar(p)}<div class="profile-name"><div class="profile-club">${club?clubReference(club):'Klubb saknas'}</div><h1 id="profile-player-name" tabindex="-1">${Number.isInteger(p.jerseyNumber)?'<small>#'+p.jerseyNumber+'</small> ':''}${trainingSafe(p.name)}</h1><p>${facts}</p>${term}</div><div class="fm-profile-rating"><small>Förmåga</small>${assessmentBadge(p)}<small>Potential · prognos</small>${assessmentBadge(p,true)}</div>${privateStatus}${peers.length>1?`<nav class="profile-roster-nav" aria-label="${state.clubRosters?.[club]?'Bläddra i spelarens trupp':'Bläddra bland bevakade spelare i klubben'}"><button type="button" id="profile-prev" aria-label="Föregående spelare" onclick="playerProfileStep(-1)" ${position<=0?'disabled':''}>‹</button><small>${position+1}/${peers.length}</small><button type="button" id="profile-next" aria-label="Nästa spelare" onclick="playerProfileStep(1)" ${position>=peers.length-1?'disabled':''}>›</button></nav>`:''}</header>`;
}
function playerLineupAssignments(id){
 const p=managerRoster().find(q=>samePlayerId(q.id,id));if(!p)return [];
 const units=[
  ['goalie',[state.lines?.goalie]],['backup',[state.matchSelection?.backup]],
  ['forwards',state.lines?.forwards||[]],['defense',state.lines?.defense||[]],
  ...TACTICS_UNITS.map(key=>[key,state.specialTeams?.[key]||[]])
 ];
 return units.flatMap(([type,ids])=>ids.flatMap((player,index)=>samePlayerId(player,id)?
  [{type,index,label:type==='goalie'?'Startmålvakt':type==='backup'?'Reservmålvakt':type==='forwards'?'Kedja '+(Math.floor(index/3)+1)+' · '+['VF','C','HF'][index%3]:type==='defense'?'Backpar '+(Math.floor(index/2)+1)+' · '+(index%2?'HB':'VB'):tacticsUnitLabel(type)}]:[]));
}
function playerLineupContext(id,type=null,index=null){
 const p=managerRoster().find(q=>samePlayerId(q.id,id));if(!p)return false;
 const slots=playerLineupAssignments(id);
 if(type!==null&&!slots.some(x=>x.type===type&&x.index===index))return false;
 if(type===null){
  const first=slots[0];type=first?.type||(p.pos==='MV'?'goalie':p.pos==='B'?'defense':'forwards');
  index=first?.index??(p.pos==='C'?1:p.pos==='HF'?2:0);
 }
 deskNavigate('lines');
 if(TACTICS_UNITS.includes(type)){
  lineupWorkspace='special';specialSelect(type,index);
 }else{
  lineupWorkspace='even';lineupUI.slot={type,index};lineupUI.query='';lineupUI.picker=false;
  lineupUI.player=tacticsId(type,index);
  if(type==='forwards')lineupUI.line=Math.floor(index/3);
  if(type==='defense')lineupUI.pair=Math.floor(index/2);
  render();document.querySelector('[data-lineup-slot="'+type+'-'+index+'"] .tw-pick')?.focus?.({preventScroll:true});
 }
 deskBrowserBefore();queueInterfaceSave();return true;
}
function playerUsageStrip(p){
 const slots=playerLineupAssignments(p.id), action=(type,index)=>trainingSafe('playerLineupContext('+[String(p.id),type,index].map(value=>JSON.stringify(value)).join(',')+')');
 return `<section class="hm-player-usage" aria-label="Spelarens matchroller"><header><strong>Spelarens matchroller</strong><small>${slots.length?'Nuvarande uttagning. Länkarna ändrar inget.':'Spelaren saknar plats i de valda formationerna.'}</small></header><nav data-hm-axis aria-label="Öppna spelarens platser">${slots.length?slots.map(x=>`<button type="button" id="hm-player-unit-${x.type}-${x.index}" onclick="${action(x.type,x.index)}">${trainingSafe(x.label)} ${deskIcon('arrow')}</button>`).join(''):`<button type="button" onclick="${trainingSafe('playerLineupContext('+JSON.stringify(String(p.id))+')')}">Granska möjliga platser ${deskIcon('arrow')}</button>`}</nav></section>`;
}
function playerProfileJump(key){
 if(!PROFILE_PANELS.some(([id])=>id===key)||!['player','marketPlayer'].includes(state.page))return false;
 const p=findPlayerAnywhere(state.page==='player'?state.selectedPlayer:state.selectedMarketPlayer);
 if(!p)return false;
 profileWorkspace.tab=key;
 if(!isOwnPlayer(p)&&key==='contract'&&recruitHub.panel==='report')recruitHub.panel=playerLoan(p)?'loan':'transfer';
 render();
 const content=document.getElementById('content');if(content)content.scrollTop=0;
 if(typeof window!=='undefined')window.scrollTo?.({top:0,behavior:'instant'});
 document.getElementById('hm-profile-jump-'+key)?.focus?.({preventScroll:true});
 deskBrowserBefore();queueInterfaceSave();return true;
}
function playerProfileTabs(p){
 const active=PROFILE_PANELS.some(([id])=>id===profileWorkspace.tab)?profileWorkspace.tab:'overview';
 return `<nav class="fm-tabs profile-nav" data-hm-axis aria-label="Spelarprofilens flikar">${PROFILE_PANELS.map(([key,label])=>`<button type="button" id="hm-profile-jump-${key}" aria-controls="profile-pane" ${active===key?'aria-current="page"':''} onclick="playerProfileJump('${key}')">${label}</button>`).join('')}</nav>`;
}
function playerProfileQuick(p,own){
 const compare=`<button type="button" class="btn secondary" onclick="${trainingSafe('scoutingCompare('+JSON.stringify(p.id)+')')}">${scoutDesk.compare.some(id=>samePlayerId(id,p.id))?'Ta bort ur jämförelse':'Jämför spelaren'} (${scoutDesk.compare.length}/4)</button>`;
 return `<div class="sc-actions profile-quick">${compare}${own?'<button type="button" class="btn secondary" onclick="playerProfileJump(\'development\')">Individuell träning</button><button type="button" class="btn secondary" onclick="playerProfileJump(\'contract\')">Hantera avtal</button>':'<button type="button" class="btn secondary" onclick="playerProfileJump(\'report\')">Scouting & rapport</button><button type="button" class="btn secondary" onclick="playerProfileJump(\'contract\')">Avtal & värvning</button>'}</div>`;
}
function playerProfilePage(p){
 const own=isOwnPlayer(p),club=getPlayerClub(p.id);
 const [tab,label]=PROFILE_PANELS.find(([id])=>id===profileWorkspace.tab)||PROFILE_PANELS[0];
 if(!own&&!samePlayerId(recruitHub.player,p.id)){
  recruitHub.player=p.id;
  recruitHub.panel=state.transferNegotiation&&samePlayerId(state.transferNegotiation.playerId,p.id)?'transfer':tab==='contract'?(playerLoan(p)?'loan':'transfer'):'report';
 }
 const unavailable=text=>'<section class="fm-panel"><h2>'+label+'</h2><p>'+text+'</p></section>';
 let body;
 switch(tab){
  case 'attributes':body=profileRoleWorkspace(p)+profileTraitPanel(p);break;
  case 'performance':body=profileStatsWorkspace(p);break;
  case 'history':body=playerHistoryView(p.id)+profileSeasonStats(p)+(own?internationalProfile(p)+nhlProfile(p):'');break;
  case 'health':body=own?profileHealthWorkspace(p):unavailable('Interna medicinska uppgifter är inte tillgängliga för externa spelare.');break;
  case 'development':body=own?profileDevelopmentChart(p)+trainingPlayerPanel(p)+profileTraitPanel(p):unavailable('Interna träningsrapporter är inte tillgängliga för externa spelare. Potential är en scoutbedömning.');break;
  case 'person':body=own?profilePpPanel(p)+playerProfileTabView(p,'person',true):unavailable('Interna samtal, relationer och trivsel är inte tillgängliga för externa spelare.');break;
  case 'report':body=own?playerProfileTabView(p,'report',true):assessmentPanel(p)+scoutingPlayerActions(p);break;
  case 'contract':body=own?profileContractSummary(p)+playerProfileTabView(p,'contract',true)+naReleaseView(p)+loanPlayerQuick(p):hubInspector(p);break;
  default:body=own?`<div class="profile-overview-template">${playerUsageStrip(p)}${playerProfileTabView(p,'overview',true)}<div class="profile-overview-journey">${journeyPlayerView(p)}</div></div>`:`<div class="rh-full-profile">${desktopAttributes(p)}<section class="fm-panel"><h2>Bedöm innan du värvar</h2><p>Rapporter visar vad scouterna vet och vad som ännu är osäkert. Kontakt, bud och lån hanteras under Kontrakt.</p>${scoutingPlayerActions(p)}</section></div>`;
 }
 return `<article class="fm-profile profile-workspace ${own?'':'recruit-hub'}"><div class="profile-mast">${playerProfileHeader(p,club)}${playerProfileTabs(p)}</div>${playerProfileQuick(p,own)}<section id="profile-pane" class="profile-pane" aria-labelledby="hm-profile-jump-${tab}">${body}</section>${['overview','report'].includes(tab)?coachSimilarView(p):''}${scoutDesk.compare.length?`<details class="fm-panel"><summary>Granska jämförelsen (${scoutDesk.compare.length} spelare)</summary>${profileRoleComparison(p)}${scoutingComparison()}</details>`:''}</article>`;
}
function loanPlayerQuick(p){
 return `<button type="button" class="btn secondary" onclick="${trainingSafe('hubStartLoan('+JSON.stringify(p.id)+')')}">Pröva utlåning</button>`;
}
function externalPlayerProfile(p){return playerProfilePage(p);}

function playerSearchResults(query){
 const needle=deskNormalizeSearch(query).trim();
 if(needle.length<2)return {players:[],clubs:[],total:0};
 const byId=new Map();
 const pools=[...Object.values(state.clubRosters||{}),state.playerWorld?.freeAgents||[],state.northAmerica?.abroad||[],state.juniors?.roster||[],...Object.values(state.clubAI?.clubs||{}).map(c=>c.academy?.roster||[]),state.international?.pool||[],state.loans?.external||[],Object.values(state.playerArchive||{})];
 for(const pool of pools)for(const p of pool)if(!byId.has(String(p.id)))byId.set(String(p.id),p);
 const words=needle.split(/\s+/);
 const matches=value=>{const key=deskNormalizeSearch(value);return words.every(word=>key.includes(word));};
 const players=[...byId.values()].filter(p=>matches(p.name));
 const clubs=Object.keys(state.clubRosters||{}).filter(matches);
 return {players:players.slice(0,30),clubs:clubs.slice(0,10),total:players.length+clubs.length};
}
function playerSearchResultMarkup(query){
 const results=playerSearchResults(query),destinations=deskFindResults(query);
 return query?`<p role="status">${results.total} spelare/klubbar · ${destinations.length} funktioner${results.total>results.players.length+results.clubs.length?' · Förfina sökningen för att se fler':''}</p>${destinations.length?'<h3>Funktioner</h3>'+deskDestinationView(destinations):''}${query.length<2?'<p>Skriv minst två tecken för att söka spelare och klubbar.</p>':''}<ul class="desk-entity-results">${results.players.map(p=>{const i=playerIdentity(p.id);return `<li>${playerReference(p.id,p.name)} <small>${trainingSafe(p.pos)} · ${p.age??'Ålder saknas'} · ${trainingSafe(i?.club||'Klubb saknas')}${i?.external?' · Utanför marknaden':i?.active?'':' · Historisk post'}</small></li>`;}).join('')}${results.clubs.map(c=>`<li><a class="player-reference" href="#club/${encodeURIComponent(c)}" onclick="${trainingSafe('openClubContext('+JSON.stringify(c)+');return false;')}">${trainingSafe(c)}</a><small>Klubb, trupp och matcher</small></li>`).join('')}</ul>${!results.total&&!destinations.length?'<p>Inga träffar. Prova ett kortare namn eller en funktion, till exempel scouting.</p>':''}`:'<h3>Genvägar i ditt arbetsflöde</h3>'+deskDestinationView(deskSearchSuggestions());
}
function playerSearchView(){
 const query=state.playerSearchQuery||'',open=navigationUI.searchOpen??Boolean(query);
 return `<details class="entity-search" ${open?'open':''} ontoggle="navigationUI.searchOpen=this.open" onkeydown="deskSearchKeys(event)"><summary aria-label="Sök spelare, klubbar och funktioner">Sök i spelet <kbd>Ctrl K</kbd></summary><div class="desk-search-body"><form onsubmit="event.preventDefault();deskSearchSubmit(this)"><label>Spelare, klubb eller funktion<input id="desk-search-input" type="search" name="entityQuery" maxlength="100" value="${trainingSafe(query)}" placeholder="Spelarnamn, powerplay eller budget" oninput="deskSearchLive(this.value)" aria-controls="desk-live-results"></label><button class="btn secondary">Sök</button><button type="button" class="btn secondary" onclick="deskSearchClear()">Rensa</button><button type="button" class="btn secondary" onclick="deskSearchClose()">Stäng sökningen</button></form><div id="desk-live-results">${playerSearchResultMarkup(query)}</div><small>↑ ↓ bland träffarna · Enter öppnar · Esc stänger</small></div></details>`;
}

const DESK_SCROLL_SELECTOR='#hm-career-surface, #content [data-scroll-key], #content [data-rd-scroll], #content [data-cd-scroll], #content .rh-table-scroll, #content .league-table-scroll, #content .fm-table-scroll, #content .dv-scroll, #content .lw-scroll, #content .special-candidate-list, #content .lineup-candidate-list, #squad-table-scroll, #locker-scroll, #inbox-message-list';
function deskScrollKey(el,index){
 return el.id?'id:'+el.id:el.dataset?.scrollKey?'key:'+el.dataset.scrollKey:el.dataset?.rdScroll?'recruit:'+el.dataset.rdScroll:el.dataset?.cdScroll?'club:'+el.dataset.cdScroll:'pos:'+index;
}
function deskWorkspaceContext(){
 return {matchUI:Object.fromEntries(['tab','target','coachMode','changesMode','editPlayers'].map(k=>[k,matchDesk[k]])),calendar:{month:calendarUI.month,date:calendarUI.date},inbox:{...inboxUI},worldLeague:state.world?.selected,
  clubBrowser:state.clubBrowser?{...state.clubBrowser}:null,nhl:{...nhlUI},worldUI:{...worldUI},na:{...naUI},nas:{...nasUI},nar:{...narUI},nation:state.international?.selected,
  analysis:state.analysis?Object.fromEntries(['selected','window','side','compareA','compareB'].map(key=>[key,state.analysis[key]])):null,
  // Comparison is a working selection, not a filter. Keep edits made inside profiles.
  scout:{list:scoutDesk.list,columns:scoutDesk.columns,horizon:scoutDesk.horizon},
  scrolls:[...document.querySelectorAll(DESK_SCROLL_SELECTOR)].map((el,index)=>({key:deskScrollKey(el,index),top:el.scrollTop,left:el.scrollLeft||0})),
  drafts:[...document.querySelectorAll('#content form')].map((form,index)=>({index,action:form.getAttribute('onsubmit'),fields:[...form.elements].filter(el=>el.name&&!['password','file','submit','button'].includes(el.type)).map(el=>({name:el.name,type:el.type,value:el.value,checked:el.checked}))}))};
}
function deskRestoreWorkspace(context){
 if(!context)return;
 state.clubBrowser=context.clubBrowser?{...context.clubBrowser}:null;
 Object.assign(nhlUI,context.nhl||{});
 Object.assign(matchDesk,context.matchUI||{});
 Object.assign(worldUI,context.worldUI||{});Object.assign(naUI,context.na||{});Object.assign(nasUI,context.nas||{});Object.assign(narUI,context.nar||{});
 if(state.international&&INT_NATIONS[context.nation])state.international.selected=context.nation;
 Object.assign(calendarUI,context.calendar||{});calendarUI.calendar=state.calendar;
 Object.assign(inboxUI,context.inbox||{});Object.assign(scoutDesk,context.scout||{});
 if(state.analysis&&context.analysis)Object.assign(state.analysis,context.analysis);
 if(context.worldLeague!==undefined&&state.world)state.world.selected=context.worldLeague;
}
function deskRestoreWorkspaceDOM(context){
 if(!context)return;
 const scrolls=[...document.querySelectorAll(DESK_SCROLL_SELECTOR)];
 const byKey=new Map(scrolls.map((el,index)=>[deskScrollKey(el,index),el]));
 for(const row of context.scrolls||[]){const el=row.key?byKey.get(row.key):scrolls[row.index];if(el){el.scrollTop=row.top;el.scrollLeft=row.left;}}
 const forms=document.querySelectorAll('#content form');
 for(const draft of context.drafts||[]){const form=forms[draft.index];if(!form||form.getAttribute('onsubmit')!==draft.action)continue;
  for(const field of draft.fields){const el=[...form.elements].find(el=>el.name===field.name&&el.type===field.type);if(el){el.value=field.value;el.checked=field.checked;}}
 }
}
