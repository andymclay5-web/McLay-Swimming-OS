'use strict';
// 14 Dec 2026 (Andy: "Why is there a here and here now in the board here now is relevant don't know where here comes from").
// Proves the header's old "Here" strip is gone after Roll, so the Board's "Here now" is the only who's-here list.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;const id={date:'2026-12-14',dayPart:'PM',squads:['National'],course:'SCM',title:'PM · National'};const s0=M.parser.parse('Main set\n8 x 100 Free',{...id,id:'oh'});s0.id='oh';s0.identity={...s0.identity,...id};M.store.putSession(M.state,s0);M.state.selectedSessionId='oh';const s=M.currentSession?.();
    if(s){if(!(M.state.athletes||[]).length)M.state.athletes=[{id:'x1',full_name:'Seth A',squad:'National',active:true}];const a=(M.state.athletes||[]).filter(x=>x.active!==false).slice(0,3);M.state.attendance=(M.state.attendance||[]).concat(a.map(x=>({id:'att-'+x.id,session_id:s.id,athlete_id:x.id,status:'present'})));}
    dispatchEvent(new Event('msos:attendance-updated'));dispatchEvent(new Event('msos:session-changed'));await new Promise(r=>setTimeout(r,300));
    return{sid:s?.id,strip:document.querySelectorAll('[data-msos-deck-athletes]').length,open:typeof M.swimmerTabsUI?.openAthlete};});
  assert.equal(r.sid,'oh');assert.equal(r.strip,0,'no header "Here" strip');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('ONE_HERE_LIST_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
