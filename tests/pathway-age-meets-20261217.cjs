'use strict';
// 17 Dec 2026 (Andy): "the pathway is too high for Alex, she needs to see qualifying standards for meets like Canterbury champs,
// south island champs, div 2, nz secondary school... Matthew callow 14 had next goal opens final" -- and add Australian Age times.
// The next goal is the closest step still ahead at the swimmer's age on the day; opens come after every age-group step.
const assert=require('node:assert/strict');
const q=(programme,course,season,lo,hi,sec,date,kind='qualifying')=>({programme,course,season:String(season),active:true,standard_kind:kind,sex:'F',age_min:lo,age_max:hi,distance:100,stroke:'Freestyle',qualifying_seconds:sec,meet_date:date});
const standards=[
  q('South Island LC Champs','LCM',2026,12,14,77.15,'2026-03-20'),q('Canterbury LC Champs','LCM',2026,13,14,75,'2026-01-22'),
  q('NAGS','LCM',2026,14,14,64.47,'2026-04-08'),q('Australian Age Champs','LCM',2027,14,14,61.68,'2027-04-16'),
  q('NZ Championships','LCM',2026,0,99,62.56,'2026-05-13'),
  q('National age finalist benchmark','LCM',2026,14,14,62.59,null,'performance'),q('National age finalist benchmark','LCM',2026,15,15,61.5,null,'performance'),
  q('National open finalist benchmark','LCM',2026,0,99,56.87,null,'performance'),
  q('Canterbury SC Champs','SCM',2026,14,15,67.3,'2026-07-03'),q('NZ Secondary Schools','SCM',2027,14,15,65.45,'2027-08-05')
];
const ath={id:'a',full_name:'A',sex:'F',date_of_birth:'2012-06-20'};
const Evidence={course:r=>String(r?.course||'').toUpperCase(),distance:r=>Number(r?.distance),rowStroke:r=>String(r?.stroke||''),stroke:v=>String(v||''),seconds:r=>Number(r?.qualifying_seconds??r?._seconds??r?.result_seconds)};
global.MSOSEngines={Evidence};
global.MSOS4={state:{settings:{},athletes:[ath]},currentSession:()=>null,refs:{get:k=>k==='pathway_standards'?standards:[]},
  pathway:{profile:()=>({events:[]}),seconds:r=>Number(r?._seconds),standardLabel:r=>r?._label||'',isPara:()=>false},performanceEngine:{isPara:()=>false,rankedEvents:()=>[]}};
