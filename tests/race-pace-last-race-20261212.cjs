'use strict';
// 12 Dec 2026 (Andy: "Splits and stroke rates can be shown during race pace sets, we should have stats based off splits
// etc available to use -- last race 3rd 50 dropped to 35.2, last 200 coach said focus on breakouts"). Proves a race-pace
// set in a swimmer's programme carries one "Last <event>" line from real evidence: official 50 splits (race-elements),
// where it dropped off, stroke rates and the coach's work-on from his race report; once per event per session; and a
// set with no race of that event, or an aerobic set, gets nothing.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.raceStat,{timeout:30000});await p.waitForTimeout(600);
  const r=await p.evaluate(async()=>{const M=window.MSOS4,P=M.sessionPrint;
    M.state.athletes=[{id:'lt',full_name:'Luke Test',squad:'National',active:true}];
    // official 200 Free with 50 splits: 28.16 / 31.67 / 35.20 / 31.04
    M.state.raceSplits={lt:{v:2,at:new Date().toISOString(),rows:[{id:'r1',result_date:'2026-11-20',distance:200,stroke:'Freestyle',course:'SCM',result_time_seconds:126.07,splits:[{metres:50,cumulative:28.16},{metres:100,cumulative:59.83},{metres:150,cumulative:95.03},{metres:200,cumulative:126.07}],meets:{meet_name:'2026 Canterbury Champs'}}]}};
    M.state.captures=[{id:'meetobs-lt200',athlete_id:'lt',capture_type:'text',audience:'shared',created_at:'2026-11-20T08:00:00Z',text_content:'2026 Canterbury Champs · E12 · 200 Freestyle · H2 L4 — Luke Test, 200 Freestyle, 2:06.07. Third 50 cost him. · SR 44 / 43 / 38 / 42 · Breakouts were late off every wall · Work on: Focus on breakouts; Hold the rate in the third 50'},
      {id:'meetobs-lt100',athlete_id:'lt',capture_type:'text',audience:'shared',created_at:'2026-12-06T08:00:00Z',text_content:'2026 Jasi Christmas Cracker · E43 · 100 Freestyle · H3 L3 — Luke Test, 100 Freestyle, 1:04.51. · Out in 30.72, back in 33.79. · Heavy hand entry · Work on: Fix heavy hand entry'}];
    const ev=t=>P.raceEventOf({label:t,target:{stroke:'Freestyle'}});
    const s200=P.raceStat(M.state.athletes[0],ev('4 x 50 @200p @1:15'));P.resetRaceStats();
    const s100=P.raceStat(M.state.athletes[0],ev('50 #1 @100p @1:30'));
    M.state.captures.push({id:'meetobs-lt1500',athlete_id:'lt',capture_type:'text',audience:'shared',created_at:'2026-12-05T08:00:00Z',text_content:'2026 Jasi Christmas Cracker · E76 · 1500 Freestyle · H3 L8 — Nice stroke length, too literal with step up last 500 · Splits 50 36.13 · 100 41.86 · 150 43.92 · 900 44.79 · 1000 46.37 · 1050 43.03 · 1500 41.31'});
    const s1500=P.raceStat(M.state.athletes[0],{distance:1500,stroke:'Freestyle'});
    const none=P.raceStat(M.state.athletes[0],ev('8 x 50 Free 400 pace'));
    // spoken at the meet (Meet screen record on this phone): a newer 200 Free with no official splits yet
    P.resetRaceStats();M.state.meetOps={races:{k1:{race_key:'k1',athlete_id:'lt',distance:200,stroke:'Freestyle',updated_at:'2026-12-06T09:00:00Z',race_report:{rows:[{at:50,split:29.1,calc:false,total:29.1,rates:[45]},{at:100,split:32.4,calc:false,total:61.5,rates:[43,43]},{at:150,split:34.9,calc:true,total:96.4,rates:[]},{at:200,split:33.0,calc:false,total:129.4,rates:[41]}]}},
      k2:{race_key:'k2',athlete_id:'lt',distance:100,stroke:'Backstroke',updated_at:'2026-12-06T09:00:00Z',coach_splits:['33.10','36.40'],stroke_rate_notes:'48'}}};
    const spoken200=P.raceStat(M.state.athletes[0],{distance:200,stroke:'Freestyle'});const boxes100=P.raceStat(M.state.athletes[0],{distance:100,stroke:'Backstroke'});
    // the official result of that same meet arrives without splits: still what he said; with splits: the official ones
    P.resetRaceStats();M.state.raceSplits.lt.rows.push({id:'r2',result_date:'2026-12-06',distance:200,stroke:'Freestyle',course:'SCM',result_time_seconds:129.3,splits:[],meets:{meet_name:'2026 Jasi Christmas Cracker'}});
    const noOfficialSplits=P.raceStat(M.state.athletes[0],{distance:200,stroke:'Freestyle'});
    P.resetRaceStats();M.state.raceSplits.lt.rows[1].splits=[{metres:50,cumulative:29.0},{metres:100,cumulative:61.4},{metres:150,cumulative:96.2},{metres:200,cumulative:129.3}];
    const official=P.raceStat(M.state.athletes[0],{distance:200,stroke:'Freestyle'});M.state.meetOps={};P.resetRaceStats();
    // 13 Dec: a race report capture carries his spoken splits (note.race_report) -- used on any device, with its meet;
    // a spoken total read as a split (31.97 · 59.21) is not a race and is left out; kick/underwater/equipment sets get no line
    P.resetRaceStats();M.state.captures.push({id:'meetobs-ltbk',athlete_id:'lt',capture_type:'text',audience:'shared',created_at:'2026-12-05T21:00:00Z',text_content:'2026 Jasi Christmas Cracker · E39 · 200 Backstroke · H1 L5 — Luke Test, 200 Backstroke, 2:20.86. · Out in 1:08.30. · Holding water · Work on: Increase stroke rate.',note:JSON.stringify({kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:200,stroke:'Backstroke',race_key:'m|39|1|5|lt',race_report:{rows:[{at:50,split:32.95,calc:false,rates:[]},{at:100,split:35.35,calc:false,rates:[]},{at:150,split:36.31,calc:false,rates:[]},{at:200,split:36.25,calc:false,rates:[]}]}})},
      {id:'meetobs-lt100bk',athlete_id:'lt',capture_type:'text',audience:'shared',created_at:'2026-12-06T19:00:00Z',text_content:'2026 Jasi Christmas Cracker · E43 · 100 Backstroke · H1 L7 — Luke Test, 100 Backstroke. · Work on: Hold a better breathing pattern.',note:JSON.stringify({kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:100,stroke:'Backstroke',race_key:'m|43|1|7|lt',race_report:{rows:[{at:50,split:31.97,calc:false,rates:[]},{at:100,split:59.21,calc:false,rates:[]}]}})});
    const capBk=P.raceStat(M.state.athletes[0],{distance:200,stroke:'Backstroke'});const bad100=P.raceStat(M.state.athletes[0],{distance:100,stroke:'Backstroke'});
    const noLine=['6x25 UNDERWATER KICK MAX @ 1:00','2 x 25 Kick @ 0:45 15m MAX','4 x 25 #1 max @ 1:45 bands only','8x50 #1 fins max @ 2:30','4 x 25 Parachute 15m Max'].map(ev);
    // an IM is read leg by leg against the model, never as a back-half fade
    P.resetRaceStats();M.state.captures.push({id:'meetobs-ltim',athlete_id:'lt',capture_type:'text',audience:'shared',created_at:'2026-12-05T22:00:00Z',text_content:'2026 Jasi Christmas Cracker · E20 · 200 IM · H1 L4 — Luke Test, 200 IM, 2:39.50. · Faded in the back half. · Work on: Use legs more in butterfly.',note:JSON.stringify({kind:'meet_race',meet:'2026 Jasi Christmas Cracker',distance:200,stroke:'IM',race_key:'m|20|1|4|lt',race_report:{rows:[{at:50,split:33.0,calc:false,rates:[]},{at:100,split:41.0,calc:false,rates:[]},{at:150,split:47.5,calc:false,rates:[]},{at:200,split:38.0,calc:false,rates:[]}]}})});
    const im=P.raceStat(M.state.athletes[0],{distance:200,stroke:'IM'});
    return{im,capBk,bad100,noLine,spoken200,boxes100,noOfficialSplits,official,s1500,s200,s100,none,aer:ev('8 x 100 Threshold 10sR'),rp:ev('6 x 25 @ 100m RP'),secondOf:ev('100 #1 Stroke MAX — Target Second 100 of 200 Race'),max:ev('4 x 15 dive start max')};});
  assert.match(r.s200,/^Last 200 Free \(Canterbury Champs\): /);
  assert.match(r.s200,/28\.16 · 31\.67 · 35\.2 · 31\.04/);
  assert.match(r.s200,/3rd 50 2\.8 slower than model \(35\.20 v 32\.40\)/);
  assert.match(r.s200,/SR 44 → 43 → 38 → 42/);
  assert.match(r.s200,/coach: focus on breakouts/);
  assert.match(r.s100,/^Last 100 Free \(Jasi Christmas Cracker\): 30\.72 · 33\.79 · on the race model · coach: fix heavy hand entry$/);
  assert.equal(r.s1500.replace(/\(.*?\)/,'()'),'Last 1500 Free (): slowest 50 46.37 at 1000m (usual 43.92)','gaps in his splits: named by distance, laps not listed');
  assert.match(r.spoken200,/^Last 200 Free \(Sun, 6 Dec\): 29\.1 · 32\.4 · 34\.9 \(worked out\) · 33\.0 · 1st 50 1\.1 faster than model, 3rd 50 1\.6 slower than model \(34\.90 v 33\.26\) · SR 45 → 43 → 41 · coach \(Canterbury Champs\): focus on breakouts$/,'his spoken splits, the worked-out 50 marked');
  assert.match(r.boxes100,/^Last 100 Back .*: 33\.1 · 36\.4 · 1st 50 0\.7 faster than model, 2nd 50 0\.7 slower than model \(36\.40 v 35\.74\) · SR 48$/,'the split boxes he typed');
  assert.equal(r.noOfficialSplits,r.spoken200,'official result without splits: his spoken ones');
  assert.match(r.official,/^Last 200 Free \(Jasi Christmas Cracker\): 29\.0 · 32\.4 · 34\.8 · 33\.1 · 1st 50 1\.2 faster than model, 3rd 50 1\.6 slower than model \(34\.80 v 33\.23\) · SR 45 → 43 → 41 · coach \(Canterbury Champs\): focus on breakouts$/,'official splits first on the same day');
  assert.equal(r.capBk,'Last 200 Back (Jasi Christmas Cracker): 32.95 · 35.35 · 36.31 · 36.25 · on the race model · coach: increase stroke rate','spoken splits from the race report capture');
  assert.equal(r.bad100,'Last 100 Back (Jasi Christmas Cracker): coach: hold a better breathing pattern','a total read as a split is left out');
  assert.equal(r.im,'Last 200 IM (Jasi Christmas Cracker): 33.0 · 41.0 · 47.5 · 38.0 · fly leg 1.4 faster than model, breast leg 1.0 slower than model (47.50 v 46.53) · coach: use legs more in butterfly','IM by leg against the model');
  assert.ok(!/back half|dropped/.test(r.im));
  assert.deepEqual(r.noLine,[null,null,null,null,null],'kick, underwater and equipment sets get no race line');
  assert.equal(r.none,'');
  assert.equal(r.aer,null);
  assert.deepEqual(r.rp,{distance:100,stroke:'Freestyle'});
  assert.deepEqual(r.secondOf,{distance:200,stroke:'Freestyle'});
  assert.deepEqual(r.max,{distance:50,stroke:'Freestyle'});
  // in the programme: on the race-pace set, once per event per session, not on the aerobic set
  const html=await p.evaluate(async()=>{const M=window.MSOS4;const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});
    let t=Date.parse(`${today}T12:00:00Z`)+3*864e5;while(new Date(t).getUTCDay()!==1)t+=864e5;const day=new Date(t).toISOString().slice(0,10);
    const id={date:day,dayPart:'AM',squads:['National'],course:'SCM',title:'AM · National'};
    const s=M.parser.parse('WARM UP\n400 Freestyle\n\nMAIN SET\n8 x 100 Free Threshold 10sR\n4 x 50 Free @200p @1:15\n4 x 50 Free @200p @1:30',{...id,id:'lt1'});s.id='lt1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);
    return String(await M.sessionPrint.swimmerPackHtml({from:day,to:day,squads:['National'],athleteIds:['lt']}));});
  const stats=html.match(/class="sp-racestat"/g)||[];
  assert.equal(stats.length,1,'one Last 200 line per session');
  assert.match(html,/sp-racestat">Last 200 Free/);
  assert.ok(!/Threshold[^<]*<\/b>[\s\S]{0,400}sp-racestat/.test(html.split('@200p')[0]),'not on the threshold set');
  assert.deepEqual(errors,[]);
  console.log('RACE_PACE_LAST_RACE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
