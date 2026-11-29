'use strict';
// 30 Nov 2026 (Andy's Mon AM, photo of the Board: "16x100 kick fins desc 1to3 @ 1:45" -- Charlotte read 10x100
// "Desc 1-4 / 5-7 / 8-10"). A descend written in groups smaller than the set is a repeating group. Proves a modified
// swimmer gets a whole number of those groups, the same size (9 x 100 "Desc 1-3 / 4-6 / 7-9"), and a whole-set
// descend ("4 x 100 desc 1-4") still renumbers as before.
const assert=require('node:assert/strict');
const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOSEngines?.Modification?.adaptItem,{timeout:30000});await p.waitForTimeout(800);
  const r=await p.evaluate(()=>{const M=window.MSOS4,E=window.MSOSEngines;
    const s=M.parser.parse('MAIN SET\n16x100 kick fins desc 1to3 @ 1:45\nDesc 1-3\n8 x 100 free desc 1-4 @ 1:40\n16x50 (3 hbs, 1 swim) desc 1to4 @ 1:15\n3 hbs\n1 swim\nDesc 1-4',{date:'2026-11-30',dayPart:'AM',squads:['National']});
    const ch={id:'athlete-charlotte-murphy',full_name:'Charlotte Murphy',squad:'National',active:true,sex:'F'};M.state.athletes=[ch];
    M.state.adaptationProfiles=[{athlete_id:ch.id,default_volume_ratio:0.6,default_cycle_multiplier:1.15,active:true,activation_mode:'always'}];M.state.adaptationOverrides=[];
    return s.blocks[0].items.filter(x=>x.kind==='set').map(it=>{const a=E.Modification.adaptItem(it,ch,M.state,s);return[a.reps,M.boardEngine.cueText(a),a.cycleSeconds]});});
  assert.equal(r[0][0],9,'a whole number of groups of 3: '+JSON.stringify(r));assert.match(r[0][1],/Desc 1-3 \/ 4-6 \/ 7-9/);assert.doesNotMatch(r[0][1],/1-4/);
  assert.equal(r[1][0]%4,0,'groups of 4 on the 8 x 100 stay groups of 4: '+JSON.stringify(r[1]));
  // Andy, 5:49 am: "Yes the 16 50s kick" -- Charlotte kept all 16 of "16x50 (3 hbs, 1 swim) desc 1to4": the 3 hbs / 1 swim
  // repeat loses whole repeats (16 -> 8), descend stays in 4s; hbs is kick, so her 50 kick default applies (2:15, not 2:30)
  assert.equal(r[2][0],8,JSON.stringify(r[2]));assert.match(r[2][1],/3 hbs \/ 1 swim/);assert.match(r[2][1],/Desc 1-4 \/ 5-8/);assert.equal(r[2][2],135,'her coach-set 50 kick default (2:15); Andy edits the rest by hand: "show the actual mod and I\'ll edit manually"');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('DESC_GROUPS_KEPT_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
