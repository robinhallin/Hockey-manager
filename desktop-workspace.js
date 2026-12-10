"use strict";
// Presentation state only. All edits use the career's existing guarded actions.
const profileWorkspace={tab:'overview'};
const DESK_FORECHECK={passive:'Avvaktande',balanced:'Balanserad',aggressive:'Aggressiv'};
const DESK_STYLE_FORECHECK={control:'balanced',counter:'passive',pressure:'aggressive'};
const DESK_STYLE_NOTES={control:'Bygg anfallen med kontroll.',counter:'Ställ om snabbt när ni vinner pucken.',pressure:'Sätt tidig press på puckföraren.'};
const DESK_ORDER_SECTIONS=[
 ['Grundplan',[['tactic','Mentalitet',{attack:'Offensiv',balanced:'Balanserad',defense:'Defensiv'},'Hur offensivt laget spelar.']]],
 ['Med puck',[['tempo','Speltempo',{low:'Lågt',normal:'Normalt',high:'Högt'},'Högt tempo kostar mer ork.'],['shotChoice','Avslutsval',{patient:'Sök bättre läge',balanced:'Läs situationen',shoot:'Skjut oftare'},'Tidigare avslut ger mindre tid att bygga upp anfallet.']]],
 ['Utan puck',[['forecheck','Forecheck',DESK_FORECHECK,'Aggressiv press tar mer ork och kan lämna ytor.'],['physicality','Fysisk nivå',{safe:'Disciplinerat',balanced:'Balanserat',hard:'Hårt'},'Hårt spel ökar risken för utvisningar.']]],
 ['Bänken',[['lineUsage','Kedjeanvändning',{rollFour:'Rulla fyra',balanced:'Balanserad',topHeavy:'Toppa laget'},'Toppning ger nyckelspelarna fler byten.'],['shiftLength','Byteslängd',{short:'30 sekunder',normal:'45 sekunder',long:'60 sekunder'},'Kortare byten hjälper spelarna att hålla orken.']]]
];
function desktopOrder(key,value){
 const choices=key==='attackStyle'?HOCKEY_STYLES:DESK_ORDER_SECTIONS.flatMap(([,items])=>items).find(([id])=>id===key)?.[2];
 if(!choices||!Object.hasOwn(choices,value))return;
 if(state.live?.running)pauseMatch();const undo=tacticsBefore(),before=tacticalReviewPlan();
 if(key==='tactic')state.tactic=value;else state.tacticalPlan[key]=value;
 if(key==='attackStyle')state.tacticalPlan.forecheck=DESK_STYLE_FORECHECK[value];
 tacticalReviewRecord(before,'Ändrade lagorder');tacticsRemember(undo,'Ändrade lagorder');save();render();
 document.getElementById('desktop-order-'+key+'-'+value)?.focus?.({preventScroll:true});
}
function desktopOrderChoices(key,label,choices,note,detail={}){
 const chosen=key==='tactic'?state.tactic:state.tacticalPlan[key]||(key==='attackStyle'?'control':key==='shotChoice'?'balanced':key==='shiftLength'?'normal':null);
 return `<section class="hm-order-choice" role="group" aria-labelledby="hm-order-title-${key}"><h4 id="hm-order-title-${key}">${label}</h4>${note?`<p>${note}</p>`:''}<div class="hm-choice-buttons" data-hm-axis>${Object.entries(choices).map(([v,name])=>`<button type="button" aria-pressed="${v===chosen}" id="desktop-order-${key}-${v}" onclick="desktopOrder('${key}','${v}')"><strong>${name}</strong>${detail[v]?`<small>${detail[v]}</small>`:''}</button>`).join('')}</div></section>`;
}
function desktopStyleChoices(){
 const {attackStyle='control',forecheck}=state.tacticalPlan;
 const preset=DESK_STYLE_FORECHECK[attackStyle];
 const details=Object.fromEntries(Object.entries(DESK_STYLE_FORECHECK).map(([k,v])=>[k,'Forecheck: '+DESK_FORECHECK[v]]));
 return `<div class="hm-style"><div class="hm-style-summary"><span class="tw-eyebrow">GRUNDPLAN</span><strong>${HOCKEY_STYLES[attackStyle]||'Spelsätt'}</strong><p>${DESK_STYLE_NOTES[attackStyle]||''}</p><small>Aktuell forecheck: <b>${DESK_FORECHECK[forecheck]||'Balanserad'}</b>${preset&&forecheck!==preset?' · manuellt justerad':''}</small></div>${desktopOrderChoices('attackStyle','Spelsätt',HOCKEY_STYLES,'Valet ställer även om lagets forecheck.',details)}</div>`;
}
function desktopOrders(){
 const {tempo,forecheck,physicality}=state.tacticalPlan;
 const load=Math.round(100*readinessLoad(tempo,forecheck,physicality));
 const skaters=new Set([...(state.lines?.forwards||[]),...(state.lines?.defense||[])].filter(id=>id!=null).map(String));
 const lowEnergy=managerRoster().filter(p=>skaters.has(String(p.id))&&medicalAvailable(p)&&tacticsEnergy(p)<80).length;
 return `<section class="hm-lagorder" id="hm-lagorder" aria-labelledby="hm-lagorder-title"><header><div><h2 id="hm-lagorder-title">Lagorder</h2><p>Välj hur laget ska agera med puck, utan puck och vid byten.</p></div><div class="hm-load"><strong>Belastningsindex ${load}</strong><small>100 = normal belastning · ${lowEnergy} uttagna utespelare under 80 % ork</small></div></header><div class="hm-order-grid">${DESK_ORDER_SECTIONS.map(([title,items])=>`<section class="hm-order-group"><h3>${title}</h3>${items.map(args=>desktopOrderChoices(...args)).join('')}</section>`).join('')}</div></section>`;
}
function desktopSlot(type,index,label,position){
 const id=type==='goalie'?state.lines.goalie:state.lines[type][index],p=playerById(id),selected=lineupUI.slot?.type===type&&lineupUI.slot?.index===index;
 return `<div class="lineup-slot ${position} ${selected?'selected':''}" tabindex="-1" draggable="${Boolean(p)}" ondragstart="lineupDrag(event,'${type}',${index})" ondragover="event.preventDefault()" ondrop="lineupDrop(event,'${type}',${index})"><span class="fm-shirt">${p?.pos||'+'}</span><button type="button" class="lineup-position" onclick="lineupPickSlot('${type}',${index})" aria-pressed="${selected}" aria-label="${trainingSafe(label+': byt '+(p?.name||'spelare'))}">${label} · Byt</button><strong>${p?playerReference(p.id,p.name):'Vakant'}</strong>${p?positionBadge(p,lineupRole(type,index)):''}</div>`;
}
function desktopRoster(){
 const slot=lineupUI.slot,query=lineupUI.query.toLocaleLowerCase('sv'),selected=slot?(slot.type==='goalie'?state.lines.goalie:state.lines[slot.type][slot.index]):null;
 const pool=managerRoster().filter(p=>(!query||p.name.toLocaleLowerCase('sv').includes(query))&&(!slot||(slot.type==='goalie'?p.pos==='MV':p.pos!=='MV'))).sort((a,b)=>Number(medicalAvailable(b))-Number(medicalAvailable(a))||a.name.localeCompare(b.name,'sv'));
 return `<section class="fm-panel fm-roster" id="lineupCandidates" tabindex="-1"><header><h2>${slot?'Välj till '+StudioHockey.ROLE_NAMES[lineupRole(slot.type,slot.index)]:'Spelarval'}</h2>${slot?'<button class="fm-link" onclick="desktopClearSlot()">Avmarkera</button>':''}</header><label class="fm-search">Sök spelare<input type="search" value="${trainingSafe(lineupUI.query)}" onchange="lineupUI.query=this.value;render()" placeholder="Namn i truppen"></label><div class="fm-table-scroll" tabindex="0" role="region" aria-label="Spelarval och jämförelse"><table class="fm-roster-table"><thead><tr><th>Pos</th><th>Spelare / uttagning</th><th>Förmåga</th><th title="Energi vid nästa matchstart efter slitage">Energi</th><th>Moral</th><th>Välj</th></tr></thead><tbody>${pool.map(p=>{const available=medicalAvailable(p),chosen=samePlayerId(p.id,selected),energy=Math.round(readinessCeiling(p.fatigue));return `<tr class="${chosen?'selected':''} ${available?'':'unavailable'}" draggable="${available}" ondragstart="event.dataTransfer.setData('text/plain','${haEscape(p.id)}')"><td><span class="fm-pos">${p.pos}</span></td><td>${playerReference(p.id,p.name)}<small>${lineupPlayerPlace(p)}</small>${squadCandidateEvidence(p,slot)}</td><td>${slot?positionBadge(p,lineupRole(slot.type,slot.index)):assessmentBadge(p)}</td><td><span class="${energy<80?'fm-amber':'fm-green'}">${energy}%</span></td><td>${Math.round(p.morale??70)}</td><td><button class="fm-assign" onclick="lineupPlace('${haEscape(p.id)}')" aria-label="Välj ${trainingSafe(p.name)}" ${!slot||!available||hockeyChangeBlocked()?'disabled':''}>${chosen?'✓':'+'}</button></td></tr>`;}).join('')||'<tr><td colspan="6">Inga spelare matchar sökningen.</td></tr>'}</tbody></table></div><footer>${slot?'Välj + för att byta in spelaren. En redan uttagen spelare byter plats.':'Välj en plats på isen, eller dra en spelare dit. Klicka på namnet för profil.'}</footer></section>`;
}
function desktopTacticsView(){return tacticsWorkspaceView();}

