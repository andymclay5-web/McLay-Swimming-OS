'use strict';
// 1 Jan 2027 (Andy, pasting a swimmer's report page: "what's wrong with it from a coach or swimmer perspective"). Shapes are
// from that page; the swimmer is made up.
//  1. One 800 recorded three times is one race: the official time, the fullest recording's splits, a stroke-rate range.
//     Splits that stop at 450 m are never shown as the finish time.
//  2. A first time that covers 100 m is labelled the first 100, not "a quick first 50".
//  3. A heat and its final are both listed; the report counts both.
//  4. Drill metres ("Skills") are shown, so the zones add up.
//  5. '#1-2 @200 Pace / #3-4 @100 Pace' splits its race-pace metres by distance.
//  6. Strokes: choice is only what was written as choice; rotations are shared out; #1 is the swimmer's own stroke.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const day=n=>new Date(Date.now()-n*864e5).toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});
const D1=day(6),D2=day(5),at=(d,h='08:00')=>`${d}T${h}:00+13:00`;
const M={state:{captures:[],canonicalSessions:{},attendance:[],coachResults:[],resultsEventHistory:[]}};
const ctx={MSOS4:M,Date,Math,JSON,Map,Set,String,Number,Array,Object,RegExp};ctx.globalThis=ctx;ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(read('engines/meet-race-report.js'),ctx);vm.runInContext(read('engines/race-elements.js'),ctx);
const RE=M.raceElements,a={id:'s1',full_name:'Sam Example',squad:'Development'};
const res=(date,distance,sec,round)=>({athlete_id:'s1',meet_name:'2026 Test Meet',result_date:date,course:'LCM',distance,stroke:'Freestyle',round,result_time_seconds:sec});
M.state.resultsEventHistory=[res(day(40),800,674.79,null),res(D1,800,682.38,'Final'),res(D2,400,325.24,'Heat'),res(D2,400,333.74,'Final')];
const meta=x=>({kind:'meet_race',meet:'2026 Test Meet',stroke:'Freestyle',...x});
const cap=(id,when,m)=>({id,athlete_id:'s1',audience:'shared',capture_type:'text',created_at:when,note:JSON.stringify(m)});
const full=[34.66,41.46,42.53,43.49,43.96,44.36,43.8,42.96,43.7,44.7,44.71,44,43.73,42.61,42.2,39.51];
const spoken=`🎙 Looking good. ${full.map(v=>`Turns ${v.toFixed(2)}.`).join(' ')} Stroke rate 36. Stroke rate 42. His time was 11.22.38.`;
let run=0;const part=[34.66,41.46,42.53,43.96,43.7,44.36,44.7,44.7,44.7].map((split,i)=>({at:(i+1)*50,split,total:run=Math.round((run+split)*100)/100,rates:[]}));
M.state.captures=[
  cap('r1',at(D1,'19:54'),meta({distance:800,heat:3,lane:3,notes:spoken})),
  cap('r2',at(D2,'15:30'),meta({distance:800,heat:3,lane:3,notes:'🎙 x',stroke_rate:'36–38.9',race_report:{distance:800,rows:part,final:null},race_summary:{summary:'s',focus:['Keep connection when rate goes up'],source:'written'}})),
  cap('r3',at(D2,'20:30'),meta({distance:800,heat:3,lane:3,notes:'',stroke_rate:Array(113).fill('38.5').join(' / '),race_report:{distance:800,rows:part,final:null}})),
  cap('r4',at(D2,'10:00'),meta({distance:400,heat:3,lane:5,notes:'🎙 y',race_report:{distance:400,final:null,checks:['7 of 8 50s heard'],rows:[74.35,42.48,42.07,42.64,42.4,41.04,40.26].map((split,i)=>({at:(i+1)*50,split,total:i===6?325.24:0,rates:[]}))},race_summary:{focus:['Find a bigger lift in the last 50']}}))];
