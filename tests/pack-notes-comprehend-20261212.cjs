'use strict';
// 12 Dec 2026 (Andy, on Seth Knights' holiday programme: "needs to actually comprehend the message we're trying to get
// across so it's not just random garble repeated, if there's not enough info there yet leave it"). Seth's only notes were
// meet race reports ("2026 Jasi Christmas Cracker · E76 · 1500 Freestyle · H3 L8 — ...") and they were pasted on every
// freestyle set. Proves: race reports never go in a programme; a note with nothing clear to attach to isn't pinned to
// sets just because the set is freestyle; a clear note (a skill or non-free stroke) goes on its set (13 Dec: every session it fits, least-shown first);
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
    // a full race report with coaching points
    M.state.captures.push({id:'meetobs-arch',athlete_id:'sk',capture_type:'text',text_content:'2026 Jasi Christmas Cracker · E43 · 100 Freestyle · H3 L3 — Seth Knights, 100 Freestyle, 1:04.51. Heavy hand entry and legs dropping off in the third quarter were the key issues. · Out in 30.72, back in 33.79. Legs dropped off after the first half. · Heavy hand entry throughout; Legs dropped off after the first half · Work on: Drive legs through the third quarter; Fix heavy hand entry',audience:'shared',created_at:new Date(Date.now()+1000).toISOString()});
    const race=strip(await M.sessionPrint.swimmerPackHtml({from:day(0),to:day(8),squads:['Development'],athleteIds:['sk']}));M.state.captures.pop();
    M.state.captures.push({id:'c-br',athlete_id:'sk',capture_type:'video',text_content:'Breaststroke',note:'Kick narrow, heels to the bum',audience:'shared',created_at:now},
      {id:'c-free',athlete_id:'sk',capture_type:'voice',text_content:'Keep it smooth and relaxed',audience:'shared',created_at:now});
    const withNotes=strip(await M.sessionPrint.swimmerPackHtml({from:day(0),to:day(8),squads:['Development'],athleteIds:['sk']}));
    return{only,withNotes,race};});
  // later 12 Dec (Andy: "notes in a race that are really relevant. Technical cues ... skill things that we need to work on, splits and just
  // general pacing stuff's not ... extract useful information from those race notes"): the race header, splits, stroke-rate lists and
  // pacing ("too literal with step up last 500", "build the middle 500") are left out; the technique in it is kept
  assert.doesNotMatch(r.only,/E76|H3 L8|SR 37|36\.13|step up|middle 500/,'no race header, splits, rates or pacing');
  assert.match(r.only,/What we're working on Going well: nice stroke length — from the 1500 Free, 2026 Jasi Christmas Cracker/,'the strength in Seth\'s 1500 note');
  assert.doesNotMatch(r.only,/Focus:/,'a strength is not pinned to a set');
  const focus=(r.withNotes.match(/Focus: Breaststroke — Kick narrow/g)||[]).length;
  // 13 Dec (Andy: "the whole idea is to have them coming back when they need to"): supersedes once a week -- the note comes back on
  // the Br kick set, resting the session after it's shown (William's PDF had one note on every session): 2 of the 4 here
  assert.equal(focus,2,`the breaststroke note comes back every other session it fits: ${focus}`);
  assert.doesNotMatch(r.withNotes,/Focus: Keep it smooth/,'a general note is not pinned to sets just because they are freestyle');
  assert.match(r.withNotes,/What we're working on .*Keep it smooth and relaxed/,'it stays in the working-on list');
  assert.match(r.race,/What we're working on Drive legs through the third quarter — from the 100 Free, 2026 Jasi Christmas Cracker Fix heavy hand entry — from the 100 Free/,'the race\'s work-ons lead the list, with the race they came from');
  assert.doesNotMatch(r.race,/30\.72|33\.79|key issues|1:04\.51/,'times and the summary line left out');
  assert.match(r.race,/Focus: Drive legs through the third quarter \(100 Free\)/,'a race point goes on a matching set');
  assert.ok((r.race.match(/Focus: (Fix heavy hand entry|Drive legs through)/g)||[]).length>=2,'race points come back on the sets they fit');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('PACK_NOTES_COMPREHEND_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
