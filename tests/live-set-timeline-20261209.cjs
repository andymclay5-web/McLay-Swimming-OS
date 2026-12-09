'use strict';
// 9 Dec 2026 (Andy: the Board works out where we are in the session from the clock). Today's session only, once it
// has a start (written time, else first Roll mark); a Talk anchor moves the timeline; nothing shown outside the
// session's window. Marking it never changes the selected block.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.contextEngineAV?.liveNow&&window.MSOS4?.correct?.markLiveSet,{timeout:30000});
  const r=await p.evaluate(()=>{const M=window.MSOS4,C=M.contextEngineAV;const nz=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Auckland',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
    const now=new Date(),today=nz(now);
    const s=M.parser.parse("Warm up\n400 free easy\n\nMain set\n10x100 free @ 1:40\n\nWarm down\n200 easy",{date:today,dayPart:'PM',squads:['National'],course:'SCM'});M.store.putSession(M.state,s);
    const none=C.liveNow(s,now);
    const start=new Date(now.getTime()-20*60e3);M.state.attendance=[{session_id:s.id,athlete_id:'a1',status:'present',updated_at:start.toISOString()}];
    const live=C.liveNow(s,now);const main=s.blocks.find(bk=>/main/i.test(bk.type||bk.title));
    const later=C.liveNow(s,new Date(now.getTime()+3*3600e3));
    const other={...s,id:'x',identity:{...s.identity,date:'2020-01-01'}};const old=C.liveNow(other,now);
    const nav=document.createElement('div');nav.innerHTML=s.blocks.map(bk=>`<button data-v4-block="${bk.id}" class="${bk===s.blocks[0]?'active':''}"></button>`).join('')+'<span data-v4-now hidden></span>';
    M.correct.markLiveSet(nav,s);
    return{none,blockIsMain:live?.blockId===main?.id,source:live?.source,later,old,marked:[...nav.querySelectorAll('.is-now')].map(x=>x.dataset.v4Block),mainId:main?.id,label:nav.querySelector('[data-v4-now]').textContent,stillActive:nav.querySelector('.active')?.dataset.v4Block===s.blocks[0].id};});
  assert.equal(r.none,null,'no start yet: nothing shown');assert.ok(r.blockIsMain,'20 min after Roll: into the main set');assert.equal(r.source,'Roll');
  assert.equal(r.later,null,'long after the end: nothing');assert.equal(r.old,null,'another day: nothing');
  assert.deepEqual(r.marked,[r.mainId]);assert.match(r.label,/^Now ≈ 10x100 free @ 1:40$/);assert.ok(r.stillActive,'the selected block is untouched');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('LIVE_SET_TIMELINE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
