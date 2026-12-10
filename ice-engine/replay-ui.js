'use strict';
// This player reads sampled positions only; playback never instantiates Match.
function openIceReplay(clip,players,own){
 const {decodeReplayFrame,STEP}=globalThis.NewIce;
 if(!clip?.frames||!Array.isArray(players)||![0,1].includes(own))return false;
 const frames=clip.frames.map(f=>({...decodeReplayFrame(f.frame),tick:f.tick})).filter(f=>f.puck&&Number.isInteger(f.tick));
 if(!frames.length)return false;
 document.getElementById('hm-ice-replay-dialog')?.remove();
 const dialog=document.createElement('dialog');dialog.id='hm-ice-replay-dialog';dialog.className='hm-ice-replay-dialog';dialog.setAttribute('aria-labelledby','hm-replay-title');
 dialog.innerHTML='<header><h2 id="hm-replay-title"></h2><button class="btn secondary" type="button" data-replay-close>Stäng</button></header><canvas width="840" height="420" aria-label="Inspelad 2D-repris" role="img"></canvas><p data-replay-time></p><div class="ice-pilot-controls"><button class="btn" type="button" data-replay-play>Spela upp</button><button class="btn secondary" type="button" data-replay-back>−1 sekund</button><button class="btn secondary" type="button" data-replay-forward>+1 sekund</button><label>Tempo <select data-replay-speed><option value=".5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label><label>Markera spelare <select data-replay-player><option value="-1">Ingen</option></select></label></div><label>Spola i reprisen <input data-replay-range type="range" min="0" value="0"></label><p>Inspelad från matchen. Visas utan att ändra spelet.</p>';
 const el=key=>dialog.querySelector('[data-replay-'+key+']');
 dialog.querySelector('h2').textContent=clip.label;
 const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d'),seek=el('range');
 seek.max=frames.length-1;
 const visiblePlayers=new Set(frames.flatMap(f=>f.actors.map(a=>a.index)));
 for(const i of visiblePlayers){const p=players[i];if(p)el('player').add(new Option(p.name+' · #'+p.number,i));}
 let index=0,raf=0,playing=false,at=null,debt=0;
 const stop=()=>{playing=false;cancelAnimationFrame(raf);raf=0;at=null;debt=0;el('play').textContent='Spela upp';};
 const dot=(x,y,r,color)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();};
 function draw(){
  const f=frames[index],focus=Number(el('player').value);
  ctx.setTransform(14,0,0,14,0,0);ctx.fillStyle='#e3f3fb';ctx.fillRect(0,0,60,30);
  ctx.lineWidth=.11;
  for(const [x,color] of [[4,'#a24e66'],[22,'#316a9b'],[30,'#a24e66'],[38,'#316a9b'],[56,'#a24e66']]){
   ctx.beginPath();ctx.strokeStyle=color;ctx.moveTo(x,0);ctx.lineTo(x,30);ctx.stroke();
  }
  ctx.strokeStyle='#a85369';
  for(const [x,y] of [[10,8],[10,22],[30,15],[50,8],[50,22]]){ctx.beginPath();ctx.arc(x,y,2.7,0,Math.PI*2);ctx.stroke();}
  if(focus>=0)for(let i=Math.max(0,index-12);i<index;i++){
   const a=frames[i].actors.find(a=>a.index===focus);if(a)dot(a.x,a.y,.14,'#75448b');
  }
  for(const a of f.actors){
   const p=players[a.index];if(!p)continue;
   dot(a.x,a.y,a.index===focus?.8:.66,a.index===focus?'#75448b':'#1c344f');
   dot(a.x,a.y,.57,p.side===own?'#ffcd6d':'#2862a2');
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold .6px sans-serif';ctx.fillStyle=p.side===own?'#152738':'white';ctx.fillText(String(p.number),a.x,a.y);
  }
  dot(f.puck.x,f.puck.y,.28,'#fff');dot(f.puck.x,f.puck.y,.20,'#141920');
  seek.value=index;el('time').textContent='P'+f.period+' · '+Math.floor(f.time/60)+':'+String(Math.floor(f.time%60)).padStart(2,'0')+' · '+f.score.join(' – ');
 }
 function frame(now){
  if(!playing||!dialog.isConnected)return;
  if(at!==null)debt+=Math.min(250,now-at)*Number(el('speed').value);
  at=now;
  let next;
  while(index+1<frames.length&&debt>=(next=Math.max(1,frames[index+1].tick-frames[index].tick)*STEP*1000)){index++;debt-=next;}
  draw();
  if(index+1<frames.length)raf=requestAnimationFrame(frame);else stop();
 }
 el('play').onclick=()=>{if(playing)return stop();if(index>=frames.length-1)index=0;playing=true;el('play').textContent='Pausa';raf=requestAnimationFrame(frame);};
 const jump=sign=>{stop();const target=frames[index].tick+Math.round(sign/STEP);
  const i=frames.findIndex(f=>f.tick>=target);index=i<0?frames.length-1:i;draw();};
 el('back').onclick=()=>jump(-1);el('forward').onclick=()=>jump(1);
 seek.oninput=()=>{stop();index=Number(seek.value);draw();};
 el('player').onchange=draw;
 el('close').onclick=()=>dialog.close();
 dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dialog.close();}});
 dialog.addEventListener('close',()=>{stop();dialog.remove();},{once:true});
 document.body.append(dialog);dialog.showModal();draw();return true;
}
function iceReplayFromReport(i){
 const report=analysisSelection(),r=report?.spatialReplay;
 return r?openIceReplay(r.clips?.[i],r.players,r.ownSide):false;
}
function iceReplayReport(match){
 const r=match?.spatialReplay;
 if(!r)return '';
 const own=match.shots.filter(q=>q.outcome!=='offside'&&q.side==='own'),rival=match.shots.filter(q=>q.outcome!=='offside'&&q.side==='opponent');
 const count=(arr,test)=>arr.filter(test).length,unblocked=q=>['wide','goal','save','post'].includes(q.outcome);
 const at=(rows,start,end)=>rows.filter(q=>q.time>=start&&q.time<end);
 const aggregate=rows=>({sog:count(rows,q=>q.outcome==='save'||q.outcome==='goal'),xg:rows.reduce((n,q)=>n+(q.probability??0),0)});
 const last=Math.max(3600,...match.shots.map(q=>q.time+1));
 const intervals=Array.from({length:Math.min(16,Math.ceil(last/300))},(_,i)=>{
  const left=at(own,i*300,(i+1)*300),right=at(rival,i*300,(i+1)*300),a=aggregate(left),b=aggregate(right);
  const xg=left.concat(right).some(q=>Number.isFinite(q.probability))?a.xg.toFixed(2).replace('.',',')+' – '+b.xg.toFixed(2).replace('.',','):'–';
  return '<tr><th scope="row">'+(i*5)+'–'+(i*5+5)+' min</th><td>'+a.sog+' – '+b.sog+'</td><td>'+xg+'</td></tr>';
 }).join('');
 const pressure='<details><summary>Spelövertag över tid</summary><p>Skott och uppskattade chanser i femminutersblock. Siffrorna beskriver spelet och påverkar inte motorn.</p><table><thead><tr><th>Speltid</th><th>Skott på mål</th><th>Beräknade xG</th></tr></thead><tbody>'+intervals+'</tbody></table></details>';
 const maximum=Math.max(1,...(r.iceCells??[]));
 const parts=(r.iceCells??[]).map((n,i)=>'<span title="Ruta '+(i+1)+': '+n+' sekundobservationer" style="--hm-replay-heat:'+n/maximum+'">'+n+'</span>').join('');
 return '<section class="mw-panel hm-replay-report"><h2>Inspelade repriser</h2><p>Högst åtta sekvenser per match. Startar före själva avslutet. Inspelningar kan sparas för de tio senaste rapporterna.</p><div class="ice-pilot-controls">'+
  (r.clips?.map((q,i)=>'<button class="btn secondary" onclick="iceReplayFromReport('+i+')">P'+q.period+' · '+analysisTime(q.time)+' · '+trainingSafe(q.label)+'</button>').join('')||'<p>Ingen inspelad målchans finns i denna match.</p>')+
  '</div><h3>Matchbild</h3><p>Inklusive speciallag · ditt lag först. Samtliga giltiga skottförsök (Corsi): '+own.length+' – '+rival.length+'. Oblockerade försök (Fenwick): '+count(own,unblocked)+' – '+count(rival,unblocked)+'.</p>'+
  pressure+(parts?'<h3>Var pucken var</h3><p>En positionsobservation per sekund i spel, i rinkens riktning.</p><div class="hm-replay-heatmap" aria-label="Rink indelad i 30 rutor">'+parts+'</div>':'')+'</section>';
}
