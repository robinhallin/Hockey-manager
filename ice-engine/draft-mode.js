/* Local, two-coach draft. No access to career code or browser storage. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./demo-rosters'),require('./season'),require('./match'));else root.HockeyDraft=factory(root.NewIceRosters,root.NewIceSeason,root.NewIce);})(globalThis,function(clubs,season,ice){
'use strict';
const turns=['C','LW','RW','LD','RD','G','C','LW','RW','LD','RD'];
const roles={C:'Center',LW:'Vänsterforward',RW:'Högerforward',LD:'Vänsterback',RD:'Högerback',G:'Målvakt'};
const grade=(p,role)=>role==='G'?p.skill.save:(p.skill.skate+p.skill.pass+p.skill.shot+p.skill.check)/4;
const label=n=>String(n||'').trim().slice(0,40);
const pool=new Map();
for(const club of clubs)for(const {p,role} of [...club.lines.flatMap(line=>line.map((p,i)=>({p,role:turns[i]}))),{p:club.goalie,role:'G'}]){
 const key=String(p.id);
 if(!pool.has(key))pool.set(key,{...p,source:club.name,roles:[]});
 const entry=pool.get(key);if(!entry.roles.includes(role))entry.roles.push(role);
}
function make(seed,names=['Hemma','Borta']){
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw RangeError('Ogiltigt draftnummer');
 const n=names.map(label);
 if(n.length!==2||n.some(x=>!x)||n[0].toLocaleLowerCase('sv-SE')===n[1].toLocaleLowerCase('sv-SE'))throw RangeError('Ange två olika lagnamn.');
 return {seed,names:n,picks:[],plans:['balanced','balanced']};
}
function random(seed){
 let x=seed||0x92d68ca2;
 return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
}
function status(s){
 const round=Math.floor(s.picks.length/2),done=round>=turns.length;
 return {round,done,role:done?null:turns[round],side:done?null:(s.picks.length%2)^(round%2)};
}
function offers(s){
 const now=status(s);if(now.done)return [];
 const used=new Set(s.picks.map(x=>x.id)),rnd=random((s.seed^Math.imul(s.picks.length+1,0x9e3779b9))>>>0);
 const rows=[...pool.values()].filter(p=>p.roles.includes(now.role)&&!used.has(String(p.id)));
 return rows.map(p=>({p,n:rnd()})).sort((a,b)=>a.n-b.n).slice(0,5).map(({p})=>({...p,grade:Math.round(20*grade(p,now.role))}));
}
function pick(s,id){
 const t=status(s),p=offers(s).find(q=>String(q.id)===String(id));
 if(t.done||!p)return false;
 s.picks.push({id:String(p.id),side:t.side,role:t.role});return true;
}
function plan(s,side,key){
 if(![0,1].includes(side)||!Object.hasOwn(ice.tactics,key))return false;
 s.plans[side]=key;return true;
}
function roster(s,side){return s.picks.filter(x=>x.side===side).map(x=>({...x,player:pool.get(x.id)}));}
function fixture(s){
 if(!status(s).done)throw Error('Draften är inte färdig.');
 const build=side=>{
  const rows=roster(s,side),forRole=role=>rows.filter(r=>r.role===role).map(r=>r.player),lines=[];
  for(const order of [0,1,1,0])lines.push(turns.slice(0,5).map(role=>forRole(role)[order]));
  return {id:'draft-'+side,name:s.names[side],lines,goalie:forRole('G')[0],plan:s.plans[side]};
 };
 // Short local exhibition. The normal league engine still resolves overtime and shootout.
 return season.makeFixture({id:'local-draft-'+s.seed,home:build(0),away:build(1),seed:s.seed,periodSeconds:180,overtimeSeconds:45});
}
return {make,status,offers,pick,plan,roster,fixture,roles,tactics:ice.tactics};
});
