"use strict";

// The club mandate limits automatic scouting, not offers or a manual order.
const RECRUIT_MANDATE_RANGES={
 all:{name:'Alla tillgängliga marknader',countries:null},
 home:{name:'Sverige',countries:['SWE']},
 nordic:{name:'Sverige och Finland',countries:['SWE','FIN']},
 europe:{name:'Sverige, Finland, Schweiz och Tyskland',countries:['SWE','FIN','SUI','GER']}
};
function recruitStaffPolicy(){
 const p=scoutingOffice()?.marketMandate;
 return p&&p.club===managerClub()&&Object.hasOwn(RECRUIT_MANDATE_RANGES,p.range)&&Number.isInteger(p.cap)&&p.cap>=0&&p.cap<=2000000?p:null;
}
function recruitStaffMarketAllowed(p,policy=recruitStaffPolicy()){
 if(!policy?.enabled)return true;
 const allowed=RECRUIT_MANDATE_RANGES[policy.range].countries;
 return !allowed||allowed.includes(scoutingRegion(p));
}
function recruitStaffAutomaticSpend(month=state.calendar.date.slice(0,7)){
 const o=scoutingOffice(),l=o?.automaticLedger;
 if(l?.month===month&&Number.isInteger(l.spent)&&l.spent>=0)return l.spent;
 return (o?.jobs||[]).filter(j=>j.automatic&&j.club===managerClub()&&j.start?.slice(0,7)===month)
  .reduce((n,j)=>n+(Number.isInteger(j.fee)&&j.fee>=0?j.fee:0),0);
}
function recruitStaffBookAutomatic(fee){
 const o=scoutingOffice(),month=state.calendar.date.slice(0,7),spent=recruitStaffAutomaticSpend(month);
 o.automaticLedger={month,spent:spent+fee};
}
function recruitStaffChange(enabled,range,cap,person){
 cap=Number(cap);
 const o=ensureScoutingOffice();
 if(!o||!managerCanPlay()||loanLocked()||!Object.hasOwn(RECRUIT_MANDATE_RANGES,range)||!Number.isInteger(cap)||cap<0||cap>2000000||
    person&&!scoutingStaff().some(s=>scoutingPerson(s)===person))return false;
 o.marketMandate={club:managerClub(),enabled:Boolean(enabled),range,cap,person:person||''};save();render();return true;
}
function recruitStaffFit(s,regions,method='screen'){
 const quality=method==='potential'?Number(s.potential)||0:Number(s.ability)||0;
 return quality*3+Math.min(...(regions.length?regions:['SWE']).map(r=>scoutingCoverage(s,r)));
}
function recruitStaffPick(players,method='screen',automatic=false){
 const regions=[...new Set(players.map(scoutingRegion))],p=recruitStaffPolicy();
 const available=scoutingStaff().filter(s=>!scoutingBusy(s));
 if(automatic&&p?.enabled&&p.person)return available.find(s=>scoutingPerson(s)===p.person)||null;
 return available.sort((a,b)=>recruitStaffFit(b,regions,method)-recruitStaffFit(a,regions,method)||scoutingPerson(a).localeCompare(scoutingPerson(b)))[0]||null;
}
function recruitStaffPermitAutomatic(players,fee,person){
 const p=recruitStaffPolicy();
 return !p?.enabled||(!p.person||p.person===String(person))&&players.every(q=>recruitStaffMarketAllowed(q,p))&&recruitStaffAutomaticSpend()+fee<=p.cap;
}
function recruitStaffDeskView(){
 const p=recruitStaffPolicy(),staff=scoutingStaff(),person=p?.person||'';
 const options={'':'Bäst lämpad ledig',...Object.fromEntries(staff.map(s=>[scoutingPerson(s),s.name]))};
 if(person&&!Object.hasOwn(options,person))options[person]='Tidigare scout · välj en ersättare';
 return `<details class="sc-card"><summary>Scoutmandat och marknadstäckning</summary><p>Ett mandat begränsar klubbens löpande och delegerade scoutuppdrag gemensamt. Det startar inga uppdrag i sig. Manuella uppdrag förhandsgranskas separat och kräver ditt beslut.</p>
 <form class="sc-fields" aria-label="Scoutmandat" onsubmit="event.preventDefault();recruitStaffChange(this.elements.enabled.checked,this.elements.range.value,this.elements.cap.value,this.elements.person.value)">
 <label><input type="checkbox" name="enabled" ${p?.enabled?'checked':''}> Använd gemensamt mandat</label>
 <label>Marknader<select name="range" aria-label="Automatiska scoutmarknader">${recruitOptions(Object.fromEntries(Object.entries(RECRUIT_MANDATE_RANGES).map(([k,v])=>[k,v.name])),p?.range||'all')}</select></label>
 <label>Månadstak för automatiska uppdrag (kr)<input type="number" name="cap" min="0" max="2000000" step="1000" value="${p?.cap??100000}" required></label>
 <label>Ansvarig scout<select name="person" aria-label="Automatisk scout">${recruitOptions(options,person)}</select></label>
 <p>Använt den här spelmånaden: ${scoutingCash(recruitStaffAutomaticSpend())}. En scout som är upptagen eller har lämnat klubben ersätts inte utan ditt val om namnet är låst.</p>
 <button class="btn secondary">Spara scoutmandat</button></form>
 <div class="workspace-table" tabindex="0" role="region" aria-label="Scoututbud och täckning"><table><thead><tr><th scope="col">Scout</th><th scope="col">Bedömning / potential</th><th scope="col">SE</th><th scope="col">FI</th><th scope="col">CH</th><th scope="col">DE</th><th scope="col">NA</th></tr></thead><tbody>${staff.map(s=>`<tr><th scope="row">${trainingSafe(s.name)} · ${scoutingBusy(s)?'Upptagen':'Ledig'}</th><td>${s.ability}/20 · ${s.potential}/20</td>${['SWE','FIN','SUI','GER','NA'].map(c=>`<td>${scoutingCoverage(s,c)} %</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
