'use strict';
// 13 Dec 2026 (Andy's "thoughts" on Thomas Cave's holiday PDF). Proves:
// - a bulleted voice/video note is said once: its cues, not the cues plus their "Work on:" echoes;
// - a note naming a stroke ("Backstroke: check your hand entry path") never lands on an IM / mixed-stroke set;
// - no Focus on the warm-up or warm-down; a legs note never on a pull set;
// - "Drive legs more" and "More drive from the legs" are one point in What we're working on.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint,{timeout:30000});await p.waitForTimeout(600);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;M.state.athletes=[{id:'tn',full_name:'Tom Note',squad:'National',active:true}];
    const now=Date.now(),iso=d=>new Date(now-d*864e5).toISOString();
    M.state.captures=[
      {id:'cv1',athlete_id:'tn',capture_type:'video',audience:'shared',created_at:iso(2),text_content:'• Backstroke: check your hand entry path\n• Time your rotation into the stroke\n• Work on: watch your hand entry path\n• Work on: time your rotation into stroke',note:''},
      {id:'cv2',athlete_id:'tn',capture_type:'voice',audience:'shared',created_at:iso(1),text_content:'• Hold your breath through the last two strokes\n• Keep your speed into the wall\n• Work on: breathe on your third to last',note:''},
      {id:'cv3',athlete_id:'tn',capture_type:'video',audience:'shared',created_at:iso(3),text_content:'• Tom, focus on your hand entry in freestyle\n• Good you\'ve seen the video, keep thinking about it',note:''},
      {id:'meetobs-a',athlete_id:'tn',capture_type:'text',audience:'shared',created_at:iso(7),text_content:'2026 Jasi Christmas Cracker · E75 · 50 Backstroke · H1 L3 — Tom Note, 50 Backstroke, 30.54. · Single split. · Tempo too low · Work on: Drive legs more'},
      {id:'meetobs-b',athlete_id:'tn',capture_type:'text',audience:'shared',created_at:iso(8),text_content:'2026 Jasi Christmas Cracker · E67 · 50 Freestyle · H1 L8 — Tom Note, 50 Free, 26.28. · Good rhythm · Work on: More drive from the legs'}];
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});let t=Date.parse(`${today}T12:00:00Z`)+3*864e5;while(new Date(t).getUTCDay()!==1)t+=864e5;const day=new Date(t).toISOString().slice(0,10);
    const id={date:day,dayPart:'AM',squads:['National'],course:'SCM',title:'AM · National'};
    const s=M.parser.parse('WARM UP\n4 x 75 IM (25 fly / 25 bk / 25 br) 10sR\n200 Backstroke 15sR\n\nMAIN SET\n600 pull (100 free-100 #1 form)\n6 x 100 Backstroke Threshold 10sR\n4 x 50 Free @100p @1:30\n\nWARM DOWN\n200 Backstroke easy',{...id,id:'pn1'});s.id='pn1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    const html=String(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['tn']}));
    const items=[...html.matchAll(/<div class="sp-pg-item[^"]*"><p><b>([^<]*)<\/b>[\s\S]*?<\/div>/g)].map(m=>({label:m[1],notes:[...m[0].matchAll(/<p class="sp-setnote">([^<]*)<\/p>/g)].map(x=>x[1])}));
    const working=[...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(m=>m[1].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim());
    return{items,working,cover:html.split('sp-pg')[0].length?html.slice(0,html.indexOf('<article class="sp-pg"')):''};});
  const all=r.items.flatMap(i=>i.notes);
  assert.ok(!all.some(n=>/Work on:/.test(n))&&!/Work on: watch your hand entry path/.test(r.cover),'no "Work on:" echoes');
  assert.ok(/Backstroke: check your hand entry path; time your rotation into the stroke/.test(r.cover),'the cues once, joined');
  const by=l=>r.items.find(i=>i.label.startsWith(l))?.notes||[];
  assert.deepEqual(by('4 x 75 IM'),[],'no stroke note on an IM warm-up');
  assert.deepEqual(by('200 Backstroke 15sR'),[],'nothing on the warm-up');
  assert.deepEqual(by('200 Backstroke easy'),[],'nothing on the warm-down');
  assert.ok(!by('600 pull').some(n=>/legs/i.test(n)),'no legs note on a pull set');
  assert.ok(by('6 x 100 Backstroke').length>=1,'the backstroke main set carries a focus');
  const legs=(r.cover.match(/Drive legs more|More drive from the legs/g)||[]);
  assert.equal(legs.length,1,'the same point in other words is listed once');
  assert.ok(by('4 x 50 Free @100p').some(n=>/Hold your breath through the last two strokes/.test(n)),'a finish/breathing note comes back on a fast swim');
  assert.match(r.cover,/What we're working on<\/h3><ul><li>Hold your breath through the last two strokes/,'his newest training note leads the list');
  assert.ok(r.items.flatMap(i=>i.notes).length<=2,'at most two Focus lines a session');
  assert.match(r.cover,/<li>Focus on your hand entry in freestyle <small>/,'the name at the front goes; the line with nothing to coach in it is left out');
  assert.ok(!/seen the video/.test(r.cover),'no chatter');
  assert.deepEqual(errors,[]);
  console.log('PACK_NOTES_PLACEMENT_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
