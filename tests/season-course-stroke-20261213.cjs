'use strict';
// 13 Dec 2026 (Andy, on William Callow's holiday PDF -- #1 was Freestyle on SC days and Butterfly on the LC day: "he should have
// number 1 stroke selection logic in place in the app, IM swimmers have specific rules"). Proves #1 stroke selection takes the
// swimmer's event from the course of their season-plan target meet, so an IM swimmer training for LC Nationals gets the IM
// rules on short-course days too; with no season plan it is today's course, as before.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.performanceEngine?.seasonCourse,{timeout:30000});await p.waitForTimeout(600);
  const r=await p.evaluate(()=>{const M=window.MSOS4,P=M.performanceEngine;const a={id:'im-test',full_name:'Ian Medley',squad:'National',active:true,sex:'M',date_of_birth:'2011-06-01'};M.state.athletes=[a];
    const row=(course,distance,stroke,sec)=>({organisation_id:'o',athlete_id:'im-test',full_name:'Ian Medley',squad:'National',sex:'M',course,distance,stroke,pb_time:'',pb_seconds:sec,pb_date:'2026-07-30',meet_name:'Test meet'});
    M.cloud.applyEvidence({tables:{results_pb_board:[row('SCM',400,'Freestyle',251.43),row('SCM',400,'IM',285.0),row('LCM',400,'IM',287.14),row('LCM',400,'Freestyle',261.22)]}});
    const ses=c=>({id:'s'+c,identity:{date:'2026-12-29',course:c,squads:['National']},blocks:[]});
    const pick=c=>{const x=P.selectStrokeForContext(a,{},M.state,ses(c));return{ev:x?.bestEvent?`${x.bestEvent.distance} ${x.bestEvent.stroke} ${x.bestEvent.course||''}`.trim():'',im:/^IM balance/.test(x?.source||'')};};
    const noPlan={sc:pick('SCM'),lc:pick('LCM')};
    M.state.seasonPlans=[{id:'sp',squads:['National','Development'],start_date:'2026-10-11',end_date:'2027-04-11',meets:[{date:'2027-04-11',name:'LC Nationals',course:'LCM'}]}];
    M.state.settings.storageRevision=(M.state.settings.storageRevision||0)+1;M.state.settings.evidenceRevision=(M.state.settings.evidenceRevision||0)+1;
    const plan={sc:pick('SCM'),lc:pick('LCM'),course:P.seasonCourse(a,M.state,'2026-12-29')};
    return{noPlan,plan};});
  assert.equal(r.noPlan.sc.im,false,'no plan: SC day goes by the SC event, as before');
  assert.equal(r.noPlan.lc.im,true,'no plan: LC day goes by the LC IM event');
  assert.equal(r.plan.course,'LCM');
  assert.equal(r.plan.sc.im,true,'LC season: the IM rules on a short-course day too');
  assert.match(r.plan.sc.ev,/400 IM/);
  assert.equal(r.plan.lc.im,true);
  assert.deepEqual(errors,[]);
  console.log('SEASON_COURSE_STROKE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
