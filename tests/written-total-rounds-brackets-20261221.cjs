'use strict';
// 21 Dec 2026 (reporting audit, Andy: "is that just a parser issue"). Two of the sessions whose written TOTAL disagreed
// with the app were the app's fault:
//  - 24 Oct: "3 Rounds:\n  3 x 50 @ 1:00" + "#1-2 Drill / #3 @200 Pace" was taken as the 5 Nov "Rounds line restates the
//    reps" case and counted once (5,150m); the coach's own TOTAL 5450m only adds up with the 3 rounds swum -- the written
//    total decides. With no TOTAL line, or when the TOTAL fits the single count, the 5 Nov rule still stands.
//  - 20 Nov: "800 (200 freestyle\n200 #1f)" -- a bracket closed on the next line -- counted an extra 200 (3,780m vs 3,580m).
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const CASES=[
  ['WARM-UP\n600 Choice\n\nPRE-SET\n3 Rounds:\n  3 x 50 @ 1:00\n#1-2 Drill\n#3 @200 Pace\n\nWARM-DOWN\n200 choice\nTOTAL 1250m',1250],
  ['PRE-SET\n3 Rounds:\n  3 x 50 @ 1:00\n#1-2 Drill\n#3 @200 Pace',150],// no TOTAL: the 5 Nov restated-rounds rule
  ['MAIN SET\n3 Rounds:\n  3 x 200 @ 3:00 Threshold\nTOTAL 600m',600],// TOTAL agrees with the single count
  ['WARM-UP\n800 (200 freestyle\n200 #1f)\n\nWARM-DOWN\n200 warm down\nTOTAL 1000m',1000],
  ['WARM-UP\n800 (200 freestyle\n200 #1f)',800],
  ['WARM-UP\n4 x 100 (50 free\n25 back\n25 breast) @2:00',400],
];
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.parser&&window.MSOS4?.session,{timeout:30000});
  const got=await p.evaluate(cases=>cases.map(([src],i)=>window.MSOS4.session.total(window.MSOS4.parser.parse(src,{id:`wt${i}`,date:'2026-12-21',dayPart:'AM'}))),CASES);
  CASES.forEach(([src,want],i)=>assert.equal(got[i],want,src));
  assert.deepEqual(errs,[]);console.log('WRITTEN_TOTAL_ROUNDS_BRACKETS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
