/* Detached roster, fixture and standings API; no access to live career storage. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./match'));else root.NewIceSeason=factory(root.NewIce);})(globalThis,function(api){
'use strict';
const {Match,STEP}=api;
const copy=v=>JSON.parse(JSON.stringify(v));
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
const unique=rows=>[...new Set(rows)].length===rows.length;
function seedFor(id){
 let s=2166136261;
 for(const c of String(id)){s^=c.codePointAt(0);s=Math.imul(s,16777619);}
 return s>>>0;
}
// Read-only translation of Hockey Manager player records and optional
// tacticalPlan (LW,C,RW and LD,RD order). No career globals are used.
function matchBackPairs(line,pair){
 const order=[0,1,2,0];
 if(!Number.isInteger(line)||line<0||line>3||!Number.isInteger(pair)||pair<0||pair>2||order[line]===pair)return order;
 // Swap pair assignments, so choosing a preference never drops a back pair.
 const from=order.indexOf(pair);[order[line],order[from]]=[order[from],order[line]];
 return order;
}
function adaptClub(name,roster,plan=null){
 if(typeof name!=='string'||!name.trim()||!Array.isArray(roster))throw TypeError('Ogiltig klubbtrupp');
 const eligible=roster.filter(p=>p&&p.id!=null&&typeof p.name==='string'&&p.available!==false&&!p.injured);
 const rank=(a,b)=>(b.overall??0)-(a.overall??0)||String(a.id).localeCompare(String(b.id));
 const sorted=eligible.slice().sort(rank),raw=new Map(sorted.map(p=>[String(p.id),p])),used=new Set();
 const pick=(pos,predicate)=>{
  const candidates=sorted.filter(p=>predicate(p)&&!used.has(String(p.id)));
  const x=candidates.find(p=>p.pos===pos)??candidates.find(p=>p.pos==='F')??candidates[0];
  if(!x)throw Error('För få tillgängliga spelare: '+name+' / '+pos);
  used.add(String(x.id));return x;
 };
 const demand=id=>{const p=raw.get(String(id));if(!p)throw Error('Spelaren saknas i uttagningen: '+id);return p;};
 const mapped=p=>{
  const a=p.attributes??{};
  const base=(Number.isFinite(p.overall)?p.overall:75)/100*.8;
  const scale=(...keys)=>{
   const nums=keys.map(k=>a[k]).filter(Number.isFinite);
   const v=nums.length?nums.reduce((s,n)=>s+n,0)/(20*nums.length):base;
   return +clamp(v,.18,.98).toFixed(3);
  };
  const phaseRoles=api.phaseRolesOf(p.pos==='MV'?null:plan?.phaseRoles?.[String(p.id)]);
  return {id:String(p.id),name:p.name,...(Object.keys(phaseRoles).length?{phaseRoles}:{}),...(p.social?{social:{sensitivity:p.social.sensitivity,trust:p.social.trust}}:{}),...(p.pos!=='MV'&&Object.hasOwn(api.matchTasks,plan?.matchTasks?.[String(p.id)])?{matchTask:plan.matchTasks[String(p.id)]}:{}),...(['quickShot','extraPass','holdPuck'].includes(p.profileTrait)?{puckTrait:p.profileTrait}:{}),...(p.injuryRisk?{injuryRisk:p.injuryRisk}:{}),...(p.medicalSeconds==null?{}:{medicalSeconds:p.medicalSeconds}),energy:Number.isFinite(p.fatigue)?clamp(100-p.fatigue,0,100):100,
   skill:{skate:scale('skating'),acceleration:scale('acceleration','skating'),edgework:scale('agility','skating','puckControl'),balance:scale('balance','strength','skating'),vision:scale('vision'),decisions:scale('decisions'),control:scale('puckControl'),lateral:scale('movement'),stamina:scale('stamina'),pass:scale('passing','vision','puckControl'),
    shot:scale('shooting','composure'),check:scale('checking','strength'),discipline:scale('discipline'),
    save:scale('reflexes','positioning','movement')}};
 };
 const attackers=p=>!['B','MV'].includes(p.pos);
 const shallow=plan?.allowShort&&(sorted.filter(attackers).length<12||sorted.filter(p=>p.pos==='B').length<6);
 let f,d,units;
 const goalieRef=plan?.goalie??plan?.starter;
 const g=goalieRef!=null&&raw.has(String(goalieRef))?demand(goalieRef):pick('MV',p=>p.pos==='MV');
 if(shallow){
  // Keep the existing available players. A short bench shares lines; it does not invent players or dress an injured skater.
  function pools(source,slots){
   const queue=[...source];
   const pickPos=pos=>{let j=queue.findIndex(p=>p.pos===pos);if(j<0)j=0;return queue.splice(j,1)[0];};
   if(queue.length<slots.length)throw Error('För få friska spelare för spel fem mot fem: '+name);
   const sets=slots.map(pos=>[pickPos(pos)]);
   while(queue.length){
    const p=queue.shift(),j=slots.indexOf(p.pos),min=sets.findIndex(a=>a.length===Math.min(...sets.map(b=>b.length)));
    sets[j>=0&&sets[j].length<=sets[min].length?j:min].push(p);
   }
   return sets;
  }
  const ff=pools(sorted.filter(attackers),['C','VF','HF']),dd=pools(sorted.filter(p=>p.pos==='B'),['B','B']);
  units=[0,1,2,3].map(i=>[...ff,...dd].map(set=>mapped(set[i%set.length])));
  f=ff.flat();d=dd.flat();
 }else{
  f=plan?.forwards?.length===12?plan.forwards.map(demand):Array.from({length:4},()=>['VF','C','HF'].map(role=>pick(role,attackers))).flat();
  d=plan?.defense?.length===6?plan.defense.map(demand):Array.from({length:6},()=>pick('B',p=>p.pos==='B'));
  units=matchBackPairs(plan?.backPairPreference?.line,plan?.backPairPreference?.pair).map((pair,l)=>[f[l*3+1],f[l*3],f[l*3+2],d[pair*2],d[pair*2+1]].map(mapped));
 }
 if(g.pos!=='MV'||[...f,...d].some(p=>p.pos==='MV')||!unique([...f,...d,g].map(p=>String(p.id))))throw Error('Dubblett eller felaktig målvakt i matchtruppen');
 const backup=g.medicalSeconds==null&&!g.injuryRisk?null:sorted.find(p=>p.pos==='MV'&&p!==g&&p.medicalSeconds==null);
 const base={id:name,name,lines:units,goalie:mapped(g),...(backup?{backupGoalie:mapped(backup)}:{}),plan:'balanced'};
 if(!['pp1','pp2','pk1','pk2'].some(key=>Array.isArray(plan?.[key])))return base;
 const regular=[...f,...d],skaters=sorted.filter(p=>p.pos!=='MV');
 const select=(key,size)=>{
  const desired=Array.isArray(plan[key])?plan[key].map(id=>raw.get(String(id))).filter(p=>p&&p.pos!=='MV'):[];
  return [...new Set([...desired,...regular,...skaters].map(p=>String(p.id)))].slice(0,size);
 };
 const special={pp:[select('pp1',5),select('pp2',5)],pk:[select('pk1',4),select('pk2',4)],styles:plan.specialStyles||{}};
 const ids=new Set(regular.map(p=>String(p.id)));
 const extras=[...new Set([...special.pp.flat(),...special.pk.flat()])].filter(id=>!ids.has(id)).map(id=>{
  const p=raw.get(id);return {...mapped(p),role:({B:'LD',C:'C',VF:'LW',HF:'RW'})[p.pos]||'C'};
 });
 if(extras.length>8)throw Error('För många extra utespelare i matchtruppen');
 return {...base,special,extras};
}
// Domestic ranking: national series rules 5:7 D. Compute each tied mini-table
// once so comparisons remain transitive even when three teams beat each other.
function domesticTableOrder(teams,games,year){
 const score=(a,b)=>b.pts-a.pts||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf;
 const sorted=teams.slice().sort(score),ordered=[];
 for(let i=0;i<sorted.length;){
  let j=i+1;while(j<sorted.length&&score(sorted[i],sorted[j])===0)j++;
  const group=sorted.slice(i,j);i=j;
  if(group.length<2){ordered.push(...group);continue;}
  const mini=new Map(group.map(t=>[t.name,{pts:0,gf:0,ga:0}]));
  let mutual=0;
  for(const g of games){
   if(!g.played||g.seriesId||!mini.has(g.home)||!mini.has(g.away)||!Number.isInteger(g.homeGoals)||!Number.isInteger(g.awayGoals))continue;
   mutual++;
   const a=mini.get(g.home),b=mini.get(g.away);
   a.gf+=g.homeGoals;a.ga+=g.awayGoals;b.gf+=g.awayGoals;b.ga+=g.homeGoals;
   if(g.homeGoals===g.awayGoals){a.pts++;b.pts++;}
   else{
    const [win,lose]=g.homeGoals>g.awayGoals?[a,b]:[b,a];
    const extended=g.overtime||g.shootout;
    win.pts+=extended?2:3;lose.pts+=extended?1:0;
   }
  }
  if(mutual)group.sort((a,b)=>score(mini.get(a.name),mini.get(b.name))||
   // Keep the unresolved draw stable across saves rather than letting it
   // change the bracket every time the league table is opened.
   seedFor(year+':table:'+a.name)-seedFor(year+':table:'+b.name));
  ordered.push(...group);
 }
 return ordered;
}
function makeFixture({id,home,away,mode='league',competition=null,seed=null,periodSeconds=1200,overtimeSeconds=null,movementVersion=1,puckPhysicsVersion=1,decisionVersion=1,offPuckVersion=1,entryVersion=1,zoneVersion=1,shotModelVersion=1,restartVersion=1,staminaVersion=1,specialPlanVersion=1,taskVersion=1,coachReadVersion=1,benchVoiceVersion=1,intermissionVersion=1,calibrationVersion=1,orderFairnessVersion=1}={}){
 if(typeof id!=='string'||!id.trim()||!home||!away||String(home.id)===String(away.id))throw TypeError('Ogiltig matchidentitet eller dubbel laguppställning');
 if(!['league','playoff','regulation','friendly'].includes(mode))throw TypeError('Ogiltig matchtyp');
 const args={fixtureId:id,mode,competition,seed:seed??seedFor(id),periodSeconds,overtimeSeconds,movementVersion,puckPhysicsVersion,decisionVersion,offPuckVersion,entryVersion,zoneVersion,shotModelVersion,restartVersion,staminaVersion,specialPlanVersion,taskVersion,coachReadVersion,benchVoiceVersion,intermissionVersion,calibrationVersion,orderFairnessVersion,teams:[copy(home),copy(away)]};
 new Match(args);  // Preflight; rejects invalid roster data before any game starts.
 return args;
}
function simulate(fixture,existing=null){
 const match=existing?Match.restore(existing):new Match(fixture);
 if(!fixture.fixtureId||match.s.fixtureId!==fixture.fixtureId||
    match.s.teams.some((t,i)=>t.id!==String(fixture.teams[i]?.id)))throw Error('Sparningen tillhör en annan match');
 for(let i=0;i<32&&match.s.phase!=='finished';i++){
  if(match.s.phase==='intermission')match.startPeriod();
  match.step(50000);
 }
 if(match.s.phase!=='finished')throw Error('Säkerhetsstopp: matchen är inte avgjord');
 return {result:match.result(),snapshot:match.save()};
}
function standings(clubs,completed=[]){
 const names=clubs.map(t=>String(t.id));
 if(names.length<2||!unique(names))throw TypeError('Lag-ID måste vara unika');
 const table=Object.fromEntries(clubs.map(t=>[String(t.id),{id:String(t.id),name:t.name,games:0,rw:0,rl:0,ow:0,ol:0,gf:0,ga:0,points:0}]));
 const done=new Set();
 for(const r of completed){
  if(!r.fixtureId||done.has(r.fixtureId)||r.mode!=='league'||![0,1].includes(r.winner)||!['REG','OT','SO'].includes(r.via)||
     !r.teamIds?.every(id=>Object.hasOwn(table,id))||r.teamIds.length!==2||!unique(r.teamIds)||
     !r.score?.every(Number.isInteger)||r.score.length!==2||r.score.some(x=>x<0)||r.score[r.winner]<=r.score[1-r.winner])throw Error('Ogiltigt eller upprepat resultat');
  const points=r.via==='REG'?[3,0]:[2,1];
  done.add(r.fixtureId);
  for(const side of [0,1]){
   const t=table[r.teamIds[side]],won=r.winner===side;
   t.games++;t.gf+=r.score[side];t.ga+=r.score[1-side];
   t.points+=points[won?0:1];t[r.via==='REG'?(won?'rw':'rl'):(won?'ow':'ol')]++;
  }
 }
 return Object.values(table).sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.name.localeCompare(b.name,'sv'));
}
function commitResult(completed,candidate){
 if(!candidate?.fixtureId)throw TypeError('Resultatet saknar match-ID');
 const exists=completed.find(r=>r.fixtureId===candidate.fixtureId);
 if(exists){
  // The same completed fixture may be restored or autosaved again, never replayed into the table.
  if(JSON.stringify(exists)===JSON.stringify(candidate))return completed;
  throw Error('Matchen har redan ett annat registrerat resultat');
 }
 return [...completed,copy(candidate)];
}
function schedule(clubs,legs=4){
 if(clubs.length<2||!unique(clubs.map(c=>String(c.id)))||!Number.isInteger(legs)||legs<1||legs>8)throw TypeError('Ogiltig serie');
 const r=clubs.map(t=>String(t.id)),res=[];
 if(r.length%2)r.push(null);
 for(let leg=0;leg<legs;leg++)for(let m=0;m<r.length-1;m++){
  const round=leg*(r.length-1)+m+1;
  for(let i=0;i<r.length/2;i++){
   const a=r[i],b=r[r.length-1-i];if(a===null||b===null)continue;
   const swap=(leg+m+i)%2!==0,home=swap?b:a,away=swap?a:b;
   res.push({id:'s1-r'+round+'-'+i,round,home,away});
  }
  r.splice(1,0,r.pop());
 }
 return res;
}
return {adaptClub,matchBackPairs,makeFixture,simulate,standings,commitResult,schedule,seedFor,domesticTableOrder,STEP};
});
