"use strict";
// One selection model for the desk, player deep links and the live match.
// Undo contains tactical decisions only, and expires when play or the career advances.
let tacticsHistory=[];
const TACTICS_UNITS=['pp1','pp2','pk1','pk2'];
const tacticsPickerId=special=>special?'specialCandidates':'lineupCandidates';
const tacticsSearchId=special=>special?'tw-special-search':'tw-lineup-search';
function tacticsFocusSearch(special){
 const input=document.getElementById(tacticsSearchId(special));
 input?.focus?.({preventScroll:true});
 input?.scrollIntoView?.({block:'nearest'});
}
function tacticsPickerKeys(event,special){
 const panel=event.currentTarget,search=document.getElementById(tacticsSearchId(special));
 if(event.key==='Escape'){
  if(special){document.getElementById('special-slot-'+specialUI.unit+'-'+specialUI.slot)?.querySelector?.('.tw-pick')?.focus?.();}
  else tacticsClosePicker();
  event.preventDefault();return;
 }
 if(!['ArrowDown','ArrowUp'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
 const actions=[...panel.querySelectorAll('.tw-choose:not(:disabled)')],index=actions.indexOf(event.target);
 if(event.target!==search&&index<0)return;
 const next=index<0?actions[event.key==='ArrowDown'?0:actions.length-1]:event.key==='ArrowUp'&&index===0?search:actions[index+(event.key==='ArrowDown'?1:-1)];
 if(next){event.preventDefault();next.focus();}
}
function tacticsChoiceGroup(label,kind,choices,value){
 return `<div class="tw-choice-group" role="group" aria-label="${trainingSafe(label)}"><span>${trainingSafe(label)}</span><div data-hm-axis>${Object.entries(choices).map(([id,name])=>`<button type="button" id="tw-choice-${kind}-${id}" aria-pressed="${id===value}" onclick="tacticsChoosePlan('${kind}','${id}')">${trainingSafe(name)}</button>`).join('')}</div></div>`;
}
function tacticsChoosePlan(kind,id){
 specialPlan(kind,id);
 document.getElementById('tw-choice-'+kind+'-'+id)?.focus?.({preventScroll:true});
}
function tacticsClone(value){return JSON.parse(JSON.stringify(value));}
function tacticsId(type,index){return type==='goalie'?state.lines.goalie:type==='backup'?state.matchSelection?.backup:TACTICS_UNITS.includes(type)?state.specialTeams?.[type]?.[index]:state.lines[type]?.[index];}
function tacticsValidSlot(type,index){return Number.isInteger(index)&&index>=0&&index<(type==='forwards'?12:type==='defense'?6:['goalie','backup'].includes(type)?1:TACTICS_UNITS.includes(type)?(type.startsWith('pp')?5:4):0);}
function tacticsLocks(){
 if(state.tacticsLocks?.club!==managerClub())state.tacticsLocks={club:managerClub(),slots:{}};
 const locks=state.tacticsLocks.slots??={};
 for(const [key,id] of Object.entries(locks)){const [type,index]=key.split('-');if(!tacticsValidSlot(type,Number(index))||!samePlayerId(tacticsId(type,Number(index)),id)||!medicalAvailable(playerById(id)))delete locks[key];}
 return locks;
}
function tacticsSnapshot(){return tacticsClone({lines:state.lines,matchSelection:state.matchSelection,specialTeams:state.specialTeams,specialPlans:state.specialPlans,tactic:state.tactic,tacticalPlan:state.tacticalPlan,tacticsLocks:state.tacticsLocks,tacticsPhaseRoles:state.tacticsPhaseRoles??null});}
function tacticsContext(){const m=state.live;return JSON.stringify([managerClub(),state.season?.year,state.calendar?.date,state.round,m?.analysis?.id,m?.finished,m?.period,m?.minute,m?.second,m?.clock,m?.broadcast?.engine?.wall,studioActive()?studioEngine().wall:null]);}
function tacticsBefore(){
 depthSelection();ensureSpecialTeams();tacticsLocks();
 const before=tacticsSnapshot(),context=tacticsContext(),last=tacticsHistory.at(-1);
 if(last&&(last.state!==state||last.live!==state.live||last.context!==context||last.after!==JSON.stringify(before)))tacticsHistory=[];
 return {before,context,state,live:state.live};
}
function tacticsRemember(entry,label){
 tacticsLocks();const after=JSON.stringify(tacticsSnapshot());
 if(JSON.stringify(entry.before)===after)return;
 tacticsHistory.push({...entry,after,label});if(tacticsHistory.length>20)tacticsHistory.shift();
 lineupUI.notice=label+' · sparat';
}
function tacticsCanUndo(){const last=tacticsHistory.at(-1);return Boolean(last&&last.state===state&&last.live===state.live&&last.context===tacticsContext()&&last.after===JSON.stringify(tacticsSnapshot()));}
function tacticsUndo(){
 if(!tacticsCanUndo()||!hockeyAllowChange())return;
 const entry=tacticsHistory.at(-1),b=entry.before;
 const ids=[...b.lines.forwards,...b.lines.defense,b.lines.goalie,...(b.matchSelection?.extras||[]),b.matchSelection?.backup,...Object.values(b.specialTeams||{}).flat()].filter(id=>id!=null);
 if(ids.some(id=>!medicalAvailable(playerById(id)))){lineupUI.notice='Kan inte ångra: en spelare är inte längre tillgänglig.';render();return;}
 if(state.live?.running)pauseMatch();const before=tacticalReviewPlan();
 for(const [key,value] of Object.entries(b))state[key]=tacticsClone(value);
 tacticsHistory.pop();tacticalReviewRecord(before,'Ångrat: '+entry.label);lineupUI.notice='Ångrat: '+entry.label;lineupUI.picker=false;save();render();
}
function tacticsLock(type,index){
 if(!tacticsValidSlot(type,index))return;
 const p=playerById(tacticsId(type,index));if(!p||!medicalAvailable(p))return;
 const entry=tacticsBefore(),key=type+'-'+index,locks=tacticsLocks();
 if(locks[key]!=null)delete locks[key];else locks[key]=p.id;
 tacticsRemember(entry,locks[key]!=null?'Platsen låst för assistenten':'Platsen upplåst');save();render();
}
function tacticsFields(type,index){
 if(TACTICS_UNITS.includes(type)){const field=SPECIAL_SLOTS[state.specialPlans[type.startsWith('pp')?'pp':'pk']][index][3];return [...new Set([field,...(type.startsWith('pp')?['passing','decisions','shooting']:['positioning','discipline','workRate'])])].slice(0,3);}
 return ['goalie','backup'].includes(type)?['reflexes','positioning','reboundControl']:type==='defense'?['positioning','passing','decisions']:index%3===1?['faceoffs','passing','decisions']:['shooting','skating','puckControl'];
}
function tacticsEnergy(p){return Math.round(state.live&&!state.live.finished?matchEnergy(p):readinessCeiling(p.fatigue||0));}
function tacticsScore(p,type,index){const fields=tacticsFields(type,index),a=playerAssessment(p).estimated,fit=TACTICS_UNITS.includes(type)?1:positionFit(p,type==='backup'?'G':lineupRole(type,index));return (fields.reduce((n,k,i)=>n+(a[k]||0)*(i?1:2),0)/4)*fit*(.65+tacticsEnergy(p)*.0035);}
function tacticsAssistant(){
 if(!hockeyAllowChange())return;if(state.live?.running)pauseMatch();
 const entry=tacticsBefore(),review=tacticalReviewPlan(),locks=tacticsLocks(),special=lineupWorkspace==='special',type=special?specialUI.unit:null;
 const slots=special?state.specialTeams[type].map((_,index)=>[type,index]):[...Array.from({length:12},(_,i)=>['forwards',i]),...Array.from({length:6},(_,i)=>['defense',i]),['goalie',0],['backup',0]];
 const used=new Set(slots.filter(([t,i])=>locks[t+'-'+i]!=null).map(([t,i])=>String(locks[t+'-'+i])));
 const pool=managerRoster().filter(medicalAvailable);
 for(const [t,i] of slots){
  if(locks[t+'-'+i]!=null)continue;
  const goalie=['goalie','backup'].includes(t),candidates=pool.filter(p=>!used.has(String(p.id))&&(goalie?p.pos==='MV':p.pos!=='MV'));
  candidates.sort((a,b)=>tacticsScore(b,t,i)-tacticsScore(a,t,i)||a.name.localeCompare(b.name,'sv'));
  const id=candidates[0]?.id??null;if(id!=null)used.add(String(id));
  if(t==='goalie')state.lines.goalie=id;else if(t==='backup')state.matchSelection.backup=id;else if(special)state.specialTeams[t][i]=id;else state.lines[t][i]=id;
 }
 depthSelection();const label=special?'Assistenten valde '+tacticsUnitLabel(type):'Assistenten valde laget';
 tacticalReviewRecord(review,label);tacticsRemember(entry,label);lineupUI.slot=null;lineupUI.picker=false;save();render();
}
function tacticsTab(tab){
 if(!['even','pp','pk','squad','analysis','blueprint','phase','matching'].includes(tab))return;
 if(tab==='pp'||tab==='pk'){lineupWorkspace='special';if(!specialUI.unit.startsWith(tab))specialUI={unit:tab+'1',slot:0,query:''};}
 else lineupWorkspace=tab;
 lineupUI.picker=false;lineupUI.slot=null;lineupUI.notice='';render();
}
function tacticsPick(type,index,picker=false){
 if(!tacticsValidSlot(type,index))return;
 if(picker){const same=lineupUI.slot?.type===type&&lineupUI.slot.index===index;lineupUI.slot={type,index};if(!same)lineupUI.query='';lineupUI.picker=true;lineupUI.player=tacticsId(type,index);render();tacticsFocusSearch(false);return;}
 const from=lineupUI.slot;
 if(from&&!lineupUI.picker&&(from.type!==type||from.index!==index)){
  const id=tacticsId(type,index),source=tacticsId(from.type,from.index),a=playerById(source),b=playerById(id);
  if((a||b)&&(['goalie','backup'].includes(from.type)===['goalie','backup'].includes(type))){lineupUI.slot=b?from:{type,index};lineupUI.player=b?.id??a.id;lineupPlace(lineupUI.player);lineupUI.slot=null;render();return;}
 }
 lineupUI.slot=from?.type===type&&from.index===index?null:{type,index};lineupUI.player=tacticsId(type,index);lineupUI.picker=false;lineupUI.query='';render();
 document.querySelector('[data-lineup-slot="'+type+'-'+index+'"] .tw-pick')?.focus?.({preventScroll:true});
}
function tacticsBackup(id){
 const p=playerById(id);if(!p||p.pos!=='MV'||!medicalAvailable(p)||!hockeyAllowChange())return;
 if(samePlayerId(id,state.lines.goalie)){const reserve=state.matchSelection?.backup;if(reserve!=null)changeGoalie(reserve);return;}
 depthSet('backup',0,id);
}
function tacticsSearch(value,special=false){
 const key=tacticsSearchId(special),previous=document.getElementById(key),start=previous?.selectionStart,end=previous?.selectionEnd;
 const ui=special?specialUI:lineupUI;ui.query=value;render();
 const input=document.getElementById(key);input?.focus?.({preventScroll:true});if(start!=null)input?.setSelectionRange?.(start,end);
}
function tacticsClosePicker(){
 const slot=lineupUI.slot;if(!slot)return;
 lineupUI.picker=false;lineupUI.slot=null;lineupUI.query='';render();
 document.querySelector('[data-lineup-slot="'+slot.type+'-'+slot.index+'"] .multi-position')?.focus?.({preventScroll:true});
}
function tacticsSlotContext(type,index){
 const area=TACTICS_UNITS.includes(type)?tacticsUnitLabel(type):type==='forwards'?'Kedja '+(Math.floor(index/3)+1):type==='defense'?'Backpar '+(Math.floor(index/2)+1):'Målvakter';
 return area+' · '+tacticsSlotLabel(type,index);
}
function tacticsPickerDecision(special,id){
 const panel=document.getElementById(tacticsPickerId(special)),top=panel?.querySelector('.tw-candidate-list')?.scrollTop||0;
 if(special)specialPlace(id);else lineupPlace(id);
 const after=document.getElementById(tacticsPickerId(special)),list=after?.querySelector('.tw-candidate-list');
 if(list)list.scrollTop=top;
 const search=after?.querySelector('input');search?.focus({preventScroll:true});
}
function tacticsUnitLabel(key){return (key.startsWith('pp')?'PP':'BP')+' '+key.slice(-1);}
function tacticsSlotLabel(type,index){return TACTICS_UNITS.includes(type)?SPECIAL_SLOTS[state.specialPlans[type.startsWith('pp')?'pp':'pk']][index][2]:type==='backup'?'Reservmålvakt':StudioHockey.ROLE_NAMES[lineupRole(type,index)];}
function tacticsLockIcon(locked){return `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="5" y="9" width="11" height="8" rx="2" stroke="currentColor" stroke-width="1.4"/><path d="${locked?'M7 9V6a3.5 3.5 0 0 1 7 0v3':'M7 9V6a3.5 3.5 0 0 1 6-2'}" stroke="currentColor" stroke-width="1.4"/></svg>`;}
function tacticsLockButton(type,index,p){const locked=tacticsLocks()[type+'-'+index]!=null;return `<button class="tw-lock" aria-pressed="${locked}" aria-label="${locked?'Lås upp':'Lås'} ${trainingSafe(p?.name||'vakant plats')} för assistenten" title="${locked?'Låst':'Lås platsen'} för assistenten" onclick="tacticsLock('${type}',${index})" ${!p?'disabled':''}>${tacticsLockIcon(locked)}</button>`;}
function tacticsCard(type,index,label){
 const id=tacticsId(type,index),p=playerById(id),selected=lineupUI.slot?.type===type&&lineupUI.slot.index===index;
 return `<article class="tw-card ${selected?'selected':''}" data-lineup-slot="${type}-${index}" tabindex="-1" draggable="${Boolean(p)&&medicalAvailable(p)&&!hockeyChangeBlocked()}" ondragstart="${type==='backup'?`event.dataTransfer.setData('text/plain',${trainingSafe(JSON.stringify(String(id)))});event.dataTransfer.effectAllowed='move'`:`lineupDrag(event,'${type}',${index})`}" ondragover="event.preventDefault()" ondrop="${type==='backup'?`tacticsBackup(event.dataTransfer.getData('text/plain'));event.preventDefault()`:`lineupDrop(event,'${type}',${index})`}"><div class="tw-card-top"><button class="multi-position" onclick="tacticsPick('${type}',${index},true)" aria-label="Byt ${trainingSafe(tacticsSlotContext(type,index).toLowerCase())}" aria-controls="lineupCandidates" aria-expanded="${selected}">${label}<span>Byt</span></button>${tacticsLockButton(type,index,p)}</div><button class="tw-pick" aria-pressed="${selected}" onclick="tacticsPick('${type}',${index})"><strong>${trainingSafe(p?.name||'Vakant')}</strong>${p?`<span class="tw-card-data">${assessmentBadge(p)}<small>${p.pos} · ${tacticsEnergy(p)}%</small></span>`:'<small>Välj spelare</small>'}</button></article>`;
}
function tacticsBench(){
 const s=depthSelection(),main=new Set([...state.lines.forwards,...state.lines.defense,state.lines.goalie,s.backup].map(String)),pool=managerRoster().filter(p=>!main.has(String(p.id))),locked=state.live?.matchSquad&&!state.live.finished;
 const available=pool.filter(medicalReady),reserves=available.filter(p=>locked?state.live.matchSquad.includes(String(p.id)):s.extras.some(id=>samePlayerId(id,p.id))),outside=available.filter(p=>!reserves.includes(p)),unavailable=pool.filter(p=>!medicalReady(p));
 const chip=p=>`<button class="tw-bench-player" data-bench-player="${trainingSafe(p.id)}" draggable="${medicalAvailable(p)&&!hockeyChangeBlocked()}" ondragstart="event.dataTransfer.setData('text/plain',${trainingSafe(JSON.stringify(String(p.id)))});event.dataTransfer.effectAllowed='move'" ondragover="event.preventDefault()" ondrop="lineupBenchSwap(event,${trainingSafe(JSON.stringify(p.id))})" onclick="${lineupUI.slot?`lineupPlace(${trainingSafe(JSON.stringify(p.id))})`:`lineupUI.player=${trainingSafe(JSON.stringify(p.id))};render()`}"><span>${p.pos}</span>${trainingSafe(p.name)}</button>`;
 return `<section class="tw-bench multi-bench" aria-label="Bänk och matchtrupp"><div><h3>Reserver i matchtruppen <small>${reserves.length}</small></h3><div>${reserves.map(chip).join('')||'<span>Inga extra utespelare</span>'}</div></div><div><h3>Utanför matchtruppen <small>${outside.length}</small></h3><div>${outside.map(chip).join('')||'<span>Alla spelklara är uttagna</span>'}</div></div>${unavailable.length?`<details><summary>Ej tillgängliga · ${unavailable.length}</summary>${unavailable.map(p=>`<span>${trainingSafe(p.name)} · ${trainingSafe(medicalStatus(p))}</span>`).join('')}</details>`:''}<button class="tw-link" onclick="tacticsTab('squad')">Hantera reserver →</button></section>`;
}
function tacticsEvenView(){
 depthSelection();return `<div class="tw-board-wrap"><div class="tw-board"><section class="tw-forwards multi-rinks" aria-label="Fyra forwardskedjor"><div class="tw-section-title"><h2>Forwardskedjor</h2><span>Vänster · Center · Höger</span></div>${[0,1,2,3].map(n=>`<div class="tw-line" data-board="line${n}"><span class="tw-line-number">${n+1}<small>Kedja</small></span>${['VF','C','HF'].map((label,i)=>tacticsCard('forwards',n*3+i,label)).join('')}<div class="tw-chemistry" title="${lineChemistry(state.lines.forwards.slice(n*3,n*3+3)).minutes} gemensamma minuter i snitt">${chemistryView(state.lines.forwards.slice(n*3,n*3+3))}${tacticalFitView(state.lines.forwards.slice(n*3,n*3+3),'forwards')}</div></div>`).join('')}</section><section class="tw-defense" aria-label="Backpar och målvakter"><div class="tw-section-title"><h2>Backpar & målvakter</h2><span>Separat rotation</span></div>${[0,1,2].map(n=>`<div class="tw-pair"><span class="tw-line-number">${n+1}<small>Par</small></span>${tacticsCard('defense',n*2,'VB')}${tacticsCard('defense',n*2+1,'HB')}</div>`).join('')}<div class="tw-goalies"><span class="tw-line-number">MV</span>${tacticsCard('goalie',0,'Startar')}${tacticsCard('backup',0,'Reserv')}</div>${hmSelect('hm-tactics-goalie','Målvaktsplan',Object.fromEntries(Object.entries(GOALIE_INSTRUCTIONS).map(([key,value])=>[key,value.name])),goalieInstruction(),'setGoalieInstruction(this.value)',{note:GOALIE_INSTRUCTIONS[goalieInstruction()].text,disabled:hockeyChangeBlocked(),cls:'tw-goalie-plan'})}</section></div>${tacticsCandidates(false)}</div>${tacticsBench()}${tacticsInspector(false)}`;
}
function tacticsCandidates(special){
 const type=special?specialUI.unit:lineupUI.slot?.type,index=special?specialUI.slot:lineupUI.slot?.index,panelId=tacticsPickerId(special);
 if(!tacticsValidSlot(type,index))return `<aside class="tw-candidates tw-empty-picker" id="${panelId}" aria-label="Spelarval"><header><div><span class="tw-eyebrow">LAGUTTAGNING</span><h2>Spelarval</h2></div></header><p>Välj en plats i laguppställningen för att jämföra och byta spelare.</p></aside>`;
 const ui=special?specialUI:lineupUI,fields=tacticsFields(type,index),goalie=['goalie','backup'].includes(type),id=tacticsId(type,index),terms=deskNormalizeSearch(ui.query).trim().split(/\s+/).filter(Boolean),current=playerById(id);
 const blocked=hockeyChangeBlocked(),attributes=goalie?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES,scrollKey=special?'tactics-special':'tactics-even';
 const pool=managerRoster().filter(p=>(goalie?p.pos==='MV':p.pos!=='MV')&&terms.every(word=>deskNormalizeSearch(p.name).includes(word))).sort((a,b)=>Number(medicalAvailable(b))-Number(medicalAvailable(a))||tacticsScore(b,type,index)-tacticsScore(a,type,index)||a.name.localeCompare(b.name,'sv'));
 return `<aside class="tw-candidates" id="${panelId}" aria-label="Spelarval" onkeydown="tacticsPickerKeys(event,${special})"><header><div><span class="tw-eyebrow">BYT SPELARE</span><h2>${trainingSafe(tacticsSlotContext(type,index))}</h2></div>${special?'':`<button class="tw-close" aria-label="Stäng spelarval" onclick="tacticsClosePicker()">×</button>`}</header><div class="tw-current"><span>På platsen nu</span><strong>${current?playerReference(current.id,current.name):'Vakant'}</strong>${current?`<small>${current.pos} · ${tacticsEnergy(current)} % ork</small>`:''}</div><label class="tw-search"><span>Sök i truppen</span><input type="search" id="${tacticsSearchId(special)}" placeholder="Sök spelare…" value="${trainingSafe(ui.query)}" oninput="tacticsSearch(this.value,${special})" aria-describedby="${panelId}-count"></label><p class="tw-sort" id="${panelId}-count">${pool.length} spelare · Sorterat efter tillgänglighet och hur väl spelaren passar rollen</p><div class="tw-candidate-list" data-scroll-key="${scrollKey}">${pool.map(p=>{
 const chosen=samePlayerId(p.id,id),available=medicalAvailable(p),a=playerAssessment(p),other=special?TACTICS_UNITS.filter(k=>k!==type&&state.specialTeams[k].some(v=>samePlayerId(v,p.id))).map(tacticsUnitLabel):[];
 const issue=!available?(!medicalReady(p)?medicalStatus(p):!depthEligible(p)?'Ej i låst matchtrupp':'Medicinsk istidsgräns nådd'):blocked&&!chosen?'Byte blockerat tills nästa nedsläpp':'';
 const fit=!special&&!goalie?Math.round(positionFit(p,lineupRole(type,index))*100):null;
 return `<article class="tw-candidate ${chosen?'selected':''}" data-candidate-id="${trainingSafe(p.id)}" draggable="${available&&!blocked}" ondragstart="event.dataTransfer.setData('text/plain',${trainingSafe(JSON.stringify(String(p.id)))});event.dataTransfer.effectAllowed='move'"><div><strong>${playerReference(p.id,p.name)}</strong><small>${trainingSafe(p.pos)} · ${trainingSafe(lineupPlayerPlace(p))}${other.length?' · '+other.join(', '):''}</small><span class="tw-candidate-attrs">${fields.slice(0,2).map(k=>`<span>${attributes[k]} <b>${attributeInterval(p,k,a)}</b></span>`).join('')}<span>Ork <b>${tacticsEnergy(p)} %</b></span>${fit==null?'':`<span>Positionsvana <b>${fit} %</b></span>`}</span>${issue?`<small class="tw-warning">${trainingSafe(issue)}</small>`:''}</div><button type="button" class="tw-choose" onclick="tacticsPickerDecision(${special},${trainingSafe(JSON.stringify(p.id))})" aria-label="${chosen?'Vald':issue?'Kan inte välja':'Välj'} ${trainingSafe(p.name)}" ${!available||chosen||blocked?'disabled':''}>${chosen?'Vald':issue?'Ej valbar':'Välj'}</button></article>`;
 }).join('')||'<p class="tw-empty">Inga spelare matchar sökningen.</p>'}</div><footer>${special?'En plats per spelare i samma enhet.':'En redan uttagen spelare byter plats med den markerade.'} <span>↑ ↓ flyttar fokus · Enter väljer</span></footer></aside>`;
}
function tacticsSpecialView(){
 ensureSpecialTeams();if(!TACTICS_UNITS.includes(specialUI.unit))specialUI={unit:'pp1',slot:0,query:''};
 const key=specialUI.unit,kind=key.startsWith('pp')?'pp':'pk',scheme=state.specialPlans[kind],slots=SPECIAL_SLOTS[scheme];if(specialUI.slot>=slots.length)specialUI.slot=0;
 const layout={oneThreeOne:[[50,82],[18,51],[50,51],[82,51],[50,20]],umbrella:[[50,82],[18,60],[25,23],[82,60],[75,23]],overload:[[50,82],[18,53],[22,22],[82,51],[60,22]],box:[[25,29],[75,29],[25,71],[75,71]],diamond:[[50,19],[18,50],[82,50],[50,81]]};
 return `<div class="tw-builder"><aside class="tw-units"><h2>${kind==='pp'?'Powerplay':'Boxplay'}</h2>${[1,2].map(n=>{const unit=kind+n;return `<button class="tw-unit" aria-pressed="${key===unit}" onclick="specialSelect('${unit}',0,false)"><strong>${tacticsUnitLabel(unit)}</strong><span>${state.specialTeams[unit].map(playerById).filter(Boolean).length} spelare</span><small>${SPECIAL_SCHEMES[kind][scheme]}</small></button>`;}).join('')}<div class="tw-unit-note"><h3>Enhetens uppdrag</h3><p>${kind==='pp'?'Skapa passningsvägar och lägen nära mål.':'Stäng mitten och välj rätt tillfälle att pressa.'}</p><p>${kind==='pk'?'Vid dubbelt underläge används enhetens tre första spelare.':'Båda enheterna roterar i matchen.'}</p></div></aside><section class="tw-rink-panel"><header><div><span class="tw-eyebrow">${kind==='pp'?'NUMERÄRT ÖVERLÄGE':'NUMERÄRT UNDERLÄGE'}</span><h2>${tacticsUnitLabel(key)} <span>· ${SPECIAL_SCHEMES[kind][scheme]}</span></h2></div>${tacticsChoiceGroup((kind==='pp'?'Powerplay':'Boxplay')+' uppställning',kind,SPECIAL_SCHEMES[kind],scheme)}</header><div class="tw-rink multi-board" data-board="${key}" role="group" aria-label="${tacticsUnitLabel(key)} på isen">${lineupIce()}${slots.map((slot,i)=>{
 const p=playerById(state.specialTeams[key][i]),active=specialUI.slot===i,[x,y]=layout[scheme][i];
 const hand=p?scoutingHand(p):'',handLabel=hand==='R'?'Högerfattad':hand==='L'?'Vänsterfattad':p?'Fattning okänd':'';
 return `<article class="tw-special-card ${active?'selected':''}" id="special-slot-${key}-${i}" data-special-slot="${key}-${i}" tabindex="-1" style="left:${x}%;top:${y}%" draggable="${Boolean(p)&&medicalAvailable(p)&&!hockeyChangeBlocked()}" ondragstart="specialDrag(event,'${key}',${i})" ondragover="event.preventDefault()" ondrop="specialDrop(event,'${key}',${i})"><div class="tw-card-top"><span>${i+1} · ${slot[2]}${handLabel?`<small class="hm-special-hand">${handLabel}</small>`:''}</span>${tacticsLockButton(key,i,p)}</div><button class="tw-pick" aria-pressed="${active}" onclick="specialSelect('${key}',${i});tacticsFocusSearch(true)"><strong>${trainingSafe(p?.name||'Vakant')}</strong><span>${p?assessmentBadge(p):'Välj spelare'}</span></button></article>`;
 }).join('')}</div><footer>${kind==='pk'?tacticsChoiceGroup('Boxplay vid puckvinst','counter',{selective:'Kontra vid läge',safe:'Prioritera rensning'},state.specialPlans.counter):'<span>Välj en roll på isen. Spelarlistan anpassas till rollen.</span>'}</footer></section>${tacticsCandidates(true)}</div>${tacticsInspector(true)}`;
}
function tacticsInspector(special){
 const type=special?specialUI.unit:lineupUI.slot?.type||'forwards',index=special?specialUI.slot:lineupUI.slot?.index||0,p=(special?null:playerById(lineupUI.player))||playerById(tacticsId(type,index));
 if(!p)return '<aside class="tw-inspector tw-empty">Välj en spelare för att se attribut, energi och spelarprofil.</aside>';
 const a=playerAssessment(p),goalie=p.pos==='MV',fields=goalie?tacticsFields('goalie',0):tacticsFields(type==='goalie'||type==='backup'?'forwards':type,index),fit=special?null:positionFit(p,goalie?'G':lineupRole(type,index));
 return `<aside class="tw-inspector" aria-label="Vald spelare: ${trainingSafe(p.name)}"><div class="tw-identity">${squadPortrait(p)}<div><span class="tw-eyebrow">${p.pos} · ${p.age} ÅR · ${trainingSafe(lineupPlayerPlace(p))}</span><h2>${trainingSafe(p.name)}</h2><div class="tw-ratings"><span>${assessmentBadge(p)}<small>Förmåga</small></span><span>${assessmentBadge(p,true)}<small>Potential</small></span></div></div></div><div class="tw-attributes"><h3>${special?'För rollen: '+tacticsSlotLabel(type,index):'Viktiga attribut'}</h3><dl>${fields.map(k=>`<div><dt>${(goalie?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES)[k]}</dt><dd>${attributeInterval(p,k,a)}</dd></div>`).join('')}</dl></div><div class="tw-advice"><h3>Inför uttagningen</h3>${!special&&!goalie&&['forwards','defense'].includes(type)?playerTaskView(type,index):''}<p>${!medicalAvailable(p)?!medicalReady(p)?trainingSafe(medicalStatus(p)):!depthEligible(p)?'Spelaren ingår inte i den låsta matchtruppen.':'Den medicinska istidsgränsen är nådd.':fit!=null&&fit<.8?'Ovan position. Positionsvanan påverkar utförandet i match.':tacticsEnergy(p)<80?'Begränsad energi. Följ belastningen och överväg kortare byten.':special?lineupWorkload(p):`${Math.round(fit*100)} % positionsvana · ${tacticsEnergy(p)} % energi`}</p><button class="tw-profile" aria-label="Öppna spelarprofil" onclick="deskOpenPlayer(${trainingSafe(JSON.stringify(p.id))})">Öppna spelarprofil →</button></div></aside>`;
}
// Read the current selection. Opening a slot uses the existing guarded editor.
function tacticsPreparationIssues(){
 if(!state.lines)return [];
 const roster=managerRoster();
 const slots=[
  ['goalie',[state.lines?.goalie]],
  ['forwards',state.lines?.forwards||[]],
  ['defense',state.lines?.defense||[]],
  ...TACTICS_UNITS.map(type=>[type,state.specialTeams?.[type]||[]])
 ];
 return slots.flatMap(([type,ids])=>ids.flatMap((id,index)=>{
  const player=id==null?null:roster.find(p=>samePlayerId(p.id,id));
  if(medicalAvailable(player))return [];
  const unit=type==='goalie'?'Startmålvakt':type==='forwards'?'Kedja '+(Math.floor(index/3)+1):type==='defense'?'Backpar '+(Math.floor(index/2)+1):tacticsUnitLabel(type);
  const position=tacticsSlotLabel(type,index);
  const reason=!player?'Vakant plats':!medicalReady(player)?medicalStatus(player):'Utanför matchtruppen';
  return [{type,index,unit,position,name:player?.name,reason}];
 }));
}
function tacticsOpenPreparationSlot(type,index){
 if(!tacticsPreparationIssues().some(issue=>issue.type===type&&issue.index===index))return false;
 if(TACTICS_UNITS.includes(type)){
  deskNavigate('lines');
  tacticsTab(type.startsWith('pp')?'pp':'pk');
  specialSelect(type,index);
 }else{
  deskNavigate('tactics');
  tacticsPick(type,index,true);
 }
 deskBrowserBefore();
 return true;
}
function tacticsPreparationView({compact=false}={}){
 if(state.live&&!state.live.finished)return '';
 const issues=tacticsPreparationIssues();
 const report=(state.analysis?.matches||[]).find(m=>m.club===managerClub()&&m.year===state.season.year&&m.finished&&!m.partial&&!m.abandoned);
 const visible=compact?issues.slice(0,3):issues;
 if(!issues.length&&!report)return '';
 const review=report?`<div class="preparation-row"><div><strong>Senaste matchrapporten</strong><small>${trainingSafe(report.club)} ${report.own}–${report.against} ${trainingSafe(report.opponent)}${report.date?' · '+calText(report.date):''}</small></div><button type="button" class="desk-link" onclick="${trainingSafe('matchesOpenReport('+JSON.stringify(report.id)+')')}">Öppna rapport</button></div>`:'';
 return `<section class="preparation-panel" aria-label="Matchförberedelser"><header><h2>Matchförberedelser</h2><small>${issues.length?issues.length+' '+(issues.length===1?'plats':'platser')+' att se över':state.lines?'Uttagna spelare är tillgängliga':'Laguttagningen är inte öppnad'}</small></header>${visible.map(({type,index,unit,position,name,reason})=>`<div class="preparation-row"><div><strong>${unit}${name?' · '+trainingSafe(name):''}</strong><small>${unit!==position?trainingSafe(position)+' · ':''}${trainingSafe(reason)}</small></div><button type="button" class="desk-link" onclick="tacticsOpenPreparationSlot('${type}',${index})">Öppna platsen</button></div>`).join('')}${compact&&issues.length>visible.length?`<div class="preparation-row">${deskLink('Visa alla berörda platser',{page:'lines'})}</div>`:''}${review}</section>`;
}
function tacticsToggleOrders(){
 lineupUI.orders=!lineupUI.orders;
 render();
 document.getElementById('tw-lagorder-toggle')?.focus?.({preventScroll:true});
 deskBrowserBefore();
}
function tacticsReviewOrders(){
 deskNavigate('tactics');
 lineupUI.orders=true;
 render();
 const order=document.getElementById('desktop-order-forecheck-'+state.tacticalPlan.forecheck);
 order?.focus?.({preventScroll:true});order?.scrollIntoView?.({block:'nearest'});
 deskBrowserBefore();
}
function tacticsWorkspaceView(){
 depthSelection();ensureSpecialTeams();tacticsLocks();
 const special=lineupWorkspace==='special',tab=special?(specialUI.unit.startsWith('pk')?'pk':'pp'):lineupWorkspace,main=['even','pp','pk'].includes(tab),locks=Object.keys(tacticsLocks()).filter(k=>special?k.startsWith(specialUI.unit+'-'):!TACTICS_UNITS.some(u=>k.startsWith(u+'-'))).length;
 return `<section class="tactics-workspace multi-lineup"><header class="tw-heading hm-page-heading"><div><span class="tw-eyebrow">${trainingSafe(managerClub())} · LAGET</span><h1>Taktik & laguttagning</h1></div></header><div class="tw-navigation"><nav class="hm-view-tabs" data-hm-axis aria-label="Taktikarbetsyta">${[['even','5 mot 5'],['phase','Spelsystem'],['pp','PP'],['pk','BP'],['matching','Matchning'],['squad','Matchtrupp'],['analysis','Samspel'],['blueprint','Matchplan']].map(([key,label])=>`<button id="tw-tab-${key}" aria-pressed="${tab===key}" onclick="tacticsTab('${key}');document.getElementById('tw-tab-${key}')?.focus({preventScroll:true})">${label}</button>`).join('')}</nav><button id="tw-lagorder-toggle" class="tw-link" aria-expanded="${Boolean(lineupUI.orders)}" aria-controls="hm-order-drawer" onclick="tacticsToggleOrders()">Lagorder ${lineupUI.orders?'−':'+'}</button></div>${['phase','matching','blueprint'].includes(tab)?tacticsUpcomingStrip():''}${tab==='even'?desktopStyleChoices():''}<div id="hm-order-drawer">${lineupUI.orders?(tab==='even'?'':desktopStyleChoices())+desktopOrders():''}</div>${tab==='even'?tacticsPreparationView():''}${main?`<div class="tw-toolbar"><p>${special?'Välj en plats på isen och jämför spelare i panelen.':'Välj en plats för att jämföra spelare. Dra eller klicka på två spelare för ett direkt byte.'}</p><span class="tw-lock-count">${locks?locks+' låsta platser':'Lås platser att behålla'}</span><button class="tw-assistant" onclick="tacticsAssistant()" title="Väljer efter roll, positionsvana och energi. Låsta platser behålls." ${hockeyChangeBlocked()?'disabled':''}>${special?'Assistenten väljer enheten':'Assistenten väljer laget'}</button><button class="tw-undo" onclick="tacticsUndo()" title="${tacticsCanUndo()?trainingSafe('Ångra: '+tacticsHistory.at(-1).label):'Inget att ångra. Historiken gäller tills matchen eller karriären går vidare.'}" ${!tacticsCanUndo()||hockeyChangeBlocked()?'disabled':''}>↶ Ångra</button></div>`:''}<p class="tw-status ${hockeyChangeBlocked()?'tw-warning':''}" role="status">${hockeyChangeBlocked()?'Icing: spelarbyten är låsta till nedsläpp.':trainingSafe(lineupUI.notice||'Ändringar sparas direkt. Låsta platser behålls när assistenten väljer.')}</p>${tab==='even'?tacticsEvenView():special?tacticsSpecialView():tab==='phase'?tacticsPhaseBoard():tab==='matching'?tacticsMatchingBoard():tab==='squad'?depthBenchView():tab==='blueprint'?coachBlueprintView():`<div class="tw-toolbar"><p>Följ kedjornas samspel och utfallet över flera matcher.</p><button type="button" class="tw-link" onclick="matchesOpenTrends()">Laganalys →</button></div>`+chemistryAnalysisView()+readinessSquadView()}</section>`;
}

// Even-strength board: assignments belong to a lineup slot, not the player.
// Replacing a skater therefore leaves the coach's job for that position intact.
const TACTICS_PHASES={puck:'Med puck',loss:'Vid pucktapp',defend:'Utan puck'};
const tacticsPhaseUI={line:0,pair:0,phase:'puck',slot:1};
const PHASE_POSITIONS=[
 ['forwards','VF'],['forwards','C'],['forwards','HF'],['defense','VB'],['defense','HB']
];
function tacticsPhaseSlot(slot){
 const entry=PHASE_POSITIONS[slot];if(!entry)return null;
 const [group,label]=entry,index=group==='forwards'?tacticsPhaseUI.line*3+slot:tacticsPhaseUI.pair*2+slot-3;
 return {group,index,label,player:playerById(tacticsId(group,index))};
}
function tacticsPhaseSelect(key,value,source=null){
 if(key==='phase'? !Object.hasOwn(TACTICS_PHASES,value):
  !Object.hasOwn({line:4,pair:3,slot:5},key)||!Number.isInteger(value)||value<0||value>={line:4,pair:3,slot:5}[key])return;
 tacticsPhaseUI[key]=value;render();document.getElementById(source||'hm-phase-'+key+(key==='phase'||key==='slot'?'-'+value:''))?.focus?.({preventScroll:true});
}
function tacticsPhaseCanEdit(){return (!state.live||state.live.finished)&&managerEmployed();}
function tacticsPhaseSet(value){
 const {phase,slot}=tacticsPhaseUI,entry=tacticsPhaseSlot(slot),roles=globalThis.NewIce?.phaseRoles?.[phase];
 if(!entry||!roles||!tacticsPhaseCanEdit()||(value!==''&&!Object.hasOwn(roles,value)))return;
 const before=tacticsBefore(),{group,index}=entry;
 const old=state.tacticsPhaseRoles;
 const store=state.tacticsPhaseRoles=old&&typeof old==='object'&&!Array.isArray(old)?old:{};
 const options=globalThis.NewIce.phaseRolesOf(store[group]?.[index]);
 if(value)options[phase]=value;else delete options[phase];
 store[group]={...store[group]};
 if(Object.keys(options).length)store[group][index]=options;else delete store[group][index];
 tacticsRemember(before,'Spelfas: '+TACTICS_PHASES[phase]);save();render();
 document.getElementById('hm-phase-role')?.focus?.({preventScroll:true});
}
function tacticsPhaseCoordinates(slot,role,phase){
 if(role==='support')return [39,slot<2?35:65];
 if(role==='width')return [63,slot===2||slot===4?86:14];
 if(role==='net')return [83,50+(slot-2)*5];
 if(role==='cover')return [34+(slot%2)*8,43+(slot%3)*7];
 if(role==='press')return [58+(slot%3)*7,25+(slot%3)*25];
 return (phase==='puck'?[[63,19],[58,49],[63,81],[32,30],[32,70]]:
  phase==='loss'?[[67,23],[55,49],[63,76],[34,30],[34,70]]:
  [[49,24],[38,49],[49,76],[22,33],[22,67]])[slot];
}
function tacticsPhaseRink(){
 return '<svg viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true"><rect x="4" y="4" width="592" height="292" rx="60" fill="#dbe8ec" stroke="#7193a6" stroke-width="4"/><path d="M225 5v290m150-290v290" stroke="#5084b0" stroke-width="5"/><path d="M300 5v290M43 32v236m514-236v236" stroke="#b16775" stroke-width="3"/><g fill="none" stroke="#b97b87" stroke-width="2"><circle cx="150" cy="82" r="37"/><circle cx="150" cy="218" r="37"/><circle cx="450" cy="82" r="37"/><circle cx="450" cy="218" r="37"/><circle cx="300" cy="150" r="36"/><path d="M42 135H30v30h12m516-30h12v30h-12"/></g></svg>';
}
function tacticsPhaseBoard(){
 const {line,pair,phase,slot}=tacticsPhaseUI,roles=globalThis.NewIce?.phaseRoles?.[phase]||{},editable=tacticsPhaseCanEdit();
 const pick=tacticsPhaseSlot(slot);
 const current=e=>globalThis.NewIce?.phaseRolesOf(state.tacticsPhaseRoles?.[e.group]?.[e.index])?.[phase]||'';
 const pos=PHASE_POSITIONS.map((_,i)=>{const entry=tacticsPhaseSlot(i),key=current(entry),[x,y]=tacticsPhaseCoordinates(i,key,phase);return {entry,key,x,y,i};});
 const options=(n,label)=>Object.fromEntries(Array.from({length:n},(_,i)=>[i,label+' '+(i+1)]));
 return `<section class="hm-phase-board" aria-label="Spelsystem vid fem mot fem">
 <header><div><h2>Femmans spelsystem</h2><p>Välj kedja, backpar och spelfas. Uppgifterna följer platsen om du byter spelare.</p></div><div class="hm-phase-selects">${hmSelect('hm-phase-line','Kedja',options(4,'Kedja'),line,"tacticsPhaseSelect('line',Number(this.value))")}${hmSelect('hm-phase-pair','Backpar',options(3,'Backpar'),pair,"tacticsPhaseSelect('pair',Number(this.value))")}</div></header>
 <nav class="hm-view-tabs" aria-label="Spelfas">${Object.entries(TACTICS_PHASES).map(([k,label])=>`<button id="hm-phase-phase-${k}" type="button" aria-pressed="${phase===k}" onclick="tacticsPhaseSelect('phase','${k}')">${label}</button>`).join('')}</nav>
 <div class="hm-phase-grid"><div class="hm-phase-rink">${tacticsPhaseRink()}<span class="hm-phase-direction">Anfallsriktning →</span>${pos.map(({entry,key,x,y,i})=>`<button id="hm-phase-slot-${i}" type="button" class="hm-phase-marker" style="--hm-x:${x}%;--hm-y:${y}%" aria-pressed="${slot===i}" onclick="tacticsPhaseSelect('slot',${i})"><strong>${entry.label} · ${trainingSafe(entry.player?.name||'Vakant')}</strong><small>${roles[key]||'Lagets grundplan'}</small></button>`).join('')}</div>
 <aside class="hm-phase-instructions"><h3>${pick.label} · ${trainingSafe(pick.player?.name||'Vakant')}</h3>
 ${hmSelect('hm-phase-select-slot','Plats i femman',pos.map(({entry,i})=>[i,entry.label+' · '+(entry.player?.name||'Vakant')]),slot,"tacticsPhaseSelect('slot',Number(this.value),'hm-phase-select-slot')")}
 ${hmSelect('hm-phase-role','Uppgift · '+TACTICS_PHASES[phase],{'':'Följ lagets grundplan',...roles},current(pick),'tacticsPhaseSet(this.value)',{disabled:!editable})}
 <p>${phase==='loss'?'Gäller de första tre sekunderna efter att motståndaren tar kontroll över pucken.':'Rinken visar ungefärlig position. På isen anpassar sig spelaren till pucken och motståndet.'}</p>
 <p>${editable?'Gäller i nästa nya match i svenska 2D-motorn, vid fem mot fem. PP och BP påverkas inte.':'Uppgifterna är låsta under pågående match. Ändra dem inför nästa match.'}</p>
 <button type="button" class="tw-undo" onclick="tacticsUndo()" ${!editable||!tacticsCanUndo()?'disabled':''}>↶ Ångra</button></aside></div></section>`;
}

function tacticsMatchingForm(id,raw,action,disabled){
 const order=globalThis.NewIce.spatialMatchupOf(raw);
 const units=[['','Ingen särskild kedja'],...Array.from({length:4},(_,i)=>[i,'Kedja '+(i+1)])];
 const entries=[
  ['line','Vår matchningskedja',units],['target','Mot deras kedja',units],
  ['draw','Defensiv tekning',units],['rotation','Kedjeanvändning',{rollFour:'Rulla fyra',topHeavy:'Mer tid åt toppkedjorna'}]
 ];
 return `<div class="hm-phase-selects">${entries.map(([key,label,values])=>hmSelect(id+'-'+key,label,values,order[key]??'',action+"('"+key+"',this.value)",{disabled})).join('')}</div>
 <p class="hm-matchup-notice">Matchning är ett önskemål vid nästa lämpliga byte, inte en garanti. PP/BP, låsta byten, tillgänglighet och manuella kedjeval går först.</p>`;
}
function tacticsMatchingSet(key,value){
 const g=matchBriefFixture();
 if(!g||!tacticsPhaseCanEdit()||!Object.hasOwn({line:1,target:1,draw:1,rotation:1,pair:1},key))return false;
 const s=state.tacticsMatching,record=s?.club===managerClub()&&s?.opponent===g.opponent&&s?.date===g.date?s:null;
 const orders=globalThis.NewIce.spatialMatchupOf(record?.orders),next=key==='rotation'?value:value===''?null:Number(value);
 if(key==='rotation'?!['rollFour','topHeavy'].includes(next):next!==null&&(!Number.isInteger(next)||next<0||next>(key==='pair'?2:3)))return false;
 state.tacticsMatching={club:managerClub(),opponent:g.opponent,date:g.date,
  orders:key==='pair'?orders:globalThis.NewIce.spatialMatchupOf({...orders,[key]:next}),preferredPair:key==='pair'?next:record?.preferredPair??null};
 save();render();document.getElementById('hm-pre-matchup-'+key)?.focus?.({preventScroll:true});return true;
}
function tacticsMatchingBoard(){
 const g=matchBriefFixture(),s=state.tacticsMatching;
 if(!g)return '<section class="hm-phase-board"><h2>Matchning</h2><p>Ingen kommande match i kalendern.</p></section>';
 const stored=s?.club===managerClub()&&s?.opponent===g.opponent&&s?.date===g.date?s:null;
 const rival=rivalLineup(g.opponent,managerClub()).lines;
 const order=globalThis.NewIce.spatialMatchupOf(stored?.orders),pair=stored?.preferredPair??null;
 const paired=globalThis.NewIceSeason.matchBackPairs(order.target==null?null:order.line,pair);
 const names=players=>players.filter(Boolean).map(p=>trainingSafe(p.name)).join(' · ')||'Uppställning ej tillgänglig';
 return `<section class="hm-phase-board hm-matchup-board" aria-label="Matchning inför nästa match"><header><div><h2>Matchning mot ${trainingSafe(g.opponent)}</h2><p>${calText(g.date)} · Förväntad motståndaruppställning, inte bekräftad.</p></div></header>
 <table class="hm-matchup-table"><thead><tr><th scope="col">Kedja</th><th scope="col">${trainingSafe(managerClub())}</th><th scope="col">${trainingSafe(g.opponent)}</th></tr></thead><tbody>
 ${[0,1,2,3].map(i=>`<tr><th scope="row">Kedja ${i+1}</th><td class="${i===order.line?'hm-matching-mark':''}">${names(state.lines.forwards.slice(i*3,i*3+3).map(playerById))}<small>Backpar ${paired[i]+1}: ${names(state.lines.defense.slice(paired[i]*2,paired[i]*2+2).map(playerById))}</small>${order.draw===i?'<small>Defensiv tekning</small>':''}</td><td class="${i===order.target?'hm-matching-mark':''}">${names(rival[i]||[])}</td></tr>`).join('')}</tbody></table>
 ${tacticsMatchingForm('hm-pre-matchup',stored?.orders,'tacticsMatchingSet',!tacticsPhaseCanEdit())}
 ${hmSelect('hm-pre-matchup-pair','Backpar med matchningskedjan',[['','Ordinarie backpar'],[0,'Backpar 1'],[1,'Backpar 2'],[2,'Backpar 3']],pair??'',"tacticsMatchingSet('pair',this.value)",{disabled:!tacticsPhaseCanEdit(),note:'Välj båda matchningskedjorna först. Backparet följer sedan den egna femman vid fem mot fem.'})}
 <p>Förbereder nästa match i svenska 2D-motorn. Om du prioriterar toppkedjorna får de längre byten, på bekostnad av ork.</p></section>`;
}

function tacticsUpcomingStrip(){
 const fixture=matchBriefFixture(),line=tacticsPhaseUI.line,pair=tacticsPhaseUI.pair;
 if(!fixture||state.live&&!state.live.finished)return '';
 const action=trainingSafe('tacticsOpenOpponent('+JSON.stringify(matchBriefKey(fixture))+')');
 return `<div class="hm-tactics-context" aria-label="Förberedelser för vald femma"><span>Nästa match: <strong>${trainingSafe(fixture.opponent)}</strong> · ${calText(fixture.date)}</span><span>Vald femma: <strong>Kedja ${line+1} + backpar ${pair+1}</strong></span><button type="button" class="tw-link" onclick="${action}">Öppna nästa motståndsrapport →</button></div>`;
}
function tacticsOpenOpponent(key){
 const g=matchBriefFixture();
 if(!g||matchBriefKey(g)!==key||state.live&&!state.live.finished)return false;
 // Record the outgoing page before replacing the report's selected opponent.
 deskNavigate('opponents');
 rivalsSelected=g.opponent;render();deskBrowserBefore();return true;
}
function tacticsOpenFromBrief(key,view){
 const g=matchBriefFixture();
 if(!g||matchBriefKey(g)!==key||!['phase','matching'].includes(view)||state.live&&!state.live.finished)return false;
 deskNavigate('lines');
 if(view==='phase')tacticsPhaseUI.phase='loss';
 tacticsTab(view);deskBrowserBefore();
 document.getElementById('tw-tab-'+view)?.focus?.({preventScroll:true});
 return true;
}

function tacticsLivePhaseRink(rows,phase,slot,unit,onIce){
 const roles=globalThis.NewIce.phaseRoles[phase],p=rows[slot],role=p?.phaseRoles?.[phase]||'';
 const picker=hmSelect('hm-live-phase-unit','Femma',Object.fromEntries([0,1,2,3].map(i=>[i,'Femma '+(i+1)])),unit,"IceCareer.phaseBoard('unit',Number(this.value))");
 return `<div class="hm-live-phase"><header>${picker}<p>${onIce?'Visar vilka som faktiskt är på isen i den valda femman.':'Vald femma visas för förberedelse inför ett kommande byte.'}</p></header>
 <nav class="hm-view-tabs" aria-label="Spelfas från båset">${Object.entries(TACTICS_PHASES).map(([k,label])=>`<button id="hm-live-phase-phase-${k}" type="button" aria-pressed="${phase===k}" onclick="IceCareer.phaseBoard('phase','${k}')">${label}</button>`).join('')}</nav>
 <div class="hm-phase-rink">${tacticsPhaseRink()}${PHASE_POSITIONS.map((entry,i)=>{
  const actor=rows[i],key=actor?.phaseRoles?.[phase]||'',[x,y]=tacticsPhaseCoordinates(i,key,phase);
  return `<button id="hm-live-phase-slot-${i}" type="button" class="hm-phase-marker" style="--hm-x:${x}%;--hm-y:${y}%" aria-pressed="${slot===i}" onclick="IceCareer.phaseBoard('slot',${i})"><strong>${entry[1]} · ${trainingSafe(actor?.name||'Vakant')}</strong><small>${roles[key]||'Grundplan'}</small></button>`;
 }).join('')}</div>
 ${hmSelect('hm-live-phase-select-slot','Plats i femman',rows.map((entry,i)=>[i,PHASE_POSITIONS[i][1]+' · '+(entry?.name||'Vakant')]),slot,"IceCareer.phaseBoard('slot',Number(this.value),'hm-live-phase-select-slot')")}
 ${hmSelect('hm-live-phase-order','Spelaruppgift · '+TACTICS_PHASES[phase],{'':'Följ lagets grundplan',...roles},role,'IceCareer.phaseOrder(this.value,'+JSON.stringify(p?.id??null)+','+JSON.stringify(phase)+')',{disabled:!p})}
 <p>Gäller den här matchen när spelaren är på isen vid fem mot fem. Ändringen sparas inte som plan inför nästa match.</p></div>`;
}
function tacticsPhaseReport(m){
 const vocabulary=globalThis.NewIce.phaseRoles;
 const rows=Array.isArray(m?.phaseRoleUse)?m.phaseRoleUse.filter(r=>r&&typeof r.name==='string'&&
  Object.hasOwn(vocabulary,r.phase)&&Object.hasOwn(vocabulary[r.phase],r.role)&&Number.isFinite(r.seconds)&&r.seconds>=0):[];
 if(!rows.length)return '';
 return `<section class="mw-panel"><h2>Spelfaser på isen</h2><p>Registrerad tid då instruktionen användes för att beräkna spelarens rörelsemål vid fem mot fem. Det visar användning, inte om uppgiften förbättrade resultatet.</p><table class="hm-matchup-table"><thead><tr><th scope="col">Spelare</th><th scope="col">Fas och uppgift</th><th scope="col">Använd tid</th></tr></thead><tbody>${rows.slice(0,40).map(r=>`<tr><th scope="row">${trainingSafe(r.name)}</th><td>${TACTICS_PHASES[r.phase]} · ${vocabulary[r.phase]?.[r.role]||''}</td><td>${r.seconds<1?'Mindre än 1 s':Math.round(r.seconds)+' s'}</td></tr>`).join('')}</tbody></table></section>`;
}
