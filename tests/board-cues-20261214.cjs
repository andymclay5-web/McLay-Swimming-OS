'use strict';
// 14 Dec 2026 (Andy's Monday AM National Board): "don't need to show the zones on descending sets just retain for
// reporting, not picking up the build dist under water post set" + "the 2x25 under water max 15 isn't clear they are 15
// under water max". Proves on the real Board: no "(est.)" zone ladder on the descending kick set (dosage still has the zones);
// "3 x 200 fins build distance under water 20sr" keeps its words beside the rest; "2 - 15 underwater max" under 4 x 25 reads
// 15m; '4- fr' lines don't repeat the pattern.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const SRC=`WARM-UP\n600 Choice\n\nPRE-SET\n3 Rounds:\n4 x 25 on 45\n2 - 15 underwater max\n2 - 25 underwater max\n200 5HR\n\nMAIN SET\n16 x 100 kick desc 1 to 4 on 2.15\n4- fr\n4-#1\n4- fob\n4- choice\n\n8x50 hbs build on 1.15\n\nPOST-SET\n3 x 200 fins build distance under water 20sr\n\nWARM-DOWN\n200 warm down`;
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:900}})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.parser,{timeout:30000});await p.waitForTimeout(500);
  const zones=await p.evaluate(t=>{const M=window.MSOS4;const s=M.parser.parse(t,{id:'mon14',date:'2026-12-14',dayPart:'AM',squads:['National'],course:'SCM'});s.id='mon14';
    M.store.putSession(M.state,s);M.state.settings.view='board';M.state.settings.selectedSessionId=s.id;M.store.save(M.state);M.ui.renderCurrent();
    const kick=s.blocks.find(x=>x.type==='main_set').items.find(i=>/16 x 100/.test(i.raw||''));const z=M.dosageEngine?.zoneDetail?.(kick,{session:s,state:M.state});
    const pre=s.blocks.find(x=>x.type==='pre_set');const raws=[];const walk=xs=>{for(const x of xs||[]){if(x.kind==='set')raws.push(x.raw);walk(x.items);}};walk(pre.items);return{zones:z?.zones||[],raws};},SRC);
  await p.waitForTimeout(900);await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^\s*whole\s*$/i.test(x.textContent));b&&b.click();});await p.waitForTimeout(800);
  const text=await p.evaluate(()=>document.body.innerText);
  assert.ok(zones.zones.length>=2,'zones still worked out for reporting: '+JSON.stringify(zones.zones));
  assert.deepEqual(zones.raws,['2 × 25 15m underwater max','2 × 25 underwater max','200 5HR']);
  assert.doesNotMatch(text,/\(est\.\)/,'no estimated zone ladder on the Board');
  assert.match(text,/2×25 Underwater 15m MAX @ 0:45/,'the 15m effort shows');
  assert.match(text,/3×200 Fins\s*\n\s*Build distance under water · Rest · 20 sec/,'the coach\'s words beside the rest');
  assert.match(text,/4 fr \/ 4 #1 \/ 4 fob \/ 4 choice · Desc 1-4/);assert.doesNotMatch(text,/4- fr/,'pattern lines not repeated');
  assert.deepEqual(errors,[]);
  console.log('BOARD_CUES_20261214_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