const recs=RE.raceRecords(a,{state:M.state});
assert.equal(recs.length,2,'three recordings of one 800 are one race');
const r800=recs.find(r=>r.distance===800),n800=RE.raceNote(r800);
assert.equal(n800,'11:22.38 · 100s 1:16.12 / 1:26.02 / 1:28.32 / 1:26.76 / 1:28.40 / 1:28.71 / 1:26.34 / 1:21.71 · SR 36–42 · Work on: Keep connection when rate goes up');
assert.equal(RE.raceTitle(r800),'800 Freestyle final · Test Meet');
const n400=RE.raceNote(recs.find(r=>r.distance===400));assert.match(n400,/^5:25\.24 · splits 1:14\.35 \(first 100\) \/ 42\.48/);assert.equal(RE.raceTitle(recs.find(r=>r.distance===400)),'400 Freestyle heat · Test Meet');
// only the short recording, no official result: the distance reached is said, never a finish time
{const st={captures:[M.state.captures[2]]};const n=RE.raceNote(RE.raceRecords(a,{state:st})[0]);assert.match(n,/^first 450m 6:24\.77 · /);assert.match(n,/SR 38\.5$/);assert.ok(n.length<160,'no list of 113 stroke rates');}
// one card on "working on", quoting the work-on, not the numbers
const story=RE.captureStory(a,{state:M.state}).story.flat();assert.equal(story.filter(x=>/^800/.test(x.title)).length,1);
assert.ok(RE.focusCards(a,{state:M.state}).every(c=>!/\d+:\d\d/.test(c.latestNote)));
// the spoken-time clean-up leaves distances alone
assert.equal(M.raceReport.tidyTimes('finished in 109 73, out in 32 57 over the last 50 metres'),'finished in 1:09.73, out in 32.57 over the last 50 metres');
// a true first 50 is never moved
assert.equal(M.raceReport.settle({distance:200,rows:[30,34,35].map((split,i)=>({at:50*(i+1),split,total:0}))}).rows[0].at,50);

// ---- report ----
M.dosageEngine={groupOf:z=>({Development:'Aerobic Capacity','Skill / Technical':'Skills'})[z]||''};
M.swimmerTrainingBG={viewFor:()=>({records:[{date:D1,title:'x',delivery:'delivered-prescription',deliveredMetres:1000,zones:{Development:900,'Skill / Technical':100},strokes:{Freestyle:1000},racePace:{'200':300}}]})};
vm.runInContext(read('engines/swimmer-report.js'),ctx);
const rep=M.swimmerReport.build(a,{range:{start:D1,end:D2}});
assert.deepEqual(JSON.parse(JSON.stringify(rep.training.rushton.map(x=>[x.group,x.pct]))),[['Aerobic Capacity',90],['Skills',10]]);
assert.equal(rep.racing.races.length,3,'heat and final both listed');assert.equal(rep.racing.notes.length,2);
assert.equal(rep.racing.races[0].change.toFixed(2),'7.59','slower than the best is shown to the coach');
assert.match(M.swimmerReport.lookAt(a,{t400:{result_seconds:347.7,result_date:day(210),date_precision:'month'}}).join('\n'),/Raced the 400 and 800 .*it was all @200[\s\S]*5:47\.70, push start/);

// ---- strokes ----
const T=require('../architecture/training-history-core.js');
globalThis.MSOS4={dosageEngine:{ownStroke:()=>'Backstroke'}};
const strokes=item=>{const s={id:'q',identity:{date:D1,squads:['Development']},blocks:[{id:'b',type:'main',items:[{id:'i',kind:'set',zone:'Development',...item}]}]};return JSON.parse(JSON.stringify(T.recordSession({session:s,athlete:a,attendance:[{session_id:'q',athlete_id:'s1',status:'present'}]}).strokes));};
assert.deepEqual(strokes({raw:'5x400 dev',reps:5,distance:400,stroke:'',pattern:[{count:1,text:'fr'},{count:1,text:'im'},{count:1,text:'#1'},{count:1,text:'im'},{count:1,text:'fr'}]}),{Freestyle:800,IM:800,Backstroke:400});
assert.deepEqual(strokes({raw:'20x50 #1 @ 1:20',reps:20,distance:50,stroke:''}),{Backstroke:1000});
assert.deepEqual(strokes({raw:'3x200 (100 fr- 100 #1)',reps:3,distance:200,stroke:'Freestyle'}),{Freestyle:300,Backstroke:300});
assert.deepEqual(strokes({raw:'400 Choice',reps:1,distance:400,stroke:'Choice'}),{Choice:400});
assert.deepEqual(strokes({raw:'4x150 pull',reps:4,distance:150,stroke:''}),{'Not written':600});
delete globalThis.MSOS4;
// ---- race pace by rep ----
(async()=>{const{chromium}=require('playwright');const b=await chromium.launch({args:['--no-sandbox']});try{const p=await(await b.newContext({serviceWorkers:'block'})).newPage();
  await p.goto(process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/');await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.dosageEngine,{timeout:30000});
  const rp=await p.evaluate(()=>{const M=window.MSOS4,s=M.parser.parse('MAIN SET\n4 x 50 #1 @ 1:30\n#1–2 @ 200 Pace\n#3–4 @ 100 Pace',{date:'2026-12-29',dayPart:'PM',squads:['Development'],id:'z'});return M.dosageEngine.session(s,M.state,{}).racePace;});
  assert.equal(rp['200'],100);assert.equal(rp['100'],100);console.log('SWIMMER_REPORT_ONE_RACE_ONE_RECORD_PASS');}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
