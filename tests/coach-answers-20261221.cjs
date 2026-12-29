// 21 Dec 2026 -- Andy answered "Yes to all": (1) 15m/35m reps count toward volume (the written TOTAL is checked against them);
// (2) a kick build with no target tops out at max speed; (3) the Board warns when the written TOTAL doesn't match what was
// counted; (4) the stroke send-off factors stand; (5) a 400 freestyler counts as distance for event versions.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.parser&&window.MSOSEngines?.EventVersions&&window.MSOS4?.dosageEngine,{timeout:30000});
  const r=await p.evaluate(()=>{const M=window.MSOS4,E=window.MSOSEngines,P=M.performanceEngine,D=M.dosageEngine,out={};
    const sys=src=>{const s=M.parser.parse(src,{id:'ca'+Math.random(),date:'2026-12-21',dayPart:'PM',squads:['National']});const d=D.session(s,M.state,{delivered:false});return Object.fromEntries(Object.entries(d.systems||{}).filter(([,v])=>v.metres>0).map(([k,v])=>[k,Math.round(v.metres)]));};
    out.kick=sys('MAIN SET\n6 x 100 kick build @2:00');
    out.swim=sys('MAIN SET\n6 x 100 build @2:00');
    const t=M.parser.parse('MAIN SET\n4 x 15 max @1:00\n4 x 35 max @1:30\n200 easy\nTOTAL 200m',{id:'catot'});out.parsed=t.metadata.parsedTotal;out.match=t.metadata.totalMatches;
    const orig=P.rankedEvents;P.rankedEvents=a=>({f4:[{distance:400,stroke:'Freestyle',points:600},{distance:200,stroke:'Freestyle',points:580}],im4:[{distance:400,stroke:'IM',points:600}]})[a.id]||orig(a);M.state.eventVersionChoices={};
    try{const s=M.parser.parse('MAIN SET (200-400 FR)\n8 x 100 @1:30',{id:'cav'});const it=s.blocks[0].items[0],ath=id=>({id,full_name:id,squad:'National',active:true});
      const sp=M.parser.parse('MAIN SET (50-100 FR)\n8 x 50 @1:00',{id:'cas'});E.EventVersions.setChoice(sp,sp.blocks[0].items[0],'*',true);E.EventVersions.setChoice(s,it,'*',true);out.f4=E.Coordinator.prescription(sp,sp.blocks[0].items[0],ath('f4'),M.state).item.eventVersion?.kind;out.f4in=E.Coordinator.prescription(s,it,ath('f4'),M.state).item.eventVersion?.kind||'as written';out.im4=E.Coordinator.prescription(s,it,ath('im4'),M.state).item.eventVersion?.kind;}finally{P.rankedEvents=orig;}
    return out;});
  assert.ok(r.kick['Speed / Max']>0||r.kick['Max bursts']>0,'kick build tops out at max speed: '+JSON.stringify(r.kick));
  assert.ok(!r.swim['Speed / Max']&&!r.swim['Max bursts'],'a swim 100 build keeps its own top: '+JSON.stringify(r.swim));
  assert.equal(r.parsed,400,'15m and 35m reps count: 60 + 140 + 200');assert.equal(r.match,false,'written TOTAL leaving them out is a mismatch');
  assert.equal(r.f4,'distance','a 400 freestyler gets the distance version of a sprint set');assert.equal(r.f4in,'as written','and swims a 200-400 set with the group');assert.equal(r.im4,'im','a 400 IMer gets the IM version');
  const src=require('fs').readFileSync(__dirname+'/../engines/board.js','utf8');assert.match(src,/function totalWarning\(session\)/);assert.match(src,/\$\{totalWarning\(session\)\}/);
  assert.deepEqual(errs,[]);console.log('COACH_ANSWERS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
