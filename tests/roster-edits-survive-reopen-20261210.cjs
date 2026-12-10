'use strict';
// 10 Dec 2026 (Andy: "My changes to swimmers squads or active status didn't save either, reverted back").
// Root cause (reproduced): on reopen the page is already live when the full saved copy loads; engines/storage.js's
// merge only ADDED rows missing from the quick local copy, so an existing swimmer kept the quick copy's (older) squad
// and active flag -- the quick copy is only rewritten when the meet signature changes. The cloud had his 7 Dec edits;
// his phone had gone back. Proves:
//  1. Squad change and Left survive a reopen; so does a changed Roll mark.
//  2. The owner's 5-minute roster check takes a NEWER cloud edit (name/squad/active) -- repairing a phone that lost
//     one, and letting a second owner device see the first's edits -- but never an older cloud copy, and never over an
//     edit still waiting to send.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  const ready=()=>p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.hubPanels?.updateSwimmer&&window.MSOS4?.cloud?.fillRosterBlanks,{timeout:30000});
  const rows=()=>p.evaluate(()=>window.MSOS4.state.athletes.filter(a=>a.id.startsWith('rv')).map(a=>[a.id,a.squad,a.active!==false]));
  await p.goto(BASE);await ready();
  await p.evaluate(()=>{const M=window.MSOS4;M.state.athletes=[{id:'rv1',full_name:'Revert One',squad:'Junior',active:true,updated_at:'2026-11-01T00:00:00Z'},{id:'rv2',full_name:'Revert Two',squad:'National',active:true,updated_at:'2026-11-01T00:00:00Z'},{id:'rv3',full_name:'Revert Three',squad:'Fitness',active:true,updated_at:'2026-11-01T00:00:00Z'}];
    M.state.attendance=[{id:'at1',session_id:'s-rv',athlete_id:'rv1',status:'present',updated_at:'2026-11-01T00:00:00Z'}];M.store.save(M.state);});
  await p.waitForTimeout(1200);await p.reload();await ready();
  assert.deepEqual(await rows(),[['rv1','Junior',true],['rv2','National',true],['rv3','Fitness',true]]);
  // 1. edits survive a reopen
  await p.evaluate(()=>{const M=window.MSOS4,P=M.hubPanels;P.updateSwimmer('rv1',{squad:'Intermediate'});P.updateSwimmer('rv2',{active:false});const r=M.state.attendance.find(x=>x.id==='at1');r.status='absent';r.updated_at=new Date().toISOString();M.store.save(M.state);});
  await p.waitForTimeout(1500);await p.reload();await ready();await p.waitForTimeout(1500);
  assert.deepEqual(await rows(),[['rv1','Intermediate',true],['rv2','National',false],['rv3','Fitness',true]],'squad change and Left kept after reopen (went back before the fix)');
  assert.equal(await p.evaluate(()=>window.MSOS4.state.attendance.find(x=>x.id==='at1')?.status),'absent','a changed Roll mark kept after reopen');
  // 2. newer cloud edits come in; older ones and waiting edits do not
  const res=await p.evaluate(async()=>{const M=window.MSOS4,C=M.cloud;C.org=()=>'org-1';M.state.pending=(M.state.pending||[]).filter(x=>x.table!=='athletes');
    const now=Date.now(),iso=ms=>new Date(ms).toISOString();
    // rv3 has an edit still waiting to send
    const a3=M.state.athletes.find(a=>a.id==='rv3');a3.squad='Development';a3.updated_at=iso(now);M.state.pending.push({id:'p3',key:'athletes:rv3:upsert',table:'athletes',record:{id:'rv3',squad:'Development'},action:'upsert',meta:{},at:iso(now)});
    const cloud=[{id:'rv1',full_name:'Revert One',squad:'Junior',active:true,updated_at:'2026-10-01T00:00:00Z'},/* older than the phone's edit: ignored */
      {id:'rv2',full_name:'Revert Two',squad:'National',active:true,updated_at:iso(now+60000)},/* newer: brought back */
      {id:'rv3',full_name:'Revert Three',squad:'Fitness',active:true,updated_at:iso(now+60000)}];/* newer, but an edit is waiting: kept */
    const orig=C.fetch;C.fetch=async()=>cloud;try{return await C.fillRosterBlanks();}finally{C.fetch=orig;}});
  assert.ok(res.filled>=1);
  assert.deepEqual(await rows(),[['rv1','Intermediate',true],['rv2','National',true],['rv3','Development',true]]);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('ROSTER_EDITS_SURVIVE_REOPEN_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
