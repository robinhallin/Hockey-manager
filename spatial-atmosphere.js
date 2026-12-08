'use strict';
// Presentation only. No inputs flow back into the match engine or its RNG.
const SpatialAtmosphere=(()=>{
 const cues={
  goal:{tone:'goal',level:4},'so-goal':{tone:'goal',level:4},save:{tone:'save',level:2},
  post:{tone:'post',level:3},penalty:{tone:'penalty',level:2},'delayed-penalty':{tone:'hold',level:2}
 };
 const sinks={source:null,lastId:null,reaction:null,until:0};
 function copy(snapshot,event){
  const home=snapshot.teams[0].name,side=event.side,n=snapshot.teams[side]?.name??'';
  if(!Object.hasOwn(cues,event.type))return null;
  const crowd=side===0;
  switch(event.type){
  case 'goal':case 'so-goal':return {...cues.goal,label:crowd?'Hemmapubliken jublar':'Bortaklacken jublar',detail:n+(event.type==='goal'?' gör mål':' sätter straffen'),home:crowd};
  case 'save':return {...cues.save,label:'Räddning',detail:n+' stänger läget',home:crowd};
  case 'post':return {...cues.post,label:'Stolpträff',detail:n+' är nära mål',home:crowd};
  case 'penalty':return {...cues.penalty,label:'Utvisning',detail:n+' får spela i numerärt underläge',home:crowd};
  default:return {...cues['delayed-penalty'],label:'Avvaktande utvisning',detail:'Domaren håller upp armen mot '+(n||home),home:crowd};
  }
 }
 function situation(s){
  if(!s.liveTicks&&s.period===1)return {label:'Inför nedsläpp',detail:s.mode==='playoff'?'Slutspelsmatch':'Publiken väntar på första tekningen',level:1};
  if(s.phase==='intermission'||s.phase==='finished')return {label:s.phase==='finished'?'Slutsignal':'Periodpaus',detail:'Spelet står stilla',level:0};
  if(s.phase==='shootout')return {label:'Straffläggning',detail:'Matchen avgörs från straffpunkten',level:2};
  if(s.period>3)return {label:'Förlängning',detail:'Nästa mål avgör i sudden death',level:3};
  const remaining=(s.periodTicks-s.elapsed)*(globalThis.NewIce?.STEP??.05);
  if(s.period===3&&remaining<=180&&Math.abs(s.teams[0].totals.goals-s.teams[1].totals.goals)<=1)
   return {label:'Tätt i avslutningen',detail:'Högst ett mål skiljer lagen i tredje',level:3};
  return {label:s.mode==='playoff'?'Slutspel':'Matchen pågår',detail:'Reagerar på mål, räddningar, stolpar och utvisningar',level:s.mode==='playoff'?2:1};
 }
 function sample(s,{source,visible,playing,audio,now}){
  const tail=s.eventSeq??0;
  const fresh=sinks.source===source&&sinks.lastId!==null&&tail>sinks.lastId;
  if(!visible||!playing||sinks.source!==source||tail<sinks.lastId){
   sinks.reaction=null;sinks.until=0;
  }
  let cue=null;
  if(visible&&playing&&fresh){
   for(let i=s.events.length-1;i>=0&&s.events[i].id>sinks.lastId;i--){
    const next=copy(s,s.events[i]);if(next&&(!cue||next.level>cue.level))cue=next;
   }
   if(cue){sinks.reaction=cue;sinks.until=now+(cue.tone==='goal'?3900:2500);}
  }
  sinks.source=source;sinks.lastId=tail;
  const scene=!playing&&s.liveTicks&&!['finished','intermission'].includes(s.phase)?{label:'Pausad',detail:'Arenaljudet tystnar medan du coachar',level:0}:situation(s);
  const reaction=visible&&playing&&now<sinks.until?sinks.reaction:null;
  return {scene:reaction??scene,cue:audio?cue:null,bed:audio?scene.level:0};
 }
 function view(arena){
  return `<div id="hm-spatial-atmosphere" class="hm-spatial-atmosphere" role="group" aria-label="Arenastämning" data-energy="0"><span class="hm-atmos-meter" aria-hidden="true"><i></i><i></i><i></i><i></i></span><strong id="hm-atmos-label">Inför nedsläpp</strong><span id="hm-atmos-detail">${trainingSafe(arena)}</span></div>`;
 }
 function draw(el,scene){
  if(!el)return;
  if(el.dataset.energy!==String(scene.level))el.dataset.energy=String(scene.level);
  const label=el.querySelector('#hm-atmos-label'),detail=el.querySelector('#hm-atmos-detail');
  if(label&&label.textContent!==scene.label)label.textContent=scene.label;
  if(detail&&detail.textContent!==scene.detail)detail.textContent=scene.detail;
 }
 return {sample,view,draw};
})();
