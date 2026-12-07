'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('unreadable and newer saves survive startup, navigation and autosave',()=>{
 for(const raw of ['', '{broken',JSON.stringify({version:'0.2'}),JSON.stringify({version:'99',managerClub:'HV71'}),JSON.stringify({format:'hockey-manager-lzw16-v3',length:10,data:'broken'})]){
  const a=boot(raw),r=a.run;
  assert.equal(a.storage.value,raw,'startup must not replace the unreadable original');
  r('showSaveFiles();showCareerMenu();save();save({normalize:false})');
  assert.equal(a.storage.value,raw);
  assert.match(a.get('#save-status-root').innerHTML,/Originalet har behållits/);
  assert.match(a.get('#save-status-root').innerHTML,/Ladda ner ursprunglig sparning/);
  r("beginCareerSelection();chooseCareerClub('AIK');careerReview();acceptCareer()");
  assert.equal(r('managerClub()'),'AIK');
  assert.equal(r('careerRead(localStorage.getItem(CAREER_SAVE_KEY)).managerClub'),'AIK');
  assert.equal(r('careerLoadIssue'),null,'explicit new career replaces original');
 }
});

test('previous career swap preserves both stored careers on either write failure',()=>{
 const a=boot(),r=a.run;
 r("startCareerWithClub('AIK');globalThis.other=JSON.stringify(state);startCareerWithClub('HV71');careerStore(PREVIOUS_CAREER_KEY,other);globalThis.store=localStorage.setItem;globalThis.primary=localStorage.getItem(CAREER_SAVE_KEY);globalThis.backup=localStorage.getItem(PREVIOUS_CAREER_KEY)");
 for(const failedKey of ['PREVIOUS_CAREER_KEY','CAREER_SAVE_KEY']){
  r(`localStorage.setItem=(k,v)=>{if(k===${failedKey})throw Error('Injected write failure');store(k,v)};previousCareer()`);
  assert.equal(r('managerClub()'),'HV71');
  assert.equal(a.storage.value,r('primary'));
  assert.equal(r('localStorage.getItem(PREVIOUS_CAREER_KEY)'),r('backup'));
  assert.match(r('careerMessage'),/aktiva karriär behålls/);
 }
 r('localStorage.setItem=store;globalThis.draw=render;render=()=>{if(managerClub()==="AIK")throw Error("Invalid target view");draw()};previousCareer()');
 assert.equal(r('managerClub()'),'HV71');assert.equal(a.storage.value,r('primary'));
 r('render=draw;previousCareer()');
 assert.equal(r('managerClub()'),'AIK');
 assert.equal(boot(a.storage.value).run('managerClub()'),'AIK');
 assert.equal(r('previousCareerName()'),'HV71');
 r('previousCareer()');assert.equal(r('managerClub()'),'HV71');
});

test('import handles blocked reads, failed writes and recovery from an unreadable save',()=>{
 const a=boot(),r=a.run;
 r("startCareerWithClub('AIK');globalThis.imported=JSON.stringify(state);startCareerWithClub('HV71');globalThis.original=localStorage.getItem(CAREER_SAVE_KEY);globalThis.reader=localStorage.getItem;globalThis.writer=localStorage.setItem;saveFilePreview=JSON.parse(imported);localStorage.getItem=()=>{throw Error('Blocked storage')}");
 assert.doesNotThrow(()=>r('applyCareerImport()'));
 assert.equal(r('managerClub()'),'HV71');assert.equal(a.storage.value,r('original'));
 r('localStorage.getItem=reader;saveFilePreview=JSON.parse(imported);localStorage.setItem=(k,v)=>{if(k===CAREER_SAVE_KEY)throw Error("Full store");writer(k,v)};applyCareerImport()');
 assert.equal(r('managerClub()'),'HV71');assert.equal(a.storage.value,r('original'));
 assert.equal(r('localStorage.getItem(PREVIOUS_CAREER_KEY)'),null,'failed import restores absence of a prior backup');
 r('localStorage.setItem=writer;globalThis.draw=render;render=()=>{if(managerClub()==="AIK")throw Error("Invalid imported view");draw()};saveFilePreview=JSON.parse(imported);applyCareerImport()');
 assert.equal(r('managerClub()'),'HV71');assert.equal(a.storage.value,r('original'));
 const recovered=boot('{broken');
 recovered.run(`saveFilePreview=validateSaveText(${JSON.stringify(r('imported'))});applyCareerImport()`);
 assert.equal(recovered.run('managerClub()'),'AIK');
 assert.equal(recovered.run('careerLoadIssue'),null);
 assert.equal(boot(recovered.storage.value).run('managerClub()'),'AIK');
});

