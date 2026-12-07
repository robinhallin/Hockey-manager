"use strict";

// Shared presentation components. Callers still own the career actions and their guards.
function hmControlId(group,value){return 'hm-'+group+'-'+String(value);}
function hmChoiceButtons(group,entries,selected,action,{page=false,activeClass='',buttonClass=''}={}){
 const values=Array.isArray(entries)?entries:Object.entries(entries);
 return values.map(([key,label])=>{
  const active=String(key)===String(selected);
  return `<button type="button" id="${trainingSafe(hmControlId(group,key))}" class="${buttonClass}${active&&activeClass?' '+activeClass:''}" ${page?(active?'aria-current="page"':''):`aria-pressed="${active}"`} onclick="${trainingSafe(action(key))}">${trainingSafe(label)}</button>`;
 }).join('');
}
function hmViewTabs(group,label,entries,selected,action,cls='',options={}){
 return `<nav class="${cls} hm-view-tabs" data-hm-axis aria-label="${trainingSafe(label)}">${hmChoiceButtons(group,entries,selected,action,options)}</nav>`;
}
function hmShortChoice(group,label,entries,selected,action,note=''){
 return `<div class="hm-short-choice" role="group" aria-labelledby="${hmControlId(group,'label')}"><span id="${hmControlId(group,'label')}">${trainingSafe(label)}</span><div class="hm-short-buttons" data-hm-axis>${hmChoiceButtons(group,entries,selected,action)}</div>${note?`<small>${trainingSafe(note)}</small>`:''}</div>`;
}
function hmSelect(id,label,entries,selected,action,{note='',disabled=false,cls='',search=''}={}){
 const values=Array.isArray(entries)?entries:Object.entries(entries);
 const options=values.map(([value,text])=>`<option value="${trainingSafe(value)}"${String(value)===String(selected)?' selected':''}>${trainingSafe(text)}</option>`).join('');
 const control=`<label class="hm-field ${cls}"><span>${trainingSafe(label)}</span><select id="${trainingSafe(id)}" aria-label="${trainingSafe(label)}"${note?` aria-describedby="${trainingSafe(id)}-hint"`:''}${disabled?' disabled':''} onchange="${trainingSafe(action)}">${options}</select>${note?`<small id="${trainingSafe(id)}-hint">${trainingSafe(note)}</small>`:''}</label>`;
 if(!search||disabled||values.length<10)return control;
 return `<div class="hm-long-picker"><label class="hm-field"><span>${trainingSafe(search)}</span><input type="search" aria-controls="${trainingSafe(id)}" oninput="hmFilterSelect('${trainingSafe(id)}',this.value)" placeholder="Skriv för att filtrera"></label>${control}<small id="${trainingSafe(id)}-count" role="status"></small></div>`;
}
function hmFilterSelect(id,query){
 const select=document.getElementById(id);if(!select)return;
 let count=0;
 for(const option of select.options){const match=hmSearchMatches(query,option.text);if(match)count++;option.hidden=!match&&!option.selected;}
 const output=document.getElementById(id+'-count');
 if(output)output.textContent=query.trim()?(count?count+' '+(count===1?'träff':'träffar'):'Inga träffar. Ditt nuvarande val ligger kvar.'):'';

}
function hmFilterStrip(group,rows,remove){
 return rows.length?`<div class="hm-recruit-chips hm-filter-strip" role="group" aria-label="Aktiva filter"><strong>Aktiva filter</strong>${rows.map(([key,label])=>`<button type="button" id="${hmControlId(group,key)}" aria-label="Ta bort filter: ${trainingSafe(label)}" onclick="${trainingSafe(remove(key))}">${trainingSafe(label)} <span aria-hidden="true">×</span></button>`).join('')}</div>`:'';
}
function hmNormalizeQuery(value){return String(value??'').trim().toLocaleLowerCase('sv').normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
function hmSearchMatches(query,haystack){
 const words=hmNormalizeQuery(query).split(/\s+/).filter(Boolean);
 if(!words.length)return true;
 const text=hmNormalizeQuery(haystack);
 return words.every(word=>text.includes(word));
}

const HM_WORKSPACE_LINKS={
 overview:[['Dagens beslut',"managerOpenAgenda()"],['Nästa match',"deskNavigate('schedule')"],['Matchförberedelser',"deskNavigate('tactics')"]],
 squad:[['Uttagning till nästa match',"deskNavigate('tactics')"],['Utgående kontrakt',"deskNavigate('squad','contracts')"],['Medicinskt team',"deskNavigate('medical')"]],
 lines:[['Spelartruppen',"deskNavigate('squad')"],['Lagorder',"tacticsReviewOrders()"],['Motståndsrapport',"deskNavigate('opponents')"]],
 locker:[['Truppstatus',"deskNavigate('squad')"],['Medicinskt team',"deskNavigate('medical')"],['Spelarutveckling',"deskNavigate('training')"]],
 training:[['Träningsdagar i kalendern',"deskNavigate('calendar')"],['Truppstatus',"deskNavigate('squad')"],['Laguttagning',"deskNavigate('tactics')"]],
 recruitment:[['Ledigt löneutrymme',"deskNavigate('finance')"],['Utgående kontrakt',"deskNavigate('squad','contracts')"],['Juniorer',"deskNavigate('juniors')"]],
 club:[['Bud & avtal',"deskNavigate('transfers','deals')"],['Utgående kontrakt',"deskNavigate('squad','contracts')"],['Dagens beslut',"managerOpenAgenda()"]],
 world:[['Spelarsök & scouting',"deskNavigate('transfers','search')"],['Klubbens juniorer',"deskNavigate('juniors')"],['Matchlista',"deskNavigate('schedule')"]],
 matches:[['Dagsprogram',"deskNavigate('calendar')"],['Uttagning och taktik',"deskNavigate('tactics')"],['Laganalys över tid',"matchesOpenTrends()"]]
};
function hmWorkspaceRelated(){
 const links=HM_WORKSPACE_LINKS[deskCurrentPrimary()];
 if(!links?.length)return '';
 return `<details class="hm-related"><summary>Genvägar</summary><div>${links.map(([label,action])=>`<button type="button" onclick="this.closest('details').open=false;${action}">${label}</button>`).join('')}</div></details>`;
}

document.addEventListener('keydown',event=>{
 if(event.key==='Escape'){
  const related=event.target?.closest?.('.hm-related[open]');
  if(related){related.open=false;related.querySelector('summary')?.focus();event.preventDefault();}
  return;
 }
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
 const target=event.target,group=target?.closest?.('[data-hm-axis]');
 if(!group||target.tagName!=='BUTTON')return;
 const buttons=[...group.querySelectorAll('button:not([disabled])')];
 if(!buttons.length)return;
 const index=buttons.indexOf(target);
 if(index<0)return;
 const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1)+buttons.length)%buttons.length;
 buttons[next]?.focus();event.preventDefault();
});
function hmRestoreControlFocus(event){
 const el=event.target?.closest?.('button[id^="hm-"],select[id],input[id][type=search]');
 if(!el||document.activeElement!==el||typeof queueMicrotask!=='function')return;
 const id=el.id,page=state.page,owner=state,dialog=el.closest('dialog');
 queueMicrotask(()=>{
  if(!el.isConnected&&state===owner&&state.page===page&&(!dialog||dialog.id&&document.getElementById(dialog.id)?.open)){
   // Respect explicit focus moves by the interaction itself.
   if(document.activeElement&&document.activeElement!==document.body&&document.activeElement!==document.getElementById('content'))return;
   document.getElementById(id)?.focus({preventScroll:true});
  }
 });
}
document.addEventListener('click',hmRestoreControlFocus,true);
document.addEventListener('change',hmRestoreControlFocus,true);
