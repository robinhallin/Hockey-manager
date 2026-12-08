"use strict";

// Match controls live here; the rink remains the same simulation and renderer.
const matchDesk={tab:'feedback',target:'team',notice:'',details:false,events:false,pauseSettings:false,match:null};
const MATCH_MESSAGES={
 support:['Jag tror på er','Ge trygghet, särskilt till spelare som känner press.'],
 demand:['Höj nivån','Utmana laget. Kan sporra ambitiösa spelare men öka pressen.'],
 calm:['Behåll lugnet','Sänk stressen. Passar när matchen står och väger.'],
 praise:['Bra jobbat','Bekräfta en bra matchbild. Omotiverat beröm kan slå fel.'],
 reset:['Släpp misstaget','Hjälp spelarna vidare efter ett baklängesmål.'],
 focus:['Nästa byte','Samla koncentrationen kring nästa uppgift.'],
 discipline:['Håll er ur utvisningsbåset','Påminn om disciplin efter en utvisning.'],
 compete:['Vinn nästa duell','Utmana arbetsviljan. Slitna spelare kan känna sig överkörda.'],
 patient:['Ha tålamod med pucken','Ge trygghet att fatta nästa beslut utan att forcera.'],
 responsibility:['Kliv fram och led','Ansvar kan stärka ledare men pressa osäkra spelare.'],
 simplify:['Gör det enkla','Tydliga ramar hjälper slitna eller osäkra spelare.'],
 freedom:['Våga skapa själv','Ge spelskickliga spelare frihet; alla trivs inte utan ramar.'],
 protect:['Ta ansvar hemåt','Bekräfta det defensiva jobbet när ni leder.']
};
const MATCH_PLANS={
 control:{label:'Ta kontroll',note:'Balanserat spel, lugn puckbehandling och normal belastning.',tactic:'balanced',attackStyle:'control',forecheck:'balanced',tempo:'normal'},
 pressure:{label:'Jaga mål',note:'Offensiv, hög press och högt tempo. Kostar ork och lämnar ytor.',tactic:'attack',attackStyle:'pressure',forecheck:'aggressive',tempo:'high'},
 counter:{label:'Ställ om',note:'Avvakta med pressen och sök snabba kontringar vid puckvinst.',tactic:'balanced',attackStyle:'counter',forecheck:'passive',tempo:'high'},
 protect:{label:'Skydda ledningen',note:'Defensivt, låg press och lågt tempo. Färre egna anfall.',tactic:'defense',attackStyle:'counter',forecheck:'passive',tempo:'low'}
};
function matchFocus(id){document.getElementById(id)?.focus?.({preventScroll:true});}
function matchPause(){if(state.live?.running)pauseMatch('Du gör ett tränarbeslut.');}
function matchTab(tab){if(!['feedback','tactics','changes','lineup','stats','players','events','analysis','report','settings'].includes(tab))return;matchDesk.tab=tab;matchDesk.notice='';if(!['stats','players','events','analysis'].includes(tab)||matchPreferences().stats)matchPause();render();matchFocus('match-tab-'+tab);}
function matchPlay(){const m=state.live;if(!m||m.finished)return;matchDesk.notice='';if(m.running)pauseMatch();else startMatch();matchFocus(globalThis.IceCareer?.active(m)?'ice-pilot-play':'match-play');}
function matchNotice(text){matchDesk.notice=text;save();render();}
function matchPlan(key,coachDecision=null){
 const plan=MATCH_PLANS[key];if(!plan||state.live?.finished)return;matchPause();
 const before=tacticalReviewPlan(),spatial=globalThis.IceCareer?.plannedCoach(matchBriefFixture());
 const note=spatial?.choices[key]?.note||plan.note;
 state.tactic=plan.tactic;for(const field of ['attackStyle','forecheck','tempo'])state.tacticalPlan[field]=plan[field];
 if(state.live)addEvent(`Matchplan: ${plan.label}. ${note}`,'strategy');
 tacticalReviewRecord(before,plan.label,coachDecision);
 matchNotice(plan.label+(spatial?' vald för nya 2D-motorn.':' vald. Fysisk nivå och kedjeanvändning behåller dina val.'));matchFocus('match-plan-'+key);
}
function matchOrder(key,value,coachDecision=null){
 if(state.live?.finished)return;
 const choices={shiftLength:['short','normal','long'],shotChoice:['patient','balanced','shoot'],tactic:['attack','balanced','defense'],attackStyle:Object.keys(HOCKEY_STYLES),forecheck:['passive','balanced','aggressive'],tempo:['low','normal','high'],physicality:['safe','balanced','hard'],lineUsage:['rollFour','balanced','topHeavy']};
 if(!choices[key]?.includes(value))return;matchPause();const before=tacticalReviewPlan();
 if(['shiftLength','shotChoice'].includes(key)){state.tacticalPlan[key]=value;addEvent(`Lagorder: ${key==='shiftLength'?'byteslängd':'avslutsval'} justerad.`,'strategy');}
 else if(key==='tactic')setTactic(value);else if(key==='attackStyle')hockeySetStyle(value);else setTacticalSetting(key,value);
 tacticalReviewRecord(before,'Lagorder',coachDecision);
 matchNotice('Lagordern är uppdaterad. Fortsätt matchen när du är klar.');matchFocus('match-order-'+key);
}
function matchFeedbackPlayers(target=matchDesk.target){
 const skaters=socialMatchPlayers().filter(p=>p.pos!=='MV');
 if(target==='team')return skaters;
 if(target==='ice'){const ids=[...currentLinePlayers(),...currentDefensePlayers()].map(p=>String(p.id));return skaters.filter(p=>ids.includes(String(p.id)));}
 if(target.startsWith('player:'))return skaters.filter(p=>samePlayerId(p.id,target.slice(7)));
 return [];
}
function matchFeedbackWait(){const m=state.live;return Math.max(0,(m?.benchFeedback?.nextAt||0)-(m?analysisClock():0));}
function matchFeedbackReaction(kind,p){return socialFeedbackReaction(kind,p);}
function matchFeedback(kind){
 const m=state.live;if(!m||m.finished||!MATCH_MESSAGES[kind]||matchFeedbackWait()>0||(!m.socialStarted?.[socialTalkSlot()]&&m.minute===0&&m.second===0))return;
 const players=matchFeedbackPlayers();if(!players.length)return;matchPause();ensureLocker();
 const previous=m.benchFeedback?.history||[],scale=Math.max(.4,1-previous.slice(0,3).filter(x=>x.kind===kind).length*.2);
 const report={kind,time:analysisClock(),slot:socialTalkSlot(),target:matchDesk.target==='team'?'Alla utespelare':matchDesk.target==='ice'?'Femman på isen':players[0].name,
 reactions:players.map(p=>{const [effect,reason]=matchFeedbackReaction(kind,p);return {id:p.id,name:p.name,effect:effect*scale,reason,...socialApplyFeedback(p,effect*scale)};})};
 m.benchFeedback={nextAt:report.time+180,history:[report,...previous].slice(0,16)};
 addEvent(`Från bänken till ${report.target}: ”${MATCH_MESSAGES[kind][0]}”.`,'strategy');
 matchNotice('Budskapet är framfört. Se spelarnas reaktioner nedan.');matchFocus('match-feedback-report');
}
function matchFeedbackBonus(players){
 const m=state.live,report=m?.benchFeedback?.history?.[0];
 if(!report||m.finished||report.slot!==socialTalkSlot()||analysisClock()>=report.time+120||!players.length)return 0;
 return players.reduce((sum,p)=>sum+(report.reactions.find(r=>samePlayerId(r.id,p.id))?.effect||0),0)/players.length;
}
function matchTarget(value){if(value!=='team'&&value!=='ice'&&!matchFeedbackPlayers(value).length)return;matchPause();matchDesk.target=value;render();matchFocus('match-feedback-target');}
function matchAction(action){
 const m=state.live;if(!m||m.finished||!['timeout','goalie'].includes(action))return;matchPause();
 if(action==='timeout'){if(m.timeoutUsed)return;useTimeout();matchNotice('Timeout tagen. Båda lagen har återhämtat sig. Ge laget ett budskap eller justera matchplanen.');}
 else {if(!hockeyAllowChange())return;toggleGoalie();if(studioActive()){matchNotice('Målvaktsändringen genomförs vid avblåsning.');return;}matchNotice(m.goaliePulled?'Målvakten är uttagen. Ni spelar med extra utespelare.':'Målvakten är tillbaka i målet.');}
 matchFocus('match-action-'+action);
}
function matchUnit(kind,index){
 const m=state.live;if(!m||m.finished||!Number.isInteger(index))return;
 if(!['forwards','defense','special'].includes(kind)||index<0||index>=(kind==='forwards'?4:kind==='defense'?3:2))return;
 if((kind==='special')!==Boolean(specialUnitOnIce()))return;
 matchPause();if(!hockeyAllowChange())return;
 if(studioActive()){studioQueueUnit(kind,index);return;}
 if(kind==='forwards')m.currentLine=index;else if(kind==='defense')m.currentDefensePair=index;else m.rotationIndex=(Math.floor((m.rotationIndex||0)/2)*2)+index;
 m.shiftSeconds=0;addEvent(`Coach skickar in ${kind==='forwards'?'kedja':kind==='defense'?'backpar':'special teams-enhet'} ${index+1}.`,'strategy');
 matchNotice('Bytet är klart. Rinken visar den nya uppställningen.');matchFocus('match-unit-'+kind+'-'+index);
}
function matchReplace(kind,index,id){
 if(!state.live||state.live.finished)return;matchPause();if(!hockeyAllowChange())return;
 if(kind==='goalie')changeGoalie(id);else if(['forwards','defense'].includes(kind))changeLinePlayer(kind,index,id);else if(['pp1','pp2','pk1','pk2'].includes(kind))changeSpecialPlayer(kind,index,id);else return;
 matchNotice('Laguppställningen är uppdaterad.');matchFocus('match-player-'+kind+'-'+index);
}
function matchMore(key,open){if(['details','events'].includes(key))matchDesk[key]=open;}
function matchStats(){
 const m=state.live,shots=m.analysis?.shots||[],keepers=Object.values(m.leagueBox?.players||{}).filter(p=>p.pos==='MV'),count=(side,fn)=>shots.filter(s=>s.side===side&&fn(s)).length;
 const onGoal=s=>['goal','save','rebound'].includes(s.outcome),save=s=>['save','rebound'].includes(s.outcome);
 return {shots:[count('own',onGoal),count('opponent',onGoal)],saves:keepers.length&&!m.leagueBox.partial?[managerClub(),m.opponent].map(club=>keepers.filter(p=>p.club===club).reduce((sum,p)=>sum+p.saves,0)):[count('opponent',save),count('own',save)],
 danger:[m.chancesHV,m.chancesOpp],possession:m.rink?.possession?.own+m.rink?.possession?.opponent>0?[m.possessionHV,100-m.possessionHV]:['—','—'],
 faceoffs:[m.faceoffsHV,m.faceoffsOpp],pp:[`${m.ppGoalsHV}/${m.ppHV}`,`${m.ppGoalsOpp}/${m.ppOpp}`]};
}
function matchShiftLength(){return ({short:30,normal:45,long:60})[state.tacticalPlan?.shiftLength]||45;}
function matchScoringView(visibleGoals=null){
 const shown=visibleGoals??studioHighlightShownFrame()?.score?.reduce((n,v)=>n+v,0);
 const goals=(state.live.analysis?.events||[]).filter(e=>e.type==='goal').slice(0,shown??Infinity);
 return `<section class="mc-scorers" aria-label="Målskyttar och assist">${goals.map(e=>`<span title="${!e.scorer?'Äldre mål: assistuppgift saknas':e.assists?.length?'Assist: '+e.assists.map(p=>trainingSafe(p.name)).join(', '):'Utan assist'}"><time>${e.period?'P'+e.period+' '+e.clock:analysisTime(e.time)}</time> <b>${matchVenueValues([e.own??'',e.against??'']).join('–')} ${e.scorerId!=null?playerReference(e.scorerId,e.scorer||'Målskytt'):trainingSafe(e.scorer||e.text)}</b>${e.assists?.length?' ('+e.assists.map(p=>playerReference(p.id,p.name)).join(', ')+')':''}</span>`).join(' · ')||'<span>Inga mål ännu</span>'}${state.live.analysisShootout?'<span title="Avgörandet räknas inte som ett spelarmål"> · Straffavgörande</span>':''}</section>`;
}

