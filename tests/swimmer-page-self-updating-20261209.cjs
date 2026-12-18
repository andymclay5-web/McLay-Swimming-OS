'use strict';
// 9 Dec 2026 (Andy: the swimmer page keeps itself current without his phone). Notes and clips shared with the swimmer
// since the page was last put together come from the snapshot (new_shared) and show under "From your coaches"; each
// clip gets its own link from msos-swimmer-media.
const assert=require('node:assert/strict');const fs=require('node:fs');const{chromium}=require('playwright');
const BASE=(process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/').replace(/index\.html$/,'');
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>localStorage.setItem('msos_swimmer_device_token_v1','dev1'));let mediaAsk=null;
  await p.route('**/functions/v1/msos-swimmer-media',async r=>{mediaAsk=JSON.parse(r.request().postData());return r.fulfill({json:{url:'https://example.invalid/clip.mp4'}});});
  await p.route('**/rest/v1/rpc/**',async r=>{const n=r.request().url().split('/rpc/')[1];/* 19 Dec 2026: this swimmer has agreed to the terms (engines/agreements-text.js); the terms screen has its own test */if(n==='msos_agreement_status')return r.fulfill({json:{agreed:{swimmer_terms:1},under_13:false}});
    if(n==='msos_swimmer_portal_snapshot')return r.fulfill({json:{athlete_id:'a',published_at:'2026-12-09T01:00:00Z',payload:{athlete:{full_name:'Archie Cave',squad:'National'},sessions:[],training:{week:{},month:{}},sharedEvidence:[{id:'old1',type:'note',title:'Older note',text:'Kick from the hips'}]},
      new_shared:[{id:'cap-new',type:'video',title:'',text:'Archie turns\n• Great streamline off the wall',created_at:'2026-12-09T06:14:12Z',has_media:true},{id:'old1',type:'text',text:'Kick from the hips'}],goals:{goals:[],comments:{}},fresh_results:[],recent_races:[]}});
    return r.fulfill({json:[]});});
  await p.goto(BASE+'swimmer-portal.html');await p.waitForSelector('[data-tab="progress"]',{timeout:15000});await p.click('[data-tab="progress"]');
  const html=await p.content();
  assert.match(html,/From your coaches/);assert.match(html,/Great streamline off the wall/,'the new note shows without a republish');
  assert.ok(html.indexOf('Great streamline')<html.indexOf('Older note'),'newest first');
  assert.equal((html.match(/Kick from the hips/g)||[]).length,1,'no duplicate of a note already on the page');
  assert.match(html,/example\.invalid\/clip\.mp4/,'the clip gets its own link');assert.deepEqual(mediaAsk,{device_token:'dev1',capture_id:'cap-new'});
  const sql=fs.readFileSync('supabase/20261209_swimmer_page_self_updating.sql','utf8');assert.match(sql,/mclay_can_view_athlete/);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('SWIMMER_PAGE_SELF_UPDATING_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
