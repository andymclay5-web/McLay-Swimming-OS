'use strict';
// 20 Dec 2026 (Andy, voice): "We probably need to break anaerobic power into its components as well ... race pace, lactate
// tolerance, lactate production, and then ... anaerobic capacity, resisted speed, assisted speed ... the breakdown of the
// different zones should be twofold ... the amount of the total, and ... the amount of that zone." And on 400 pace: "it's
// race pace ... shown as specific race pace for what distance. But then it's got an aero power component too ... some sort
// of compromise" -- 400 pace counts half race pace, half Aerobic Power (Clearance).
// Also guards the classification gaps found in the same audit, each driven through the real parser + dosage owner:
//  - lactate / AnP words used to read as Development; '200 pace / 50 easy' used to read as Regeneration;
//  - '8 x 12.5 MAX' counted only 5m of each rep ("5 MAX" inside 12.5);
//  - a '#1 Build' rep beside '#2-6 @100 Pace' reps counted as race pace;
//  - a whole-rep MAX of 50-200 is Anaerobic Power: tolerance on short rest, production on long rest;
//  - a descending set that ends at max still climbs the aerobic zones rep by rep (5 Nov rule).
const assert=require('node:assert/strict');
const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const CASES=[
  ['100 #1 max on 3.30',{'Lactate production':100}],
  ['6 x 100 max @1:40',{'Lactate tolerance':600}],
  ['6 x 50 Lactate Tolerance @1:00',{'Lactate tolerance':300}],
  ['3 x 100 Lactate Production @5:00',{'Lactate production':300}],
  ['8 x 50 AnP @1:30',{'Race pace':400}],
  ['2 x 75 #1 @200 Pace @2:15',{'Race pace':150},{'200':150}],
  ['4 x 50 200 pace / 50 easy',{'Race pace':200},{'200':200}],
  ['2x100 @400P @ 1:45',{'Race pace':100,'Clearance':100},{'400':100}],
  ['6 x 25 #1 @1:00\n#1 Build\n#2-6 @100 Pace',{'Development':25,'Race pace':125},{'100':125}],
  ['10 x 25 sharpeners',{'Speed / Max':250}],
  ['8 x 12.5 MAX @0:45',{'Speed / Max':100}],
  ['8 x 25 Parachute MAX @1:00',{'Resisted speed':200}],
  ['6 x 25 Cords resisted MAX @1:00',{'Resisted speed':150}],
  ['4 x 25 Fins Max on 1:30',{'Assisted speed':100}],
  ['8x50 #1 fins max @ 2:30',{'Assisted speed':400}],
  ['4 x 25 #1 max',{'Speed / Max':100}],
  // 20 Dec 2026 (Andy: "a whole 50 with enough rest can still be anaerobic capacity"): rest at least 3x the swim
  ['50 #1 max on 2.30',{'Speed / Max':50}],
  ['8 x 50 MAX @ 3:00',{'Speed / Max':400}],
  ['4 x 50 max @1:00',{'Lactate tolerance':200}],
  // 20 Dec 2026 (Andy: "Mixed sets need to pull two different components for reporting but hold the value/dosage as they
  // are within the set itself"): each piece reported as itself, the set's metres shared out, nothing added or lost
  ['3x50 1 build, 1@200pace, 1 max  @ 1:30',{'Development':17,'Threshold':17,'Speed / Max':17,'Race pace':50,'Lactate production':50},{'200':50}],/* the build rep is a spectrum (20 Dec) */
  ['6 x 50 @1:30\n1 build / 1 @200 pace / 1 max',{'Development':33,'Threshold':33,'Speed / Max':33,'Race pace':100,'Lactate production':100},{'200':100}],
  ['8 x 100\nOdd Threshold / Even Easy',{'Threshold':400,'Regeneration':400}],
  ['4 x 100 (50 @200 pace / 50 easy)',{'Race pace':200,'Regeneration':200},{'200':200}],
  ['4 x 25 Choice 2 x 15m max; 2 x underwater on 60',{'Speed / Max':30,'Development':20,'Skill / Technical':50}],
  ['3 x 50 #1 @ 200 Pace\n#1 @ 1:00\n#2 @ 1:15\n#3 @ 1:30',{'Race pace':150},{'200':150}],
  // 20 Dec 2026 (Andy: "the word broken is specific enough that any time it's used it can infer it's a broken swim at
  // race intensity"): a line starting "Broken 200" is a 200 set, race pace for the distance it breaks
  ['Broken 200 #1 race simulation',{'Race pace':200},{'200':200}],
  ['Broken 100 (4 x 25 @ 5sR)',{'Race pace':100},{'100':100}],
  ['4 x 50 broken 200 10sR',{'Race pace':200},{'200':200}],
  // 20 Dec 2026 (Andy: "fix the no comma parsing"): pieces with a count each and no separator
  ['6 x 100 Free 3 Dev 3 OL',{'Development':300,'Overload':300}],
  ['5 x 100 #1 3 Dev 2 Thr',{'Development':300,'Threshold':200}],
  ['4 x 50 (25 max / 25 easy) @1:30',{'Speed / Max':100,'Regeneration':100}],
  // 20 Dec 2026 reporting audit (every session since 1 Oct through the real parser):
  ['4 x 25 #1 max\n1 bands only\n2 fins\n3 paddles and fins\n4 swim',{'Speed / Max':50,'Assisted speed':50}],
  ['4 x 75 IM (25 fly / 25 bk / 25 br) Desc 1-4 10sR',{'Development':75,'Overload':75,'Threshold':75,'Clearance':75}],
  ['3 x 200 D1-3 start @ #2 @ 3:35',{'Development':200,'Overload':200,'Threshold':200}],
  ['4 x 25 Fr best effort @ 0:30+5',{'Speed / Max':100}],
  ['4 x 15m Dive Start MAX',{'Speed / Max':60}],
  ['8 x 50 on 1. 30\n2 first 15m max\n2 middle 20m max\n2 last 15m max\n2 drill',{'Development':200,'Speed / Max':100,'Skill / Technical':100}],
  // 20 Dec 2026 (Andy: "When they do a build set, they're increasing the speed to their maximum effort into the finish"):
  // a build rep is a spectrum -- a third easy, a third a step up, a third the zone a max of that distance reaches
  ['3x100 Build @ 2:00',{'Development':100,'Overload':100,'Clearance':100}],
  ['8 x 50 #1 @ 1:15\nOdd Minimum Stroke Count / Even Build',{'Development':267,'Threshold':67,'Speed / Max':67}],
  // 20 Dec 2026 (Andy: "4x50 #1 build to 200p or 3x200 build to p160 or build to threshold this will slide the scale")
  ['4x50 #1 build to 200p @1:10',{'Development':67,'Threshold':67,'Race pace':67},{'200':67}],
  ['3x200 build to p160',{'Development':200,'Overload':200,'Threshold':200}],
  ['4 x 100 build to threshold',{'Development':133,'Overload':133,'Threshold':133}],
  // still one zone where nothing is split
  ['8 x 100 Free @1:30',{'Development':800}],
  ['4 x 100 Free 10 sec rest',{'Development':400}],
];
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{
  const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.dosageEngine?.rushtonHtml&&window.MSOS4?.parser,{timeout:30000});await p.waitForTimeout(300);
  const out=await p.evaluate(CASES=>{const M=window.MSOS4,D=M.dosageEngine,st=M.state;
    st.athletes=[1,2,3].map(i=>({id:`n${i}`,full_name:`Nat ${i}`,squad:'National',active:true}));
    st.trainingTestTypes=[{id:'tf',test_key:'t400_freestyle',name:'Timed 400 Freestyle',stroke:'Freestyle',distance:400}];
    st.trainingTestResults=[290,300,315].map((s,i)=>({id:`t${i}`,athlete_id:`n${i+1}`,test_type_id:'tf',result_seconds:s,result_date:'2026-10-01',pool_course:'SCM',valid_for_anchor:true}));
    st.settings.storageRevision=(st.settings.storageRevision||0)+11;
    const parse=(x,id)=>M.parser.parse(x,{id,date:'2026-11-05',dayPart:'AM',squads:['National'],course:'SCM'});
    const rows=CASES.map(([line],i)=>{const d=D.session(parse(`MAIN SET\n${line}`,`anp${i}`),st,{delivered:false});
      return{systems:Object.fromEntries(Object.entries(d.systems).filter(([,v])=>v.metres>0).map(([k,v])=>[k,Math.round(v.metres)])),racePace:Object.fromEntries(Object.entries(d.racePace||{}).filter(([,v])=>v>0).map(([k,v])=>[k,Math.round(v)]))};});
    // the twofold view: share of all the work and share of its own zone
    const html=D.rushtonHtml({Development:2000,'Race pace':300,'Lactate tolerance':100,'Speed / Max':300,'Resisted speed':400,'Assisted speed':100},{racePace:{'100':200,'400':100}});
    const host=document.createElement('div');host.innerHTML=html;
    const groups=[...host.querySelectorAll('.rushton-group')].map(g=>({head:g.querySelector('.rushton-head').textContent,rows:[...g.querySelectorAll('.rushton-row')].map(r=>({sys:r.dataset.rushtonSystem||'',text:r.textContent}))}));
    const fold=D.foldSystems({'Lactate tolerance':{metres:100},'Lactate production':{metres:50},'Race pace':{metres:25},'Resisted speed':{metres:40},'Assisted speed':{metres:10}});
    const detail=D.rushtonDetail({Development:2000,'Race pace':300,'Lactate tolerance':100},{'200':300});const ap=detail.find(g=>g.group==='Anaerobic Power');const text=ap.parts.map(q=>D.partText(q,ap.group));
    // 20 Dec 2026 (Andy: "I'd like dry land stuff to show in the reporting"): dryland lines kept beside the swimming, never as metres
    const dq=parse('WARM-UP\n20 mins\n100 free\n15 burpees\n3x10 streamline jumps\n100 IM\n1 LAP SL Lunges\n5 push ups','dry');const dd=D.session(dq,st,{delivered:false});const dry={text:D.drylandText(dd.dryland),metres:Math.round(dd.rawMetres),merged:D.drylandText(D.merge([dd,dd]).dryland)};
    return{rows,groups,text,dry,fold:Object.fromEntries(Object.entries(fold).map(([k,v])=>[k,v.metres]))};},CASES);
  CASES.forEach(([line,sys,rp],i)=>{assert.deepEqual(out.rows[i].systems,sys,`${line}: ${JSON.stringify(out.rows[i])}`);if(rp)assert.deepEqual(out.rows[i].racePace,rp,`${line} race pace by distance`);});
  const anp=out.groups.find(g=>/^Anaerobic Power/.test(g.head)),anc=out.groups.find(g=>/^Anaerobic Capacity/.test(g.head));
  assert.ok(anp&&anc,'both anaerobic zones shown');
  // totals: 3200m classified; AnP 400, AnC 800
  assert.match(anp.head,/13% · 400m/);assert.match(anc.head,/25% · 800m/);
  assert.match(anp.rows.find(r=>r.sys==='Race pace').text,/300m · 9% of total · 75% of Anaerobic Power/);
  assert.match(anp.rows.find(r=>r.sys==='Lactate tolerance').text,/100m · 3% of total · 25% of Anaerobic Power/);
  assert.ok(!anp.rows.some(r=>r.sys==='Lactate production'),'a part with no work is left out of a split zone');
  assert.ok(anp.rows.some(r=>/@100 200m · @400 100m · 400 pace counts half here, half in Aerobic Power/.test(r.text)),'race pace by race distance, with the 400-pace note');
  assert.match(anc.rows.find(r=>r.sys==='Resisted speed').text,/Resisted speed[\s\S]*400m · 13% of total · 50% of Anaerobic Capacity/);
  assert.match(anc.rows.find(r=>r.sys==='Speed / Max').text,/Max bursts[\s\S]*300m · 9% of total · 38% of Anaerobic Capacity/);
  assert.match(anc.rows.find(r=>r.sys==='Assisted speed').text,/Assisted speed[\s\S]*100m · 3% of total · 13% of Anaerobic Capacity/);
  // the brief check and other system-level questions see the parts folded back into their zone
  // one shape and wording for every report (coach reports, swimmer page, swimmer report, print, email, swimmer app)
  assert.deepEqual(out.text,['Race pace 300m · 13% of total · 75% of Anaerobic Power (@200 300m)','Lactate tolerance 100m · 4% of total · 25% of Anaerobic Power']);
  assert.equal(out.dry.text,'20 min on land · 15 burpees · 30 streamline jumps · 1 lap streamline lunges · 5 push ups');assert.equal(out.dry.metres,200,'dryland is not swim metres');assert.equal(out.dry.merged,'40 min on land · 30 burpees · 60 streamline jumps · 2 laps streamline lunges · 10 push ups');
  assert.deepEqual(out.fold,{'Race pace':175,'Speed / Max':50});
  assert.deepEqual(errors,[],errors.join('\n'));console.log('ANAEROBIC_SUBZONES_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
