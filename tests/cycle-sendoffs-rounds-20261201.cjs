'use strict';
// 1 Dec 2026 (Andy, Tue PM, Board photo + his text: "24x50 / 1 build on 60 / 2 @200p on 1:15 / 1 max on 3 00" became
// "24×50 @ 1:00 -- 1 build / 1 max on 3 00 · 2 @200p @ 1:15", Charlotte "14×50 @ 1:35"; "600 fins (100 fob, 100 choice,
// 100fr)" became "600 Choice Fins" over "100 fob, 100 100fr"). Proves:
//  - a repeating cycle of reps, each part on its own send-off, is 6 rounds of 1 x 50 build @ 1:00 / 2 x 50 @200p @ 1:15 /
//    1 x 50 max @ 3:00 (1,200 m; "on 60" and "3 00" read as send-offs); the session is 3,000 m;
//  - a modified swimmer keeps each round whole and does fewer rounds (Charlotte 4);
//  - a cycle without its own send-offs ("8x50 / 1 build / 1 speed prep") stays a rep pattern;
//  - a bracketed list is the breakdown, and a stroke inside it isn't the set's stroke.
const assert=require('node:assert/strict');
const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const TUE='WARM-UP\n400 choice\n4x100 kick desc 1-4 15sr\n\nPRE-SET\n8x50\n1 build\n1 speed prep\n\nMAIN SET\n24x50\n1 build on 60\n2 @200p on 1:15\n1 max on 3 00\n\nWARM-DOWN\n600 fins (100 fob, 100 choice, 100fr)';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOSEngines?.Modification?.adaptGroup,{timeout:30000});await p.waitForTimeout(800);
  const r=await p.evaluate(src=>{const M=window.MSOS4,E=window.MSOSEngines,B=M.boardEngine;const s=M.parser.parse(src,{date:'2026-12-01',dayPart:'PM',squads:['National']});
    const ch={id:'athlete-charlotte-murphy',full_name:'Charlotte Murphy',squad:'National',active:true};M.state.athletes=[ch];M.state.adaptationProfiles=[{athlete_id:ch.id,default_volume_ratio:0.6,default_cycle_multiplier:1.15,active:true,activation_mode:'always'}];M.state.adaptationOverrides=[];
    const main=s.blocks.find(b=>b.type==='main_set').items,g=main[0],pre=s.blocks.find(b=>b.type==='pre_set').items[0],wd=s.blocks.find(b=>b.type==='warm_down').items[0],ag=E.Modification.adaptGroup(g,ch,M.state,s);
    return{total:M.session.total(s),mainLen:main.length,kind:g.kind,rounds:g.rounds,parts:(g.items||[]).map(x=>[x.reps,x.distance,x.cycleSeconds,B.workLabel(x)]),ch:{rounds:ag.rounds,parts:ag.items.map(x=>[x.reps,x.distance])},pre:[pre.kind,pre.pattern.map(x=>x.text)],wd:[B.workLabel(wd),B.cueText(wd)]};},TUE);
  assert.equal(r.total,3000);assert.equal(r.mainLen,1);assert.equal(r.kind,'group');assert.equal(r.rounds,6);
  assert.deepEqual(r.parts.map(x=>x.slice(0,3)),[[1,50,60],[2,50,75],[1,50,180]],JSON.stringify(r.parts));
  assert.equal(r.parts[2][3],'50 MAX @ 3:00');
  assert.deepEqual(r.ch,{rounds:4,parts:[[1,50],[2,50],[1,50]]},'whole rounds, fewer of them');
  assert.deepEqual(r.pre,['set',['build','speed prep']]);
  assert.deepEqual(r.wd,['600 Fins (100 fob / 100 choice / 100 fr)','']);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('CYCLE_SENDOFFS_ROUNDS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
