// 29 Dec 2026 (Andy: "I want the split sessions to be secondary and the written set the default, might say today
// sprinters will break off and do... Also add the button to change board to lighter screen, or just the old one").
const assert=require('node:assert/strict'),fs=require('fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const css=fs.readFileSync(__dirname+'/../engines/board-deep.css','utf8');assert.ok(!/body\[data-msos-view="board"\]\{/.test(css)&&/data-board-theme="classic"/.test(css),'dark look switches off with the classic theme');
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOSEngines?.EventVersions&&window.MSOS4?.navigationEngine,{timeout:40000});
  const r=await p.evaluate(async()=>{const M=window.MSOS4,E=window.MSOSEngines,V=E.EventVersions,P=M.performanceEngine;const ev={s1:[{distance:50,stroke:'Freestyle',points:600}],s2:[{distance:100,stroke:'Freestyle',points:600}],d1:[{distance:1500,stroke:'Freestyle',points:600}],m1:[{distance:200,stroke:'Freestyle',points:600}]};
    const orig=P.rankedEvents;P.rankedEvents=(a,...x)=>ev[a.id]||orig(a,...x);M.state.athletes=Object.keys(ev).map(id=>({id,full_name:id,squad:'National',active:true}));M.state.eventVersionChoices={};
    const today=new Date(Date.now()+13*36e5).toISOString().slice(0,10);const s=M.parser.parse('MAIN SET\n8 x 100 @1:30 threshold',{id:'vdo',date:today,dayPart:'PM',squads:['National']});M.state.canonicalSessions[s.id]=s;const it=s.blocks[0].items[0];
    const kind=id=>E.Coordinator.prescription(s,it,M.state.athletes.find(a=>a.id===id),M.state).item.eventVersion?.kind||'written';const all=()=>Object.keys(ev).map(kind).join(',');
    const out={start:all()};V.setKind(s,it,'sprint',true,M.state,M.state.athletes);out.sprint=all();V.setChoice(s,it,'*',false);out.back=all();V.setChoice(s,it,'d1',true,M.state,M.state.athletes);out.one=all();V.setChoice(s,it,'d1',false,M.state,M.state.athletes);out.none=all();out.split=V.isSplit(s,it);
    M.state.settings.selectedSessionId=s.id;M.navigationEngine.go('board',{restore:false});await new Promise(r=>setTimeout(r,800));
    out.btn=document.querySelector('#boardView .msos-split-btn')?.textContent||'';out.theme0=document.body.dataset.boardTheme;document.querySelector('#boardView [data-msos-theme]').click();await new Promise(r=>setTimeout(r,300));out.theme1=document.body.dataset.boardTheme;out.saved=M.state.settings.boardTheme;
    document.querySelector('#boardView [data-msos-theme]').click();await new Promise(r=>setTimeout(r,300));out.theme2=document.body.dataset.boardTheme;P.rankedEvents=orig;return out;});
  assert.equal(r.start,'written,written,written,written','everyone swims the set as written until the coach splits it');
  assert.equal(r.sprint,'sprint,sprint,written,written','"today sprinters will break off": only the sprinters split');
  assert.equal(r.back,'written,written,written,written','All as written');assert.equal(r.one,'written,written,distance,written','one swimmer split off alone');
  assert.equal(r.none,'written,written,written,written');assert.equal(r.split,false);assert.equal(r.btn,'Split…');
  assert.equal(r.theme0,'deep');assert.equal(r.theme1,'classic');assert.equal(r.saved,'classic');assert.equal(r.theme2,'deep');
  assert.deepEqual(errs,[]);console.log('VERSIONS_DEFAULT_OFF_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
