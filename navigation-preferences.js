"use strict";

// Device-only presentation preferences. Never put these in exported careers.
const HM_NAV_KEY='hockey-manager-navigation-1';
const HM_NAV_DENSITIES={standard:'Standard',compact:'Kompakt',large:'Stor'};
const HM_NAV_LANDINGS={
 squad:{label:'Trupp',choices:{medical:'Medicinskt team'},routes:{medical:['medical']}},
 lines:{label:'Taktik',choices:{even:'Kedjor · fem mot fem',special:'Powerplay & boxplay'},routes:{even:['tactics'],special:['specialTeams']}},
 training:{label:'Utveckling',choices:{juniors:'Juniorer'},routes:{juniors:['juniors']}},
 recruitment:{label:'Rekrytering',choices:{search:'Spelarsök',missions:'Scoutkontoret',shortlist:'Rapporter & bevakning',deals:'Bud & avtal'},routes:{search:['transfers','search'],missions:['transfers','missions'],shortlist:['transfers','shortlist'],deals:['transfers','deals']}},
 club:{label:'Klubben',choices:{finance:'Ekonomi',board:'Styrelse',staff:'Personal',staffReview:'Stab & uppföljning'},routes:{finance:['finance'],board:['board'],staff:['staff'],staffReview:['staffReview']}},
 world:{label:'Världen',choices:{leagues:'Ligor & resultat',international:'Landslag & JVM',nhl:'NHL & draft'},routes:{leagues:['leagues'],international:['international'],nhl:['nhl']}}
};
function hmNavigationRead(){
 let source;
 try{source=JSON.parse(localStorage.getItem(HM_NAV_KEY)||'null');}catch{}
 const landings={};
 for(const [key,group] of Object.entries(HM_NAV_LANDINGS)){
  const value=source?.landings?.[key];
  if(typeof value==='string'&&Object.hasOwn(group.routes,value))landings[key]=value;
 }
 if(source?.landings?.training==='medical'&&!landings.squad)landings.squad='medical';
 return {density:Object.hasOwn(HM_NAV_DENSITIES,source?.density)?source.density:'standard',landings};
}
let hmNavigationPrefs=hmNavigationRead();
function hmNavigationApply(){
 if(typeof document!=='undefined'&&document.documentElement?.dataset)document.documentElement.dataset.hmDensity=hmNavigationPrefs.density;
}
hmNavigationApply();
function hmOpenPrimary(key,defaultPage){
 const group=Object.hasOwn(HM_NAV_LANDINGS,key)?HM_NAV_LANDINGS[key]:null;
 const choice=group?.routes[hmNavigationPrefs.landings[key]];
 if(choice)return deskNavigate(...choice);
 return deskNavigate(defaultPage);
}
function hmNavigationSet(key,value){
 if(key==='density'){
  if(!Object.hasOwn(HM_NAV_DENSITIES,value))return;
  hmNavigationPrefs.density=value;
 }else if(Object.hasOwn(HM_NAV_LANDINGS,key)){
  if(value==='default')delete hmNavigationPrefs.landings[key];
  else if(Object.hasOwn(HM_NAV_LANDINGS[key].routes,value))hmNavigationPrefs.landings[key]=value;
  else return;
 }else return;
 hmNavigationApply();
 let stored=false;
 try{localStorage.setItem(HM_NAV_KEY,JSON.stringify(hmNavigationPrefs));stored=true;}catch{}
 const status=document.getElementById('hm-navigation-status');
 if(status)status.textContent=stored?'Inställningen sparades på den här enheten.':'Inställningen gäller tills du laddar om. Enheten kunde inte spara den.';
}
function hmNavigationPreferencesView(){
 const coach=coachWorkspaceEnabled();
 const defaultLabels={squad:'Spelartrupp',lines:'Senaste taktikflik',training:'Spelarutveckling',recruitment:'Senaste rekryteringsflik',club:coach?'Styrelse':'Ekonomi',world:'Nyheter & bevakning'};
 const landingOptions=Object.entries(HM_NAV_LANDINGS)
  .filter(([key])=>!coach||!['training','squad'].includes(key))
  .map(([key,{label,choices}])=>hmSelect('hm-landing-'+key,label,{default:defaultLabels[key]+(key==='club'?' (standard)':''),...choices},hmNavigationPrefs.landings[key]||'default',`hmNavigationSet('${key}',this.value)`));
 return `<section class="hm-navigation-prefs" aria-labelledby="hm-navigation-title"><header><h2 id="hm-navigation-title">Navigation & listor</h2><p>Välj första flik och hur tätt listorna ska visas. Underflikarna fungerar som förut. Valen sparas på den här enheten, oavsett karriär.</p></header><fieldset><legend>Öppna direkt från huvudmenyn</legend><div class="hm-landing-grid">${landingOptions.join('')}</div></fieldset><fieldset><legend>Visa listor</legend>${hmSelect('hm-density','Informationsmängd',HM_NAV_DENSITIES,hmNavigationPrefs.density,"hmNavigationSet('density',this.value)",{note:'Kompakt visar fler rader. Stor ger större text och klickytor i tabeller och formulär.'})}</fieldset><p role="status" id="hm-navigation-status"></p></section>`;
}
