'use strict';
(function(){
const {Match,STEP,tactics}=NewIce;
const $=id=>document.getElementById(id);
const canvas=$('rink'),g=canvas.getContext('2d');
const S=18, colors=['#ffc85c','#295b26'], inks=['#132c42','#e7ffd1'];
const plans={balanced:'En spelare pressar, laget håller bredd och balans.',press:'Två spelare jagar pucken i anfallszon. Det öppnar yta bakom dem och kostar ork.',counter:'Sök ett tidigt pass framåt efter puckvinst. Det ger ibland offside eller pucktapp.',protect:'Försvararna håller ihop i mitten framför eget mål. Färre omställningar framåt.'};
const meters=[['Skott på mål','shots'],['Farliga lägen','chances'],['Räddningar','saves'],['Puckvinster i anfallszon','ozWins']];
let match=new Match(),running=false,until=null,carry=0,last=null,lastUi=0,lastFeed='',lastPeriods='',toast='',marker=null;
function time(s){s=Math.max(0,Math.ceil(s));return (s/60|0)+':'+String(s%60).padStart(2,'0');}
function elapsed(s){return [String(s/60|0).padStart(2,'0'),String(s%60|0).padStart(2,'0')].join(':');}
function node(tag,text){const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;}
function set(e,text){if(e.textContent!==text)e.textContent=text;}
function button(text,fn){const b=node('button',text);b.type='button';b.addEventListener('click',fn);return b;}
function updateFeed(s){
 const events=s.events.filter(e=>!['turnover','faceoff','shot','fly-skater'].includes(e.type)).slice(-8).reverse();
 const key=events.map(e=>e.id).join('/');if(key===lastFeed)return;lastFeed=key;
 $('events').replaceChildren(...events.map(e=>{const row=node('li'),stamp=node('time','P'+e.period+' '+elapsed(e.time));row.dataset.type=e.type;row.append(stamp,node('span',e.text));return row;}));
}
function updatePeriods(s){
 const fields=s.teams.map(t=>t.periodStats.map(p=>[p.goals,p.attempts,p.shots,p.chances,p.flySkaters]));
 const key=JSON.stringify(fields);if(key===lastPeriods)return;lastPeriods=key;
 const table=node('table'),h=node('thead'),row=node('tr'),body=node('tbody');
 for(const title of ['Period','Mål','Skottförsök','Skott på mål','Farliga lägen','Spelare bytta i farten'])row.append(node('th',title));
 h.append(row);table.append(h,body);
 for(let i=0;i<3;i++){const tr=node('tr'),label=node('th','Period '+(i+1));label.scope='row';tr.append(label);
 for(let j=0;j<fields[0][i].length;j++)tr.append(node('td',fields[0][i][j]+' – '+fields[1][i][j]));body.append(tr);}
 $('periods').replaceChildren(table);
}
const planButtons=Object.fromEntries(Object.entries(tactics).map(([k,p])=>{
 const b=button(p.label,()=>{match.plan(0,k);update();});$('plans').append(b);return [k,b];
}));
const lineButtons=Array.from({length:4},(_,i)=>{
 const b=button('',()=>{match.queueLine(0,i);update();});b.append(node('b','Kedja '+(i+1)),node('small',''));$('lines').append(b);return b;
});
const metricFields=meters.map(([label])=>{const d=node('div'),b=node('b');d.append(node('span',label),b);$('metrics').append(d);return b;});
function update(){
 const s=match.s,t=s.teams[0],finished=s.phase==='finished',period=s.phase==='intermission';
 set($('phase'),finished?'Slutsignal':period?'Periodpaus':running?(s.phase==='faceoff'?'Avblåst':'Pågår'):s.liveTicks?'Pausad':'Före nedsläpp');
 set($('score'),s.teams.map(t=>t.totals.goals).join(' – '));set($('clock'),'P'+s.period+' · '+time((s.periodTicks-s.elapsed)*STEP));
 set($('situation'),match.strength(0)+' mot '+match.strength(1)+(match.strength(0)>match.strength(1)?' · PP':match.strength(0)<match.strength(1)?' · BP':''));
 const r=s.events.at(-1),p=match.actor(s.puck.owner);
 const note=finished?'Matchen är färdigspelad':period?'Välj spelsätt innan nästa period':s.phase==='faceoff'?s.reason:toast||((r&&r.type==='goal')?r.text:p?match.player(p).name+' med pucken':s.puck.mode==='pass'?'Passning':s.puck.mode==='shot'?'Skott mot mål':'Pucken är lös');
 set($('moment'),note);
 set($('play'),running?'Pausa':finished?'Slutsignal':period?'Starta period '+(s.period+1):s.liveTicks?'Fortsätt spela':'Starta matchen');
 $('play').disabled=finished;$('until').disabled=finished||period;$('until').setAttribute('aria-pressed',String(until!==null));
 $('shift').disabled=finished;
 for(const [k,b] of Object.entries(planButtons)){b.disabled=finished;b.setAttribute('aria-pressed',String(t.plan===k));}
 set($('plan-note'),plans[t.plan]);
 lineButtons.forEach((b,i)=>{
  const energy=Math.round(t.players.filter(p=>p.unit===i).reduce((n,p)=>n+p.energy,0)/5);
  const on=match.skaters(0).filter(a=>match.player(a).unit===i).length;
  const label=i===t.lineChange?.unit?'Byter in · ':i===t.pending?'Begärd · ':on?on+' på isen · ':'';
  set(b.querySelector('small'),label+energy+' % ork');
  b.disabled=finished||(i===t.unit&&!t.lineChange)||i===t.pending||i===t.lineChange?.unit;
  b.setAttribute('aria-pressed',String(i===t.pending||i===t.lineChange?.unit));
 });
 const lock=s.phase==='faceoff'&&s.reason==='Icing'&&s.focus===0;
 const lineText=lock?'Icing: samma spelare måste stanna på isen.'
  :t.lineChange?'Kedja '+(t.lineChange.unit+1)+' byter in spelare för spelare.'+(t.pending===null?'':' Därefter är kedja '+(t.pending+1)+' köad.')
  :t.pending!==null?'Kedja '+(t.pending+1)+' väntar på säkert läge eller avblåsning.'
  :'Välj nästa kedja eller låt laget byta automatiskt.';
 set($('line-note'),lineText);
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
 if(['finished','intermission'].includes(match.s.phase))return;
 toast='';until=match.s.whistles;running=true;update();
});
$('shift').addEventListener('change',()=>{match.shiftLength(0,Number($('shift').value));update();});
$('reset').addEventListener('click',()=>{
 if(match.s.liveTicks>0&&match.s.phase!=='finished'&&!window.confirm('Starta om den här testmatchen?'))return;
 match=new Match();marker=null;lastFeed='-';lastPeriods='';$('shift').value='45';$('report').open=false;stop();rink();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)stop('Pausad när fliken lämnades');last=null;});
function frame(now){
 if(running&&last!==null){
  carry+=Math.min(.075,(now-last)/1000)*Number($('speed').value);
  let i=0;
  while(carry>=STEP&&i++<80&&running){
   match.one();carry-=STEP;if(match.s.phase==='finished'||match.s.phase==='intermission'){stop();if(match.s.phase==='finished')$('report').open=true;}
   else if(until!==null&&match.s.whistles>until)stop();
  }
 }
 if(running||last===null)rink();
 if(now-lastUi>180){lastUi=now;update();}
 last=now;requestAnimationFrame(frame);
}
update();rink();requestAnimationFrame(frame);
})();
