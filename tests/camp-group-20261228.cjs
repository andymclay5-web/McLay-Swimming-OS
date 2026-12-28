// 28 Dec 2026 (Andy: "having a camp group added so we can run off my phone" -- camp 10-16 Jan 2027 with Timaru;
// "Set up for my swimmers seth, Matthew c, ... And elsie"). A session whose squad is "Camp" has the group's members on its
// Roll during the camp dates only; their own squad is untouched; group membership syncs with the swimmer.
const assert=require('node:assert/strict'),fs=require('fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
assert.match(fs.readFileSync(__dirname+'/../app.js','utf8'),/msos_groups:c\.source_profile\.msos_groups/,'phones pick up groups from the cloud');
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.groups&&window.MSOS4?.attendanceRoster,{timeout:40000});
  const r=await p.evaluate(()=>{const M=window.MSOS4,staged=[];M.cloud=M.cloud||{};const orig=M.cloud.stageAthlete;M.cloud.stageAthlete=(a,o)=>{staged.push([a.id,!!o?.withProfile]);return true;};
    M.state.athletes=[{id:'c1',full_name:'Seth Knights',squad:'Development',active:true},{id:'c2',full_name:'Thomas Cave',squad:'National',active:true},{id:'c3',full_name:'Not Coming',squad:'Development',active:true},{id:'c4',full_name:'Irina Westerink',squad:'Fitness',active:false}];
    const n=M.groups.set('Camp',{from:'2027-01-10',to:'2027-01-16'},['c1','c2','c4']);
    const at=d=>{const s=M.parser.parse('MAIN SET\n8 x 100 @1:30',{id:'camp'+d,date:d,dayPart:'AM',squads:['Camp']});return M.attendanceRoster.athletes(s,M.state).map(a=>a.id).sort();};
    const dev=M.parser.parse('MAIN SET\n8 x 100 @1:30',{id:'dev1',date:'2027-01-12',dayPart:'PM',squads:['Development']});
    const out={n,staged,during:at('2027-01-12'),after:at('2027-01-20'),dev:M.attendanceRoster.athletes(dev,M.state).map(a=>a.id).sort(),squad:M.state.athletes[0].squad,names:M.groups.names()};
    M.cloud.stageAthlete=orig;return out;});
  assert.equal(r.n,3);assert.deepEqual(r.staged,[['c1',true],['c2',true],['c4',true]],'each change goes to the cloud with the swimmer');
  assert.deepEqual(r.during,['c1','c2','c4'],'Camp session in camp dates has the camp swimmers, including one whose record is inactive');assert.deepEqual(r.after,[],'not after camp');
  assert.deepEqual(r.dev,['c1','c3'],'their own squad sessions are unchanged');assert.equal(r.squad,'Development');assert.deepEqual(r.names,['Camp']);
  assert.deepEqual(errs,[]);console.log('CAMP_GROUP_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
