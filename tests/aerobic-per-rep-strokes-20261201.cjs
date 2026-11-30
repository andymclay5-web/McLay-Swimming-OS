'use strict';
// 1 Dec 2026 (Andy, Tue AM, Board text: "5×400 DEV" with "1 fr / 1 im / 1 #1 / 1 im / 1 fr" under it -- every swimmer
// showed one Freestyle time: "Should be more times showing up for the 400s free IM and #1"). Proves a stroke for each
// rep written under a zoned set is timed from that stroke's own T400 -- Fr, IM and the swimmer's #1 (Fly here) -- with
// the HR/SR guide for a stroke with no T400, and a plain one-stroke set unchanged.
const assert=require('node:assert/strict');
const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOSEngines?.Coordinator&&window.MSOS4?.boardEngine?.targetSummary,{timeout:30000});await p.waitForTimeout(800);
  const r=await p.evaluate(()=>{const M=window.MSOS4,E=window.MSOSEngines,B=M.boardEngine,o={date:'2026-12-01',dayPart:'AM',squads:['National'],course:'SCM'};
    const s=M.parser.parse('MAIN SET\n5x400 dev 10sr\n1 fr\n1 im\n1 #1\n1 im\n1 fr\n4x400 fr dev 10sr',o);M.store.putSession(M.state,s);
    M.state.trainingTestTypes=[{id:'tt-free',test_key:'t400_freestyle',name:'T400 Freestyle'},{id:'tt-im',test_key:'t400_im',name:'T400 IM'},{id:'tt-fly',test_key:'t400_butterfly',name:'T400 Butterfly'}];
    const mr={id:'mr',full_name:'Matt Test',squad:'National',active:true},ns={id:'ns',full_name:'No IM Test',squad:'National',active:true};M.state.athletes=[mr,ns];
    M.state.trainingTestResults=[{id:'t1',athlete_id:'mr',test_type_id:'tt-free',result_seconds:290,result_date:'2026-11-01',pool_course:'SCM'},{id:'t2',athlete_id:'mr',test_type_id:'tt-im',result_seconds:320,result_date:'2026-11-01',pool_course:'SCM'},{id:'t3',athlete_id:'mr',test_type_id:'tt-fly',result_seconds:330,result_date:'2026-11-01',pool_course:'SCM'},{id:'t4',athlete_id:'ns',test_type_id:'tt-free',result_seconds:300,result_date:'2026-11-01',pool_course:'SCM'}];
    M.state.resultsEventHistory=['mr','ns'].map((id,i)=>({athlete_id:id,athlete_name:id==='mr'?'Matt Test':'No IM Test',result_id:'x'+i,distance:200,stroke:'Butterfly',course:'SCM',result_time_seconds:125,result_date:'2026-10-01',meet_name:'m'}));M.state.settings.evidenceRevision=(M.state.settings.evidenceRevision||0)+1;
    const [mix,one]=s.blocks[0].items.filter(x=>x.kind==='set'),t=(a,it)=>E.Coordinator.prescription(s,it,a,M.state).target;
    const tm=t(mr,mix),tn=t(ns,mix),to=t(mr,one);return{mrRows:(tm.rows||[]).map(x=>[x.stroke,x.status]),mr:B.targetSummary(tm),ns:B.targetSummary(tn),one:[to.status,to.stroke]};});
  assert.deepEqual(r.mrRows,[['Freestyle','ok'],['IM','ok'],['Butterfly','ok'],['IM','ok'],['Freestyle','ok']],JSON.stringify(r));
  assert.match(r.mr,/Fr DEV \d/);assert.match(r.mr,/IM DEV \d/);assert.match(r.mr,/Fly DEV \d/);
  assert.match(r.ns,/Fr DEV \d/);assert.match(r.ns,/IM DEV HR/,'no IM T400: the HR/SR guide for that rep: '+r.ns);
  assert.deepEqual(r.one,['ok','Freestyle'],'a one-stroke set is unchanged');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('AEROBIC_PER_REP_STROKES_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
