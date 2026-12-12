'use strict';
// 12 Dec 2026 (Andy, on Seth Knights' holiday programme: "needs to actually comprehend the message we're trying to get
// across so it's not just random garble repeated, if there's not enough info there yet leave it"). Seth's only notes were
// meet race reports ("2026 Jasi Christmas Cracker · E76 · 1500 Freestyle · H3 L8 — ...") and they were pasted on every
// freestyle set. Proves: race reports never go in a programme; a note with nothing clear to attach to isn't pinned to
// sets just because the set is freestyle; a clear note (a skill or non-free stroke) goes on its set at most once a week;
// and with nothing usable, the programme shows no focus lines and no "working on" section at all.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.swimmerPackHtml,{timeout:30000});await p.waitForTimeout(600);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});
    // the Monday at least 3 days ahead, then that week and the next
    let t=Date.parse(`${today}T12:00:00Z`)+3*864e5;while(new Date(t).getUTCDay()!==1)t+=864e5;const day=n=>new Date(t+n*864e5).toISOString().slice(0,10);
    M.state.athletes=[{id:'sk',full_name:'Seth Knights',squad:'Development',active:true}];
    const now=new Date().toISOString();
    M.state.captures=[{id:'meetobs-flbr5e',athlete_id:'sk',capture_type:'text',text_content:'2026 Jasi Christmas Cracker · E76 · 1500 Freestyle · H3 L8 — Nice stroke length, too literal with step up',audience:'shared',created_at:now},
      {id:'meetobs-1w00ka2',athlete_id:'sk',capture_type:'text',text_content:'2026 Jasi Christmas Cracker · E20 · 800 Freestyle · H3 L3 — SR 37 / 37 / 36 / 37',audience:'shared',created_at:now}];
    const mk=(n,part,txt)=>{const id={date:day(n),dayPart:part,squads:['Development'],course:'SCM',title:`${part} · Development`};const s=M.parser.parse(txt,{...id,id:`sk${n}${part}`});s.id=`sk${n}${part}`;s.identity={...s.identity,...id};M.store.putSession(M.state,s);};
    const main='WARM UP\n400 Freestyle\n\nMAIN SET\n5 Rounds:\n  200 Overload 10sR\n  100 Threshold 10sR\n\nPOST SET\n6 x 50 Br Kick @1:10';
    mk(0,'AM',main);mk(1,'PM',main);mk(2,'AM',main);mk(7,'AM',main);
    const strip=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
    const only=strip(await M.sessionPrint.swimmerPackHtml({from:day(0),to:day(8),squads:['Development'],athleteIds:['sk']}));
    M.state.captures.push({id:'c-br',athlete_id:'sk',capture_type:'video',text_content:'Breaststroke',note:'Kick narrow, heels to the bum',audience:'shared',created_at:now},
      {id:'c-free',athlete_id:'sk',capture_type:'voice',text_content:'Keep it smooth and relaxed',audience:'shared',created_at:now});
    const withNotes=strip(await M.sessionPrint.swimmerPackHtml({from:day(0),to:day(8),squads:['Development'],athleteIds:['sk']}));
    return{only,withNotes,focus:M.sessionPrint.swimmerFocus(M.state.athletes[0])};});
  assert.doesNotMatch(r.only,/Jasi|E76|H3 L8|SR 37/,'meet race reports never go in the programme');
  assert.doesNotMatch(r.only,/Focus:/,'nothing usable: no focus lines');assert.doesNotMatch(r.only,/What we're working on/,'and no working-on section');
  const focus=(r.withNotes.match(/Focus: Breaststroke — Kick narrow/g)||[]).length;
  assert.equal(focus,2,`the breaststroke note goes on the Br kick set once a week (2 weeks), not every session: ${focus}`);
  assert.doesNotMatch(r.withNotes,/Focus: Keep it smooth/,'a general note is not pinned to sets just because they are freestyle');
  assert.match(r.withNotes,/What we're working on .*Keep it smooth and relaxed/,'it stays in the working-on list');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('PACK_NOTES_COMPREHEND_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
