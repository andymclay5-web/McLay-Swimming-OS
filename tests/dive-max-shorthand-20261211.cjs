'use strict';
// 11 Dec 2026 (Andy's Board, main set "4x dive #1 15 max / 3x dive #1 25 max / 2x dive #1 35 max / 1x dive #1 50 max"
// showed 0m and no times: "This isn't showing distances or times from 50 pace"). Proves:
//  1. reps-words-distance shorthand reads as "4 x 15 dive #1 max" (distances count: 60 + 75 + 70 + 50 = 255m);
//  2. a MAX shorter than 50 is timed from the swimmer's 50 pace (raceIntent 50, max) and the race-pace engine gives a
//     dive-segment time from the 50 PB; the 50 from a dive is the PB itself;
//     the 15-35 times follow a dive curve; a 50 MAX shows only a real 50 PB (none -> "PB needed");
//  3. lines that are not this shorthand are untouched ("4 x Dive & glide", "3 Rounds", "4 x 25 Kick MAX").
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOSEngines?.RacePace,{timeout:30000});
  const r=await p.evaluate(()=>{const M=window.MSOS4,RP=window.MSOSEngines.RacePace;
    const s=M.parser.parse('MAIN SET\n4x dive #1 15 max\n3x dive #1 25 max\n2x dive #1 35 max\n1x dive #1 50 max',{id:'dm',course:'SCM'});
    const items=s.blocks[0].items;const ath={id:'a',sex:'M'};
    return{modeled50:RP.racePace(27.1,50,50,{item:items[3],athlete:ath,stroke:'Freestyle',pbRow:{_modeled:true}}),total:M.session.total(s),rows:items.map(i=>({reps:i.reps,d:i.distance,intent:i.raceIntent,label:M.boardEngine.workLabel(i),t:RP.racePace(28,50,i.distance,{item:i,athlete:ath,stroke:'Freestyle'})})),
      other:M.parser.parse('MAIN SET\n4 x Dive & glide\n3 Rounds:\n  4 x 25 Kick MAX @0:45\n  100 easy',{id:'o'}).blocks[0].items.map(i=>({k:i.kind,raw:i.raw,intent:i.raceIntent,items:(i.items||[]).map(x=>({raw:x.raw,intent:x.raceIntent}))}))};});
  assert.equal(r.total,255,'4x15 + 3x25 + 2x35 + 1x50 = 255m');
  assert.deepEqual(r.rows.map(x=>[x.reps,x.d]),[[4,15],[3,25],[2,35],[1,50]]);
  for(const x of r.rows){assert.equal(x.intent?.distance,50,`${x.label} timed from 50 pace`);assert.equal(x.intent?.effort,'max');assert.match(x.label,/MAX/);assert.ok(x.t&&x.t.seconds>0&&!x.t.missing,`${x.label}: ${JSON.stringify(x.t)}`);}
  const sec=r.rows.map(x=>x.t.seconds);assert.ok(sec[0]<sec[1]&&sec[1]<sec[2]&&sec[2]<sec[3],`times rise with distance: ${sec}`);
  assert.equal(sec[3],28,'50 from a dive: the PB is the mark');
  // 11 Dec (Andy: "dive 15 isn't 30% the time as it's a curve"): 15m is about a quarter of the 50, 35m two thirds.
  // Later 11 Dec: the 50 takes the shape of the first 50 of John Pike's men's 100 free (dive 25 = .4554 of it).
  assert.equal(Math.round(sec[1]*100)/100,12.75,'25 from a dive: Pike 100 free dive-25 share of the 50');assert.equal(Math.round(sec[0]*100)/100,6.78,'15: 6.78');assert.equal(Math.round(sec[2]*100)/100,18.36,'35: 18.36');
  assert.ok(r.modeled50?.missing,`50 MAX with no 50 PB (modelled from the 100) asks for the PB: ${JSON.stringify(r.modeled50)}`);assert.match(r.rows[0].t.source,/start segment/,'15 from a dive: race model start segment');
  assert.equal(r.other[0].raw,'4 x Dive & glide','non-distance line untouched');
  const kick=r.other.flatMap(x=>x.items).find(x=>/Kick MAX/.test(x.raw||''));assert.ok(kick&&!kick.intent,'kick MAX is not timed from race pace');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('DIVE_MAX_SHORTHAND_PASS',sec.join(' '));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
