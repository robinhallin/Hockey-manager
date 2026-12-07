'use strict';
(function(){
const {Match,STEP,tactics}=NewIce;
const {makeFixture}=NewIceSeason,rosters=globalThis.NewIceRosters;
const $=id=>document.getElementById(id);
const canvas=$('rink'),g=canvas.getContext('2d');
const S=18, colors=['#ffc85c','#295b26'], inks=['#132c42','#e7ffd1'];
const plans={balanced:'En spelare pressar, laget håller bredd och balans.',press:'Två spelare jagar pucken i anfallszon. Det öppnar yta bakom dem och kostar ork.',counter:'Sök ett tidigt pass framåt efter puckvinst. Det ger ibland offside eller pucktapp.',protect:'Försvararna håller ihop i mitten framför eget mål. Färre omställningar framåt.'};
const meters=[['Skott på mål','shots'],['Farliga lägen','chances'],['Räddningar','saves'],['Puckvinster i anfallszon','ozWins']];
for(const id of ['home-team','away-team'])for(const [label,pool] of [['SHL',rosters.slice(0,14)],['HockeyAllsvenskan',rosters.slice(14)]]){
 const group=document.createElement('optgroup');group.label=label;$(id).append(group);
 for(const team of pool){const o=document.createElement('option');o.value=team.id;o.textContent=team.name;group.append(o);}
}
$('home-team').value='HV71';$('away-team').value='Björklöven';
const byId=id=>rosters.find(t=>t.id===id);
function demoSpecial(club){
 const ids=(line,slots)=>slots.map(i=>club.lines[line][i].id);
 return {...club,special:{pp:[ids(0,[3,1,2,4,0]),ids(1,[3,1,2,4,0])],pk:[ids(0,[3,4,1,2]),ids(2,[3,4,1,2])],
  styles:{pp:'131',pk:'box'}}};
}
const inHA=id=>rosters.indexOf(byId(id))>=14;
const build=(home,away,mode,seed)=>makeFixture({id:home+'::'+away+'::'+mode+'::'+seed,home:demoSpecial(byId(home)),away:demoSpecial(byId(away)),competition:inHA(home)&&inHA(away)?'HA':!inHA(home)&&!inHA(away)?'SHL':null,mode,seed});
let fixture=build('HV71','Björklöven','league',7126),match=new Match(fixture),running=false,until=null,carry=0,last=null,lastUi=0,lastFeed='',lastPeriods='',lastLineup=null,toast='',marker=null;
function time(s){s=Math.max(0,Math.ceil(s));return (s/60|0)+':'+String(s%60).padStart(2,'0');}
function elapsed(s){return [String(s/60|0).padStart(2,'0'),String(s%60|0).padStart(2,'0')].join(':');}
function node(tag,text){const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;}
function set(e,text){if(e.textContent!==text)e.textContent=text;}
function button(text,fn){const b=node('button',text);b.type='button';b.addEventListener('click',fn);return b;}
function updateFeed(s){
 const events=s.events.filter(e=>!['turnover','faceoff','shot','fly-skater'].includes(e.type)).slice(-8).reverse();
 const key=events.map(e=>e.id).join('/');if(key===lastFeed)return;lastFeed=key;
 $('events').replaceChildren(...events.map(e=>{const row=node('li'),stamp=node('time',(e.type.startsWith('so-')?'STR':e.period>3?'ÖT':'P'+e.period)+' '+elapsed(e.time));row.dataset.type=e.type;row.append(stamp,node('span',e.text));return row;}));
}
function updatePeriods(s){
 const fields=s.teams.map(t=>t.periodStats.map(p=>[p.goals,p.attempts,p.shots,p.chances,p.flySkaters]));
 const key=JSON.stringify(fields);if(key===lastPeriods)return;lastPeriods=key;
 const table=node('table'),h=node('thead'),row=node('tr'),body=node('tbody');
 for(const title of ['Period','Mål','Skottförsök','Skott på mål','Farliga lägen','Spelare bytta i farten'])row.append(node('th',title));
 h.append(row);table.append(h,body);
 for(let i=0;i<fields[0].length;i++){const tr=node('tr'),label=node('th',i<3?'Period '+(i+1):'Förlängning '+(i-2));label.scope='row';tr.append(label);
 for(let j=0;j<fields[0][i].length;j++)tr.append(node('td',fields[0][i][j]+' – '+fields[1][i][j]));body.append(tr);}
 $('periods').replaceChildren(table);
}
const planButtons=Object.fromEntries(Object.entries(tactics).map(([k,p])=>{
 const b=button(p.label,()=>{match.plan(0,k);update();});$('plans').append(b);return [k,b];
}));
const lineButtons=Array.from({length:4},(_,i)=>{
 const b=button('',()=>{match.queueLine(0,i);update();});b.append(node('b','Kedja '+(i+1)),node('small',''));$('lines').append(b);return b;
});
const specialButtons=['pp','pk'].flatMap(kind=>[0,1].map(i=>{
 const b=button((kind==='pp'?'PP':'BP')+(i+1),()=>{match.queueSpecial(0,kind,i);update();});
 b.id='pick-'+kind+i;$('special-plans').append(b);return {kind,i,b};
}));
const metricFields=meters.map(([label])=>{const d=node('div'),b=node('b');d.append(node('span',label),b);$('metrics').append(d);return b;});
function update(){
 const s=match.s,t=s.teams[0],finished=s.phase==='finished',period=s.phase==='intermission',shoot=s.phase==='shootout';
 const result=s.result,so=s.shootout,heading=shoot?'Straffläggning':s.period>3?'Förlängning':'P'+s.period;
 set($('home-name'),s.teams[0].name);set($('away-name'),s.teams[1].name);set($('bench-team'),s.teams[0].name);
 set($('phase'),finished?'Slutsignal':period?s.reason:shoot?'Straffläggning':running?(s.phase==='faceoff'?'Avblåst':'Pågår'):s.liveTicks?'Pausad':'Före nedsläpp');
 set($('score'),(result?.score??s.teams.map(t=>t.totals.goals)).join(' – '));
 set($('clock'),finished&&result?.via==='SO'?'Efter straffar':finished&&result?.via==='OT'?'Efter förlängning':shoot?'Straffar '+so.goals.join(' – '):heading+' · '+time((s.periodTicks-s.elapsed)*STEP));
 const actual=s.teams.map(t=>s.phase==='ice'?match.skaters(t.side).length:match.strength(t.side));
 set($('situation'),shoot?'Straffar':actual.join(' mot ')+(t.empty?' · Tom egen kasse':s.teams[1].empty?' · Tom motståndarkasse':actual[0]>actual[1]?' · PP':actual[0]<actual[1]?' · BP':''));
 const r=s.events.at(-1),p=match.actor(s.puck.owner);
 const note=finished?(result?.winner==null?'Oavgjort':s.teams[result.winner].name+' vinner')+(result?.points?' · Poäng '+result.points.join(' – '):'')
  :shoot?r?.text??'Straffläggning'
  :s.delayedPenalty?'Avvaktande utvisning på '+s.teams[s.delayedPenalty.side].name
  :s.delayedOffside!==null?'Avvaktande offside · spelarna måste ur zonen'
  :period?'Välj spelsätt innan spelet fortsätter':s.phase==='faceoff'?s.reason:toast||((r&&r.type==='goal')?r.text:p?match.player(p).name+' med pucken':s.puck.mode==='pass'?'Passning':s.puck.mode==='shot'?'Skott mot mål':'Pucken är lös');
 set($('moment'),note);
 set($('play'),running?'Pausa':finished?'Slutsignal':period?(s.period===4&&s.mode==='league'?'Starta straffar':s.period>=3?'Starta förlängning':'Starta period '+(s.period+1)):s.liveTicks?'Fortsätt spela':'Starta matchen');
 $('play').disabled=finished;$('until').disabled=finished||period||shoot;$('until').setAttribute('aria-pressed',String(until!==null));
 $('shift').disabled=finished;
 for(const [k,b] of Object.entries(planButtons)){b.disabled=finished;b.setAttribute('aria-pressed',String(t.plan===k));}
 set($('plan-note'),plans[t.plan]);
 lineButtons.forEach((b,i)=>{
  const energy=Math.round(t.players.filter(p=>p.units?p.units.includes(i):p.unit===i).reduce((n,p)=>n+p.energy,0)/5);
  const on=match.skaters(0).filter(a=>['LW','C','RW'].includes(a.role)&&match.player(a).unit===i).length;
  const label=i===t.lineChange?.unit?'Byter in · ':i===t.pending?'Begärd · ':on?on+' på isen · ':'';
  set(b.querySelector('small'),label+energy+' % ork');
  b.disabled=finished||(i===t.unit&&!t.lineChange)||i===t.pending||i===t.lineChange?.unit;
  b.setAttribute('aria-pressed',String(i===t.pending||i===t.lineChange?.unit));
 });
 const lock=match.lineLocked(0);
 $('ha-side').hidden=s.phase!=='faceoff'||s.haRegroup.faceoffFor!==0;
 $('ha-advantage').hidden=s.haRegroup.advantage?.side!==1;
 const currentSpecial=match.specialKind(0),bench=t.specialState,delayed=Boolean(lock&&currentSpecial);
 for(const {kind,i,b} of specialButtons){
  b.disabled=finished||shoot;
  b.setAttribute('aria-pressed',String(bench.pending[kind]===i||(bench.kind===kind&&currentSpecial===kind&&bench.unit[kind]===i)));
  const names=t.special[kind][i].map(id=>t.players.find(p=>p.id===id)?.name).filter(Boolean).join(' · ');
  b.title=names;
 }
 const short=k=>k==='pp'?'PP':'BP';
 const requested=currentSpecial?bench.pending[currentSpecial]:null;
 const standing=currentSpecial?'På isen: '+match.skaters(0).map(a=>match.player(a).name).join(' · '):'Välj vilken enhet som ska börja nästa powerplay eller boxplay.';
 set($('special-note'),(delayed?s.reason+': byte spärrat. ':currentSpecial?short(currentSpecial)+(bench.unit[currentSpecial]+1)+(requested===null?'':' · '+short(currentSpecial)+(requested+1)+' väntar')+'. ':'')+standing);
 const lineText=lock?s.reason+': samma spelare måste stanna på isen.'
  :t.lineChange?'Kedja '+(t.lineChange.unit+1)+' byter in spelare för spelare.'+(t.pending===null?'':' Därefter är kedja '+(t.pending+1)+' köad.')
  :t.pending!==null?'Kedja '+(t.pending+1)+' väntar på säkert läge eller avblåsning.'
  :'Välj nästa kedja eller låt laget byta automatiskt.';
 set($('line-note'),lineText);
 if(lastLineup!==fixture){
  lastLineup=fixture;const list=node('dl');
  fixture.teams[0].lines.forEach((unit,i)=>list.append(node('dt','Kedja '+(i+1)),node('dd',unit.map(p=>p.name).join(' · '))));
  list.append(node('dt','Målvakt'),node('dd',fixture.teams[0].goalie.name));$('lineup').replaceChildren(list);
 }
 $('timeout').disabled=!(s.phase==='faceoff'&&s.liveTicks&&!t.timeoutUsed&&!lock);
 set($('timeout'),t.timeoutUsed?'Timeout använd':'Ta timeout');
 $('pull').disabled=s.phase!=='ice'||s.period!==3;
 $('pull').setAttribute('aria-pressed',String(t.empty));
 set($('pull'),t.empty||t.goalieRequest===true?'Sätt tillbaka målvakten':'Ta ut målvakten');
 set($('goalie-note'),t.empty?'Extra utespelare på isen.':t.goalieRequest===true?'Målvakten går ut när pucken är i säkert läge.':'Målvaktsbyte kan begäras i tredje perioden.');
 $('export').disabled=!result;
 for(let i=0;i<meters.length;i++)set(metricFields[i],s.teams.map(t=>t.totals[meters[i][1]]).join(' – '));
 updateFeed(s);updatePeriods(s);
}
function rink(){
 const s=match.s;g.setTransform(S,0,0,S,0,0);
 g.clearRect(0,0,60,30);g.fillStyle='#e3f0f3';g.fillRect(0,0,60,30);
 g.fillStyle='#d5e6ed';g.fillRect(22,0,16,30);
 const line=(x,color,width)=>{g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x,0);g.lineTo(x,30);g.stroke();};
 line(22,'#245d8c',.27);line(38,'#245d8c',.27);line(30,'#ae4450',.18);line(4,'#b64451',.13);line(56,'#b64451',.13);
 g.lineWidth=.11;g.strokeStyle='#bd6972';
 for(const [x,y,r] of [[11,8,2.75],[11,22,2.75],[49,8,2.75],[49,22,2.75],[30,15,2.7]]){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();g.fillStyle='#a9424d';g.beginPath();g.arc(x,y,.19,0,Math.PI*2);g.fill();}
 for(const x of [4,56]){g.fillStyle='#aad9ec';g.fillRect(x===4?x:x-1.6,14,1.6,2);g.strokeStyle='#ad3349';g.lineWidth=.16;g.strokeRect(x===4?x-1:x,14.09,1,1.82);}
 g.strokeStyle='#3c6380';g.lineWidth=.34;g.strokeRect(.24,.24,59.52,29.52);
 for(const side of [0,1]){const y=side===0?.34:29.66;g.strokeStyle=colors[side];g.lineWidth=.48;g.beginPath();g.moveTo(27,y);g.lineTo(33,y);g.stroke();}
 for(const a of s.actors){const p=match.player(a);const r=a.role==='G'?.64:.52;g.beginPath();g.arc(a.x,a.y,r,0,Math.PI*2);g.fillStyle=colors[a.side];g.fill();
  const leaving=s.teams[a.side].lineChange?.leaving===a.id;
  g.lineWidth=a.id===s.puck.owner?.18:leaving?.19:.09;g.strokeStyle=a.id===s.puck.owner?'#081823':leaving?'#2766c0':'#224860';g.stroke();
  g.fillStyle=inks[a.side];g.font='700 .50px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(String(p.number),a.x,a.y+.018);
 }
 const p=s.puck;
 if(marker&&s.phase==='ice'&&Math.hypot(marker.x-p.x,marker.y-p.y)<4&&p.mode!=='carry'){
  g.lineWidth=.15;g.beginPath();g.moveTo(marker.x,marker.y);g.lineTo(p.x,p.y);g.strokeStyle='#34495c55';g.stroke();
 }
 g.beginPath();g.arc(p.x,p.y,p.mode==='carry'?.20:.25,0,Math.PI*2);g.fillStyle='#111923';g.fill();
 marker={x:p.x,y:p.y};
}
function stop(message=''){running=false;until=null;toast=message;carry=0;update();rink();}
$('play').addEventListener('click',()=>{
 if(running){stop();return;}
 if(match.s.phase==='intermission')match.startPeriod();
 if(match.s.phase!=='finished'){toast='';running=true;until=null;carry=0;update();}
});
$('until').addEventListener('click',()=>{
 if(until!==null){until=null;update();return;}
 if(['finished','intermission','shootout'].includes(match.s.phase))return;
 toast='';until=match.s.whistles;running=true;update();
});
$('shift').addEventListener('change',()=>{match.shiftLength(0,Number($('shift').value));update();});
$('reset').addEventListener('click',()=>{
 if(match.s.liveTicks>0&&match.s.phase!=='finished'&&!window.confirm('Starta om den här testmatchen?'))return;
 reset();
});
function reset(){
 match=new Match(fixture);marker=null;lastFeed='-';lastPeriods='';$('shift').value='45';$('report').open=false;stop();rink();
}
$('apply').addEventListener('click',()=>{
 const home=$('home-team').value,away=$('away-team').value,mode=$('mode').value,seed=Number($('seed').value);
 if(home===away){set($('setup-status'),'Välj två olika lag.');return;}
 if(!Number.isInteger(seed)||seed<0||seed>4294967295){set($('setup-status'),'Ange ett helt matchseed mellan 0 och 4294967295.');return;}
 if(match.s.liveTicks>0&&match.s.phase!=='finished'&&!window.confirm('Byta lag och lämna den här testmatchen?'))return;
 fixture=build(home,away,mode,seed);reset();set($('setup-status'),'Testmatch laddad.');
});
$('ha-left').addEventListener('click',()=>{match.chooseHaFaceoff(0,'left');update();});
$('ha-right').addEventListener('click',()=>{match.chooseHaFaceoff(0,'right');update();});
$('ha-decline').addEventListener('click',()=>{match.haDecline(0);update();});
$('timeout').addEventListener('click',()=>{match.takeTimeout(0);update();});
$('pull').addEventListener('click',()=>{const t=match.team(0);match.requestGoalie(0,t.goalieRequest!==true&&!t.empty);update();});
$('export').addEventListener('click',()=>{
 const result=match.result();if(!result)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'})),a=node('a');
 a.href=url;a.download='Hockey-Manager-matchprotokoll.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)stop('Pausad när fliken lämnades');last=null;});
function frame(now){
 if(running&&last!==null){
  carry+=Math.min(.075,(now-last)/1000)*Number($('speed').value);
  let i=0;
  while(carry>=STEP&&i++<80&&running){
   const h=match.s.haRegroup,wasAdv=h.advantage,wasFace=h.faceoffFor;
   match.one();carry-=STEP;if(match.s.phase==='finished'||match.s.phase==='intermission'){stop();if(match.s.phase==='finished')$('report').open=true;}
   else if(!wasAdv&&h.advantage?.side===1)stop('Fortsätt för att ta chansen, eller avstå och ta tekning.');
   else if(wasFace===null&&h.faceoffFor===0)stop('Otillåtet zonutspel · välj tekningssida eller fortsätt.');
   else if(until!==null&&match.s.whistles>until)stop();
  }
 }
 if(running||last===null)rink();
 if(now-lastUi>180){lastUi=now;update();}
 last=now;requestAnimationFrame(frame);
}
update();rink();requestAnimationFrame(frame);
})();
