'use strict';
// Coach Hub screens (12 Oct 2026). Andy: Coach Hub is "where you go to retrieve, to find, to input" -- buttons,
// each opening its own screen, "rather than being all sprawled down that screen". This file draws two of those
// screens; engines/coach-loop-ui.js owns the Hub itself and calls these.
//  - Reports & analysis: "hit the button for whatever report we want and the information comes up straight away"
//    -- This session, This week, Season so far, Test sets, Times, Per swimmer. Read-only: every number comes from
//    the owners (session totals, dosage engine, plan context, timing records, results evidence).
//  - Swimmers: profiles, giving access, and "swimmers that have the app ... and manage that" (who has it, last
//    seen, account vs QR link, revoke QR links). The list comes from msos_owner_swimmer_access() (owner-only).
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const P=M.hubPanels={build:'v4-hub-panels-20261014'};
  const U=M.util||{},E=g.MSOSEngines||{};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text=v=>String(v??'').replace(/\s+/g,' ').trim(),lc=v=>text(v).toLowerCase();
  const clock=s=>U.clock?U.clock(s):String(s);
  const nzToday=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});
  const addDay=(iso,n)=>new Date(Date.parse(`${iso}T12:00:00Z`)+n*86400000).toISOString().slice(0,10);
  const monday=iso=>{const d=new Date(`${iso}T12:00:00Z`),dow=(d.getUTCDay()+6)%7;return addDay(iso,-dow);};
  const dayName=iso=>new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-NZ',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  const num=n=>Math.round(Number(n)||0).toLocaleString();
  const SYS=['Regeneration','Development','Overload','Threshold','Clearance','Race pace','Lactate tolerance','Lactate production','Speed / Max','Resisted speed','Assisted speed','Skill / Technical'];
  const COACH={'Development':'Aerobic Capacity','Threshold':'Aerobic Power','Clearance':'Aerobic Power','Race pace':'Anaerobic Power','Lactate tolerance':'Anaerobic Power','Lactate production':'Anaerobic Power','Speed / Max':'Anaerobic Capacity','Resisted speed':'Anaerobic Capacity','Assisted speed':'Anaerobic Capacity','Overload':'Aerobic Power','Regeneration':'Aerobic Capacity','Skill / Technical':'Skills'};/* 25 Nov 2026: Andy's four zones */

  // ---------- data helpers (read-only) ----------
  function sessions(){return Object.values(M.state?.canonicalSessions||{}).filter(s=>s?.identity?.date&&(!M.access?.sessionAllowed||M.access.sessionAllowed(s)));}
  function total(s){try{return Number(s.finish?.actualDistance)||M.session?.total?.(s)||0;}catch{return 0}}
  function dose(s){try{return M.dosageEngine?.session?.(s,M.state,{delivered:!!s.finish})||null;}catch{return null}}
  function minutes(s){try{return Math.round((M.contextEngineAV?.plannedTimeline?.(s)?.durationSeconds||0)/60)||null;}catch{return null}}
  function present(s){return(M.state?.attendance||[]).filter(a=>(a.session_id||a.sessionId)===s.id&&/present|here|late|attend|modified/i.test(String(a.status||''))).length;}
  // 7 Dec 2026 (Andy): a session with a Roll taken counts as done; Finish is optional (feedback / ended early).
  function delivered(s){return!!s?.finish||(String(s?.identity?.date||'')<=nzToday()&&present(s)>0);}
  function written(s){return total(s)>0;}
  function mix(list){const acc={};let all=0;for(const s of list){const d=dose(s);if(!d)continue;for(const[k,v]of Object.entries(d.systems||{})){if(k==='Unclassified')continue;acc[k]=(acc[k]||0)+(Number(v.metres)||0);all+=Number(v.metres)||0;}}
    return SYS.map(k=>({k,m:acc[k]||0,pct:all?Math.round((acc[k]||0)*100/all):0})).filter(x=>x.m>0);}
  // 19 Oct 2026: energy systems shown in Rushton's groups -- Aerobic, and Anaerobic (Anaerobic Power = race pace /
  // lactate tolerance, Anaerobic Capacity = ATP-PC top-end speed), the Anaerobic group always shown even at 0m.
  function sysHtml(list){const D=M.dosageEngine;if(!D?.rushtonHtml)return bars(mix(list));const acc={},rp={},dry={minutes:0,exercises:{}};for(const s of list){const d=dose(s);if(!d)continue;if(d.dryland){dry.minutes+=Number(d.dryland.minutes)||0;for(const[k,v]of Object.entries(d.dryland.exercises||{})){const c=dry.exercises[k]||(dry.exercises[k]={name:v.name,unit:v.unit,reps:0,times:0});c.reps+=v.reps;c.times+=v.times;}}for(const[k,v]of Object.entries(d.systems||{}))if(k!=='Unclassified')acc[k]=(acc[k]||0)+(Number(v.metres)||0);for(const[k,v]of Object.entries(d.racePace||{}))rp[k]=(rp[k]||0)+(Number(v)||0);}return D.rushtonHtml(acc,{racePace:rp,dryland:dry});}
  // 30 Nov 2026 (Andy: "on the reporting, we just are still missing the kick ... how much distance and percentage of
  // volume is in kick or pull or with fins or etc"). Metres and share of the volume by kind of work (from the dosage
  // owner) and by equipment. Equipment overlaps (fins + paddles on one set count to both), so it isn't meant to add up.
  function workHtml(list,athlete=null){let all=0;const comp={},eq={};for(const s of list){let d=null;try{d=athlete?M.dosageEngine?.session?.(s,M.state,{athlete,delivered:!!s.finish}):dose(s);}catch{}if(!d)continue;all+=Number(d.rawMetres)||0;for(const[k,v]of Object.entries(d.components||{}))comp[k]=(comp[k]||0)+(Number(v.metres)||0);for(const[k,v]of Object.entries(d.equipment||{}))eq[k]=(eq[k]||0)+(Number(v.metres)||0);}
    const rows=m=>Object.entries(m).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({k,m:v,pct:all?Math.round(v*100/all):0}));const c=rows(comp),e=rows(eq);
    return`<div data-hp-work><h4>Swim · kick · pull · drill</h4>${c.length?bars(c,x=>x.k):'<p class="muted">No training written yet.</p>'}<h4>Equipment</h4>${e.length?bars(e,x=>x.k):'<p class="muted">No fins, paddles or other equipment written.</p>'}</div>`;}
  function strokes(list){const acc={};let all=0;for(const s of list){const d=dose(s);if(!d)continue;for(const[k,v]of Object.entries(d.strokes||{})){acc[k]=(acc[k]||0)+(Number(v.metres)||0);all+=Number(v.metres)||0;}}return Object.entries(acc).filter(([,m])=>m>0).sort((a,b)=>b[1]-a[1]).map(([k,m])=>({k,m,pct:all?Math.round(m*100/all):0}));}
  function bars(rows,label=x=>COACH[x.k]?`${COACH[x.k]}${COACH[x.k]!==x.k?` · ${x.k}`:''}`:x.k){return rows.length?`<div class="hp-bars">${rows.map(x=>`<div class="hp-bar"><span>${esc(label(x))}</span><i style="width:${Math.max(2,x.pct)}%"></i><b>${x.pct}% · ${num(x.m)}m</b></div>`).join('')}</div>`:'<p class="muted">No classified training yet.</p>';}
  // 25 Nov 2026 (Andy: Tue PM National -- brief Anaerobic Power, main set race pace, Board "on brief" -- was listed in the
  // week as "Aerobic Capacity" because its warm-up and pre-set carried the most metres). A session is named by its main
  // set, the same way the Board checks it against the brief; the whole session only when there is no main set.
  const MAIN_RE=/\bmain\b/i;
  function topSys(s){const mains=(s?.blocks||[]).filter(b=>b?.type==='main_set'||b?.type==='main'||MAIN_RE.test(String(b?.title||'')));
    if(mains.length){const md=dose({...s,id:`${s.id||'session'}#main`,blocks:mains});const t=Object.entries(md?.systems||{}).filter(([k,v])=>k!=='Unclassified'&&v.metres>0).sort((a,b)=>b[1].metres-a[1].metres)[0];if(t)return COACH[t[0]]||t[0];}
    const d=dose(s);if(!d)return'';const t=Object.entries(d.systems||{}).filter(([k,v])=>k!=='Unclassified'&&v.metres>0).sort((a,b)=>b[1].metres-a[1].metres)[0];return t?(COACH[t[0]]||t[0]):'';}
  P.workHtml=workHtml;P.sessionFocus=topSys;
  function squadFilter(list,sq){return sq?list.filter(s=>(s.identity?.squads||[]).some(q=>lc(q)===lc(sq))):list;}
  function sessionRow(s){return`<button class="hp-row" data-hp-open="${esc(s.id)}"><span><b>${esc(dayName(s.identity.date))} ${esc(s.identity.dayPart||'')}</b><small>${esc((s.identity.squads||[]).join(' + '))}</small></span><span><b>${num(total(s))}m</b><small>${esc(topSys(s)||'—')}${s.finish?' · finished':''}</small></span></button>`;}
  const isOwner=()=>(M.access?.role?.()||'owner')==='owner';
  // An assistant coach only sees their assigned squads (access-authority athlete.read_assigned).
  function athletes(){let list=(M.state?.athletes||[]).filter(a=>a&&a.active!==false);if(!isOwner()){try{const ok=new Set((M.access?.visibleAthletes?.()||[]).map(a=>a.id));list=list.filter(a=>ok.has(a.id));}catch{list=[];}}return list.sort((a,b)=>String(a.full_name).localeCompare(String(b.full_name)));}
  // 15 Oct 2026: the T400 that sets training targets is the fastest valid one for the stroke (engines/evidence.js).
  function anchorT400(a,stroke='Freestyle'){try{return(E.Evidence?.t400Rows?.(a,M.state,stroke)||[])[0]||null}catch{return null}}
  function nameOf(id){return(M.state?.athletes||[]).find(a=>a.id===id)?.full_name||'Swimmer';}

  // ---------- reports ----------
  let rState={report:null,squad:'',athleteId:''};
  const REPORTS=[['session','This session'],['week','This week'],['season','Season so far'],['tests','Test sets'],['times','Times'],['swimmer','Per swimmer'],['meet','Meets']];/* 7 Dec 2026: meet reports, built as soon as results arrive */
  function reportSession(){const s=M.currentSession?.();if(!s)return'<p>No session open. Open one from Today or the Board.</p>';
    let plan='';try{const v=M.sessionMethodology?.evaluate?.(s,M.state)?.plan;const b=M.sessionMethodology?.brief?.(s);if(b&&b.source!=='none')plan=`<p><b>Brief:</b> ${esc(b.sessionFocus||b.system||'')}${v?.checked?` · ${v.matches?'<span class="good-text">✓ on brief</span>':'<span class="warn-text">⚠ off brief</span>'}`:''}</p>`;}catch{}
    const caps=(M.state.captures||[]).filter(c=>c.session_id===s.id).length,ts=(M.state.timedSets||[]).filter(x=>x.session_id===s.id).length,min=minutes(s);
    return`<h3>${esc(s.identity.date)} ${esc(s.identity.dayPart||'')} · ${esc((s.identity.squads||[]).join(' + '))}</h3>${plan}<div class="hp-kpis"><span><b>${num(total(s))}m</b>${delivered(s)?'delivered':'planned'}</span>${min?`<span><b>${min} min</b>planned time</span>`:''}<span><b>${present(s)}</b>here</span><span><b>${caps}</b>captures</span><span><b>${ts}</b>timed sets</span><span><b>${(s.changes||[]).length}</b>live edits</span></div><h4>Energy systems</h4>${sysHtml([s])}<h4>Strokes</h4>${bars(strokes([s]),x=>x.k)}${workHtml([s])}<div class="hub-actions"><button type="button" data-hp-detail>Full session detail (plan, makeup, dosage, evidence)</button></div>`;}
  function reportWeek(){let list;const start=monday(nzToday()),end=addDay(start,6);list=squadFilter(sessions().filter(s=>s.identity.date>=start&&s.identity.date<=end&&written(s)),rState.squad).sort((a,b)=>(a.identity.date+a.identity.dayPart).localeCompare(b.identity.date+b.identity.dayPart));
    let focus='';try{const any=list[0]||{id:'wk',identity:{date:nzToday(),squads:rState.squad?[rState.squad]:['National']},blocks:[]};const ctx=M.coachLoopUI?.planContext?.(any);if(ctx?.weeklyFocus)focus=`<p><b>Week plan:</b> ${esc(ctx.weeklyFocus)}${ctx.technicalFocus?` · ${esc(ctx.technicalFocus)}`:''}</p>`;}catch{}
    const all=list,todo=all.filter(s=>!delivered(s));list=all.filter(delivered);const tot=list.reduce((a,s)=>a+total(s),0);
    return`<h3>Week of ${esc(dayName(start))}</h3>${focus}<div class="hp-kpis"><span><b>${list.length}</b>sessions done${todo.length?` · ${todo.length} still planned`:''}</span><span><b>${num(tot)}m</b>total</span><span><b>${list.length?num(tot/list.length):0}m</b>per session</span></div><h4>Energy systems this week</h4>${sysHtml(list)}<h4>Strokes</h4>${bars(strokes(list),x=>x.k)}${workHtml(list)}<h4>Sessions</h4>${all.map(sessionRow).join('')||'<p class="muted">No sessions written yet this week.</p>'}`;}
  function reportSeason(){let season=null;try{season=M.dataAdminUI?.activeSeason?.()||null;}catch{}const start=String(season?.start_date||season?.effective_from||addDay(nzToday(),-84)).slice(0,10),today=nzToday();
    const list=squadFilter(sessions().filter(s=>s.identity.date>=start&&s.identity.date<=today&&written(s)&&delivered(s)),rState.squad);const weeks=new Map();for(const s of list){const w=monday(s.identity.date);if(!weeks.has(w))weeks.set(w,[]);weeks.get(w).push(s);}
    const plans=M.state?.weeklyPlans||[];const phase=w=>{const p=plans.find(x=>String(x.week_start||'').slice(0,10)===w&&(!rState.squad||lc(x.squad)===lc(rState.squad)))||plans.find(x=>String(x.week_start||'').slice(0,10)===w);return text(p?.objective||p?.focus||p?.phase||'');};
    const tot=list.reduce((a,s)=>a+total(s),0);
    return`<h3>${esc(season?.name||'Last 12 weeks')}${season?` · since ${esc(dayName(start))}`:''}</h3><div class="hp-kpis"><span><b>${list.length}</b>sessions</span><span><b>${(tot/1000).toFixed(1)}km</b>total</span><span><b>${weeks.size}</b>weeks</span></div><h4>Energy systems so far</h4>${sysHtml(list)}${workHtml(list)}<h4>Week by week</h4>${[...weeks.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([w,ss])=>`<div class="hp-row hp-static"><span><b>${esc(dayName(w))}</b><small>${esc(phase(w)||'')}</small></span><span><b>${num(ss.reduce((a,s)=>a+total(s),0))}m</b><small>${ss.length} session${ss.length===1?'':'s'} · ${esc(mix(ss)[0]?((COACH[mix(ss).sort((a,b)=>b.m-a.m)[0].k])||''):'')}</small></span></div>`).join('')||'<p class="muted">No sessions written in this season yet.</p>'}`;}
  function reportTests(){const types=new Map((M.state.trainingTestTypes||[]).map(t=>[t.id,t]));const rows=(M.state.trainingTestResults||[]).filter(r=>Number(r.result_seconds)>0);
    const isT400=r=>{const t=types.get(r.test_type_id);return/t400|timed 400/i.test(`${t?.test_key||''} ${t?.name||''} ${r.source_label||''}`);};
    const t4=rows.filter(isT400),by=new Map();for(const r of t4){const k=`${r.athlete_id}|${r.stroke||'Freestyle'}`;if(!by.has(k))by.set(k,[]);by.get(k).push(r);}
    const t4rows=[...by.entries()].map(([k,rs])=>{rs.sort((a,b)=>String(b.result_date).localeCompare(String(a.result_date)));const latest=rs[0],prev=rs[1],valid=rs.filter(r=>r.valid_for_anchor!==false),best=(valid.length?valid:rs).reduce((a,b)=>Number(b.result_seconds)<Number(a.result_seconds)?b:a);return{ath:latest.athlete_id,stroke:latest.stroke||'Freestyle',latest,prev,best};}).sort((a,b)=>nameOf(a.ath).localeCompare(nameOf(b.ath)));
    const other=rows.filter(r=>!isT400(r)).sort((a,b)=>String(b.result_date).localeCompare(String(a.result_date))).slice(0,40);
    return`<h3>T400s · the fastest for each stroke sets training targets</h3>${t4rows.length?t4rows.map(x=>`<button class="hp-row" data-hp-ath="${esc(x.ath)}"><span><b>${esc(nameOf(x.ath))}</b><small>${esc(x.stroke)} · fastest ${esc(x.best.result_date||'')}</small></span><span><b>${esc(clock(x.best.result_seconds))}</b><small>${x.best!==x.latest?`latest ${esc(clock(x.latest.result_seconds))} · ${esc(x.latest.result_date||'')}`:`latest${x.prev?` · ${(Number(x.latest.result_seconds)-Number(x.prev.result_seconds)).toFixed(1)}s vs last`:''}`}</small></span></button>`).join(''):'<p class="muted">No T400s recorded yet. Add them in Input data.</p>'}
      <h3>Other test sets</h3>${other.length?other.map(r=>`<div class="hp-row hp-static"><span><b>${esc(nameOf(r.athlete_id))}</b><small>${esc(types.get(r.test_type_id)?.name||r.source_label||'Test')} · ${esc(r.result_date||'')}</small></span><span><b>${esc(clock(r.result_seconds))}</b><small>${esc([r.distance,r.stroke].filter(Boolean).join(' '))}</small></span></div>`).join(''):'<p class="muted">None recorded yet.</p>'}`;}
  function reportTimes(){const cut=addDay(nzToday(),-28),byS=new Map(Object.values(M.state.canonicalSessions||{}).map(s=>[s.id,s]));const rows=(M.state.timedSets||[]).map(r=>({...r,date:byS.get(r.session_id)?.identity?.date||String(r.created_at||'').slice(0,10)})).filter(r=>r.date>=cut).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,60);
    return`<h3>Timed sets · last 4 weeks</h3>${rows.length?rows.map(r=>`<button class="hp-row" data-hp-ath="${esc(r.athlete_id)}"><span><b>${esc(nameOf(r.athlete_id))}</b><small>${esc(r.date)} · ${esc(r.set_label||`${r.distance} ${r.stroke||''}`)}</small></span><span><b>${r.average!=null?`avg ${esc(clock(r.average))}`:''}</b><small>${r.best!=null?`best ${esc(clock(r.best))}`:''}${(r.times||[]).length?` · ${(r.times||[]).length} swims`:''}</small></span></button>`).join(''):'<p class="muted">No timed sets in the last 4 weeks. Time sets live in Times.</p>'}`;}
  function reportSwimmer(){const list=athletes();const id=rState.athleteId||list[0]?.id||'';if(!id)return'<p class="muted">No swimmers on the roster.</p>';const a=list.find(x=>x.id===id)||{full_name:nameOf(id)};
    const cut=addDay(nzToday(),-28),att=(M.state.attendance||[]).filter(r=>(r.athlete_id||r.athleteId)===id&&/present|here|late|attend|modified/i.test(String(r.status||''))),byS=new Map(Object.values(M.state.canonicalSessions||{}).map(s=>[s.id,s])),recent=att.map(r=>byS.get(r.session_id||r.sessionId)).filter(s=>s&&s.identity.date>=cut);
    const t4=anchorT400(a);
    // 1 Jan 2027: this page is one swimmer, so its metres and zones are what they swam (training history), not the squad's
    // written totals; results come from the one results list, with the round, so a best swum in a heat isn't missing
    const recs=(a.id&&M.swimmerReport?.records?.(a))||[],mine=recs.filter(r=>['delivered-prescription','ended-early'].includes(r.delivery)&&String(r.date||'').slice(0,10)>=cut),swam=mine.reduce((t,r)=>t+(Number(r.deliveredMetres)||0),0),zones={},paces={};
    for(const r of mine){for(const[k,v]of Object.entries(r.zones||{}))zones[k]=(zones[k]||0)+(Number(v)||0);for(const[k,v]of Object.entries(r.racePace||{}))paces[k]=(paces[k]||0)+(Number(v)||0);}
    let results=[];try{results=(a.id&&M.raceElements?.results?.(a,M.state)||[]).slice().sort((x,y)=>y.date.localeCompare(x.date)||x.distance-y.distance||x.seconds-y.seconds).slice(0,10);}catch{}
    const caps=(M.state.captures||[]).filter(c=>c.athlete_id===id||(c.athlete_ids||[]).includes?.(id)).length;
    return`<label class="hp-pick">Swimmer<select data-hp-swimmer>${list.map(x=>`<option value="${esc(x.id)}"${x.id===id?' selected':''}>${esc(x.full_name)}${x.squad?` · ${esc(x.squad)}`:''}</option>`).join('')}</select></label>
      <div class="hp-kpis"><span><b>${mine.length||recent.length}</b>sessions · 4 wks</span><span><b>${num(mine.length?swam:recent.reduce((t,s)=>t+total(s),0))}m</b>${mine.length?'swum':'squad metres'} · 4 wks</span><span><b>${t4?esc(clock(t4.result_seconds)):'—'}</b>T400 (sets targets)${t4?` · ${esc(M.swimmerReport?.t400Day?.(t4)||t4.result_date||'')}`:''}</span><span><b>${caps}</b>captures</span></div>
      ${(()=>{try{M.drylandLogs?.pullSoon?.(5*60e3)?.then(n=>{if(n)document.dispatchEvent(new Event('msos:data-updated'));});}catch{}return'';})()}${M.swimmerReport?.coachHtml?.(a,M.state,{recs,t400:t4})||''}<h4>Energy systems · last 4 weeks</h4>${mine.length&&M.dosageEngine?.rushtonHtml?M.dosageEngine.rushtonHtml(zones,{racePace:paces}):sysHtml(recent)}${a.id?workHtml(recent,a):''}<h4>Recent results</h4>${results.length?results.map(r=>`<div class="hp-row hp-static"><span><b>${esc(`${r.distance} ${r.stroke}`)}</b><small>${esc([r.round,r.meet,r.date].filter(Boolean).join(' · '))}</small></span><span><b>${esc(clock(r.seconds))}</b><small>${esc(r.course)}</small></span></div>`).join(''):'<p class="muted">No results loaded for this swimmer.</p>'}
      ${isOwner()?`<div class="hub-actions"><button type="button" data-hp-profile="${esc(id)}">Full swimmer profile</button></div>`:''}`;}
  const RENDER={session:reportSession,week:reportWeek,season:reportSeason,tests:reportTests,times:reportTimes,swimmer:reportSwimmer,meet:()=>M.meetReport?.coachHtml?.(M.state,rState.meetKey)||'<p class="muted">Meet reports are not loaded on this device.</p>'};
  function squadsList(){const set=new Set();for(const s of sessions())for(const q of s.identity?.squads||[])set.add(text(q));return[...set].sort();}
  function renderReports(host){const r=rState.report;const sq=['week','season'].includes(r);
    host.innerHTML=`<section class="page-card"><div class="hp-grid" data-hp-reports>${REPORTS.map(([k,l])=>`<button type="button" class="hp-btn${r===k?' on':''}" data-hp-report="${k}">${esc(l)}</button>`).join('')}</div>${sq?`<label class="hp-pick">Squad<select data-hp-squad><option value="">Squad…</option>${squadsList().map(q=>`<option${q===rState.squad?' selected':''}>${esc(q)}</option>`).join('')}</select></label>`:''}</section>${r?`<section class="page-card hp-out" data-hp-out="${r}">${(()=>{try{return RENDER[r]();}catch(e){return`<p class="warn-text">This report could not be built: ${esc(e.message)}</p>`;}})()}</section>`:'<p class="muted hp-pickone">Pick a report.</p>'}${isOwner()?'<section class="page-card"><div class="hub-actions"><button type="button" data-hp-engine>Full reports (squad / swimmer / pathway / evidence)</button></div></section>':''}`;
    host.querySelectorAll('[data-hp-report]').forEach(b=>b.onclick=()=>{rState.report=b.dataset.hpReport;renderReports(host);});
    host.querySelector('[data-hp-squad]')?.addEventListener('change',e=>{rState.squad=e.target.value;renderReports(host);});
    host.querySelector('[data-hp-swimmer]')?.addEventListener('change',e=>{rState.athleteId=e.target.value;renderReports(host);});
    host.querySelector('[data-hp-meet]')?.addEventListener('change',e=>{rState.meetKey=e.target.value;renderReports(host);});
    host.querySelector('[data-hp-detail]')?.addEventListener('click',()=>M.coachLoopUI?.openHubPanel?.('session'));
    host.querySelectorAll('[data-hp-open]').forEach(b=>b.onclick=()=>{if(M.selectSession?.(b.dataset.hpOpen)!==null)M.nav?.show?.('board',{restoreScroll:false});});
    host.querySelectorAll('[data-hp-ath]').forEach(b=>b.onclick=()=>{rState.report='swimmer';rState.athleteId=b.dataset.hpAth;renderReports(host);});
    host.querySelector('[data-hp-profile]')?.addEventListener('click',e=>{M.state.settings.selectedAthleteId=e.currentTarget.dataset.hpProfile;M.storageEngine?.saveUi?.(M.state);M.nav?.show?.('athletes',{restoreScroll:false});});
    if(host.querySelector('[data-hp-engine]'))host.querySelector('[data-hp-engine]').onclick=()=>M.nav?.show?.('reports',{restoreScroll:false});}
  P.renderReports=(host,opts={})=>{if(opts.report)rState.report=opts.report;renderReports(host);};
  P.REPORTS=REPORTS;

  // ---------- swimmers ----------
  let access=null,accessErr='',accessAt=0;
  async function loadAccess(){try{const rows=await M.swimmerInviteBN?.rpc?.('msos_owner_swimmer_access',{});access=Array.isArray(rows)?rows:[];accessErr='';}catch(e){accessErr=e?.message||String(e);}accessAt=Date.now();}
  function ago(ts){if(!ts)return'';const d=(Date.now()-Date.parse(ts))/86400000;return d<1?'today':d<2?'yesterday':d<14?`${Math.floor(d)} days ago`:new Date(ts).toLocaleDateString('en-NZ',{day:'numeric',month:'short'});}
  // 14 Oct 2026 (Andy: "it only shows the ones who have the app. But I still need to see all the sort of
  // information like I used to"). The roster is the screen: every swimmer, by squad, with their key numbers on the
  // row (target-setting T400, sessions in the last 4 weeks, latest race), and one tap opens their full profile. Having the
  // app is a tag on the row; the app-access detail (devices, last seen, revoke) sits underneath as its own section.
  let sState={q:'',squad:'',edit:false};
  function swimmerFacts(id){const out={t4:null,sessions:0,race:null};try{const types=new Map((M.state.trainingTestTypes||[]).map(t=>[t.id,t]));
      out.t4=anchorT400((M.state.athletes||[]).find(a=>a.id===id)||{id})||(M.state.trainingTestResults||[]).filter(r=>r.athlete_id===id&&r.valid_for_anchor!==false&&Number(r.result_seconds)>0&&/t400.*free|timed 400 free/i.test(`${types.get(r.test_type_id)?.test_key||''} ${types.get(r.test_type_id)?.name||''}`)).sort((x,y)=>Number(x.result_seconds)-Number(y.result_seconds))[0]||null;}catch{}
    try{const cut=addDay(nzToday(),-28),byS=new Map(Object.values(M.state.canonicalSessions||{}).map(s=>[s.id,s]));out.sessions=new Set((M.state.attendance||[]).filter(r=>(r.athlete_id||r.athleteId)===id&&/present|here|late|attend/i.test(String(r.status||''))).map(r=>r.session_id||r.sessionId).filter(sid=>String(byS.get(sid)?.identity?.date||'')>=cut)).size;}catch{}
    try{out.race=(M.state.coachResults||[]).filter(r=>r.athlete_id===id&&Number(r.result_seconds||r.time_seconds)>0).sort((x,y)=>String(y.result_date||y.date||'').localeCompare(String(x.result_date||x.date||'')))[0]||null;}catch{}
    return out;}
  function renderSwimmers(host){const owner=(M.access?.role?.()||'owner')==='owner',all=athletes(),by=new Map((access||[]).map(r=>[r.athlete_id,r]));
    const hasApp=a=>{const r=by.get(a.id);return!!(r&&(r.devices>0||r.has_account));};
    const squads=[...new Set(all.map(a=>text(a.squad)||'No squad'))].sort();
    const q=lc(sState.q),list=all.filter(a=>(!sState.squad||sState.squad==='*'||(text(a.squad)||'No squad')===sState.squad)&&(!q||lc(a.full_name).includes(q)));
    const card=a=>{const f=swimmerFacts(a.id),race=f.race;const raceTxt=race?`${[race.distance,race.stroke].filter(Boolean).join(' ')} ${clock(race.result_seconds||race.time_seconds)}`:'';
      return`<button type="button" class="hp-row" data-hp-card="${esc(a.id)}"><span><b>${esc(a.full_name)}${hasApp(a)?' <small class="good-text">· app</small>':''}</b><small>${esc(a.squad||'')}${raceTxt?` · ${esc(raceTxt)}`:''}</small></span><span><b>${f.t4?esc(clock(f.t4.result_seconds)):'—'}</b><small>T400 · ${f.sessions} session${f.sessions===1?'':'s'} / 4 wks</small></span></button>`;};
    /* 17 Nov 2026 (Andy: "Coach Hub with all of the swimmers, each swimmer is having to scroll down, it's no good"): Find or
       pick a squad first; only the swimmers that match are listed. */
    const mgr=P.canManageSwimmers(),editing=mgr&&sState.edit,allSquads=[...new Set([...squads.filter(x=>x!=='No squad'),'National','Development','Fitness','Intermediate','Junior'])].sort();
    const editRow=a=>`<div class="hp-row hp-static hp-edit-row" data-hp-edit-row="${esc(a.id)}"><span><b>${esc(a.full_name)}</b></span><span class="hp-acts"><select data-hp-move="${esc(a.id)}" aria-label="Squad for ${esc(a.full_name)}">${allSquads.map(x=>`<option${x===text(a.squad)?' selected':''}>${esc(x)}</option>`).join('')}</select><button type="button" data-hp-details="${esc(a.id)}">Details</button><button type="button" class="danger" data-hp-left="${esc(a.id)}">Left</button></span></div>${sState.details===a.id?detailsForm(a):''}`;
    const detailsForm=a=>`<form class="hp-details" data-hp-details-form="${esc(a.id)}"><label>Name<input name="full_name" value="${esc(a.full_name||'')}" autocomplete="off"></label><label>Birth date<input name="date_of_birth" type="date" value="${esc(String(a.date_of_birth||'').slice(0,10))}"></label><label>Sex (competition)<select name="sex"><option value="">—</option>${['F','M'].map(x=>`<option${text(a.sex).toUpperCase()===x?' selected':''}>${x}</option>`).join('')}</select></label><label>Para class<input name="current_s_class" value="${esc(a.current_s_class||'')}" placeholder="e.g. S9 (leave empty if none)"></label><div class="hub-actions"><button type="submit" class="primary">Save</button><button type="button" data-hp-add-t400="${esc(a.id)}">Add a T400</button><button type="button" data-hp-add-race="${esc(a.id)}">Add a result</button></div></form>`;
    const searching=!!(q||sState.squad);/* "All squads" (*) still lists everyone, grouped -- on request, not by default */
    const groups=sState.squad&&sState.squad!=='*'?[sState.squad]:squads;
    const roster=!searching?`<p class="muted">Type a name or pick a squad — ${all.length} swimmers.</p>`:groups.map(sq=>{const rows=list.filter(a=>(text(a.squad)||'No squad')===sq);return rows.length?`<h4>${esc(sq)} · ${rows.length}</h4>${rows.map(editing?editRow:card).join('')}`:'';}).join('');
    const left=mgr?P.leftSwimmers():[];
    const appRow=a=>{const r=by.get(a.id)||{};const how=[r.has_account?'account':'',r.devices?`${r.devices} QR device${r.devices===1?'':'s'}`:''].filter(Boolean).join(' + ');
      return`<div class="hp-row hp-static"><span><b>${esc(a.full_name)}</b><small>${esc(how)}${r.last_seen_at?` · seen ${esc(ago(r.last_seen_at))}`:''}${r.last_published_at?` · updated ${esc(ago(r.last_published_at))}`:''}${r.open_invites?` · ${r.open_invites} invite open`:''}</small></span><span class="hp-acts">${r.devices?`<button type="button" class="danger" data-hp-revoke="${esc(a.id)}">Revoke QR</button>`:''}</span></div>`;};
    const withApp=all.filter(hasApp);
    host.innerHTML=`${!owner&&P.canManageSwimmers()?'<section class="page-card"><div class="hp-grid"><button type="button" class="hp-btn" data-hp-add>Add a swimmer</button></div></section>':''}${owner?'<section class="page-card"><div class="hp-grid"><button type="button" class="hp-btn" data-hp-add>Add a swimmer</button><button type="button" class="hp-btn" data-hp-give>Give a swimmer the app</button><button type="button" class="hp-btn" data-hp-join>Join requests</button></div></section>':''}
      <section class="page-card"><h3>${owner?'All swimmers':'Your squads'} · ${all.length}</h3><p class="muted">${owner?'Tap a swimmer for their full profile.':'Tap a swimmer for their training and results.'}</p>
        <label class="hp-pick">Find<input type="search" data-hp-q value="${esc(sState.q)}" placeholder="Name" style="border:1px solid #9fbecb;border-radius:10px;padding:8px;font:inherit"></label>
        <label class="hp-pick">Squad<select data-hp-sq><option value="">Squad…</option><option value="*"${sState.squad==='*'?' selected':''}>All squads</option>${squads.map(x=>`<option${x===sState.squad?' selected':''}>${esc(x)}</option>`).join('')}</select></label>
        ${mgr?`<div class="hub-actions"><button type="button" data-hp-edit-toggle class="${editing?'primary':''}">${editing?'Done editing':'Edit swimmers'}</button></div>${editing?'<p class="muted">Change a squad, tap Details for name, birth date, sex, para class or to add a T400 or result, or tap Left — each change saves straight away and goes to the other coaches.</p>':''}`:''}
        <div data-hp-roster>${roster||'<p class="muted">No swimmer matches.</p>'}</div>
        ${mgr&&left.length?`<details class="hp-left"><summary>Left the club · ${left.length}</summary>${left.map(a=>`<div class="hp-row hp-static"><span><b>${esc(a.full_name)}</b><small>${esc(a.squad||'')}</small></span><span class="hp-acts"><button type="button" data-hp-back="${esc(a.id)}">Bring back</button></span></div>`).join('')}</details>`:''}</section>
      ${owner?`<details class="page-card" data-hp-access><summary><b>Who has the app</b>${access!=null&&!accessErr?` · ${withApp.length}`:''}</summary>${access==null?`<p class="muted" data-hp-access-status>${accessErr?esc(accessErr):'Checking…'}</p>`:accessErr?`<p class="warn-text">${esc(accessErr)}</p>`:withApp.length?withApp.map(appRow).join(''):'<p class="muted">No swimmer has the app linked yet.</p>'}${access!=null?'<div class="hub-actions"><button type="button" data-hp-refresh>Refresh</button></div>':''}</details>`:''}`;
    const open=id=>{if(owner){M.state.settings.selectedAthleteId=id;M.storageEngine?.saveUi?.(M.state);M.nav?.show?.('athletes',{restoreScroll:false});}else{rState.report='swimmer';rState.athleteId=id;M.coachLoopUI?.openHubPanel?.('reports');}};
    host.querySelectorAll('[data-hp-card]').forEach(b=>b.onclick=()=>open(b.dataset.hpCard));
    const qi=host.querySelector('[data-hp-q]');qi?.addEventListener('input',e=>{sState.q=e.target.value;const pos=e.target.selectionStart;renderSwimmers(host);const n=host.querySelector('[data-hp-q]');if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch{}}});
    host.querySelector('[data-hp-sq]')?.addEventListener('change',e=>{sState.squad=e.target.value;renderSwimmers(host);});
    host.querySelector('[data-hp-add]')?.addEventListener('click',()=>addSwimmer(host));
    host.querySelector('[data-hp-edit-toggle]')?.addEventListener('click',()=>{sState.edit=!sState.edit;if(sState.edit&&!sState.squad&&!sState.q)sState.squad='*';renderSwimmers(host);});
    host.querySelectorAll('[data-hp-move]').forEach(s=>s.onchange=()=>{try{const a=P.updateSwimmer(s.dataset.hpMove,{squad:s.value});M.toast?.(`${a.full_name} → ${a.squad}`);}catch(e){M.toast?.(e.message);}renderSwimmers(host);});
    host.querySelectorAll('[data-hp-details]').forEach(b=>b.onclick=()=>{sState.details=sState.details===b.dataset.hpDetails?'':b.dataset.hpDetails;renderSwimmers(host);});
    host.querySelectorAll('[data-hp-details-form]').forEach(f=>f.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(f);try{const a=P.updateSwimmer(f.dataset.hpDetailsForm,{full_name:fd.get('full_name'),date_of_birth:fd.get('date_of_birth'),sex:fd.get('sex'),current_s_class:fd.get('current_s_class')});M.toast?.(`${a.full_name} saved`);sState.details='';}catch(e){M.toast?.(e.message);return;}renderSwimmers(host);});
    const enter=(kind,id)=>{const a=(M.state.athletes||[]).find(x=>String(x.id)===String(id));if(!a)return;M.inputData?.prefill?.(kind,`${a.full_name} `);M.coachLoopUI?.openHubPanel?.('input');};
    host.querySelectorAll('[data-hp-add-t400]').forEach(b=>b.onclick=()=>enter('t400',b.dataset.hpAddT400));
    host.querySelectorAll('[data-hp-add-race]').forEach(b=>b.onclick=()=>enter('race',b.dataset.hpAddRace));
    host.querySelectorAll('[data-hp-left]').forEach(b=>b.onclick=()=>{const id=b.dataset.hpLeft;if(!confirm(`${nameOf(id)} has left the club? They come off squads and Roll. Their history stays, and you can bring them back.`))return;try{const a=P.updateSwimmer(id,{active:false});M.toast?.(`${a.full_name} moved to Left the club`);}catch(e){M.toast?.(e.message);}renderSwimmers(host);});
    host.querySelectorAll('[data-hp-back]').forEach(b=>b.onclick=()=>{try{const a=P.updateSwimmer(b.dataset.hpBack,{active:true});M.toast?.(`${a.full_name} is back in ${a.squad}`);}catch(e){M.toast?.(e.message);}renderSwimmers(host);});
    host.querySelector('[data-hp-give]')?.addEventListener('click',()=>{M.nav?.show?.('athletes',{restoreScroll:false});M.toast?.('Pick the swimmer, then tap Give swimmer access');});
    host.querySelector('[data-hp-join]')?.addEventListener('click',()=>{M.nav?.show?.('athletes',{restoreScroll:false});setTimeout(()=>document.querySelector('[data-bn-link-requests]')?.click(),300);});
    host.querySelector('[data-hp-refresh]')?.addEventListener('click',async()=>{access=null;renderSwimmers(host);await loadAccess();if(host.isConnected)renderSwimmers(host);});
    host.querySelectorAll('[data-hp-revoke]').forEach(b=>b.onclick=async()=>{const id=b.dataset.hpRevoke;if(!confirm(`Stop ${nameOf(id)}'s linked QR devices? They'll need a new QR to get back in.`))return;try{const n=await M.swimmerInviteBN.rpc('msos_revoke_swimmer_devices',{p_athlete_id:id});M.toast?.(`${Number(n)||0} device link${Number(n)===1?'':'s'} stopped`);await loadAccess();if(host.isConnected)renderSwimmers(host);}catch(e){M.toast?.(e.message||'Could not revoke');}});
    if(owner&&(access==null&&!accessErr||Date.now()-accessAt>120000)&&!renderSwimmers.loading){renderSwimmers.loading=true;loadAccess().then(()=>{renderSwimmers.loading=false;if(host.isConnected)renderSwimmers(host);});}}
  // 19 Oct 2026 (Andy: "how do I add a new swimmer"): the only way was a roster import in Data & References. Now the
  // Swimmers screen has "Add a swimmer": name, squad, sex, date of birth (and para class if any). Saved on the phone
  // straight away and sent to the cloud like any other roster change (C.stageAthlete), so the other coaches get them.
  function addSwimmer(host){const modalHost=document.querySelector('#modalHost');if(!modalHost)return;const squads=[...new Set(athletes().map(a=>text(a.squad)).filter(Boolean))].sort();
    modalHost.innerHTML=`<div class="modal-backdrop" data-hp-add-form><section class="modal"><header><h2>Add a swimmer</h2><button data-hp-add-close>×</button></header><div class="modal-body">
      <label class="id-free">Full name<input data-hp-new-name autocomplete="off" placeholder="First Last"></label>
      <label class="id-free">Squad<select data-hp-new-squad>${squads.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label>
      <label class="id-free">Sex<select data-hp-new-sex><option value="F">Female</option><option value="M">Male</option></select></label>
      <label class="id-free">Date of birth<input type="date" data-hp-new-dob></label>
      <label class="id-free">Para class (if any)<input data-hp-new-class placeholder="e.g. S9"></label>
      <p class="muted" data-hp-new-status></p></div><footer><button data-hp-add-close>Cancel</button><button data-hp-add-save>Add swimmer</button></footer></section></div>`;
    try{M.nav?.openLayer?.('modal');}catch{}
    const close=()=>{modalHost.innerHTML='';try{M.nav?.clearTransient?.()}catch{}};
    modalHost.querySelectorAll('[data-hp-add-close]').forEach(b=>b.onclick=close);
    modalHost.querySelector('[data-hp-add-save]').onclick=()=>{const out=modalHost.querySelector('[data-hp-new-status]');try{const a=P.createSwimmer({full_name:modalHost.querySelector('[data-hp-new-name]').value,squad:modalHost.querySelector('[data-hp-new-squad]').value,sex:modalHost.querySelector('[data-hp-new-sex]').value,date_of_birth:modalHost.querySelector('[data-hp-new-dob]').value,current_s_class:modalHost.querySelector('[data-hp-new-class]').value});
      close();M.toast?.(`${a.full_name} added to ${a.squad}`);if(host?.isConnected)renderSwimmers(host);}catch(e){out.textContent=e.message;}};}
  P.createSwimmer=({full_name,squad,sex='',date_of_birth='',current_s_class=''}={})=>{const name=text(full_name).replace(/\b\w/g,c=>c.toUpperCase());if(!/\S+\s+\S+/.test(name))throw new Error('Enter their first and last name.');if(!text(squad))throw new Error('Choose a squad.');if(!P.canManageSwimmers())throw new Error('Only the head coach (or a coach given "manage swimmers") can add swimmers to the club.');{const gone=P.leftSwimmers().find(a=>text(a.full_name).toLowerCase()===name.toLowerCase());if(gone)throw new Error(`${gone.full_name} is under Left the club — tap Bring back there instead.`);}if(!P.canManageSwimmers())throw new Error('Only the head coach (or a coach given "manage swimmers") can add swimmers to the club.');
    {const gone=P.leftSwimmers().find(a=>text(a.full_name).toLowerCase()===name.toLowerCase());if(gone)throw new Error(`${gone.full_name} is under Left the club — tap Bring back there instead.`);}
    const key=name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');if(athletes().some(a=>text(a.full_name).toLowerCase()===name.toLowerCase()))throw new Error(`${name} is already on the roster.`);
    let id=`athlete-${key}`;if((M.state.athletes||[]).some(a=>a.id===id))id=`${id}-${Date.now().toString(36)}`;
    const now=new Date().toISOString(),a={id,full_name:name,squad:text(squad),sex:text(sex)||null,date_of_birth:text(date_of_birth)||null,current_s_class:text(current_s_class).toUpperCase()||null,active:true,created_at:now,updated_at:now};
    M.state.athletes=M.state.athletes||[];M.state.athletes.push(a);try{M.store?.save?.(M.state);}catch{}try{M.cloud?.stageAthlete?.(a);M.cloud?.sendSoon?.(500);}catch{}try{M.performanceEngine?.invalidate?.()}catch{}return a;};
  /* 8 Dec 2026 (Andy: swimmers in the wrong squads and swimmers who have left still showing; "edits ... never actually
     took ... it's got to be a much simpler process to edit swimmers groups and remove swimmers and add swimmers" -- and
     robust enough for another coach). One writer for every roster change made here: change it on the phone straight
     away, stamp it as changed now (so no older copy anywhere outranks it), save, and send it to the cloud. Each change
     saves on its own -- there is no Save button to forget. Leaving is never a delete: the swimmer and all their history
     stay, they just drop off squads, Roll and lists, and "Bring back" undoes it. */
  P.canManageSwimmers=()=>{if(isOwner())return true;const p=M.state?.settings?.teamMembership?.permissions||{};return p.manage_athletes===true;};
  P.updateSwimmer=(id,patch={})=>{if(!P.canManageSwimmers())throw new Error('Only the head coach (or a coach given "manage swimmers") can change the swimmer list.');
    const a=(M.state.athletes||[]).find(x=>String(x.id)===String(id));if(!a)throw new Error('Swimmer not found');
    const clean={};if('squad' in patch){const sq=text(patch.squad);if(!sq)throw new Error('Choose a squad.');clean.squad=sq;}if('active' in patch)clean.active=patch.active!==false;if('full_name' in patch){const n=text(patch.full_name);if(!/\S+\s+\S+/.test(n))throw new Error('Enter their first and last name.');clean.full_name=n;}
    /* 9 Dec 2026 (Andy: data entry simple enough for any coach): birth date, sex and para class edited the same way */
    if('date_of_birth' in patch){const d=text(patch.date_of_birth);if(d&&!(/^\d{4}-\d{2}-\d{2}$/.test(d)&&Date.parse(d)<Date.now()&&Date.parse(d)>Date.parse('1930-01-01')))throw new Error('Pick a real birth date.');clean.date_of_birth=d||null;}
    if('sex' in patch){const x=text(patch.sex).toUpperCase();if(x&&!['F','M'].includes(x))throw new Error('Choose F or M (as entered for competition).');clean.sex=x||null;}
    if('current_s_class' in patch){const c=text(patch.current_s_class).toUpperCase().replace(/^S?(\d{1,2})$/,'S$1');if(c&&!/^S(?:[1-9]|1[0-4])$/.test(c))throw new Error('Para class is S1 to S14, or leave it empty.');clean.current_s_class=c||null;}
    Object.assign(a,clean,{updated_at:new Date().toISOString()});if(clean.active===false)a.left_at=a.updated_at;else if(clean.active===true)delete a.left_at;
    try{M.store?.save?.(M.state);}catch{}try{M.cloud?.stageAthlete?.(a);M.cloud?.sendSoon?.(300);}catch{}try{M.performanceEngine?.invalidate?.()}catch{}
    try{globalThis.dispatchEvent?.(new CustomEvent('msos:data-updated',{detail:{source:'roster-edit',athlete_id:a.id}}))}catch{}return a;};
  P.leftSwimmers=()=>(M.state?.athletes||[]).filter(a=>a&&a.active===false&&!a.is_visitor).sort((a,b)=>String(a.full_name).localeCompare(String(b.full_name)));
  P.addSwimmer=addSwimmer;
  P.renderSwimmers=renderSwimmers;P.swimmerFind=sState;P.loadAccess=loadAccess;
})(globalThis);
