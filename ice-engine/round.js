/* A compact adapter around the same 20 Hz engine used for the watched match. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./match'));else root.NewIceRound=factory(root.NewIce);})(globalThis,function(api){
'use strict';
const {Match,STEP,INJURY_PROFILES}=api;
function summarize(match){
 const result=match.result(),s=match.s;
 if(!result||!['league','playoff'].includes(result.mode)||result.winner===null)throw Error('Bakgrundsmatchen är inte avgjord');
 return {mode:result.mode,competition:result.competition??null,fixtureId:result.fixtureId,teamIds:result.teamIds,via:result.via,winner:result.winner,score:result.score,
  iceScore:result.iceScore,points:result.points,liveSeconds:result.liveSeconds,
  players:result.playerLines,injuries:result.injuries??[],teams:s.teams.map(t=>({...t.totals})),strengthTicks:result.strengthTicks};
}
// A match can have as many sudden-death periods as it takes. Bound work
// by physics ticks per request, not by the number of period transitions.
function advance(match,budget=410000){
 if(!Number.isInteger(budget)||budget<1||budget>410000)throw RangeError('Ogiltig gräns för snabbsimulering');
 const until=match.s.tick+budget;
 while(match.s.phase!=='finished'&&match.s.tick<until){
  if(match.s.phase==='intermission'&&!match.startPeriod())break;
  const before=match.s.tick;
  match.step(Math.min(60000,until-before));
  if(match.s.tick===before)break;
 }
 return match.s.phase==='finished';
}
function runner(fixture){
 const m=new Match(fixture);let ticks=0;
 return {
  slice(limit=1200){
   if(m.s.phase==='intermission')m.startPeriod();
   const before=m.s.tick;m.step(limit);ticks+=m.s.tick-before;
   if(ticks>410000)throw Error('Bakgrundsmatchen väntar fortfarande på avgörande');
   return m.s.phase==='finished'?summarize(m):null;
  }
 };
}
function simulate(fixture){
 const job=runner(fixture);let result;
 while(!(result=job.slice(48000))){}return result;
}
function validateInjuries(rows,players){
 if(!Array.isArray(rows)||rows.length>players.reduce((n,x)=>n+x.length,0))throw Error('Ogiltig skadelogg');
 const seen=new Set();
 for(const event of rows){
  const p=event&&Object.hasOwn(INJURY_PROFILES,event.profile)?INJURY_PROFILES[event.profile]:null;
  const key=event?.side+':'+event?.playerId;
  if(!p||![0,1].includes(event.side)||!players[event.side].some(x=>x.id===event.playerId)||seen.has(key)||
     !Number.isInteger(event.days)||event.days<p[0]||event.days>p[1]||!Number.isInteger(event.period)||event.period<1||
     !Number.isFinite(event.time)||event.time<0)throw Error('Fel spelare eller varaktighet i skadeloggen');
  seen.add(key);
 }
 return rows;
}
function validate(result,fixture){
 if(!result||!['league','playoff'].includes(fixture.mode)||result.mode!==fixture.mode||(result.competition??null)!==(fixture.competition??null)||result.fixtureId!==fixture.fixtureId||result.teamIds?.length!==2||
    !result.teamIds.every((id,i)=>id===fixture.teams[i].id)||!['SO','OT','REG'].includes(result.via)||![0,1].includes(result.winner)||
    result.score?.length!==2||!result.score.every(n=>Number.isInteger(n)&&n>=0)||
    result.score[result.winner]<=result.score[1-result.winner]||result.iceScore?.length!==2||
    !result.iceScore.every((g,i)=>Number.isInteger(g)&&g>=0&&g+(i===result.winner&&result.via==='SO'?1:0)===result.score[i])||
    (fixture.mode==='playoff'?(result.points!==null||result.via==='SO'):
      (result.points?.length!==2||!result.points.every((n,i)=>n===(i===result.winner?(result.via==='REG'?3:2):(result.via==='REG'?0:1)))))||
    !Number.isFinite(result.liveSeconds)||result.liveSeconds<fixture.periodSeconds*3-STEP||
    result.players?.length!==2||result.teams?.length!==2)throw Error('Bakgrundsresultatet stämmer inte med matchen');
 for(const [side,team] of fixture.teams.entries()){
  const mapped=new Map([...team.lines.flat(),...(team.extras||[]),team.goalie,...(team.backupGoalie?[team.backupGoalie]:[])]
   .map(p=>[p.id,p.medicalSeconds==null?null:Math.floor(p.medicalSeconds/STEP+1e-8)]));
  const rows=result.players[side];
  if(!Array.isArray(rows)||rows.length!==mapped.size||new Set(rows.map(p=>p.id)).size!==rows.length||
     rows.some(p=>!mapped.has(p.id)||(p.limitTicks??null)!==mapped.get(p.id)||['iceTicks','ppTicks','pkTicks','goals','assists','shots','saves','goalsAgainst','penaltyMinutes'].some(k=>!Number.isInteger(p[k])||p[k]<0)||
      (p.limitTicks!=null&&(!Number.isInteger(p.limitTicks)||p.iceTicks>p.limitTicks))||p.ppTicks+p.pkTicks>p.iceTicks||p.iceTicks*STEP>result.liveSeconds+STEP))throw Error('Bakgrundsstatistiken innehåller en ogiltig spelarrad');
  const sum=k=>rows.reduce((n,p)=>n+p[k],0);
  const t=result.teams[side],opp=result.teams[1-side];
  if(sum('goals')!==result.iceScore[side]||t.goals!==result.iceScore[side]||sum('shots')!==t.shots||sum('saves')!==t.saves||t.shots!==t.goals+opp.saves)throw Error('Skott, mål eller räddningar stämmer inte i bakgrundsmatchen');
 }
 validateInjuries(result.injuries??[],result.players);
 return result;
}
return {advance,runner,simulate,validate,validateInjuries,summarize};
});