test('startup repairs legacy match references without advancing the saved match',()=>{
 const app=boot(),r=app.run;
 r("startCareerWithClub('HV71');state.calendar.date=calendarTarget();startMatch();state.live.running=true;for(let i=0;i<80;i++)studioStep();pauseMatch();save()");
 const clean=r("JSON.parse(JSON.stringify(state))");
 const dirty=JSON.parse(JSON.stringify(clean)),m=dirty.live.broadcast;
 const actor=m.actors.find(a=>a.side===0&&a.role!=='G');
 const id=actor.player,team=m.teams[0],player=team.players.find(p=>String(p.id)===String(id));
 assert.ok(player);
 // Older frames may have only the stable actor key, or an embedded player.
 delete actor.player;
 const alternate=m.actors.find(a=>a.side===1);
 alternate.player=m.teams[1].players.find(p=>p.id===alternate.player);
 // A player can also be absent from the match's copy but still in the club roster.
 team.players=team.players.filter(p=>String(p.id)!==String(id));
 const restored=boot(JSON.stringify(dirty)),s=restored.run;
 assert.equal(s('careerScreen'),'menu');
 assert.equal(s('careerLoadIssue'),null);
 assert.equal(s('state.live.running'),false);
 assert.equal(s('studioEngine().time'),clean.live.broadcast.time);
 assert.equal(s('studioEngine().rng'),clean.live.broadcast.rng);
 assert.equal(s('JSON.stringify(studioEngine().score)'),JSON.stringify(clean.live.broadcast.score));
 assert.equal(s(`studioEngine().actor(${JSON.stringify(actor.id)}).player.name`),player.name);
 s('resumeCareer();render();state.live.running=true;studioStep();pauseMatch();save()');
 assert.ok(s('studioEngine().wall')>clean.live.broadcast.wall);
});

test('one unknown match participant does not blank startup or overwrite the saved career',()=>{
 const app=boot(),r=app.run;
 r("startCareerWithClub('HV71');state.calendar.date=calendarTarget();startMatch();pauseMatch();save()");
 const dirty=r("JSON.parse(JSON.stringify(state))"),m=dirty.live.broadcast;
 const actor=m.actors.find(a=>a.side===0&&a.role!=='G'),id=actor.player;
 // Only a match actor has this bad reference. Do not invent a player.
 actor.id='0:unknown-legacy-id';actor.player='unknown-legacy-id';
 assert.ok(m.teams[0].players.some(p=>String(p.id)===String(id)));
 const raw=JSON.stringify(dirty),restored=boot(raw),s=restored.run;
 assert.equal(s('careerScreen'),'menu');
 assert.match(s('careerLoadIssue'),/Originalsparningen har behållits/);
 assert.equal(s('careerUnreadableSave'),raw);
 assert.equal(s('save()'),false);
 assert.equal(restored.storage.value,raw);
});

test('previous-career refuses an unsupported spatial save without pausing or writing either slot',()=>{
 const a=boot(undefined,{ordinaryCareer:false}),r=a.run;
 r(`startCareerWithClub('AIK');state.icePilotCareer='hm-ice-pilot-v1';state.icePilotKind='domestic-release-v1';
  globalThis.savedSpatial=JSON.stringify(state);startCareerWithClub('HV71');careerStore(PREVIOUS_CAREER_KEY,savedSpatial);
  globalThis.before=careerStorage.getItem(CAREER_SAVE_KEY);globalThis.backup=careerStorage.getItem(PREVIOUS_CAREER_KEY);
  globalThis.nativePause=pauseMatch;pauseMatch=()=>{throw Error('An incompatible swap touched the active match')};
  state.live={running:true};`);
 assert.equal(r("previousCareerName()"),null);
 r("previousCareer()");
 assert.equal(r("state.live.running"),true);
 assert.equal(r("managerClub()"),"HV71");
 assert.ok(r("careerStorage.getItem(CAREER_SAVE_KEY)===before&&careerStorage.getItem(PREVIOUS_CAREER_KEY)===backup"));
 assert.match(r("careerMessage"),/aktiva karriär behålls/);
 r("state.live=null;pauseMatch=nativePause;globalThis.HockeySpatialRelease={ordinaryCareer:true}");
 assert.equal(r("previousCareerName()"),"AIK");
 r("previousCareer()");
 assert.equal(r("managerClub()"),"AIK");
 assert.equal(r("previousCareerName()"),"HV71");
});
