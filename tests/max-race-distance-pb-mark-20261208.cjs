'use strict';
// 8 Dec 2026 (Andy, Tue PM Board: "3 rounds / 2x25 under water on 45 / 50 #1 max on 2.30 / 2x25 under water on 45 /
// 100 #1 max on 3.30" -- TIMES opened with every swimmer's stroke and no times: "Why no times showing"). A MAX swim of
// a whole race distance shows the swimmer's PB for it as the mark; part distances, kick, drill, underwater and
// equipment MAX work stay untimed.
// Andy, 9 Dec: push start = PB + 1.7s (free/fly/IM), backstroke + 0.9s, breaststroke + 1.9s.
// Andy, same night: "We need to take into account push start, it's only from a dive if dive or dive start is mentioned".
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOSEngines?.Coordinator&&window.MSOS4?.boardEngine?.targetSummary,{timeout:30000});await p.waitForTimeout(800);
  const r=await p.evaluate(()=>{const M=window.MSOS4,E=window.MSOSEngines;
    const src="Warm up\n600 free msc\n\nPre set\n16x50 kick desc 1-4 on 1.15\n200 #1 drill\n\nMain set\n3 rounds\n2x25 under water on 45\n50 #1 max on 2.30\n2x25 under water on 45\n100 #1 max on 3.30\n50 #1 max dive start on 2.30\n50 back max on 2.30\n50 breast max on 2.30\n4x25 bands only max on 45\n8x12.5 max on 45\n4x50 kick max on 1.30\n\nWarm down \n100 choice";
    const s=M.parser.parse(src,{date:'2026-12-08',dayPart:'PM',squads:['National'],course:'SCM'});M.store.putSession(M.state,s);
    const a={id:'el',full_name:'Elliott Test',squad:'National',active:true,sex:'M'};M.state.athletes=[a];
    M.state.resultsEventHistory=[[50,26.5,'Freestyle'],[100,57.8,'Freestyle'],[50,30.1,'Backstroke'],[50,33.4,'Breaststroke']].map(([d,t,st],i)=>({athlete_id:'el',athlete_name:'Elliott Test',result_id:'r'+i,distance:d,stroke:st,course:'SCM',result_time_seconds:t,result_date:'2026-10-01',meet_name:'m'}));
    M.state.settings.evidenceRevision=(M.state.settings.evidenceRevision||0)+1;
    const all=[];const walk=xs=>{for(const x of xs||[]){if(x.kind==='set')all.push(x);walk(x.items);}};walk(s.blocks.flatMap(bl=>bl.items||[]));
    const at=re=>all.find(x=>re.test(x.raw||''));const t=it=>E.Coordinator.prescription(s,it,a,M.state).target;
    return{total:M.parser.totalDistance?.(s)??null,m50:t(at(/^50 #1 max @/i)),dive:t(at(/max dive/i)),back:t(at(/^50 back max/i)),breast:t(at(/^50 breast max/i)),m100:t(at(/^100 #1 max/i)),bands:t(at(/bands only max/i)).status,tiny:t(at(/12\.5/)).status,kick:t(at(/kick max/i)).status,uw:t(at(/under water/i)).status};});
  assert.equal(r.m50.status,'ok',JSON.stringify(r.m50));assert.equal(r.m50.seconds,28.2,'push start: PB + 1.7');assert.match(r.m50.source,/push/);
  assert.equal(r.m100.status,'ok',JSON.stringify(r.m100));assert.equal(r.m100.seconds,59.5,'push start 100: PB + 1.7');assert.match(r.m100.source,/push/);
  assert.equal(r.dive.status,'ok',JSON.stringify(r.dive));assert.equal(r.dive.seconds,26.5,'dive start written: the PB itself');assert.match(r.dive.source,/dive/);
  assert.equal(r.back.seconds,31,'backstroke push: PB + 0.9');assert.equal(r.breast.seconds,35.3,'breaststroke push: PB + 1.9');
  for(const k of ['bands','tiny','kick','uw'])assert.notEqual(r[k],'ok',`${k} MAX work stays untimed`);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('MAX_RACE_DISTANCE_PB_MARK_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
