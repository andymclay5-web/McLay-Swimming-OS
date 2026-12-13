'use strict';
// 13 Dec 2026 (Andy: "It talks about back half fading in IM events but that's not relevant, we need to look at race
// modelling which we have on board and comment accordingly"). Proves race-pace.js modelRead reads a race against John
// Pike's model at the swimmer's own time -- an IM leg by leg -- and the Meet race report (plain summary + report card)
// and the written-summary input use it: an IM gets no halves and no fastest/slowest-50 line.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const RP=require('../engines/race-pace.js');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
// engine
const im=RP.modelRead([33.0,41.0,47.5,38.0],{distance:200,stroke:'IM',sex:'M'});
assert.equal(im.im,true);assert.deepEqual(im.rows.map(r=>r.label),['fly leg','back leg','breast leg','free leg']);
assert.equal(im.headline,'fly leg 1.4 faster than model, breast leg 1.0 slower than model (47.50 v 46.53)');
const im400=RP.modelRead([32,37,40,40,45,45,36,35],{distance:400,stroke:'IM',sex:'F'});
assert.equal(im400.rows.length,4,'400 IM: one row per 100 leg');
assert.equal(RP.modelRead([30.3,33.5,36.04,36.2],{distance:200,stroke:'Freestyle'}).headline,'1st 50 1.4 faster than model, 4th 50 1.3 slower than model (36.20 v 34.88)');
assert.equal(RP.modelRead([26.3,29.0],{distance:100,stroke:'Freestyle'}).headline,'on the race model');
assert.equal(RP.modelRead([30,33],{distance:200,stroke:'Freestyle'}),null,'missing 50s: no read');
assert.equal(RP.modelRead([60,70],{distance:100,stroke:'Kick'}),null,'no model: no read');
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.raceReport?.withModel&&window.MSOSEngines?.RacePace?.modelRead,{timeout:30000});
  const r=await p.evaluate(()=>{const R=window.MSOS4.raceReport;
    const rep=R.make('Fly 33.00. Back 41.00, 1:14.00. Breast 47.50. Free 38.00, 2:39.50.',{distance:200,stroke:'IM',sex:'M'});
    const plain=R.plain(rep,{name:'Luke Test',event:'200 IM'});const html=R.html(rep);
    // a report saved before this (no stroke when made) gets the model when shown
    const old=R.make('33.00. 41.00. 47.50. 38.00.',{distance:200});const late=R.withModel(old,{stroke:'IM',sex:'M'});
    const free=R.plain(R.make('30.30. 33.50. 36.04. 36.20.',{distance:200,stroke:'Freestyle',sex:'M'}),{name:'X',event:'200 Free'});
    return{rows:rep.rows.length,model:!!rep.model,pacing:plain.pacing,html,oldModel:!!old.model,lateModel:late.model?.headline||'',free:free.pacing};});
  assert.equal(r.rows,4);assert.equal(r.model,true);
  assert.equal(r.pacing,'Against the race model: fly leg 1.4 faster than model, breast leg 1.0 slower than model (47.50 v 46.53).','IM: model only');
  assert.ok(!/half|slowest|fastest/i.test(r.pacing),'no halves or fastest/slowest in an IM');
  assert.ok(/Race model/.test(r.html)&&!/First half/.test(r.html),'report card: model line, no halves for an IM');
  assert.equal(r.oldModel,false);assert.match(r.lateModel,/breast leg 1\.0 slower than model/);
  assert.match(r.free,/First half .* Against the race model: 1st 50 1\.4 faster than model, 4th 50 1\.3 slower than model/,'other strokes keep halves and add the model');
  assert.deepEqual(errors,[]);
  console.log('RACE_MODEL_READ_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
