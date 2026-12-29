// 30 Dec 2026 (Andy: "When I open the app, it lands on the old board with the old colours, and then I have to actually
// refresh the screen"): reopening MSOS after being away loads the newer build by itself -- but never during use.
const assert=require('node:assert/strict'),fs=require('fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const src=fs.readFileSync(__dirname+'/../engines/pwa-update.js','utf8');
assert.doesNotMatch(src,/else setTimeout\(\(\)=>P\.apply/);assert.doesNotMatch(src,/controllerchange[^\n]*P\.apply/,'a background update still never reloads');
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage();let loads=0;p.on('load',()=>loads++);
  const ready=()=>p.waitForFunction(()=>window.MSOS4?.pwaUpdate?.onResume&&window.MSOS4?.storageEngine?.ready,{timeout:40000});
  await p.goto(BASE);await ready();const start=loads;
  const run=(ms,setup)=>p.evaluate(async([ms,setup])=>{const M=window.MSOS4;M.BUILD='v4-old-build';if(setup==='typing'){const i=document.createElement('input');document.body.appendChild(i);i.focus();}return await M.pwaUpdate.onResume(ms);},[ms,setup]);
  assert.equal(await run(60*1000),false,'a short switch away (a call, the camera) never reloads');
  assert.equal(await run(30*60*1000,'typing'),false,'never while something is being typed');
  await p.evaluate(()=>document.activeElement?.blur());
  const same=await p.evaluate(async()=>{const M=window.MSOS4;M.BUILD=M.pwaUpdate.remoteBuild||M.BUILD;return await M.pwaUpdate.onResume(30*60*1000);});assert.equal(same,false,'already on the newest build: nothing happens');
  assert.equal(loads,start,'no reload so far');
  await Promise.all([p.waitForEvent('load',{timeout:20000}),run(30*60*1000)]).catch(()=>{});
  assert.equal(loads,start+1,'back after 30 minutes on an old build: reloads onto the new one');
  console.log('PWA_RESUME_UPDATE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
