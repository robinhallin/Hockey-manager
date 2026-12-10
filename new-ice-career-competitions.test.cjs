'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {boot}=require('./scripts/career-test-fixture.cjs');
const {Match,STEP}=require('./ice-engine/match');
const {makeFixture}=require('./ice-engine/season');
const Round=require('./ice-engine/round');
const clubs=require('./ice-engine/demo-rosters');
const pilot="globalThis.window={location:{hostname:'127.0.0.1',protocol:'http:',search:'?icePilot=1'}};globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};";
const key='hm-ice-pilot-v1:hockey_manager_alpha02';
const config=(best=3)=>`startCareerWithClub('HV71');state.round=53;state.season.phase='playoffs';state.season.stage='${best===7?'quarter':'playin'}';
 state.season.standings=regularTable().filter(t=>!['HV71','Björklöven','Brynäs IF','Skellefteå AIK'].includes(t.name));
 state.season.series=[
  {id:'run-hv-${best}',league:'SHL',stage:'${best===7?'quarter':'playin'}',high:'HV71',low:'Björklöven',bestOf:${best},games:[],winsHigh:0,winsLow:0,winner:null},
  {id:'run-other-${best}',league:'SHL',stage:'${best===7?'quarter':'playin'}',high:'Brynäs IF',low:'Skellefteå AIK',bestOf:3,games:[],winsHigh:0,winsLow:0,winner:null}];
 for(const series of state.season.series)for(let i=0;i<series.bestOf-1;i++){
  const g={home:series.high,away:series.low,played:false,seriesId:series.id};
  if(!recordSeriesGame(g,i%2?0:1,i%2?1:0))throw Error('test setup');
 }
 schedulePlayoffDay();ensureCalendar();state.calendar.date=calendarTarget();createMatch();deskNavigate('match');
 `;
const friendlySetup=`startCareerWithClub('HV71');useHistoricalCalendarFixture();calendarInitialPreseason();
 for(const f of [...state.calendar.friendlies])calendarCancelFriendly(f.id);
 calendarBookFriendly('AIK',calAdd(state.calendar.date,2));globalThis.f=state.calendar.friendlies.at(-1);
 state.calendar.date=f.date;calendarPlayFriendly(f.id,true);`;