function matchStatCard(label,values,suffix=''){return `<div class="mc-stat"><span>${label}</span><strong><b>${values[0]}${Number.isFinite(values[0])?suffix:''}</b><i>–</i><b>${values[1]}${Number.isFinite(values[1])?suffix:''}</b></strong></div>`;}
function matchPlanTradeoffsView(){
 const p=state.tacticalPlan||{},notes=[];
 if(p.forecheck==='aggressive')notes.push('Aggressiv forecheck försöker vinna pucken högre upp. Missad press lämnar yta för uppspel och kontringar, och kostar mer ork.');
 if(p.attackStyle==='counter')notes.push('Kontringsspelet söker framåtrörelse efter puckvinst. Motståndarens press och spelarnas skridskoåkning, puckkontroll och beslut avgör möjligheten.');
 if(p.shotChoice==='patient')notes.push('Tålamod prioriterar vidare spel framför tidiga avslut. Du kan få bättre lägen men också tappa pucken innan ett skott kommer.');
 if(p.shotChoice==='shoot')notes.push('Skjut oftare sänker tröskeln för avslut. Det kan ge fler skott och returer, men också fler svaga avslut och förlorade anfall.');
 if(p.tempo==='high'||p.lineUsage==='topHeavy')notes.push('Högt tempo och toppning belastar de spelare som faktiskt används. Trötthet påverkar egenskaperna och kan tvinga fram andra byten.');
 if(!notes.length)notes.push('Följ skapade och insläppta farliga lägen, kedjornas faktiska istid och spelarnas ork. Ändra ett tydligt problem i taget för att kunna följa utfallet.');
 return `<details class="mc-tactical-review"><summary>Vad din matchplan innebär</summary>${notes.map(n=>`<p>${n}</p>`).join('')}<p>Efter matchen visar rapporten spelformer och kedjor. Taktiska ändringar jämförs först när det finns tillräckligt med spel före och efter.</p></details>`;
}
function matchSpatialOrdersView(profile,presets=true){
 const choices=[['short',30],['normal',45],['long',60]];
 return (presets?'<div class="mc-presets">'+matchdayPresetButtons(profile)+'</div>':'')+
  `<section class="mc-order-group" aria-label="Lagorder för nya 2D-motorn"><label class="mc-order" for="match-order-shiftLength"><span>Byteslängd<small>Måltid. Femman byter när spelet tillåter det.</small></span><select id="match-order-shiftLength" onchange="matchOrder('shiftLength',this.value)">${choices.map(([id,n])=>`<option value="${id}" ${n===profile.shiftSeconds?'selected':''}>${n} sekunder</option>`).join('')}</select></label><p class="mc-note">Nya 2D-motorn styr press, tempo och avslut via det valda spelsättet. De separata reglagen för klassiska motorn sparas men används inte som enskilda lagorder här.</p></section>`;
}
function matchOrdersView(presets=true){
 const spatial=globalThis.IceCareer?.plannedCoach(matchBriefFixture());
 if(spatial)return matchSpatialOrdersView(spatial,presets);
 const select=(key,label,options,note)=>`<label class="mc-order" for="match-order-${key}"><span>${label}<small>${note}</small></span><select id="match-order-${key}" onchange="matchOrder('${key}',this.value)">${options.map(([value,text])=>`<option value="${value}" ${(key==='tactic'?state.tactic:state.tacticalPlan[key]||(key==='shiftLength'?'normal':key==='shotChoice'?'balanced':''))===value?'selected':''}>${text}</option>`).join('')}</select></label>`;
 return `${presets?'<div class="mc-presets">'+matchdayPresetButtons()+'</div>':''}<div class="mc-orders">
<fieldset class="mc-order-group"><legend>Spelidé</legend>
 ${select('tactic','Mentalitet',[['attack','Offensiv'],['balanced','Balanserad'],['defense','Defensiv']],'Balansen mellan anfall och försvar.')}
 ${select('attackStyle','Spelidé',Object.entries(HOCKEY_STYLES),'Ställer även in forecheck. Finjustera nedan.')}</fieldset>
<fieldset class="mc-order-group"><legend>Med puck</legend>
 ${select('tempo','Speltempo',[['low','Lågt'],['normal','Normalt'],['high','Högt']],'Högre tempo ger tryck och trötthet.')}
 ${select('shotChoice','Avslutsval',[['patient','Sök ett bättre läge'],['balanced','Läs situationen'],['shoot','Skjut oftare']],'Fler skott kan ge returer men avslutar uppbyggnaden tidigare.')}</fieldset>
<fieldset class="mc-order-group"><legend>Utan puck</legend>
 ${select('forecheck','Forecheck',[['passive','Avvaktande'],['balanced','Balanserad'],['aggressive','Aggressiv']],'Hög press kostar mer ork.')}
 ${select('physicality','Fysisk nivå',[['safe','Disciplinerat'],['balanced','Balanserat'],['hard','Hårt']],'Hårt spel ökar utvisningsrisken.')}</fieldset>
<fieldset class="mc-order-group"><legend>Matchning & byten</legend>
 ${select('lineUsage','Kedjeanvändning',[['rollFour','Rulla fyra'],['balanced','Balanserad'],['topHeavy','Toppa laget']],'Toppning ger nyckelspelarna fler byten.')}
 ${select('shiftLength','Byteslängd',[['short','30 sek · korta byten'],['normal','45 sek · normalt'],['long','60 sek · långa byten']],'Måltid: bytet inväntar ett säkert puckläge. Långa byten belastar samma spelare längre.')}</fieldset></div>${matchPlanTradeoffsView()}${tacticalReviewView(tacticalReviewSnapshot())}`;
}
function matchFeedbackChoices(extra,wait){return Object.entries(MATCH_MESSAGES).filter((_,i)=>extra?i>=6:i<6).map(([key,[label,note]])=>`<button class="mc-choice" onclick="matchFeedback('${key}')" ${wait?'disabled':''}><b>${label}</b><small>${note}</small></button>`).join('');}
function matchCoachMode(mode){if(!['coach','talk'].includes(mode))return;matchPause();matchDesk.coachMode=mode;render();matchFocus('match-coach-mode-'+mode);}
function matchFeedbackView(){
 const m=state.live,report=m.benchFeedback?.history?.[0],wait=matchFeedbackWait();
 if(m.finished||(!m.socialStarted?.[socialTalkSlot()]&&m.minute===0&&m.second===0))return teamTalkPanel()+`<details class="mx-assistant"><summary>Assistentens underlag</summary>${matchEvidenceView()}</details>`;
 const mode=matchDesk.coachMode||'coach',tabs=`<nav class="mc-coach-modes" aria-label="Matchcoach och lagbudskap">${[['coach','Läs matchen'],['talk','Prata med spelarna']].map(([key,label])=>`<button type="button" id="match-coach-mode-${key}" aria-pressed="${mode===key}" onclick="matchCoachMode('${key}')">${label}</button>`).join('')}</nav>`;
 if(mode==='coach')return tabs+matchEvidenceView();
 if(!matchFeedbackPlayers().length)matchDesk.target='team';
 return `${tabs}${m.finished?'':`<h3>Din röst från bänken</h3><p class="mc-note">Rikta ett kort budskap till laget, femman eller en spelare.</p><label class="mc-target" for="match-feedback-target">Vem vill du nå?<select id="match-feedback-target" onchange="matchTarget(this.value)">${[['team','Alla utespelare'],['ice','Femman på isen'],...socialMatchPlayers().filter(p=>p.pos!=='MV').map(p=>['player:'+p.id,p.name])].map(([v,label])=>`<option value="${v}" ${matchDesk.target===v?'selected':''}>${trainingSafe(label)}</option>`).join('')}</select></label><div class="mc-messages">${matchFeedbackChoices(false,wait)}</div><details class="mc-extra-feedback"><summary>Fler budskap · speluppgifter och ansvar</summary><div class="mc-messages">${matchFeedbackChoices(true,wait)}</div></details><p class="mc-note">${wait?`Låt budskapet landa. Nästa rop om ${analysisTime(wait)} matchtid.`:'Ett rop var tredje matchminut. Reaktionen varar i två minuter, längst till periodslut. Upprepning minskar effekten. Moral och förtroende påverkas försiktigt och sparas.'}</p>`}
 ${report?`<div class="mc-response" id="match-feedback-report" tabindex="-1"><strong>${trainingSafe(MATCH_MESSAGES[report.kind]?.[0]||'Budskap')} · ${trainingSafe(report.target)}</strong><span>${report.slot===socialTalkSlot()&&analysisClock()<report.time+120&&!m.finished?'Aktivt budskap':'Budskapet har klingat av'} · ${report.reactions.filter(r=>r.effect>0).length} positiva · ${report.reactions.filter(r=>r.effect<0).length} negativa · ${report.reactions.filter(r=>r.effect===0).length} neutrala</span><details><summary>Spelarnas reaktioner</summary>${report.reactions.map(r=>`<p><b>${trainingSafe(r.name)}</b><span>${trainingSafe(r.reason)}${r.morale?` · moral ${r.morale>0?'+':''}${r.morale}`:''}</span></p>`).join('')}</details></div>`:''}`;
}
function matchChangesView(){
 if(matchDesk.changesMode==='matchup')return matchChangesTabs()+matchLineView();
 const m=state.live,special=specialUnitOnIce(),blocked=hockeyChangeBlocked(),skaters=managerRoster().filter(p=>p.pos!=='MV'&&medicalAvailable(p));
 const select=(kind,index,id,pool,label)=>`<label class="mc-player-pick">${label}<select id="match-player-${kind}-${index}" onchange="matchReplace('${kind}',${index},this.value)" ${blocked?'disabled':''}>${lineOptions(pool,id)}</select></label>`;
 const unit=(kind,i,ids,current)=>{const ps=ids.map(playerById).filter(Boolean);return `<button id="match-unit-${kind}-${i}" class="mc-unit ${current?'active':''}" aria-pressed="${current}" onclick="matchUnit('${kind}',${i})" ${blocked?'disabled':''}><b>${kind==='forwards'?'Kedja':kind==='defense'?'Backpar':'Enhet'} ${i+1}${current?(studioActive()?' · vald':' · på isen'):''}</b><span>${ps.map(p=>trainingSafe(p.name.split(' ').at(-1))).join(' · ')}</span><small>Energi ${ps.length?Math.round(ps.reduce((n,p)=>n+matchEnergy(p),0)/ps.length):0}% · belastning ${ps.length?Math.round(ps.reduce((n,p)=>n+p.fatigue,0)/ps.length):0}%<progress max="100" value="${ps.length?ps.reduce((n,p)=>n+matchEnergy(p),0)/ps.length:0}" aria-label="Formationens matchenergi"></progress></small></button>`;};
 const key=(StudioHockey.penaltyCount(m.penaltiesOpp)>StudioHockey.penaltyCount(m.penaltiesHV)?'pp':'pk')+((m.rotationIndex||0)%2+1);
 return `${matchChangesTabs()}${blocked?'<p class="mc-warning" role="status">Icing: laget får inte byta före nedsläpp.</p>':''}<h3>${special?'Special teams':'Skicka in nästa formation'}</h3><p class="mc-note">Energi återhämtas under faktisk bänktid. Belastningen följer med efter matchen. Rotation tar över efter nästa byte.</p><div class="mc-bench-actions"><button id="match-action-timeout" class="btn secondary" onclick="matchCommandBenchAction('timeout')" ${matchCommandAvailability('timeout')?'':'disabled'}>${m.timeoutUsed?'Timeout använd':'Ta timeout'}</button><button id="match-action-goalie" class="btn secondary" onclick="matchCommandBenchAction('goalie')" ${matchCommandAvailability('goalie')?'':'disabled'}>${matchCommandGoalieLabel()}</button></div>${matchCommandPhase()==='pregame'?'<p class="mc-note">Timeout och extra utespelare blir tillgängliga efter nedsläpp. Välj startformationerna här.</p>':''}${timeoutDecisionView()}${special?`<div class="mc-units">${[0,1].map(i=>unit('special',i,state.specialTeams[key.slice(0,2)+(i+1)],i===(m.rotationIndex||0)%2)).join('')}</div>`:`<div class="mc-units">${[0,1,2,3].map(i=>unit('forwards',i,state.lines.forwards.slice(i*3,i*3+3),i===m.currentLine)).join('')}</div><div class="mc-units mc-pairs">${[0,1,2].map(i=>unit('defense',i,state.lines.defense.slice(i*2,i*2+2),i===m.currentDefensePair)).join('')}</div>`}
 <details class="mc-edit-players" ${matchDesk.editPlayers?'open':''} ontoggle="matchDesk.editPlayers=this.open"><summary>Ändra spelare i vald formation</summary><div class="mc-player-picks">${special?state.specialTeams[key].map((id,i)=>select(key,i,id,skaters,`${key.toUpperCase()} · plats ${i+1}`)).join(''):state.lines.forwards.slice(m.currentLine*3,m.currentLine*3+3).map((id,i)=>select('forwards',m.currentLine*3+i,id,skaters,['Vänsterforward','Center','Högerforward'][i])).join('')+state.lines.defense.slice(m.currentDefensePair*2,m.currentDefensePair*2+2).map((id,i)=>select('defense',m.currentDefensePair*2+i,id,skaters,`Back ${i+1}`)).join('')}
 ${select('goalie',0,state.lines.goalie,goalies().filter(medicalAvailable),'Målvakt')}</div></details><p class="mc-note">${m.goaliePulled?'Tomt mål: extra utespelare på isen.':'Timeout ger återhämtning. Uttagen målvakt ger en extra utespelare men lämnar målet tomt.'}</p><button class="mc-text-button" onclick="matchTab('lineup')">Öppna hela laguttagningen →</button>`;
}
function matchCoachView(){return matchDeskCoachView();}
function matchDetailedStats(){
 const m=state.live,s=matchStats(),counts=m.rink?.hockey?.counts;
 const rows=[['Skott på mål',...s.shots],['Alla skottförsök',...['own','opponent'].map(side=>(m.analysis?.shots||[]).filter(s=>s.side===side).length)],['Räddningar',...s.saves],['Farliga chanser',...s.danger],['Vunna tekningar',...s.faceoffs],['Tacklingar',m.hitsHV,m.hitsOpp],['PP-mål / tillfällen',...s.pp],['Lyckade passningar',m.rink?.passes.own||0,m.rink?.passes.opponent||0],...['offside','icing'].map(k=>[k==='offside'?'Offside':'Icing',counts?.[k].own||0,counts?.[k].opponent||0])];
 if(studioActive()){
  const stats=studioEngine().stats;
  rows.splice(8,0,['Passningsprocent',...stats.map(t=>t.passAttempts?Math.round((t.passes-(t.priorPasses||0))/t.passAttempts*100)+' %':'—')],['Vunna puckdueller',...stats.map(t=>`${t.battleWins||0} / ${t.battles||0}`)],['Blockerade skott',...stats.map(t=>t.blocks||0)],['Direktskott',...stats.map(t=>t.oneTimers||0)],['Farliga returer släppta',...stats.map(t=>t.dangerousRebounds||0)]);
 }
 return `<div class="mc-table-scroll"><table><caption>Båda lagens matchstatistik</caption><thead><tr><th scope="col">Statistik</th><th scope="col">${trainingSafe(managerClub())}</th><th scope="col">${trainingSafe(m.opponent)}</th></tr></thead><tbody>${rows.map(([label,a,b])=>`<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div>${studioActive()&&studioEngine().partialRealism?`<p class="mc-note">Passningsprocent, puckdueller och returstatistik har registrerats sedan ${analysisTime(studioEngine().realismStartedAt||0)} spelad matchtid.</p>`:''}${m.analysis?.partial?'<p class="mc-note">Skott på mål och räddningar gäller den registrerade delen av denna äldre match.</p>':''}`;
}
function matchPlayersView(){
 const m=state.live,rows=Object.values(m.leagueBox?.players||{}).filter(p=>p.seconds>0).sort((a,b)=>b.seconds-a.seconds),special=Boolean(m.icePilot?.applied);
 return `<div class="mc-table-scroll"><table><caption>Spelare · båda lagen · denna match</caption><thead><tr><th>Spelare</th><th>Lag</th><th>Istid</th>${special?'<th>Istid PP</th><th>Istid BP</th>':''}<th>Mål</th><th>Assist</th><th>Skott</th><th>Räddningar</th></tr></thead><tbody>${rows.map(p=>`<tr><th scope="row">${playerReference(p.id,p.name)} <small>${p.pos}</small></th><td>${trainingSafe(p.club)}</td><td>${analysisTime(p.seconds)}</td>${special?`<td>${analysisTime(p.ppSeconds||0)}</td><td>${analysisTime(p.pkSeconds||0)}</td>`:''}<td>${p.goals}</td><td>${p.assists}</td><td>${p.shots}</td><td>${p.pos==='MV'?p.saves:'—'}</td></tr>`).join('')||`<tr><td colspan="${special?9:7}">Registreras från nedsläpp.</td></tr>`}</tbody></table></div>`;
}
function matchCentreView(){
 const m=state.live;if(!m)return matchArenaView(matchdayPreview());
 if(globalThis.IceCareer?.active(m))return matchArenaView(globalThis.IceCareer.view());
 if(matchDesk.match!==m){matchDesk.match=m;matchDesk.notice='';matchDesk.tab='feedback';matchDesk.target='team';matchDesk.coachMode='coach';matchDesk.changesMode='units';matchDesk.eventsFilter='all';matchDesk.scroll={};}
 ensureRink();return matchArenaView((globalThis.IceCareer?.offer()||'')+matchDeskView());
}

function matchPreferences(){return state.matchPreferences??={stats:false,goal:false,penalty:false,period:true};}
function setMatchPreference(key,value){if(!['stats','goal','penalty','period'].includes(key))return;matchPreferences()[key]=Boolean(value);save();render();}
function matchPreferencesView(){
 const p=matchPreferences();return `${globalThis.IceCareer?.engineSettings()||''}${matchPlaybackSettings()}${studioActive()?studioAudioSettings():''}<section class="mc-pause-settings"><h3>Automatiska pauser</h3><div>${[['stats','När jag öppnar statistik, istid, händelser eller avslut'],['goal','Efter mål'],['penalty','Vid utvisning'],['period','Mellan perioder']].map(([key,label])=>`<label><input type="checkbox" ${p[key]?'checked':''} onchange="setMatchPreference('${key}',this.checked)"> ${label}</label>`).join('')}</div><p>Skador som kräver ett beslut, tränarändringar och att lämna matchvyn pausar alltid.</p></section>`;
}
function matchReadOnlyTab(){return ['stats','players','events','analysis'].includes(matchDesk.tab)||(matchDesk.tab==='changes'&&matchDesk.changesMode==='matchup');}
function matchLivePanel(){return matchDeskContent();}
function matchPenaltyText(){
 const m=state.live,rows=[...m.penaltiesHV.map(p=>[managerClub(),p]),...m.penaltiesOpp.map(p=>[m.opponent,p])];
 return rows.map(([club,p])=>`${trainingSafe(club)} · ${p.playerId!=null?playerReference(p.playerId,p.player||p.name):trainingSafe(p.player||p.name||'Utvisning')}${p.kind?' · '+trainingSafe(p.label||p.kind):''}${p.minutes?' · '+p.minutes+' min':''} · ${analysisTime(typeof p==='number'?p:p.seconds??p.remaining)} kvar${p.queued?' (väntar på att börja avtjänas)':''}${p.affectsStrength===false?' · personlig, lagets numerär oförändrad':''}`).join(' · ')||'Inga utvisningar';
}
function matchApplyAutoPause(){
 const m=state.live;if(!m?.autoPauseWanted||m.finished)return false;
 const kind=m.autoPauseWanted;delete m.autoPauseWanted;
 if(!matchPreferences()[kind]||!m.running)return false;
 m.running=false;m.pauseReason=kind==='goal'?'Automatisk paus efter mål.':'Automatisk paus vid utvisning.';clearTimeout(matchTimer);return true;
}
function matchPeriodPause(){
 const m=state.live,watch=matchdayWatchPeriod();m.running=!watch&&!matchPreferences().period&&!medicalPending();m.pauseReason=m.running?'':'Periodpaus.';
 if(m.running)markSocialPeriodStarted();
}
