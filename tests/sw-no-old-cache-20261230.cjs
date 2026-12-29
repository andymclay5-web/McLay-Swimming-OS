// 30 Dec 2026 (Andy, screenshot of the old Board on opening: "What's with the old layers being there. Shouldnt get
// confused with old versions as we should update with no reliance on old shit"). The service worker keeps one cache --
// this build's -- and never answers from another, even with no signal.
const assert=require('node:assert/strict'),fs=require('fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const sw=fs.readFileSync(__dirname+'/../sw.js','utf8');
assert.match(sw,/if\(k!==CACHE\)await caches\.delete\(k\)/,'every other cache is removed');assert.doesNotMatch(sw,/await caches\.match\(/,'never looks across all caches');
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const ctx=await b.newContext();const p=await ctx.newPage();
  // an old cache from an earlier naming, holding an old index page
  await p.goto(BASE+'VERSION.txt');await p.evaluate(async()=>{const c=await caches.open('mclay-v3-old-build');await c.put(new Request(location.origin+location.pathname.replace(/VERSION\.txt$/,'')+'index.html'),new Response('<html><body>OLD BOARD</body></html>',{headers:{'Content-Type':'text/html'}}));});
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready,{timeout:40000});
  await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();await p.waitForFunction(()=>navigator.serviceWorker.controller,{timeout:20000});
  await p.waitForFunction(async()=>!(await caches.keys()).includes('mclay-v3-old-build'),{timeout:20000});
  const keys=await p.evaluate(()=>caches.keys());assert.equal(keys.length,1,'one cache left: '+keys.join(','));
  await ctx.setOffline(true);await p.goto(BASE+'index.html');const body=await p.evaluate(()=>document.body.innerText.slice(0,200));
  assert.doesNotMatch(body,/OLD BOARD/,'with no signal it opens this build, not an old one');assert.ok(await p.evaluate(()=>!!document.querySelector('.bottom-nav')),'the current app opens offline');
  console.log('SW_NO_OLD_CACHE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