const shorten=r=>r("const p=state.live.icePilot;p.snapshot.periodTicks=400;p.snapshot.regulationTicks=400;p.snapshot.overtimeTicks=p.mode==='playoff'?12000:200;for(const x of p.roundPlan)x.fixture.periodSeconds=20,x.fixture.overtimeSeconds=600;");
const values=r=>r("JSON.stringify(state.teams.map(t=>[t.name,t.gp,t.pts,t.gf,t.ga]))");
for(const best of [3,7])test(`native best of ${best} clinches and advances without regular points or a background fallback`,()=>{
 const app=boot(),r=app.run;r(config(best));r(pilot);
 const table=values(r);
 assert.equal(r("IceCareer.makeDraft()"),true);
 assert.equal(r("state.live.icePilot.mode"),'playoff');
 assert.equal(r("state.live.icePilot.roundPlan.length"),1);
 shorten(r);
 assert.equal(r("IceCareer.fast()"),true,r("IceCareer.view()"));
 assert.equal(values(r),table);
 assert.equal(r("state.season.series[0].winner!=null && state.season.series[1].winner!=null"),true);
 assert.equal(r("state.season.series[0].games.length"),best);
 assert.equal(r("state.season.stage"),best===7?'semi':'quarter');
 assert.equal(r("state.round"),54);
 assert.equal(r("state.schedule.filter(g=>g.seriesId&&g.round===53&&g.iceEngine==='new-spatial'&&g.statsRecorded).length"),2);
 assert.equal(r("state.leagueStatistics.recorded.playoffs.SHL"),2);
 assert.equal(r("state.leagueStatistics.recorded.regular.SHL"),0);
 assert.equal(r("analysisLiveReport().stage"),best===7?'Kvartsfinal':'Åttondelsfinal');
 assert.equal(r("state.live.icePilot.snapshot.result.points"),null);
 assert.equal(r("state.live.icePilot.snapshot.result.shootout"),null);
 assert.equal(r("IceCareer.fast()"),false);
 const restored=boot(app.storage.extra[key]);assert.equal(restored.run("Boolean(careerLoadIssue&&!state.live)"),true,'normal load of experimental data fails closed');
});
test('a traditional friendly saves development and a match report but never points or statistical totals',()=>{
 const app=boot(),r=app.run;r(friendlySetup);r(pilot);
 const before=values(r);
 const totals=r("JSON.stringify(managerRoster().map(p=>[p.id,p.games||0,p.goals||0,p.assists||0,p.shots||0,p.pim||0,p.saves||0,p.goalsAgainst||0]))");
 const round=r("state.round");
 assert.equal(r("IceCareer.makeDraft()"),true);assert.equal(r("state.live.icePilot.mode"),'friendly');
 assert.equal(r("state.live.icePilot.roundPlan.length"),0);
 shorten(r);assert.equal(r("IceCareer.fast()"),true);
 assert.equal(values(r),before);assert.equal(r("state.round"),round);
 assert.equal(r("JSON.stringify(managerRoster().map(p=>[p.id,p.games||0,p.goals||0,p.assists||0,p.shots||0,p.pim||0,p.saves||0,p.goalsAgainst||0]))"),totals);
 assert.equal(r("state.live.leagueBox.saved"),false);
 assert.equal(r("state.leagueStatistics.recorded.regular.SHL+state.leagueStatistics.recorded.playoffs.SHL"),0);
 assert.equal(r("analysisLiveReport().friendly && state.calendar.active===null"),true);
 assert.equal(r("f.played && f.own===state.live.hv && f.against===state.live.opp && f.iceEngine==='new-spatial'"),true);
 assert.equal(r("IceCareer.fast()"),false);
});
test('existing friendly decider has 3 on 3, then shootout, without awarding league points',()=>{
 const home=clubs[0],away=clubs[1],fixture=makeFixture({mode:'friendly',id:'reg-friend',home,away,periodSeconds:7});
 const m=new Match(fixture);
 for(let i=0;i<3;i++){m.closePeriod();m.startPeriod();}
 assert.equal(m.s.period,4);assert.equal(m.s.periodTicks,300/STEP);
 assert.equal(m.skaters(0).length,3);assert.equal(m.skaters(1).length,3);
 m.closePeriod();m.startPeriod();assert.equal(m.s.phase,'shootout');
 while(!m.result())m.step(900);
 assert.equal(m.result().via,'SO');assert.equal(m.result().points,null);
 assert.equal(m.result().iceScore.reduce((n,x)=>n+x,0),0);
});
test('background playoffs cannot produce shootouts or league points',()=>{
 const fixture=makeFixture({mode:'playoff',id:'playoff-batch',home:clubs[0],away:clubs[1],periodSeconds:10,overtimeSeconds:10});
 const r=Round.simulate(fixture);
 assert.equal(Round.validate(r,fixture).points,null);
 assert.ok(['REG','OT'].includes(r.via));
 assert.throws(()=>Round.validate({...r,via:'SO'},fixture));
});
test('aggregate Swiss series remain on the existing dedicated competition adapter',()=>{
 const app=boot(),r=app.run;r(config(3));r(pilot);
 r("state.season.series[0].aggregate=true;");
 assert.equal(r("IceCareer.canDraft(state.live)"),false);
 assert.equal(r("IceCareer.makeDraft()"),false);
 assert.equal(r("Boolean(studioEngine()&&!state.live.icePilot)"),true);
});
test('assistant-managed training match uses the same local pilot without awarding career goals',()=>{
 const app=boot(undefined,{production:true}),r=app.run;r(pilot);
 r("startCareerWithClub('HV71');preseasonSettings('assistant','rotation');globalThis.f=state.calendar.friendlies[0];state.calendar.date=f.date;calendarPlayFriendly(f.id);");
 assert.equal(r("state.live.icePilot.mode"),'friendly');
 assert.equal(r("state.live.delegatedFriendly"),true);
 r("for(let i=0;i<80&&!state.live.finished;i++)preseasonRunChunk();");
 assert.equal(r("Boolean(state.live.finished&&state.live.icePilot.applied&&preseasonPlan().matches.some(x=>x.id===f.id))"),true);
 assert.equal(r("team('HV71').gp+team('HV71').pts"),0);
 assert.equal(r("managerRoster().reduce((n,p)=>n+(p.goals||0),0)"),0);
});
test('a HockeyAllsvenskan knockout takes the same native best-of route',()=>{
 const app=boot(),r=app.run;
 let stage=config(3);
 for(const [a,b] of Object.entries({'HV71':'AIK','Björklöven':'Almtuna IS','Brynäs IF':'BIK Karlskoga','Skellefteå AIK':'Mora IK',SHL:'HA'}))stage=stage.split(a).join(b);
 r(stage);r(pilot);const before=values(r);
 assert.equal(r("leagueOf()"),'HA');assert.equal(r("IceCareer.makeDraft()"),true);
 shorten(r);assert.equal(r("IceCareer.fast()"),true);
 assert.equal(r("state.leagueStatistics.recorded.playoffs.HA"),2);
 assert.equal(r("state.leagueStatistics.recorded.regular.HA"),0);
 assert.equal(values(r),before);
});
test('native domestic cups advance both brackets and settle SHL play-out in the same simulated matchday',()=>{
 const app=boot(),r=app.run;
 r(`startCareerWithClub('HV71');state.round=53;state.season.phase='playoffs';
 for(const league of ['SHL','HA']){
  const rows=state.teams.filter(t=>leagueOf(t.name)===league);
  const own=rows.findIndex(t=>t.name==='HV71');
  if(own>=0)rows.splice(6,0,rows.splice(own,1)[0]);
  rows.forEach((t,i)=>t.pts=100-i*3);
 }
 leagueStartPlayoffs();state.schedule=state.schedule.filter(g=>!g.seriesId);
 for(const s of state.season.series)
  for(let i=0;i<s.bestOf-1;i++){
   const played={home:s.high,away:s.low,played:false,seriesId:s.id};
   if(!recordSeriesGame(played,i%2?0:1,i%2?1:0))throw Error('playoff setup');
  }
 schedulePlayoffDay();ensureCalendar();
 state.calendar.date=calendarTarget();createMatch();deskNavigate('match');
 `);r(pilot);
 const table=values(r);
 assert.equal(r("IceCareer.makeDraft()"),true);
 assert.equal(r("state.live.icePilot.roundPlan.length"),4);
 shorten(r);assert.equal(r("IceCareer.fast()"),true,r("IceCareer.view()"));
 assert.equal(values(r),table);
 assert.equal(r("state.world.cups.SHL.stage"),'quarter');
 assert.equal(r("state.world.cups.HA.stage"),'quarter');
 assert.equal(r("Boolean(state.season.series.find(s=>s.stage==='playout').winner)"),true);
 assert.equal(r("state.schedule.filter(g=>g.seriesId&&g.round===53&&g.iceEngine==='new-spatial'&&g.statsRecorded).length"),5);
});
test('a rest day in the domestic playoffs uses the same engine, rolls back a failed save and commits exactly once',()=>{
 const app=boot(),r=app.run;r(config(3));r(pilot);
 r(`state.live=null;state.season.series.shift();
 state.schedule=state.schedule.filter(g=>g.seriesId==='run-other-3'||!g.seriesId);
 state.icePilotCareer='hm-ice-pilot-v1';state.calendar.date=calendarTarget();
 const originalFixture=NewIceSeason.makeFixture;
 NewIceSeason.makeFixture=options=>originalFixture({...options,periodSeconds:15,overtimeSeconds:300});
 const safeSetItem=localStorage.setItem;localStorage.setItem=()=>{throw Error('test quota');};`);
 const table=values(r);
 assert.equal(r("IceCareer.playoffDayEnabled()"),true);
 assert.equal(r("finishPlayoffDay()"),false);
 assert.equal(r("state.round"),53);assert.equal(r("state.leagueStatistics.recorded.playoffs.SHL"),0);
 assert.equal(r("state.schedule.find(g=>g.seriesId==='run-other-3').played"),false);
 assert.match(r("state.calendar.notice"),/Resultaten sparades inte/);
 r("localStorage.setItem=safeSetItem;");
 assert.equal(r("finishPlayoffDay()"),true);
 assert.equal(r("state.round"),54);
 assert.equal(r("state.leagueStatistics.recorded.playoffs.SHL"),1);
 assert.equal(r("Boolean(state.schedule.find(g=>g.seriesId==='run-other-3'&&g.round===53&&g.iceEngine==='new-spatial'&&g.statsRecorded))"),true);
 assert.equal(values(r),table);
 assert.equal(r("Boolean(state.icePilotPlayoffDay)"),false);
 assert.ok(app.storage.extra[key]);
});

