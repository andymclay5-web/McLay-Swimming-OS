'use strict';
// 13 Dec 2026 (Andy: Thomas Cave's holiday PDF -- "Where did all the times and cues go"; every page was the squad
// session). Proves: a swimmer's own version still builds with targets; when it can't be built the page says so and
// why (never a silent squad copy), the reason is logged once to the cloud freeze log as 'pack-own-version', and
// safeSessionWhy names the failing module/throw.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint&&window.MSOS4?.swimmerInviteBN?.safeSessionWhy,{timeout:30000});await p.waitForTimeout(600);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;M.state.athletes=[{id:'tc',full_name:'Thomas Test',squad:'National',active:true}];
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});let t=Date.parse(`${today}T12:00:00Z`)+3*864e5;const day=new Date(t).toISOString().slice(0,10);
    const id={date:day,dayPart:'AM',squads:['National'],course:'SCM',title:'AM · National'};
    const s=M.parser.parse('WARM UP\n400 Free\n\nMAIN SET\n8 x 100 Free Threshold 10sR',{...id,id:'ov1'});s.id='ov1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    const ok=String(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['tc']}));
    const whyOk=M.swimmerInviteBN.safeSessionWhy(M.state.athletes[0],s);
    const notes=[];const prevNote=M.freezeRecorder.note;M.freezeRecorder.note=(k,d)=>notes.push([k,d]);
    const B=M.swimmerTrainingBG,prev=B.projectionFor,prevErr=B.projectionError;B.projectionFor=()=>null;B.projectionError=()=>'boundary.end is undefined @deliveryWindow (athlete-session-core.js:88)';
    const bad=String(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['tc']}));
    const bad2=String(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['tc']}));
    B.projectionFor=prev;B.projectionError=prevErr;M.freezeRecorder.note=prevNote;
    return{okSquad:/squad session/.test(ok),whyOk,warn:(bad.match(/<p class="sp-pg-note sp-pg-warn">[^<]*<\/p>/)||[''])[0],notes};});
  assert.equal(r.okSquad,false,'own version builds normally');
  assert.equal(r.whyOk,'');
  assert.match(r.warn,/Thomas Test · squad session — their own version \(times, send-offs\) couldn't be built: boundary\.end is undefined</);
  assert.ok(!/@deliveryWindow/.test(r.warn),'the stack location goes to the log, not the swimmer page');
  assert.equal(r.notes.length,1,'logged once, not per page or per pack');
  assert.equal(r.notes[0][0],'pack-own-version');
  assert.match(r.notes[0][1].reason,/boundary\.end is undefined @deliveryWindow/);
  assert.deepEqual(errors,[]);
  console.log('PACK_OWN_VERSION_WHY_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
