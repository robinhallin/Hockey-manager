"use strict";
(() => {
 const mode=HockeyDraft, body=document.getElementById('draft-body'),form=document.getElementById('draft-start'), info=document.getElementById('draft-info');
 const safe=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 let state=null, result=null, busy=false;
 function view(){
  const x=mode.status(state);
  const title=x.done?'Redo för nedsläpp':state.names[x.side]+' väljer '+mode.roles[x.role].toLocaleLowerCase('sv-SE');
  info.textContent=x.done?'Elva spelare i varje lag. Spela tre perioder à tre minuter, förlängning och straffar vid behov.':`Omgång ${x.round+1} av 11. Välj en av de lottade spelarna.`;
  body.innerHTML=`<h2 tabindex="-1" id="draft-step">${safe(title)}</h2>${x.done?'':`<div class="draft-options" role="group" aria-label="Tillgängliga spelare">${mode.offers(state).map(p=>`<button data-pick="${safe(p.id)}"><strong>${safe(p.name)}</strong><small>${safe(p.source)} · ${p.grade}/20</small></button>`).join('')}</div>`}<div class="draft-grid">${state.names.map((name,side)=>`<article><h3>${safe(name)}</h3><small>${mode.roster(state,side).length}/11 spelare</small><ul>${mode.roster(state,side).map(q=>`<li>${safe(q.player.name)} · ${mode.roles[q.role]}</li>`).join('')||'<li>Ingen spelare vald ännu.</li>'}</ul>${x.done?`<label>Spelsätt <select aria-label="Spelsätt för ${safe(name)}" data-plan="${side}" ${busy||result?'disabled':''}>${Object.entries(mode.tactics).map(([k,t])=>`<option value="${k}" ${state.plans[side]===k?'selected':''}>${safe(t.label)}</option>`).join('')}</select></label>`:''}</article>`).join('')}</div>${x.done&&!result?`<p><button id="draft-play" ${busy?'disabled':''}>${busy?'Matchen spelas…':'Spela matchen'}</button></p>`:''}${result?`<section class="draft-result" aria-label="Matchprotokoll"><h2>${safe(state.names[result.winner])} vinner</h2><p class="draft-score">${result.score.join(' – ')}</p><p>${{SO:'Straffavgörande',OT:'Förlängning',REG:'Ordinarie tid'}[result.via]}</p><table><thead><tr><th>Matchstatistik</th><th>${safe(state.names[0])}</th><th>${safe(state.names[1])}</th></tr></thead><tbody>${[['Skott','shots'],['Räddningar','saves'],['Powerplaymål','ppGoals']].map(([label,key])=>`<tr><th>${label}</th>${result.teams.map(t=>`<td>${t[key]}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`:''}`;
  body.querySelectorAll('[data-pick]').forEach(button=>button.addEventListener('click',()=>{if(mode.pick(state,button.dataset.pick)){view();document.getElementById('draft-step').focus();}}));
  body.querySelectorAll('[data-plan]').forEach(select=>select.addEventListener('change',()=>mode.plan(state,Number(select.dataset.plan),select.value)));
  document.getElementById('draft-play')?.addEventListener('click',play);
 }
 function play(){
  if(!state||busy||result)return;busy=true;view();form.querySelector('button').disabled=true;
  const fixture=mode.fixture(state),job=NewIceRound.runner(fixture);
  const tick=()=>{try{const next=job.slice(1200);if(next){result=NewIceRound.validate(next,fixture);busy=false;form.querySelector('button').disabled=false;view();body.querySelector('.draft-result h2')?.scrollIntoView?.({block:'nearest'});}else setTimeout(tick,0);}catch(error){busy=false;form.querySelector('button').disabled=false;view();info.textContent='Matchen kunde inte avslutas: '+error.message;}};
  setTimeout(tick,0);
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(busy)return;try{state=mode.make(crypto.getRandomValues(new Uint32Array(1))[0],[form.elements.home.value,form.elements.away.value]);result=null;view();document.getElementById('draft-step').focus();}catch(error){info.textContent=error.message;}});
})();
