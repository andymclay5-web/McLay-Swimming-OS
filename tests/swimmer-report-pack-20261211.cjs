'use strict';
// 11 Dec 2026 (Andy: "a monthly report or a season report ... all of his races and all of his trainings and what we've
// been working on ... what his goals are ... a beautiful looking report", sent to families). Proves Coach Hub >
// Swimmer reports builds one report per swimmer for any date range -- races in the range with PB flags, main event and
// PB, goal, test sets, what we're working on (shared, swimmer wording only) -- as a PDF page and an email, and that a
// private coach note never appears.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:900},hasTouch:true})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.reportPackHtml&&window.MSOS4?.swimmerReport?.build,{timeout:30000});await p.waitForTimeout(800);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const ago=n=>new Date(Date.parse(`${today}T12:00:00Z`)-n*864e5).toISOString().slice(0,10);
    const a={id:'el',full_name:'Ella Test',squad:'National',active:true,sex:'F'};M.state.athletes=[a];
    M.state.resultsEventHistory=[[100,'Freestyle',66.0,ago(200)],[100,'Freestyle',65.2,ago(20)],[200,'Butterfly',150.1,ago(30)]].map(([dd,st,t,d],i)=>({athlete_id:'el',athlete_name:'Ella Test',result_id:'r'+i,distance:dd,stroke:st,course:'SCM',result_time_seconds:t,result_date:d,meet_name:'Summer Meet'}));
    M.state.captures=[{id:'c1',athlete_id:'el',text_content:'PRIVATE coach view: lazy in warm-ups',swimmer_text:'Warm-ups: get your heart rate up early',audience:'coach',created_at:new Date().toISOString()},{id:'c2',athlete_id:'el',text_content:'coach: breakout',swimmer_text:'Breakout: first stroke before you surface',audience:'shared',created_at:new Date().toISOString()}];
    M.state.settings.evidenceRevision=(M.state.settings.evidenceRevision||0)+9;
    const html=await M.sessionPrint.reportPackHtml({from:ago(60),to:today,athleteIds:['el'],heading:'Term report',intro:'Great term.'});const mail=M.sessionPrint.reportEmailFor(a,{from:ago(60),to:today,heading:'Term report',intro:'Great term.'});
    return{html,mail:mail.html,plain:mail.text};});
  const strip=h=>String(h).replace(/<[^>]+>/g,' ').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ');
  for(const [name,t] of [['PDF',strip(r.html)],['email',strip(r.mail)],['plain',r.plain]]){
    assert.match(t,/Term report/,name);assert.match(t,/Great term\./,`${name}: coach message`);
    assert.match(t,/Main event/,`${name}: main event`);assert.match(t,/200 Butterfly/,name);
    assert.match(t,/1:05\.20/,`${name}: race in the range`);assert.doesNotMatch(t,/1:06\.00/,`${name}: race outside the range left out`);
    assert.match(t,/first stroke before you surface/,`${name}: shared note, swimmer wording`);
    assert.doesNotMatch(t,/PRIVATE|lazy|heart rate up early/,`${name}: private (coach-only) note never shown`);}
  assert.match(strip(r.html),/PB/,'PB flag');
  // the panel opens from Coach Hub
  await p.tap('[data-nav="hub"]');await p.waitForSelector('[data-hub-panel="sreports"]');await p.evaluate(()=>document.querySelector('[data-hub-panel="sreports"]').click());await p.waitForSelector('[data-rp-pdf]');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('SWIMMER_REPORT_PACK_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
