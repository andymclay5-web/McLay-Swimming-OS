// 29 Dec 2026 (Andy: "send an invite to Shane for camp to add his swimmers details and t400 results, tm file or database
// info so it's live for camp"): the Camp swimmers screen. The saving is the msos-camp-intake edge function; here the
// fetch is stubbed so the test checks what the screen sends and what it does with the answer.
const assert=require('node:assert/strict'),fs=require('fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const fn=fs.readFileSync(__dirname+'/../supabase/functions/msos-camp-intake/index.ts','utf8');
assert.match(fn,/is_visitor: true/,'only ever adds visitors');assert.match(fn,/already one of ours|state: "ours"/,'never changes a club swimmer');
assert.match(fn,/add_session_participants !== true/,'a coach needs add-participant permission');assert.match(fn,/addDays\(to, 1\)/,'closes the day after camp');
const app=fs.readFileSync(__dirname+'/../app.js','utf8'),acc=fs.readFileSync(__dirname+'/../engines/access-authority.js','utf8'),mail=fs.readFileSync(__dirname+'/../supabase/functions/msos-coach-invite-email/index.ts','utf8');
assert.match(app,/msos-coach-invite-email/,'the invite can be emailed from MSOS');assert.match(mail,/coach_invitations\?organisation_id=eq\.\$\{org\}&token=eq\./,'the email goes only to the address on the invite');assert.match(mail,/mclay_is_owner/,'head coach only');
assert.match(acc,/sh\(g\.from,-21\)/,'three weeks before camp');assert.match(acc,/msos_groups/,'a camp coach sees the camp swimmers (Andy 29 Dec 2026)');
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.campIntake&&window.MSOS4?.navigationEngine,{timeout:40000});
  const r=await p.evaluate(async()=>{const M=window.MSOS4,X=M.campIntake;const t=new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Auckland'}).format(new Date());const to=new Date(Date.parse(t+'T00:00:00Z')+5*864e5).toISOString().slice(0,10);
    M.state.athletes=[{id:'a1',full_name:'Seth Knights',squad:'National',active:true,source_profile:{msos_groups:[{name:'Camp',from:t,to}]}}];
    const out={lines:X.parseLines('Jane Smith, 2011, F, 5:12.3, Free\nTom Lee\t14/03/2010\tM\t6:01.0\tback\nSolo\n')};
    const sent=[];M.cloud=M.cloud||{};const old=M.cloud.fetch;M.cloud.fetch=async(path,o)=>{const body=JSON.parse(o.body);sent.push({path,body});return{added:[{id:'ath-jane-smith-1',full_name:'Jane Smith',squad:'Camp',active:true,is_visitor:true,source_profile:{msos_groups:[{name:'Camp',from:t,to}]}}],already:[{name:'Tom Lee',athlete_id:'ath-tom'}],group:{name:'Camp',from:t,to}};};
    const t400=[];const st=M.timing.saveT400;M.timing.saveT400=(...a)=>{t400.push(a.slice(0,2).concat([a[5]]));};
    const s=M.parser.parse('MAIN SET\n4 x 100',{id:'ci',date:t,dayPart:'PM',squads:['Camp']});M.state.canonicalSessions[s.id]=s;M.state.settings.selectedSessionId=s.id;M.navigationEngine.go('board',{restore:false});await new Promise(r=>setTimeout(r,600));out.btn=document.querySelector('#boardView [data-msos-camp-intake]')?.textContent||'';
    document.querySelector('#boardView [data-msos-camp-intake]').click();await new Promise(r=>setTimeout(r,200));
    document.querySelector('#modalHost [data-ci-lines]').value='Jane Smith, 2011, F, 5:12.3, Free\nTom Lee, 2010, M, 6:01.0, Back';document.querySelector('#modalHost [data-ci-add-lines]').click();await new Promise(r=>setTimeout(r,300));
    out.sent=sent;out.t400=t400;out.msg=document.querySelector('#modalHost [data-ci-out]')?.textContent;out.inState=!!M.state.athletes.find(a=>a.id==='ath-jane-smith-1');
    M.state.canonicalSessions={};M.state.settings.selectedSessionId='';M.ui.renderBoard();out.emptyBtn=document.querySelector('#boardView [data-msos-camp-intake]')?.textContent||'';
    M.state.athletes=[];out.none=X.button();M.cloud.fetch=old;M.timing.saveT400=st;return out;});
  assert.deepEqual(r.lines,[{name:'Jane Smith',birth_year:'2011',sex:'F',t400:'5:12.3',stroke:'Freestyle'},{name:'Tom Lee',dob:'2010-03-14',sex:'M',t400:'6:01.0',stroke:'Backstroke'}],'typed lines read; a single name is skipped');
  assert.equal(r.btn,'Camp swimmers');assert.equal(r.sent[0].path,'/functions/v1/msos-camp-intake');assert.equal(r.sent[0].body.action,'add_manual');assert.equal(r.sent[0].body.home_club,'Timaru');
  assert.ok(!('t400' in r.sent[0].body.swimmers[0]),'T400 is not sent to the intake; it goes through the T400 owner');
  assert.deepEqual(r.t400,[['ath-jane-smith-1','5:12.3','Freestyle'],['ath-tom','6:01.0','Backstroke']]);assert.ok(r.inState);assert.match(r.msg,/Added 1 swimmer and 2 T400s/);
  assert.equal(r.emptyBtn,'Camp swimmers','a camp coach with no session yet still sees Camp swimmers (30 Dec 2026)');assert.equal(r.none,'','no camp, no button');assert.deepEqual(errs,[]);console.log('CAMP_INTAKE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
