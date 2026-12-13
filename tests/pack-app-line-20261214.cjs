'use strict';
// 14 Dec 2026 (before the holiday programmes go to every family): the PDF and email said "Your sessions are also on the swimmer
// app" to everyone, but only a couple of swimmers have the app. Proves the line shows only for a swimmer with the app (device or
// account) and is left out when it isn't known.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint&&window.MSOS4?.swimmerInviteBN?.appSwimmerIds,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;M.state.athletes=[{id:'ap1',full_name:'App Kid',squad:'National',active:true},{id:'ap2',full_name:'No App',squad:'National',active:true}];M.state.captures=[];
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const day=new Date(Date.parse(`${today}T12:00:00Z`)+3*864e5).toISOString().slice(0,10);
    const id={date:day,dayPart:'AM',squads:['National'],course:'SCM',title:'AM · National'};const s=M.parser.parse('MAIN SET\n8 x 100 Free Threshold 10sR',{...id,id:'ap'});s.id='ap';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    const X=M.swimmerInviteBN,prev=X.appSwimmerIds;
    const unknown=String(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['ap1']}));
    X.appSwimmerIds=async()=>new Set(['ap1']);
    const withApp=String(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['ap1']}));
    const without=String(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['ap2']}));
    X.appSwimmerIds=prev;return{unknown:/also on the swimmer app/.test(unknown),withApp:/also on the swimmer app/.test(withApp),without:/also on the swimmer app/.test(without)};});
  assert.equal(r.withApp,true,'a swimmer with the app is told');
  assert.equal(r.without,false,'a swimmer without the app is not');
  assert.equal(r.unknown,false,'unknown (offline / not signed in): left out');
  assert.deepEqual(errors,[]);
  console.log('PACK_APP_LINE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
