"use strict";

const PROFILE_PP_RULE={player:30,team:30,required:2,matches:3,days:21};
function profilePpCase(p){
 const item=p.profilePpPromise;
 return item?.club===managerClub()?item:null;
}
function profilePpAvailable(p){
 return Boolean(p&&isOwnPlayer(p)&&p.pos!=='MV'&&managerEmployed()&&!clubLocked()&&
  ['preseason','regular','playoffs'].includes(state.season?.phase)&&(!state.live||state.live.finished)&&medicalReady(p));
}
function profilePpTalk(id,choice){
 const p=managerRoster().find(q=>samePlayerId(q.id,id)),date=state.calendar?.date;
 if(!date||!profilePpAvailable(p)||!['listen','earn','promise'].includes(choice)||profilePpCase(p)?.status==='active')return false;
 if(p.profilePpTalk?.club===managerClub()&&calGap(p.profilePpTalk.date,date)<7)return false;
 ensureLocker();
 const club=managerClub();
 p.profilePpTalk={club,date,choice};
 if(choice==='promise'){
  p.profilePpPromise={club,start:date,end:calAdd(date,PROFILE_PP_RULE.days),status:'active',games:[]};
  socialRemember(p,'Ett löfte om powerplay','Minst 30 sekunder i powerplay i två av tre mätbara tävlingsmatcher. Ingen ändring av uppställningen gjordes.');
 }else{
  const title=choice==='listen'?'Du lyssnade utan att lova':'Powerplayplatsen får spelas till';
  const detail=choice==='listen'?'Spelaren fick veta att du följer hans insats. Ingen ny plats eller istid utlovades.':'Du betonade konkurrensen i powerplay. Ingen ny plats eller istid utlovades.';
  socialRemember(p,title,detail);
 }
 save();render();return true;
}
function profilePpResolve(p,q,status){
 const label={kept:'Powerplaylöftet infriades',broken:'Powerplaylöftet bröts',insufficient:'Powerplaylöftet gick inte att bedöma'}[status];
 const successes=q.games.filter(g=>g.seconds>=PROFILE_PP_RULE.player).length;
 q.status=status;q.resolvedDate=state.calendar.date;
 const before=p.social.trust,delta=status==='kept'?5:status==='broken'?-7:0;
 p.social.trust=trainingClamp(before+delta);
 const detail=`${successes} av ${q.games.length} mätbara matcher med minst 30 sekunder i powerplay.${status==='insufficient'?' För få mätbara möjligheter; förtroendet ändrades inte.':''}`;
 socialRemember(p,label,detail,p.social.trust-before);
 managerMessage('profilepp:'+p.id+':'+q.start,label,p.name+': '+detail,'Assisterande tränare',{link:'playerPersonal',playerId:p.id});
}
function profilePpAfterMatch(m){
 if(!m?.finished||m.friendly||m.partial||m.abandoned||m.ppEvidenceVersion!==1||m.strengthPartial||
    m.club!==managerClub()||!m.date||(m.strengthSeconds?.pp??0)<PROFILE_PP_RULE.team)return;
 for(const p of managerRoster()){
  const q=profilePpCase(p);
  if(q?.status!=='active'||m.date<q.start||m.date>q.end||q.games.some(g=>g.id===m.id))continue;
  const row=(m.players||[]).find(r=>samePlayerId(r.id,p.id));
  const seconds=row?.profilePpSeconds??0;
  if(!Number.isFinite(seconds)||seconds<0||seconds>m.strengthSeconds.pp+1)continue;
  // A later injury cannot erase powerplay time already earned in this match.
  if(seconds<PROFILE_PP_RULE.player&&!medicalReady(p))continue;
  q.games.push({id:m.id,date:m.date,opponent:m.opponent,seconds});
  const wins=q.games.filter(g=>g.seconds>=PROFILE_PP_RULE.player).length;
  if(wins>=PROFILE_PP_RULE.required)profilePpResolve(p,q,'kept');
  else if(q.games.length>=PROFILE_PP_RULE.matches)profilePpResolve(p,q,'broken');
 }
}
function profilePpDay(){
 if(!managerEmployed())return;
 for(const p of managerRoster()){
  const q=profilePpCase(p);
  if(q?.status==='active'&&state.calendar.date>q.end)profilePpResolve(p,q,q.games.length>=PROFILE_PP_RULE.required?'broken':'insufficient');
 }
}
function profilePpPanel(p){
 if(!isOwnPlayer(p)||p.pos==='MV')return '';
 const q=profilePpCase(p),open=profilePpAvailable(p),cooldown=p.profilePpTalk?.club===managerClub()&&calGap(p.profilePpTalk.date,state.calendar.date)<7;
 const labels={active:'Pågår',kept:'Infriat',broken:'Brutet',insufficient:'För lite matchunderlag'};
 const names=[['listen','Lyssna utan att lova'],['earn','Betona konkurrensen'],['promise','Lova en chans i powerplay']];
 const buttons=open&&!cooldown&&q?.status!=='active'?names.map(([key,label])=>`<button class="btn secondary" type="button" onclick="${trainingSafe('profilePpTalk('+JSON.stringify(p.id)+','+JSON.stringify(key)+')')}">${label}</button>`).join(''):'';
 return `<section class="fm-panel"><h2>Samtal om powerplay</h2><p>Ett löfte gäller minst 30 sekunder i powerplay i två av högst tre tävlingsmatcher med tillräckligt numerärt överläge. Redan spelad powerplaytid räknas även om spelaren skadas senare i matchen. En spelare som inte är spelklar belastas inte för för kort istid. Du väljer fortfarande uppställningen.</p>${q?`<p><b>${labels[q.status]}</b> · till och med ${calText(q.end)} · ${q.games.filter(g=>g.seconds>=30).length} uppfyllda av ${q.games.length} registrerade tillfällen</p>${q.games.length?`<ul>${q.games.map(g=>`<li>${calText(g.date)} · ${trainingSafe(g.opponent)} · ${analysisTime(g.seconds)} i PP</li>`).join('')}</ul>`:''}`:''}<div class="sc-actions">${buttons}</div>${q?.status==='active'?'<p>Du kan följa löftet här. Samtalet ändrar inte laguttagningen.</p>':!open?'<p>Samtalet är tillgängligt för skadefria egna utespelare mellan matcher.</p>':cooldown?'<p>Nytt samtal tidigast sju speldagar efter det senaste.</p>':''}</section>`;
}
function profileContractSummary(p){
 if(!isOwnPlayer(p))return '';
 const future=p.futureContract,known=Number.isFinite(p.salary)&&p.salary>=0;
 return `<section class="fm-panel"><h2>Nuvarande avtal</h2><dl class="profile-position-list"><dt>Grundlön per månad</dt><dd>${known?careerMoney(p.salary/12):'Ej registrerad'}</dd><dt>Grundlön per år</dt><dd>${known?careerMoney(p.salary):'Ej registrerad'}</dd><dt>Avtalsår kvar</dt><dd>${Number.isInteger(p.contractYears)?p.contractYears:'Ej registrerat'}</dd><dt>Agent</dt><dd>${trainingSafe(playerAgent(p).name)} · i spelet</dd></dl>${future&&future.buyer===managerClub()?`<p>Kommande avtal med klubben: ${Number.isInteger(future.years)?future.years:'—'} år.</p>`:''}<p>Bonusar och klausuler visas inte om de inte finns i avtalsmodellen.</p></section>`;
}
function validateProfilePromises(s){
 const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x));
 const label=x=>typeof x==='string'&&x.length>0&&x.length<=200;
 const fail=()=>{throw Error('Ogiltigt powerplaylöfte i sparfilen.');};
 const groups=[...Object.values(s.clubRosters||{}),s.juniors?.roster,s.playerWorld?.freeAgents,s.northAmerica?.abroad,s.loans?.external];
 for(const p of groups.flatMap(ps=>Array.isArray(ps)?ps:[])){
  const q=p?.profilePpPromise,t=p?.profilePpTalk;
  if(t!==undefined&&(!t||!label(t.club)||!date(t.date)||!['listen','earn','promise'].includes(t.choice)))fail();
  if(q===undefined)continue;
  if(!q||!label(q.club)||!date(q.start)||!date(q.end)||q.end!==calAdd(q.start,PROFILE_PP_RULE.days)||
    !['active','kept','broken','insufficient'].includes(q.status)||q.status!=='active'&&!date(q.resolvedDate)||
    !Array.isArray(q.games)||q.games.length>PROFILE_PP_RULE.matches)fail();
  const ids=new Set();
  for(const g of q.games){
   if(!g||!label(g.id)||ids.has(g.id)||!date(g.date)||g.date<q.start||g.date>q.end||!label(g.opponent)||
      !Number.isFinite(g.seconds)||g.seconds<0||g.seconds>7200)fail();
   ids.add(g.id);
  }
 }
}
