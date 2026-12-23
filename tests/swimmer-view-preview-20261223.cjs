// 23 Dec 2026 (Andy: "I want to see their phone view on my phone ... a button on each swimmer show swimmer view").
// The swimmer page has a Swimmer view button that builds the swimmer's payload on this phone and opens the real swimmer
// app page over the top with ?preview=1 -- read only, no sign-in, no server calls.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage({viewport:{width:390,height:844}});const errs=[],rpc=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>{if(/\/rest\/v1\/rpc\/msos_|\/rest\/v1\/rpc\/mclay_/.test(r.url())&&r.frame()!==p.mainFrame())rpc.push(r.url());});
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.swimmerInstantOpenCN?.installed&&window.MSOS4?.swimmerInviteBN,{timeout:40000});
  await p.evaluate(()=>{const M=window.MSOS4;M.state.athletes=[{id:'v1',full_name:'Preview Swimmer',squad:'National',active:true}];M.state.attendance=M.state.attendance||[];
    const d=new Date().toISOString().slice(0,10);const s=M.parser.parse('MAIN SET\n8 x 100 @1:30 threshold\n200 easy',{id:'pv1',date:d,dayPart:'PM',squads:['National']});M.state.canonicalSessions[s.id]=s;
    M.state.settings.selectedAthleteId='v1';M.navigationEngine.go('athletes',{restore:false});});
  await p.waitForSelector('[data-cn-swimmer-view]',{timeout:15000});await p.click('[data-cn-swimmer-view]');
  const fr=await (await p.waitForSelector('.cn-sv iframe',{timeout:20000})).contentFrame();await fr.waitForSelector('.sp-top',{timeout:15000});
  const r=await fr.evaluate(()=>({bar:document.querySelector('.sp-preview-bar')?.textContent||'',hi:document.querySelector('.sp-top h1')?.textContent||'',url:location.search}));
  assert.match(r.bar,/Coach preview/);assert.equal(r.hi,'Hi Preview');assert.match(r.url,/preview=1/);
  await fr.evaluate(()=>[...document.querySelectorAll('[data-tab]')].find(x=>x.dataset.tab==='progress')?.click());await p.waitForTimeout(400);
  assert.deepEqual(rpc,[],'the preview makes no server calls');
  await p.click('[data-cn-sv-close]');assert.equal(await p.$('.cn-sv'),null,'Close removes the preview');
  assert.deepEqual(errs,[]);console.log('SWIMMER_VIEW_PREVIEW_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
