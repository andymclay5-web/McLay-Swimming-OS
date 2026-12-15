'use strict';
// 10 Dec 2026 (Andy: "send individual programs to all swimmers, a squad or a group or individuals in one go" -- by
// email, option 2). Proves, on Coach Hub > Session PDFs:
//  1. Who gets it: everyone in the ticked squads, or picked swimmers; picks save as a named group and load back.
//  2. Email: one item per chosen swimmer with sessions and an address on the chosen side (parents / swimmer / both),
//     each built from that swimmer's own sessions (their name, their squad's sessions only), sent to
//     functions/v1/msos-send-programmes with the club id -- and NO email address in the request (the function looks
//     them up itself). Swimmers without an address are counted, not sent. "(swimmer's name)" in the subject is filled.
//  3. Swimmers' app send goes to exactly the picked swimmers.
//  4. Not set up yet: the screen says so instead of failing silently.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:412,height:880},hasTouch:true});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  let ready=false;const sends=[],published=[];
  await p.route('**/functions/v1/msos-send-programmes',async r=>{const body=JSON.parse(r.request().postData()||'{}');if(body.check)return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ready})});
    if(!ready)return r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'not_set_up'})});sends.push(body);return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({results:body.items.map(i=>({athlete_id:i.athlete_id,status:'sent',recipients:1}))})});});
  await p.route('**/rest/v1/rpc/msos_publish_swimmer_payload',async r=>{published.push(JSON.parse(r.request().postData()||'{}').p_athlete_id);await r.fulfill({status:200,contentType:'application/json',body:'{}'});});
  const cloudContacts=[{athlete_id:'pe-a',parent1_email:'mum.a@x.nz',swimmer_email:'a@x.nz'},{athlete_id:'pe-b',swimmer_email:'b@x.nz'},{athlete_id:'pe-n',parent1_email:'mum.n@x.nz'}];
  await p.route('**/rest/v1/athlete_contacts**',r=>r.fulfill({status:r.request().method()==='POST'?201:200,contentType:'application/json',body:r.request().method()==='POST'?'':JSON.stringify(cloudContacts)}));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.render&&window.MSOS4?.swimmerContacts,{timeout:30000});
  await p.evaluate(()=>{const M=window.MSOS4;localStorage.removeItem('msos_send_groups_v1');
    M.state.settings.organisationId='11111111-2222-3333-4444-555555555555';M.store.auth=()=>({access_token:'t',user:{email:'andy@x.nz'}});
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const add=n=>new Date(Date.parse(`${today}T12:00:00Z`)+n*86400000).toISOString().slice(0,10);
    M.state.athletes=[{id:'pe-a',full_name:'Amy Email',squad:'Development',active:true},{id:'pe-b',full_name:'Ben Email',squad:'Development',active:true},{id:'pe-n',full_name:'Nina Nat',squad:'National',active:true}];
    const mk=(id,d,sq,t)=>{const s=M.parser.parse(t,{date:add(d),dayPart:'AM',squads:[sq],course:'SCM'});s.id=id;s.identity={...s.identity,date:add(d),dayPart:'AM',squads:[sq]};M.store.putSession(M.state,s);};
    mk('pe-d1',2,'Development','MAIN SET\n8 x 100 free @1:30');mk('pe-d2',4,'Development','MAIN SET\n6 x 200 IM @3:20');mk('pe-n1',3,'National','MAIN SET\n10 x 100 fly @1:40');M.store.save(M.state);});
  await p.evaluate(()=>window.MSOS4.swimmerContacts.refresh());assert.equal(await p.evaluate(()=>window.MSOS4.swimmerContacts.get('pe-a')?.parent1_email),'mum.a@x.nz');
  await p.waitForTimeout(1200);published.length=0;
  await p.tap('[data-nav="hub"]');await p.waitForSelector('[data-hub-panel="pack"]');await p.tap('[data-hub-panel="pack"]');await p.waitForSelector('[data-pack-list]');
  // 4. not set up
  await p.waitForFunction(()=>/isn't switched on yet/.test(document.querySelector('[data-pack-email-status]')?.textContent||''));
  // 2. squads mode, parents: Development + National ticked -> Amy and Nina have parent emails, Ben doesn't
  ready=true;await p.fill('[data-pack-subject]',"Holiday training: (swimmer's name)");await p.dispatchEvent('[data-pack-subject]','input');
  await p.fill('[data-pack-intro]','Hi team, have a great break.');await p.dispatchEvent('[data-pack-intro]','input');
  assert.match(await p.textContent('[data-pack-email]'),/Email 2 programmes/);
  await p.tap('[data-pack-email]');await p.waitForFunction(()=>/Sent 2 programmes/.test(document.querySelector('[data-pack-email-status]')?.textContent||''));
  // 15 Dec 2026 (Andy: "can i have the sessions send as a pdf attachment"): with the PDF ticked (the default) each swimmer
  // goes in its own call carrying their PDF
  assert.equal(sends.length,2);assert.ok(sends.every(x=>x.items.length===1&&/^JVBERi0/.test(x.items[0].pdf||'')),'each send carries that swimmer\'s PDF');
  const req={...sends[0],items:sends.flatMap(x=>x.items)};assert.equal(req.organisation_id,'11111111-2222-3333-4444-555555555555');
  assert.deepEqual(req.items.map(i=>i.athlete_id).sort(),['pe-a','pe-n']);
  const amy=req.items.find(i=>i.athlete_id==='pe-a'),nina=req.items.find(i=>i.athlete_id==='pe-n');
  assert.equal(amy.audience,'parents');assert.equal(amy.subject,'Holiday training: Amy Email');
  assert.match(amy.html,/Amy Email/);assert.match(amy.html,/8 x 100 free/);assert.match(amy.html,/6 x 200 IM/);assert.doesNotMatch(amy.html,/10 x 100 fly/,"another squad's session is not in Amy's");
  assert.match(nina.html,/10 x 100 fly/);assert.match(amy.html,/have a great break/);assert.match(amy.text,/8 x 100 free/);
  assert.doesNotMatch(JSON.stringify(req),/@x\.nz/,'no address leaves the phone; the function looks them up');
  // 1. pick mode + saved group, swimmers audience
  await p.check('[data-pack-mode="pick"]');await p.waitForSelector('[data-pack-pick]');
  await p.check('[data-pack-pick="pe-b"]');await p.waitForSelector('[data-pack-group-save]:not([disabled])');
  await p.fill('[data-pack-group-name]','Ben only');await p.tap('[data-pack-group-save]');await p.waitForSelector('[data-pack-group="Ben only"]');
  await p.tap('[data-pack-clear]');await p.tap('[data-pack-group="Ben only"]');await p.waitForSelector('[data-pack-pick="pe-b"]:checked');
  await p.selectOption('[data-pack-aud]','swimmer');await p.waitForFunction(()=>/Email 1 programme\b/.test(document.querySelector('[data-pack-email]')?.textContent||''));
  sends.length=0;await p.tap('[data-pack-email]');await p.waitForFunction(()=>/Sent 1 programme/.test(document.querySelector('[data-pack-email-status]')?.textContent||''));
  assert.deepEqual(sends[0].items.map(i=>[i.athlete_id,i.audience]),[['pe-b','swimmer']]);
  // 3. app send to the picked swimmer only
  await p.tap('[data-pack-send]');await p.waitForFunction(()=>/Sent to 1 of 1/.test(document.querySelector('[data-pack-send-status]')?.textContent||''));
  assert.deepEqual(published,['pe-b']);
  // preview opens without sending
  sends.length=0;await p.tap('[data-pack-email-preview]');await p.waitForSelector('#msos-print-root [data-email-preview]');assert.match(await p.textContent('#msos-print-root [data-email-preview]'),/Ben Email/);assert.equal(sends.length,0);await p.tap('[data-print-close]');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('PROGRAMME_EMAIL_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
