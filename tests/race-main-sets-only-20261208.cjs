'use strict';
// 8 Dec 2026 (Andy: racing is linked to the relevant main sets only -- never warm-up, and never total metres).
const assert=require('node:assert/strict');const fs=require('node:fs');
require('../engines/meet-race-brief.js');const B=globalThis.MSOS4.meetRaceBrief;
const now=Date.parse('2026-12-08T09:00:00Z'),day=n=>new Date(now-n*864e5).toISOString().slice(0,10);
const state={attendance:[{athlete_id:'a1',session_id:'s1',status:'present'},{athlete_id:'a1',session_id:'s2',status:'present'}],
  canonicalSessions:{
    s1:{id:'s1',identity:{date:day(2)},blocks:[
      {type:'warm_up',title:'Warm-up',items:[{raw:'12 x 50 #1 Stroke Fly drill/swim'}]},
      {type:'pre_set',title:'Pre-set',items:[{raw:'4 x 50 Fly kick'}]},
      {type:'main_set',title:'Main set',items:[{raw:'8 x 50 Fly @100p @1:30'}]},
      {type:'warm_down',title:'Warm-down',items:[{raw:'200 Fly easy'}]}]},
    s2:{id:'s2',identity:{date:day(3)},blocks:[{type:'warm_up',title:'Warm-up',items:[{raw:'6 x 25 Fly MAX dive'}]}]}}};
const out=B.make({id:'a1'},{stroke:'Butterfly',distance:50},state,{now});
assert.deepEqual(out.sets.map(s=>s.text),['8 x 50 Fly @100p @1:30'],'main-set lines only');
assert.equal(out.strokeSessions,1,'a session with this stroke only in warm-up does not count');
const src=fs.readFileSync('engines/meet-program-ba.js','utf8');const lt=src.slice(src.indexOf('function loadText'),src.indexOf('\n  //',src.indexOf('function loadText')));
assert.doesNotMatch(lt,/l\.total|l\.stroke\)/,'the race card does not show total or stroke metres');
assert.match(lt,/race pace/);
console.log('RACE_MAIN_SETS_ONLY_PASS');
