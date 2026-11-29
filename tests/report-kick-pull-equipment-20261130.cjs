'use strict';
// 30 Nov 2026 (Andy: "On the reporting, we just are still missing the kick, so we need to be able to see how much
// distance and percentage of volume is in kick or pull or with fins or etc"). Proves, on his Mon AM session
// (3,600 m): the dose carries metres by kind of work and by equipment; the session and week reports show Kick
// 2,200 m (61%) -- the hbs 3 of every 4 x 50 and all 16 x 100 kick fins; the 1 swim in 4 is Swim -- and Fins 1,600 m (44%); a swimmer's report uses her own
// (modified) metres; a combined fins + paddles set counts to both.
const assert=require('node:assert/strict');
const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const MON='WARM-UP\n6x200\n2 choice\n2 IM\n2 fr\n\nPRE-SET\n16x50 (3 hbs, 1 swim) desc 1to4 @ 1:15\n3 hbs\n1 swim\nDesc 1-4\n\nMAIN SET\n16x100 kick fins desc 1to3 @ 1:45\nDesc 1-3';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block',timezoneId:'Pacific/Auckland'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.dosageEngine?.equipmentFrom&&window.MSOS4?.hubPanels?.workHtml,{timeout:30000});await p.waitForTimeout(800);
  const r=await p.evaluate(src=>{const M=window.MSOS4,D=M.dosageEngine,H=M.hubPanels;
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Auckland'}).format(new Date());
    const s=M.parser.parse(src,{date:today,dayPart:'AM',squads:['National']});s.id='mon-am';M.store.putSession(M.state,s);
    const ch={id:'athlete-charlotte-murphy',full_name:'Charlotte Murphy',squad:'National',active:true};M.state.athletes=[ch];
    M.state.adaptationProfiles=[{athlete_id:ch.id,default_volume_ratio:0.6,default_cycle_multiplier:1.15,active:true,activation_mode:'always'}];M.state.adaptationOverrides=[];
    const d=D.session(s,M.state,{delivered:false}),dc=D.session(s,M.state,{athlete:ch,delivered:false});
    const both=D.session(M.parser.parse('MAIN SET\n4 x 100 Fins + Paddles\n400 Pull',{date:today,dayPart:'PM',squads:['National']}),M.state,{delivered:false});
    const div=document.createElement('div');div.innerHTML=H.workHtml([s]);const text=div.innerText.replace(/\s+/g,' ');
    const divC=document.createElement('div');divC.innerHTML=H.workHtml([s],ch);
    return{raw:d.rawMetres,kick:d.components.Kick.metres,kickPct:Math.round(d.components.Kick.pctMetres),swim:d.components.Swim.metres,fins:d.equipment.Fins.metres,finsPct:Math.round(d.equipment.Fins.pctMetres),text,chRaw:dc.rawMetres,chKick:dc.components.Kick.metres,chText:divC.innerText.replace(/\s+/g,' '),both:{fins:both.equipment.Fins.metres,paddles:both.equipment.Paddles.metres,pull:both.components.Pull.metres}};},MON);
  assert.equal(r.raw,3600);assert.equal(r.kick,2200,JSON.stringify(r));assert.equal(r.kickPct,61);assert.equal(r.swim,1400);
  assert.equal(r.fins,1600);assert.equal(r.finsPct,44);
  assert.match(r.text,/Kick\s*61% · 2,?200m/);assert.match(r.text,/Fins\s*44% · 1,?600m/);
  assert.ok(r.chRaw<r.raw&&r.chKick<r.kick,'her own (modified) metres: '+JSON.stringify([r.chRaw,r.chKick]));
  assert.deepEqual(r.both,{fins:400,paddles:400,pull:400});
  assert.deepEqual(errors,[],errors.join('\n'));console.log('REPORT_KICK_PULL_EQUIPMENT_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
