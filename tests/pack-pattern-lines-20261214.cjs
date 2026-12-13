'use strict';
// 14 Dec 2026 (holiday PDFs before they go out; Andy: "If you spot them and you know it's not what I want fix it"). Proves:
// '1-4 HBS / 5-8 Br Kick / 9-12 Streamline bk' are rep ranges ('#1–4 HBS'), not '#1 4 HBS'; '1 15m max / 2 15m max / 3 underwater
// / 4 underwater' under 4 x 25 are rep numbers; '4- fr' counts read '4 fr'; and '#1—2 @ 200 Pace · #3—4 @ 100 Pace' is not
// repeated by '@ 200 Pace · @ 100 Pace'.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const SRC=`PRE SET\n12x50 Kick @1:10\nDesc 1-3\n1-4 HBS\n5-8 Br Kick no board — body line\n9-12 Streamline bk\n2 Rounds:\n  4 x 25 Choice @ 1:00\n1 15m max\n2 15m max\n3 underwater\n4 underwater\n\nMAIN SET\n16 x 100 kick desc 1 to 4 on 2.15\n4- fr\n4-#1\n4- fob\n4- choice\n4 x 50 #1 @ 1:30\n#1—2 @ 200 Pace\n#3—4 @ 100 Pace\n\nWARM DOWN\n200 Easy`;
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async src=>{const M=window.MSOS4;M.state.athletes=[{id:'pl',full_name:'Pat Lines',squad:'National',active:true}];M.state.captures=[];
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const day=new Date(Date.parse(`${today}T12:00:00Z`)+3*864e5).toISOString().slice(0,10);
    const id={date:day,dayPart:'AM',squads:['National'],course:'SCM',title:'AM · National'};const s=M.parser.parse(src,{...id,id:'pl1'});s.id='pl1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    const kick=s.blocks[0].items[0];
    const h=String(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['pl']}));const pg=h.slice(h.lastIndexOf('<article class="sp-pg"')).replace(/<[^>]+>/g,'\n').replace(/\n\s*\n+/g,'\n');
    return{kick:kick.pattern.map(x=>[x.from,x.count,x.text]),total:M.parser.parse(src,{...id,id:'pl2'}).blocks.reduce((t,b)=>t,0),pg};},SRC);
  assert.deepEqual(r.kick,[[1,4,'HBS'],[5,4,'Br Kick no board — body line'],[9,4,'Streamline bk']]);
  assert.match(r.pg,/#1–4 HBS · #5–8 Br Kick no board — body line · #9–12 Streamline bk/);
  assert.match(r.pg,/#1 15m max · #2 15m max · #3 underwater · #4 underwater/);
  assert.match(r.pg,/4 fr · 4 #1 · 4 fob · 4 choice/);
  assert.match(r.pg,/#1—2 @ 200 Pace · #3—4 @ 100 Pace/);assert.doesNotMatch(r.pg,/^@ 200 Pace · @ 100 Pace$/m,'pace line not repeated');
  assert.deepEqual(errors,[]);
  console.log('PACK_PATTERN_LINES_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
