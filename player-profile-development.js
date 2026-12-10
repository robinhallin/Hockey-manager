"use strict";

const PROFILE_DEVELOPMENT_PERIODS={30:'Senaste månaden',90:'Senaste tre månaderna',180:'Senaste halvåret',365:'Senaste året',all:'Allt registrerat'};
const profileDevelopmentUI=new WeakMap();
function profileDevelopmentValues(p){
 const fields=p.pos==='MV'?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES;
 return Object.entries(fields).filter(([k])=>Number.isFinite(p.attributes?.[k])).map(([k])=>[k,p.attributes[k]]);
}
function profileDevelopmentCapture(){
 const date=state.calendar?.date;if(!date||!managerEmployed())return;
 const eligible=new Map([...managerRoster().map(p=>[String(p.id),{p,level:'Senior'}]),...(state.juniors?.roster||[]).map(p=>[String(p.id),{p,level:p.academy?.loan?'Utlånad junior':'J20'}])]);
 const store=state.profileDevelopment??={version:1,players:Object.create(null)};
 for(const [id,{p,level}] of eligible){
  if(['__proto__','prototype','constructor'].includes(id))continue;
  const values=profileDevelopmentValues(p);if(!values.length)continue;
  if(!Object.hasOwn(store.players,id)){
   const ids=Object.keys(store.players);
   if(ids.length>=240){
    const oldest=ids.filter(key=>!eligible.has(key)).sort((a,b)=>store.players[a].at(-1).date.localeCompare(store.players[b].at(-1).date))[0];
    if(!oldest)continue;delete store.players[oldest];
   }
   store.players[id]=[];
  }
  const rows=store.players[id],prev=rows.at(-1),club=managerClub();
  if(prev&&(prev.date>=date||prev.club===club&&prev.level===level&&calGap(prev.date,date)<7))continue;
  rows.push({date,club,level,values:Object.fromEntries(values)});
  // Keep the near term weekly. For older stretches retain the last real sample each month.
  if(rows.length>130){
   const old=rows.slice(0,-110),recent=rows.slice(-110);
   const monthly=new Map(old.map(r=>[r.club+'|'+r.level+'|'+r.date.slice(0,7),r]));
   store.players[id]=[...monthly.values()].sort((a,b)=>a.date.localeCompare(b.date)).concat(recent).slice(-180);
  }
 }
}
function validateProfileDevelopment(s){
 const b=s.profileDevelopment;if(b===undefined)return;
 const validObject=x=>x&&typeof x==='object'&&!Array.isArray(x),fail=()=>{throw Error('Ogiltiga utvecklingsobservationer i sparfilen.');};
 if(!validObject(b)||b.version!==1||!validObject(b.players)||Object.keys(b.players).length>240)fail();
 const keys=new Set([...Object.keys(GOALIE_ATTRIBUTES),...Object.keys(SKATER_ATTRIBUTES)]);
 for(const [id,rows] of Object.entries(b.players)){
  if(!id||id.length>160||['__proto__','prototype','constructor'].includes(id)||!Array.isArray(rows)||!rows.length||rows.length>180)fail();
  let last='';
  for(const r of rows){
   if(!validObject(r)||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||r.date<=last||
    typeof r.club!=='string'||!r.club||r.club.length>140||!['Senior','J20','Utlånad junior'].includes(r.level)||!validObject(r.values)||!Object.keys(r.values).length||
    Object.entries(r.values).some(([k,v])=>!keys.has(k)||!Number.isFinite(v)||v<1||v>20))fail();
   last=r.date;
  }
 }
}
function profileDevelopmentPrefs(id){
 let map=profileDevelopmentUI.get(state);
 if(!map){map=new Map();profileDevelopmentUI.set(state,map);}
 if(!map.has(String(id)))map.set(String(id),{period:'90',attribute:null});
 return map.get(String(id));
}
function profileDevelopmentSet(id,key,value){
 const own=managerRoster().find(p=>samePlayerId(p.id,id))||(state.juniors?.roster||[]).find(p=>samePlayerId(p.id,id));
 if(!own||!(key==='period'&&Object.hasOwn(PROFILE_DEVELOPMENT_PERIODS,value)||key==='attribute'&&Object.hasOwn(own.pos==='MV'?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES,value)))return false;
 profileDevelopmentPrefs(own.id)[key]=value;render();document.getElementById('profile-development-'+key)?.focus?.({preventScroll:true});return true;
}
function profileDevelopmentFind(p){
 const fields=p.pos==='MV'?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES,prefs=profileDevelopmentPrefs(p.id);
 const key=Object.hasOwn(fields,prefs.attribute)?prefs.attribute:Object.keys(fields)[0],date=state.calendar.date;
 const rows=(state.profileDevelopment?.players?.[String(p.id)]||[]).filter(r=>r.club===managerClub()&&Number.isFinite(r.values[key])&&r.date<=date&&(prefs.period==='all'||calGap(r.date,date)<=Number(prefs.period)));
 return {fields,prefs,key,rows};
}
function profileDevelopmentChart(p){
 if(!isOwnPlayer(p)&&!(state.juniors?.roster||[]).some(q=>samePlayerId(q.id,p.id)))return '';
 const {fields,prefs,key,rows}=profileDevelopmentFind(p),first=rows[0],last=rows.at(-1),range=first&&last?Math.max(1,calGap(first.date,last.date)):1;
 const dots=rows.map(r=>[24+264*(calGap(first.date,r.date)/range),125-105*(r.values[key]-1)/19]);
 const chart=rows.length>1?`<svg role="img" aria-label="${trainingSafe(fields[key])}: registrerade värden över tid" viewBox="0 0 310 144"><path d="M24 20H288 M24 75H288 M24 125H288" stroke="#698296" fill="none"/><text x="1" y="24" fill="#e1edf5">20</text><text x="6" y="129" fill="#e1edf5">1</text><polyline points="${dots.map(x=>x.join(',')).join(' ')}" fill="none" stroke="#8bd9fd" stroke-width="2"/>${dots.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2" fill="#8bd9fd"/>`).join('')}</svg>`:'';
 const update=(k)=>trainingSafe('profileDevelopmentSet('+JSON.stringify(p.id)+','+JSON.stringify(k)+',this.value)');
 return `<section class="fm-panel profile-development-chart"><h2>Utveckling över tid</h2><p>Observationer från tiden i din klubb. Tidigare säsonger fylls inte i i efterhand.</p><div class="sc-fields"><label>Tidsperiod<select id="profile-development-period" onchange="${update('period')}">${recruitOptions(PROFILE_DEVELOPMENT_PERIODS,prefs.period)}</select></label><label>Egenskap<select id="profile-development-attribute" onchange="${update('attribute')}">${recruitOptions(fields,key)}</select></label></div>${chart}${!rows.length?'<p>Inga observationer i perioden ännu. Första uppgiften sparas när karriären fortskrider.</p>':rows.length===1?'<p>En observation i perioden; en utvecklingskurva kräver minst två.</p>':`<p>${calText(first.date)} → ${calText(last.date)}: <strong>${first.values[key]} → ${last.values[key]}</strong> av 20.</p>`}${rows.length?`<details><summary>Visa observationer (${rows.length})</summary><div class="workspace-table"><table><thead><tr><th>Datum</th><th>Nivå</th><th>${trainingSafe(fields[key])}</th></tr></thead><tbody>${rows.slice().reverse().map(r=>`<tr><td>${calText(r.date)}</td><td>${r.level}</td><td>${r.values[key]}</td></tr>`).join('')}</tbody></table></div></details>`:''}</section>`;
}
