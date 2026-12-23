// 24 Dec 2026 (Andy: "Shouldn't have to hit apply session boundary if a swimmer says they've finished a set early.
// That should be applied automatically."). A remote swimmer's Finish naming the line they reached becomes their session
// boundary by itself -- once, never over the coach's own boundary, not when they reached the last line.
const assert=require('node:assert/strict'),fs=require('fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const inbox=fs.readFileSync(__dirname+'/../engines/away-inbox.js','utf8');assert.match(inbox,/applySwimmerFinish\?\.\(a\)/,'the background inbox applies it, no tap needed');
const fb=fs.readFileSync(__dirname+'/../engines/swimmer-feedback-cu.js','utf8');assert.match(fb,/applySwimmerFinish\?\.\(x\)/,'the swimmer panel applies it too');
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.athleteSessionBE?.applySwimmerFinish&&window.MSOS4?.attendanceRoster?.setAttendance,{timeout:40000});
  const r=await p.evaluate(()=>{const M=window.MSOS4,B=M.athleteSessionBE;try{localStorage.removeItem('msos-swimmer-finish-applied-v1')}catch{}
    M.state.athletes=[{id:'f1',full_name:'Finish Swimmer',squad:'National',active:true},{id:'f2',full_name:'Coach Set',squad:'National',active:true}];
    const s=M.parser.parse('WARM-UP\n400 easy\nMAIN SET\n8 x 100 @1:30\n4 x 50 @1:00\n200 easy',{id:'fs1',date:'2026-12-23',dayPart:'PM',squads:['National']});M.state.canonicalSessions[s.id]=s;
    const items=s.blocks.flatMap(b=>b.items);const mid=items[1].id,last=items[items.length-1].id;
    M.attendanceRoster.setAttendance(s,'f1','present');M.attendanceRoster.setAttendance(s,'f2','present');
    const out={};out.first=B.applySwimmerFinish({id:'act1',action_type:'finish',athlete_id:'f1',session_id:'fs1',item_id:mid});
    out.end=B.boundaryFor(s,'f1')?.end?.itemId===mid;out.again=B.applySwimmerFinish({id:'act1',action_type:'finish',athlete_id:'f1',session_id:'fs1',item_id:mid});
    B.endAtItem(s,'f2',items[2].id,{});out.coach=B.applySwimmerFinish({id:'act2',action_type:'finish',athlete_id:'f2',session_id:'fs1',item_id:mid});out.coachKept=B.boundaryFor(s,'f2')?.end?.itemId===items[2].id;
    B.clearEnd?.(s,'f1');out.full=B.applySwimmerFinish({id:'act3',action_type:'finish',athlete_id:'f1',session_id:'fs1',item_id:last});out.noBoundary=!B.boundaryFor(s,'f1')?.end?.itemId;
    out.challenge=B.applySwimmerFinish({id:'act4',action_type:'challenge',athlete_id:'f1',session_id:'fs1',item_id:mid});return out;});
  assert.equal(r.first,'applied');assert.ok(r.end,'their stop line is now their boundary');assert.equal(r.again,'done','applied once');
  assert.equal(r.coach,'coach');assert.ok(r.coachKept,'the coach\'s own boundary stands');
  assert.equal(r.full,'full');assert.ok(r.noBoundary,'reaching the last line ends nothing early');assert.equal(r.challenge,'skip');
  assert.deepEqual(errs,[]);console.log('SWIMMER_FINISH_AUTO_BOUNDARY_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
