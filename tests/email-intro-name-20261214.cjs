'use strict';
// 14 Dec 2026 (Andy: "do I have to put first name in brackets to trigger the actual swimmer's first name"). Proves a message he types
// gets each swimmer's name wherever it says (first name), [first name], {first}, (name) or (swimmer's name); an empty box still
// gives "Hi <first name>, here's your programme".
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.fillName,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async()=>{const M=window.MSOS4,P=M.sessionPrint;const a={id:'en',full_name:'Ella Name',squad:'National',active:true};M.state.athletes=[a];M.state.captures=[];
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const day=new Date(Date.parse(`${today}T12:00:00Z`)+3*864e5).toISOString().slice(0,10);
    const id={date:day,dayPart:'AM',squads:['National'],course:'SCM',title:'AM · National'};const s=M.parser.parse('MAIN SET\n8 x 100 Free 10sR',{...id,id:'en1'});s.id='en1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    const typed=await P.emailFor(a,{from:day,to:day,squads:['National'],intro:'Hi (first name), have a great break! [first name] and (swimmer\'s name) are ready. {first}'});
    const blank=await P.emailFor(a,{from:day,to:day,squads:['National'],intro:''});
    return{fill:P.fillName('Hey (First Name) — (name)',a,'Ella'),typed:typed?.html||typed?.text||JSON.stringify(typed),blank:blank?.html||JSON.stringify(blank)};});
  assert.equal(r.fill,'Hey Ella — Ella Name');
  assert.match(r.typed,/Hi Ella, have a great break! Ella and Ella Name are ready\. Ella/);assert.doesNotMatch(r.typed,/\(first name\)/);
  assert.match(r.blank,/Hi Ella, here's your programme|Hi Ella, here&#39;s your programme/);
  assert.deepEqual(errors,[]);
  console.log('EMAIL_INTRO_NAME_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
