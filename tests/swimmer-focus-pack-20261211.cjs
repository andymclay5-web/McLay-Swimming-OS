'use strict';
// 11 Dec 2026 (Andy: the parent opens the email and sees "times that they have to hit ... things that they're working
// on that are really clear ... what the main event is"). Proves the swimmer PDF cover and the programme email lead with
// the swimmer's main event (best by points), PB and events, and "What we're working on" from SHARED coaching only:
// a private capture's words never appear.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.swimmerFocus,{timeout:30000});await p.waitForTimeout(800);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const d=new Date(Date.parse(`${today}T12:00:00Z`)+3*86400000).toISOString().slice(0,10);
    const a={id:'el',full_name:'Ella Test',squad:'National',active:true,sex:'F'};M.state.athletes=[a];
    M.state.resultsEventHistory=[[100,'Freestyle',65.2],[50,'Freestyle',29.8],[200,'Butterfly',150.1]].map(([dd,st,t],i)=>({athlete_id:'el',athlete_name:'Ella Test',result_id:'r'+i,distance:dd,stroke:st,course:'SCM',result_time_seconds:t,result_date:'2026-10-01',meet_name:'m'}));
    M.state.captures=[{id:'c1',athlete_id:'el',kind:'note',text_content:'PRIVATE: talk to mum about attitude',note:'attitude',audience:'coach',created_at:new Date().toISOString()},{id:'c3',athlete_id:'el',capture_type:'video',text_content:'Breaststroke',note:'Want to see more drive into recovery',audience:'shared',created_at:new Date(Date.now()-864e5).toISOString()},
      {id:'c2',athlete_id:'el',kind:'note',text_content:'coach wording: lazy breakout again',swimmer_text:'Breakout: first stroke before you surface, hold your streamline',audience:'shared',created_at:new Date().toISOString()}];
    M.state.settings.evidenceRevision=(M.state.settings.evidenceRevision||0)+7;
    const id={date:d,dayPart:'PM',squads:['National'],course:'SCM',title:'PM · National'};const s=M.parser.parse('MAIN SET\n8 x 100 Threshold 10sR',{...id,id:'fx1'});s.id='fx1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    const html=await M.sessionPrint.swimmerPackHtml({from:d,to:d,squads:['National'],athleteIds:['el']});const mail=await M.sessionPrint.emailFor(a,{from:d,to:d,squads:['National']});
    return{focus:M.sessionPrint.swimmerFocus(a),html,mail:mail.html,plain:mail.text};});
  const strip=h=>String(h).replace(/<[^>]+>/g,' ').replace(/&#39;|&apos;/g,"'").replace(/\s+/g,' ');
  for(const [name,t] of [['PDF',strip(r.html)],['email',strip(r.mail)],['plain',r.plain]]){
    assert.match(t,/Main event/,`${name}: main event`);assert.match(t,/200 Butterfly/,`${name}: best event by points first`);assert.match(t,/PB 2:30\.10/,`${name}: PB`);assert.match(t,/100 Freestyle/,`${name}: other events`);
    assert.doesNotMatch(t,/PRIVATE|attitude/,`${name}: private coach note never shown`);
    assert.match(t,/first stroke before you surface/,`${name}: shared note in the swimmer wording`);
    assert.match(t,/Breaststroke — Want to see more drive into recovery/,`${name}: his capture note, led by what it's about`);assert.doesNotMatch(t,/lazy breakout/,`${name}: never the coach's own wording`);}
  if(r.focus.working.length)assert.match(strip(r.html),/What we're working on/);
  // 11 Dec: "even though we've got freestyle as default, we still need it to say freestyle"
  assert.match(strip(r.html),/Freestyle · Threshold HR/,'the target names its stroke');assert.match(strip(r.mail),/Freestyle · Threshold HR/,'email too');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('SWIMMER_FOCUS_PACK_PASS',JSON.stringify(r.focus));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
