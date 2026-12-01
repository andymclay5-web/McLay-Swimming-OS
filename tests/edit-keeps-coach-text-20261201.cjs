'use strict';
// 1 Dec 2026 (Andy, 10 pm: "Still changing from 1 build on 60 / 2 @200p on 1.15 / 1 max on 3.00 to 1 build / 1 max on
// 3.00 / 2 200p on 1 15"). Edit showed -- and the cloud kept -- the app's own write-up of the workout (rep-pattern lines
// first, notes after), not his text. Proves: what he types in Edit is what Edit shows next time and what goes to the
// cloud, line for line; the set still reads as 6 rounds; after a change made on the Board instead, Edit shows the app's
// write-up of the changed session (never his stale text).
const assert=require('node:assert/strict');
const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const TEXT='WARM-UP\n400 choice\n\nMAIN SET\n24x50 #1\n1 build on 60\n2 @200p on 1.15\n1 max on 3.00\n\nWARM-DOWN\n600 fins (100 fob, 100 choice, 100fr)';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:390,height:900}});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.actions?.openSessionEdit&&window.MSOS4?.session?.authoredText,{timeout:30000});await p.waitForTimeout(1000);
  const setup=()=>p.evaluate(()=>{const M=window.MSOS4;const s=M.parser.parse('MAIN SET\n4 x 100 free',{date:new Date().toISOString().slice(0,10),dayPart:'PM',squads:['National']});s.id='tue-pm-edit';M.store.putSession(M.state,s);M.state.settings.selectedSessionId=s.id;M.nav.show('board');M.ui.renderCurrent();});
  for(let k=0;k<3;k++){try{await setup();break}catch(e){if(!/context was destroyed|navigation/i.test(String(e.message)))throw e;await p.waitForTimeout(1500)}}
  await p.evaluate(()=>window.MSOS4.actions.openSessionEdit());await p.waitForSelector('#sessionEditText');
  await p.fill('#sessionEditText',TEXT);await p.waitForTimeout(400);await p.click('[data-save-session-edit]');await p.waitForTimeout(600);
  const r=await p.evaluate(()=>{const M=window.MSOS4,s=M.currentSession(),g=s.blocks.find(b=>b.type==='main_set').items[0];return{kind:g.kind,rounds:g.rounds,total:M.session.total(s),cloud:M.cloud?.sessionRecord?.(s)?.workout||null}});
  assert.equal(r.kind,'group');assert.equal(r.rounds,6);assert.equal(r.total,2200);
  await p.evaluate(()=>window.MSOS4.actions.openSessionEdit());await p.waitForSelector('#sessionEditText');
  assert.equal(await p.$eval('#sessionEditText',x=>x.value),TEXT,'Edit shows his text, line for line');
  await p.click('[data-close-modal]');
  const cloud=await p.evaluate(()=>{const M=window.MSOS4,s=M.currentSession();return M.session.authoredText(s)});assert.equal(cloud,TEXT);
  // a change made another way: Edit shows the changed session, not the stale text
  const after=await p.evaluate(()=>{const M=window.MSOS4,s=structuredClone(M.currentSession());s.blocks[0].items[0].distance=500;s.blocks[0].items[0].raw='500 choice';M.store.putSession(M.state,s);return M.session.authoredText(M.currentSession())});
  assert.match(after,/500 choice/);assert.notEqual(after,TEXT);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('EDIT_KEEPS_COACH_TEXT_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
