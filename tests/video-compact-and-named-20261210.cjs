'use strict';
// 10 Dec 2026 (Andy: video notes "took the whole space" beside the capture; "capture, pick up the name I'm saying, pick
// up the notes ... backup to no name recognised"). The Board chip shows name + a short title; the clip's own screen has
// the note as bullets and "Add swimmer" when no name was heard; Video goes straight to the camera and a clip with no
// swimmer picked saves without the title step.
const assert=require('node:assert/strict');const fs=require('node:fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.correct?.transcribeVideoCapture&&window.MSOS4?.boardEngine,{timeout:30000});
  const r=await p.evaluate(async()=>{const M=window.MSOS4,C=M.correct;M.state.athletes=[{id:'ar',full_name:'Archie Cave',active:true}];M.state.captures=[];
    const wav=new Blob([new Uint8Array(100)],{type:'audio/wav'});
    M.intake.transcribe=async()=>({rawText:'nobody named, great streamline off every wall, work on the breakout kick',notes:['Great streamline off every wall today','Work on: breakout kick'],swimmerNotes:['Great streamline off every wall today','Next: a stronger breakout kick'],swimmers:[]});
    const cap={id:'cv1',capture_type:'video',title:'',text_content:'',created_at:new Date().toISOString()};M.state.captures.push(cap);
    await C.transcribeVideoCapture(cap,{wav});
    return{title:cap.title,needs:cap.needs_swimmer,text:cap.text_content};});
  assert.equal(r.title,'Great streamline off every wall today','a short title from the first point');assert.equal(r.needs,true,'no name heard: marked');
  // the Board chip
  const chip=await p.evaluate(()=>{const M=window.MSOS4;const s=M.parser.parse('Main set\n4x50 free',{date:new Date().toISOString().slice(0,10),dayPart:'PM',squads:['National'],course:'SCM'});M.store.putSession(M.state,s);
    const c=M.state.captures[0];c.session_id=s.id;const html=M.boardEngine?.evidenceStrip?M.boardEngine.evidenceStrip([c]):'';return html;});
  if(chip){assert.match(chip,/Add swimmer\? · Great streamline off ever…/);assert.doesNotMatch(chip,/breakout/,'the full note stays off the Board');}
  const src=fs.readFileSync('engines/board.js','utf8');assert.match(src,/name and a short title only/);
  // the clip screen
  const ui=fs.readFileSync('engines/capture-ui.js','utf8');assert.match(ui,/msos-evidence-notes/);assert.match(ui,/data-evidence-add-swimmer/);assert.match(ui,/if\(quick\)\{pending\.hidden=true;save\.click\(\);\}/);
  assert.match(ui,/video\.hidden=false;video\.textContent='Video';video\.onclick=/);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('VIDEO_COMPACT_AND_NAMED_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
