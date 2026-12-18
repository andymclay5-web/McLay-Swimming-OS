'use strict';
// 17 Dec 2026. Andy: "Use feedback connected to the swimmer in any way to give cues and work ons like the PDFs show, tidy it
// up so it's clean and in plain language, remember this is our commercial product"; "if a note's for a whole group that
// includes the swimmer then it's relevant to them". Proves, coach app -> swimmer's phone:
//  1. Notes become short plain cues; coach-to-coach talk, transcripts and race data never do.
//  2. Connected = tagged, naming the swimmer, or a group note from a session they were in (Roll; squad when no Roll).
//     Coach-only notes, other swimmers' lines and a group they were not in never reach them.
//  3. The cue sits on a set it fits, not on the warm-up; a "last 50" race point never sits on an easy set.
//  4. The swimmer page shows the cue on the set and the clean card, and no raw race record anywhere.
//  5. A typed note (capture_note on the phone) reaches the PDF too.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await(await b.newContext({serviceWorkers:'block',timezoneId:'Pacific/Auckland'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.swimmerCues&&window.MSOS4?.swimmerInviteBN&&window.MSOS4?.sessionPrint,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async()=>{const M=window.MSOS4,C=M.swimmerCues;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'}),day=n=>new Date(Date.parse(`${today}T12:00:00Z`)+n*864e5).toISOString().slice(0,10),at=h=>new Date(Date.now()-h*36e5).toISOString();
    M.state.athletes=[{id:'luke',full_name:'Luke Tester',squad:'National',active:true},{id:'will',full_name:'William Sample',squad:'National',active:true},{id:'away',full_name:'Ada Absent',squad:'National',active:true},{id:'jun',full_name:'Juno Small',squad:'Intermediate',active:true}];
    const mk=(sid,n,squads,txt)=>{const id={date:day(n),dayPart:'PM',squads,course:'LCM',title:'PM'};const s=M.parser.parse(txt,{...id,id:sid});s.id=sid;s.identity={...s.identity,...id};M.store.putSession(M.state,s);return s;};
    mk('s-past',-1,['National'],'MAIN SET\n8 x 100 Free Threshold 10sR');mk('s-noroll',-1,['Intermediate'],'MAIN SET\n4 x 100 Free 10sR');
    for(const k of[1,2,3])mk(`s-${k}`,k,['National'],'WARM UP\n400 Freestyle\n\nMAIN SET\n400 Freestyle Regeneration 10sR\n6 x 100 Freestyle Overload 10sR\n4 x 50 Breaststroke Kick @1:10\n4 x 50 Freestyle MAX @2:00\n\nWARM DOWN\n200 Easy');
    mk('s-int',1,['Intermediate'],'MAIN SET\n6 x 100 fr OL 10sR');
    M.state.attendance=[{session_id:'s-past',athlete_id:'luke',status:'present'},{session_id:'s-past',athlete_id:'will',status:'present'},{session_id:'s-past',athlete_id:'away',status:'absent'}];
    const cap=(id,who,x,o={})=>({id,session_id:'s-past',athlete_id:who||null,athlete_ids:who?[who]:[],capture_type:'text',text_content:x,title:x,capture_note:'',audience:'shared',created_at:at(5),from_cloud:true,...o});
    const race={kind:'meet_race',meet:'2026 Test Meet',distance:200,stroke:'Freestyle',heat:1,lane:4,stroke_rate:Array(60).fill('38.5').join(' / '),race_report:{distance:200,rows:[{at:50,split:30.1,total:30.1},{at:100,split:33.2,total:63.3}],final:null},race_summary:{summary:'Luke, 200 Free.',focus:['x'],swimmer:{summary:'You held a strong first half.',focus:['Hold leg drive through the last 50'],technique:['You kept nice length on the stroke']}}};
    M.state.captures=[cap('c1','luke','Freestyle: • Focus on making your hand entry cleaner after you breathe\n• William, push hard off the wall'),
      cap('c2',null,'• Focus on keeping your head still while you rotate\n• Your shoulder rotation is strong',{created_at:at(3)}),
      cap('c3','luke','Free',{capture_type:'video',media_path:'x/y',capture_note:'Need to find more connection and drive from legs',created_at:at(30)}),
      cap('c4','luke','Lazy on the walls, sort it out',{audience:'coach'}),
      cap('c5','luke','Good discussion this morning about goals. He\'s looking for advice on where to aim'),
      cap('c6',null,'• Tuck your legs through tumble turns',{session_id:'s-noroll'}),
      cap('meetobs-1','luke','2026 Test Meet · E20 · 200 Freestyle · H1 L4 — 🎙 Okay, William turned 35 28',{session_id:'',capture_note:JSON.stringify(race),meet_race:race}),
      cap('meetobs-2','luke','2026 Test Meet · E21 · 100 Freestyle · H1 L4 — 🎙 Okay then',{session_id:'',capture_note:JSON.stringify({kind:'meet_race',meet:'2026 Test Meet',distance:100,stroke:'Freestyle'})})];
    const A=id=>M.state.athletes.find(a=>a.id===id),card=id=>M.raceElementsUI.portalWorkingOn(A(id)),sess=async id=>M.swimmerInviteBN.sessionsForAsync(A(id));
    const pay=(await M.swimmerInviteBN.payloadForAsync(A('luke'),()=>{},99999)).payload;pay.workingOn=card('luke');pay.reports=null;
    const before=C.signature(A('luke'));const pdf=String(await M.sessionPrint.swimmerPackHtml({from:day(1),to:day(3),squads:['National'],athleteIds:['luke']})).replace(/<[^>]+>/g,' ');
    const clean=x=>C.cleanLine(x,{own:'Luke'});
    const words={a:clean('Remember to put your head down earlier after your breath')?.text,b:clean('You can be softer on your hand entry in Freestyle')?.text,c:clean('Your front quadrant needs to be stronger')?.text,d:clean('Focus on rotating and extending')?.text,e:clean("I'd like it to be tighter out front"),f:clean("Recorder didn't capture what you said"),g:clean('SR 37 / 38 · splits 34.66'),h:clean('Luke, focus on your hand entry')?.text};
    // the one-at-a-time tidy of an older typed note keeps the coach's own words
    M.state.captures.push(cap('c9','away','Free',{capture_note:'I notice the cross over kick happening here',created_at:at(40)}));const was={r:M.cloud.ready,c:M.intake.cleanNote,s:M.cloud.stageCapture};let asked='';M.cloud.ready=()=>true;M.cloud.stageCapture=()=>{};M.intake.cleanNote=async t=>{asked=t;return{notes:[],swimmerNotes:['Keep your kick straight, without crossing over']};};
    M.state.captures=M.state.captures.filter(c=>c.id!=='c3');const tid=await C.tidyBacklog(),again=await C.tidyBacklog();const c9=M.state.captures.find(c=>c.id==='c9');const tidied={tid,again,asked,sw:c9.swimmer_text,note:c9.capture_note,line:C.notesFor(A('away'))[0]?.lines[0]?.text};Object.assign(M.cloud,{ready:was.r,stageCapture:was.s});M.intake.cleanNote=was.c;
    return{words,luke:pay.workingOn,will:card('will'),away:C.notesFor(A('away')).filter(n=>n.id!=='c9'),jun:card('jun'),sessions:pay.sessions,junS:await sess('jun'),pay,pdf,tidied,sig:before};});
  assert.deepEqual(r.words,{a:'Put your head down earlier after your breath',b:'Be softer on your hand entry in freestyle',c:'Make the front of your stroke stronger',d:'Rotate and extend',e:null,f:null,g:null,h:'Work on your hand entry'});
  const luke=JSON.stringify(r.luke);
  assert.match(luke,/Make your hand entry cleaner after you breathe/);assert.match(luke,/Find more connection and drive from your legs/,'typed note');assert.match(luke,/Keep your head still while you rotate/,'group note from a session he was in');
  assert.match(luke,/Hold leg drive through the last 50/);assert.match(luke,/Squad note/);
  assert.doesNotMatch(luke,/William|Lazy|discussion|38\.5|🎙|H1 L4|shoulder rotation/,luke);
  assert.match(r.luke.lines[0].head,/hand entry/,'his own newest note leads, ahead of the group note');
  assert.match(JSON.stringify(r.will),/Push hard off the wall/,'a line that names William is his');assert.doesNotMatch(JSON.stringify(r.will),/hand entry/);
  assert.equal(r.away.length,0,'not on the Roll: the group note is not hers');
  assert.match(JSON.stringify(r.jun),/Tuck your legs through tumble turns/,'no Roll taken: the squad down for the session');
  const cues=r.sessions.flatMap(s=>s.blocks.flatMap(bl=>bl.items.filter(i=>i.coach?.cue).map(i=>({b:bl.label,l:i.label,c:i.coach.cue}))));
  assert.ok(cues.length>=3,JSON.stringify(cues));assert.ok(cues.every(x=>!/warm/i.test(x.b)),'never on the warm-up');
  assert.ok(cues.filter(x=>/last 50/.test(x.c)).every(x=>/MAX/i.test(x.l)),JSON.stringify(cues));
  assert.ok(r.junS.some(s=>s.blocks.some(bl=>bl.items.some(i=>/effort 6–7 out of 10/.test(i.coach?.plain||'')&&/strong/.test(i.coach?.label||'')))),'younger squads: plain words');
  assert.match(r.pdf,/Find more connection and drive from your legs/,'the typed note reaches the PDF');assert.doesNotMatch(r.pdf,/William/);
  assert.doesNotMatch(JSON.stringify([r.pay.sharedEvidence,r.pay.races]),/meet_race|🎙|William|38\.5 \/ 38\.5/);
  assert.equal(r.pay.races.notes.length,1,'an empty race card is not shown');assert.equal(r.pay.races.notes[0].seconds,null,'100m of splits is not a 200 time');
  assert.equal(r.tidied.tid,'c9');assert.equal(r.tidied.again,null,'once each');assert.equal(r.tidied.note,'I notice the cross over kick happening here','his words unchanged');assert.equal(r.tidied.line,'Keep your kick straight, without crossing over');
  // the swimmer's phone
  const sp=await(await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})).newPage();sp.on('pageerror',e=>errors.push(e.message));
  await sp.route('**/rest/v1/rpc/**',async route=>{const name=route.request().url().split('/rpc/')[1];/* 19 Dec 2026: this swimmer has agreed to the terms (engines/agreements-text.js); the terms screen has its own test */if(name==='msos_agreement_status')return route.fulfill({json:{agreed:{swimmer_terms:1},under_13:false}});if(name==='msos_swimmer_portal_snapshot')return route.fulfill({json:{athlete_id:'luke',payload:r.pay,new_shared:[{id:'meetobs-9',type:'text',title:'2026 Test Meet · E9 · 50 Free — 🎙 raw',text:'{"kind":"meet_race"}',created_at:new Date().toISOString()},{id:'n1',type:'text',title:'',text:'• William, nice work\n• Keep your hips high',created_at:new Date().toISOString()}]}});return route.fulfill({json:[]});});
  await sp.addInitScript(()=>{localStorage.setItem('msos_swimmer_device_token_v1','t');});
  await sp.goto(BASE+'swimmer-portal.html');await sp.waitForSelector('.sp-session .sp-cue',{timeout:15000});
  const t1=await sp.evaluate(()=>document.querySelector('#portal').innerText);assert.match(t1,/Your cue/);if(process.env.SHOT)await sp.screenshot({path:process.env.SHOT,fullPage:true});
  let all=t1;for(const tab of['progress','racing','coach']){await sp.click(`.sp-bottom [data-tab="${tab}"]`);all+=await sp.evaluate(()=>document.querySelector('#portal').innerText);}
  assert.doesNotMatch(all,/meet_race|🎙|William|undefined|\[object|H1 L4/);assert.match(all,/Keep your hips high/);
  assert.equal(await sp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'nothing runs off the side');
  assert.deepEqual(errors,[]);console.log('SWIMMER_CUES_APP_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
