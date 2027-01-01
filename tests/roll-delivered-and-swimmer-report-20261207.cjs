'use strict';
// 7 Dec 2026 (Andy: "once there's a roll in it, it's actually an active session that's being done ... finish set isn't
// even really necessarily"; "I want us to build in those report features into the swimmer facing portal ... I need the
// reports for individuals in my end as well").
//  1. training-history-core: a swimmer marked here on a session dated today or earlier received it, Finish or not;
//     a future-dated session is never delivered; an absent swimmer is not.
//  2. engines/swimmer-report.js: last completed week / month, measured numbers only, Rushton groups, races with PBs,
//     tests, missing data said plainly, and the coach's meet "work on" kept off the swimmer's copy unless shared.
const assert=require('node:assert/strict');const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const T=require('../architecture/training-history-core.js');
const day=n=>{const d=new Date(Date.now()+n*864e5);return d.toISOString().slice(0,10);};
const session=(id,date)=>({id,identity:{date,squads:['Development']},blocks:[{id:'b1',type:'main',items:[{id:'i1',kind:'set',raw:'4 x 100 Free Development',reps:4,distance:100,zone:'Development',stroke:'Freestyle'}]}]});
const ath={id:'a1',full_name:'Elsie Knowles',squad:'Development'};
const rec=(s,status)=>T.recordSession({session:s,athlete:ath,attendance:status?[{session_id:s.id,athlete_id:'a1',status}]:[]});
assert.equal(rec(session('s1',day(-2)),'present').delivery,'delivered-prescription','Roll taken, past date, no Finish = delivered');
assert.ok(rec(session('s1',day(-2)),'present').deliveredMetres>0,'and its metres count');
assert.equal(rec(session('s1b',day(-2)),'modified').delivery,'delivered-prescription','modified on the Roll counts too');
assert.notEqual(rec(session('s2',day(3)),'present').delivery,'delivered-prescription','a future session is never delivered');
assert.equal(rec(session('s3',day(-2)),'absent').delivery,'not-delivered');
assert.equal(rec(session('s4',day(-2)),null).deliveredMetres,0,'no Roll = not delivered');
assert.equal(T.sessionDelivered(session('s5',day(-1)),[{session_id:'s5',athlete_id:'x',status:'present'}]),true);
assert.equal(T.sessionDelivered(session('s6',day(-1)),[]),false);

// ---- report engine ----
const today='2026-12-07';// a Monday: last week = 30 Nov–6 Dec, last month = November
const records=[
  {date:'2026-12-01',title:'Tue PM',delivery:'delivered-prescription',deliveredMetres:4000,zones:{Development:2400,Overload:800,'Race pace':400},strokes:{Freestyle:3000,Breaststroke:1000}},
  {date:'2026-12-03',title:'Thu PM',delivery:'delivered-prescription',deliveredMetres:3500,zones:{Development:2000,Threshold:600},strokes:{Freestyle:2500,Breaststroke:1000}},
  {date:'2026-12-04',title:'Fri PM',delivery:'not-delivered',deliveredMetres:0,zones:{},strokes:{}},
  {date:'2026-11-25',title:'Wed PM',delivery:'delivered-prescription',deliveredMetres:3000,zones:{Development:3000},strokes:{Freestyle:3000}}];
const breast={kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:200,stroke:'Breaststroke',race_report:{rows:[{split:48.83,total:48.83},{split:57.37,total:106.2}],final:201.92},race_summary:{focus:['Keep eyes down']}};
const state={captures:[{id:'c1',athlete_id:'a1',audience:'coach',created_at:'2026-12-05T08:00:00Z',capture_note:JSON.stringify(breast)}],
  trainingTestTypes:[{id:'t1',name:'Timed 400 Freestyle'}],
  trainingTestResults:[{athlete_id:'a1',test_type_id:'t1',result_seconds:330.5,result_date:'2026-11-10'},{athlete_id:'a1',test_type_id:'t1',result_seconds:326.2,result_date:'2026-12-02'}]};
