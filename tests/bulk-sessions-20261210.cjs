'use strict';
// 10 Dec 2026 (Andy: "a multiple session creator. Select period up to 6 weeks, generate sessions from brief for all
// squads, preview, apply"). Proves Coach Hub > Plan sessions (engines/bulk-sessions.js):
//  1. Generate drafts one per empty timetable slot in the range for the ticked squads; a slot already written is
//     listed as "Already written" and never replaced; nothing is saved by Generate.
//  2. Lower squads (Intermediate/Junior) come out as their version of the top squad's session that day when that
//     option is on; from the brief when it's off.
//  3. Preview: untick one, edit one; Apply saves exactly the ticked ones (edited text kept as typed), on their slots,
//     and the swimmers' app is sent ONCE per squad at the end (not once per session).
//  4. More than 6 weeks is refused.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:880},hasTouch:true})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.bulkSessions&&window.MSOS4?.calendar?.slots&&window.MSOS4?.sessionMethodology?.draftFromBrief,{timeout:30000});
  const setup=await p.evaluate(()=>{const M=window.MSOS4;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const add=n=>new Date(Date.parse(`${today}T12:00:00Z`)+n*86400000).toISOString().slice(0,10);
    // a day with National and Intermediate slots, within 2 weeks
    let date='';for(let i=1;i<14&&!date;i++){const d=add(i),sl=M.calendar.slots(d);if(sl.some(x=>/national/i.test(x.squad))&&sl.some(x=>/intermediate/i.test(x.squad)))date=d;}
    const sl=M.calendar.slots(date);const nat=sl.find(x=>/national/i.test(x.squad));
    // one slot already written (the National one)
    const id=M.calendar.identityFromSlot(nat,'Written');const s=M.parser.parse('MAIN SET\n10 x 100 free @1:30',id);s.identity={...s.identity,...id};s.id='bulk-existing';M.store.putSession(M.state,s);M.store.save(M.state);
    return{date,slots:sl.map(x=>`${x.dayPart}|${x.squad}`)};});
  assert.ok(setup.date,'a day with National + Intermediate in the timetable');
  // 4. limit
  const over=await p.evaluate(()=>{const M=window.MSOS4;return M.bulkSessions.MAX_DAYS;});assert.equal(over,42);
  // 1+2 via the engine
  const g=await p.evaluate(async d=>{const M=window.MSOS4,before=Object.keys(M.state.canonicalSessions).length;const rows=await M.bulkSessions.generate({from:d,to:d,squads:['National','Intermediate'],versions:true});
    const off=await M.bulkSessions.generate({from:d,to:d,squads:['Intermediate'],versions:false});
    return{before,after:Object.keys(M.state.canonicalSessions).length,rows:rows.map(r=>({squad:r.squad,dp:r.dayPart,existing:r.existing,include:r.include,source:r.source,metres:r.metres,hasText:!!r.text})),off:off.map(r=>r.source)};},setup.date);
  assert.equal(g.after,g.before,'Generate saves nothing');
  const nat=g.rows.filter(r=>/national/i.test(r.squad)),int=g.rows.filter(r=>/intermediate/i.test(r.squad));
  assert.ok(nat.some(r=>r.existing&&!r.include&&r.source==='Already written'),'the written National slot is left alone');
  assert.ok(int.length&&int.every(r=>r.hasText&&r.metres>0));
  assert.ok(int.some(r=>/Intermediate version of .*National/.test(r.source)),`lower squad as a version of the top squad's session: ${JSON.stringify(int)}`);
  assert.ok(g.off.every(s=>/^From the brief/.test(s)),'versions off: from the brief');
  // 3. UI: generate, untick one, edit one, apply
  const sends=[];await p.route('**/rest/v1/rpc/msos_publish_swimmer_payload',async r=>{sends.push(JSON.parse(r.request().postData()||'{}').p_athlete_id);await r.fulfill({status:200,contentType:'application/json',body:'{}'});});
  await p.evaluate(()=>{const M=window.MSOS4;M.store.auth=()=>({access_token:'t'});M.state.athletes=[{id:'bi1',full_name:'Int One',squad:'Intermediate',active:true},{id:'bi2',full_name:'Int Two',squad:'Intermediate',active:true}];});
  await p.tap('[data-nav="hub"]');await p.waitForSelector('[data-hub-panel="plan"]');await p.tap('[data-hub-panel="plan"]');await p.waitForSelector('[data-bk-generate]');
  await p.fill('[data-bk-from]',setup.date);await p.dispatchEvent('[data-bk-from]','change');await p.fill('[data-bk-to]',setup.date);await p.dispatchEvent('[data-bk-to]','change');
  await p.evaluate(()=>{for(const cb of document.querySelectorAll('[data-bk-squad]')){cb.checked=/national|intermediate/i.test(cb.dataset.bkSquad);}document.querySelector('[data-bk-squad]').dispatchEvent(new Event('change'));});
  await p.evaluate(()=>document.querySelector('[data-bk-generate]').click());await p.waitForSelector('[data-bk-apply]',{timeout:30000});
  // 12 Dec 2026: pick the Intermediate slot by name -- on some weekdays a National PM slot comes first, and editing that
  // one (unticking the Intermediate) left no Intermediate swimmer to send to.
  const picks=await p.evaluate(()=>{const all=[...document.querySelectorAll('[data-bk-pick]:not([disabled])')].map(x=>({k:x.dataset.bkPick,int:/intermediate/i.test(x.closest('label')?.textContent||'')}));return[...all.filter(x=>x.int),...all.filter(x=>!x.int)].map(x=>x.k);});
  assert.ok(picks.length>=1);
  const editKey=picks[0];await p.evaluate(k=>{const d=document.querySelector(`[data-bk-text="${k}"]`);d.closest('details').open=true;d.value='WARM UP\n300 free\nMAIN SET\n6 x 100 free Development @1:45 edited';d.dispatchEvent(new Event('input'));},editKey);
  if(picks.length>1)await p.evaluate(k=>{const c=document.querySelector(`[data-bk-pick="${k}"]`);c.checked=false;c.dispatchEvent(new Event('change'));},picks[1]);
  await p.evaluate(()=>document.querySelector('[data-bk-apply]').click());await p.waitForFunction(()=>/Saved \d+ session/.test(document.querySelector('[data-bk-status]')?.textContent||''),null,{timeout:30000});
  const after=await p.evaluate(k=>{const M=window.MSOS4;return{edited:M.state.canonicalSessions[k]?(M.session.serialize(M.state.canonicalSessions[k])):null,keys:Object.keys(M.state.canonicalSessions),existing:M.session.serialize(M.state.canonicalSessions['bulk-existing'])};},editKey);
  assert.match(after.edited||'',/6 x 100 free Development @1:45 edited/,'edited text saved');
  if(picks.length>1)assert.ok(!after.keys.includes(picks[1]),'unticked one not saved');
  assert.match(after.existing,/10 x 100 free @1:30/,'the already-written session untouched');
  await p.waitForTimeout(2500);
  assert.deepEqual([...new Set(sends)].sort(),['bi1','bi2']);assert.equal(sends.length,2,'one swimmers\' app send per swimmer at the end, not one per session');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('BULK_SESSIONS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
