'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {Match,STEP,phaseRolesOf}=require('./ice-engine/match');
const {boot}=require('./scripts/career-test-fixture.cjs');
const q=(app,code)=>JSON.parse(app.run('JSON.stringify('+code+')'));
test('one slot retains three independent orders across save, reload and squad changes',()=>{
 const app=boot(),r=app.run;
 r("startCareerWithClub('HV71');deskNavigate('tactics');tacticsTab('phase');tacticsPhaseSet('support');tacticsPhaseSelect('phase','loss');tacticsPhaseSet('cover');tacticsPhaseSelect('phase','defend');tacticsPhaseSet('press')");
 const expected={puck:'support',loss:'cover',defend:'press'};
 assert.deepEqual(q(app,'state.tacticsPhaseRoles.forwards[1]'),expected);
 r("tacticsPhaseSet('garbage');tacticsPhaseSelect('line',8)");
 assert.deepEqual(q(app,'state.tacticsPhaseRoles.forwards[1]'),expected);
 assert.equal(r("tacticsPhaseUI.line"),0);
 r("tacticsUndo()");
 assert.deepEqual(q(app,'state.tacticsPhaseRoles.forwards[1]'),{puck:'support',loss:'cover'});
 r("tacticsPhaseSet('press');save()");
 const copy=boot(app.storage.value);
 assert.deepEqual(q(copy,'state.tacticsPhaseRoles.forwards[1]'),expected);
 assert.equal(r("tacticsPhaseBoard().includes('Utan puck')"),true);
 r("state.calendar.date=calendarTarget();createMatch();state.page='match';globalThis.window={location:{hostname:'127.0.0.1',protocol:'http:',search:'?icePilot=1'}};globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};");
 assert.equal(r('IceCareer.makeDraft()'),true);
 assert.deepEqual(q(app,'state.live.icePilot.snapshot.teams[state.live.icePilot.ownSide].players.find(p=>p.id.endsWith(":"+state.lines.forwards[1])).phaseRoles'),expected);
 r("tacticsPhaseSet('cover')");
 assert.deepEqual(q(app,'state.tacticsPhaseRoles.forwards[1]'),expected,'no silent changes to an already prepared match');
});
function game(withPhase=true){
 const m=new Match({taskVersion:1,seed:77,periodSeconds:70});
 const [center,left]=m.skaters(0),foe=m.skaters(1)[0];
 if(withPhase)m.player(center).phaseRoles={puck:'support',loss:'cover',defend:'press'};
 Object.assign(m.s,{phase:'ice',liveTicks:100});
 Object.assign(center,{x:28,y:11});
 Object.assign(left,{x:27,y:6});
 Object.assign(foe,{x:28.5,y:11.2});
 Object.assign(m.s.puck,{x:27,y:6});
 m.recordControl(left,'faceoff');
 return {m,center,foe};
}
function destination(m,actor){
 const drive=m.drive;let target;
 m.drive=(a,point,...r)=>{if(a.id===actor.id)target=point;return drive.call(m,a,point,...r);};
 m.move();m.drive=drive;return target;
}
test('phase roles alter actual even-strength movement and age out; old and PP sequences keep baseline',()=>{
 assert.deepEqual(phaseRolesOf({puck:'support',loss:'net',defend:'press',garbage:'cover'}),{puck:'support',defend:'press'});
 const a=game(),b=game(false),aFirst=destination(a.m,a.center),bFirst=destination(b.m,b.center);
 assert.ok(aFirst.x<bFirst.x-2,'the center offers a deeper outlet');
 for(const {m,foe} of [a,b]){Object.assign(m.s.puck,{x:foe.x,y:foe.y});m.recordControl(foe,'steal');}
 assert.equal(a.m.team(0).phaseLossTick,100);assert.equal(b.m.team(0).phaseLossTick,undefined);
 const defended=destination(a.m,a.center),defaultTarget=destination(b.m,b.center);
 assert.ok(defended.x<defaultTarget.x,'the center drops inside, rather than chasing the puck');
 assert.ok(Math.abs(defended.y-15)<Math.abs(defaultTarget.y-15));
 assert.equal(a.m.player(a.center).phaseUse['loss:cover'],1);
 assert.equal(a.m.player(a.center).phaseUse['puck:support'],1);
 const clock=a.m.s.liveTicks;
 assert.equal(a.m.setPhaseRole(1,a.center.id,'loss','press'),false,'cannot edit the opposing player');
 assert.equal(a.m.setPhaseRole(0,a.center.id,'defend','press'),false,'same order is not re-sent');
 assert.equal(a.m.setPhaseRole(0,a.center.id,'puck','width'),true);
 assert.equal(a.m.s.liveTicks,clock);
 assert.equal(a.m.s.timeline.at(-1).type,'phase-order');
 const reloaded=Match.restore(a.m.save());a.m.step(2);reloaded.step(2);assert.deepEqual(a.m.save(),reloaded.save());
 a.m.s.liveTicks=100+Math.round(3/STEP);
 const resumed=destination(a.m,a.center);assert.ok(resumed.x>defended.x,'ordinary defense resumes at three seconds');
 a.m.recordControl(a.foe,'faceoff');assert.equal(a.m.team(0).phaseLossTick,undefined);
 const c=game(),d=game(false);
 for(const {m} of [c,d]){const n=m.skaters(1)[1];m.s.actors=m.s.actors.filter(a=>a.id!==n.id);}
 assert.deepEqual(destination(c.m,c.center),destination(d.m,d.center),'phase roles do not modify powerplay geometry');
});
test('a live phase edit is attributed in the completed native match report',()=>{
 const app=boot(),r=app.run;
 r("startCareerWithClub('HV71');state.calendar.date=calendarTarget();createMatch();state.page='match';globalThis.window={location:{hostname:'127.0.0.1',protocol:'http:',search:'?icePilot=1'}};globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};globalThis.performance={now:()=>0};");
 assert.equal(r('IceCareer.makeDraft()'),true);
 assert.equal(r('IceCareer.phaseBoard()'),true);
 assert.equal(r("IceCareer.phaseOrder('width',state.live.icePilot.snapshot.actors.find(a=>a.side===state.live.icePilot.ownSide&&a.role==='C').id,'puck')"),true);
 r('for(const rec of state.live.icePilot.roundPlan){rec.fixture.periodSeconds=45;rec.fixture.overtimeSeconds=10;}');
 assert.equal(r('IceCareer.fast()'),true);
 assert.equal(r('state.live.finished'),true);
 assert.ok(r("state.live.analysis.phaseRoleUse?.some(x=>x.phase==='puck'&&x.role==='width'&&x.seconds>0)"));
 assert.ok(r("state.live.analysis.events.some(x=>x.type==='strategy'&&x.text.includes('Håll bredd'))"));
 assert.ok(r("tacticsPhaseReport(state.live.analysis).includes('Spelfaser på isen')"));
});
