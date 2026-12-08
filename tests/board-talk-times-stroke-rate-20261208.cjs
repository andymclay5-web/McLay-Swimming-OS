'use strict';
// 8 Dec 2026 (Andy: a button on the Board to push and talk mid-set -- "William 1:05, 1:04 ... stroke rate Ava, one,
// two, three on her hand hits ... Luke's breathing late"). Proves, in the real app: Talk shows on the Board; a voice
// note names everyone said; William's called times go into the live set's times; Ava's stroke rate (timed from the
// counting in the cloud function) is kept on the note; and the stroke-rate maths in the function gives cycles/min.
const assert=require('node:assert/strict');const fs=require('node:fs');const {chromium}=require('playwright');
const BASE=process.env.MSOS_URL||'http://127.0.0.1:8765/index.html';
// --- the function's stroke-rate maths, run as written (TypeScript stripped) ---
{const src=fs.readFileSync('supabase/functions/transcribe-capture/index.ts','utf8');const a=src.indexOf('const COUNT_WORDS'),b=src.indexOf('// 7 Dec 2026: a poolside voice note');
 let js=src.slice(a,b).replace(/async function strokeRates[\s\S]*?\n}\n/,'').replace(/: Record<string, number>/g,'').replace(/\(words: \{ w: string; start: number \}\[\]\)/,'(words)').replace(/const out: \{[^}]*\}\[\] = \[\];/,'const out = [];').replace(/const hits: number\[\] = \[\]/,'const hits = []').replace(/const name: string\[\] = \[\]/,'const name = []');
 const f=new Function(js+';return strokeRatesFromWords;')();const W=a=>a.map(([w,start])=>({w,start}));
 const r=f(W([['stroke',0],['rate',.3],['ava',.6],['one',1.0],['two',2.3],['three',3.6]]));assert.equal(r.length,1);assert.equal(r[0].name,'ava');assert.equal(r[0].rate,46.2,'3 counts over 2.6 s = 2 cycles = 46.2 a minute');
 assert.deepEqual(f(W([['stroke',0],['rate',.3],['one',1],['two',1.1],['three',1.2]])),[],'an impossible rate is dropped, not reported');
 assert.match(src,/stroke_rates: rates/);assert.match(src,/times_seconds/);}
(async()=>{const browser=await chromium.launch();const page=await (await browser.newContext({viewport:{width:390,height:844}})).newPage();const errs=[];page.on('pageerror',e=>errs.push(e.message));
  await page.goto(BASE);await page.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.voiceRouterAV&&window.MSOS4?.captureUI,{timeout:30000});await page.waitForTimeout(600);
  const r=await page.evaluate(()=>{const M=window.MSOS4;M.state.athletes=[{id:'a-will',full_name:'William Callow',squad:'National',active:true},{id:'a-ava',full_name:'Ava Smith',squad:'National',active:true},{id:'a-luke',full_name:'Luke Thompson',squad:'National',active:true}];
    const s=M.parser.parse('MAIN SET\n6x100 Free @ 1:30',{date:new Date().toISOString().slice(0,10),dayPart:'AM',squads:['National'],course:'SCM'});s.id='s-talk';M.store.putSession(M.state,s);M.state.selectedSessionId='s-talk';M.nav.show('board');
    const item=s.blocks.flatMap(b=>b.items)[0];
    const parsed=M.contextEngineAV?.parseVoice?M.contextEngineAV.parseVoice('William 1:05, 1:04. Stroke rate Ava, one, two, three. Luke breathing late off the wall',{session:s}):{raw:'x',payload:{},context:{}};
    parsed.context={...(parsed.context||{}),blockId:s.blocks[0].id,itemId:item.id};parsed.notes=['William 1:05, 1:04','Luke breathing late off the wall'];parsed.swimmerNotes=['William 1:05, 1:04','Luke, breathe a little earlier off the wall'];
    parsed.swimmers=[{name:'William',times_seconds:[65,64]},{name:'Ava',times_seconds:[]},{name:'Luke',times_seconds:[]}];parsed.strokeRates=[{name:'ava',rate:46.2,counts:3,seconds:2.6}];
    const before=(M.state.timedSets||[]).length;M.voiceRouterAV.captureNote(parsed,M.state,s);const cap=M.state.captures.at(-1);const ts=(M.state.timedSets||[]).slice(before);
    const talk=document.querySelector('[data-sticky-voice]');
    return{ids:cap.athlete_ids,text:cap.text_content,rates:cap.stroke_rates,ts:ts.map(t=>({a:t.athlete_id,times:t.times,item:t.item_id===item.id,dist:t.distance})),talkShown:!!talk&&!talk.hidden,talkText:talk?.textContent};});
  assert.deepEqual([...r.ids].sort(),['a-ava','a-luke','a-will'],'everyone named is on the note');
  assert.equal(r.ts.length,1);assert.equal(r.ts[0].a,'a-will');assert.deepEqual(r.ts[0].times,[65,64]);assert.equal(r.ts[0].item,true,'times filed to the live set');assert.equal(r.ts[0].dist,100);
  assert.equal(r.rates[0].athlete_id,'a-ava');assert.equal(r.rates[0].rate,46.2);assert.match(r.text,/Ava · stroke rate 46/);
  assert.equal(r.talkShown,true,'Talk is on the Board');assert.equal(r.talkText,'Talk');
  assert.deepEqual(errs,[]);await browser.close();console.log('BOARD_TALK_TIMES_STROKE_RATE_PASS');
})().catch(e=>{console.error(e);process.exit(1);});
