'use strict';
// 15 Dec 2026 (Andy: "a little bit clearer on the board ... what the actual season plan is week by week ... just a little
// cue" / "same with the cue for that day ... a bit more blatant" / "carry the themes of that season plan across ... the
// presets and the post sets"). Proves the Board shows where the week sits in the season (week, phase, the week's stroke,
// what's next), today's focus in full, and on each set outside the main set which of the plan's themes it carries.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:412,height:900}})).newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionMethodology?.seasonCue,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async()=>{const M=window.MSOS4;
    const sess=[{day:'Monday',dayPart:'PM',session_focus:'Aerobic Power · Pull / Swim Flex',primary_system:'Aerobic Power',technical_focus:'Pull/swim options · finish skills · posture under load'}];
    const wk=(ws,phase,stroke)=>({id:'w-'+ws,squad:'National',season_plan_id:'sp1',week_start:ws,phase,focus:phase,stroke,objective:`${stroke} · ${phase} · Aerobic Capacity`,primary_system:'Aerobic Capacity',technical_focus:'Streamline · Body position · Efficiency · Distance per stroke · Rhythm & timing',sessions:sess});
    M.state.seasonPlans=[{id:'sp1',name:'Summer 26/27',squads:['National','Development'],start_date:'2026-10-11',end_date:'2027-04-11',overarching_goal:'Base Skills → Under Water → Dives & Turns'}];
    M.state.weeklyPlans=[wk('2026-12-06','Base Skills','Freestyle'),wk('2026-12-13','Base Skills','Backstroke'),wk('2026-12-20','Base Skills','Breaststroke'),wk('2027-01-03','Under Water','Freestyle')];
    const id={date:'2026-12-14',dayPart:'PM',squads:['National'],course:'SCM',title:'PM · National'};
    const s=M.parser.parse('Warm up\n500 choice\n8x100 Fins @ 1:45\n25 #1 max / 75 bk msc\nPre set\n8x75 pull desc 1-4 on 1.15\n4x50 #1 build on 1.15\nMain set\n14x200 fr 30s\nPost set\n8 x 50 back streamline kick, strong finish\nWarm down\n200 easy',{...id,id:'sc1'});s.id='sc1';s.identity={...s.identity,...id};M.store.putSession(M.state,s);M.state.selectedSessionId='sc1';M.state.settings.view='board';M.state.settings.boardFocusMode=false;
    const c=M.sessionMethodology.seasonCue(s);const five=M.sessionMethodology.setThemes(c,'200 5HR').map(t=>(t.hit?'✓ ':'○ ')+t.label).join(' ');
    M.ui.renderBoard?.();await new Promise(r=>setTimeout(r,1500));
    const cue=document.querySelector('[data-msos-plan-cue]');
    const themes=Object.fromEntries([...document.querySelectorAll('.msos-board-block')].map(x=>[x.querySelector('header small')?.textContent,x.querySelector('[data-msos-set-theme]')?.textContent.replace(/\s+/g,' ').trim()||'']));
    return{c,five,season:cue?.querySelector('.msos-plan-season')?.textContent.replace(/\s+/g,' ').trim(),today:cue?.querySelector('.msos-plan-today')?.textContent.replace(/\s+/g,' ').trim(),themes};});
  assert.equal(r.c.week,10);assert.equal(r.c.of,27);assert.equal(r.c.phaseWeek,2);assert.equal(r.c.phaseWeeks,3);
  assert.match(r.season,/Wk 10 of 27 · Base Skills 2\/3 · Backstroke week · next: Under Water from 3 Jan/,r.season);
  assert.match(r.today,/^TODAY Aerobic Power · Pull \/ Swim Flex · Pull\/swim options · finish skills · posture under load/,r.today);
assert.equal(r.themes.MAIN,'','main set left alone');
  assert.match(r.themes.WU,/✓ Backstroke/,r.themes.WU);assert.match(r.themes.WU,/✓ stroke length/,'msc in the breakdown under the set counts');
  assert.match(r.themes.PRE,/○ Backstroke/);assert.match(r.themes.PRE,/✓ pull/);
  assert.match(r.five,/✓ body line/,r.five);assert.doesNotMatch(r.five,/✓ rhythm/,'5HR is body position, not breathing');
  assert.match(r.themes.POST,/✓ Backstroke/);assert.match(r.themes.POST,/✓ finishes/);assert.match(r.themes.POST,/✓ streamline/);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('BOARD_SEASON_CUE_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
