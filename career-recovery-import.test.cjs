const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');

test('compressed originals import through full career validation and preserve the previous career',async()=>{
 const classic=boot(),r=classic.run;
 r("startCareerWithClub('HV71');state.calendar.date=calendarTarget();startMatch();pauseMatch();for(let i=0;i<30;i++)studioStep();save();globalThis.raw=JSON.stringify(state);globalThis.original=careerPack(raw)");
 const expected=r('JSON.stringify(state.live.broadcast)');
 assert.equal(r("validateSaveText(saveExportText()).managerClub"),'HV71');
 assert.equal(r("validateSaveText(raw).managerClub"),'HV71');
 const original=r('original');
 const target=boot(),t=target.run;
 t("startCareerWithClub('AIK');showSaveFiles();globalThis.before=localStorage.getItem(CAREER_SAVE_KEY)");
 await t(`readCareerFile({size:${Buffer.byteLength(original)},text:async()=>${JSON.stringify(original)}})`);
 assert.equal(t('saveFilePreview?.managerClub'),'HV71',t('saveFileNotice'));
 assert.equal(t('localStorage.getItem(CAREER_SAVE_KEY)===before'),true);
 t('applyCareerImport()');
 assert.match(t('saveFileNotice'),/Karriären är inläst/);
 assert.equal(t('careerRead(localStorage.getItem(PREVIOUS_CAREER_KEY)).managerClub'),'AIK');
 const reload=boot(t('localStorage.getItem(CAREER_SAVE_KEY)')).run;
 assert.equal(reload('state.managerClub'),'HV71');
 assert.equal(reload('JSON.stringify(state.live.broadcast)'),expected);
 const corrupt=JSON.parse(original);
 corrupt.hash+=1;
 await t(`readCareerFile({size:100,text:async()=>${JSON.stringify(JSON.stringify(corrupt))}})`);
 assert.equal(t('saveFilePreview'),null);
 assert.match(t('saveFileNotice'),/kontrollsumma/);
 assert.equal(t('careerRead(localStorage.getItem(CAREER_SAVE_KEY)).managerClub'),'HV71');
});

test('compressed spatial originals keep the match engine compatibility guard',()=>{
 const r=boot().run;
 r("globalThis.requestAnimationFrame=()=>0;globalThis.performance={now:()=>0};globalThis.HockeySpatialRelease={ordinaryCareer:true};startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();createMatch();deskNavigate('match');IceCareer.chooseEngine('spatial');startMatch();pauseMatch();globalThis.packed=careerPack(JSON.stringify(state))");
 assert.equal(r('state.live.icePilot.kind'),'domestic-release-v1');
 assert.equal(r('JSON.stringify(validateSaveText(packed).live.icePilot.snapshot)'),r('JSON.stringify(state.live.icePilot.snapshot)'));
 r('globalThis.HockeySpatialRelease={ordinaryCareer:false}');
 assert.throws(()=>r('validateSaveText(packed)'),/annan version av matchmotorn/);
});
