'use strict';
// 15 Dec 2026 (Andy, from Kaleb's feedback on the holiday PDFs: "where it says the number of rounds ... that writing's a bit
// small, needs to be a bit more bold ... bigger, clearer. Probably on the board we need that to be a bit more clear as well").
// Proves the round count is bigger and bolder than the set lines in the PDF pack, and a readable size on the Board.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:900}})).newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async()=>{const M=window.MSOS4,P=M.sessionPrint;const a={id:'rb',full_name:'Kaleb Brown',squad:'National',active:true};M.state.athletes=[a];M.state.captures=[];
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const id={date:today,dayPart:'AM',squads:['National'],course:'SCM',title:'AM · National'};
    const s=M.parser.parse('Main set\n3 rounds\n4 x 100 Free 10sR\n100 easy',{...id,id:'rb1'});s.id='rb1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);M.state.selectedSessionId='rb1';M.state.settings.view='board';M.state.settings.boardFocusMode=false;
    M.ui.renderBoard?.();await new Promise(r=>setTimeout(r,600));const bl=document.querySelector('.msos-round-label');const board=bl?parseFloat(getComputedStyle(bl).fontSize):0;
    const h=await P.swimmerPackHtml({from:today,to:today,squads:['National'],athleteIds:['rb']});P.showPrintView?.(h,'t');await new Promise(r=>setTimeout(r,500));
    const rd=document.querySelector('.sp-rounds'),it=document.querySelector('.sp-pg-item p b');const cs=rd&&getComputedStyle(rd);
    return{board,rounds:cs?parseFloat(cs.fontSize):0,weight:cs?Number(cs.fontWeight):0,item:it?parseFloat(getComputedStyle(it).fontSize):0,text:rd?.textContent.replace(/\s+/g,' ').trim()};});
  assert.ok(r.board>=12,`Board round label ${r.board}px`);
  assert.ok(r.rounds>=15&&r.rounds>r.item,`PDF round count ${r.rounds}px vs set line ${r.item}px`);assert.ok(r.weight>=800);assert.match(r.text,/3 Rounds/i);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('ROUNDS_LABEL_BOLD_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
