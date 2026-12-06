'use strict';
// 6 Dec 2026: squad themes from the latest meet -- stroke + what was seen, counted by different swimmers, shown in the
// writer's brief with a nudge when the session works that stroke; spoken "squad theme: ..." kept; Done hides it.
const assert=require('node:assert/strict');
require('../engines/squad-themes.js');const S=globalThis.MSOS4.squadThemes;
const now=Date.parse('2026-12-06T08:00:00Z'),at=h=>new Date(now-h*36e5).toISOString();
const race=(id,who,stroke,summary,meet='Jasi Christmas Cracker',h=10)=>({id,athlete_id:who,updated_at:at(h),meet_race:{meet,stroke,race_summary:summary}});
const state={athletes:[{id:'y',first_name:'Yana'},{id:'c',first_name:'Conor'},{id:'z',first_name:'Zakhar'},{id:'s',first_name:'Seth'}],settings:{},
  captures:[
    race('1','y','Breaststroke',{technique:['Head bob on every stroke'],focus:['Lock the head out']}),
    race('2','c','Breaststroke',{technique:['Head lifting, up and down movement'],focus:[]}),
    race('3','z','Breaststroke',{technique:['Movement from the neck'],focus:[]}),
    race('4','s','Freestyle',{technique:['Legs dropping late'],focus:[]}),
    race('5','y','IM',{technique:['Breaststroke leg: head still bobbing'],focus:[]}),       // IM note naming breaststroke -> counted there (same swimmer, not double)
    race('6','c','Breaststroke',{technique:['Head bob'],focus:[]},'Older meet',200),     // older meet -> not this meet
  ]};
const th=S.themes(state,{now});
assert.equal(th.meet,'Jasi Christmas Cracker');
assert.equal(th.items[0].label,'Breaststroke · head movement');assert.equal(th.items[0].count,3);
assert.deepEqual(th.items[0].swimmers.sort(),['Conor','Yana','Zakhar']);
assert.ok(!th.items.some(x=>/kick/.test(x.label)),'one swimmer is not a squad theme');
const sess={blocks:[{items:[{raw:'8 x 50 Breast @1:00 drill/swim'}]}]},free={blocks:[{items:[{raw:'10 x 100 Free'}]}]};
assert.match(S.nudges(sess,state)[0]||'',/^Breast in this session: head movement is a squad theme \(3 at Jasi Christmas Cracker\)/);
assert.equal(S.nudges(free,state).length,0,'no breaststroke, no nudge');
S.fromSpeech('Good swim. Squad theme: underwater kicks off every wall. Next.', 'Jasi Christmas Cracker',state);
assert.ok(S.themes(state,{now:Date.now()}).items.some(x=>x.spoken&&/underwater kicks off every wall/.test(x.label)));
S.markDone('Jasi Christmas Cracker|Breaststroke|head',state);assert.ok(!S.themes(state,{now}).items.some(x=>x.area==='head'),'done hides it');
assert.equal(S.themes(state,{now:now+30*864e5}).items.filter(x=>!x.spoken).length,0,'gone after 28 days');
console.log('SQUAD_THEMES_PASS');
