'use strict';
// 10 Dec 2026 (audit: 182 freezes in 7 days, ~75% on the Board, mostly 1-2s stalls while it sat open or scrolled, often
// with no script named). Root cause: engines/board-mod-volume.js removed and re-added its own "Charlotte 1,700m" tag on
// every paint; its MutationObserver on #boardView saw that as a Board change and queued another paint -- an endless loop
// re-running every modified swimmer's whole-session modification every frame while the Board was on screen (measured
// before the fix: 720 tag re-inserts in 3s idle; with 6x CPU throttle, 21s of blocked frames scrolling 8 times).
// Proves: an idle Board makes no further tag changes; the tag is still right; it still follows real changes (a swimmer
// off the Roll -> tag gone, an edited block -> new metres).
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:880}})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.boardModVolume&&window.MSOS4?.navigationEngine,{timeout:30000});
  await p.evaluate(()=>{const M=window.MSOS4;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});
    M.state.athletes=[{id:'c1',full_name:'Charlotte Murphy',squad:'National',active:true},{id:'n1',full_name:'Nat One',squad:'National',active:true}];
    M.state.adaptationProfiles=[{athlete_id:'c1',default_volume_ratio:.5,active:true}];
    const s=M.parser.parse('WARM UP\n400 free\n8 x 50 kick @1:00\nMAIN SET\n6 x 400 free Development @5:15\n10 x 100 Threshold @1:25',{date:today,dayPart:'PM',squads:['National'],course:'SCM'});s.id='mv';s.identity={...s.identity,date:today,dayPart:'PM',squads:['National']};M.store.putSession(M.state,s);
    M.state.attendance=[{id:'a1',session_id:'mv',athlete_id:'c1',status:'present'},{id:'a2',session_id:'mv',athlete_id:'n1',status:'present'}];M.state.settings.selectedSessionId='mv';M.store.save(M.state);M.navigationEngine.go('board');});
  await p.waitForFunction(()=>document.querySelector('#boardView [data-msos-mod-volume]'),null,{timeout:15000});await p.waitForTimeout(800);
  const watch=ms=>p.evaluate(ms=>new Promise(res=>{let ins=0,rem=0,txt=0;const host=document.querySelector('#boardView');const mo=new MutationObserver(recs=>{for(const r of recs){for(const x of r.addedNodes)if(x.dataset?.msosModVolume)ins++;for(const x of r.removedNodes)if(x.dataset?.msosModVolume)rem++;if(r.target?.dataset?.msosModVolume)txt++;}});mo.observe(host,{childList:true,subtree:true});setTimeout(()=>{mo.disconnect();res({ins,rem,txt,tags:[...document.querySelectorAll('#boardView [data-msos-mod-volume]')].map(x=>x.textContent)});},ms);}),ms);
  const idle=await watch(3000);
  assert.equal(idle.ins+idle.rem+idle.txt,0,`an idle Board must not keep rewriting its own tags (was 720 re-inserts in 3s): ${JSON.stringify(idle)}`);
  assert.equal(idle.tags.length,1);assert.match(idle.tags[0],/^Charlotte [\d,]+m$/);const before=idle.tags[0];
  // a real change still updates it: edit the main set
  await p.evaluate(()=>{const M=window.MSOS4,s=M.state.canonicalSessions.mv;const n=M.parser.parse('WARM UP\n400 free\n8 x 50 kick @1:00\nMAIN SET\n6 x 400 free Development @5:15\n20 x 100 Threshold @1:25',{date:s.identity.date,dayPart:'PM',squads:['National'],course:'SCM'});n.id='mv';n.identity=s.identity;M.store.putSession(M.state,n);M.store.save(M.state);M.ui?.renderBoard?.();});
  await p.waitForFunction(b=>{const t=document.querySelector('#boardView [data-msos-mod-volume]')?.textContent;return t&&t!==b;},before,{timeout:10000});
  // Charlotte off the Roll: tag gone
  await p.evaluate(()=>{const M=window.MSOS4;M.state.attendance=M.state.attendance.filter(a=>a.athlete_id!=='c1');M.store.save(M.state);M.ui?.renderBoard?.();});
  await p.waitForFunction(()=>!document.querySelector('#boardView [data-msos-mod-volume]'),null,{timeout:10000});
  const quiet=await watch(2000);assert.equal(quiet.ins+quiet.rem+quiet.txt,0);
  const src=require('node:fs').readFileSync('engines/board-mod-volume.js','utf8');assert.match(src,/new MutationObserver\(schedule\)/);assert.doesNotMatch(src,/MutationObserver\(\(\)=>requestAnimationFrame\(paint\)\)/);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('BOARD_MOD_VOLUME_NO_SELF_LOOP_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