function desktopAttributes(p,keyAttributes=[]){
 const r=playerAssessment(p),fields=p.pos==='MV'?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES;
 const groups=p.pos==='MV'?[['Målvaktsteknik',['reflexes','reboundControl','handling']],['Speluppfattning',['positioning','composure']],['Rörlighet',['movement']]]:[['Tekniska',['shooting','passing','puckControl','checking','faceoffs']],['Mentala',['vision','positioning','decisions','composure','discipline']],['Fysiska',['skating','acceleration','stamina','strength','workRate']]];
 return `<section class="fm-panel fm-attributes"><header><h2>Attribut</h2><span>1–20 · ${r.own?'klubbens uppgifter':'scoutunderlag'}</span></header><div>${groups.map(([name,keys])=>`<section><h3>${name}</h3><dl>${keys.map(key=>`<dt class="${keyAttributes.includes(key)?'profile-key-attribute':''}">${fields[key]}${keyAttributes.includes(key)?' <small>Rollnyckel</small>':''}</dt><dd class="${r.known&&r.estimated[key]>=14?'fm-green':r.known&&r.estimated[key]>=10?'fm-amber':''}">${Number.isFinite(r.estimated[key])?attributeInterval(p,key,r):'—'}</dd>`).join('')}</dl></section>`).join('')}</div><p>Attribut visar egenskaper. Energi, position och samspel påverkar utförandet i match.</p></section>`;
}

function desktopClearSlot(){lineupUI.slot=null;lineupUI.query="";render();}
