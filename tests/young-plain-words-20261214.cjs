'use strict';
// 14 Dec 2026 (Andy: "Younger swimmers aren't going to get the thr etc, we need it to show threshold, intensity ... plain english
// explaining, could go for the junior and intermediate"). Proves Junior/Intermediate programmes say the shorthand in words and give
// each effort set one plain line (what, how hard out of 10, how it feels); a National swimmer's programme keeps the shorthand.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const SRC='MAIN SET\n2 Rounds:\n  4 × 50 AT 10sR\n4 x 100 Dev 15sR\n200 5HR\n4 x 25 Max @0:45\n4 x 50 #1 @200p @1:15\n\nPOST SET\n8 x 50 HBS desc 1-4 msc';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.plainLabel,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async src=>{const M=window.MSOS4;M.state.athletes=[{id:'yj',full_name:'Jo Junior',squad:'Junior',active:true},{id:'yn',full_name:'Nat Senior',squad:'National',active:true}];M.state.captures=[];
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const day=new Date(Date.parse(`${today}T12:00:00Z`)+3*864e5).toISOString().slice(0,10);
    const mk=(sq,id)=>{const ident={date:day,dayPart:'PM',squads:[sq],course:'SCM',title:`PM · ${sq}`};const s=M.parser.parse(src,{...ident,id});s.id=id;s.identity={...s.identity,...ident};M.store.putSession(M.state,s);};
    mk('Junior','yj1');mk('National','yn1');
    const txt=h=>{h=String(h);return h.slice(h.lastIndexOf('<article class="sp-pg"')).replace(/<[^>]+>/g,'\n').replace(/\n\s*\n+/g,'\n');};
    const j=txt(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['Junior'],athleteIds:['yj']}));
    const n=txt(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['yn']}));
    return{j,n};},SRC);
  assert.match(r.j,/4 × 50 threshold 10 sec rest|4 x 50 threshold 10 sec rest/);
  assert.match(r.j,/Threshold · effort 7–8 out of 10 — hard but steady/);
  assert.match(r.j,/steady 15 sec rest/);assert.match(r.j,/Steady · effort 5 out of 10/);
  // 15 Dec 2026 (Andy: "it took 5HR as a breathing exercise not body position" / "5 hit reset" / "Or 5 stroke reset")
  assert.match(r.j,/200 5 stroke reset/);assert.doesNotMatch(r.j,/breathe every 5/);
  assert.match(r.j,/Max · effort 10 out of 10 — flat out/);
  assert.match(r.j,/best stroke at 200 race pace/);assert.match(r.j,/Race pace · effort 9 out of 10/);
  assert.match(r.j,/hands by sides descend \(faster each one\) 1-4 fewest strokes/);
  assert.match(r.n,/4 [×x] 50 AT 10sR/,'National keeps the shorthand');assert.doesNotMatch(r.n,/effort \d/);
  assert.deepEqual(errors,[]);
  console.log('YOUNG_PLAIN_WORDS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
