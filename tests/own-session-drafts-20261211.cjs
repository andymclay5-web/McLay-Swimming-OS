'use strict';
// 11 Dec 2026 (Andy: the planner's drafts "seem a bit short"; build them from his own sessions -- "not exact copies.
// It's got to be like bits and pieces and similarities"). With 17 of his real sessions (tests/fixtures), proves
// session-methodology.js draftFromOwn via draftFromBrief:
//  1. drafts are made of his own sections (warm-up, pre-set, post set, main pieces, word for word his), never a whole
//     session of his copied;
//  2. sized to his usual metres for the slot (not 300-1,000m light) and every draft has a post set;
//  3. across a week (shared avoid set) no warm-up or post set repeats;
//  4. a younger squad's skills pre-set comes from its own sessions (chooseOwnSection + replaceSection);
//  5. with no sessions of his, the stock library draft is unchanged (fallback).
const assert=require('node:assert/strict');const{chromium}=require('playwright');const fs=require('fs');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const HIST=JSON.parse(fs.readFileSync(__dirname+'/fixtures/andy-sessions-20261211.json','utf8'));
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:880}})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionMethodology?.draftFromOwn,{timeout:30000});await p.waitForTimeout(400);
  const stock=await p.evaluate(()=>{const M=window.MSOS4,SM=M.sessionMethodology;M.state.canonicalSessions={};return SM.draftFromBrief({date:'2026-12-15',dayPart:'PM',squads:['National','Development'],start:'18:30',end:'20:00'},M.state).source||'stock';});
  assert.equal(stock,'stock','no sessions of his -> stock library draft');
  const r=await p.evaluate(HIST=>{const M=window.MSOS4,SM=M.sessionMethodology;M.state.canonicalSessions={};
    HIST.forEach(([date,part,squads,text],i)=>{const id={date,dayPart:part,squads,start:part==='AM'?'05:20':'18:30',end:part==='AM'?'07:20':'20:00'};const s=M.parser.parse(text,{...id,id:'h'+i});s.id='h'+i;s.identity={...s.identity,...id};M.state.canonicalSessions[s.id]=s;});
    const avoid=new Set(),out=[];
    for(const [date,part] of [['2026-12-14','AM'],['2026-12-14','PM'],['2026-12-15','AM'],['2026-12-16','PM'],['2026-12-17','AM'],['2026-12-18','AM']]){
      const id={date,dayPart:part,squads:['National','Development'],start:part==='AM'?'05:20':'18:30',end:part==='AM'?'07:20':'20:00'};
      const d=SM.draftFromBrief(id,M.state,{avoid});for(const t of d.used||[])avoid.add(t.replace(/\s+/g,' ').trim().toLowerCase());
      const ses=M.parser.parse(d.text,{...id,id:'d'});const sec=n=>{const b=ses.blocks.find(b=>new RegExp(n,'i').test(`${b.type} ${b.title}`));return b?(b.items||[]).map(it=>M.session.itemText(it)).join('\n'):'';};
      out.push({date,part,source:d.source,metres:d.metres,target:d.target.metres,text:d.text,wu:sec('warm.?up'),post:sec('post')});}
    const skills=SM.chooseOwnSection({date:'2026-12-15',dayPart:'PM',squads:['Intermediate']},'PRE SET');
    const swapped=SM.replaceSection('WARM UP\n300 Choice\n\nPRE SET\n3 x 200 Pull\n\nMAIN SET\n4 x 100 Dev 10sR',`PRE SET`,skills?.text||'');
    return{his:[...Object.values(M.state.canonicalSessions).map(x=>x.currentSource?.text||''),...SM.LIB.map(x=>x.text)],out,skills:skills?.text||'',skillsSquads:skills?.squads||[],swapped};},HIST);
  const his=HIST.map(h=>h[3]);const norm=t=>t.replace(/\s+/g,' ').trim().toLowerCase();const hisText=norm(r.his.join('\n'));
  for(const d of r.out){
    assert.equal(d.source,'yours',`${d.date} ${d.part} drafted from his sessions`);
    if(process.env.SHOW)console.log(d.date,d.part,d.metres,d.target,"\n"+d.text+"\n");assert.ok(d.metres>=d.target*0.85&&d.metres<=d.target+600,`${d.date} ${d.part}: ${d.metres}m vs his usual ${d.target}m`);
    assert.ok(d.post,`${d.date} ${d.part} has a post set`);
    for(const line of d.text.split('\n').filter(l=>l.trim()&&!/^(WARM UP|PRE SET|MAIN SET|POST SET|WARM DOWN)$/.test(l)))
      if(!/^200 Easy|^\d+ (Easy|Choice)/i.test(line))assert.ok(hisText.includes(norm(line.replace(/\s+(?:@ \d:\d\d|1[05]sR)$/,''))),`"${line}" is his wording`);
    assert.ok(!his.some(h=>norm(h)===norm(d.text)),'not a whole session of his copied');
  }
  assert.equal(new Set(r.out.map(d=>norm(d.wu))).size,r.out.length,`warm-ups all different across the week: ${r.out.map(d=>d.wu.split('\n')[0])}`);
  assert.equal(new Set(r.out.map(d=>norm(d.post))).size,r.out.length,'post sets all different across the week');
  assert.ok(r.skills&&r.skillsSquads.includes('intermediate'),`Intermediate skills pre-set from its own sessions: ${r.skills}`);
  assert.match(r.swapped,/PRE SET\n[\s\S]*MAIN SET\n4 x 100 Dev/,'pre-set swapped, main set kept');assert.doesNotMatch(r.swapped,/3 x 200 Pull/,'old pre-set gone');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('OWN_SESSION_DRAFTS_PASS',r.out.map(d=>`${d.date}${d.part} ${d.metres}/${d.target}`).join(' '));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