require('../engines/performance-pathway-ck.js');
const P=global.MSOS4.performanceEngine,ladder=(sec,course,extra={})=>P.pathwayLadderForEvent(ath,{distance:100,stroke:'Freestyle',pbSeconds:sec,seconds:sec,course,deeper:[],...extra},{course,now:'2026-12-17'});
// A development swimmer: South Islands is done, Canterbury champs is next, 1.49s away.
let l=ladder(76.49,'LCM');
assert.match(l.next.displayLabel,/^Canterbury LC Champs/);assert.ok(Math.abs(l.next.gapSeconds-1.49)<.001);
assert.ok(l.tracks.LCM.find(s=>/^South Island/.test(s.label)).achieved);
// Times from last season are named as such; a published 2027 time is not.
assert.match(l.next.displayLabel,/2027 \(2026 times\)/);
assert.equal(l.tracks.LCM.find(s=>/^Australian Age/.test(s.label)).displayLabel,'Australian Age Champs');
// A strong 14-year-old: the age-group final is next, never opens, and opens is after every age-group step.
l=ladder(63,'LCM');assert.equal(l.next.displayLabel,'14 yrs national final');
l=ladder(62.58,'LCM');assert.match(l.next.displayLabel,/^Australian Age/,'Australian Age before NZ opens for an under-18');
l=ladder(61,'LCM');assert.match(l.next.displayLabel,/^Open/,'only once every age-group step is done');
// Short course: regional champs, then secondary schools.
assert.match(ladder(70,'SCM').next.displayLabel,/^Canterbury SC/);
assert.equal(ladder(66,'SCM').next.displayLabel,'NZ Secondary Schools');
// One age per national mark: the profile's "age today" copy does not sit beside the age-on-the-day row.
const deep=[{_label:'National age finalist benchmark',_kind:'finalist',_seconds:61.5,course:'LCM'}];
assert.equal(ladder(76,'LCM',{deeper:deep}).tracks.LCM.filter(s=>/national final/.test(s.displayLabel)&&!/^Open/.test(s.displayLabel)).length,1);
// The big table carries the new meets.
const rows=P.ageTable(ath,{distance:100,stroke:'Freestyle',seconds:76.49,course:'LCM'},'LCM',{now:'2026-12-17'}).rows.map(r=>r.label);
for(const x of ['South Island champs','Canterbury champs','Australian Age qualifying'])assert.ok(rows.includes(x),x);
console.log('PATHWAY_AGE_MEETS_PASS');
// 18 Dec 2026 (Andy): Division II 2027 is long course; both course times on each event; enter each meet with the best time it takes.
global.MSOS4.targets={convert:(sec,from,to)=>from===to?{seconds:sec}:{seconds:sec+(to==='LCM'?1.7:-1.7)}};
standards.push({...q('Division II','LCM',2027,14,14,66.3,'2027-06-11'),ceiling_seconds:64.46});
const both=(SCM,LCM,course)=>ladder(course==='LCM'?LCM:SCM,course,{bests:{SCM,LCM}});
l=both(79.99,76.49,'SCM');
assert.equal(l.nextBy.SCM.label,'Canterbury SC Champs');assert.equal(l.nextBy.SCM.via,'converted');assert.ok(Math.abs(l.nextBy.SCM.gapSeconds-(74.79-67.3))<.001,'gap from the converted long course time');
assert.equal(l.nextBy.LCM.label,'Canterbury LC Champs');assert.equal(l.nextBy.LCM.via,'own');assert.ok(Math.abs(l.nextBy.LCM.gapSeconds-1.49)<.001);
assert.equal(both(70,74,'LCM').nextBy.LCM.label,'Division II','Division II sits in the long course ladder');
// A meet that only takes times swum on its own course, and a national final, are not met by a converted time -- they say so.
l=both(59.5,63.5,'LCM');const aus=l.tracks.LCM.find(s=>/^Australian Age/.test(s.label)),fin=l.tracks.LCM.find(s=>/age finalist/.test(s.label)),nags=l.tracks.LCM.find(s=>s.label==='NAGS');
assert.equal(aus.achieved,false);assert.equal(aus.needsSwim,true);assert.equal(fin.achieved,false);assert.equal(fin.needsSwim,true);assert.equal(nags.achieved,true);
assert.equal(l.tracks.LCM.find(s=>s.label==='Division II').tooFast,true,'past the Division II ceiling');
// Never raced long course: the gap is from the short course time, nothing is invented as a long course best.
l=ladder(79.99,'SCM',{bests:{SCM:79.99}});assert.ok(Math.abs(l.nextBy.LCM.gapSeconds-(81.69-77.15))<.001);assert.equal(l.bests.LCM,undefined);
// Para: no conversion; a qualifying time counts from either course exactly as swum.
P.isPara=()=>true;global.MSOS4.pathway.isPara=()=>false;l=both(64,70,'LCM');const pn=l.tracks.LCM.find(s=>s.label==='NAGS');if(pn){assert.equal(pn.achieved,true);assert.equal(pn.via,'either');assert.equal(pn.entrySeconds,64);}P.isPara=()=>false;
let x=P.compareCourses({distance:100,stroke:'Freestyle',bests:{SCM:79.99,LCM:76.49}});assert.equal(x.stronger,'LCM');assert.ok(Math.abs(x.worth-74.79)<.001&&Math.abs(x.by-5.2)<.001);
assert.equal(P.compareCourses({distance:100,stroke:'Freestyle',bests:{SCM:79.99}}),null);
console.log('PATHWAY_TWO_COURSES_PASS');
