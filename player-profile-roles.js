"use strict";

// The profile studies the same responsibilities as lineup selection. It never writes the lineup.
const PROFILE_POSITION_LABELS={LW:'Vänsterforward',C:'Center',RW:'Högerforward',LD:'Vänsterback',RD:'Högerback',G:'Målvakt'};
let profileRoleChoice='';

function profileRoleCatalog(p){
 if(p.pos==='MV')return [{id:'goalie',group:'Målvakt',name:'Målvakt',weights:PLAYER_ROLES.Målvakt,text:'Separat målvaktsbedömning. Utespelarroller visas inte.'}];
 const family=p.pos==='B'?'defense':'forwards';
 const base=Object.entries(PLAYER_TASKS).filter(([,d])=>d.groups.includes(family))
  .map(([id,d])=>({id,group:'Fem mot fem',name:d.name,text:d.text,weights:d.boost}));
 const specials=['pp','pk'].flatMap(kind=>{
  const formation=state.specialPlans?.[kind],scheme=Object.hasOwn(SPECIAL_SCHEMES[kind],formation)?formation:kind==='pp'?'oneThreeOne':'box';
  return SPECIAL_SLOTS[scheme].map((slot,index)=>{
   const keys=[...new Set([slot[3],...(kind==='pp'?['passing','decisions','shooting']:['positioning','discipline','workRate'])])].slice(0,3);
   return {id:kind+index,group:kind==='pp'?'Powerplay':'Boxplay',name:slot[2],text:'Uppgift i '+SPECIAL_SCHEMES[kind][scheme]+' · ingen ändring av formationen.',weights:Object.fromEntries(keys.map((k,i)=>[k,i===0?2:1]))};
  });
 });
 return [...base,...specials];
}
function profileRoleGrade(p,role){
 const a=playerAssessment(p),keys=Object.keys(role.weights);
 if(!a.known||keys.some(k=>!Number.isFinite(a.estimated[k])))return null;
 const score=attributeWeighted(a.estimated,role.weights);
 return {own:a.own,value:score,range:assessmentBounds(score,a.uncertainty)};
}
function profileRoleGradeLabel(grade){
 if(!grade)return 'Ej bedömd';
 if(grade.own)return new Intl.NumberFormat('sv-SE',{maximumFractionDigits:1}).format(grade.value)+' / 20';
 return (grade.range.low===grade.range.high?grade.range.low:grade.range.low+'–'+grade.range.high)+' / 20';
}
function profilePositionRows(p){
 const own=isOwnPlayer(p),registered=playerPositions(p);
 const keys=p.pos==='MV'?['G']:['LW','C','RW','LD','RD'];
 return keys.map(k=>{
  const score=own?positionFit(p,k):null;
  return [PROFILE_POSITION_LABELS[k],registered.has(k)?'Registrerad position':score===null?'Inte bedömd':score>=.9?'Van':score>=.75?'Viss vana':'Ovan'];
 });
}
function profileChooseRole(id){
 const p=findPlayerAnywhere(state.page==='player'?state.selectedPlayer:state.selectedMarketPlayer);
 if(!['player','marketPlayer'].includes(state.page)||!p||!profileRoleCatalog(p).some(r=>r.id===id))return false;
 profileRoleChoice=id;render();document.getElementById('profile-role')?.focus?.({preventScroll:true});return true;
}
function profileRoleWorkspace(p){
 const all=profileRoleCatalog(p),role=all.find(r=>r.id===profileRoleChoice)||all[0],positions=profilePositionRows(p);
 const option=(r)=>'<option value="'+r.id+'" '+(r===role?'selected':'')+'>'+trainingSafe(r.name)+'</option>';
 const groups=[...new Set(all.map(r=>r.group))];
 return `<div class="profile-role-workspace"><section class="fm-panel"><h2>Positioner</h2><dl class="profile-position-list">${positions.map(([position,level])=>`<dt>${position}</dt><dd>${level}</dd>`).join('')}</dl><p>Positionsvana och lämplighet för en arbetsuppgift är olika saker.</p></section><section class="fm-panel"><h2>Roller & special teams</h2><label>Bedöm uppgift<select id="profile-role" onchange="profileChooseRole(this.value)">${groups.map(group=>`<optgroup label="${group}">${all.filter(r=>r.group===group).map(option).join('')}</optgroup>`).join('')}</select></label><p>${trainingSafe(role.text)}</p><p><strong>${profileRoleGradeLabel(profileRoleGrade(p,role))}</strong> · egenskapsunderlag, inte ett matchbetyg</p>${p.pos==='MV'?'':`<dl class="profile-position-list"><dt>Med puck i din taktik</dt><dd>${recruitDecisionPhase(p,'with')}</dd><dt>Utan puck i din taktik</dt><dd>${recruitDecisionPhase(p,'without')}</dd></dl>`}</section></div>${desktopAttributes(p,Object.keys(role.weights))}`;
}
const PROFILE_RADAR_COLORS=['#89d9ff','#ffc879','#a1eaac','#f7a9cf'];
function profileRadarSvg(names,axes,series){
 const center=114,radius=73;
 const pos=(i,v)=>{const a=2*Math.PI*i/axes.length-Math.PI/2;return [+(center+radius*v/20*Math.cos(a)).toFixed(2),+(center+radius*v/20*Math.sin(a)).toFixed(2)];};
 const polygon=values=>values.map((v,i)=>pos(i,v).join(',')).join(' ');
 if(series.length<2)return '';
 return `<figure class="profile-radar"><svg role="img" aria-label="Radardiagram för bedömda egenskaper på skalan ett till tjugo" viewBox="0 0 228 228">${[5,10,15,20].map(v=>`<polygon points="${polygon(axes.map(()=>v))}" fill="none" stroke="#688196" stroke-opacity=".6"/>`).join('')}${axes.map((_,i)=>{const [x,y]=pos(i,20),[lx,ly]=pos(i,23);return `<path d="M114 114 L${x} ${y}" stroke="#688196"/><text x="${lx}" y="${ly}" dy="4" text-anchor="middle" fill="#e2edf4">${i+1}</text>`;}).join('')}${series.map(row=>`<polygon points="${polygon(row.values)}" fill="${PROFILE_RADAR_COLORS[row.index]}" fill-opacity=".09" stroke="${PROFILE_RADAR_COLORS[row.index]}" stroke-width="2" ${row.own?'':'stroke-dasharray="4 2"'}/>`).join('')}</svg><figcaption>${series.map(row=>`<span style="color:${PROFILE_RADAR_COLORS[row.index]}">${trainingSafe(names[row.index])}${row.own?'':' (scoutens mittbedömning)'}</span>`).join('')}</figcaption></figure>`;
}
function profileRoleComparison(p){
 const players=scoutDesk.compare.map(findPlayerAnywhere).filter(q=>q&&(q.pos==='MV')===(p.pos==='MV'));
 if(players.length<2)return '';
 const goal=p.pos==='MV',fields=goal?GOALIE_ATTRIBUTES:SKATER_ATTRIBUTES,catalog=profileRoleCatalog(p),role=catalog.find(r=>r.id===profileRoleChoice)||catalog[0];
 const axes=[...new Set([...Object.keys(role.weights),...(goal?Object.keys(GOALIE_ATTRIBUTES):['skating','shooting','passing','positioning','workRate','stamina'])])].slice(0,6);
 const readings=players.map(q=>playerAssessment(q));
 const names=players.map(q=>q.name),series=readings.flatMap((a,index)=>a.known&&axes.every(k=>Number.isFinite(a.estimated[k]))?[{index,own:a.own,values:axes.map(k=>a.estimated[k])}]:[]);
 const comparability=players.map(q=>profileRoleCatalog(q).find(r=>r.id===role.id&&r.name===role.name));
 return `<section class="fm-panel"><h3>Diagram & rolljämförelse</h3><p>${trainingSafe(role.name)} · streckade linjer är scoutens mittbedömning. Intervallen nedan visar osäkerhet; okända värden ritas inte.</p>${profileRadarSvg(names,axes,series)}<div class="workspace-table"><table><thead><tr><th>Egenskap</th>${players.map(q=>'<th>'+playerReference(q.id,q.name)+'</th>').join('')}</tr></thead><tbody><tr><th>Rollunderlag</th>${players.map((q,i)=>'<td>'+(comparability[i]?profileRoleGradeLabel(profileRoleGrade(q,role)):'Ej samma uppgift')+'</td>').join('')}</tr>${axes.map((k,i)=>`<tr><th>${i+1}. ${fields[k]}</th>${players.map((q,j)=>'<td>'+(Number.isFinite(readings[j].estimated[k])?attributeInterval(q,k,readings[j]):'—')+'</td>').join('')}</tr>`).join('')}</tbody></table></div></section>`;
}
