'use strict';
// 1 Dec 2026 (Andy: "Why's this session off brief" -- Tue AM National + Development, brief "Aerobic + Anaerobic
// Capacity · #1 stroke"; speed in the pre-set "20x50 #1" with "1 15-20 max / 1 drill / 1 mid 20 max / 1 drill / 1 last
// 15-20 max" under it, aerobic capacity in the main set "5x400 dev"). Proves:
//  - a rep pattern under a set is dosed rep by rep: 12 max reps x 20 m = 240 m top-end speed, 8 drill reps as skill;
//  - a combination day is checked on the working sets (not warm-up / warm-down), top-end speed counting at 5%:
//    this session is on brief; the same session with the max parts taken out is still off brief (no speed).
const assert=require('node:assert/strict');
const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const TUE='WARM-UP\n600 Fr\n6x100 IM\n3x200 (100 fr- 100 #1)\n\nPRE-SET\n20x50 #1 @ 1:20\n1 15-20 max\n1 drill\n1 mid 20 max\n1 drill\n1 last 15-20 max\n\nMAIN SET\n5x400 dev 10sr\n1 fr\n1 im\n1 #1';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionMethodology?.planTargetCheck,{timeout:30000});
  const r=await p.evaluate(src=>{const M=window.MSOS4,D=M.dosageEngine,SM=M.sessionMethodology,o={date:'2026-12-01',dayPart:'AM',squads:['National','Development']},brief={source:'plan',system:'Aerobic + Anaerobic Capacity',sessionFocus:'Aerobic + Anaerobic Capacity'};
    const s=M.parser.parse(src,o),d=D.session(s,M.state,{delivered:false}),noMax=M.parser.parse(src.replace(/ max/g,''),o);
    return{speed:d.systems['Speed / Max'].metres,skill:d.systems['Skill / Technical'].metres,total:d.rawMetres,on:SM.planTargetCheck(s,M.state,brief),off:SM.planTargetCheck(noMax,M.state,brief)};},TUE);
  assert.equal(r.total,4800);assert.equal(r.speed,240);assert.equal(r.skill,400);
  assert.equal(r.on.matches,true,JSON.stringify(r.on.combo));assert.deepEqual(r.on.combo.missing,[]);
  assert.equal(r.off.matches,false);assert.deepEqual(r.off.combo.missing,['Speed / Max']);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('COMBO_BRIEF_WORKING_SETS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
