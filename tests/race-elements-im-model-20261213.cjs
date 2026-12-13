'use strict';
// 13 Dec 2026 (William Callow's programme: "Back half of the 200 IM — Back half 8.29s slower than the front, fading more than
// before"; Andy: "It talks about back half fading in IM events but that's not relevant, we need to look at race modelling").
// Proves race-elements reads an IM leg by leg against the race model -- never as back half v front half -- and the working-on
// line says so; freestyle still uses back half v front half.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.raceElements?.imModelRace,{timeout:30000});
  const r=await p.evaluate(()=>{const M=window.MSOS4,RE=M.raceElements;const a={id:'wc',full_name:'Will Test',sex:'M',squad:'National',active:true};M.state.athletes=[a];
    const cum=l=>{let t=0;return l.map((x,k)=>({metres:(k+1)*50,cumulative:Math.round((t+=x)*100)/100}));};
    M.state.raceSplits={wc:{v:2,at:new Date().toISOString(),rows:[{id:'i1',result_date:'2026-11-20',distance:200,stroke:'IM',course:'SCM',result_time_seconds:159.5,splits:cum([33.0,41.0,47.5,38.0])},{id:'i2',result_date:'2026-08-01',distance:200,stroke:'IM',course:'SCM',result_time_seconds:157,splits:cum([32.0,40.0,47.0,38.0])}]}};
    const imr=RE.imModelRace(a,{distance:200,stroke:'IM',course:'SCM'});
    const on=RE.imModelRace(a,{distance:200,stroke:'IM',course:'LCM'});
    return{imr,on};});
  assert.equal(r.imr.im,true);assert.equal(r.imr.diff,null,'no back-half number for an IM');
  assert.equal(r.imr.model,'fly leg 1.4 faster than model, breast leg 1.0 slower than model (47.50 v 46.53)','the latest swim, leg by leg');
  assert.equal(r.imr.fading,false,'breast 0.97 over model is under the 1s line');
  assert.equal(r.on,null,'no LC IM with splits: nothing to say');
  assert.deepEqual(errors,[]);
  console.log('RACE_ELEMENTS_IM_MODEL_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
