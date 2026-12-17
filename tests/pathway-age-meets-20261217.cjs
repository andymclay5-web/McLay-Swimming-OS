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
