// 30 Dec 2026 (Andy: "All sessions are 50m" -- the camp sessions were set to 50m in the cloud after phones could
// already have them): a change to a session's details alone reaches phones; a local edit still wins.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage();
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.cloud?.applyRemoteSessions&&window.MSOS4?.storageEngine?.ready,{timeout:40000});
  const r=await p.evaluate(()=>{const M=window.MSOS4,C=M.cloud;const row=c=>({id:'session-camp-x',organisation_id:'o',session_date:'2027-01-11',day_part:'AM',title:'AM · Camp · 9–11am',squads:['Camp'],pool_course:c,status:'planned',workout:'\nTOTAL 0m',sets:[],planned_distance:0});
    delete M.state.canonicalSessions['session-camp-x'];const a=C.applyRemoteSessions([row(null)],[]);const c1=M.state.canonicalSessions['session-camp-x']?.identity?.course;
    const b2=C.applyRemoteSessions([row('LCM')],[]);const c2=M.state.canonicalSessions['session-camp-x']?.identity?.course;
    M.state.canonicalSessions['session-camp-x'].changes=[{at:1}];const b3=C.applyRemoteSessions([row('SCM')],[]);const c3=M.state.canonicalSessions['session-camp-x']?.identity?.course;
    delete M.state.canonicalSessions['session-camp-x'];return{a:a.added,c1,b2:b2.updated,c2,b3:b3.updated,c3};});
  assert.equal(r.a,1);assert.equal(r.c1||'','');assert.equal(r.b2,1,'details-only change applied');assert.equal(r.c2,'LCM');assert.equal(r.b3,0,'a session edited on this phone keeps its own copy');assert.equal(r.c3,'LCM');
  console.log('REMOTE_SESSION_DETAILS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
