'use strict';
// Never point this smoke test at an installed app or an ordinary career.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {_electron:electron}=require('playwright');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'hm-ice-electron-'));
const root=__dirname,out=path.join(root,'test-results');
fs.mkdirSync(out,{recursive:true});
const stage=spawnSync(process.execPath,[path.join(root,'stage.cjs')],{cwd:root,stdio:'inherit'});
if(stage.error||stage.status!==0)throw stage.error??Error('Stage failed');
let app;
async function close(){
 if(!app)return;
 const closed=app.waitForEvent('close',{timeout:30000});
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].close());
 await closed;app=null;
}
async function launch(pilot){
 app=await electron.launch({executablePath:require('electron'),args:[root],env:{...process.env,HM_TEST_USER_DATA:profile,HM_TEST_ICE_PILOT:pilot?'1':'0'},timeout:60000});
 const page=await app.firstWindow();page.setDefaultTimeout(45000);
 await page.waitForFunction(()=>typeof state!=='undefined'&&!!window.hockeyDesktop);
 assert.equal(await page.evaluate(()=>IceCareer.enabled()),pilot);
 return page;
}
const launchCareer=()=>{startCareerWithClub('HV71');for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
 state.calendar.date=calendarLaunchDate();launchSeason();state.calendar.date=calendarTarget();createMatch();deskNavigate('match');};
(async()=>{
 try{
  let page=await launch(false);
  await page.evaluate(launchCareer);
  await page.evaluate(()=>{startMatch();for(let i=0;i<60;i++)studioStep();pauseMatch();save();});
  assert.equal(await page.locator('#ice-pilot-activate').count(),0);
  await close();
  const classic=path.join(profile,'saves','career.json');
  const original=fs.readFileSync(classic,'utf8');
  page=await launch(true);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  assert.equal(await page.evaluate(()=>state.careerStarted),false);
  await page.evaluate(launchCareer);
  await page.locator('#ice-pilot-activate').click();
  await page.locator('#ice-pilot-score').waitFor();
  // First reload after a recorded pause; Windows uses an independent file.
  await page.locator('#ice-pilot-speed').selectOption('32');
  await page.locator('#ice-pilot-play').click();
  await page.waitForFunction(()=>state.live.icePilot.snapshot.liveTicks>120);
  await page.locator('#ice-pilot-play').click();
  const checkpoint=await page.evaluate(()=>state.live.icePilot.snapshot.liveTicks);
  await page.reload();await page.locator('.career-resume').click();
  await page.evaluate(()=>deskNavigate('match'));
  assert.equal(await page.evaluate(()=>state.live.icePilot.snapshot.liveTicks),checkpoint);
  await page.locator('#ice-pilot-fast').click();
  await page.waitForFunction(()=>state.live.finished,{},{timeout:120000});
  const result=await page.evaluate(()=>({
   score:[state.live.hv,state.live.opp],applied:state.live.icePilot.applied,
   games:state.schedule.filter(g=>g.round===1&&g.statsRecorded&&g.iceEngine==='new-spatial').length,
   points:state.teams.reduce((n,t)=>n+t.pts,0),
   reports:state.analysis.matches.filter(x=>x.id===state.live.analysis.id).length,
  }));
  assert.ok(result.applied);assert.equal(result.games,14);assert.equal(result.points,42);assert.equal(result.reports,1);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:path.join(out,'ice-engine-electron.png')});
  await close();
  assert.ok(fs.existsSync(path.join(profile,'Ice Engine Playtest','saves','career.json')));
  assert.equal(fs.readFileSync(classic,'utf8'),original);
  console.log('Offline Electron: new engine, pause/reload, 14 matches, one result, untouched ordinary save.',result);
 }finally{if(app)await app.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
