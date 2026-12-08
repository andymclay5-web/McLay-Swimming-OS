'use strict';
// 8 Dec 2026: the intermittent meet acceptance failure printed its cause -- after a reopen the current meet programme
// held 1 source while its saved workspace held 2, and switching meets saved the short one over it. The quick local
// copy can lag the full copy; when the full copy is at least as new, its meet state is the record.
const assert=require('node:assert/strict');const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await (await b.newContext()).newPage();
  await p.goto(process.env.MSOS_URL||'http://127.0.0.1:8765/index.html');await p.waitForFunction(()=>window.MSOS4?.storageEngine?.mergeBackgroundDurable,{timeout:30000});
  const r=await p.evaluate(()=>{const merge=MSOS4.storageEngine.mergeBackgroundDurable;const mk=n=>({sources:Array.from({length:n},(_,i)=>({source_id:'s'+i,raw:'x'})),meetWorkspaces:{south:{program:{sources:Array.from({length:n},(_,i)=>({source_id:'s'+i}))}}}});
    const a={meetProgramBA:mk(1)};merge(a,{meetProgramBA:mk(2)},{fullNotOlder:true});
    const b={meetProgramBA:mk(1)};merge(b,{meetProgramBA:mk(2)},{fullNotOlder:false});
    const c={};merge(c,{meetProgramBA:mk(2)});
    return{a:a.meetProgramBA.sources.length,b:b.meetProgramBA.sources.length,c:c.meetProgramBA.sources.length};});
  assert.equal(r.a,2,'full copy not older: its meet programme replaces the lagging quick copy');
  assert.equal(r.b,1,'a quick copy newer than the full copy is kept');
  assert.equal(r.c,2,'missing meet state is filled from the full copy as before');
  await b.close();console.log('MEET_HYDRATE_FULL_COPY_PASS');})().catch(e=>{console.error(e);process.exit(1);});
