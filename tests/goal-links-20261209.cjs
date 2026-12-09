'use strict';
// 9 Dec 2026 (Andy: goals reinforced by the weekly plan and key sessions; process wins like "out in 57.3" count).
// Main-set race/speed work in a goal's stroke at or under its distance serves it; warm-up, kick and drill never do.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.goalLinks&&window.MSOS4?.swimmerGoals,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{const M=window.MSOS4,L=M.goalLinks;const today=new Date().toISOString().slice(0,10),d2=new Date(Date.now()-3*864e5).toISOString().slice(0,10);
    const mk=(src,date,slot)=>{const s=M.parser.parse(src,{date,dayPart:slot,squads:['National'],course:'SCM'});M.store.putSession(M.state,s);return s;};
    const s1=mk("Warm up\n4x50 free max\n\nMain set\n3 rounds\n2x25 under water on 45\n50 free max on 2.30\n4x50 kick max on 1.30\n\nWarm down\n100 choice",today,'PM');
    const s2=mk("Warm up\n400 free\n\nMain set\n8x100 free threshold on 1.30\n\nWarm down\n200 easy",d2,'AM');
    const a={id:'el',full_name:'Elliott Test',squad:'National',active:true,sex:'M'};M.state.athletes=[a];
    M.state.attendance=[{athlete_id:'el',session_id:s1.id,status:'present'},{athlete_id:'el',session_id:s2.id,status:'present'}];
    M.state.swimmerOwnGoals={el:{goals:[{id:'g1',kind:'time',course:'SCM',distance:50,stroke:'Freestyle',target_seconds:25.5,status:'active'},{id:'g2',kind:'process',text:'Out in 27.0 on my 100 Free',status:'active'},{id:'g3',kind:'time',course:'SCM',distance:100,stroke:'Backstroke',target_seconds:62,status:'active'}],comments:{}}};
    const goals=L.goals('el');const g1=goals.find(x=>x.id==='g1'),g2=goals.find(x=>x.id==='g2'),g3=goals.find(x=>x.id==='g3');
    return{g2ev:[g2.distance,g2.stroke],g2split:g2.split,s1g1:L.serving(s1,g1,a),s1g3:L.serving(s1,g3,a),s2g1:L.serving(s2,g1,a),ks:L.keySessions(a,g1),inplay:L.inPlay(s1).map(x=>x.goal.id),html:L.inPlayHtml(s1),forSw:L.forSwimmer(a)};});
  assert.deepEqual(r.g2ev,[100,'Freestyle'],'process goal reads its event');assert.deepEqual(r.g2split,{at:50,seconds:27},'"out in 27.0" on a 100 = the 50 split');
  assert.deepEqual(r.s1g1,['50 free max @ 2:30'],'main-set speed work serves the goal; warm-up and kick do not');
  assert.deepEqual(r.s1g3,[],'other stroke: no');assert.deepEqual(r.s2g1,[],'threshold work is not race work');
  assert.equal(r.ks.length,1);assert.equal(r.ks[0].line,'50 free max @ 2:30');
  assert.deepEqual(r.inplay.sort(),['g1','g2'],'50 free max serves the 50 free time goal and the 100 free process goal');
  assert.match(r.html,/Goals in play/);assert.match(r.html,/Elliott · 50 Freestyle 25\.50/);
  assert.equal(r.forSw.g1.count,1);
  // swimmer page: the link line and the process check against real splits
  const portal=fs.readFileSync('swimmer-portal.js','utf8');const src=portal.slice(portal.indexOf('  const rclock='),portal.indexOf('  function racing(p){'));
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const SNAP={recent_races:[{date:'2026-11-20',meet:'Canterbury Champs',course:'SCM',distance:100,stroke:'Freestyle',seconds:57.9,splits:[{metres:50,cumulative:26.84},{metres:100,cumulative:57.9}]}],fresh_results:[],
    goals:{goals:[{id:'g2',kind:'process',text:'Out in 27.0 on my 100 Free',status:'active'},{id:'g1',kind:'time',course:'SCM',distance:50,stroke:'Freestyle',target_seconds:25.5,status:'active'}],comments:{}}};
  const ctx={esc,Date,Math,Number,String,SNAP,Map,Set,JSON,Object,PARENT:false,meet:()=>''};vm.createContext(ctx);vm.runInContext(src+';this.goalsCard=goalsCard;',ctx);
  const html=ctx.goalsCard({performance:{events:[]},goalLinks:r.forSw});
  assert.match(html,/Done in a race: out in 26\.84 at Canterbury Champs/,'the real split meets the process goal');
  assert.match(html,/Trained for it: 1 session in 4 weeks · .*50 free max @ 2:30/);
  assert.ok(fs.readFileSync('engines/session-methodology.js','utf8').includes('in play`'),'the brief names goals in play');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('GOAL_LINKS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
