'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const instant=read('engines/swimmer-instant-open-cn.js');
const evidence=read('engines/evidence.js');
const perf=read('engines/swimmer-performance-ci.js');
const exp=read('engines/swimmer-experience-cl.js');
const compact=read('engines/swimmer-performance-compact-cm.js');
const invite=read('engines/swimmer-invite-bn.js');
const portal=read('swimmer-portal.js');
assert.ok(instant.includes('quickRanked'),'coach swimmer open must use local quick ranking');
assert.ok(!instant.includes("setTimeout(()=>M.swimmerPerformanceBM?.completeEvidence"),'swimmer navigation must not launch cloud evidence completion');
assert.ok(instant.includes('Performance</button>')&&instant.includes('Training</button>')&&instant.includes('Tests</button>')&&instant.includes('Meet</button>'),'coach swimmer shell must stay simple');
assert.ok(instant.includes('Tap to load pathway, PB race and splits'),'coach event drill-down contract missing');
assert.ok(evidence.includes('sameAthleteWithIdentity')&&evidence.includes('ident=identityFor(ath,state)'),'athlete row filtering must reuse identity rather than rebuild it per row');
assert.ok(perf.includes('backgroundCompletionDisabled=true'),'background evidence completion must be disabled');
assert.ok(exp.includes('disabled:true'),'legacy swimmer experience layer must be retired');
assert.ok(compact.includes('disabled:true'),'duplicate compact renderer must be retired');
assert.ok(invite.includes("schema:'msos-swimmer-portal-v6'"),'secure portal payload must be session-capable v6 (calendar session picker)');
assert.ok(invite.includes('session=sessions.find(s=>s.id===currentId)||safeSession(a)'),'secure portal must receive the current individual session');
assert.ok(invite.includes('function sessionsFor(a)'),'secure portal must receive the full calendar session picker list');
assert.ok(portal.includes('sessionPicker(list,s)')||portal.includes('function sessionPicker'),'swimmer portal must render a session picker');
// 19 Sept 2026: payloadFor's return object switched from inline `tests:safeTests(a)`/`meet:safeMeet(a)` to
// pre-computed `const tests=safeTests(a)`/`const meet=safeMeet(a)` plus shorthand `tests,meet` in the return
// literal, so a sub-step breadcrumb could fire between each one -- see the comment above payloadFor() in
// engines/swimmer-invite-bn.js. Same data flow, different literal shape.
assert.ok(invite.includes('const tests=safeTests(a)')&&invite.includes('const meet=safeMeet(a)'),'portal must receive swimmer-only tests and meet data');
assert.ok(!invite.includes('new MutationObserver'),'swimmer access must not add a mutation-observer render loop');
assert.ok(portal.includes("TAB='today'")&&portal.includes('workingOn(p,{latestOnly:true})+sessionView(p)'),'swimmer portal must open on Today: the latest focus, then the session');
assert.ok(portal.includes('Strongest performance first.')&&portal.includes('Tap an event for the full pathway, PB race and splits.'),'Performance must stay event-led, not a giant expanded ladder');
// 6 Dec 2026 revamp (Andy approved the Deep Water mock-up): four bottom tabs; session, performance, training, tests
// and meet content all still drawn, under Today / Progress / Racing / Coach.
assert.ok(["['today'","['progress'","['racing'","['coach'"].every(k=>portal.includes(k))&&['sessionView(p)','performance(p)','training(p)','tests(p)','meet(p)'].every(f=>portal.includes(f)),'portal Today/Progress/Racing/Coach shell (session, performance, training, tests, meet) missing');
assert.ok(portal.includes('Challenge this set')&&portal.includes('Edit your version')&&portal.includes('Finish session'),'interactive session contract missing');
console.log('SWIMMER_SURFACE_CO_PASS');
