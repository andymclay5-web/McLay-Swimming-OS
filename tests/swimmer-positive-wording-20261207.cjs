'use strict';
// 7 Dec 2026 (Andy: "can we make it change wording to be more positive like can accelerate more through breakout").
// The swimmer reads a positive rewording (race_summary.swimmer); the coach's note is never changed; a rewording that
// adds or drops a point or changes a number is thrown away.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const fnTs=fs.readFileSync('supabase/functions/msos-race-summary/index.ts','utf8');
assert.match(fnTs,/const swimmer = body\?\.mode === "swimmer";/);assert.match(fnTs,/swimmer \? SWIMMER_RULES/);assert.match(fnTs,/Can accelerate more through the breakout/);
const meet=fs.readFileSync('engines/meet-program-ba.js','utf8');
assert.match(meet,/if\(out\.technique\.length!==input\.technique\.length\|\|out\.focus\.length!==input\.focus\.length\)return false;if\(!M\.raceReport\?\.numbersOk\?\.\(out,input\)\)return false;/,'reworded points must match one for one, numbers checked');
assert.match(meet,/sm\.swimmer=\{\.\.\.out,at:now\(\)\}/,'stored beside the coach note, not over it');
assert.match(meet,/swimmerWordsSweep\(\)/,'existing notes get reworded once');
// the swimmer page uses it; the coach page does not
const sw=fs.readFileSync('engines/swimmer-invite-bn.js','utf8');const src=sw.slice(sw.indexOf('function safeRaces(a){'),sw.indexOf('function safeMeet(a){'));
const meta={kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:50,stroke:'Backstroke',race_report:{rows:[{split:39.45,total:39.45}]},
  race_summary:{summary:'50 Back 39.45.',pacing:'',technique:["Didn't accelerate through breakout"],focus:['Accelerate through breakout'],source:'written',
    swimmer:{summary:'50 Back in 39.45.',pacing:'',technique:['Can accelerate more through the breakout'],focus:['Drive hard through your breakout']}}};
const M={state:{captures:[{id:'c',athlete_id:'e',audience:'shared',created_at:'2026-12-05T22:00:00Z',note:JSON.stringify(meta)}]},raceElements:{meetMeta:c=>JSON.parse(c.note),recentRaces:()=>[]}};
const ctx={M,text:v=>String(v??'').trim(),String,Number,Array,JSON,Math};vm.createContext(ctx);vm.runInContext(src+';this.f=safeRaces;',ctx);
const n=JSON.parse(JSON.stringify(ctx.f({id:'e'}))).notes[0];
assert.equal(n.seen[0],'Can accelerate more through the breakout');assert.equal(n.focus[0],'Drive hard through your breakout');
const ui=fs.readFileSync('engines/race-elements-ui.js','utf8');assert.match(ui,/captures:\(M\.state\.captures\|\|\[\]\)\.filter\(shared\)\.map\(swim\)/,'swimmer Coach tab uses it');
// 1 Jan 2027: the report's race notes come from raceElements.raceRecords; the swimmer's copy still uses the positive wording, the coach's doesn't
{const M2={state:{captures:M.state.captures}},c2={MSOS4:M2,Date,Math,JSON,Map,Set,String,Number,Array,Object,RegExp};c2.globalThis=c2;vm.createContext(c2);vm.runInContext(fs.readFileSync('engines/race-elements.js','utf8'),c2);
 const r=M2.raceElements.raceRecords({id:'e'},{state:M2.state})[0];assert.match(M2.raceElements.raceNote(r,{swimmer:true}),/Work on: Drive hard through your breakout$/,'swimmer report uses it');assert.match(M2.raceElements.raceNote(r),/Work on: Accelerate through breakout$/,'coach note as written');}
assert.match(fs.readFileSync('engines/swimmer-report.js','utf8'),/R\.raceNote\(r,\{swimmer\}\)/,'the report asks for the swimmer copy');
console.log('swimmer positive wording: ok');
