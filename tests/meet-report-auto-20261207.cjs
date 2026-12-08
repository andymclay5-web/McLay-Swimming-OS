'use strict';
// 7 Dec 2026 (Andy: "meet reports need to be generated as soon as results are loaded or retrieved from swiminfo";
// "Reports should be robust enough not to need approval"). Proves the meet report is built straight from results:
// PBs only against earlier official times in the same event and course, first swims never called PBs, rounds kept
// together, the coach's race notes joined by swimmer and meet, the swimmer copy only shared notes in swimmer wording.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('engines/meet-report.js','utf8');
const today=new Date(Date.now()+13*36e5).toISOString().slice(0,10);
const d=n=>{const t=new Date(`${today}T12:00:00Z`);t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);};
const meetStart=d(-3),meetEnd=d(-2);
const res=(aid,date,meet,dist,stroke,course,sec,round='',place=null)=>({athlete_id:aid,result_date:date,meet_name:meet,distance:dist,stroke,course,result_time_seconds:sec,round,official_place:place});
const state={athletes:[{id:'raph',full_name:'Raphael'},{id:'elsie',full_name:'Elsie Knowles'}],
  resultsEventHistory:[
    res('raph',d(-90),'Older Meet',100,'Breaststroke','SCM',95.10),
    res('raph',meetStart,'2026 Jasi Christmas Cracker',100,'Breaststroke','SCM',93.40,'Heat',3),   // PB by 1.70
    res('raph',meetEnd,'2026 Jasi Christmas Cracker',50,'Breaststroke','SCM',42.00,'Heat',5),      // first time
    res('elsie',d(-60),'Older Meet',200,'Breaststroke','SCM',200.78),
    res('elsie',meetStart,'2026 Jasi Christmas Cracker',200,'Breaststroke','SCM',201.50,'Heat',2), // slower
    res('elsie',meetStart,'2026 Jasi Christmas Cracker',200,'Breaststroke','LCM',230.00,'Heat',2), // other course: first time, not a PB
  ],
  coachResults:[res('raph',meetStart,'2026 Jasi Christmas Cracker',100,'Breaststroke','SCM',93.40,'Heat',3)], // duplicate source, counted once
  captures:[
    {id:'n1',athlete_id:'raph',audience:'shared',created_at:`${meetStart}T01:00:00Z`,meet_race:{kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:100,stroke:'Breaststroke',race_summary:{summary:'Strong back half.',technique:['Late breath off wall'],focus:['Breathe after first pull'],swimmer:{summary:'Strong back half.',technique:['Breathe after your first pull off the wall'],focus:['Breathe after your first pull']}}}},
    {id:'n2',athlete_id:'elsie',audience:'coach',created_at:`${meetStart}T02:00:00Z`,meet_race:{kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:200,stroke:'Breaststroke',race_summary:{summary:'Faded last 50.',technique:[],focus:['Hold rate in last 50']}}},
  ]};
const M={state,raceElements:{meetMeta:c=>c.meet_race||null}};
const ctx={globalThis:{MSOS4:M},Date,Math,Number,String,Array,Set,Map,JSON,Object};vm.createContext(ctx);vm.runInContext(src,ctx);
const R=M.meetReport;
const meets=R.meets(state);
assert.equal(meets[0].name,'2026 Jasi Christmas Cracker');assert.equal(meets[0].swimmers,2);
const rep=R.forMeet(meets[0].key,state);
const raph=rep.swimmers.find(s=>s.athlete.id==='raph'),elsie=rep.swimmers.find(s=>s.athlete.id==='elsie');
const e100=raph.events.find(e=>e.distance===100);assert.equal(e100.pb,true);assert.equal(Number(e100.change.toFixed(2)),-1.7);assert.equal(e100.place,3);
const e50=raph.events.find(e=>e.distance===50);assert.equal(e50.first,true);assert.equal(e50.pb,false,'a first swim is never a PB');
const e200s=elsie.events.find(e=>e.course==='SCM');assert.equal(e200s.pb,false);assert.ok(e200s.change>0);
const e200l=elsie.events.find(e=>e.course==='LCM');assert.equal(e200l.first,true,'long course is its own event');
assert.equal(rep.team.pbs,1);assert.equal(rep.team.events,4);assert.equal(rep.team.swims,4,'duplicate source row counted once');
assert.match(rep.team.story,/1 of 2 events with an earlier time were PBs/);assert.match(rep.team.story,/Biggest drop: Raphael in the 100 Breast, 1\.70s faster/);
assert.equal(raph.notes.length,1);assert.equal(elsie.notes.length,1,'coach sees coach-only notes');
// swimmer copy
const sw=R.forSwimmer({id:'raph'},state);assert.equal(sw.meet.name,'2026 Jasi Christmas Cracker');assert.equal(sw.pbs,1);
assert.deepEqual(JSON.parse(JSON.stringify(sw.notes[0].seen)),['Breathe after your first pull off the wall'],'swimmer wording');
assert.match(sw.story,/1 PB — 100 Breast/);assert.match(sw.story,/Taking back to training: Breathe after your first pull/);
const swE=R.forSwimmer({id:'elsie'},state);assert.equal(swE.notes.length,0,'coach-only note never reaches the swimmer');
// html renders
assert.match(R.coachHtml(state),/2026 Jasi Christmas Cracker/);
// wired in: Hub report, swimmer payload, portal, loaded and cached
assert.match(fs.readFileSync('engines/hub-panels.js','utf8'),/\['meet','Meets'\]/);
assert.match(fs.readFileSync('engines/swimmer-invite-bn.js','utf8'),/out\.meetReport=M\.meetReport\?\.forSwimmer\?\.\(a,M\.state\)/);
assert.match(fs.readFileSync('swimmer-portal.js','utf8'),/let h=freshResultsCard\(p\)\+meetReportCard\(r\.meetReport\);/);
assert.match(fs.readFileSync('index.html','utf8'),/engines\/meet-report\.js\?v=/);assert.match(fs.readFileSync('sw.js','utf8'),/engines\/meet-report\.js\?v=/);
console.log('meet report auto: ok');
