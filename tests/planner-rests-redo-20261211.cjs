'use strict';
// 11 Dec 2026 (Andy, on the National holiday PDF 21 Dec - 9 Jan: "Missing rest intervals and or send off times").
//  1. SM.addRests gives a repeat set with no send-off or rest his usual one (10sR / 15sR, MAX 25 @ 0:45, dive @ 1:00,
//     200 pace 50 @ 1:15) and leaves anything already timed -- own line "On 1.15" / "Rest · 10 sec" included;
//  2. the planner's "Redo" redrafts a future session it made that nobody edited, keeping the same session id, and
//     never touches a session a coach wrote.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.bulkSessions?.replaceable&&window.MSOS4?.sessionMethodology?.addRests&&window.MSOS4?.calendar?.slots,{timeout:30000});
  const r=await p.evaluate(()=>{const SM=window.MSOS4.sessionMethodology;return SM.addRests(['16x25','1 scull','1 15 max','4x100 kick desc 1-4 15sr','8 x 200','4 IM — Regeneration','Rest · 10 sec','4 x 150 Kick with Fins','3 x 200 Freestyle','4 x dive 15 max','8 x 25 Dive Start','4 x 50 #1 @200 Pace','12x50 kick desc 1-4','4 hbs','On 1.15','400 Choice','3x50 1 build, 1 max @ 1:30'].join('\n')).split('\n');});
  const at=t=>r.find(l=>l.startsWith(t));
  assert.equal(at('16x25'),'16x25 @ 0:45','mixed 25s with max: @ 0:45');
  assert.equal(at('4x100 kick'),'4x100 kick desc 1-4 15sr','already has rest');
  assert.equal(at('8 x 200'),'8 x 200','rest on its own line below');
  assert.equal(at('4 x 150'),'4 x 150 Kick with Fins 10sR');assert.equal(at('3 x 200'),'3 x 200 Freestyle 15sR','200s: 15sR');
  assert.equal(at('4 x dive'),'4 x dive 15 max @ 1:00','dive work: walk back');assert.equal(at('8 x 25 Dive'),'8 x 25 Dive Start @ 1:00');
  assert.equal(at('4 x 50 #1'),'4 x 50 #1 @200 Pace @ 1:15','200 pace 50s');
  assert.equal(at('12x50'),'12x50 kick desc 1-4','send-off on its own line');assert.equal(at('400 Choice'),'400 Choice','single swims untouched');
  assert.equal(at('3x50'),'3x50 1 build, 1 max @ 1:30');
  const g=await p.evaluate(async()=>{const M=window.MSOS4,B=M.bulkSessions;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const add=n=>new Date(Date.parse(`${today}T12:00:00Z`)+n*86400000).toISOString().slice(0,10);
    let date='',slot=null;for(let i=2;i<14&&!date;i++){const d=add(i);const s=M.calendar.slots(d).find(x=>/national/i.test(x.squad));if(s){date=d;slot=s;}}
    const id=M.calendar.identityFromSlot(slot,'Planned');const s=M.parser.parse('MAIN SET\n16x25\n1 scull',id);s.identity={...s.identity,...id};s.id='planned-1';s.metadata={...(s.metadata||{}),intakeSource:'bulk-plan'};M.store.putSession(M.state,s);
    const keep=await B.generate({from:date,to:date,squads:['National']});
    const redo=await B.generate({from:date,to:date,squads:['National'],redoPlanned:true});
    const row=redo.find(x=>x.replaces==='planned-1');if(row)row.text='MAIN SET\n10 x 100 free @1:30';
    const res=await B.apply(redo);const saved=M.session.serialize(M.state.canonicalSessions['planned-1']);
    const coach=M.parser.parse('MAIN SET\n5 x 100 free',id);coach.identity={...coach.identity,...id};coach.id='planned-1';coach.metadata={intakeSource:'manual'};M.store.putSession(M.state,coach);
    const again=await B.generate({from:date,to:date,squads:['National'],redoPlanned:true});
    return{date,keep:keep.filter(x=>/national/i.test(x.squad)).map(x=>[x.existing,x.source]),row:row&&{source:row.source},saved,again:again.filter(x=>/national/i.test(x.squad)).map(x=>[x.existing,!!x.replaces]),past:B.replaceable({...s,identity:{...s.identity,date:'2020-01-01'}})};});
  assert.ok(g.keep.some(([e,s])=>e&&s==='Already written'),'without Redo the planner session is kept');
  assert.ok(g.row&&/redoes the planner's draft/.test(g.row.source),`Redo offers it again: ${JSON.stringify(g.row)}`);
  assert.match(g.saved,/10 x 100 free @1:30/,'redone in place, same session id');
  assert.ok(g.again.some(([e,rep])=>e&&!rep),'a coach-written session is never redone');assert.equal(g.past,false,'past sessions are not redone');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('PLANNER_RESTS_REDO_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
