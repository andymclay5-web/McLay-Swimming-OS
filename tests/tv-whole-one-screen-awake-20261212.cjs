'use strict';
// 12 Dec 2026 (Andy, pool TV on a Fire Stick): (1) "the whole session to show the whole session on one screen and fit it
// into that page ... It's got to fit on one page" -- WHOLE mode draws every block at once in columns, no scrolling, still
// readable; (2) "my Fire Stick keeps going onto this screensaver" -- the TV page keeps a tiny silent clip playing (Fire
// TV's screensaver waits while a video plays) and shows a small clock; (3) "I used to be able to put swimmers info up on
// the screen on the corner quite easily. I couldn't find how" -- the phone's TV panel lists the swimmers first, and
// without a Roll lists the session's squads.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const row=(w,cue)=>({k:'set',id:w,work:w,cue});
const blocks=[{id:'wu',code:'WU',title:'Warm-up',distance:1200,rows:[row('400 Choice',''),row('8 x 50 (4 Kick / 4 Drill) 10sR',''),row('4 x 100 IM Desc 1-4 10sR','Desc 1-4')]},
  {id:'pre',code:'PRE',title:'Pre-set',distance:600,rows:[row('12 x 50 Kick @1:10','1-4 HBS · 5-8 Br kick · 9-12 Streamline bk')]},
  {id:'main',code:'MAIN',title:'Main Set',distance:2400,active:true,rows:[{k:'rounds',label:'3 Rounds',rows:[row('200 fr OL 10sR','Hold stroke length'),row('2 x 100 IM Thr 10sR','Controlled turns'),row('4 x 50 #1 desc 1-4 @1:00',''),row('100 easy @2:30','')]},row('8 x 100 Kick @1:50','Br kick no board')]},
  {id:'post',code:'POST',title:'Post-set',distance:400,rows:[row('8 x 50 Bands / Swim Build @1:00','#1 and #8 @100 Pace')]},
  {id:'wd',code:'WD',title:'Warm-down',distance:200,rows:[row('200 Easy','')]}];
(async()=>{const b=await chromium.launch({args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});try{
  for(const [w,h] of [[1920,1080],[1280,720]]){const p=await b.newPage({viewport:{width:w,height:h}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.route(/\/rest\/v1\/rpc\//,r=>{const n=r.request().url().split('/rpc/')[1];if(n==='msos_tv_pair_request')return r.fulfill({json:{status:'paired',label:'Pool TV'}});return r.fulfill({json:{status:'frame',rev:1,frame:{tvv:'',mode:'whole',session:{title:'Mon AM · National',distance:4800},nav:[],blocks},slot:true,orev:0,overlay:null,display:{theme:'deep'}}});});
    await p.routeWebSocket(/realtime/,()=>{});await p.goto(BASE+'tv.html');await p.waitForFunction(()=>window.MSOS_TV?.page);await p.waitForTimeout(1200);
    const r=await p.evaluate(()=>({page:window.MSOS_TV.page,blocks:document.querySelectorAll('.tv-block').length,rows:document.querySelectorAll('.tv-row').length,noScroll:document.documentElement.scrollHeight<=innerHeight+2&&document.documentElement.scrollWidth<=innerWidth+2,awake:window.MSOS_TV.keepAwake(),clip:[...document.querySelectorAll('video.tv-keepawake source')].map(x=>x.getAttribute('src')).join(','),clock:document.querySelector('.tv-clock')?.textContent||''}));
    assert.equal(r.page.block,'all',`${w}x${h}: one screen`);assert.equal(r.blocks,5,'every block at once');assert.equal(r.rows,11,'every set at once');assert.ok(r.noScroll,'no scrolling');
    assert.ok(r.page.px>=Math.min(h*0.032,30),`${w}x${h}: readable (${r.page.px}px)`);
    assert.equal(r.clip,'tv-keepawake.webm,tv-keepawake.mp4','keep-awake clip on the page');assert.ok(r.awake.playing,'and playing');assert.match(r.clock,/\d:\d\d/,'clock');
    assert.deepEqual(errors,[],errors.join('\n'));await p.close();}
  // phone: swimmers first in the TV panel, squads listed with no Roll
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:900}})).newPage();await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.tvDisplay?.openControls,{timeout:30000});await p.waitForTimeout(500);
  const ph=await p.evaluate(()=>{const M=window.MSOS4;M.state.athletes=[{id:'a1',full_name:'Ashley Brown',squad:'National',active:true},{id:'a2',full_name:'Zed Other',squad:'Junior',active:true}];const id={date:'2026-12-12',dayPart:'AM',squads:['National']};const s=M.parser.parse('MAIN SET\n4 x 100 free',{...id,id:'tvp'});s.id='tvp';s.identity={...s.identity,...id};M.store.putSession(M.state,s);M.currentSession=()=>s;M.state.attendance=[];M.tvDisplay.openControls();
    const body=document.querySelector('[data-tv-controls] .modal-body');const h3=[...body.querySelectorAll('h3')].map(x=>x.textContent);return{first:h3.filter(x=>/A swimmer|A video|From this session/.test(x))[0]||'',names:[...body.querySelectorAll('[data-tv-swimmer]')].map(x=>x.textContent)};});
  assert.match(ph.first,/A swimmer/,`swimmers first: ${ph.first}`);assert.deepEqual(ph.names,['Ashley'],'no Roll: the session squad\'s swimmers');
  console.log('TV_WHOLE_ONE_SCREEN_AWAKE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
