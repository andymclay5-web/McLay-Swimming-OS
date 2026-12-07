'use strict';
// 7 Dec 2026 (Andy: "show me someone that has race info, show me elsies"). The Racing tab listed meet entries only.
// It now shows the coach's race notes (time, 50 splits, stroke rate always; summary, what was seen and work-on only when
// shared with the swimmer) and recent results with PBs.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const sw=fs.readFileSync('engines/swimmer-invite-bn.js','utf8');
const fsrc=sw.slice(sw.indexOf('function safeRaces(a){'),sw.indexOf('function safeMeet(a){'));
const breast={kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:200,stroke:'Breaststroke',heat:2,lane:6,stroke_rate:'',notes:'🎙 transcript',
  race_report:{rows:[{at:50,split:48.83,total:48.83},{at:100,split:57.37,total:106.2},{at:150,split:54.82,calc:true,total:161.02},{at:200,split:40.9,total:201.92}],final:201.92},
  race_summary:{summary:'Elsie Knowles, 200 Breaststroke, 3:21.92.',pacing:'Came home stronger.',technique:['Needs more glide early.'],focus:['Keep eyes down.']}};
const back={kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:50,stroke:'Backstroke',stroke_rate:'48',race_report:{rows:[{at:50,split:39.45,total:39.45}]},race_summary:{summary:'50 Back 39.45',focus:['Accelerate through breakout']}};
const M={state:{captures:[
  {id:'c1',athlete_id:'elsie',audience:'shared',created_at:'2026-12-05T22:06:26Z',note:JSON.stringify(breast)},
  {id:'c2',athlete_id:'elsie',audience:'coach',created_at:'2026-12-05T22:33:22Z',note:JSON.stringify(back)},
  {id:'c3',athlete_id:'other',audience:'shared',created_at:'2026-12-05T22:00:00Z',note:JSON.stringify(back)},
  {id:'c4',athlete_id:'elsie',audience:'shared',created_at:'2026-12-01T00:00:00Z',capture_note:'Free kick max'}]},
  raceElements:{meetMeta:c=>{try{const m=JSON.parse(c.note||c.capture_note);return m.kind==='meet_race'?m:null}catch{return null}},
    recentRaces:()=>[{distance:200,stroke:'Breaststroke',course:'LCM',seconds:201.92,meet:'Jasi Christmas Cracker',date:'2026-12-05',change:-1.2},{distance:50,stroke:'Free',course:'SCM',seconds:32.31,meet:'X',date:'2026-07-03',change:0.4}]}};
const ctx={M,text:v=>String(v??'').replace(/\s+/g,' ').trim(),String,Number,Array,JSON,Math};vm.createContext(ctx);vm.runInContext(fsrc+';this.f=safeRaces;',ctx);
const out=JSON.parse(JSON.stringify(ctx.f({id:'elsie'})));
assert.equal(out.notes.length,2,"only this swimmer's meet race notes");
const [n1,n2]=out.notes;
assert.equal(n1.event,'50 Backstroke');assert.equal(n1.meet,'Jasi Christmas Cracker');assert.equal(n1.seconds,39.45);assert.equal(n1.rate,'48');
assert.equal(n1.shared,false);assert.equal(n1.summary,'');assert.equal(n1.focus.length,0,'coach-only note: measured only');
assert.equal(n2.event,'200 Breaststroke');assert.equal(n2.seconds,201.92);assert.equal(n2.splits.length,4);assert.equal(n2.splits[2].calc,true);
assert.equal(n2.summary,'Elsie Knowles, 200 Breaststroke, 3:21.92.');assert.equal(JSON.stringify(n2.focus),'["Keep eyes down."]');
assert.doesNotMatch(JSON.stringify(out),/🎙|transcript/,'never the transcript');
assert.equal(out.results.length,2);assert.equal(out.results[0].best,true);
// portal render
const portal=fs.readFileSync('swimmer-portal.js','utf8');
const rsrc=portal.slice(portal.indexOf('  const rclock='),portal.indexOf('  function meet(p){'))+portal.slice(portal.indexOf('  function meet(p){'),portal.indexOf('\n',portal.indexOf('  function meet(p){')));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pc={esc,Date,Math,Number,String};vm.createContext(pc);vm.runInContext(rsrc+';this.racing=racing;',pc);
const html=pc.racing({races:out,meet:[]});
assert.match(html,/LAST RACE/);assert.match(html,/50 Backstroke/);assert.match(html,/MORE RACES/);assert.match(html,/WORK ON NEXT/);assert.match(html,/Keep eyes down/);
assert.match(html,/3:21\.92/);assert.match(html,/sp-race-splits/);assert.match(html,/Recent results/);assert.match(html,/>PB</);
assert.match(pc.racing({races:{notes:[],results:[]},meet:[]}),/No races yet/);
assert.match(portal,/TAB==='racing'\?racing\(p\):/);
console.log('swimmer racing tab: ok');
