'use strict';
// 18 Dec 2026. Andy: "Update spelling to what's in meet file that will be correct". The roster now reads Madison Mackie and Charly-Estelle
// Ringland, but on deck they are Maddy and Charly. Proves: Andy's phone takes the new spelling and the other names from the cloud; voice,
// Input data and Roll search still find them by the deck name; a note that says "Maddy, ..." reaches her and nobody else, on the coach's
// side and on her own page; an other name that is someone else's first name is not used; results stay with the swimmer.
const assert=require('node:assert/strict');const{chromium}=require('playwright');const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await(await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.swimmerCues&&window.MSOS4?.cloud?.pullTeamRoster,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async()=>{const M=window.MSOS4,C=M.cloud,E=window.MSOSEngines.Evidence,now=new Date().toISOString(),al=(...n)=>({results_aliases:n.map(name=>({name}))});
    M.state.pending=[];M.state.attendance=[];M.state.athletes=[{id:'m',full_name:'Maddy Mackie',squad:'Intermediate',active:true,updated_at:'2026-12-07T00:00:00Z'},{id:'c',full_name:'Charly Ringland',squad:'Development',active:true,updated_at:'2026-07-28T00:00:00Z'},{id:'t',full_name:'Thomas Tester',squad:'Intermediate',active:true},{id:'n',full_name:'Noah Mackie',squad:'Intermediate',active:true}];
    M.state.coachResults=[{id:'r1',athlete_id:'m',swimmer_name:'Maddy Mackie',course:'SCM',distance:50,stroke:'Freestyle',result_seconds:40,result_date:'2026-08-08'}];
    C.ready=()=>true;M.access.role=()=>'owner';C.fetch=async()=>[{id:'m',full_name:'Madison Mackie',squad:'Intermediate',active:true,updated_at:now,source_profile:al('Madison Mackie','Maddy Mackie','Noah Mackie')},{id:'c',full_name:'Charly-Estelle Ringland',squad:'Development',active:true,updated_at:now,source_profile:al('Charly Ringland')}];
    await C.pullTeamRoster();const[m,c,t]=M.state.athletes,st=M.state;
    st.captures=[{id:'k1',athlete_ids:['m','t'],capture_type:'voice',text_content:'• Maddy, keep your elbows high\n• Thomas, kick harder off the wall',audience:'shared',created_at:now}];
    const cue=a=>M.swimmerCues.notesFor(a).flatMap(x=>x.lines.map(l=>l.text));
    return{names:[m.full_name,c.full_name],calls:[E.callNames(m,st),E.callNames(c,st)],voice:['Maddy','Madison','Charly','Maddy Mackie'].map(x=>M.contextEngineAV.resolveAthlete(x)?.id),said:M.contextEngineAV.parseVoice('Maddy keep your elbows high',{session:null})?.athlete?.id,
      input:M.inputData.matchName('Maddy').candidates.map(a=>a.id),cues:[cue(m),cue(t)],pb:E.pbRows(m,st).length};});
  assert.deepEqual(r.names,['Madison Mackie','Charly-Estelle Ringland']);assert.deepEqual(r.calls,[['Madison','Maddy'],['Charly-Estelle','Charly']],"Noah is Noah's own name");
  assert.deepEqual(r.voice,['m','m','c','m']);assert.equal(r.said,'m');assert.deepEqual(r.input,['m']);
  assert.deepEqual(r.cues[0].map(x=>/elbows high/.test(x)),[true],JSON.stringify(r.cues));assert.deepEqual(r.cues[1].map(x=>/off the wall/.test(x)),[true],JSON.stringify(r.cues));assert.ok(r.pb>=1,'results stay with her');
  // her own page
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'}),q=await(await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Pacific/Auckland'})).newPage();q.on('pageerror',e=>errors.push(e.message));let live=[];
  await q.route('**/rest/v1/rpc/**',r=>{const n=r.request().url().split('/rpc/')[1];return r.fulfill({json:n==='msos_swimmer_portal_snapshot'?{athlete_id:'m',payload:{athlete:{full_name:'Madison Mackie',call_names:['Madison','Maddy'],squad:'Intermediate'},session:{id:'s1',date:today,slot:'AM',title:'Friday AM',blocks:[]},sessions:[]}}:n==='msos_swimmer_live_feedback'?live:[]});});
  await q.addInitScript(()=>localStorage.setItem('msos_swimmer_device_token_v1','t'));live=[{id:'v1',type:'voice',at:new Date().toISOString(),group:false,tagged:true,session_id:'s1',has_media:false,text:'• Maddy, keep your elbows high'}];
  await q.goto(BASE+'swimmer-portal.html');await q.waitForSelector('#sp-live',{timeout:15000});const txt=await q.innerText('#sp-live');assert.match(txt,/Keep your elbows high/);assert.doesNotMatch(txt,/Maddy/);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('NAMES_FOLLOW_MEET_FILES_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
