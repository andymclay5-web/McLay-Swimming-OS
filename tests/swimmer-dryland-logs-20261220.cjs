'use strict';
// 20 Dec 2026 (Andy: "At this stage I want swimmers to be able to log their own dry land pre swim dry land workout, and gym
// sessions" / "Swimmers log at this stage, measure of time spent but otherwise just keep it separate for now. With the
// ability to finetune the amount of detail we bring in").
//  - the swimmer app card: hidden until the list has loaded (never half working), shows 7-day / 4-week minutes, logs a
//    kind + minutes + note, refuses a log with no minutes, and saves / removes only through the swimmer's own RPCs;
//  - the coach side reads the logs and reports them by kind and minutes, apart from swim metres;
//  - the database keeps a `detail` field for more detail later, and only the swimmer's RPCs write.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const portal=fs.readFileSync('swimmer-portal.js','utf8');
const src=portal.slice(portal.indexOf('  let DRY=null,DRY_FORM=null'),portal.indexOf('  function draw(){if(AGREE===null)'));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const calls=[];
(async()=>{
  const ctx={esc,Date,Math,Number,String,Array,JSON,PARENT:false,DEVICE:'tok',
    rpc:async(name,body)=>{calls.push([name,body]);if(name==='msos_swimmer_dryland_list')return[{id:'a',logged_on:new Date().toLocaleDateString('en-CA'),kind:'gym',minutes:45,note:'legs'}];if(name==='msos_swimmer_dryland_save')return[{id:'b',logged_on:body.p_log.logged_on,kind:body.p_log.kind,minutes:body.p_log.minutes,note:''}];return[];},
    accountRpc:async()=>{throw new Error('no account');}};
  vm.createContext(ctx);vm.runInContext(src+';this.card=drylandCard;this.load=loadDryland;this.get=()=>DRY;this.setForm=f=>{DRY_FORM=f};',ctx);
  assert.equal(ctx.card(),'','hidden until the list has loaded');
  await ctx.load();
  const html=ctx.card();
  assert.match(html,/DRYLAND &amp; GYM/);assert.match(html,/Last 7 days 45 min · last 4 weeks 45 min/);assert.match(html,/Gym<\/b> · 45 min/);assert.match(html,/\+ Log dryland or gym/);
  ctx.setForm({kind:'pre-swim'});assert.match(ctx.card(),/data-dry-kind="pre-swim" class="active"/);
  assert.equal(JSON.stringify(calls[0]),JSON.stringify(['msos_swimmer_dryland_list',{p_device_token:'tok'}]));
  // a parent never sees the logging card
  const pctx={...ctx,PARENT:true};vm.createContext(pctx);vm.runInContext(src+';this.card=drylandCard;this.load=loadDryland;',pctx);await pctx.load();assert.equal(pctx.card(),'');
  assert.match(portal,/drylandCard\(\)\+training\(p\)/,'on the Progress tab');
  assert.match(portal,/msos_swimmer_dryland_save/);assert.match(portal,/msos_swimmer_dryland_delete/);
  // coach side
  global.MSOS4={state:{drylandLogs:{rows:[{id:'1',athlete_id:'s1',logged_on:'2026-12-15',kind:'pre-swim',minutes:15},{id:'2',athlete_id:'s1',logged_on:'2026-12-16',kind:'pre-swim',minutes:15},{id:'3',athlete_id:'s1',logged_on:'2026-12-17',kind:'gym',minutes:60},{id:'4',athlete_id:'s2',logged_on:'2026-12-17',kind:'gym',minutes:30},{id:'5',athlete_id:'s1',logged_on:'2026-11-01',kind:'gym',minutes:60}]}}};
  require('../engines/swimmer-dryland.js');const X=global.MSOS4.drylandLogs;
  const sm=X.summary('s1',{from:'2026-12-14',to:'2026-12-20'});
  assert.equal(sm.total,90);assert.equal(sm.text,'pre-swim 2× · 30 min · gym 1× · 60 min · 90 min on land');assert.equal(X.summary('s3',{}),null);
  const rep=fs.readFileSync('engines/swimmer-report.js','utf8');assert.match(rep,/drylandLogged/);assert.match(rep,/Logged by the swimmer/);
  // database: detail kept for later, swimmer RPCs only, coaches read
  const sql=fs.readFileSync('supabase/20261220_swimmer_dryland_logs.sql','utf8');
  assert.match(sql,/detail jsonb not null default/);assert.match(sql,/revoke all on public\.msos_dryland_logs from anon, authenticated/);assert.match(sql,/is_org_member_coach\(organisation_id\)/);
  assert.doesNotMatch(sql,/grant (?:insert|update|delete)[^;]*msos_dryland_logs/i,'nobody writes the table directly');
  console.log('SWIMMER_DRYLAND_LOGS_PASS');
})().catch(e=>{console.error(e);process.exit(1);});
