// 23 Dec 2026 -- swimmer-page rebuild (Andy approved the mock: "Order ok, small swimmer access, I like 7 day and season
// options maybe block too"). One file draws the swimmer page: engines/swimmer-instant-open-cn.js. This fails if another
// loaded file takes over renderAthletes, watches the swimmer page for changes, redraws the old performance page over
// it on a data update, or if dosage-ui goes back to watching the whole app.
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');const{chromium}=require('playwright');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const loaded=[...html.matchAll(/src="([^"?]+\.js)/g)].map(m=>m[1]).filter(f=>fs.existsSync(path.join(root,f)));
const OWNER='engines/swimmer-instant-open-cn.js',BASE=new Set(['app.js','v4-correct.js',OWNER]);
for(const f of loaded){if(BASE.has(f))continue;const s=fs.readFileSync(path.join(root,f),'utf8');
  assert.ok(!/(?:UI|M\.ui)\.renderAthletes\s*=(?!=)/.test(s),`${f} must not take over the swimmer page (renderAthletes)`);
  assert.ok(!/MutationObserver[^;]{0,200}#athletesView|querySelector\('#athletesView'\)[^;]{0,80};?[^;]{0,80}new MutationObserver/.test(s),`${f} must not watch the swimmer page`);}
const du=fs.readFileSync(path.join(root,'engines/dosage-ui.js'),'utf8');assert.ok(!/#appMain/.test(du),'dosage-ui must not watch the whole app');
const BASE_URL=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE_URL);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.navigationEngine&&window.MSOS4?.swimmerInstantOpenCN?.installed,{timeout:40000});
  await p.evaluate(()=>{const M=window.MSOS4;M.state.athletes=[{id:'a1',full_name:'Test Swimmer',squad:'National',active:true}];M.state.attendance=M.state.attendance||[];
    for(let k=1;k<=6;k++){const d=new Date(Date.now()-k*3*864e5).toISOString().slice(0,10);const s=M.parser.parse('MAIN SET\n8 x 100 @1:30 threshold\n200 easy',{id:'po'+k,date:d,dayPart:'PM',squads:['National']});s.status='finished';s.finish={at:d};M.state.canonicalSessions[s.id]=s;M.state.attendance.push({session_id:s.id,athlete_id:'a1',status:'present'});}
    M.state.settings.selectedAthleteId='a1';M.state.settings.loopAthleteTab='training';M.state.settings.swimmerTrainingPeriod='28';M.navigationEngine.go('athletes',{restore:false});});
  await p.waitForFunction(()=>document.querySelector('#athletesView [data-cn-period]'),{timeout:15000});
  const r=await p.evaluate(async()=>{const M=window.MSOS4,v=document.querySelector('#athletesView');const out={owner:/renderFast/.test(String(M.ui.renderAthletes))};
    out.periods=[...v.querySelectorAll('[data-cn-period]')].map(x=>x.textContent);out.label=v.querySelector('.cn-period-label')?.textContent;
    out.exposureFold=!!v.querySelector('[data-msos-dosage="athlete"]');out.background=/Training background/.test(v.textContent);
    v.querySelector('[data-cn-period="7"]').click();await new Promise(r=>setTimeout(r,200));out.label7=v.querySelector('.cn-period-label')?.textContent;
    dispatchEvent(new Event('msos:data-updated'));dispatchEvent(new Event('msos:evidence-ready'));await new Promise(r=>setTimeout(r,600));
    out.oldPage=/SWIMMER PERFORMANCE/.test(v.innerHTML);out.stillOwner=!!v.querySelector('[data-cn-panel]');return out;});
  assert.ok(r.owner,'renderAthletes is the swimmer page owner');
  assert.deepEqual(r.periods,['7 days','28 days','Block','Season']);assert.equal(r.label,'Last 28 days');assert.equal(r.label7,'Last 7 days');
  assert.equal(r.exposureFold,false,'no separate Training exposure section');assert.equal(r.background,false,'no Training background fold');
  assert.equal(r.oldPage,false,'a data update must not redraw the old performance page');assert.ok(r.stillOwner);
  assert.deepEqual(errs,[]);console.log('SWIMMER_PAGE_ONE_OWNER_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
