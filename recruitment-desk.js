"use strict";
// A compact decision desk over the existing scouting, budget and transfer systems.
const recruitmentViewState={};
function recruitmentCaptureView(){
 const root=document.querySelector?.('.recruitment-desk');if(!root?.dataset){recruitmentViewState.tab=null;return;}
 recruitmentViewState.tab=root.dataset.tab;
 recruitmentViewState.scroll=Array.from(root.querySelectorAll('[data-rd-scroll]')).map(el=>[el.dataset.rdScroll,el.scrollTop]);
 const dialog=document.getElementById('recruitment-dialog');recruitmentViewState.dialog=dialog?.open?dialog.dataset.context:null;
 if(dialog?.open){recruitmentViewState.dialogScroll=dialog.scrollTop;recruitmentViewState.focus=Array.from(dialog.querySelectorAll('button,input,select,summary')).indexOf(document.activeElement);}
}
function recruitmentRestoreView(){
 const root=document.querySelector('.recruitment-desk');if(!root?.dataset)return;
 if(root.dataset.tab===recruitmentViewState.tab)for(const [key,top] of recruitmentViewState.scroll||[]){const el=root.querySelector(`[data-rd-scroll="${key}"]`);if(el)el.scrollTop=top;}
 const dialog=document.getElementById('recruitment-dialog');
 if(dialog&&recruitHub.drawer){dialog.showModal();if(dialog.dataset.context===recruitmentViewState.dialog){dialog.scrollTop=recruitmentViewState.dialogScroll||0;dialog.querySelectorAll('button,input,select,summary')[recruitmentViewState.focus]?.focus({preventScroll:true});}}
}
function recruitmentClose(){recruitHub.drawer=null;recruitHub.reportDelivery=null;recruitHub.reportFocus=null;render();const buttons=Array.from(document.querySelectorAll('button'));(buttons.find(b=>b.textContent===recruitmentViewState.returnText)||document.querySelector('[data-rd-return]'))?.focus?.();}
function recruitmentRememberFocus(){if(!document.getElementById('recruitment-dialog')?.open)recruitmentViewState.returnText=document.activeElement?.textContent;}
function recruitmentOpen(drawer){recruitmentRememberFocus();if(!['player','filters','compare','focusCompare'].includes(drawer))return;recruitHub.drawer=drawer;render();}
function recruitmentNeed(profile){if(!RECRUIT_PROFILES[profile])return;recruitHub.overviewProfile=profile;recruitHub.overviewQuery='';recruitHub.page=0;recruitHub.player=null;recruitHub.sort='profile';recruitHub.direction=1;render();}
function recruitmentSort(key){if(!['profile','name','age','role','ability','knowledge','salary','fee'].includes(key))return;recruitHub.direction=recruitHub.sort===key?-(recruitHub.direction||1):1;recruitHub.sort=key;recruitHub.page=0;render();}
function recruitmentQuery(form){if(state.recruitment.tab==='overview')recruitHub.overviewQuery=form.elements.query.value;else recruitFilters().query=form.elements.query.value;recruitHub.page=0;queueInterfaceSave();render();}
function recruitmentProfile(){return state.page==='transfers'&&state.recruitment.tab==='overview'?recruitHub.overviewProfile:recruitFilters().profile;}
function recruitmentKnowledge(p,a=playerAssessment(p)){return a.own?'Egen trupp':!a.known?'Ej observerad':scoutReportAge(state.scoutReports[String(p.id)])>=60?'Äldre underlag':a.familiarity>=.65?'God':a.familiarity>=.35?'Delvis':'Begränsad';}
function recruitmentPriorities(){
 const coverage=recruitmentCoverage().filter(c=>c.need||c.futureNeed).map(c=>({name:c.profile,label:c.name,need:c.need,futureNeed:c.futureNeed,secure:c.future.length,count:c.count,target:c.target,temporary:c.temporary,qualityGap:0})).sort((a,b)=>b.need-a.need||b.futureNeed-a.futureNeed);
 const roles=recruitmentNeeds().filter(n=>!coverage.some(c=>c.name===n.name)).sort((a,b)=>b.need-a.need||b.futureNeed-a.futureNeed||b.qualityGap-a.qualityGap);
 return [...coverage,...roles].slice(0,2);
}
function recruitmentCandidates(tab){
 let list;
 if(tab==='overview')list=recruitCandidates({country:'ALL',profile:recruitHub.overviewProfile||'ALL',availability:'all',maxAge:60,maxFee:50000000,query:recruitHub.overviewQuery||'',attribute:'',minAttribute:10,position:'ALL',hand:'ALL',league:'ALL',knowledge:'all',interest:'all',minAge:15});
 else list=hubCandidates(tab);
 const profile=tab==='overview'?recruitHub.overviewProfile:recruitFilters().profile,key=recruitHub.sort,direction=recruitHub.direction||1,cache=new Map();
 const value=p=>{if(cache.has(p.id))return cache.get(p.id);const a=playerAssessment(p);let v;
  if(key==='name')v=p.name;else if(key==='age')v=p.age;else if(key==='knowledge')v=a.known?a.familiarity:null;
  else if(key==='role')v=a.known?a.roles[0].name:null;else if(key==='ability')v=a.known?a.current:null;
  else if(key==='salary')v=scoutingCost(p).low;else if(key==='fee')v=scoutingCost(p).feeLow;
  else v=a.known?(RECRUIT_PROFILES[profile]?recruitRoleValue(p,profile):a.current):null;
  cache.set(p.id,v);return v;};
 return list.slice().sort((a,b)=>{const x=value(a),y=value(b);if(x===null||y===null)return x===y?a.name.localeCompare(b.name,'sv'):x===null?1:-1;const d=typeof x==='string'?x.localeCompare(y,'sv'):(['profile','ability','knowledge'].includes(key)?y-x:x-y);return direction*d||a.name.localeCompare(b.name,'sv');});
}
function recruitmentBudgetRibbon(b){
 const items=[
  ['cash','Kassa efter bud',b.availableCash,'',b.fees?'Reserverat i köpbud: '+careerMoney(b.fees)+'.':'Inga reserverade köpbud.'],
  ['wages','Löneutrymme i år',b.wageRoom,'/år',b.salaryReserved?'Pågående bud och lån reserverar '+careerMoney(b.salaryReserved)+'/år.':'Efter löner för nuvarande trupp.'],
  ['future','Löneutrymme nästa säsong',b.futureRoom,'/år','Med kända avtal, pågående bud och återvändande lån.']
 ];
 return `<section class="hm-recruit-budget" aria-label="Utrymme för spelarbud"><dl>${items.map(([id,label,value,suffix,note])=>`<div data-budget="${id}" data-tone="${value<0?'negative':'neutral'}"><dt>${label}</dt><dd>${careerMoney(value)}${suffix}<small>${trainingSafe(note)}</small></dd></div>`).join('')}</dl><div class="hm-recruit-budget-action"><small>${trainingSafe(calendarDeadlineText())}</small><button type="button" class="rd-link" id="hm-recruit-budget-open" onclick="deskNavigate('finance')">Öppna klubbekonomin ${deskIcon('arrow')}</button></div></section>`;
}
function recruitmentHeading(tab){
 const titles={overview:'Rekrytering',needs:'Truppplanering',search:'Sök spelare',world:'Sök spelare',free:'Sök spelare',missions:'Scoutuppdrag',shortlist:'Rapporter och bevakning',deals:'Bud och avtal',loans:'Lån',history:'Tidigare affärer'};
 return `<header class="rd-heading hm-page-heading"><div><span class="rd-eyebrow">${trainingSafe(managerClub())} · REKRYTERING</span><h1>${titles[tab]||'Rekrytering'}</h1></div></header>`;
}
function recruitmentNeedsDecision(row){
 if(row.key.startsWith('incoming:'))return incomingOfferOpen(row.d)&&(row.d.stage||'offer')==='offer';
 return row.status==='counter'||(row.status==='pending'&&Boolean(row.d.counter));
}
function recruitmentStart(){
 const first=recruitmentPriorities()[0],actionable=hubAffairRows().find(recruitmentNeedsDecision);
 const nextAction=actionable?rfAction('officeOpenDeal',actionable.key):`deskNavigate('transfers','${first?.need||first?.futureNeed?'needs':'search'}')`;
 const title=actionable?'Ett bud väntar på beslut':first?.need?`Se över ${(first.label||first.name).toLocaleLowerCase('sv')}`:first?.futureNeed?`Planera nästa säsongs ${(first.label||first.name).toLocaleLowerCase('sv')}`:'Sök efter en förstärkning';
 const note=actionable?'Granska villkoren innan du går vidare.':first?.need?`${first.count} spelklara. Riktmärke: ${first.target}.`:first?.futureNeed?`${first.secure} spelare säkrade. Riktmärke: ${first.target}.`:'Välj position eller sök på namn. Du behöver inte skapa ett fokus först.';
 const items=[
  ['needs','Planera truppen','Se vilka positioner som behöver täckas nu och nästa säsong.'],
  ['search','Hitta spelare','Sök på namn eller position. Välj en spelare för att beställa scouting.'],
  ['shortlist','Läs rapporter','Jämför scoutade spelare och följ dina bevakningar.'],
  ['deals','Hantera bud','Se svar från klubbar, förhandla och följ dina avtal.']
 ];
 return `<section class="rd-start" aria-label="Börja rekrytera"><div class="rd-next"><div><small>Nästa steg</small><h2>${trainingSafe(title)}</h2><p>${trainingSafe(note)}</p></div><button class="btn" type="button" onclick="${nextAction}">${actionable?'Granska bud':first?.need||first?.futureNeed?'Öppna truppplanen':'Sök spelare'}</button></div><ol>${items.map(([tab,name,desc],i)=>`<li><button type="button" onclick="${tab==='shortlist'?'scoutingOpenReports()':`deskNavigate('transfers','${tab}')`}"><span aria-hidden="true">${i+1}</span><strong>${name}</strong><small>${desc}</small></button></li>`).join('')}</ol></section>`;
}
function recruitmentNeedsStrip(){const priorities=recruitmentPriorities();return `<section class="rd-priorities"><header><h2>Prioriterade behov</h2><button class="rd-link" onclick="deskNavigate('transfers','needs')">Truppplanering →</button></header><div>${priorities.map(n=>`<button class="rd-need" aria-pressed="${recruitHub.overviewProfile===n.name}" onclick="recruitmentNeed('${n.name}')">${deskIcon(n.name==='Målvakt'?'club':'training')}<span><strong>${trainingSafe(n.label||n.name)} <em>· ${n.need?n.temporary?'Tillfällig frånvaro':'Täckning nu':n.futureNeed?'Nästa säsong':n.qualityGap?'Möjlig uppgradering':'Täckt'}</em></strong><small>${n.need?`${n.count} spelklara · riktmärke ${n.target}. Pröva interna alternativ.`:n.futureNeed?`${n.secure} säkrade · riktmärke ${n.target}. Se över förlängningar.`:n.qualityGap?`${n.qualityCount} når stabens kvalitetsmål · mål ${n.target}`:'Inget identifierat behov av fler spelare.'}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div><p>${recruitmentCoverage().map(c=>`${c.name}: ${c.count} spelklara${c.need?' · '+c.need+' under riktmärket':' · täckt'}`).join(' <span>│</span> ')}</p></section>`;}
function recruitmentSearchContext(){
 const context=recruitHub.needSearch;
 if(!context||context.club!==managerClub()||context.profile!==recruitFilters().profile)return '';
 const {profile,scope}=context;
 const coverage=scope==='role'?null:recruitmentCoverage().find(c=>c.profile===profile);
 if(scope!=='role'&&!coverage)return '';
 const title=scope==='role'?'Kvalitet och roll':scope==='future'?'Nästa säsong':'Täckning nu';
 const detail=scope==='role'?'Urvalet jämför externa alternativ för rollen. Spelare med mindre scoutunderlag kan behöva följas upp.':
  scope==='future'?`${coverage.future.length} säkrade alternativ · riktmärke ${coverage.target}. Jämför möjliga ersättare med kontrakten i din trupp.`:
  `${coverage.count} spelklara · riktmärke ${coverage.target}. ${coverage.temporary?'Frånvaron är tillfällig. Se över återkomsten innan du går vidare med ett bud.':'Jämför med egna juniorer innan du tar beslut om ett bud.'}`;
 const internal=scope==='future'?`scoutingOpenContracts(${JSON.stringify(profile)})`:scope==='now'?(coverage.temporary?"deskNavigate('medical')":"deskNavigate('juniors')"):null;
 return `<section class="preparation-panel rd-need-context"><header><div><h2>${title} · ${trainingSafe(profile)}</h2><small>${trainingSafe(detail)}</small></div><div class="preparation-actions">${internal?`<button type="button" class="rd-link" onclick="${trainingSafe(internal)}">${scope==='future'?'Kontrakt':coverage.temporary?'Medicinskt team':'Juniorer'}</button>`:''}<button type="button" class="rd-link" onclick="deskNavigate('transfers','needs')">Truppplanering</button></div></header></section>`;
}
const RD_MARKETS={all:'Värvningar',loan:'Lån in',own:'Lån ut'};
function recruitmentPickMarket(value){hubMarket(value);document.getElementById('hm-market-'+value)?.focus?.({preventScroll:true});}
function recruitmentMarketTabs(){
 return `<div class="hm-market-choices" data-hm-axis role="group" aria-label="Rekryteringsväg">${Object.entries(RD_MARKETS).map(([v,label])=>`<button type="button" id="hm-market-${v}" aria-pressed="${v===recruitHub.market}" onclick="recruitmentPickMarket('${v}')">${label}</button>`).join('')}</div>`;
}
function recruitmentActiveFilters(){
 const f=recruitFilters(),rows=[];
 const add=(key,baseline,label,show=true)=>{if(show&&f[key]!=null&&String(f[key])!==String(baseline))rows.push({key,baseline,label});};
 if(f.query)add('query','','Namn eller klubb: '+f.query);
 if(recruitHub.market==='own')return rows;
 add('profile','ALL','Roll: '+f.profile);
 add('availability','all','Kontraktslös',f.availability==='free');
 add('country','ALL','Marknad: '+(RECRUIT_COUNTRIES[f.country]||f.country));
 add('position','ALL','Position: '+({MV:'Målvakt',B:'Back',C:'Center',VF:'Vänsterforward',HF:'Högerforward'}[f.position]||f.position));
 add('hand','ALL','Fattning: '+(f.hand==='L'?'vänster':'höger'));
 add('league','ALL','Liga: '+(activeLeagueNames()[f.league]||f.league));
 add('knowledge','all',f.knowledge==='observed'?'Observerad':'Ej observerad');
 add('interest','all',f.interest==='contacted'?'Aktuell kontakt':'Obekräftat intresse');
 add('minAge',15,'Minst '+f.minAge+' år',Number(f.minAge)>15);
 add('maxAge',60,'Högst '+f.maxAge+' år',Number(f.maxAge)<60);
 add('maxFee',50000000,'Högst '+careerMoney(f.maxFee),Number(f.maxFee)<50000000);
 add('attribute','',(SKATER_ATTRIBUTES[f.attribute]||GOALIE_ATTRIBUTES[f.attribute]||'Attribut')+' ≥ '+(f.minAttribute||10));
 return rows;
}
function recruitmentRemoveFilter(key){
 const filters=recruitmentActiveFilters(),index=filters.findIndex(row=>row.key===key);if(index<0)return;
 const item=filters[index],next=filters[index+1]||filters[index-1];
 setRecruitFilter(item.key,item.baseline);
 (next?document.getElementById('hm-filter-'+next.key):document.getElementById('rd-query'))?.focus?.({preventScroll:true});
}
function recruitmentFilterChips(){return hmFilterStrip('filter',recruitmentActiveFilters().map(({key,label})=>[key,label]),key=>`recruitmentRemoveFilter('${key}')`);}
function recruitmentCandidateActions(event,id){
 if(!findPlayerAnywhere(id))return;
 event.preventDefault();hubPick(id);
 document.querySelector('.recruitment-desk .rd-inspector .rd-profile')?.focus?.({preventScroll:true});
}
function recruitmentTable(list,tab){
 const pages=Math.max(1,Math.ceil(list.length/20));recruitHub.page=Math.min(recruitHub.page,pages-1);const shown=list.slice(recruitHub.page*20,recruitHub.page*20+20);
 const overview=tab==='overview',watch=tab==='shortlist',query=overview?recruitHub.overviewQuery:recruitFilters().query;
 const descending=key=>(recruitHub.direction===-1)!==['profile','ability','knowledge'].includes(key);
 const th=(key,label)=>`<th scope="col" aria-sort="${recruitHub.sort===key?(descending(key)?'descending':'ascending'):'none'}"><button onclick="recruitmentSort('${key}')">${label} <span aria-hidden="true">${recruitHub.sort===key?(descending(key)?'▾':'▴'):'↕'}</span></button></th>`;
 return `<section class="rd-roster"><header><h2>${overview?'Kandidater · '+trainingSafe(recruitHub.overviewProfile||'alla roller'):watch?(scoutDesk.list==='reports'?'Scoutrapporter':'Bevakade spelare'):'Spelarsök'} <small>${list.length}</small></h2><div class="rd-filters">${watch?`<label>Lista<select onchange="scoutDesk.list=this.value;recruitHub.page=0;render()">${recruitOptions({all:'Alla bevakade',reports:'Alla scoutrapporter',...SCOUT_LISTS},scoutDesk.list)}</select></label>`:`<form onsubmit="event.preventDefault();recruitmentQuery(this)"><label class="rd-sr" for="rd-query">Sök kandidater</label><input id="rd-query" name="query" type="search" value="${trainingSafe(query||'')}" placeholder="Sök namn eller klubb…"><button type="submit">Sök</button></form>${overview?`${hmSelect('hm-recruit-profile','Kandidatprofil',Object.keys(RECRUIT_PROFILES).map(key=>[key,key]),recruitHub.overviewProfile,'recruitmentNeed(this.value)')}`:recruitmentMarketTabs()}${!overview?`${recruitHub.market==='own'?'':`<label class="rd-position"><span class="rd-sr">Position</span><select onchange="setRecruitFilter('position',this.value)">${recruitOptions({ALL:'Alla positioner',MV:'Målvakt',B:'Back',C:'Center',VF:'Vänsterforward',HF:'Högerforward'},recruitFilters().position)}</select></label>`}<button onclick="recruitmentOpen('filters')">Fler filter${hubExtraFilterCount()?' ('+hubExtraFilterCount()+')':''}</button><button class="rd-link" onclick="resetRecruitFilters();recruitHub.market='all';recruitHub.page=0;render()">Rensa</button>`:''}`}<button class="rd-outline" data-rd-return onclick="recruitmentOpen('compare')" ${scoutDesk.compare.length?'':'disabled'}>Jämför (${scoutDesk.compare.length})</button></div></header>${!overview&&!watch?recruitmentFilterChips():''}<div class="rd-scroll" data-rd-scroll="players" role="region" aria-label="Kandidater" tabindex="0"><table class="rd-table"><thead><tr><th scope="col"><span class="rd-sr">Jämför</span></th>${th('name','Spelare')}${th('age','Ålder')}${th('role','Bedömd roll')}${th('ability','Nivå')}${th('knowledge','Kännedom')}${th('salary','Lön / år')}</tr></thead><tbody>${shown.map(p=>{const a=playerAssessment(p),selected=samePlayerId(p.id,recruitHub.player),compared=scoutDesk.compare.some(id=>samePlayerId(id,p.id));return `<tr data-recruit-id="${trainingSafe(p.id)}" oncontextmenu="${trainingSafe("recruitmentCandidateActions(event,"+JSON.stringify(p.id)+")")}" class="${selected?'rd-selected':''}"><td><input type="checkbox" aria-label="Jämför ${trainingSafe(p.name)}" ${compared?'checked':''} ${!compared&&scoutDesk.compare.length>=4?'disabled':''} onchange="scoutingCompare('${haEscape(p.id)}')"></td><th scope="row"><button class="rd-player" aria-pressed="${selected}" onclick="hubPick('${haEscape(p.id)}')">${trainingSafe(p.name)}</button><small>${trainingSafe(getPlayerClub(p.id))} · ${p.pos}</small></th><td data-numeric>${p.age}</td><td>${a.known?trainingSafe(a.roles[0].name):'Ej bedömd'}</td><td>${assessmentBadge(p)}</td><td><span class="${a.known?'rd-known':'rd-muted'}">${recruitmentKnowledge(p,a)}</span>${scoutPending(p.id)?'<small>Scouting pågår</small>':''}</td><td data-numeric>${scoutingMoneyRange(p)}</td></tr>`;}).join('')||`<tr><td colspan="7" class="rd-empty">${watch?'Inga spelare i listan. Spara en kandidat från spelarbedömningen eller beställ en rapport.':'Inga kandidater matchar urvalet. Bredda sökningen eller rensa filtren.'}</td></tr>`}</tbody></table></div><footer><span>Stjärnor är bedömningar. ≈ betyder uppskattad kostnad.</span><div><button class="rd-link" onclick="hubPage(-1)" ${recruitHub.page===0?'disabled':''}>←</button><span>${recruitHub.page+1} / ${pages}</span><button class="rd-link" onclick="hubPage(1)" ${recruitHub.page>=pages-1?'disabled':''}>→</button></div></footer></section>`;
}
function recruitmentAgenda(){
 const o=scoutingOffice(),rows=hubAffairRows().filter(r=>['pending','counter'].includes(r.status)),decision=recruitmentNeedsDecision;
 rows.sort((a,b)=>Number(Boolean(decision(b)))-Number(Boolean(decision(a))));
 const reports=Object.entries(state.scoutReports).filter(([id,r])=>r.visits&&findPlayerAnywhere(id)&&!isOwnPlayer(findPlayerAnywhere(id))).sort((a,b)=>(b[1].lastObserved||'').localeCompare(a[1].lastObserved||''));
 const jobs=o.jobs.filter(j=>j.status==='active');
 return `<aside class="rd-agenda"><header><h2>Att hantera</h2><small>Bud, rapporter och uppföljning</small></header><div data-rd-scroll="agenda">${rows.slice(0,3).map(row=>`<article><small>${row.type.toLocaleUpperCase('sv')}</small><h3>${trainingSafe(row.name)}</h3><p>${decision(row)?'Ditt beslut väntar':row.d.dueDate?'Besked '+calText(row.d.dueDate):'Inväntar svar'}${row.d.buyer?' · '+trainingSafe(row.d.buyer):''}</p><button class="rd-outline" onclick="officeOpenDeal('${row.key}')">${decision(row)?'Granska bud':'Följ affären'} →</button></article>`).join('')||'<p class="rd-calm">Inga pågående bud.</p>'}${rows.length>3?'<button class="rd-link" onclick="deskNavigate(\'transfers\',\'deals\')">Visa alla bud →</button>':''}${reports.length?`<article><small>SCOUTRAPPORTER</small><h3>${reports.length} spelare observerade</h3><p>${reports.slice(0,2).map(([id])=>trainingSafe(findPlayerAnywhere(id).name)).join(' och ')}</p><button class="rd-outline" onclick="scoutingOpenReports()">Läs rapporter →</button></article>`:''}${jobs.length?`<article><small>PÅGÅENDE SCOUTING</small><h3>${jobs.length} uppdrag</h3><p>${jobs.slice(0,2).map(j=>`${trainingSafe(j.observer.name)} · ${calText(j.next)}`).join('<br>')}</p><button class="rd-link" onclick="deskNavigate('transfers','missions')">Till scoutkontoret →</button></article>`:''}</div></aside>`;
}
function recruitmentInspector(p){
 if(!p)return '<aside class="rd-inspector rd-empty"><h2>Ingen spelare vald</h2><p>Välj en kandidat för bedömning, kostnad och nästa steg.</p></aside>';
 const a=playerAssessment(p),own=isOwnPlayer(p),r=state.scoutReports[String(p.id)],fields=p.pos==='MV'?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES,keys=Object.keys(fields).sort((x,y)=>a.estimated[y]-a.estimated[x]),pending=scoutPending(p.id);
 const portrait=squadPortrait(p);
 return `<aside class="rd-inspector" tabindex="-1" aria-label="Vald spelare"><div class="rd-identity">${portrait}<div><button class="rd-profile" onclick="${own?'selectPlayer':'recruitOpen'}('${haEscape(p.id)}')">${trainingSafe(p.name)}</button><small>${p.age} år · ${p.pos} · ${trainingSafe(getPlayerClub(p.id))}</small><div class="rd-ratings"><span>${assessmentBadge(p)}<small>Nivå</small></span><span>${assessmentBadge(p,true)}<small>Potential</small></span></div></div></div><div class="rd-assessment"><h3>${own?'STABENS BEDÖMNING':'SCOUTENS BEDÖMNING'}</h3><p>${a.known?`Styrkor: ${fields[keys[0]].toLocaleLowerCase('sv')} och ${fields[keys[1]].toLocaleLowerCase('sv')}.<br>Undersök: ${fields[keys.at(-1)].toLocaleLowerCase('sv')}.`:'Egen observation saknas. Beställ scouting för en bedömning av nivå, roll och potential.'}</p><small>${recruitmentKnowledge(p,a)}${r?.lastObserved?' · '+calText(r.lastObserved):''}</small>${rfCandidateControl(p)}<button class="rd-link" data-rd-return onclick="hubPanel('report')">Bedömning & bevakning →</button></div><div class="rd-cost"><h3>${scoutingCost(p).known?'INDIKERADE VILLKOR':'UPPSKATTAD KOSTNAD'}</h3><p>Övergång: <b>${scoutingMoneyRange(p,'fee')}</b><small>Lön: ${scoutingMoneyRange(p)}/år</small></p><div class="rd-actions">${own?`<button class="rd-outline" onclick="hubPanel('loan')">Lån ut</button>`:`<button class="rd-outline" onclick="rfScoutFromDesk('${haEscape(p.id)}')" ${pending?'disabled':''}>${pending?'Scouting pågår':a.known?'Fördjupa scouting':'Beställ scouting'}</button><button class="rd-link" onclick="hubPanel('transfer')">Kontrollera villkor →</button>`}</div></div></aside>`;
}
function recruitmentDialog(){
 const drawer=recruitHub.drawer;if(!drawer)return '';
 const title=drawer==='filters'?'Sökfilter':drawer==='compare'?'Jämför kandidater':drawer==='focusCompare'?'Jämför inom fokus':'Spelarbedömning & avtal',p=findPlayerAnywhere(recruitHub.player);
 const body=drawer==='filters'?`${hubFilters('search')}<button class="rd-outline" onclick="recruitmentClose()">Visa kandidater</button>`:drawer==='focusCompare'?rfCompare():drawer==='compare'?(scoutingComparison()||'<p>Markera upp till fyra kandidater i tabellen.</p>'):hubInspector(p);
 return `<dialog id="recruitment-dialog" class="rd-dialog as-dialog" aria-labelledby="rd-dialog-title" data-context="${drawer}:${recruitHub.player}:${recruitHub.panel}" oncancel="event.preventDefault();recruitmentClose()">${actionSurfaceHeader({id:'rd-dialog-title',title,kicker:'Rekrytering · '+({filters:'Urval',compare:'Jämförelse',focusCompare:'Rekryteringsfokus',player:'Spelarunderlag'}[drawer]||'Underlag'),close:'recruitmentClose()',person:drawer==='player'?p:null})}<div class="rd-dialog-body">${body}${drawer==='player'&&p&&(p.nhlDraft||p.naContract||p.naHistory?.length)?naStatusView(p):''}</div></dialog>`;
}
function recruitmentDeskView(override){
 ensureRecruitment();ensureLoans();ensureScoutingOffice();const tab=override||state.recruitment.tab;
 if(!recruitHub.overviewProfile)recruitHub.overviewProfile=recruitmentPriorities()[0]?.name||'Defensiv center';
 let body='',p=null,roster=['search','shortlist','world','free'].includes(tab);
 if(tab==='overview')body=`<div class="rd-main rf-overview"><div class="rd-workarea" data-rd-scroll="work">${recruitmentStart()}${recruitmentBudgetRibbon(managerRecruitmentBudget())}${rfBoard()}${naRecruitmentView()}</div>${recruitmentAgenda()}</div>`;
 else if(roster){const list=recruitmentCandidates(tab);recruitHub.page=Math.min(recruitHub.page,Math.max(0,Math.ceil(list.length/20)-1));const visible=list.slice(recruitHub.page*20,recruitHub.page*20+20);if(!visible.some(q=>samePlayerId(q.id,recruitHub.player))){recruitHub.player=visible[0]?.id||null;recruitHub.panel='report';}p=findPlayerAnywhere(recruitHub.player);body=`<div class="rd-main"><div class="rd-candidates">${tab==='search'?recruitmentSearchContext():''}${recruitmentTable(list,tab)}</div><div class="rd-side" data-rd-scroll="side" role="region" aria-label="Vald spelare" tabindex="0">${recruitmentInspector(p)}</div></div>`;}
 else{const legacy=state.transferNegotiation&&findPlayerAnywhere(state.transferNegotiation.playerId),reviews=scoutingOffice().reviews.filter(v=>v.club===managerClub());body=`<div class="rd-workarea" data-rd-scroll="work">${tab==='needs'?recruitPlanView()+scoutingNeedsView()+`<details class="sc-card rw-advanced" ${squadScenarioUI.expanded?'open':''} ontoggle="squadScenarioUI.expanded=this.open"><summary>Jämför alternativa lagbyggen</summary>${squadScenariosView()}</details>`+(reviews.length?`<details class="sc-card"><summary>Följ upp genomförda värvningar</summary>${reviews.slice(0,5).map(squadArrivalFollowup).join('')}</details>`:''):tab==='missions'?scoutingAssignments():(legacy&&!isOwnPlayer(legacy)?`<p class="rd-notice">Påbörjad kontraktsdiskussion: ${trainingSafe(legacy.name)}. <button class="rd-link" onclick="recruitOpen('${haEscape(legacy.id)}')">Fortsätt diskussionen</button></p>`:'')+hubAffairs(tab)}</div>`;}
 if(['deals','loans'].includes(tab))body=recruitmentBudgetRibbon(managerRecruitmentBudget())+body+naRecruitmentView();

 const subtabs=!hmCareerToolsEnabled()&&['search','shortlist','missions','world','free'].includes(tab)?hmViewTabs('recruit-view','Spelarsök och scouting',{search:'Sök spelare',missions:'Scoutkontoret',shortlist:'Rapporter & bevakning'},['world','free'].includes(tab)?'search':tab,key=>`deskNavigate('transfers','${key}')`,'rd-tabs'):'';
 return `<section class="recruit-hub recruitment-desk" data-tab="${tab}">${recruitmentHeading(tab)}${state.recruitment.message?`<p class="rd-notice" role="status">${trainingSafe(state.recruitment.message)}</p>`:''}${state.loans.message&&['deals','loans'].includes(tab)?`<p class="rd-notice" role="status">${trainingSafe(state.loans.message)}</p>`:''}${subtabs}${rfScoutContext(tab)}${body}${recruitmentDialog()}</section>`;
}
