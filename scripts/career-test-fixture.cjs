// Match fixtures below explicitly set match day; daily progression is tested in daily-manager.test.cjs.
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
function boot(saved,options={}){
  const storage={value:saved,extra:{}},nodes=new Map(),events={},listeners={};
  // A browser keeps every listener. Audio activation and Escape navigation
  // must coexist instead of replacing each other in the test environment.
  const listen=(key,handler)=>{(listeners[key]??=[]).push(handler);events[key]=event=>{for(const fn of listeners[key].slice())fn(event);};};
  const node=()=>{const classes=new Set();return {innerHTML:'',textContent:'',attrs:{},style:{},scrollTop:0,inert:false,
    classList:{toggle(k,value){const on=value??!classes.has(k);if(on)classes.add(k);else classes.delete(k);return on;},contains:k=>classes.has(k)},
    setAttribute(k,v){this.attrs[k]=v;},addEventListener(){},focus(){this.focused=true;},scrollIntoView(options){this.scrolledIntoView=options;}};};
  const get=k=>{if(!nodes.has(k))nodes.set(k,node());return nodes.get(k);};
  const context=vm.createContext({Intl,Math,Date,console,setTimeout:()=>0,clearTimeout(){},...(options.window?{window:options.window}:{}),
    localStorage:{getItem:k=>k==='hockey_manager_alpha02'?storage.value??null:storage.extra[k]??null,setItem:(k,v)=>{if(k==='hockey_manager_alpha02')storage.value=v;else storage.extra[k]=v;},removeItem:k=>{if(k==='hockey_manager_alpha02')storage.value=null;else delete storage.extra[k];}},
    document:{getElementById:k=>get('#'+k),querySelector:get,querySelectorAll:()=>[],addEventListener:listen}});
  // Use the actual entrypoint order so this suite also catches missing modules.
  const scripts=[...fs.readFileSync('index.html','utf8').matchAll(/<script (defer )?src="([^?]+)\?[^\"]+"><\/script>/g)];
  // Deferred presentation modules execute after parsing, following all classic
  // scripts even when their tags are in the head.
  for(const [,,src] of [...scripts.filter(s=>!s[1]),...scripts.filter(s=>s[1])]){
    vm.runInContext(fs.readFileSync(src,'utf8'),context,{filename:src});
    if(src==='ice-engine/release.js'&&typeof options.ordinaryCareer==='boolean')
      context.HockeySpatialRelease=Object.freeze({ordinaryCareer:options.ordinaryCareer});
  }
  if(!options.production)vm.runInContext(require('./competitive-career-fixture.cjs'),context);
  // Explicit fixture for retained historical preseason/calendar workflows. Normal
  // boot({production:true}) exercises the actual August onboarding.
  vm.runInContext(`function useHistoricalCalendarFixture(){
    delete state.rosterStartDate;state.calendar.initialPreseasonUsed=false;
    for(const g of state.schedule)g.date=calRoundDate(g.round,state.season.year);
  }`,context);
  return {run:code=>vm.runInContext(code,context),storage,nodes,get,events};
}
// Exercise the retained pre-broadcast engine as a legacy-save compatibility path.
// Production modules and public actions still run; only the new match's serialized
// broadcast is removed, exactly as in an older save. Modern suites use boot().
function bootLegacy(saved){
 const app=boot(saved);
 app.run(`globalThis.currentCreateMatch=createMatch;createMatch=function(...args){
  const previous=state.live,result=currentCreateMatch(...args);
  if(state.live&&state.live!==previous){delete state.live.broadcast;state.live.rink=null;ensureRink();save();render();}
  return result;
 };`);
 return app;
}
module.exports={boot,bootLegacy};
