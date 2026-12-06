'use strict';
// 7 Dec 2026 (Andy, pasting Elsie's coach card: "long garbled data, just the notes splits and relevant info, not the
// transcript and all"). A meet race note keeps its race record as JSON in capture_note and a long summary in its title.
// "What X is working on" printed both. It must show the race: event, time, splits, SR, what to work on -- no JSON, no
// transcript -- and a race note is never read as "Improving after the cue".
const assert=require('node:assert/strict');const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const M={state:{captures:[],canonicalSessions:{},attendance:[]}};const ctx={MSOS4:M,Date,Math,JSON,Map,Set,String,Number,Array,Object,RegExp};ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','engines','race-elements.js'),'utf8'),ctx);
const RE=M.raceElements;
const today=new Date().toISOString();
const breast={kind:'meet_race',meet:'2026 Jasi Christmas Cracker',event:'Women 13 & Over 200 LC Meter Breaststroke',distance:200,stroke:'Breaststroke',heat:2,lane:6,
  notes:"🎙 Elsie's looking good. We're still a bit of a pause at the top of her stroke ... Now we're just looking like we're not really getting the connection",
  stroke_rate:'',race_report:{distance:200,rows:[{at:50,split:48.83,total:48.83},{at:100,split:57.37,total:106.2},{at:150,split:54.82,calc:true,total:161.02},{at:200,split:40.9,total:201.92}],final:201.92},
  race_summary:{summary:'Elsie Knowles, 200 Breaststroke, 3:21.92. The key was connection through the stroke.',focus:['Get legs up with the in-sweep.','Squeeze elbows more in the third length.','Keep eyes down.']}};
const back={kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:50,stroke:'Backstroke',stroke_rate:'48',notes:'🎙 At start we sort of didn\'t really accelerate',
  race_report:{distance:50,rows:[{at:50,split:39.45,total:39.45}],final:null},race_summary:{summary:'Elsie Knowles, 50 Backstroke, 39.45.',focus:['Accelerate through breakout','Get more body into the stroke']}};
const long='2026 Jasi Christmas Cracker · E70 · 200 Breaststroke · H2 L6 — Elsie Knowles, 200 Breaststroke, 3:21.92. The key was connection through the stroke ... Work on: Get legs up';
M.state.captures=[
  {id:'c1',athlete_id:'elsie',capture_type:'video',created_at:today,title:long,text_content:long,capture_note:JSON.stringify(breast),meet_race:breast},
  {id:'c2',athlete_id:'elsie',capture_type:'text',created_at:today,title:'long',text_content:'long',capture_note:JSON.stringify(back)}];// no meet_race field: read from capture_note
const st=RE.captureStory({id:'elsie',full_name:'Elsie Knowles'},{weeks:8,state:M.state});
const by=Object.fromEntries(st.story.flat().map(x=>[x.capture.id,x]));
assert.equal(by.c1.title,'200 Breaststroke race · Jasi Christmas Cracker');
assert.equal(by.c1.note,'3:21.92 · splits 48.83 / 57.37 / 54.82 / 40.90 · Work on: Get legs up with the in-sweep; Squeeze elbows more in the third length; Keep eyes down');
assert.equal(by.c2.title,'50 Backstroke race · Jasi Christmas Cracker');
assert.equal(by.c2.note,'39.45 · SR 48 · Work on: Accelerate through breakout; Get more body into the stroke');
for(const x of [by.c1,by.c2]){assert.doesNotMatch(x.note+x.title,/[{}"]|kind|meet_race|🎙|looking good/,'no JSON, no transcript');assert.equal(x.after,false,'a race note is not "after the cue"');}
// an ordinary training capture is untouched
M.state.captures.push({id:'c3',athlete_id:'elsie',capture_type:'video',created_at:today,title:'Free kick max',capture_note:'Looking good feet could be a little lower in the water'});
const t=RE.captureStory({id:'elsie'},{weeks:8,state:M.state}).story.flat().find(x=>x.capture.id==='c3');
assert.equal(t.title,'Free kick max');assert.equal(t.note,'Looking good feet could be a little lower in the water');
console.log('working-on meet race clean: ok');
