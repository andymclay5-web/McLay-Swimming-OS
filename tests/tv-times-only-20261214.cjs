'use strict';
// 14 Dec 2026 (Andy: "Can we add a tv setting to just display times for each set"). Proves the Pool TV "Times only"
// setting: the phone keeps only sets with times (work line + each swimmer's time; modified swimmers beside their own
// work), drops cue lines and coaching words, and the TV draws those times on WHOLE as well as on a set.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.tvLink?.timesOnlyRows,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async()=>{const M=window.MSOS4,L=M.tvLink;
    const rows=[{k:'cue',text:'Hold your line'},{k:'set',id:'a',work:'500 Choice',cue:''},{k:'set',id:'b',work:'14 x 200 Fr 30sR',cue:'4 DEV / REG',targets:[{n:'Seth',t:'2:24'}],mods:[{work:'10 x 200 Fr',cue:'easy',people:[{n:'Charlotte',t:'2:50'},{n:'Ruby',t:''}]}]},
      {k:'rounds',label:'3 ROUNDS',rows:[{k:'set',id:'c',work:'100 easy',cue:''},{k:'set',id:'d',work:'4 x 50 #1',cue:'build',targets:[{n:'Elsie',t:'Br 41.2'}]}]},{k:'rounds',label:'2 ROUNDS',rows:[{k:'set',id:'e',work:'200 easy'}]}];
    const out=L.timesOnlyRows(rows);
    const id={date:'2026-12-14',dayPart:'PM',squads:['National'],course:'SCM',title:'PM · National'};const s=M.parser.parse('Warm up\n500 choice\nMain set\n14x200 fr 30s\n4 dev\n10 reg',{...id,id:'tvt'});s.id='tvt';s.identity={...s.identity,...id};M.store.putSession(M.state,s);M.state.selectedSessionId='tvt';
    M.state.settings.boardFocusMode=false;const before=await L.buildFrame();L.setTimesOnly(true);const after=await L.buildFrame();L.setTimesOnly(false);
    return{out,before:{t:!!before.timesOnly,blocks:(before.blocks||[]).length},after:{t:after.timesOnly,empty:after.empty||'',blocks:(after.blocks||[]).length},flag:M.state.settings.tvTimesOnly};});
  assert.deepEqual(r.out,[{k:'set',id:'b',work:'14 x 200 Fr 30sR',targets:[{n:'Seth',t:'2:24'}],mods:[{work:'10 x 200 Fr',people:[{n:'Charlotte',t:'2:50'}]}]},
    {k:'rounds',label:'3 ROUNDS',rows:[{k:'set',id:'d',work:'4 x 50 #1',targets:[{n:'Elsie',t:'Br 41.2'}]}]}]);
  assert.equal(r.before.t,false);assert.equal(r.before.blocks,2);assert.equal(r.after.t,true,'frame carries the setting');assert.equal(r.flag,false);
  assert.ok(r.after.blocks===0&&/No target times/.test(r.after.empty),'no Roll, no times: the TV says so rather than showing workouts');
  // the TV draws times on WHOLE when the frame says times only
  const tv=await b.newPage({viewport:{width:1280,height:720}});tv.on('pageerror',e=>errors.push(e.message));
  const blocks=[{id:'main',code:'MAIN',title:'Main set',distance:2800,active:true,rows:r.out}];
  await tv.route(/\/rest\/v1\/rpc\//,x=>{const n=x.request().url().split('/rpc/')[1];if(n==='msos_tv_pair_request')return x.fulfill({json:{status:'paired',label:'Pool TV'}});return x.fulfill({json:{status:'frame',rev:1,frame:{tvv:'',mode:'whole',timesOnly:true,session:{title:'PM · National',distance:4100},nav:[],blocks},slot:true,orev:0,overlay:null,display:{}}});});
  await tv.routeWebSocket(/realtime/,()=>{});await tv.goto(BASE+'tv.html');await tv.waitForFunction(()=>window.MSOS_TV?.page);await tv.waitForTimeout(800);
  const d=await tv.evaluate(()=>({times:[...document.querySelectorAll('.tv-t b')].map(x=>x.textContent),cues:document.querySelectorAll('.tv-cue').length}));
  assert.deepEqual(d.times,['2:24','2:50','Br 41.2']);assert.equal(d.cues,0);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('TV_TIMES_ONLY_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
