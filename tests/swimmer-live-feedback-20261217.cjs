'use strict';
// 17 Dec 2026. Andy: swimmers "see live feedback straight away so if they have their phone poolside they see it during or at the
// end of the set to work on straight away and or discuss it. Transcription of any spoken notes from voice or video, and the
// video with no sound". Proves: a note made while the page is open comes up by itself, in plain words; a group note gives its
// cue; the clip joins the words when it lands and is silent (and stays silent); Got it files it under Today's feedback and it
// does not come back on reload; "I want to talk about it" reaches the coach; raw data never shows.
// Coach side: tagging a clip "Freestyle" keeps the words spoken on it, and words are sent before the video.
const assert=require('node:assert/strict');const{chromium}=require('playwright');const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});let live=[],url='';const sent=[];
  const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Pacific/Auckland'}),p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/functions/v1/msos-swimmer-media',r=>r.fulfill({json:{url}}));
  await p.route('**/rest/v1/rpc/**',async r=>{const n=r.request().url().split('/rpc/')[1];/* 19 Dec 2026: this swimmer has agreed to the terms (engines/agreements-text.js); the terms screen has its own test */if(n==='msos_agreement_status')return r.fulfill({json:{agreed:{swimmer_terms:1},under_13:false}});if(n==='msos_swimmer_portal_snapshot')return r.fulfill({json:{athlete_id:'x',payload:{athlete:{full_name:'Thomas Tester',squad:'National'},session:{id:'s1',date:today,slot:'PM',title:'PM',metres:400,blocks:[{id:'b',label:'Main set',metres:400,items:[{id:'i',label:'4 x 100 Free',metres:400}]}]}}}});
    if(n==='msos_swimmer_live_feedback')return r.fulfill({json:live});if(n==='msos_swimmer_submit_session_action'){sent.push(JSON.parse(r.request().postData()));return r.fulfill({json:{id:'a'}});}return r.fulfill({json:[]});});
  await p.addInitScript(()=>localStorage.setItem('msos_swimmer_device_token_v1','t'));
  await p.goto(BASE+'swimmer-portal.html');await p.waitForSelector('.sp-session');assert.equal(await p.locator('#sp-live').count(),0);
  const now=()=>new Date().toISOString();
  live=[{id:'raw',type:'text',at:now(),text:'{"kind":"meet_race"}',group:false,session_id:'s1'},{id:'v1',type:'video',at:now(),block:'Main set',group:false,session_id:'s1',has_media:false,text:'Freestyle\n• Your stroke is strong with a solid bodyline\n• Push hard off every wall during your turns'}];
  await p.waitForSelector('#sp-live',{timeout:12000});let t=await p.innerText('#sp-live');
  assert.match(t,/Push hard off every wall during your turns/);assert.match(t,/Going well: your stroke is strong with a solid body line/);assert.match(t,/For you · Main set · freestyle · just now/i);assert.doesNotMatch(t,/meet_race|undefined/);
  live[1]={...live[1],has_media:true};url='data:video/mp4;base64,AAAA';await p.waitForSelector('#sp-live video',{timeout:12000});
  assert.equal(await p.evaluate(async()=>{const v=document.querySelector('#sp-live video');v.muted=false;await new Promise(r=>setTimeout(r,200));return v.muted;}),true,'silent, and stays silent');
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT});
  await p.click('[data-live-ok]');assert.equal(await p.locator('#sp-live').count(),0);assert.match(await p.innerText('.sp-today-fb'),/Push hard off every wall/);
  live=[{id:'g1',type:'voice',at:now(),block:'Main set',group:true,session_id:'s1',has_media:false,text:'• Focus on keeping your head still while you rotate\n• Your shoulder rotation is strong'},...live];
  await p.waitForSelector('#sp-live',{timeout:12000});t=await p.innerText('#sp-live');assert.match(t,/Keep your head still while you rotate/);assert.match(t,/For your group/);assert.equal(await p.locator('#sp-live audio').count(),0);
  await p.click('[data-live-talk]');await p.waitForFunction(()=>!document.querySelector('#sp-live'));assert.equal(sent[0].p_action_type,'focus_note');assert.equal(sent[0].p_payload.captureId,'g1');assert.equal(sent[0].p_payload.feeling,'Wants to talk about it');
  // 18 Dec 2026 (Andy: tagged the whole group, Seth included, "didn't land on his phone"): a clip tagged to several swimmers comes up
  // at once, then gains its words (praise too) and its video. A group note he wasn't tagged in still gives its cue and praise, no clip.
  const g2={id:'g2',type:'video',at:now(),block:'Warm up',group:true,tagged:true,session_id:'s1',has_media:false,text:'Dive start'};url='';live=[g2,...live];
  await p.waitForSelector('#sp-live',{timeout:12000});t=await p.innerText('#sp-live');assert.match(t,/New clip from your coach: Dive start/);assert.match(t,/on its way/);assert.match(t,/For your group/);
  live[0]={...g2,text:'• You have a great bodyline\n• Keep that strong kick going\n• Your breathing technique is consistent',has_media:true};url='data:video/mp4;base64,AAAA';
  await p.waitForSelector('#sp-live video',{timeout:12000});t=await p.innerText('#sp-live');assert.match(t,/Keep that strong kick going/);assert.match(t,/Going well: you have a great body line/);
  await p.click('[data-live-ok]');live=[{...g2,id:'g3',type:'text',tagged:false,text:'• You have a great bodyline'},...live];await p.waitForSelector('#sp-live',{timeout:12000});assert.match(await p.innerText('#sp-live'),/You have a great body line/);assert.equal(await p.locator('#sp-live video').count(),0);await p.click('[data-live-ok]');
  await p.reload();await p.waitForSelector('.sp-today-fb',{timeout:12000});assert.equal(await p.locator('#sp-live').count(),0,'seen notes do not pop up again');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const c=await(await b.newContext({serviceWorkers:'block'})).newPage();c.on('pageerror',e=>errors.push(e.message));await c.goto(BASE);await c.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.swimmerCues,{timeout:30000});await c.waitForTimeout(800);
  assert.deepEqual(await c.evaluate(()=>[['a','b'],[],null].map(x=>window.MSOS4.cloud.localCapture({id:'q',session_id:'s',athlete_id:x?null:'t',athlete_ids:x}).athlete_ids)),[['a','b'],[],['t']],'several tagged on another phone stay tagged');
  const r=await c.evaluate(async()=>{const M=window.MSOS4;M.state.athletes=[{id:'t',full_name:'Thomas Tester',squad:'National',active:true}];
    M.state.captures=[{id:'c1',athlete_id:'t',athlete_ids:['t'],capture_type:'video',text_content:'• Keep your body line steady',original_text:'• steady bodyline',transcript_text:'x',capture_note:'',audience:'shared',created_at:new Date().toISOString()},{id:'lost',athlete_id:'t',athlete_ids:['t'],capture_type:'video',text_content:'Freestyle',original_text:'• Great breathing, head down\n• Stroke more long and balanced',audience:'shared',created_at:new Date().toISOString()}];
    const b=document.createElement('button');b.dataset.msosCapture='c1';document.body.append(b);b.click();await new Promise(r=>setTimeout(r,500));
    const box=document.querySelector('[data-cap-note]').value;document.querySelector('[data-cap-about="Freestyle"]').click();document.querySelector('[data-cap-save]').click();const cap=M.state.captures[0];
    return{box,text:[cap.text_content,M.cloud.projectCapture(cap).note],line:M.swimmerCues.notesFor(M.state.athletes[0]).find(n=>n.id==='c1').lines[0],lost:M.swimmerCues.needsTidy(M.state.captures[1]),order:M.cloud.WRITE_ORDER};});
  assert.match(r.box,/Keep your body line steady/,'the note box shows the spoken words');assert.deepEqual(r.text,['Freestyle','• Keep your body line steady'],'topic as title, words as the note, and the cloud gets them');assert.deepEqual(r.line,{text:'Keep your body line steady',kind:'do',stroke:'Freestyle'});assert.equal(r.lost,true,'words lost earlier are picked up again');
  assert.ok(r.order.captures<r.order.media);
  assert.deepEqual(errors,[]);console.log('SWIMMER_LIVE_FEEDBACK_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
