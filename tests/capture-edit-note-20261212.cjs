'use strict';
// 12 Dec 2026 (Andy: "I need to be able to edit notes or add notes to a voice text if it hasn't picked up the message ...
// I mentioned Alex breaststroke, but it didn't actually tag to breaststroke"). Proves the capture viewer has Edit note:
// pick what it's about and change the words; a voice note becomes "Breaststroke: ...", a video keeps the topic as its
// title and the words as its note; saved on the phone and queued for the cloud; and the swimmer's programme then puts
// that note on the breaststroke set.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:900},hasTouch:true})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.captureUI,{timeout:30000});await p.waitForTimeout(500);
  await p.evaluate(()=>{const M=window.MSOS4;M.state.athletes=[{id:'ax',full_name:'Alex Hanson',squad:'Development',active:true}];
    M.state.captures=[{id:'cv1',athlete_id:'ax',athlete_ids:['ax'],capture_type:'voice',text_content:'• Keep your eyes down, maintain a steady bodyline',audience:'shared',created_at:new Date().toISOString(),updated_at:new Date().toISOString()},
      {id:'cv2',athlete_id:'ax',athlete_ids:['ax'],capture_type:'video',text_content:'Video',note:'',audience:'shared',created_at:new Date().toISOString(),updated_at:new Date().toISOString()}];
    const btn=document.createElement('button');btn.dataset.msosCapture='cv1';btn.id='openv';document.body.appendChild(btn);const b2=document.createElement('button');b2.dataset.msosCapture='cv2';b2.id='openv2';document.body.appendChild(b2);});
  await p.evaluate(()=>document.querySelector('#openv').click());await p.waitForSelector('[data-cap-save]');
  await p.evaluate(()=>{document.querySelector('[data-cap-about="Breaststroke"]').click();const t=document.querySelector('[data-cap-note]');t.value='Keep your eyes down, steady body line through the kick';document.querySelector('[data-cap-save]').click();});
  await p.waitForTimeout(300);await p.evaluate(()=>document.querySelector('[data-close-evidence]')?.click());
  await p.evaluate(()=>document.querySelector('#openv2').click());await p.waitForSelector('[data-cap-save]');
  await p.evaluate(()=>{document.querySelector('[data-cap-about="Starts"]').click();const t=document.querySelector('[data-cap-note]');t.value='Hips up off the blocks';document.querySelector('[data-cap-save]').click();});
  await p.waitForTimeout(300);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;const c=id=>M.state.captures.find(x=>x.id===id);
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const d=new Date(Date.parse(`${today}T12:00:00Z`)+3*86400000).toISOString().slice(0,10);
    const id={date:d,dayPart:'PM',squads:['Development'],course:'SCM',title:'PM · Development'};const s=M.parser.parse('MAIN SET\n6 x 50 Br Kick @1:10\n4 x 25 dive start max @1:00',{...id,id:'ce1'});s.id='ce1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    const html=await M.sessionPrint.swimmerPackHtml({from:d,to:d,squads:['Development'],athleteIds:['ax']});
    return{voice:c('cv1').text_content,video:[c('cv2').text_content,c('cv2').note],queued:(M.state.pending||[]).filter(x=>x.table==='captures'&&['cv1','cv2'].includes(x.record?.id)).length,html:String(html).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')};});
  assert.equal(r.voice,'Breaststroke: Keep your eyes down, steady body line through the kick','voice note tagged and edited');
  assert.deepEqual(r.video,['Starts','Hips up off the blocks'],'video: topic as title, words as note');
  assert.ok(r.queued>=1,`queued for the cloud (${r.queued})`);
  assert.match(r.html,/Br Kick @1:10 300m Focus: Breaststroke: Keep your eyes down/,'the edited note lands on the breaststroke set');
  assert.match(r.html,/dive start max @1:00 100m Focus: Starts — Hips up off the blocks/,'the video note lands on the dive set');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('CAPTURE_EDIT_NOTE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
