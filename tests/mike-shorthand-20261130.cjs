'use strict';
// 30 Nov 2026 (Andy: "Parser had a bit of a meltdown when Mike wrote the set" -- National + Development PM, Mike's
// shorthand, verbatim below; it saved at 3,900 m). Proves:
//  - "e65" / "at e55" / "e 1.10" / "E30+5" are send-offs (@ 1:05 / 0:55 / 1:10 / 0:30), only on repeat lines;
//  - "Pull 200 fr breathe 5 dev" is a 200 m set of its own (it was a note on the line above; total 4,100 m);
//  - fr / bk are Freestyle / Backstroke; "as 75 Fr/25 M.O" and "as 25 swim/25 kick" breakdowns show in the headline,
//    the kick in a swim/kick breakdown doesn't make it a kick set; scull stays in "200 Fly Scull";
//  - no doubled words ("Kick DEV kick #1"), and "breathe 5" stays under its set.
const assert=require('node:assert/strict');
const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const MIKE=`WARM-UP
1 x 400 as 75 Fr/25 M.O reg 30sr
4 x 50 kick #1 dev e65
300 IMO desc ol 20sr
Pull 200 fr breathe 5 dev

PRE-SET
4 x 75 as 50 fr ol/25#1 desc to at e 1.10
4 x 50 fr as 25 swim/25 kick at e55
4 x 25 Fr best effort E30+5

MAIN SET
2 x 400 fr ol 10sr
200 scull bk 60sr
3 x 200 im thr 10sr
200 scull fly 60sr
4 x 100 #1 cl 10sr
200 scull br 60sr`;
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.boardEngine?.workLabel,{timeout:30000});
  const r=await p.evaluate(t=>{const M=window.MSOS4,B=M.boardEngine,D=M.dosageEngine;const s=M.parser.parse(t,{date:'2026-11-30',dayPart:'PM',squads:['National','Development']});
    const items=s.blocks.flatMap(b=>b.items||[]);return{total:M.session.total(s),rows:items.map(i=>({kind:i.kind,cycle:i.cycleSeconds||0,head:B.workLabel(i),under:B.cueText(i)})),kick:D.session(s,M.state,{delivered:false}).components.Kick.metres,
      word:M.parser.parse('WARM UP\n4 x 50 easy relaxed',{date:'2026-11-30',dayPart:'AM',squads:['National']}).blocks[0].items[0].cycleSeconds||0};},MIKE);
  const h=r.rows.map(x=>x.head);
  assert.equal(r.total,4100,JSON.stringify(h));assert.ok(r.rows.every(x=>x.kind==='set'));
  assert.deepEqual(r.rows.map(x=>x.cycle),[0,65,0,0,70,55,30,0,0,0,0,0,0],JSON.stringify(r.rows.map(x=>[x.head,x.cycle])));
  assert.equal(r.word,0,'"easy" is not a send-off');
  assert.equal(h[0],'400 Fr (75 Fr / 25 M.O) REG');assert.equal(h[1],'4×50 #1 Kick DEV @ 1:05');assert.equal(h[2],'300 IMO Desc OL');assert.equal(h[3],'200 Fr Pull DEV');
  assert.equal(r.rows[3].under,'Breathe 5');
  assert.equal(h[5],'4×50 Fr (25 swim / 25 kick) @ 0:55');assert.equal(r.rows[5].under,'');
  assert.equal(h[8],'200 Bk Scull');assert.equal(h[10],'200 Fly Scull');assert.equal(h[12],'200 Br Scull');
  for(const x of h){const w=x.replace(/\([^)]*\)/g,' ').toLowerCase().match(/[a-z]{3,}/g)||[];assert.equal(new Set(w).size,w.length,'no doubled word: '+x);}
  assert.equal(r.kick,300,'only the 4 x 50 kick and half the swim/kick 50s are kick: '+r.kick);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('MIKE_SHORTHAND_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
