'use strict';
// 11 Dec 2026 (Andy: "Does it not show a heart rate if there's no time? ... Heart rate and the rest period that I've
// put into the set"). A swimmer with no T400 gets the aerobic engine's Rushton HR/SR guide (status 'fallback', kind
// 'hr_sr'); the swimmer PDF only printed status 'hr_sr', so the guide was dropped. Proves the swimmer PDF shows
// "HR <140" for a Development set with no T400, next to the rest he wrote.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.swimmerPackHtml,{timeout:30000});
  const html=await p.evaluate(async()=>{const M=window.MSOS4;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const d=new Date(Date.parse(`${today}T12:00:00Z`)+3*86400000).toISOString().slice(0,10);
    M.state.athletes=[{id:'nt',full_name:'No Tfour',squad:'National',active:true,sex:'F'}];M.state.trainingTestResults=[];
    const id={date:d,dayPart:'PM',squads:['National'],course:'SCM',title:'PM · National'};const s=M.parser.parse('MAIN SET\n5 x 400 Freestyle Development 10sR\n8 x 100 Free Threshold 10sR',{...id,id:'hr1'});s.id='hr1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    return M.sessionPrint.swimmerPackHtml({from:d,to:d,squads:['National'],athleteIds:['nt']});});
  const text=String(html).replace(/<[^>]+>/g,' ').replace(/&lt;/g,'<').replace(/\s+/g,' ');
  assert.match(text,/Development HR <140/,`HR guide printed when there is no T400 time: ${text.slice(text.indexOf('5'),text.indexOf('5')+300)}`);
  assert.match(text,/10s rest/,'his rest printed with it');
  assert.match(text,/Threshold HR 160–165/,'threshold: the zone and its HR band');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('PDF_HR_GUIDE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
