'use strict';
// 21 Dec 2026 (Andy: split sessions -- "Can all be tied to fina points top event range to determine. If base set is for 200
// to 400 fr then sprint version is shorter w more rest and dist longer with less, form to suit etc optional to add all
// swimmers some or none" / "200 400 middle ... with an IMers version, 800 up dist or 400 swimmers that swim up" / "Base
// recommendations on some research about needs of different events").
// A set under "MAIN SET (200-400 FR)" gives each swimmer the version for their top WA-points event: sprint halves the reps on
// the same send-off, distance lengthens them on less rest per 100, IM and form swim it in IM / their stroke, the easy work in
// the block stays as written, a swimmer the coach switches off swims the base set, and per-swimmer reporting counts the
// version each swimmer swam.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.parser&&window.MSOSEngines?.EventVersions&&window.MSOS4?.dosageEngine,{timeout:30000});
  const r=await p.evaluate(()=>{const M=window.MSOS4,E=window.MSOSEngines,P=M.performanceEngine,D=M.dosageEngine;
    const ev={sp:[{distance:50,stroke:'Freestyle',points:600},{distance:100,stroke:'Freestyle',points:580}],mid:[{distance:200,stroke:'Freestyle',points:600}],dist:[{distance:400,stroke:'Freestyle',points:600},{distance:800,stroke:'Freestyle',points:590}],d15:[{distance:1500,stroke:'Freestyle',points:600}],im:[{distance:200,stroke:'IM',points:600}],br:[{distance:200,stroke:'Breaststroke',points:600}],none:[]};
    const orig=P.rankedEvents;P.rankedEvents=a=>ev[a.id]||orig(a);M.state.eventVersionChoices={};
    try{const s=M.parser.parse('WARM-UP\n400 easy\nMAIN SET (200-400 FR)\n8 x 100 @1:30\n200 easy',{id:'evv',date:'2026-12-21',dayPart:'PM',squads:['National']});
      const blk=s.blocks.find(x=>x.type==='main_set'),item=blk.items[0],easy=blk.items[1],ath=id=>({id,full_name:id,squad:'National',active:true});
      const out={heading:blk.heading,range:E.EventVersions.setRange(s,item)?.label};
      /* 29 Dec 2026: versions are off until the coach splits the set */E.EventVersions.setChoice(s,item,'*',true);
      for(const id of Object.keys(ev)){const it=E.Coordinator.prescription(s,item,ath(id),M.state).item;out[id]=`${it.reps}x${it.distance}${it.stroke?` ${it.stroke}`:''} @${it.cycleSeconds}`;}
      out.easy=E.Coordinator.prescription(s,easy,ath('sp'),M.state).item.raw;
      out.doseSprint=Math.round(D.session(s,M.state,{athlete:ath('sp'),delivered:false})?.rawMetres||0);
      E.EventVersions.setChoice(s,item,'sp',false);out.sprintOff=E.Coordinator.prescription(s,item,ath('sp'),M.state).item.raw;
      {const w=M.parser.parse('MAIN SET (50-1500 FR)\n8 x 100 @1:30',{id:'evw'});const wi=w.blocks[0].items[0];E.EventVersions.setChoice(w,wi,'*',true);const wit=E.Coordinator.prescription(w,wi,ath('d15'),M.state).item;out.d15b=`${wit.reps}x${wit.distance} @${wit.cycleSeconds}`;}
      {const u=M.parser.parse('PRE SET\n8 x 100 @1:30',{id:'evu'});out.unmarked=E.Coordinator.prescription(u,u.blocks[0].items[0],ath('sp'),M.state).item.raw;const m=M.parser.parse('MAIN SET\n8 x 100 @1:30',{id:'evm'});E.EventVersions.setChoice(m,m.blocks[0].items[0],'*',true);const mi=E.Coordinator.prescription(m,m.blocks[0].items[0],ath('sp'),M.state).item;out.mainAuto=`${mi.reps}x${mi.distance} @${mi.cycleSeconds}`;}
      return out;}finally{P.rankedEvents=orig;M.state.eventVersionChoices={};}});
  assert.equal(r.heading,'MAIN SET (200-400 FR)');assert.equal(r.range,'200-400 FR');
  assert.equal(r.sp,'8x50 @90','sprint: half the rep on the same send-off');
  assert.equal(r.mid,'8x100 @90','middle: the base set');assert.equal(r.none,'8x100 @90','no ranked events: the base set');
  assert.equal(r.dist,'8x100 @90','a 400 swimmer is inside a 200-400 set: swims it with the group (21 Dec 2026)');
  assert.equal(r.d15,'4x200 @155');/* 24 Dec 2026: a version never runs longer than the set as written (5 x 2:35 = 12:55 > 8 x 1:30 = 12:00) */
  assert.equal(r.im,'7x100 IM @100','IM version, inside the set\'s 12:00');assert.equal(r.br,'6x100 Breaststroke @110','form version in their stroke, inside the set\'s 12:00');
  assert.equal(r.easy,'200 easy','easy work in the block stays as written');
  assert.equal(r.doseSprint,1000,'the sprinter is counted for the version swum: 400 + 8x50 + 200');
  assert.equal(r.sprintOff,'8 x 100 @1:30','switched off: swims the base set');
  assert.equal(r.unmarked,'8 x 100 @1:30','an unmarked set outside the main set is never versioned');
  assert.equal(r.mainAuto,'8x50 @90','24 Dec 2026: an unmarked MAIN SET set gets an automatic range, so a sprinter gets the sprint version');
  assert.equal(r.d15b,'8x100 @90','a set marked for every event (50-1500): everyone together');
  assert.deepEqual(errs,[]);console.log('EVENT_VERSIONS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
