'use strict';
// 15 Dec 2026 (Andy's Tuesday PM report: "Doesn't make sense esp 800m anp should be at least 1200"). Proves, on his session:
// "#1@200p" (no space) is race pace; "15 streamline jumps" is not 60 metres; the 15 max in "50 15 max - 35 easy" is speed;
// and a set line whose distance can't be read ("4x10p") stands on its own, marked on the Board, instead of hiding in
// the cues of the "400 easy" above it. Written as 4x100 it counts: 1,300m race pace.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const SRC=`Warm up\n200 choice \n\n4 rounds\n15 streamline jumps\n50 15 max -35 easy\n\nPre set\n200 5HR\n4x50 #1 build on 1.15\n\nMain set\n6x50 #1 @200p on 1.10\n200 easy\n4x50 #1 @200p on 1.10\n100 #1 @200p\n300 easy\n2x50 #1@200p on 1.10.\n2x100 #1 @200p on 2.20\n400 easy\n4x10p #1@200p on 2.20`;
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:900}})).newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.dosageEngine,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async src=>{const M=window.MSOS4,D=M.dosageEngine;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});
    const sys=t=>{const s=M.parser.parse(t,{date:today,dayPart:'PM',squads:['National'],id:'dr'});const d=D.session(s,M.state,{});return{s,m:Object.fromEntries(Object.entries(d.systems).filter(([,v])=>v.metres>0).map(([k,v])=>[k,v.metres]))};};
    const a=sys(src),fixed=sys(src.replace('4x10p','4x100'));
    const id={date:today,dayPart:'PM',squads:['National'],course:'SCM',title:'PM · National'};const s=a.s;s.id='dr1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);M.state.selectedSessionId='dr1';M.state.settings.view='board';M.state.settings.boardFocusMode=false;
    M.ui.renderBoard?.();await new Promise(r=>setTimeout(r,800));
    const main=s.blocks.find(x=>/main/i.test(x.title));const easy=main.items.find(i=>i.raw==='400 easy');
    return{m:a.m,fixed:fixed.m,unread:document.querySelector('[data-unread-line]')?.textContent.replace(/\s+/g,' ').trim()||'',easyCues:easy?.cues||[]};},SRC);
  assert.equal(r.m['Race pace'],900,JSON.stringify(r.m));/* 20 Dec 2026 (Andy): a build rep is a spectrum -- the last third of the 4x50 #1 build reaches top speed: 60 + 200/3 */assert.equal(Math.round(r.m['Speed / Max']),127);assert.equal(r.m['Skill / Technical'],200,'streamline jumps are not metres; 200 5HR (5 hit reset) is technique work');
  assert.equal(r.fixed['Race pace'],1300,JSON.stringify(r.fixed));
  assert.deepEqual(r.easyCues,[],'the unreadable line is not a cue on 400 easy');assert.match(r.unread,/⚠ 4x10p .*can't read the distance, not counted/);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('SESSION_DOSE_RP_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
