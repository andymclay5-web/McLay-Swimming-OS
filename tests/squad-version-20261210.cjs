'use strict';
// 10 Dec 2026 (Andy: "add our modification to lower squads versions of a master session, intermediate might be .66 with
// aerobic work dictated by time and t400. Junior might be .5 -- the starting point for ass coaches ... along with build
// it for me"). Proves engines/squad-version.js:
//  1. Intermediate version of a National session at 66%: aerobic sets keep the same send-offs and the same time with
//     distances cut by the squads' T400 difference (6 x 400 Dev @5:15 -> 6 x 350 @5:15, Intermediate median T400 340 vs
//     National 277.5); reduced-rep sets keep the set window; short quality/underwater work stays whole; the text
//     re-reads to the same metres.
//  2. Junior at 50% with no Junior T400s: cut by load, and says aerobic was not T400-matched.
//  3. Ratios: Intermediate .66 and Junior .5 by default; a changed ratio is kept per squad.
//  4. In the session writer (Build it for me panel) for an Intermediate slot on the same day: "Intermediate version of"
//     lists the National session; tapping it fills the box with the derived session.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:880},hasTouch:true})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.squadVersion&&window.MSOS4?.actions?.openNewSession,{timeout:30000});
  const date=await p.evaluate(()=>{const M=window.MSOS4;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});
    // a weekday a few days ahead that has an Intermediate slot in the timetable
    let date='';for(let i=1;i<14&&!date;i++){const d=new Date(Date.parse(`${today}T12:00:00Z`)+i*86400000).toISOString().slice(0,10);const sl=M.calendar?.slots?.(d)||[];if(sl.some(x=>/intermediate/i.test(x.squad||''))&&sl.some(x=>/national/i.test(x.squad||'')))date=d;}
    const mk=(id,sq)=>({id,full_name:id,squad:sq,active:true});
    M.state.athletes=[mk('n1','National'),mk('n2','National'),mk('n3','National'),mk('n4','National'),mk('i1','Intermediate'),mk('i2','Intermediate'),mk('i3','Intermediate'),mk('j1','Junior')];
    const T=(id,s)=>({id:'t'+id,athlete_id:id,test_name:'T400',stroke:'Freestyle',result_seconds:s,course:'SCM',result_date:'2026-11-01',valid_for_anchor:true});
    M.state.trainingTestResults=[T('n1',270),T('n2',275),T('n3',280),T('n4',285),T('i1',330),T('i2',340),T('i3',350)];
    const sl=(M.calendar?.slots?.(date)||[]).find(x=>/national/i.test(x.squad||''));
    const s=M.parser.parse('WARM UP\n400 free\n4 x 100 IM @1:45\nPRE SET\n8 x 50 kick @1:00\n6 x 25 underwater @0:40\nMAIN SET\n6 x 400 free Development @5:15\n4 x 100 Threshold @1:25\n10 x 50 free @100p @1:30\nWARM DOWN\n200 easy',{date,dayPart:sl?.dayPart||'PM',squads:['National'],course:'SCM'});
    s.id='sv-master';s.identity={...s.identity,date,dayPart:sl?.dayPart||'PM',squads:['National']};M.store.putSession(M.state,s);M.store.save(M.state);return date;});
  assert.ok(date,'the timetable has a day with National and Intermediate');
  // 1+2+3
  const r=await p.evaluate(()=>{const M=window.MSOS4,s=M.state.canonicalSessions['sv-master'];const i=M.squadVersion.derive(s,{squad:'Intermediate'});const j=M.squadVersion.derive(s,{squad:'Junior'});const n=M.squadVersion.derive(s,{squad:'Intermediate',younger:false});
    const reparse=t=>M.session.total(M.parser.parse(t,{date:s.identity.date,dayPart:'PM',squads:['Intermediate'],course:'SCM'}));
    return{i,j,n,iRe:reparse(i.text),jRe:reparse(j.text),defI:M.squadVersion.ratioFor('Intermediate'),defJ:M.squadVersion.ratioFor('Junior')};});
  assert.equal(r.defI,.66);assert.equal(r.defJ,.5);assert.equal(r.i.ratio,.66);
  assert.equal(r.i.aerobicByT400,true);assert.equal(r.i.squadT400.seconds,340);assert.equal(r.i.referenceT400.seconds,277.5);
  assert.match(r.i.text,/6 × 350 free Development @ 5:15/,'aerobic: same reps and send-off, distance from the T400 difference');
  assert.match(r.i.text,/6 x 25 underwater @ ?0:40/,'short underwater work stays whole on the squad interval');
  assert.match(r.i.text,/3 × 100 Development @ 1:55/,'younger-squad rule: aerobic power becomes capacity; fewer reps, same set window');
  assert.match(r.i.text,/^4 × 50 free @100p/m,'younger-squad rule: race pace only a short taste (<=4 reps, <=200m)');assert.equal(r.i.younger,true);assert.ok(r.i.youngerNotes.length>=2);
  assert.match(r.n.text,/Threshold/,'rules off: Threshold kept');assert.doesNotMatch(r.n.text,/^4 × 50 free @100p/m);
  assert.equal(r.iRe,r.i.metres,'the draft text reads back to the same metres');assert.ok(r.i.metres<r.i.masterMetres);
  assert.equal(r.j.aerobicByT400,false,'no Junior T400s: cut by load');assert.ok(r.j.metres<r.i.metres);assert.equal(r.jRe,r.j.metres);
  await p.evaluate(()=>window.MSOS4.squadVersion.setRatio('Intermediate',.75));assert.equal(await p.evaluate(()=>window.MSOS4.squadVersion.ratioFor('intermediate')),.75);await p.evaluate(()=>window.MSOS4.squadVersion.setRatio('Intermediate',.66));
  // 4. in the writer
  await p.evaluate(d=>window.MSOS4.actions.openNewSession({date:d}),date);await p.waitForSelector('#coreSlot');
  const picked=await p.evaluate(()=>{const sel=document.querySelector('#coreSlot');const o=[...sel.options].find(x=>/intermediate/i.test(x.textContent));if(!o)return false;sel.value=o.value;sel.dispatchEvent(new Event('change',{bubbles:true}));return true;});
  assert.ok(picked,'an Intermediate slot to pick');
  await p.evaluate(()=>{if(!document.querySelector('#modalHost [data-msos-build-go]'))document.querySelector('#modalHost [data-msos-tool="build"]')?.click();});
  await p.waitForSelector('#modalHost [data-msos-master-row] [data-msos-start="master"]');
  const row=await p.textContent('#modalHost [data-msos-master-row]');assert.match(row,/Intermediate version of/);assert.match(row,/National/);assert.match(row,/66%/);assert.ok(await p.isChecked('#modalHost [data-msos-master-younger]'),'younger-squad rules on for Intermediate');
  await p.click('#modalHost [data-msos-start="master"]');
  await p.waitForFunction(()=>/6 × 350 free Development @ 5:15/.test(document.querySelector('#coreRaw')?.value||''));
  assert.deepEqual(errors,[],errors.join('\n'));console.log('SQUAD_VERSION_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
