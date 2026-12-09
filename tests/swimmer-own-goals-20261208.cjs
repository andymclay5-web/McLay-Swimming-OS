'use strict';
// 8 Dec 2026 (Andy: swimmers set and evolve their own goals -- times and process wins like "out in 57.3" -- the coach
// sees them and comments, and the comment comes back to the swimmer's page).
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const portal=fs.readFileSync('swimmer-portal.js','utf8');
const src=portal.slice(portal.indexOf('  const rclock='),portal.indexOf('  function racing(p){'));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SNAP={fresh_results:[{date:'2026-12-14',meet:'Jasi',course:'LCM',distance:100,stroke:'Freestyle',seconds:63.9}],
  goals:{coach_goal:{distance:200,stroke:'Freestyle',course:'LCM',seconds:130,label:'NZ Age Groups · final'},coach_goal_by:'Head coach',
    goals:[{id:'g1',kind:'time',course:'LCM',distance:100,stroke:'Freestyle',target_seconds:64,text:'at Champs',status:'active'},
           {id:'g2',kind:'process',text:'Out in 57.3 on my 100 Free',status:'active'},
           {id:'g3',kind:'process',text:'Hold 7 kicks off every wall',status:'achieved'}],
    comments:{g2:{text:'Good one -- we will build it into Thursday race pace',by:'Andy'}}}};
const ctx={esc,Date,Math,Number,String,SNAP,Map,Set,JSON,PARENT:false,meet:()=>''};vm.createContext(ctx);
vm.runInContext(src+';this.goalsCard=goalsCard;this.parseClock=parseClock;',ctx);
const p={performance:{events:[{key:'LCM|100|Freestyle',course:'LCM',distance:100,stroke:'Freestyle',seconds:65.2}]}};
const html=ctx.goalsCard(p);
assert.match(html,/MY GOALS/);assert.match(html,/Coach goal|coach/);assert.match(html,/set by Head coach/);
assert.match(html,/Reached — best 1:03\.90/,'a new official result reaches the time goal');
assert.match(html,/Out in 57\.3 on my 100 Free/);assert.match(html,/Good one -- we will build it into Thursday race pace/,'the coach note shows under the goal');
assert.match(html,/Done \(1\)/,'achieved goals tucked under Done');
assert.match(html,/\+ Add a goal/);
assert.equal(ctx.parseClock('1:05.40'),65.4);assert.equal(ctx.parseClock('28.5'),28.5);assert.equal(ctx.parseClock('abc'),null);
assert.match(portal,/goalsCard\(p\)\+reportsCard\(p\)/,'goals lead the Progress tab');
assert.match(portal,/msos_swimmer_goal_save/);
// coach side: the goals owner keeps the swimmer's goals and comments from the same row
const G=fs.readFileSync('engines/swimmer-goals.js','utf8');
assert.match(G,/swimmer_goals,swimmer_goals_at,coach_goal_comments/);assert.match(G,/msos_coach_goal_comment/);
const tv=fs.readFileSync('engines/tv-display.js','utf8');assert.match(tv,/\$\{ownGoals\(a\)\}\$\{goalPicker\(a\)\}/);
console.log('SWIMMER_OWN_GOALS_PASS');