const M={state,swimmerTrainingBG:{viewFor:()=>({records})},dosageEngine:{groupOf:z=>({Regeneration:'Aerobic Capacity',Development:'Aerobic Capacity',Overload:'Aerobic Power',Threshold:'Aerobic Power',Clearance:'Aerobic Power'})[z]||''},
  raceElements:{recentRaces:()=>[{date:'2026-12-05',distance:200,stroke:'Breaststroke',course:'LCM',seconds:201.92,meet:'Jasi Christmas Cracker',change:-1.2},{date:'2026-12-06',distance:50,stroke:'Backstroke',course:'LCM',seconds:39.45,meet:'Jasi Christmas Cracker',change:0.3}]},
  raceElementsUI:{workingOnText:()=>({lines:[{head:'Breaststroke — head position',body:'Keep eyes down'}]}),portalWorkingOn:()=>({lines:[]})}};
const ctx={MSOS4:M,Date,Math,JSON,Map,Set,String,Number,Array,Object,RegExp};ctx.globalThis=ctx;vm.createContext(ctx);
// 1 Jan 2027: race notes come from the real owner (one record per race), not a stub
{const recentRaces=M.raceElements.recentRaces;vm.runInContext(fs.readFileSync(path.join(__dirname,'..','engines','race-elements.js'),'utf8'),ctx);M.raceElements.recentRaces=recentRaces;}
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','engines','swimmer-report.js'),'utf8'),ctx);
const R=M.swimmerReport;
const wk=R.build(ath,{kind:'week',today,state});
assert.equal(wk.start,'2026-11-30');assert.equal(wk.end,'2026-12-06');assert.equal(wk.label,'Week of 30 Nov');
assert.equal(wk.training.sessions,2);assert.equal(wk.training.missed,1);assert.equal(wk.training.metres,7500);
assert.equal(JSON.stringify(wk.previous),JSON.stringify({sessions:1,metres:3000,squadRan:0}));
assert.equal(JSON.stringify(wk.training.rushton.map(x=>[x.group,x.pct])),JSON.stringify([['Aerobic Capacity',71],['Aerobic Power',23],['Anaerobic Power',6]]));
assert.equal(wk.racing.races.length,2);assert.equal(wk.racing.races.filter(x=>x.best).length,1);
assert.equal(wk.tests.length,1);assert.equal(wk.tests[0].name,'T400 Freestyle');assert.equal(wk.tests[0].change.toFixed(1),'-4.3');
/* 1 Jan 2027: new best times lead the report */
assert.equal(wk.story[1],'Elsie trained 2 times last week and swam 7.5 km.');
assert.match(wk.story[2],/^Most of it was aerobic base .* \(71% of the labelled work\)\.$/);
assert.equal(wk.story[3],"That's 4.5 km more than the week before.");
assert.match(wk.story[0],/^Raced 2 times at Jasi Christmas Cracker, with 1 new best time \(200 Breaststroke 3:21\.92\)\.$/);
assert.equal(wk.story[4],'Test sets: T400 Freestyle 5:26.20, 4.3s faster than before.');
assert.match(wk.racing.notes[0].note,/Work on: Keep eyes down/,'coach copy keeps the work-on');
const sw=R.forSwimmer(ath,state,{today});/* 14 Dec 2026: fixed date -- it read the real date and failed once the week rolled past 6 Dec */
assert.doesNotMatch(sw.week.racing.notes[0].note,/Work on/,'swimmer copy: an unshared coach note shows only the measured race');
/* 1 Jan 2027: splits that stop short of the finish say how far they go */
assert.equal(sw.week.racing.notes[0].note,'3:21.92 · first 100m 1:46.20 · splits 48.83 / 57.37');
const mo=R.build(ath,{kind:'month',today,state});
assert.equal(mo.label,'November 2026');assert.equal(mo.training.sessions,1);assert.equal(mo.training.metres,3000);
const empty=R.build(ath,{kind:'week',today:'2027-03-01',state});
assert.equal(empty.story[0],'No sessions are recorded for Elsie last week.','missing data is said plainly, never as poor performance');
for(const r of [wk,mo,empty])assert.doesNotMatch(JSON.stringify(r.story),/undefined|NaN|null/);
console.log('roll delivered + swimmer report: ok');
// 7 Dec 2026: the background refresh for swimmers who have the app carries the reports, and a new week republishes.
{const src=fs.readFileSync(path.join(__dirname,'..','engines','swimmer-invite-bn.js'),'utf8');
 assert.match(src,/const rp=M\.swimmerReport\?\.forSwimmer\?\.\(a,M\.state\);if\(rp\)part\.reports=rp;/,'app swimmers get reports');
 assert.match(src,/wk\/\* 7 Dec 2026: a new week = a new report \*\//,'the refresh signature changes each week');}
console.log('reports reach app swimmers: ok');
