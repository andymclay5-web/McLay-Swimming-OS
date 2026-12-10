'use strict';
// 10 Dec 2026 (Andy: Christmas break -- "give out sessions for everyone ... generate PDFs of workouts that I can
// distribute and ... get as many people on the app ... sessions all loaded in, ready to go"). Proves:
//  1. Sessions written weeks ahead all reach the swimmer's app: the publish window is counted from the real NZ
//     date (not the session open on the coach's phone) and runs six weeks ahead. Before: 10 days / 8 sessions,
//     counted from the open session -- writing a January session last left only January on the swimmer's app.
//  2. The session-save auto-publish sends that whole list, and "Send to the swimmers' app" sends every swimmer.
//  3. Coach Hub > Session PDFs lists the sessions in the range, and the Squad and Swimmer PDFs build one page per
//     session (cover schedule first) in the print view with a Save as PDF / Print button.
//  4. The swimmer app opens on today's or the next session, not the first in the list.
const assert=require('node:assert/strict');const fs=require('node:fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:412,height:880},hasTouch:true});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const published=[];
  await p.route('**/rest/v1/rpc/msos_publish_swimmer_payload',async r=>{published.push(JSON.parse(r.request().postData()||'{}'));await r.fulfill({status:200,contentType:'application/json',body:'{}'});});
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.swimmerInviteBN?.publishSessionsToSquads&&window.MSOS4?.swimmerTrainingBG,{timeout:30000});
  const setup=await p.evaluate(()=>{const M=window.MSOS4;
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const add=n=>new Date(Date.parse(`${today}T12:00:00Z`)+n*86400000).toISOString().slice(0,10);
    M.state.athletes=[{id:'hp-a',full_name:'Holly Pack',squad:'Development',active:true},{id:'hp-b',full_name:'Harry Pack',squad:'Development',active:true},{id:'hp-n',full_name:'Nat Other',squad:'National',active:true}];
    M.store.auth=()=>({access_token:'test-token'});
    const days=[1,3,5,8,10,12,15,19,22,26,30,35];const ids=[];
    for(const d of days){const s=M.parser.parse('WARM UP\n400 free\nMAIN SET\n8 x 100 free @1:30\nfocus on breakouts',{date:add(d),dayPart:'AM',squads:['Development'],course:'SCM'});s.id=`hp-${d}`;s.identity={...s.identity,date:add(d),dayPart:'AM',squads:['Development']};M.store.putSession(M.state,s);ids.push(s.id);}
    const far=M.parser.parse('MAIN SET\n4 x 100 free',{date:add(60),dayPart:'AM',squads:['Development'],course:'SCM'});far.id='hp-far';far.identity={...far.identity,date:add(60),dayPart:'AM',squads:['Development']};M.store.putSession(M.state,far);
    // The coach was last writing a January session: it is the open one.
    M.state.settings.selectedSessionId='hp-35';M.store.save(M.state);
    return{today,ids,add35:add(35)};});
  // 1. the window
  const ids=await p.evaluate(async()=>{const M=window.MSOS4,a=M.state.athletes[0];const list=await M.swimmerInviteBN.sessionsForAsync(a);return list.map(s=>s.id);});
  assert.deepEqual(ids,setup.ids,`every Development session from tomorrow to day 35 reaches the swimmer, in date order, none at day 60: ${ids}`);
  const short=await p.evaluate(()=>window.MSOS4.swimmerTrainingBG.candidateSessionsFor(window.MSOS4.state.athletes[0]).length);
  assert.ok(short<=8,'the default short list (Generate fast path) stays short');
  // 2. auto-publish on save + squad send
  await p.waitForTimeout(1500);
  const auto=published.filter(x=>x.p_athlete_id==='hp-a').pop();
  assert.ok(auto,'saving a session publishes to the squad swimmers');
  assert.equal(auto.p_payload.sessions.length,12,'the save publish carries the whole break');
  assert.ok(!published.some(x=>x.p_athlete_id==='hp-n'),'another squad is not touched');
  published.length=0;
  const sent=await p.evaluate(()=>window.MSOS4.swimmerInviteBN.publishSessionsToSquads(['Development']));
  assert.deepEqual({ok:sent.ok,failed:sent.failed,total:sent.total},{ok:2,failed:0,total:2});
  assert.deepEqual(published.map(x=>x.p_athlete_id).sort(),['hp-a','hp-b']);
  assert.ok(published.every(x=>x.p_payload.sessions.length===12&&!('performance'in x.p_payload)),'session part only (the publish merges; results stay)');
  // 3. Coach Hub screen + PDFs
  await p.tap('[data-nav="hub"]');await p.waitForSelector('[data-hub-panel="pack"]');await p.tap('[data-hub-panel="pack"]');
  await p.waitForSelector('[data-pack-list]');
  await p.fill('[data-pack-to]',setup.add35);await p.dispatchEvent('[data-pack-to]','change');
  await p.waitForFunction(()=>/12 sessions/.test(document.querySelector('[data-pack-list]')?.textContent||''));
  await p.tap('[data-pack-squad-pdf]');await p.waitForSelector('#msos-print-root [data-print-go]');
  const squad=await p.evaluate(()=>({pages:document.querySelectorAll('#msos-print-root .sp-pg').length,cover:document.querySelector('#msos-print-root .sp-cover')?.innerText||'',first:document.querySelectorAll('#msos-print-root .sp-pg')[1]?.innerText||'',printing:document.body.classList.contains('msos-printing')}));
  assert.equal(squad.pages,13,'cover + one page per session');assert.match(squad.cover,/12\s+sessions/i);assert.match(squad.first,/8 x 100 free @1:30/,'the coach\'s own lines');assert.match(squad.first,/MAIN SET/i);assert.ok(squad.printing);
  const css=await p.evaluate(()=>document.getElementById('msos-print-style').textContent);assert.match(css,/@media print[\s\S]*body\.msos-printing>\*:not\(#msos-print-root\)\{display:none/);assert.match(css,/break-after:page/);
  await p.tap('[data-print-close]');assert.equal(await p.$('#msos-print-root'),null);
  await p.selectOption('[data-pack-athlete]','*');await p.tap('[data-pack-swimmer-pdf]');await p.waitForSelector('#msos-print-root [data-print-go]',{timeout:20000});
  const sw=await p.evaluate(()=>({pages:document.querySelectorAll('#msos-print-root .sp-pg').length,text:document.querySelector('#msos-print-root').innerText}));
  assert.equal(sw.pages,26,'two swimmers: cover + 12 sessions each');assert.match(sw.text,/Holly Pack/);assert.match(sw.text,/Harry Pack/);assert.doesNotMatch(sw.text,/Nat Other/);
  await p.tap('[data-print-close]');
  assert.ok(await p.$('[data-pack-send]'),'owner sees Send to the swimmers\' app');
  // 4. swimmer app opens on the next session
  const src=fs.readFileSync('swimmer-portal.js','utf8');assert.match(src,/const next=today\?list\.find\(s=>String\(s\.date\|\|''\)\.slice\(0,10\)>=today\):null;if\(next\)return next;/);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('SESSION_PRINT_HOLIDAY_PACK_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
