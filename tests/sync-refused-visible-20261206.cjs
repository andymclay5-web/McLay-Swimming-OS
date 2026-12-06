'use strict';
// 6 Dec 2026: every race note was refused by the cloud for a week (captures.session_id was NOT NULL) and set aside after
// three refusals, while the sync dot said "All saved". Proves the dot can no longer say that:
//  1. A set-aside change turns the dot red ("1 change not in cloud") with the reason, instead of "All saved".
//  2. A change already being refused (before it is set aside) is red too.
//  3. Attendance for a swimmer who has left the roster (set aside on purpose, 13 Oct) does not turn it red.
//  4. "Try again" puts set-aside changes back in the send queue; "Keep on this phone only" clears the red state.
//  5. Nothing set aside → "All saved" as before.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'..','engines','sync-status.js'),'utf8');
function load(state){
  const M={state,store:{auth:()=>({access_token:'t'}),save(){}},access:{role:()=>'owner'},liveSync:{live:()=>true},
    cloud:{ready:()=>true,flush:async()=>{},retryParked(){const back=(M.state.pendingParked||[]).filter(p=>p.reason!=='Swimmer not on this roster');M.state.pendingParked=M.state.pendingParked.filter(p=>!back.includes(p));M.state.pending=(M.state.pending||[]).concat(back.map(({parkedAt,reason,refusals,...p})=>p));return back.length;}}};
  const doc={readyState:'complete',visibilityState:'visible',querySelector:()=>null,addEventListener(){}};
  const ctx={MSOS4:M,document:doc,navigator:{onLine:true},setInterval(){},setTimeout(){},addEventListener(){},Date,Map,String,Number,Math,Array,Object,RegExp};
  ctx.globalThis=ctx;vm.createContext(ctx);vm.runInContext(src,ctx);return M;}
const base=()=>({settings:{cloudWritesEnabled:true},pending:[],pendingParked:[]});

// 5. nothing set aside
{const M=load(base());assert.equal(M.syncStatus.state().label,'All saved · live');}

// 1. a set-aside race note → red with reason
{const s=base();s.pendingParked=[{id:'c1',table:'captures',record:{id:'c1'},reason:'Linked record missing in the cloud (null value in column "session_id")'}];
 const M=load(s),st=M.syncStatus.state();
 assert.equal(st.k,'bad');assert.equal(st.label,'1 change not in cloud');
 assert.match(st.reasons[0].text,/^captures · Linked record missing/);
 // 4a. Try again → back in queue, dot leaves red
 const n=M.syncStatus.retry();assert.equal(n,1);assert.equal(M.state.pending.length,1);assert.equal(M.state.pendingParked.length,0);
 assert.equal(M.syncStatus.state().k,'wait');}

// 2. already being refused, not yet set aside
{const s=base();s.pending=[{id:'a1',table:'athletes',record:{id:'x'},refusals:1}];const M=load(s);
 assert.equal(M.syncStatus.state().k,'bad');assert.equal(M.syncStatus.state().label,'1 change refused');}

// 3. deliberate roster set-aside does not alarm
{const s=base();s.pendingParked=[{id:'r1',table:'attendance',record:{athlete_id:'gone'},reason:'Swimmer not on this roster'}];
 const M=load(s);assert.equal(M.syncStatus.state().k,'ok');}

// 4b. keep on this phone only
{const s=base();s.pendingParked=[{id:'c1',table:'captures',reason:'x'},{id:'c2',table:'captures',reason:'x'}];const M=load(s);
 const st=M.syncStatus.state();assert.equal(st.label,'2 changes not in cloud');assert.equal(st.reasons[0].n,2);
 assert.equal(M.syncStatus.keepLocal(),2);assert.equal(M.syncStatus.state().k,'ok');
 assert.equal(M.state.pendingParked.length,2,'kept, never deleted');}
console.log('sync refused visible: ok');
