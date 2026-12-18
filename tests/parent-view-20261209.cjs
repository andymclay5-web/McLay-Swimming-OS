'use strict';
// 9 Dec 2026 (Andy: parents see goals and progress). A parent link opens the swimmer page read-only with only what
// msos_parent_snapshot gives: goals, progress, results, meet report, focus. No Today/session tab, no goal editing.
const assert=require('node:assert/strict');const fs=require('node:fs');const{chromium}=require('playwright');
const BASE=(process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/').replace(/index\.html$/,'');
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const calls=[];
  await p.route('**/rest/v1/rpc/**',async r=>{const n=r.request().url().split('/rpc/')[1];calls.push({n,body:JSON.parse(r.request().postData()||'{}')});/* 19 Dec 2026: this swimmer has agreed to the terms (engines/agreements-text.js); the terms screen has its own test */if(n==='msos_agreement_status')return r.fulfill({json:{agreed:{swimmer_terms:1},under_13:false}});
    if(n==='msos_parent_snapshot')return r.fulfill({json:{athlete:{name:'Elsie Knowles',squad:'National'},performance:{events:[{key:'SCM|200|Breaststroke',course:'SCM',distance:200,stroke:'Breaststroke',seconds:200.78}]},
      meetReport:null,workingOn:{first:'Elsie',lines:[{key:'k',head:'Free kick',body:'Feet lower',clips:[{id:'c1'}]}]},reports:null,goalLinks:{g1:{count:2,latest:[{when:'Tue 8 Dec PM',line:'4x50 breast @200p'}]}},
      goals:{goals:[{id:'g1',kind:'time',course:'SCM',distance:200,stroke:'Breaststroke',target_seconds:195.5,status:'active'}],comments:{g1:{text:'Great goal',by:'Andy'}}},fresh_results:[],recent_races:[]}});
    return r.fulfill({json:[]});});
  await p.goto(BASE+'swimmer-portal.html?parent=tok123');await p.waitForSelector('.sp-goals',{timeout:15000});
  const html=await p.content();const url=p.url();
  assert.ok(!/parent=/.test(url),'the token leaves the address bar');
  assert.equal(await p.evaluate(()=>localStorage.getItem('msos_parent_token_v1')),'tok123');
  assert.match(html,/Elsie’s progress/);assert.match(html,/What Elsie is going after/);assert.match(html,/Great goal/);assert.match(html,/Trained for it: 2 sessions/);
  assert.match(html,/Parent view · read only/);
  assert.equal(await p.$('[data-goal-add]'),null,'parents cannot add goals');assert.equal(await p.$('[data-goal-done]'),null,'or tick them off');
  assert.equal(await p.$('[data-tab="today"]'),null,'no session tab');
  /* 19 Dec 2026: the page also asks whether the parent has agreed to the terms (with the parent token) */assert.deepEqual(calls.map(c=>c.n).filter(n=>n!=='msos_agreement_status'),['msos_parent_snapshot'],'only the parent snapshot is called for data');assert.equal(calls[0].body.p_token,'tok123');assert.equal(calls.find(c=>c.n==='msos_agreement_status')?.body.p_parent_token,'tok123','the agreement check uses the parent link');
  // coach side: parent links are owner-only and shown once
  const src=fs.readFileSync('engines/swimmer-invite-bn.js','utf8');assert.match(src,/parentSectionHtml\(a\)\{if\(!isOwner\(\)\)return''/);assert.match(src,/msos_owner_create_parent_link/);assert.match(src,/msos_owner_revoke_parent_link/);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('PARENT_VIEW_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
