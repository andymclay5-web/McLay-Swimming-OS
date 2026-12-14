'use strict';
// 14 Dec 2026 (Andy's PM National main set "14x200 fr 30s / 4 dev / 1 reg / 3 overload / 1 reg / 2 threashold / 1 reg / 1 clearance / 1 reg"
// showed "4 DEV / REG / 3 OL / 2 REG / CL / REG · 2 threashold" with no rest). Proves a misspelt zone still names the zone, every rep
// lands in order, and seconds at the end of a set line with no send-off are its rest.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{const M=window.MSOS4;const parse=t=>M.parser.parse(t,{date:'2026-12-14',dayPart:'PM',squads:['National'],id:'zs'}).blocks[0].items[0];
    const a=parse('Main set\n14x200 fr 30s\n4 dev\n1 reg\n3 overload\n1 reg\n2 threashold\n1 reg\n1 clearance \n1 reg');
    const b=parse('Main set\n6x100 free\n3 threshhold\n3 developement');const c=parse('Main set\n8x50 @ 1:00 15s');const d=parse('Main set\n4 x 25s kick');
    return{rest:a.restSeconds,rp:a.repPattern.map(x=>x.zone[0]).join(''),left:(a.pattern||[]).length,b:b.repPattern.map(x=>x.zone[0]).join(''),c:c.restSeconds,d:d.restSeconds};});
  assert.equal(r.rest,30);assert.equal(r.rp,'DDDDROOORTTRCR');assert.equal(r.left,0);assert.equal(r.b,'TTTDDD');
  assert.ok(!r.c,'a send-off line keeps its own timing');assert.ok(!r.d,'"25s" after x is a distance, not rest');
  assert.deepEqual(errors,[]);console.log('ZONE_SPELLING_REST_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
