'use strict';
// 13 Dec 2026 (Andy: "why is it showing SC PBs ... we're training for LC nationals, that should be there from a cue from the
// season plan"). Proves the programme's events/PBs follow the course of the swimmer's season-plan target meet; short course
// when no plan covers them, and when they have no PBs in the plan's course yet.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.seasonCourse,{timeout:30000});await p.waitForTimeout(600);
  const r=await p.evaluate(()=>{const M=window.MSOS4,P=M.sessionPrint;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});
    const plus=d=>new Date(Date.parse(`${today}T12:00:00Z`)+d*864e5).toISOString().slice(0,10);
    M.state.athletes=[{id:'sc1',full_name:'Sam Course',squad:'National',active:true},{id:'sc2',full_name:'Jo Junior',squad:'Junior',active:true},{id:'sc3',full_name:'Lee New',squad:'National',active:true}];
    M.state.captures=[];
    M.state.seasonPlans=[{id:'sp1',name:'Summer',squads:['National','Development'],start_date:plus(-60),end_date:plus(120),meets:[{date:plus(-20),name:'Early SC meet',course:'SCM'},{date:plus(120),name:'LC Nationals',course:'LCM'}]}];
    const B=M.swimmerTrainingBG,prev=B.viewFor;let calls=[];
    B.viewFor=(a,o)=>{calls.push(o?.course||'');const c=o?.course||'SCM';const lc=a.id==='sc3'?[]:[{event:'200 Freestyle',course:'LCM',pbSeconds:122.8,points:600},{event:'100 Freestyle',course:'LCM',pbSeconds:56.7,points:580}];
      return{performanceLinks:c==='LCM'?lc:[{event:'400 Freestyle',course:'SCM',pbSeconds:254.0,points:640}]};};
    const out={c1:P.seasonCourse(M.state.athletes[0]),c2:P.seasonCourse(M.state.athletes[1]),
      e1:P.swimmerFocus(M.state.athletes[0]).events.map(e=>`${e.event} ${e.course}`),e2:P.swimmerFocus(M.state.athletes[1]).events.map(e=>`${e.event} ${e.course}`),e3:P.swimmerFocus(M.state.athletes[2]).events.map(e=>`${e.event} ${e.course}`)};
    B.viewFor=prev;return out;});
  assert.equal(r.c1,'LCM','the next target meet in the plan is long course');
  assert.equal(r.c2,'','no plan covers the Junior squad');
  assert.deepEqual(r.e1,['200 Freestyle LCM','100 Freestyle LCM'],'LC PBs for the LC season');
  assert.deepEqual(r.e2,['400 Freestyle SCM'],'no plan: short course as before');
  assert.deepEqual(r.e3,['400 Freestyle SCM'],'no LC PBs yet: short course rather than nothing');
  assert.deepEqual(errors,[]);
  console.log('PACK_SEASON_COURSE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
