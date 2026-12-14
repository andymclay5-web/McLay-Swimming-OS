'use strict';
// 14 Dec 2026 (Andy: "Why's the session reporting 5k free when there's 2 number 1 components"). Proves a #1 on the set
// line ("4x50 #1 build", "20x50 kick #1 on ...") counts as #1 Stroke in the session report, not Freestyle, and for one
// swimmer counts as the stroke the Board gives them on that set.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.dosageEngine,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{const M=window.MSOS4,D=M.dosageEngine;const src='Warm up\n500 choice\nPre set\n8x75 pull desc 1-4 on 1.15\n4x50 #1 build on 1.15\nMain set\n4 x 400 \n#1 IM\n#2 Freestyle\n#3 IM\n#4 Choice\nPost set\n20x50 kick #1 on mikes 50 plus 2 70 minus 2\nWarm down\n200 easy';
    const s=M.parser.parse(src,{date:'2026-12-14',dayPart:'PM',squads:['National'],id:'h1'});s.id='h1';
    const m=d=>Object.fromEntries(Object.entries(d.strokes).filter(([,v])=>v.metres>0).map(([k,v])=>[k,v.metres]));
    const squad=m(D.session(s,M.state,{}));
    const a={id:'h1a',full_name:'Ella Back',squad:'National',active:true};M.state.athletes=[a];
    const orig=M.boardEngine.displayStroke;M.boardEngine.displayStroke=(sess,item,ath)=>ath?.id==='h1a'?'Backstroke':orig(sess,item,ath);
    let own;try{own=m(D.session(s,M.state,{athlete:a}));}finally{M.boardEngine.displayStroke=orig;}
    return{squad,own,rep:D.strokeFrom({raw:'4 x 400'})};});
  assert.deepEqual(r.squad,{Freestyle:2900,'#1 Stroke':1200},JSON.stringify(r.squad));
  assert.equal(r.own.Backstroke,1200,'one swimmer: their own #1 stroke');assert.ok(!r.own['#1 Stroke']);
  assert.equal(r.rep,'Freestyle','a set without #1 on its own line is unchanged');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('DOSAGE_HASH1_STROKE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