test('watched playback at different frame cadences has the same clock, goals and shot log as fast mode',()=>{
 const app=boot(),r=app.run;r(friendlySetup);r(pilot);
 Object.assign(app.get('#hm-spatial-atmosphere'),{dataset:{},querySelector:()=>null});
 assert.equal(r("IceCareer.makeDraft()"),true);shorten(r);
 const initial=r("JSON.stringify(state.live.icePilot.snapshot)");
 const playSnapshot=(pace,interval)=>{
  r(`state.live.icePilot={...state.live.icePilot,snapshot:JSON.parse(${JSON.stringify(initial)})};state.live.running=false;
    globalThis.wall=0;globalThis.nextFrame=null;
    requestAnimationFrame=fn=>{nextFrame=fn;return 1};cancelAnimationFrame=()=>{nextFrame=null};performance.now=()=>wall;`);
  assert.equal(r(`IceCareer.setPace(${pace})`),true);
  assert.match(r('IceCareer.view()'),new RegExp('value="'+pace+'" selected'));
  assert.equal(r('IceCareer.setPace(999)'),false);
  // Compare before career commit by using the existing period pause boundary.
  assert.equal(r('IceCareer.play()'),true);
  const out=r(`(()=>{const s=state.live.icePilot.snapshot;let n=0;
    while(state.live.running&&s.phase!=='intermission'&&n++<16000){
      const f=nextFrame;nextFrame=null;wall+=${interval};if(!f)throw Error('missing animation frame');f(wall);
    }
    const before=[s.tick,s.elapsed,s.liveTicks,s.eventSeq];if(nextFrame)nextFrame(wall+5000);
    if(before.join()!==[s.tick,s.elapsed,s.liveTicks,s.eventSeq].join())throw Error('clock moved while paused');
    return JSON.stringify({phase:s.phase,tick:s.tick,elapsed:s.elapsed,liveTicks:s.liveTicks,rng:s.rng,shots:s.shotLog,teams:s.teams.map(t=>t.totals),timeline:s.timeline});
  })()`);
  return JSON.parse(out);
 };
 const direct=Match.restore(JSON.parse(initial));direct.step(12000);
 const s=direct.s;
 assert.equal(s.phase,'intermission');
 const expected={phase:s.phase,tick:s.tick,elapsed:s.elapsed,liveTicks:s.liveTicks,rng:s.rng,shots:s.shotLog,teams:s.teams.map(t=>t.totals),timeline:s.timeline};
 const watched=playSnapshot(.5,1000/60);
 assert.deepEqual(watched,expected);
 assert.deepEqual(playSnapshot(16,90),expected);
 assert.deepEqual(playSnapshot(32,1000/144),expected);
 assert.equal(r('IceCareer.fast()'),true);
 const finished=Match.restore(JSON.parse(initial));assert.equal(Round.advance(finished),true);
 assert.deepEqual(JSON.parse(r('JSON.stringify(state.live.icePilot.snapshot.result)')),finished.result());
});
