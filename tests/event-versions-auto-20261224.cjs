// 24 Dec 2026 (Andy: "I can't see any split sets"). None of his real sessions mark an event range, so a repeated
// freestyle MAIN SET set gets one from its rep length (labelled "auto"), versions show for the session's expected
// swimmers before the Roll is taken, and a rest-based set keeps "sprint more rest, distance less". Real text: his
// 7 Jan 2027 National AM session.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const SRC="WARM UP\n400 Choice\n8 x 50 (4 Kick / 4 Drill) 10sR\n4 x 100 IMO 15sr\n\nPRE SET\n6 x 50 Kick Backstroke Build @1:10 — Body line + steady build, hips up\n3 x 100 Pull Backstroke — Desc Stroke Count 1-3 15sR — Hold length, light paddles optional\n\nMAIN SET\n3 Rounds:\n  5 x 100 Threshold\n  Rest · 10 sec\n  200 Easy\n\nPOST SET\n8 x 75 Pull @1:30 Desc 1-4\n8 x 25 UW Fins @0:45\n\nWARM DOWN\n100 choice\nTOTAL 4800m";
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOSEngines?.EventVersions&&window.MSOS4?.navigationEngine,{timeout:40000});
  await p.evaluate(src=>{const M=window.MSOS4,P=M.performanceEngine;const ev={s1:[{distance:50,stroke:'Freestyle',points:600}],m1:[{distance:200,stroke:'Freestyle',points:600}],d1:[{distance:1500,stroke:'Freestyle',points:600}]};
    const orig=P.rankedEvents;P.rankedEvents=(a,...x)=>ev[a.id]||orig(a,...x);M.state.athletes=[['s1','Sam Sprint'],['m1','Mia Middle'],['d1','Dan Distance']].map(([id,full_name])=>({id,full_name,squad:'National',active:true}));M.state.eventVersionChoices={};
    const today=new Date(Date.now()+13*36e5).toISOString().slice(0,10);const s=M.parser.parse(src,{id:'evauto',date:today,dayPart:'PM',squads:['National']});M.state.canonicalSessions[s.id]=s;/* 29 Dec 2026: the coach splits the main set */const main=[];for(const b of s.blocks)if(/main/i.test(b.heading||b.title||'')){const w=xs=>{for(const x of xs||[]){if(x?.kind==='group')w(x.items);else main.push(x);}};w(b.items);}window.MSOSEngines.EventVersions.setChoice(s,main.find(x=>/Threshold/i.test(x.raw||x.text||'')),'*',true);M.state.settings.selectedSessionId=s.id;M.state.settings.view='board';M.ui.renderCurrent();},SRC);
  await p.waitForTimeout(1200);
  const r=await p.evaluate(()=>{const M=window.MSOS4,V=window.MSOSEngines.EventVersions,s=M.state.canonicalSessions.evauto;const flat=[];const walk=xs=>{for(const x of xs||[]){if(x?.kind==='group')walk(x.items);else flat.push(x);}};const by={};for(const b of s.blocks){by[b.heading||b.title]=[];walk(b.items);}
    const main=[];for(const b of s.blocks)if(/main/i.test(b.heading||b.title||'')){const w=xs=>{for(const x of xs||[]){if(x?.kind==='group')w(x.items);else main.push(x);}};w(b.items);}
    const set=main.find(x=>/Threshold/i.test(x.raw||x.text||''));const easy=main.find(x=>/Easy/i.test(x.raw||x.text||''));const kick=[];for(const b of s.blocks)if(/pre/i.test(b.heading||b.title||''))for(const x of b.items)kick.push(x);
    return{range:V.setRange(s,set)?.label,easy:V.setRange(s,easy)&&V.plan(s,easy,M.state.athletes[0]),pre:kick.map(x=>V.setRange(s,x)?.label||''),
      cards:[...document.querySelectorAll('#boardView .msos-version-card')].map(c=>c.innerText.replace(/\s+/g,' ').replace(/EDIT/g,'').trim())};});
  assert.equal(r.range,'200-400 FR · auto');assert.ok(!r.easy,'the 200 easy stays as written');assert.deepEqual(r.pre,['',''],'only MAIN SET work gets an automatic range');
  assert.ok(r.cards.some(c=>/AS WRITTEN 5×100 .*Rest · 10 sec Mia/.test(c)),'middle swimmer swims it as written: '+r.cards.join(' | '));
  assert.ok(r.cards.some(c=>/SPRINT 5×50 .*Rest · 20 sec Sam/.test(c)),'sprinter: shorter, more rest');
  assert.ok(r.cards.some(c=>/DISTANCE 3×200 .*Rest · 5 sec Dan/.test(c)),'distance: longer, less rest');
  // Andy, same evening: "an 8 minute set will now blow the whole session out for some" -- his 31 Dec Intermediate PM
  // main set had 8x25 3,3,3 @ 1:00 auto-split into 8x100 @ 4:00. Short reps get no automatic range, and any version
  // fits inside the time the set as written takes.
  const r2=await p.evaluate(()=>{const M=window.MSOS4,E=window.MSOSEngines,V=E.EventVersions;
    const s=M.parser.parse("MAIN SET\n4x25 Band fly @ 1:00\n3x50 SINGLE ARM FLY @ 1:30\n8x25 3,3,3 @ 1:00\n100 CHOICE\n6x25 FLY @ 1:00",{id:'ev31',date:'2026-12-31',dayPart:'PM',squads:['National']});
    const items=s.blocks.flatMap(b=>b.items);const auto=items.map(x=>V.setRange(s,x)?.label||'');
    const w=M.parser.parse('MAIN SET (50-100 FR)\n8 x 50 @1:00',{id:'ev50'});const it=w.blocks[0].items[0];const out={};
    E.EventVersions.setChoice(w,it,'*',true);for(const id of ['m1','d1']){const x=E.Coordinator.prescription(w,it,M.state.athletes.find(a=>a.id===id),M.state).item;out[id]={reps:x.reps,d:x.distance,c:x.cycleSeconds,win:x.reps*x.cycleSeconds};}
    return{auto,out};});
  assert.deepEqual(r2.auto,['','','','',''],'no automatic split on short reps');
  for(const k of ['m1','d1'])assert.ok(r2.out[k].win<=480,`${k} version fits the 8:00 the set takes: ${JSON.stringify(r2.out[k])}`);
  assert.equal(r2.out.m1.d,100,'middle swimmer steps 50 -> 100, not 25 -> 100');
  assert.deepEqual(errs,[]);console.log('EVENT_VERSIONS_AUTO_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
