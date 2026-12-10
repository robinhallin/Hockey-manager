"use strict";

const PROFILE_TRAITS={
 quickShot:{name:'Söker tidiga avslut',passes:['skills','powerplay'],note:'Väljer skott något oftare när ett läge finns. Blir inte en bättre skytt av själva vanan.'},
 extraPass:{name:'Söker en extra passning',passes:['skills','powerplay','tactics'],note:'Avstår oftare från skott för ett tillgängligt pass. Bra lägen kan gå förlorade.'},
 holdPuck:{name:'Behåller pucken längre',passes:['skills','tactics'],note:'Spelar vidare med pucken oftare i stället för en tidig passning eller dump.'}
};
const PROFILE_TRAIT_SESSIONS=8;
function profileTraitPlayer(id){
 return managerRoster().find(p=>samePlayerId(p.id,id))||(state.juniors?.roster||[]).find(p=>samePlayerId(p.id,id));
}
function profileTraitCanPlan(p){
 return Boolean(p&&profileTraitPlayer(p.id)===p&&p.pos!=='MV'&&managerEmployed()&&!clubLocked()&&!playerLoan(p)&&!p.academy?.loan&&medicalCanTrain(p));
}
function profileTraitPlan(id,key){
 const p=profileTraitPlayer(id);if(!profileTraitCanPlan(p))return false;
 if(key==='cancel'){if(!p.profileTraitPractice)return false;delete p.profileTraitPractice;save();render();return true;}
 const removal=key==='remove';
 if(removal?!Object.hasOwn(PROFILE_TRAITS,p.profileTrait):!Object.hasOwn(PROFILE_TRAITS,key)||p.profileTrait===key)return false;
 const target=removal?p.profileTrait:key;
 if(p.profileTraitPractice?.key===target&&p.profileTraitPractice?.removal===removal&&p.profileTraitPractice.club===managerClub())return false;
 p.profileTraitPractice={club:managerClub(),key:target,removal,sessions:0,lastDate:null};
 save();render();return true;
}
function profileTraitPracticeSession(session,activeSeniorIds){
 const date=state.calendar?.date;if(!date||!managerEmployed())return;
 const juniorIds=new Set((state.juniors?.roster||[]).map(p=>String(p.id)));
 for(const p of [...managerRoster(),...(state.juniors?.roster||[])]){
  const plan=p.profileTraitPractice,key=plan?.key;
  if(!Object.hasOwn(PROFILE_TRAITS,key)||plan.club!==managerClub()||plan.lastDate===date||!PROFILE_TRAITS[key].passes.includes(session.type)||
     !profileTraitCanPlan(p)||p.trainingLoad==='rest'||internationalAway(p)||!activeSeniorIds.has(String(p.id))&&!juniorIds.has(String(p.id)))continue;
  plan.lastDate=date;plan.sessions++;
  if(plan.sessions<PROFILE_TRAIT_SESSIONS)continue;
  const title=plan.removal?'Spelardrag tränat bort':'Nytt spelardrag';
  if(plan.removal){if(p.profileTrait===key)delete p.profileTrait;}else p.profileTrait=key;
  delete p.profileTraitPractice;
  careerHistoryEvent('trait',{player:p,club:managerClub(),title:title+' · '+PROFILE_TRAITS[key].name,detail:PROFILE_TRAITS[key].note,keySuffix:date});
  managerMessage('trait:'+p.id+':'+date,p.name+': '+title,PROFILE_TRAITS[key].name+'. '+PROFILE_TRAITS[key].note,'Spelarutveckling',{link:'training',playerId:p.id});
 }
}
function profileTraitPanel(p){
 if(!p||profileTraitPlayer(p.id)!==p||p.pos==='MV')return '';
 const current=Object.hasOwn(PROFILE_TRAITS,p.profileTrait)?PROFILE_TRAITS[p.profileTrait]:null,plan=p.profileTraitPractice?.club===managerClub()?p.profileTraitPractice:null,planned=PROFILE_TRAITS[plan?.key];
 const payload=trainingSafe('profileTraitPlan('+JSON.stringify(p.id)+',this.elements.behavior.value)');
 return `<section class="fm-panel"><h2>Spelardrag</h2><p>${current?'Aktivt: <strong>'+current.name+'</strong>. '+current.note:'Ingen särskild puckvana inlärd.'}</p><p>Påverkar puckbesluten i den svenska 2D-motorn, inte spelarens grundegenskaper eller redan startade matcher.</p>${planned?`<p><b>${plan.removal?'Tränar bort':'Tränar in'} ${planned.name}</b> · ${plan.sessions}/${PROFILE_TRAIT_SESSIONS} genomförda pass. Räknas vid ${planned.passes.map(k=>TRAINING_SESSIONS[k].name).join(', ')}.</p>`:''}${profileTraitCanPlan(p)?`<form class="sc-fields" aria-label="Träna spelardrag" onsubmit="event.preventDefault();${payload}"><label>Planera spelardrag<select name="behavior">${Object.entries(PROFILE_TRAITS).filter(([id])=>id!==p.profileTrait).map(([id,d])=>`<option value="${id}" ${plan?.key===id&&!plan.removal?'selected':''}>${d.name}</option>`).join('')}${current?'<option value="remove" '+(plan?.removal?'selected':'')+'>Träna bort aktiv vana</option>':''}${plan?'<option value="cancel">Avsluta pågående plan</option>':''}</select></label><button class="btn secondary">Spara dragplan</button></form>`:'<p>Planen kan ändras för tillgängliga egna spelare mellan matcher.</p>'}</section>`;
}
function profileCareerTransition(p,type,title,detail,club=managerClub()){
 return careerHistoryEvent(type,{player:p,club,title,detail,keySuffix:state.calendar?.date||String(state.round)});
}
function validateProfileTraits(s){
 const groups=[...Object.values(s.clubRosters||{}),s.juniors?.roster,s.playerWorld?.freeAgents,s.northAmerica?.abroad,s.loans?.external];
 const fail=()=>{throw Error('Ogiltigt spelardrag i sparfilen.');};
 for(const p of groups.flatMap(ps=>Array.isArray(ps)?ps:[])){
  if(p?.profileTrait!==undefined&&!Object.hasOwn(PROFILE_TRAITS,p.profileTrait))fail();
  const q=p?.profileTraitPractice;if(q===undefined)continue;
  if(!q||!Object.hasOwn(PROFILE_TRAITS,q.key)||typeof q.club!=='string'||!q.club||q.club.length>140||
     typeof q.removal!=='boolean'||!Number.isInteger(q.sessions)||q.sessions<0||q.sessions>=PROFILE_TRAIT_SESSIONS||
     q.lastDate!==null&&(typeof q.lastDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(q.lastDate)||!Number.isFinite(Date.parse(q.lastDate))))fail();
 }
}
