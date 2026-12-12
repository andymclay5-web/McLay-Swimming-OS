'use strict';
// 11 Dec 2026 (Andy, on Matthew Callow's holiday PDF: "Want to see notes show on sets I'm not seeing number of rounds").
// Proves the swimmer PDF and email: (1) head a repeat group with "N Rounds" and its total, each set showing one round's
// metres; (2) put a shared capture note on the set it is about (breaststroke kick note on the Br kick set, starts note on
// the dive set) once per session; (3) print a set's rest once (not "10s rest" and "Rest · 10 sec"); and that
// "1x #1 dive start 50 max" counts 50m.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.swimmerPackHtml,{timeout:30000});await p.waitForTimeout(600);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const d=new Date(Date.parse(`${today}T12:00:00Z`)+3*86400000).toISOString().slice(0,10);
    const a={id:'el',full_name:'Ella Test',squad:'National',active:true,sex:'F'};M.state.athletes=[a];
    M.state.captures=[{id:'c3',athlete_id:'el',capture_type:'video',text_content:'Breaststroke',note:'Want to see more drive into recovery, timing of kick',audience:'shared',created_at:new Date().toISOString()},{id:'c4',athlete_id:'el',capture_type:'video',text_content:'Starts',note:'Get your hips up off the blocks',audience:'shared',created_at:new Date().toISOString()},{id:'c5',athlete_id:'el',text_content:'Private',note:'PRIVATE kick note',audience:'coach',created_at:new Date().toISOString()},{id:'meetobs-x1',athlete_id:'el',text_content:'2026 Jasi Christmas Cracker · E12 · 200 IM · H2 L4 — ',note:'Great swim today at the meet. Fly was controlled and the back half was strong, the breaststroke turn was slow and the free was a little flat, splits 33.1 / 40.2 / 48.9 / 36.0 so lots to work on over summer with turns.',audience:'shared',created_at:new Date().toISOString()}];
    const id={date:d,dayPart:'PM',squads:['National'],course:'SCM',title:'PM · National'};const s=M.parser.parse('WARM UP\n4 x 50 Br Kick drill 10sR\n\nMAIN SET\n2 Rounds:\n  4 x 100 AT 10sR\n  6 x 50 Br Kick @1:10\n  100 Easy\n\nPOST SET\n4 x 25 dive start max @1:00\n5 x 100 #1 Threshold\nRest · 10 sec',{...id,id:'fx1'});s.id='fx1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    const html=await M.sessionPrint.swimmerPackHtml({from:d,to:d,squads:['National'],athleteIds:['el']});const mail=await M.sessionPrint.emailFor(a,{from:d,to:d,squads:['National']});
    const dive=M.parser.parse('MAIN SET\n1x #1 dive start 50 max',{id:'dv'});return{html,mail:mail.html,dive:M.session.total(dive)};});
  const strip=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  for(const [name,t] of [['PDF',strip(r.html)],['email',strip(r.mail)]]){
    assert.match(t,/2 Rounds 1,600m/,`${name}: rounds header with its total`);assert.match(t,/4 × 100 AT 10sR 400m|4 x 100 AT 10sR 400m/,`${name}: one round's metres on the set`);
    assert.match(t,/Br Kick @1:10 300m Focus: Breaststroke — Want to see more drive/,`${name}: breaststroke note on the Br kick set`);
    assert.match(t,/dive start max @1:00 100m Focus: Starts — Get your hips up/,`${name}: starts note on the dive set`);
    assert.doesNotMatch(t,/Rest · 10 sec/,`${name}: rest printed once`);
    // 11 Dec (later): "the focus stuff should be on the main set" and meet notes "too much ... needs shortened"
    assert.doesNotMatch(t,/Br Kick drill 10sR 200m Focus/,`${name}: the breaststroke note goes on the main set, not the warm-up`);
    // 12 Dec: a meet race report is race evidence, not a training focus -- left out of programmes entirely
    assert.doesNotMatch(t,/splits 33\.1|Great swim today at the meet/,`${name}: meet race report left out`);assert.doesNotMatch(t,/PRIVATE/,`${name}: coach-only note never`);}
  assert.equal(r.dive,50,'"1x #1 dive start 50 max" is 50m');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('PACK_ROUNDS_SETNOTES_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
