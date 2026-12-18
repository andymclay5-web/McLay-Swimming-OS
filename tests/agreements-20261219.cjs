'use strict';
// 19 Dec 2026. Andy: the privacy statement, swimmer/parent terms and coach agreement are agreed to inside MSOS (no lawyers
// for the trial). Proves:
//  1. a swimmer 13 and over sees the terms before the swimmer page opens, picks "I'm <name>", taps I agree; the cloud call
//     carries the device link, the version and role swimmer; then the page opens and the terms do not come back.
//  2. a swimmer under 13: only a parent can agree, and must type their name.
//  3. a parent link: the parent agrees with the parent token before the parent page opens.
//  4. an assistant coach sees the coach agreement over the coach view until they agree; once agreed (or agreed on the
//     cloud already) it never shows; the head coach is never asked.
//  5. no signal at the pool: the coach is let in and the agreement is sent when online.
//  6. Coach Hub > Agreements lists who agreed and who is waiting; wired into the Hub, the app and the offline cache.
const assert=require('node:assert/strict');const fs=require('node:fs');const{chromium}=require('playwright');
const BASE=(process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/').replace(/index\.html$/,'');
const snap={athlete_id:'x',payload:{athlete:{full_name:'Thomas Tester',squad:'National'},session:{id:'s1',date:'2026-12-19',slot:'PM',title:'PM',metres:400,blocks:[{id:'b',label:'Main set',metres:400,items:[{id:'i',label:'4 x 100 Free',metres:400}]}]}}};
async function swimmerPage(b,{under13=false,agreed=false,parent=false}={}){
  const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const calls=[];let ok=agreed;
  await p.route('**/rest/v1/rpc/**',async r=>{const n=r.request().url().split('/rpc/')[1],body=JSON.parse(r.request().postData()||'{}');calls.push({n,body});
    if(n==='msos_agreement_status')return r.fulfill({json:{agreed:ok?{swimmer_terms:1}:{},under_13:under13}});
    if(n==='msos_agreement_accept'){ok=true;return r.fulfill({json:true});}
    if(n==='msos_swimmer_portal_snapshot')return r.fulfill({json:snap});
    if(n==='msos_parent_snapshot')return r.fulfill({json:{athlete:{name:'Thomas Tester',squad:'National'},performance:{events:[]},meetReport:null,workingOn:null,reports:null,goalLinks:null,goals:{goals:[],comments:{}},fresh_results:[],recent_races:[]}});
    return r.fulfill({json:[]});});
  if(!parent)await p.addInitScript(()=>localStorage.setItem('msos_swimmer_device_token_v1','dev-tok'));
  await p.goto(BASE+'swimmer-portal.html'+(parent?'?parent=par-tok':''));
  return{p,calls,errors,ctx};
}
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{
  // 1. swimmer 13 and over
  {const{p,calls,errors}=await swimmerPage(b);await p.waitForSelector('.sp-agree');
    const t=await p.innerText('.sp-agree');assert.match(t,/Swimmer and parent terms/);assert.match(t,/McLay Swimming Ltd/);assert.match(t,/andymclay5@gmail\.com, PO Box 37, Leithfield Beach/);
    assert.match(t,/Read our privacy statement/);assert.equal(await p.locator('.sp-session').count(),0,'the page stays closed until agreed');
    assert.equal(await p.locator('[data-agree-yes]').count(),0,'pick who you are first');
    await p.click('[data-agree-as="swimmer"]');assert.match(await p.innerText('[data-agree-as="swimmer"]'),/I'm Thomas/);
    await p.click('[data-agree-yes]');await p.waitForSelector('.sp-session');
    const acc=calls.find(c=>c.n==='msos_agreement_accept');assert.ok(acc,'recorded in the cloud');
    assert.equal(acc.body.p_doc,'swimmer_terms');assert.equal(acc.body.p_version,1);assert.equal(acc.body.p_role,'swimmer');assert.equal(acc.body.p_device_token,'dev-tok');
    await p.reload();await p.waitForSelector('.sp-session');assert.equal(await p.locator('.sp-agree').count(),0,'not asked again');
    assert.deepEqual(errors,[],errors.join('\n'));}
  // 2. under 13: a parent, with a name
  {const{p,calls,errors}=await swimmerPage(b,{under13:true});await p.waitForSelector('.sp-agree');
    assert.match(await p.innerText('.sp-agree'),/under 13, so a parent or guardian needs to agree first/);
    assert.equal(await p.locator('[data-agree-as="swimmer"]').count(),0,'the swimmer cannot agree for themselves');
    await p.click('[data-agree-yes]');assert.match(await p.innerText('.sp-agree'),/Type the parent or guardian's name/);assert.equal(calls.filter(c=>c.n==='msos_agreement_accept').length,0);
    await p.fill('[data-agree-name]','Jane Tester');await p.click('[data-agree-yes]');await p.waitForSelector('.sp-session');
    const acc=calls.find(c=>c.n==='msos_agreement_accept');assert.equal(acc.body.p_role,'parent');assert.equal(acc.body.p_name,'Jane Tester');
    assert.deepEqual(errors,[],errors.join('\n'));}
  // 3. parent link
  {const{p,calls,errors}=await swimmerPage(b,{parent:true});await p.waitForSelector('.sp-agree');
    assert.match(await p.innerText('.sp-agree'),/Before the parent page opens/);
    await p.fill('[data-agree-name]','Jane Tester');await p.click('[data-agree-yes]');await p.waitForSelector('.sp-goals, .sp-progress, [data-tab]',{timeout:15000});
    const st=calls.find(c=>c.n==='msos_agreement_status'),acc=calls.find(c=>c.n==='msos_agreement_accept');
    assert.equal(st.body.p_parent_token,'par-tok');assert.equal(acc.body.p_parent_token,'par-tok');assert.equal(acc.body.p_role,'parent');
    assert.deepEqual(errors,[],errors.join('\n'));}
  // 4-6. coach app engine on a bare page with stand-ins for the owners it reads
  const harness=async({role,cloudAgreed=0,fail=null})=>{const ctx=await b.newContext({serviceWorkers:'block'}),p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/blank',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><head></head><body><main id="hub"></main></body></html>'}));
    await p.goto(BASE+'blank');
    await p.evaluate(({role,cloudAgreed,fail})=>{window.__calls=[];window.__fail=fail;let agreed=cloudAgreed;
      window.MSOS4={state:{settings:{}},access:{role:()=>role},teamAccess:{isSignedIn:()=>true,signedInEmail:()=>'kaleb@example.com'},store:{auth:()=>({user:{id:'u-kaleb'}})},
        cloud:{org:()=>'org-1',fetch:async(path,opts)=>{const n=path.split('/rpc/')[1],body=JSON.parse(opts.body||'{}');window.__calls.push({n,body});
          if(window.__fail)throw new Error(window.__fail);
          if(n==='msos_agreement_status')return{agreed:agreed?{coach_agreement:agreed}:{},under_13:false};
          if(n==='msos_agreement_accept'){agreed=1;return true;}
          if(n==='msos_agreements_overview')return{agreements:[{doc:'coach_agreement',version:1,role:'coach',user_id:'u-kaleb',name:'',via:'coach',agreed_at:'2026-12-19T01:00:00Z'},{doc:'swimmer_terms',version:1,role:'parent',athlete_id:'a1',name:'Jane Tester',via:'device',agreed_at:'2026-12-19T01:00:00Z'}],
            swimmers:[{athlete_id:'a1',name:'Thomas Tester',device:true,account:false,parent_link:false},{athlete_id:'a2',name:'Ruby Stace',device:false,account:true,parent_link:true}],coaches:[{user_id:'u-kaleb',name:'Kaleb'},{user_id:'u-emma',name:'Emma'}]};
          return null;}}};},{role,cloudAgreed,fail});
    await p.addScriptTag({url:BASE+'engines/agreements-text.js'});await p.addScriptTag({url:BASE+'engines/agreements.js'});
    return{p,errors,ctx};};
  // 4. assistant coach, not agreed
  {const{p,errors}=await harness({role:'assistant'});await p.waitForSelector('#msos-agree',{timeout:5000});
    const t=await p.innerText('#msos-agree');assert.match(t,/Coach agreement/);assert.match(t,/Swimmer information is confidential/);assert.match(t,/McLay Swimming Ltd/);
    await p.click('[data-agree-yes]');await p.waitForSelector('#msos-agree',{state:'detached'});
    const acc=await p.evaluate(()=>window.__calls.find(c=>c.n==='msos_agreement_accept'));assert.equal(acc.body.p_doc,'coach_agreement');assert.equal(acc.body.p_role,'coach');assert.equal(acc.body.p_version,1);
    const n=await p.evaluate(async()=>{window.__calls.length=0;await window.MSOS4.agreements.check();return window.__calls.length;});assert.equal(n,0,'once agreed, no cloud check and no screen');
    assert.equal(await p.locator('#msos-agree').count(),0);assert.deepEqual(errors,[],errors.join('\n'));}
  // already agreed on the cloud (another phone): never shown
  {const{p,errors}=await harness({role:'assistant',cloudAgreed:1});await p.waitForTimeout(2000);assert.equal(await p.locator('#msos-agree').count(),0);assert.deepEqual(errors,[],errors.join('\n'));}
  // the head coach is never asked
  {const{p,errors}=await harness({role:'owner'});await p.waitForTimeout(2000);assert.equal(await p.locator('#msos-agree').count(),0);
    assert.equal(await p.evaluate(()=>window.__calls.length),0);assert.deepEqual(errors,[],errors.join('\n'));}
  // 5. no signal: shown, I agree lets the coach in, sent later
  {const{p,errors}=await harness({role:'assistant',fail:'Failed to fetch'});await p.waitForSelector('#msos-agree');await p.click('[data-agree-yes]');await p.waitForSelector('#msos-agree',{state:'detached'});
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('msos_coach_agreed_v1')).synced),false);
    await p.evaluate(async()=>{window.__fail=null;window.__calls.length=0;await window.MSOS4.agreements.check();await new Promise(r=>setTimeout(r,100));});
    assert.ok(await p.evaluate(()=>window.__calls.some(c=>c.n==='msos_agreement_accept')),'sent once online');
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('msos_coach_agreed_v1')).synced),true);assert.deepEqual(errors,[],errors.join('\n'));}
  // a refusal from the cloud is shown, not skipped
  {const{p}=await harness({role:'assistant'});await p.waitForSelector('#msos-agree');await p.evaluate(()=>{window.__fail='Coach access not found.';});
    await p.click('[data-agree-yes]');await p.waitForSelector('.msos-agree-err');assert.match(await p.innerText('.msos-agree-err'),/Coach access not found/);}
  // 6. Coach Hub > Agreements
  {const{p,errors}=await harness({role:'owner'});await p.evaluate(()=>window.MSOS4.agreements.render(document.querySelector('#hub')));await p.waitForSelector('.agr-table');
    const t=await p.innerText('#hub');assert.match(t,/2 still to agree/);assert.match(t,/Kaleb\s+Agreed/);assert.match(t,/Emma\s+Waiting/);
    assert.match(t,/Thomas Tester\s+App \(QR\)\s+Agreed by parent \(Jane Tester\)/);assert.match(t,/Ruby Stace\s+App \(account\), Parent link\s+Waiting/);assert.deepEqual(errors,[],errors.join('\n'));}
  const ui=fs.readFileSync('engines/coach-loop-ui.js','utf8');assert.match(ui,/owner\?hubButton\('data-hub-panel="agreements"','Agreements'/,'owner-only Hub button');assert.match(ui,/hubPanel==='agreements'\)M\.agreements\?\.render/);
  const ix=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8'),sp=fs.readFileSync('swimmer-portal.html','utf8');
  for(const f of['engines/agreements-text.js','engines/agreements.js']){assert.ok(ix.includes(f),`${f} loads in the app`);assert.ok(sw.includes(`./${f}?v=`),`${f} is in the offline cache`);}
  assert.ok(sp.indexOf('engines/agreements-text.js')<sp.indexOf('swimmer-portal.js'),'the wording loads before the swimmer page');
  console.log('AGREEMENTS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
