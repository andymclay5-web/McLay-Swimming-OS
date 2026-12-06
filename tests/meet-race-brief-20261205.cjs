'use strict';
// 5 Dec 2026: the pre-race brief gathers only what MSOS holds -- sets this swimmer was on the Roll for that work the
// event's stroke (quality first), the sessions' written focus, and recent coach notes. Nothing modelled.
const assert=require('node:assert/strict');
require('../engines/meet-race-brief.js');const B=globalThis.MSOS4.meetRaceBrief;
const now=Date.parse('2026-12-05T09:00:00Z'),day=n=>new Date(now-n*864e5).toISOString().slice(0,10);
const sess=(id,d,raws,focus='')=>({id,identity:{date:day(d)},metadata:{technicalFocus:focus},blocks:[{title:'Main',items:raws.map(raw=>({raw}))}]});
const state={
  attendance:[{athlete_id:'a1',session_id:'s1',status:'present'},{athlete_id:'a1',session_id:'s2',status:'present'},{athlete_id:'a1',session_id:'s3',status:'present'},{athlete_id:'a1',session_id:'s4',status:'absent'},{athlete_id:'a1',session_id:'old',status:'present'}],
  canonicalSessions:{
    s1:sess('s1',2,['8 x 50 Fly @100p @1:30','400 Free easy'],'Breakouts'),
    s2:sess('s2',5,['6 x 25 Fly MAX dive','200 Back drill'],'Breakouts'),
    s3:sess('s3',9,['4 x 100 Free Threshold']),
    s4:sess('s4',3,['10 x 50 Fly race pace']),          // absent -> not counted
    old:sess('old',60,['12 x 50 Fly @100p']),             // older than 6 weeks
  },
  captures:[{id:'c1',athlete_id:'a1',created_at:day(4)+'T08:00:00Z',text_content:'Breathing every stroke on the second 25, head lifting'},
            {id:'c2',athlete_id:'a1',created_at:day(4)+'T08:00:00Z',text_content:'Fly'},
            {id:'c3',athlete_id:'zz',created_at:day(1)+'T08:00:00Z',text_content:'someone else entirely here'}],
};
const out=B.make({id:'a1'},{stroke:'Butterfly',distance:50},state,{now,history:[{t:1},{t:2},{t:3},{t:4},{t:5},{t:6}]});
assert.equal(out.sessions,3,'only sessions on the Roll in the last 6 weeks');
assert.equal(out.strokeSessions,2);
assert.deepEqual(out.sets.map(s=>s.text),['8 x 50 Fly @100p @1:30','6 x 25 Fly MAX dive'],'quality sets for this event first (race pace at this distance, then max work)');
assert.ok(out.sets.every(s=>/Fly/.test(s.text)),'only this stroke');
assert.ok(!out.sets.some(s=>/10 x 50 Fly race pace|12 x 50/.test(s.text)),'absent and old sessions left out');
assert.deepEqual(out.focus,[{text:'Breakouts',count:2}]);
assert.deepEqual(out.notes.map(n=>n.text),['Breathing every stroke on the second 25, head lifting'],'one-word captures and other swimmers left out');
assert.equal(out.swims.length,5,'last five swims');

// 6 Dec 2026 (Yana, 50 breast): older race notes are the raw shared line -- header, mic mark and split lists dropped;
// a race of another stroke is left out; same stroke kept.
{const st2={attendance:[],canonicalSessions:{},captures:[
  {id:'r1',athlete_id:'y',created_at:day(1)+'T09:00:00Z',meet_race:{distance:100,stroke:'Breaststroke',heat:1},text_content:"2026 Jasi Christmas Cracker · E34 · 100 Breaststroke · H1 L9 — 🎙 Still seeing a little head bob that I'd like to lock out. · SR 40 · Splits 50 42.31"},
  {id:'r2',athlete_id:'y',created_at:day(1)+'T10:00:00Z',meet_race:{distance:200,stroke:'IM',heat:2},text_content:'2026 Jasi · E46 · 200 IM · H2 L4 — Splits 50 38.01 · 100 46.96'}]};
 const o=B.make({id:'y'},{stroke:'Breaststroke',distance:50},st2,{now});
 assert.deepEqual(o.notes.map(n=>n.text),["Still seeing a little head bob that I'd like to lock out."]);assert.equal(o.notes[0].label,'100 Breast H1');}

// 6 Dec 2026: race notes show as short points -- the written summary's points when there are some
assert.deepEqual(B.points({technique:['Head bob on breath'],focus:['Faster hands forward']},'long transcript'),['Work on: Faster hands forward','Head bob on breath']);
{const p=B.points(null,'First 50, 42.31. Still seeing a little bit of head bob that I would like to lock out. Good swim.');assert.equal(p.length,1);assert.match(p[0],/^Seeing a little bit of head bob/);}

// 6 Dec 2026: the swimmer card's "From racing" line -- latest meet's work-on points first, results once linked
{const st3={captures:[{id:'a',athlete_id:'s',updated_at:day(1)+'T09:00:00Z',meet_race:{meet:'Jasi Christmas Cracker',distance:800,stroke:'Freestyle',result:'11:22.38 · 3rd',race_summary:{summary:'x',technique:['Crossover in the pull'],focus:['Hold the line','Core control']}}},
  {id:'b',athlete_id:'s',updated_at:day(20)+'T09:00:00Z',meet_race:{meet:'Older',stroke:'Freestyle',race_summary:{focus:['Old point']}}}]};
 const r=B.racingFor({id:'s'},st3,{now});assert.equal(r.meet,'Jasi Christmas Cracker');assert.deepEqual(r.work,['Hold the line','Core control']);assert.deepEqual(r.results,['800 Freestyle 11:22.38 · 3rd']);}
console.log('MEET_RACE_BRIEF_PASS');
