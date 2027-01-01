'use strict';
(function(g){
  const M=g.MSOS4,E=g.MSOSEngines?.Evidence,AR=g.MSOSArchitecture?.AthleteSession;if(!M?.ui||!M?.state)return;
  const X=M.swimmerInviteBN={build:'v4-swimmer-secure-onboarding-20261116-working-on',GENERATE_TIMEOUT_MS:120000,STATUS_TICK_MS:1000};
  // Real coaching failure this guards against: Andy's own report -- the QR-generate modal froze on
  // "Checking swimmer evidence..." for several literal minutes with zero further status change, and no
  // error ever surfaced. The per-job 12s evidence timeout (swimmer-performance-ci.js) was working and had
  // already reached the last check, so the freeze was happening in one of the UNGUARDED steps that run
  // after completeEvidence() resolves -- the reference-cache save, "Establishing secure owner access",
  // the Challenge/Edit/Finish check, publishing the payload, creating the invite, or loading the QR
  // renderer script from the CDN -- none of which had any timeout at all. This wraps the WHOLE
  // generate-QR flow in one hard ceiling so it always recovers with a clear error naming which step was
  // in flight, instead of ever freezing silently again.
  function withTimeout(promise,ms,label){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{const l=typeof label==='function'?label():label;reject(new Error(`${l} timed out after ${Math.round(ms/1000)}s — check your connection and try again.`));},ms);Promise.resolve(promise).then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)});});}
  // Real coaching failure this guards against (Andy, 16 Sept 2026): "we'll just get started here on the
  // zero seconds. It gets to there, and nothing happens. Two minutes later, it's still just sitting
  // there." -- the modal froze on "Checking swimmer evidence... (5/5 · training_test_types)" with the
  // elapsed-seconds ticker itself apparently stuck at 0s. Every existing timeout in this flow (the 12s
  // per-job evidence timeout, the 5s local-cache-save timeout, the 120s whole-flow ceiling) only reports
  // once the flow actually resolves -- but if the freeze itself never resolves (Andy has to back out of
  // the app entirely), none of those diagnostics ever get the chance to fire or be read. This writes a
  // plain synchronous localStorage breadcrumb (not IndexedDB -- no clone/serialize cost, cannot itself be
  // the thing that's slow) on every single status change and tick, so after a freeze that never resolves,
  // the LAST breadcrumb written before Andy force-closed the app is still sitting in localStorage,
  // recording exactly which step was in flight and how many ticks it had reached. Surfaced on the
  // Connection page so the next report carries real forensic evidence instead of a stopwatch guess.
  const QR_ATTEMPT_KEY='msos_qr_last_attempt';
  function writeAttempt(patch){try{const cur=JSON.parse(localStorage.getItem(QR_ATTEMPT_KEY)||'null')||{};localStorage.setItem(QR_ATTEMPT_KEY,JSON.stringify({...cur,...patch}));}catch{}}
  X.lastAttemptStatus=()=>{try{return JSON.parse(localStorage.getItem(QR_ATTEMPT_KEY)||'null')}catch{return null}};
  // 19 Sept 2026 (third same-day freeze on Matthew Robertson -- see the full account further down, at the
  // point this is actually used): whichever "Generate" attempt is currently allowed to touch the screen or
  // write msos_qr_last_attempt. Starting a new attempt, or closing its modal, cancels whatever this was
  // previously pointing at, so at most one attempt's ticker/breadcrumb writes are ever live at once.
  let activeGeneration=null;
  const esc=v=>M.util?.escape?M.util.escape(String(v??'')):String(v??''),text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const selected=()=>{const id=M.state?.settings?.selectedAthleteId;return(M.state?.athletes||[]).find(a=>a.id===id)||null;};
  const cfg=()=>M.store?.config?.()||g.MCLAY_CONFIG||{},auth=()=>M.store?.auth?.()||{};
  // 14 Oct 2026: title and note kept apart (the note was dropped when a title existed), plus media kind.
  const sharedRow=c0=>{const c=M.forSwimmer?M.forSwimmer(c0):c0;return({id:c.id||'',title:c.title||c.context_label||'',type:String(c.capture_type||c.type||c.evidence_type||'note').toLowerCase(),text:c.capture_note||c.metadata?.capture_note||(c.title?'':c.text_content)||c.text||'',created_at:c.created_at||'',media_path:c.media_path||null,mime_type:c.mime_type||null});};
  const ownCapture=(c,a)=>{const ids=[c?.athlete_id,c?.athleteId,...(c?.athlete_ids||[]),...(c?.athleteIds||[])].filter(Boolean).map(String);return ids.includes(String(a?.id))&&['shared','swimmer'].includes(String(c?.audience||''));};
  // 17 Dec 2026: "From your coaches" is plain words only (swimmer-cues.js). A meet note's raw race record and the poolside
  // transcript were published as text on Seth's page; a row with nothing to say and no clip is left out.
  function evidenceRows(a){const out=[];const list=(M.state.captures||[]).filter(c=>ownCapture(c,a)).sort((x,y)=>String(y.created_at||'').localeCompare(String(x.created_at||'')));
    for(const c of list){if(out.length>=12)break;const row=sharedRow(c);let r=row;if(M.swimmerCues?.evidenceRow){try{r=M.swimmerCues.evidenceRow(a,c,row);}catch{r=null;}}if(r)out.push(r);}return out;}
  // the swimmer's cues, last-race line and plain words on each set of their own session (swimmer-cues.js)
  const cuePlacer=a=>{try{return M.swimmerCues?.placer?.(a)||(v=>v);}catch{return v=>v;}};
  const withCues=(put,v)=>{try{put(v);}catch{}return v;};
  async function rpc(name,body){/* 14 Oct 2026: renew an expired sign-in first -- background publishes otherwise failed silently an hour after sign-in. */if(M.cloudSessionEngine?.ensureFresh)try{await M.cloudSessionEngine.ensureFresh()}catch{}const c=cfg(),token=auth().access_token;if(!c.supabaseUrl||!c.supabaseAnonKey)throw new Error('Supabase is not configured.');if(!token)throw new Error('Coach sign-in is required before creating swimmer access.');const res=await fetch(`${String(c.supabaseUrl).replace(/\/$/,'')}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:c.supabaseAnonKey,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const raw=await res.text();let data=null;try{data=raw?JSON.parse(raw):null}catch{data=raw}if(!res.ok)throw new Error(data?.message||data?.hint||`Secure access failed (${res.status})`);return data;}
  function safeTraining(a){try{const v=M.swimmerTrainingBG?.viewFor?.(a);if(!v)return{};const pick=w=>w?{confirmedDeliveredMetres:Number(w.confirmedDeliveredMetres)||0,sessions:Number(w.sessions)||0,strokes:w.strokes||{},tags:w.tags||{},zones:w.zones||{}}:{};/* 7 Dec 2026: 'today' is only today's session -- it used to follow whichever session the coach had open (Matthew's portal showed 9 Nov as today) */let nzToday='';try{nzToday=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'})}catch{}const r=v.today&&String(v.today.date||'').slice(0,10)===nzToday?v.today:null;return{today:r?{title:r.title||'',date:r.date||'',delivery:r.delivery||'',deliveredMetres:Number(r.deliveredMetres)||0,prescribedMetres:Number(r.prescribedMetres)||0,strokes:r.strokes||{},tags:r.tags||{},zones:r.zones||{}}:null,week:pick(v.week),month:pick(v.month),upcoming:(v.upcoming||[]).slice(0,6).map(x=>({date:x.date||'',title:x.title||'',prescribedMetres:Number(x.prescribedMetres)||0,zones:x.plannedZones||x.zones||{}}))};}catch{return{}}}
  // safeSession now takes an optional explicit session (falling back to the coach's currently-open one, the
  // original behaviour) -- this is what lets sessionsFor build a real, individually-projected payload for
  // EVERY session on the swimmer's picker, not only whichever one happens to be open on Andy's device when
  // he taps "Generate 15-minute QR". Also fixed `slot` to read the session's real `dayPart` field
  // (identity.slot never existed -- this was always silently blank) since the picker needs to tell same-day
  // AM/PM sessions apart.
  // Real coaching failure this fixes: R.athleteSessionProjection already computes exactly where an individual
  // swimmer's session diverges from the plain squad session -- a squad-layer or fully individual start point
  // (with any join warm-up), an early squad or individual finish, and the full un-truncated squad metres to
  // compare against -- but safeSession discarded all of it, keeping only the already-merged blocks/metres. A
  // swimmer with a genuinely modified session (joined the Development layer late, or the squad session was cut
  // short) saw no indication their view was anything other than the plain squad session, with no way to tell
  // WHY their blocks/metres looked different from a squad-mate's. Publishing p.start/p.finish/the full-squad
  // metres lets the portal show "this is your own version of the squad session, here is what's different".
  // training-history-core.js's recordSession only fills in an endLabel from the ATHLETE's own individual end
  // boundary -- when a session ends early because Andy cut the whole SQUAD session short (session.finish), no
  // human-readable label comes through the projection at all, even though the real line is easy to find via
  // the same architecture engine's own sessionFinishBoundary/boundaryLabel helpers.
  function squadFinishLabel(p,s){if(p.finish?.source!=='squad_finish'||!AR?.sessionFinishBoundary||!AR?.boundaryLabel)return'';try{return text(AR.boundaryLabel(s,AR.sessionFinishBoundary(s)))}catch{return''}}
  // Real coaching failure this fixes: architecture/training-history-core.js's projection() now carries
  // stroke/strokeResolution on each line (the resolved "#1 stroke" and why), but safeSession discarded it like
  // everything else it doesn't explicitly list -- so the swimmer portal had zero visibility into which stroke
  // was resolved for a set, and no way to let a swimmer challenge it. Surfacing it here (stroke defaults to ''
  // when no #1-stroke context applies to that line) is what lets swimmer-portal.js show the pill and challenge it.
  // Real coaching failure this fixes (Andy's own voice-memo spec): "Matthew will be doing his sessions when I'm
  // not thinking about swimming" -- a stroke challenge needs an instant, evidence-checked answer on the
  // swimmer's own device, not only once Andy later opens his feedback inbox. Neither the swimmer portal nor a
  // Supabase RPC has access to M.performanceEngine/M.strokeBalance, so the only safe way to give an instant
  // answer without a second, competing implementation of the evidence logic is to publish the SAME raw evidence
  // engines/swimmer-feedback-cu.js already checks a challenge against (M.strokeBalance.challengeEvidence -- see
  // its own comment for why this is the one shared owner) alongside the session, once, at QR-publish time.
  // supabase/20260910_swimmer_stroke_challenge_rpc.sql's msos_swimmer_submit_stroke_challenge applies the exact
  // same approve rule against this published snapshot. It is a point-in-time snapshot like everything else in
  // this payload (performance events, training accumulation) -- refreshed whenever Andy next issues a QR, not
  // live -- which is an existing, accepted property of this whole portal, not a new one.
  function strokeEvidenceFor(a,session){try{return M.strokeBalance?.challengeEvidence?.(a,M.state,session)||null}catch{return null}}
  // 3 Nov 2026, Andy after looking at Matthew's phone: "the bones of the session are basically right, but it
  // doesn't show any of the detail, how we're doing it, what we're trying to achieve. He's just got distances."
  // The projection carries each swimmer's own work and targets but not the coaching words around it, so the
  // portal payload now also carries, from the same canonical session: the session's purpose (the plan brief:
  // energy system, session focus, technical focus, week focus), each block's own lines ("Purpose: ...", the
  // round headers and notes written between sets), each set's how-to (its cues, #1 Build / rep patterns, zone,
  // rest) and the whole session as Andy wrote it. Lines that name another swimmer are left out, so his own
  // device never shows anyone else's individual instructions.
  function sessionDetail(a,s){
    const own=new Set(text(a.full_name||a.name).toLowerCase().split(/\s+/).filter(Boolean));
    const others=[...new Set((M.state?.athletes||[]).filter(x=>String(x.id)!==String(a.id)).flatMap(x=>{const n=text(x.full_name||x.name).split(/\s+/).filter(Boolean);return[n[0],n.length>1?n.join(' '):''];}).filter(n=>n&&n.length>2&&!own.has(n.toLowerCase())))];
    const re=others.length?new RegExp(`\\b(?:${others.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')})\\b`,'i'):null;
    const clean=v=>{const t=text(v);return t&&!(re&&re.test(t))?t:'';};
    const words=x=>typeof x==='string'?x:text(x?.text||x?.label||x?.raw||'');
    const canon=new Map(),blockNotes=new Map();
    for(const b of s.blocks||[]){blockNotes.set(String(b.id),(b.items||[]).filter(i=>i.kind==='cue'||i.kind==='note'||i.kind==='header').map(i=>clean(i.text||i.raw)).filter(Boolean));for(const i of b.items||[]){canon.set(String(i.id),i);for(const c of i.children||i.items||[])if(c?.id)canon.set(String(c.id),c);}}
    const how=id=>{const ci=canon.get(String(id));if(!ci)return null;
      /* 14 Dec 2026: a rep range reads '#1–4 HBS'; a count reads '4 fr' (it read '#4 fr', like rep 4) */const pattern=[...(ci.pattern||[]).map(x=>x?.from?(Number(x.count)>1?`#${x.from}–${Number(x.from)+Number(x.count)-1} ${words(x)}`:`#${x.from} ${words(x)}`):x?.count?`${x.count} ${words(x)}`:words(x)),...(ci.repPattern||[]).map(words),...(ci.repInstructions||[]).map(words)].map(clean).filter(Boolean);
      const cues=(ci.cues||[]).map(words).map(clean).filter(Boolean);
      const comp=(ci.composition||[]).map(words).map(clean).filter(Boolean);
      const r={zone:text(ci.zone||''),pattern:[...new Set(pattern)],cues:[...new Set(cues)],composition:comp,rest:Number(ci.restSeconds)>0?Number(ci.restSeconds):null,raw:clean(ci.raw||ci.text)};
      return r.zone||r.pattern.length||r.cues.length||r.composition.length||r.rest||r.raw?r:null;};
    let b=null;try{b=M.sessionMethodology?.brief?.(s)||null;}catch{}
    const purpose=b&&b.source!=='none'?{system:text(b.system),sessionFocus:clean(b.sessionFocus),technical:clean(b.technical),weekFocus:clean(b.weekFocus),phase:text(b.phase)}:null;
    let src=text(s.currentSource?.text)?String(s.currentSource.text):'';if(!src){try{src=String(M.session?.serialize?.(s)||'').replace(/\nTOTAL \d+m\s*$/,'');}catch{}}
    const sourceText=src.split(/\r?\n/).filter(l=>!(re&&re.test(l))).join('\n').replace(/\n{3,}/g,'\n\n').trim().slice(0,6000);
    return{how,blockNotes,purpose:purpose&&Object.values(purpose).some(Boolean)?purpose:null,sourceText};
  }
  // 13 Dec 2026 (Andy's holiday PDF for Thomas came out as the squad session on every page, no times or cues): the
  // swimmer's own version is built by safeSessionRaw, which throws its real reason; safeSession keeps returning null
  // for callers that only need yes/no, and safeSessionWhy says why it couldn't be built.
  // 14 Dec 2026: sessions saved before the rep-range rule (parser-semantics rangePatterns) get it here too, on a copy -- the stored
  // session is never changed
  const withRanges=s=>{try{if(!M.parser?.rangePatterns||!(s?.blocks||[]).some(b=>JSON.stringify(b.items||[]).includes('"pattern"')))return s;return M.parser.rangePatterns(structuredClone(s));}catch{return s;}};
  function safeSessionRaw(a,session){const s=withRanges(session||M.currentSession?.());if(!s)throw new Error('no session');if(!M.swimmerTrainingBG?.projectionFor)throw new Error('swimmer training module not loaded');const p=M.swimmerTrainingBG.projectionFor(a,s)||(M.swimmerTrainingBG.projectionError?(()=>{throw new Error(M.swimmerTrainingBG.projectionError(a,s)||'projection empty')})():null);if(!p)throw new Error('projection empty');const evidence=strokeEvidenceFor(a,s);const D=sessionDetail(a,s);/* 11 Dec 2026 (Andy: "I'm not seeing number of rounds"): which repeat group each set sits in */const groupOf=new Map();const walkG=(items,g)=>{for(const it of items||[]){if(it?.kind==='group'){const n=Math.max(1,Number(it.rounds)||1);walkG(it.items||it.children||[],n>1?{id:String(it.id||''),rounds:n,label:text(it.label||it.title||'')}:g);}else if(it?.id&&g)groupOf.set(String(it.id),g);}};for(const b of s.blocks||[])walkG(b.items,null);const target=t=>t?{status:t.status||'',seconds:Number.isFinite(Number(t.seconds))?Number(t.seconds):null,sendOff:Number.isFinite(Number(t.sendOff))?Number(t.sendOff):null,hr:t.hr||null,sr:t.sr||null,kind:t.kind||null,zone:t.zone||null,stroke:t.stroke||null,message:t.message||'',rows:Array.isArray(t.rows)?t.rows.slice(0,16).map(r=>({rep:r.rep,zone:r.zone||'',seconds:Number.isFinite(Number(r.seconds))?Number(r.seconds):null,sendOff:Number.isFinite(Number(r.sendOff))?Number(r.sendOff):null,hr:r.hr||null,sr:r.sr||null,stroke:r.stroke||null,status:r.status||''})):[]}:null;return{id:String(s.id),date:s.identity?.date||p.date||'',slot:s.identity?.dayPart||'',squad:p.squad||a.squad||'',course:p.course||s.identity?.course||'',title:p.title||s.title||`${s.identity?.dayPart||''} ${a.squad||''}`.trim(),metres:Number(p.metres?.recorded||p.metres?.current||p.metres?.prescribed||0),delivery:p.delivery||'',zones:p.zones||{},strokes:p.strokes||{},tags:p.tags||{},finished:!!s.finish,purpose:D.purpose,sourceText:D.sourceText,modification:{startSource:p.start?.source||'session_start',startLabel:p.start?.label||'',joinWorkMetres:Number(p.start?.joinWork?.metres)||0,joinWorkNote:text(p.start?.joinWork?.text||p.start?.joinWork?.note||''),finishSource:p.finish?.source||'planned',finishLabel:p.finish?.label||squadFinishLabel(p,s),fullSquadMetres:Number(p.metres?.fullSquadSource)||0},blocks:(p.blocks||[]).map(b=>({id:String(b.id||''),label:b.label||b.title||'Block',metres:Number(b.metres)||0,notes:D.blockNotes.get(String(b.id||''))||[],items:(b.items||[]).map(i=>({id:String(i.id||i.canonicalItemId||''),label:i.label||i.text||'Set',metres:Number(i.metres)||0,group:groupOf.get(String(i.canonicalItemId||i.id||''))||null,how:D.how(i.canonicalItemId||i.id),tags:i.tags||[],target:target(i.target),observations:i.performanceSummary||null,stroke:text(i.stroke||''),strokeResolution:i.strokeResolution?{kind:text(i.strokeResolution.kind||''),source:text(i.strokeResolution.source||''),stroke:text(i.strokeResolution.stroke||'')}:null,strokeEvidence:i.stroke&&evidence?.hasEvidence?evidence:null}))}))};}
  function safeSession(a,session){try{return safeSessionRaw(a,session);}catch{return null;}}
  function safeSessionWhy(a,session){try{safeSessionRaw(a,session);return'';}catch(e){return `${e?.message||e}${String(e?.stack||'').split('\n').slice(1,3).map(l=>' @'+l.trim().replace(/^at\s+/,'').replace(/https?:\/\/[^ )]*\//g,'')).join('')}`.slice(0,400);}}
  // The calendar-driven session picker: every session from Andy's own calendar within a sensible window that
  // actually applies to this athlete's squad(s), each individually projected (their own targets/send-offs and
  // squad-vs-individual modifications) exactly like the single "current session" view always was.
  function sessionsFor(a){const candidates=M.swimmerTrainingBG?.candidateSessionsFor?.(a)||[];const out=[],put=cuePlacer(a);for(const s of candidates){const built=safeSession(a,s);if(built)out.push(withCues(put,built));}return out;}
  // 10 Dec 2026 (Andy: Christmas break, "sessions all loaded in, ready to go" for swimmers on the app). Every
  // background publish (deferred full payload, session-save auto-publish, holiday publish) sends every session
  // written for the swimmer's squad from two days ago to six weeks ahead, counted from the real NZ date, so a
  // break written in advance is all on the swimmer's phone. One session per turn, with a yield in between, so a
  // long list can never become one long freeze (the 21 Sept squad-add freeze shape). Generate's own fast path
  // (corePayloadFor) keeps the short list; the full publish straight after it carries the rest.
  const PUBLISH_AHEAD=Object.freeze({pastDays:2,futureDays:42,limit:40});
  const nzTodayIso=()=>{try{return new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'})}catch{return new Date().toISOString().slice(0,10)}};
  async function sessionsForAsync(a){const candidates=M.swimmerTrainingBG?.candidateSessionsFor?.(a,{...PUBLISH_AHEAD,today:nzTodayIso()})||[];const out=[],put=cuePlacer(a);for(const s of candidates){await yieldToMainThread();const built=safeSession(a,s);if(built)out.push(withCues(put,built));}return out;}
  async function sessionsPartForAsync(a,step){step('sessions');const sessions=await sessionsForAsync(a),currentId=String(M.currentSession?.()?.id||''),session=sessions.find(s=>s.id===currentId)||safeSession(a);return{session,sessions};}
  const mapStep=s=>s?{label:text(s.displayLabel||s.label||'Milestone'),kind:text(s.kind||''),seconds:Number(s.seconds),gapSeconds:s.gapSeconds==null?null:Number(s.gapSeconds),gapPercentage:s.gapPercentage==null?null:Number(s.gapPercentage),achieved:!!s.achieved,via:s.via||'',needsSwim:!!s.needsSwim,targetSeason:Number.isFinite(Number(s.targetSeason))?Number(s.targetSeason):null,sourceSeason:Number.isFinite(Number(s.sourceSeason))?Number(s.sourceSeason):null,planningProxy:!!s.planningProxy,targetDate:s.targetDate||'',ageAtTarget:Number.isFinite(Number(s.ageAtTarget))?Number(s.ageAtTarget):null,course:s.course||'',officialCourse:s.officialCourse||'',sourceStatus:s.sourceStatus||''}:null;
  function safePerformance(a){const c=text(M.state?.settings?.pathwayCourse||M.currentSession?.()?.identity?.course||'SCM').toUpperCase()||'SCM';let path=null;try{path=M.performanceEngine?.pathwaysForAthlete?.(a,{course:c,both:true})||null}catch{}if(path?.events?.length){const events=path.events.map(e=>{const scm=(e.ladder?.tracks?.SCM||[]).map(mapStep).filter(Boolean),lcm=(e.ladder?.tracks?.LCM||[]).map(mapStep).filter(Boolean),main=c==='LCM'?lcm:scm,next=e.ladder?.next?mapStep(e.ladder.next):(main.find(s=>!s.achieved)||null),raw=e.raw||e.pbRow||e.pb||{};return{key:`${String(e.course||c).toUpperCase()}|${Number(e.distance)}|${text(e.stroke)}`,course:e.course||c,distance:Number(e.distance),stroke:e.stroke,seconds:Number(e.seconds),points:Number.isFinite(Number(e.points))?Number(e.points):null,pointSystem:e.pointSystem||'',rank:e.rank||null,next,/* 18 Dec 2026: both best times, the next step on each course, and how they compare */bests:{SCM:Number(e.bests?.SCM)||null,LCM:Number(e.bests?.LCM)||null},nextBy:{SCM:mapStep(e.ladder?.nextBy?.SCM),LCM:mapStep(e.ladder?.nextBy?.LCM)},compare:M.performanceEngine?.compareCourses?.(e)||null,pathway:{SCM:scm,LCM:lcm},race:{date:raw.result_date||raw.date||'',meet:raw.meet_name||raw.meet||'',splits:raw.splits||raw.split_times||raw.splitTimes||raw.laps||raw.intermediates||null}};});/* 7 Dec 2026: opportunities are the event keys only, closest first -- they were full copies of every event (pathways and all), doubling Matthew's portal to 1.1 MB; the portal reads events */const opportunities=events.filter(e=>e.next&&!e.next.achieved).slice().sort((a,b)=>Number(a.next.gapPercentage||Infinity)-Number(b.next.gapPercentage||Infinity)||Number(b.points||0)-Number(a.points||0)).map(e=>e.key);return{course:c,events,opportunities,hasDualCoursePathway:true};}const fallback=M.swimmerPerformanceBM?.modelFor?.(a,c);const events=(fallback?.events||[]).map(e=>({key:e.key,course:e.course,distance:e.distance,stroke:e.stroke,seconds:Number(e.pbSeconds),points:Number.isFinite(Number(e.points))?Number(e.points):null,pointSystem:e.pointSystem||'',rank:e.rank||null,next:mapStep(e.next),pathway:{SCM:[],LCM:[]},race:{date:e.pbRow?.result_date||'',meet:e.pbRow?.meet_name||'',splits:e.pbRow?.splits||null}}));return{course:c,events,opportunities:events.filter(e=>e.next&&!e.next.achieved)};}
  function safeTests(a){const rows=[];if(E)for(const st of ['Freestyle','Backstroke','Breaststroke','Butterfly','IM'])for(const r of E.t400Rows?.(a,M.state,st)||[])rows.push({type:'T400',label:`${st} T400`,seconds:Number(E.seconds(r)),date:r.result_date||r.date||r.result_period||'',course:E.course(r)||'SCM'});const ids=new Set(rows.map(x=>`${Number(x.seconds).toFixed(2)}|${String(x.date).slice(0,10)}`));for(const r of M.state.trainingTestResults||[]){if(String(r.athlete_id||r.athleteId||'')!==String(a.id))continue;const sec=Number(E?.seconds?.(r)||r.result_seconds);if(!Number.isFinite(sec)||sec<=0)continue;const label=text(r.test_name||r.name||r.source_label||'Test'),k=`${sec.toFixed(2)}|${String(r.result_date||r.date||'').slice(0,10)}`;if(ids.has(k))continue;ids.add(k);/* 7 Dec 2026: the same test is the same swim whatever file it came from (each T400 showed twice, once as "400 TT.pdf") */rows.push({type:'test',label,seconds:sec,date:r.result_date||r.date||r.result_period||'',course:E?.course?.(r)||r.pool_course||r.course||''});}return rows.sort((x,y)=>String(y.date).localeCompare(String(x.date))).slice(0,30);}
  // 7 Dec 2026 -- the Racing tab (Andy: "show me someone that has race info"; the tab only listed meet entries).
// races.notes: the coach's meet race records for this swimmer, newest first -- event, time, splits and stroke rate
// always (measured); the summary, pacing, what was seen and what to work on only when the note is shared with the
// swimmer (shared is the default since 7 Dec; "Keep coach-only" excludes one). races.results: official and coach
// results from the last 26 weeks, one per event per day, PBs marked (raceElements.recentRaces).
function safeRaces(a){const plainRate=v=>{const t=text(v),n=(t.match(/\d{2}(?:\.\d)?/g)||[]).map(Number);if(n.length<=4)return t;return n[0]===n[n.length-1]?`${n[0]}`:`${n[0]} → ${n[n.length-1]}`;};const R=M.raceElements,out={notes:[],results:[]};if(!R)return out;const id=String(a.id);
  for(const c of M.state.captures||[]){const who=[...(c?.athlete_ids||[]),c?.athlete_id].filter(Boolean).map(String);if(!who.includes(id))continue;
    let m=null;try{m=R.meetMeta?.(c)}catch{}if(!m)continue;const shared=['shared','swimmer'].includes(String(c.audience||''));const rep=m.race_report||{},sum0=m.race_summary||{},sum=sum0.swimmer?{...sum0,...sum0.swimmer}:sum0;/* 7 Dec 2026: the swimmer reads the positive rewording when there is one */
    const rows=(rep.rows||[]).filter(r=>Number(r.split)>0).map(r=>({at:Number(r.at)||null,split:Number(r.split),calc:!!r.calc}));
    /* 17 Dec 2026: 450m of splits is not an 800 time, and a first 50 slower than the rest of the race is a misheard number */const D=Number(m.distance)||0,last=(rep.rows||[]).filter(r=>Number(r.split)>0).at(-1),whole=!!last&&(!D||Number(last.at)===D);
    const said=Number(rep.final)||(whole&&rows.length===1?rows[0].split:0)||(whole?Number(last.total)||0:0);const odd=rows.length>2&&rows[0].split>1.25*[...rows.slice(1)].sort((x,y)=>x.split-y.split)[Math.floor((rows.length-1)/2)].split;
    const tx=v=>(Array.isArray(v)?v:[]).map(x=>text(x)).filter(Boolean).slice(0,6);
    out.notes.push({id:c.id,event:[m.distance,m.stroke].filter(Boolean).join(' ')||text(m.event),meet:text(m.meet).replace(/^\d{4}\s+/,''),date:String(c.created_at||'').slice(0,10),at:String(c.created_at||''),heat:m.heat||null,lane:m.lane||null,
      seconds:Number(m.official_result_seconds)||(odd?0:said)||null,official:!!Number(m.official_result_seconds),place:m.official_place||null,splits:odd?[]:rows,rate:plainRate(m.stroke_rate),
      summary:shared?text(sum.summary):'',pacing:shared&&!odd?text(sum.pacing):'',seen:shared?tx(sum.technique):[],focus:shared?tx(sum.focus):[],shared});}
  out.notes.sort((x,y)=>y.at.localeCompare(x.at));
  /* one card per race: several recordings of the same heat show once, the one with the most in it; an empty one isn't shown */
  {const score=n=>(n.summary?4:0)+n.focus.length+n.seen.length+(n.official?3:0)+(n.splits.length?1:0)+(n.seconds?1:0),by=new Map();for(const n of out.notes){if(!score(n))continue;const k=[n.event,n.meet,n.heat||n.date,n.lane||''].join('|'),p=by.get(k);if(!p)by.set(k,n);else{const[x,y]=score(n)>score(p)?[n,p]:[p,n];if(!x.splits.length)x.splits=y.splits;if(!x.seconds){x.seconds=y.seconds;x.official=y.official;}if(!x.rate)x.rate=y.rate;by.set(k,x);}}out.notes=[...by.values()];}
  out.notes=out.notes.slice(0,12);
  /* 1 Jan 2027: times and splits come from the one record of that race (raceElements.raceRecords) -- the official time, and the
     fullest recording's splits. Written pacing that described a shorter or mislabelled set of splits is left out. */
  try{const recs=R.raceRecords?.(a,{state:M.state})||[];for(const n of out.notes){const r=recs.find(x=>x.ids.includes(n.id));if(!r)continue;
    if(r.official){n.seconds=r.official;n.official=true;n.date=r.date;}if(r.rows.length>1){if(r.splitsFrom!==n.id||r.rows[0].covers>50)n.pacing='';n.splits=R.raceSplits(r).rows.map(x=>({at:x.at,split:x.split,calc:x.calc}));}n.summary=text(M.raceReport?.tidyTimes?.(n.summary)??n.summary);n.pacing=text(M.raceReport?.tidyTimes?.(n.pacing)??n.pacing);}}catch{}
  /* 9 Dec 2026: which training served each goal lately */try{out.goalLinks=M.goalLinks?.forSwimmer?.(a,M.state)||null;}catch{}/* 7 Dec 2026: the swimmer's latest meet report, there as soon as results arrive (the payload republishes when results change) */try{out.meetReport=M.meetReport?.forSwimmer?.(a,M.state)||null;}catch{out.meetReport=null;}
  try{out.results=(R.recentRaces?.(a,{weeks:26,state:M.state})||[]).slice(0,20).map(r=>({event:`${r.distance} ${r.stroke}`,course:r.course||'',seconds:Number(r.seconds),meet:text(r.meet),date:r.date||'',best:r.change!=null&&r.change<0,change:r.change}));}catch{}
  return out;}
function safeMeet(a){return(M.state.meetEntries||[]).filter(x=>String(x.athlete_id||x.athleteId||'')===String(a.id)).slice(-20).map(x=>({event:x.event_name||x.event||`${x.distance||''} ${x.stroke||''}`,meet:x.meet_name||x.meet||'',date:x.meet_date||x.date||'',seed_seconds:Number(x.seed_seconds||x.seedTimeSeconds)||null,status:x.status||''}));}
  // 19 Sept 2026: Matthew Robertson's QR-generate flow froze again ("Checking swimmer evidence... (5/5 ·
  // training_test_types) (0s)", never advancing) -- confirmed via live Supabase edge logs that every
  // evidence network call had already completed fine seconds earlier and nothing further ever reached the
  // network, so the freeze is client-side, inside this synchronous payload build (or the readinessFor/
  // buildModel work just before it) with no breadcrumb of its own. payloadFor previously ran all of
  // sessions/performance/training/tests/meet as one unbroken synchronous block, so however long it actually
  // takes, the modal (and the localStorage breadcrumb) kept showing whichever evidence-job note fired last --
  // indistinguishable from a true hang. onStep (optional) now fires between each sub-step so the next
  // occurrence's breadcrumb names the specific one still running, the same diagnostic-first approach that
  // found the real pathway_standards staleness bug on the 18th.
  function athleteShapeFor(a){return{id:String(a.id),full_name:a.full_name||'',call_names:globalThis.MSOSEngines?.Evidence?.callNames?.(a,M.state)||[],preferred_name:a.preferred_name||a.nickname||'',squad:a.squad||'',date_of_birth:a.date_of_birth||'',current_s_class:a.current_s_class||'',current_sb_class:a.current_sb_class||'',current_sm_class:a.current_sm_class||''};}
  function sessionsPartFor(a,step){step('sessions');const sessions=sessionsFor(a),currentId=String(M.currentSession?.()?.id||''),session=sessions.find(s=>s.id===currentId)||safeSession(a);return{session,sessions};}
  function payloadFor(a,onStep){
    const step=name=>{try{onStep?.(name)}catch{}};
    const{session,sessions}=sessionsPartFor(a,step);
    step('performance');const performance=safePerformance(a);
    step('training');const training=safeTraining(a);
    step('tests');const tests=safeTests(a);
    step('meet');const meet=safeMeet(a);const races=safeRaces(a);
    step('shared_evidence');const sharedEvidence=evidenceRows(a);
    // 7 Dec 2026: last week's and last month's development report (engines/swimmer-report.js; measured numbers, plus the
    // coach's notes only where shared with the swimmer).
    step('reports');const reports=M.swimmerReport?.forSwimmer?.(a,M.state)||null;
    return{schema:'msos-swimmer-portal-v6',publishedAt:new Date().toISOString(),athlete:athleteShapeFor(a),session,sessions,performance,training,tests,meet,races:typeof races!=='undefined'?races:safeRaces(a),sharedEvidence,reports,story:M.swimmerStory?.forPayload?.(a)||undefined};
  }
  // Real coaching failure this fixes (Andy, live, 20 Sept 2026: "we need to get them to be able to see all
  // of the information I have for them" -- the full performance/training/test/meet history, disabled the
  // same night it shipped after payloadFor() locked William Callow's phone solid for Matthew Robertson's
  // attempt right after). The disabled block's own comment named the real reason: deferring payloadFor()'s
  // START via setTimeout does nothing to stop it hogging the one JS thread for however long it takes once it
  // actually starts, because it computed performance/training/tests/meet/shared_evidence as one unbroken
  // synchronous span with no chance for the browser to process a single tap or paint a single frame in
  // between. That block was disabled rather than fixed because the leading suspect (safePerformance ->
  // buildAthletePathways in performance-pathway-ck.js) was never proven safe against Andy's real data volume.
  //
  // Since then: (1) buildAthletePathways() was directly profiled (not guessed) against a synthetic table
  // sized to Andy's own real ~4,400-row pathway_standards figure -- confirmed a genuine O(events x standards)
  // inefficiency (it rescanned the entire table from scratch for every ranked event) and fixed it into
  // O(standards + events) by indexing the table once per athlete instead -- a measured ~2.3x speedup at
  // realistic event counts, verified against the real pre-fix file, not just the new one in isolation. (2)
  // Independently of whether that was ever the WHOLE cause, payloadForAsync below removes the actual
  // structural flaw the disabled comment identified: it is a real async generator over the same five stages
  // (sessions/performance/training/tests/meet/shared_evidence, each computed by the exact same unchanged
  // safeX() functions as payloadFor above -- same logic, same output shape, nothing recomputed differently),
  // yielding back to the browser's event loop between every single stage via a real setTimeout(0) tick. This
  // does not make any one stage compute faster on its own (the indexing fix above is what does that) -- what
  // it guarantees is that the browser gets a genuine scheduling opportunity, to process a queued tap or paint
  // a frame, at every stage boundary, so a single unexpectedly slow stage can no longer compound with every
  // other stage into one unbroken multi-second block. A hard wall-clock ceiling (ENRICHMENT_BUDGET_MS) is
  // also checked before each stage starts: if the stages already run have together exceeded it, every
  // remaining stage is skipped for this pass (recorded as enrichmentTruncatedAt on the breadcrumb) rather than
  // adding more synchronous work on top of an already-slow run -- the swimmer still gets whatever finished
  // sections say, and the very next Generate (or the next auto-publish on session save) gets a fresh attempt.
  const ENRICHMENT_BUDGET_MS=4000;
  X.ENRICHMENT_BUDGET_MS=ENRICHMENT_BUDGET_MS;
  const yieldToMainThread=()=>new Promise(resolve=>setTimeout(resolve,0));
  async function payloadForAsync(a,onStep,budgetMs=ENRICHMENT_BUDGET_MS){
    const step=name=>{try{onStep?.(name)}catch{}};
    const t0=Date.now();
    const{session,sessions}=await sessionsPartForAsync(a,step);
    const out={schema:'msos-swimmer-portal-v6',publishedAt:new Date().toISOString(),athlete:athleteShapeFor(a),session,sessions,performance:{course:'SCM',events:[],opportunities:[]},training:{},tests:[],meet:[],sharedEvidence:[]};
    const stages=[
      ['performance',()=>{out.performance=safePerformance(a);}],
      ['training',()=>{out.training=safeTraining(a);}],
      ['tests',()=>{out.tests=safeTests(a);}],
      ['meet',()=>{out.meet=safeMeet(a);out.races=safeRaces(a);}],
      ['shared_evidence',()=>{out.sharedEvidence=evidenceRows(a);}],
      ['story',()=>{const st=M.swimmerStory?.forPayload?.(a);if(st)out.story=st;}],
    ];
    let truncatedAt='';
    const timing=X.lastBuild={athlete:a?.id||'',at:Date.now(),stages:[['sessions',Date.now()-t0]]};/* 22 Nov 2026: the freeze recorder reads this, so a slow stage on the phone is named */
    for(const[name,run]of stages){
      if(Date.now()-t0>budgetMs){truncatedAt=name;break;}
      step(name);
      const s0=Date.now();try{run();}catch{}timing.stages.push([name,Date.now()-s0]);timing.at=Date.now();
      await yieldToMainThread();
    }
    return{payload:out,truncatedAt};
  }
  // 20 Sept 2026 (Andy, live: "Come on Claude this is enough, can you sort it out or do we need to find an
  // easier way to give swimmers access" -- after the SAME night's national-benchmark fix and training-view
  // fix each independently unblocked one freeze only to reach a NEW one, this time on the 'performance' step
  // for William Callow, tickSeconds stuck at 0 with wakeLockHeld:true again): two genuinely different
  // unbounded-computation bugs in ONE evening, in the SAME payloadFor() pipeline, is a pattern, not a
  // coincidence -- this pipeline had apparently never run end-to-end against Andy's real production data
  // volume before tonight, and there is no way to prove from here that 'performance' (or 'training'/'tests'/
  // 'meet', still untouched) is the last one hiding a similar issue. Rather than keep finding these one at a
  // time under time pressure, this stops computing ANY of the rich analytical sections (performance ladders,
  // training accumulation, test history, meet history) in Generate's own critical path at all. corePayloadFor
  // below builds ONLY identity + session + squad sessions -- exactly what Andy asked for tonight ("I just
  // want to give them access to their info and their squads sessions") -- all of which was already fast and
  // bounded (sessionsPartFor/candidateSessionsFor, at most 8 sessions). Access publishes from this minimal
  // payload immediately; the FULL payload (built by the unchanged payloadFor above) is computed and
  // re-published afterward, deferred one tick so it can never delay the QR/status the coach is waiting on.
  // msos_publish_swimmer_payload is a plain upsert keyed by athlete_id (supabase/20260824_secure_swimmer_
  // portal.sql: `on conflict(athlete_id) do update ...`), so this second publish safely updates the SAME
  // record in place -- no new invite or device pairing needed, and the swimmer's next portal open (or a
  // manual refresh) picks up the fuller payload automatically. swimmer-portal.js already renders every one
  // of these sections gracefully when empty (performance: "0 events"/"Tap for pathway"; training: "0m ·
  // 0 sessions"; tests/meet: "No ... loaded yet.") -- confirmed by reading its own rendering code, not
  // assumed -- so a swimmer opening the link in the first few seconds sees a working portal with their
  // session, just without the extra analysis until it lands moments later.
  function corePayloadFor(a,onStep){
    const step=name=>{try{onStep?.(name)}catch{}};
    const{session,sessions}=sessionsPartFor(a,step);
    const course=text(M.state?.settings?.pathwayCourse||M.currentSession?.()?.identity?.course||'SCM').toUpperCase()||'SCM';
    return{schema:'msos-swimmer-portal-v6',publishedAt:new Date().toISOString(),athlete:athleteShapeFor(a),session,sessions,performance:{course,events:[],opportunities:[]},training:{},tests:[],meet:[],sharedEvidence:[]};
  }
  async function sessionActionsFor(a,sessionId=''){try{return await rpc('msos_owner_swimmer_session_actions',{p_athlete_id:String(a?.id||''),p_session_id:sessionId||null})}catch{return[]}}
  async function verifySessionInteractionLayer(a,sessionId){try{await rpc('msos_owner_swimmer_session_actions',{p_athlete_id:String(a?.id||''),p_session_id:String(sessionId||'')});return true;}catch(err){throw new Error(`Swimmer access held: session Challenge / Edit / Finish logging is not ready. ${err?.message||err}`);}}
  async function acknowledgeSessionAction(id){return rpc('msos_ack_swimmer_session_action',{p_action_id:id});}
  // 20 Sept 2026 (Andy, live, THREE separate genuine "QR renderer could not load" failures tonight against
  // a third-party CDN, THEN a FOURTH failure -- "QR renderer is missing from this build" -- immediately after
  // that CDN dependency was replaced with a second same-origin file, engines/qrcode-local.js, loaded via its
  // own <script> tag): the most likely explanation for the fourth failure is that a brand-new file is exactly
  // the one kind of change a manual deploy step can miss, when every other fix tonight only ever touched
  // files that already existed on the live site and updated correctly every single time. Rather than ask
  // Andy to go debug his deploy pipeline, this removes that risk category entirely: the QR encoder now lives
  // INLINE, right here, in the one file that has proven itself reliable all night. There is no second file,
  // no separate <script> tag, no window global to be missing, and no precache entry that could be left out --
  // qrEncode()/drawQr() below are just ordinary functions in this module, exactly like everything else in it.
  // If swimmer-invite-bn.js itself loaded (and it always has, every time, tonight), the QR renderer is there.
  //
  // qrEncode() is a from-scratch, dependency-free implementation of the QR Code encoding algorithm
  // (ISO/IEC 18004): mode selection (byte mode only -- this app's inputs are invite URLs, and byte mode is
  // the safe general-purpose choice), automatic version selection, Reed-Solomon error correction, full
  // module placement (finder/timing/alignment patterns, format+version info), and all 8 standard mask
  // patterns scored so the best one is chosen. Validated before shipping with an independent decoder
  // (OpenCV's QRCodeDetector, a different codebase from this encoder) round-tripping realistic invite URLs
  // -- including the exact 64-hex-char token shape msos_create_swimmer_invite produces -- at error-correction
  // level M, plus a from-scratch Reed-Solomon-syndrome re-check across every QR version and EC level.
  const QR_LEVEL_M=0; // matches the numeric value the old qrcodejs-style CorrectLevel.M used
  const QR_GF_EXP=new Array(256),QR_GF_LOG=new Array(256);
  (function initQrGaloisField(){let x=1;for(let i=0;i<255;i++){QR_GF_EXP[i]=x;QR_GF_LOG[x]=i;x<<=1;if(x&0x100)x^=0x11D;}})();
  function qrGfMul(a,b){if(a===0||b===0)return 0;return QR_GF_EXP[(QR_GF_LOG[a]+QR_GF_LOG[b])%255];}
  function qrPolyMultiply(p1,p2){const result=new Array(p1.length+p2.length-1).fill(0);for(let i=0;i<p1.length;i++){if(p1[i]===0)continue;for(let j=0;j<p2.length;j++)result[i+j]^=qrGfMul(p1[i],p2[j]);}return result;}
  function qrGeneratorPoly(degree){let poly=[1];for(let i=0;i<degree;i++)poly=qrPolyMultiply(poly,[1,QR_GF_EXP[i]]);return poly;}
  function qrRsEncode(dataCodewords,ecCount){const generator=qrGeneratorPoly(ecCount);const result=dataCodewords.concat(new Array(ecCount).fill(0));for(let i=0;i<dataCodewords.length;i++){const coef=result[i];if(coef!==0)for(let j=0;j<generator.length;j++)result[i+j]^=qrGfMul(generator[j],coef);}return result.slice(dataCodewords.length);}
  const QR_RS_BLOCK_TABLE=[
    [[1,26,19],[1,26,16],[1,26,13],[1,26,9]],[[1,44,34],[1,44,28],[1,44,22],[1,44,16]],[[1,70,55],[1,70,44],[2,35,17],[2,35,13]],
    [[1,100,80],[2,50,32],[2,50,24],[4,25,9]],[[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12]],[[2,86,68],[4,43,27],[4,43,19],[4,43,15]],
    [[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14]],[[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15]],
    [[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13]],[[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16]],
    [[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13]],[[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15]],
    [[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12]],[[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13]],
    [[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13]],[[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16]],
    [[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15]],[[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15]],
    [[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14]],[[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16]],
    [[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17]],[[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13]],
    [[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16]],[[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17]],
    [[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16]],[[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17]],
    [[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16]],[[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16]],
    [[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16]],[[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16]],
    [[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16]],[[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16]],
    [[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16]],[[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17]],
    [[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16]],[[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16]],
    [[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16]],[[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16]],
    [[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16]],[[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]]
  ];
  function qrGetRSBlocks(version,levelIndex){const rows=QR_RS_BLOCK_TABLE[version-1][levelIndex];const blocks=[];const groups=rows.length/3;for(let g2=0;g2<groups;g2++){const n=rows[g2*3],total=rows[g2*3+1],data=rows[g2*3+2];for(let k=0;k<n;k++)blocks.push({totalCount:total,dataCount:data});}return blocks;}
  function qrTotalDataCodewords(version,levelIndex){return qrGetRSBlocks(version,levelIndex).reduce((s,b)=>s+b.dataCount,0);}
  const QR_LEVEL_VALUE_TO_INDEX={0:1,1:0,2:3,3:2}; // CorrectLevel value (L=1,M=0,Q=3,H=2) -> RS table index
  function qrCharCountBits(version){return version<=9?8:16;}
  function qrUtf8Encode(str){const bytes=[];for(let i=0;i<str.length;i++){let code=str.codePointAt(i);if(code>0xFFFF)i++;if(code<0x80)bytes.push(code);else if(code<0x800)bytes.push(0xC0|(code>>6),0x80|(code&0x3F));else if(code<0x10000)bytes.push(0xE0|(code>>12),0x80|((code>>6)&0x3F),0x80|(code&0x3F));else bytes.push(0xF0|(code>>18),0x80|((code>>12)&0x3F),0x80|((code>>6)&0x3F),0x80|(code&0x3F));}return bytes;}
  function QrBitBuffer(){this.buffer=[];this.length=0;}
  QrBitBuffer.prototype.putBit=function(bit){const idx=Math.floor(this.length/8);if(this.buffer.length<=idx)this.buffer.push(0);if(bit)this.buffer[idx]|=(0x80>>>(this.length%8));this.length++;};
  QrBitBuffer.prototype.put=function(num,length){for(let i=length-1;i>=0;i--)this.putBit(((num>>>i)&1)===1);};
  function qrChooseVersion(byteLength,levelIndex){for(let v=1;v<=40;v++){const capacityBits=qrTotalDataCodewords(v,levelIndex)*8;const neededBits=4+qrCharCountBits(v)+8*byteLength;if(neededBits<=capacityBits)return v;}return -1;}
  function qrAlignmentPositions(version){if(version===1)return[];const numAlign=Math.floor(version/7)+2;const size=version*4+17;let step;if(version===32)step=26;else step=Math.floor((version*4+numAlign*2+1)/(numAlign*2-2))*2;const result=new Array(numAlign);result[0]=6;let pos=size-7;for(let i=numAlign-1;i>=1;i--){result[i]=pos;pos-=step;}return result;}
  const QR_G15=0x537,QR_G15_MASK=0x5412,QR_G18=0x1F25;
  function qrBitLength(x){let l=0;while(x!==0){x>>>=1;l++;}return l;}
  function qrComputeFormatBits(levelIndex,maskPattern){const FORMAT_LEVEL_BITS=[1,0,3,2];const data=(FORMAT_LEVEL_BITS[levelIndex]<<3)|maskPattern;let d=data<<10;while(qrBitLength(d)-qrBitLength(QR_G15)>=0)d^=(QR_G15<<(qrBitLength(d)-qrBitLength(QR_G15)));return((data<<10)|d)^QR_G15_MASK;}
  function qrComputeVersionBits(version){let d=version<<12;while(qrBitLength(d)-qrBitLength(QR_G18)>=0)d^=(QR_G18<<(qrBitLength(d)-qrBitLength(QR_G18)));return(version<<12)|d;}
  function qrPlaceFinder(dark,reserved,size,row0,col0){for(let r=-1;r<=7;r++){if(row0+r<=-1||size<=row0+r)continue;for(let c=-1;c<=7;c++){if(col0+c<=-1||size<=col0+c)continue;const isDarkModule=(r>=0&&r<=6&&(c===0||c===6))||(c>=0&&c<=6&&(r===0||r===6))||(r>=2&&r<=4&&c>=2&&c<=4);dark[row0+r][col0+c]=isDarkModule;reserved[row0+r][col0+c]=true;}}}
  function qrPlaceAlignment(dark,reserved,size,row0,col0){for(let r=-2;r<=2;r++)for(let c=-2;c<=2;c++){const rr=row0+r,cc=col0+c;if(rr<0||rr>=size||cc<0||cc>=size)continue;dark[rr][cc]=(Math.abs(r)===2||Math.abs(c)===2||(r===0&&c===0));reserved[rr][cc]=true;}}
  function qrReserveFormatInfo(reserved,size){for(let i=0;i<15;i++){const r=i<6?i:(i<8?i+1:size-15+i);reserved[r][8]=true;const c=i<8?size-1-i:(i<9?15-i:14-i);reserved[8][c]=true;}}
  function qrWriteFormatInfo(dark,size,bits){for(let i=0;i<15;i++){const bit=((bits>>i)&1)===1;const r=i<6?i:(i<8?i+1:size-15+i);dark[r][8]=bit;const c=i<8?size-1-i:(i<9?15-i:14-i);dark[8][c]=bit;}}
  function qrReserveVersionInfo(reserved,size){for(let i=0;i<18;i++){const r1=Math.floor(i/3),c1=(i%3)+size-11;reserved[r1][c1]=true;const r2=(i%3)+size-11,c2=Math.floor(i/3);reserved[r2][c2]=true;}}
  function qrWriteVersionInfo(dark,size,bits){for(let i=0;i<18;i++){const bit=((bits>>i)&1)===1;const r1=Math.floor(i/3),c1=(i%3)+size-11;dark[r1][c1]=bit;const r2=(i%3)+size-11,c2=Math.floor(i/3);dark[r2][c2]=bit;}}
  function qrBuildSkeleton(version){const size=version*4+17;const dark=[],reserved=[];for(let i=0;i<size;i++){dark.push(new Array(size).fill(false));reserved.push(new Array(size).fill(false));}
    qrPlaceFinder(dark,reserved,size,0,0);qrPlaceFinder(dark,reserved,size,0,size-7);qrPlaceFinder(dark,reserved,size,size-7,0);
    for(let i=8;i<=size-9;i++){if(!reserved[i][6]){dark[i][6]=(i%2===0);reserved[i][6]=true;}if(!reserved[6][i]){dark[6][i]=(i%2===0);reserved[6][i]=true;}}
    const positions=qrAlignmentPositions(version);
    if(positions.length>0){const first=positions[0],last=positions[positions.length-1];for(let pi=0;pi<positions.length;pi++)for(let pj=0;pj<positions.length;pj++){const r=positions[pi],c=positions[pj];if((r===first&&c===first)||(r===first&&c===last)||(r===last&&c===first))continue;qrPlaceAlignment(dark,reserved,size,r,c);}}
    dark[size-8][8]=true;reserved[size-8][8]=true;
    qrReserveFormatInfo(reserved,size);
    if(version>=7)qrReserveVersionInfo(reserved,size);
    return{size,dark,reserved};
  }
  function qrPlaceData(dark,reserved,size,codewords,maskFn){let inc=-1,row=size-1,bitIndex=7,byteIndex=0;
    for(let col=size-1;col>0;col-=2){if(col===6)col--;
      for(;;){for(let cc=0;cc<2;cc++){const c=col-cc;if(!reserved[row][c]){let bit=false;if(byteIndex<codewords.length)bit=((codewords[byteIndex]>>>bitIndex)&1)===1;if(maskFn(row,c))bit=!bit;dark[row][c]=bit;bitIndex--;if(bitIndex===-1){byteIndex++;bitIndex=7;}}}
        row+=inc;if(row<0||row>=size){row-=inc;inc=-inc;break;}}}}
  const QR_MASK_FUNCS=[
    (r,c)=>(r+c)%2===0,(r,c)=>r%2===0,(r,c)=>c%3===0,(r,c)=>(r+c)%3===0,
    (r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2===0,(r,c)=>((r*c)%2+(r*c)%3)===0,
    (r,c)=>(((r*c)%2+(r*c)%3)%2)===0,(r,c)=>(((r+c)%2+(r*c)%3)%2)===0,
  ];
  const QR_PATTERN_A=[true,false,true,true,true,false,true,false,false,false,false];
  const QR_PATTERN_B=[false,false,false,false,true,false,true,true,true,false,true];
  function qrWindowMatches(dark,r,c,dr,dc,pattern){for(let k=0;k<pattern.length;k++)if(dark[r+dr*k][c+dc*k]!==pattern[k])return false;return true;}
  function qrComputePenalty(dark,size){let score=0;
    for(let r=0;r<size;r++){let runLen=1;for(let c=1;c<size;c++){if(dark[r][c]===dark[r][c-1])runLen++;else{if(runLen>=5)score+=3+(runLen-5);runLen=1;}}if(runLen>=5)score+=3+(runLen-5);}
    for(let c=0;c<size;c++){let runLen2=1;for(let r=1;r<size;r++){if(dark[r][c]===dark[r-1][c])runLen2++;else{if(runLen2>=5)score+=3+(runLen2-5);runLen2=1;}}if(runLen2>=5)score+=3+(runLen2-5);}
    for(let r2=0;r2<size-1;r2++)for(let c2=0;c2<size-1;c2++){const v=dark[r2][c2];if(v===dark[r2][c2+1]&&v===dark[r2+1][c2]&&v===dark[r2+1][c2+1])score+=3;}
    for(let r3=0;r3<size;r3++)for(let c3=0;c3<=size-11;c3++){if(qrWindowMatches(dark,r3,c3,0,1,QR_PATTERN_A)||qrWindowMatches(dark,r3,c3,0,1,QR_PATTERN_B))score+=40;}
    for(let c4=0;c4<size;c4++)for(let r4=0;r4<=size-11;r4++){if(qrWindowMatches(dark,r4,c4,1,0,QR_PATTERN_A)||qrWindowMatches(dark,r4,c4,1,0,QR_PATTERN_B))score+=40;}
    let darkCount=0;for(let r5=0;r5<size;r5++)for(let c5=0;c5<size;c5++)if(dark[r5][c5])darkCount++;
    const percent=(darkCount*100)/(size*size);const prevMultiple=Math.floor(percent/5)*5,nextMultiple=prevMultiple+5;
    score+=Math.min(Math.abs(prevMultiple-50),Math.abs(nextMultiple-50))/5*10;
    return score;
  }
  function qrEncode(text,correctLevel){
    if(correctLevel===undefined||correctLevel===null)correctLevel=QR_LEVEL_M;
    const levelIndex=QR_LEVEL_VALUE_TO_INDEX[correctLevel];
    if(levelIndex===undefined)throw new Error('QRCode: invalid correctLevel '+correctLevel);
    const dataBytes=qrUtf8Encode(String(text));
    const version=qrChooseVersion(dataBytes.length,levelIndex);
    if(version===-1)throw new Error('QRCode: input text is too long to fit in a QR code (even at version 40) at this error-correction level.');
    const buf=new QrBitBuffer();
    buf.put(0x4,4);buf.put(dataBytes.length,qrCharCountBits(version));
    for(let i=0;i<dataBytes.length;i++)buf.put(dataBytes[i],8);
    const totalDC=qrTotalDataCodewords(version,levelIndex);const capacityBits=totalDC*8;
    for(let t=0;t<4&&buf.length<capacityBits;t++)buf.putBit(false);
    while(buf.length%8!==0)buf.putBit(false);
    const padBytes=[0xEC,0x11];let padToggle=0;
    while(buf.buffer.length<totalDC){buf.put(padBytes[padToggle%2],8);padToggle++;}
    const dataCodewords=buf.buffer.slice(0,totalDC);
    const rsBlocks=qrGetRSBlocks(version,levelIndex);let offset=0;const blocks=[];
    for(let b=0;b<rsBlocks.length;b++){const rb=rsBlocks[b];const d=dataCodewords.slice(offset,offset+rb.dataCount);offset+=rb.dataCount;const ecCount=rb.totalCount-rb.dataCount;blocks.push({data:d,ec:qrRsEncode(d,ecCount)});}
    let maxDataLen=0,maxEcLen=0;for(let bi=0;bi<blocks.length;bi++){if(blocks[bi].data.length>maxDataLen)maxDataLen=blocks[bi].data.length;if(blocks[bi].ec.length>maxEcLen)maxEcLen=blocks[bi].ec.length;}
    const finalCodewords=[];
    for(let di=0;di<maxDataLen;di++)for(let bd=0;bd<blocks.length;bd++)if(di<blocks[bd].data.length)finalCodewords.push(blocks[bd].data[di]);
    for(let ei=0;ei<maxEcLen;ei++)for(let be=0;be<blocks.length;be++)if(ei<blocks[be].ec.length)finalCodewords.push(blocks[be].ec[ei]);
    const skeleton=qrBuildSkeleton(version);let best=null;
    for(let m=0;m<8;m++){const trialDark=skeleton.dark.map(row=>row.slice());qrPlaceData(trialDark,skeleton.reserved,skeleton.size,finalCodewords,QR_MASK_FUNCS[m]);const penalty=qrComputePenalty(trialDark,skeleton.size);if(best===null||penalty<best.penalty)best={penalty,mask:m,dark:trialDark};}
    const formatBits=qrComputeFormatBits(levelIndex,best.mask);qrWriteFormatInfo(best.dark,skeleton.size,formatBits);
    if(version>=7)qrWriteVersionInfo(best.dark,skeleton.size,qrComputeVersionBits(version));
    const finalDark=best.dark;
    return{moduleCount:skeleton.size,version,maskPattern:best.mask,isDark:(row,col)=>finalDark[row][col]};
  }
  // Draws directly to a <canvas> appended into el -- no separate library/class, just this app's own encoder.
  function drawQr(el,text,width,height){
    el.innerHTML='';
    const result=qrEncode(text,QR_LEVEL_M);
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);ctx.fillStyle='#000000';
    const count=result.moduleCount;
    for(let r=0;r<count;r++){const y0=Math.round((r*height)/count),y1=Math.round(((r+1)*height)/count);
      for(let c=0;c<count;c++){if(!result.isDark(r,c))continue;const x0=Math.round((c*width)/count),x1=Math.round(((c+1)*width)/count);ctx.fillRect(x0,y0,x1-x0,y1-y0);}}
    el.appendChild(canvas);
  }
  // Real coaching failure this fixes: Andy reported the "give swimmer access" QR modal never actually
  // locking the screen -- he could still tap around the rest of the app behind it -- and tapping Close
  // appeared to do nothing. Root cause: every OTHER modal in this app (app.js, attendance-roster.js,
  // modification-edit.js, and a dozen more) uses the real, styled `modal-backdrop` class (position:fixed,
  // full-screen dim, centering -- defined once in styles.css), but this file alone used a class,
  // `modal-overlay`, that has never had any CSS rule anywhere in the codebase. With no matching rule the
  // wrap rendered as a plain, unstyled block appended in the NORMAL page flow instead of a fixed overlay --
  // nothing blocked touches to the page behind it (exactly "I can move around as usual"), and removing an
  // in-flow block on Close reflows/scrolls the page in a way that can look like nothing happened. Using the
  // one real, already-correct class fixes both.
  // 4 Oct 2026 -- Andy's 3 Oct "future proof, app store ready" direction: a swimmer's access should
  // eventually come from a real, portable, signed-in identity (one email, any device), not just this
  // device-token QR above (one phone, one scan, re-scanned any time access is needed on a NEW phone).
  // supabase/20261003_swimmer_accounts_and_chat_extensions.sql's mclay_create_swimmer_invite is the
  // coach-side half of that (any coach, not owner-only, per that migration's own comment); this is the
  // first and only client UI that calls it -- a second, optional section inside the SAME "Give swimmer
  // access" modal (not a separate screen), so Andy has one place to either hand a swimmer the quick QR
  // for today, or set up their real account once. Deliberately no email-SENDING step here, matching
  // engines/team-access.js's own createInvite for assistant coaches exactly: Andy shares the resulting
  // link himself (text, WhatsApp, whatever), so this has no dependency on Supabase's email deliverability.
  function realAccountSectionHtml(a){
    return `<div class="bn-real-account"><div class="eyebrow">REAL ACCOUNT ACCESS (NEW)</div><p class="muted">One signed-in email, works on any device -- for a swimmer who wants their own portable account instead of (or alongside) the quick QR above.</p><label>Swimmer's email<input type="email" data-bn-real-email placeholder="swimmer@example.com"></label><button data-bn-real-send>Send real-account invite link</button><div class="bn-real-result" data-bn-real-result hidden></div><p class="bn-real-status" data-bn-real-status></p></div>`;
  }
  function bindRealAccountSection(wrap,a){
    const emailInput=wrap.querySelector('[data-bn-real-email]'),sendBtn=wrap.querySelector('[data-bn-real-send]'),status=wrap.querySelector('[data-bn-real-status]'),result=wrap.querySelector('[data-bn-real-result]');
    if(!sendBtn)return;
    sendBtn.onclick=async()=>{
      if(sendBtn.disabled)return;
      const email=text(emailInput?.value||'');
      if(!email){status.textContent='Enter the swimmer\'s email address.';return;}
      const org=M.cloud?.org?.()||M.state?.settings?.organisationId;
      if(!org){status.textContent='Organisation not loaded on this device yet.';return;}
      sendBtn.disabled=true;status.textContent='Creating invite…';
      try{
        const row=await rpc('mclay_create_swimmer_invite',{target_org:org,target_athlete_id:String(a.id),target_email:email});
        const link=new URL('swimmer-portal.html',location.href);link.searchParams.set('swimmer_invite',row.invite_token);
        const expiresLabel=row.expires_at?new Date(row.expires_at).toLocaleDateString():'';
        result.hidden=false;result.textContent=link.toString();
        status.textContent=`Ready -- share this link with ${email} yourself (text, WhatsApp, email). Expires ${expiresLabel||'soon'}.`;
      }catch(err){status.textContent=err?.message||String(err);}
      finally{sendBtn.disabled=false;}
    };
  }
  /* 9 Dec 2026 (Andy: parents see goals and progress). Parent links live with swimmer access: the owner makes one per
     parent, it is shown once (the cloud keeps only a hash), lasts a year and can be turned off here. It opens the
     swimmer page read-only with what a parent is meant to see (msos_parent_snapshot). */
  function parentSectionHtml(a){if(!isOwner())return'';return`<section class="bn-parent" data-bn-parent><h3>Parent view</h3><p class="muted">A read-only page for a parent: goals, progress, results and the latest meet report. Never sessions, notes or clips.</p><div data-bn-parent-list class="muted">Loading…</div><div class="tv-pair-row"><input data-bn-parent-label maxlength="60" placeholder="Who is it for? e.g. Mum"><button type="button" data-bn-parent-new>Make parent link</button></div><div data-bn-parent-out hidden></div></section>`;}
  function bindParentSection(wrap,a){const sec=wrap.querySelector('[data-bn-parent]');if(!sec)return;const list=sec.querySelector('[data-bn-parent-list]'),out=sec.querySelector('[data-bn-parent-out]');
    const when=v=>{try{return new Date(v).toLocaleDateString('en-NZ',{day:'numeric',month:'short'})}catch{return''}};
    const paint=rows=>{rows=Array.isArray(rows)?rows:[];list.innerHTML=rows.length?rows.map(r=>`<div class="bn-parent-row"><span><b>${esc(r.label||'Parent link')}</b> <small>made ${esc(when(r.created_at))}${r.last_seen_at?` · last opened ${esc(when(r.last_seen_at))}`:' · not opened yet'}</small></span><button type="button" class="danger" data-bn-parent-off="${esc(r.id)}">Turn off</button></div>`).join(''):'No parent links yet.';
      list.querySelectorAll('[data-bn-parent-off]').forEach(b=>b.onclick=async()=>{if(!confirm('Turn off this parent link? It stops working straight away.'))return;b.disabled=true;try{paint(await rpc('msos_owner_revoke_parent_link',{p_link_id:b.dataset.bnParentOff}));}catch(e){M.toast?.(e.message||String(e));b.disabled=false;}});};
    rpc('msos_owner_parent_links',{p_athlete_id:String(a.id)}).then(paint).catch(e=>{list.textContent=e?.message||'Parent links need a connection.';});
    sec.querySelector('[data-bn-parent-new]').onclick=async ev=>{const btn=ev.currentTarget,label=sec.querySelector('[data-bn-parent-label]').value;btn.disabled=true;
      try{const r=await rpc('msos_owner_create_parent_link',{p_athlete_id:String(a.id),p_label:label});const url=new URL('swimmer-portal.html',location.href);url.searchParams.set('parent',r.token);
        out.hidden=false;out.innerHTML=`<p><b>Send this link to ${esc(r.label||'the parent')}.</b> It shows once -- copy it now. Works for a year; turn it off here any time.</p><div class="bn-access-url">${esc(url.href)}</div><div class="bn-access-actions"><button type="button" data-bn-parent-copy>Copy link</button>${navigator.share?'<button type="button" data-bn-parent-share>Share…</button>':''}</div>`;
        out.querySelector('[data-bn-parent-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(url.href);M.toast?.('Parent link copied');}catch{}};
        out.querySelector('[data-bn-parent-share]')?.addEventListener('click',()=>navigator.share({title:`${a.full_name} -- swim progress`,url:url.href}).catch(()=>{}));
        sec.querySelector('[data-bn-parent-label]').value='';paint(await rpc('msos_owner_parent_links',{p_athlete_id:String(a.id)}));}
      catch(e){M.toast?.(e.message||String(e));}btn.disabled=false;};}
  function modal(a){const host=document.querySelector('#modalHost')||document.body,wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.dataset.bnAccess='1';wrap.innerHTML=`<div class="bn-access-modal"><div class="eyebrow">SECURE SWIMMER ACCESS</div><h2>${esc(a.full_name)}</h2><p class="muted">Private swimmer-only access. MSOS verifies performance, the current individual session and the Challenge / Edit / Finish link back to your coach before it issues the QR.</p><div class="bn-qr" data-bn-qr><span class="muted">QR appears here</span></div><div class="bn-access-url" data-bn-url hidden></div><div class="bn-access-actions"><button class="primary" data-bn-generate>Generate 15-minute QR</button><button data-bn-copy hidden>Copy link</button><button class="danger" data-bn-revoke>Revoke swimmer devices</button><button data-bn-close>Close</button></div><p class="bn-access-status" data-bn-status></p>${realAccountSectionHtml(a)}${parentSectionHtml(a)}</div>`;host.append(wrap);bindRealAccountSection(wrap,a);bindParentSection(wrap,a);
    // Real coaching failure this fixes: fixing the missing backdrop class (above) surfaced a second, deeper
    // bug -- Andy reported that even with the screen now properly dimmed/locked, tapping the on-screen
    // "Close" button did nothing, and the only way out was pressing the phone's back button several times
    // in a row. Root cause: every OTHER modal in the app (app.js, attendance-roster.js, and others) calls
    // `M.nav.openLayer('modal')` the moment it opens, which pushes one browser-history entry tagged as a
    // dismissable "layer" -- that's what lets a single back-press (or this file's own Close button, once it
    // also routes through `M.nav.dismissLayer()`) cleanly pop exactly that one entry and close just the
    // modal. This file never called openLayer at all, so opening it left the coach's EXISTING navigation
    // history untouched -- pressing back just walked back through whatever screens the coach had already
    // visited, with the modal still sitting on top the whole time, until enough presses happened to land on
    // a history entry with no "layer" tag, which is the one specific case navigation.js's own popstate
    // handler clears #modalHost as a side effect. That accidental clear is why it eventually worked, and why
    // it took several presses instead of one. Routing both the Close button and the browser back button
    // through the exact same `M.nav.openLayer`/`dismissLayer` pair every other modal already uses fixes both
    // in one place, with no special-case logic of its own.
    M.nav?.openLayer?.('modal');
    const status=wrap.querySelector('[data-bn-status]'),qr=wrap.querySelector('[data-bn-qr]'),urlBox=wrap.querySelector('[data-bn-url]'),copy=wrap.querySelector('[data-bn-copy]');let activeUrl='';const setStatus=(msg,kind='')=>{status.textContent=msg;status.className=`bn-access-status ${kind}`};
    let myGeneration=null;
    const closeModal=()=>{myGeneration?.cancel?.();wrap.remove();M.nav?.dismissLayer?.();};
    wrap.querySelector('[data-bn-close]').onclick=closeModal;const genBtn=wrap.querySelector('[data-bn-generate]');genBtn.onclick=async()=>{if(genBtn.disabled)return;genBtn.disabled=true;
      // Real coaching failure this fixes (19 Sept 2026, third same-day freeze on Matthew Robertson): the ONLY
      // guard against two "Generate" flows running at once was `genBtn.disabled`, scoped to THIS modal's one
      // button element. Closing the modal (the Close button, or the phone's back button, which routes here
      // via M.nav's layer system) never cancelled an in-flight generate() call -- its ticker, wake lock,
      // visibility listener and pending network/RPC calls all kept running in the background for up to the
      // full GENERATE_TIMEOUT_MS (2 minutes), completely invisibly. Re-opening "Give swimmer access" and
      // tapping Generate again built a BRAND NEW modal with a freshly-enabled genBtn that had zero awareness
      // of that still-running old attempt -- both then wrote to the SAME shared msos_qr_last_attempt
      // breadcrumb key on every tick, so whichever one wrote last simply overwrote the other's real progress.
      // A genuinely slow-but-working NEW attempt could have its status silently stomped by an OLD, already-
      // abandoned attempt re-stamping its own frozen step every second -- making a real recovery look
      // indistinguishable from an eternal freeze, and wasting a full duplicate evidence-fetch + RPC round
      // trip every time Andy retried, which matches "same old shit" recurring same-day, same-build, same
      // exact step far better than a fresh, unrelated freeze each time would. activeGeneration (declared
      // above, module-level) is cancelled the instant a newer attempt starts or its own modal closes, and
      // every write below now checks its own attempt is still the active one first -- a superseded attempt
      // can never again touch the screen or corrupt a newer attempt's diagnostics.
      activeGeneration?.cancel?.();
      let wakeLock=null,tickTimer=null,onVisibilityChange=null;
      const gen={cancelled:false};
      gen.cancel=()=>{if(gen.cancelled)return;gen.cancelled=true;try{clearInterval(tickTimer)}catch{}try{onVisibilityChange&&document.removeEventListener('visibilitychange',onVisibilityChange)}catch{}try{wakeLock?.release?.()}catch{}wakeLock=null;};
      activeGeneration=gen;myGeneration=gen;
      try{writeAttempt({athleteId:String(a.id||''),athleteName:a.full_name||'',step:'starting',tickSeconds:0,startedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),resolvedAt:null,outcome:null,message:''});
      // Confirmed root cause (19 Sept 2026): Andy's screenshot showed the modal frozen at "Checking swimmer
      // evidence... (5/5 * training_test_types) (0s)" for Matthew Robertson; live Supabase logs proved every
      // evidence job had already returned in under 2.5s and no RPC after that point ever reached the network,
      // so the freeze was entirely client-side with no error and no further activity of any kind. Andy
      // confirmed directly when asked: "screen was locked, yeah" -- Android suspends a backgrounded/locked
      // page's JS outright, which explains a frozen ticker (setInterval never fires), no network traffic, and
      // no thrown error, all at once. Requesting a screen wake lock for the duration of this flow keeps the
      // screen (and therefore the JS) alive so the flow can actually run to completion or fail loudly instead
      // of silently freezing. Wrapped defensively: unsupported browsers, denied permission, or any other
      // wakeLock error must never block or break QR generation itself -- and if the phone still locks for some
      // other reason (a hardware power-button press some Android versions honour despite a held lock), the
      // flow still hits its existing GENERATE_TIMEOUT_MS bound and surfaces a real error rather than a silent
      // freeze, and the released lock is re-acquired on the swimmer's next attempt regardless. Deliberately a
      // private, local lock rather than routing through app.js's existing M.wake ("Screen awake" button /
      // M.state.settings.keepAwake): that module is a persisted, coach-visible preference ("always keep my
      // screen on"), and acquiring/releasing it here on every QR generation would flip that toggle's own UI
      // and saved setting as a side effect of an unrelated flow. Multiple independent wake locks can be held
      // at once with no conflict, so this coexists safely whether or not the coach also has Keep Awake on.
      //
      // 19 Sept 2026, same day, second occurrence: the wake lock above did NOT stop a fourth freeze on the
      // exact same step for Matthew Robertson, on this exact build. The Wake Lock API only stops the screen
      // dimming/turning off from ordinary inactivity -- it does NOT stop a manual power-button press, and
      // critically does NOT stop Android from throttling/suspending a BACKGROUNDED tab if Andy switches to
      // another app (phone-in-pocket, a text message, anything that takes the browser out of the foreground)
      // -- "screen was locked" may have meant any of these, and only one of them is even theoretically fixable
      // from this file. Rather than guess again, this adds three independent, purely observational breadcrumb
      // fields so the NEXT occurrence proves which one actually happened instead of us re-guessing a second
      // time: whether the lock was even supported/held at all, whether the BROWSER itself force-released it
      // (its own 'release' event -- fires when the OS reclaims it, e.g. a real screen-off), and the exact
      // moment(s) the tab's own visibility changed (hidden = truly backgrounded, not just screen dimming).
      const wakeLockSupported=!!(navigator.wakeLock&&typeof navigator.wakeLock.request==='function');
      try{wakeLock=await navigator.wakeLock?.request?.('screen');}catch{}
      if(gen.cancelled)return;
      writeAttempt({wakeLockSupported,wakeLockHeld:!!wakeLock,wakeLockReleasedEarly:false});
      try{wakeLock?.addEventListener?.('release',()=>{if(!gen.cancelled)writeAttempt({wakeLockReleasedEarly:true,wakeLockReleasedAt:new Date().toISOString()});},{once:true});}catch{}
      onVisibilityChange=()=>{if(!gen.cancelled)writeAttempt({lastVisibilityState:document.visibilityState,lastVisibilityChangeAt:new Date().toISOString()});};
      try{document.addEventListener('visibilitychange',onVisibilityChange);}catch{}
      let step='Checking swimmer evidence';
      // Real coaching failure this guards against: Andy reported the modal frozen on the exact same status
      // text for a full minute even with every step now individually bounded well under that -- with no way
      // for either of us to tell, from the screenshot alone, whether the app was still legitimately working
      // or the JS itself had stopped running. Ticking the elapsed time for whichever step is CURRENTLY in
      // flight makes that visible on the screen itself: if the seconds keep counting up, the app is alive
      // and the step is just slow (and will still resolve or time out on its own bound); if the seconds
      // freeze too, that is a materially different, more serious problem than any of the timeouts above can
      // fix, and is itself the diagnostic we need.
      const note=msg=>{if(gen.cancelled)return;clearInterval(tickTimer);step=msg;const t0=Date.now();const render=()=>{if(gen.cancelled)return;const secs=Math.max(0,Math.round((Date.now()-t0)/1000));setStatus(`${msg} (${secs}s)`);writeAttempt({step:msg,tickSeconds:secs,updatedAt:new Date().toISOString()});};render();tickTimer=setInterval(render,X.STATUS_TICK_MS);};
      // 19 Sept 2026 (third same-day freeze): every prior breadcrumb showed the SAME last step --
      // "Checking swimmer evidence... (5/5 * training_test_types)" -- with every checkpoint after it
      // (the reference-cache save, the T400 hydrate, the cache invalidation, the pathway model build, each
      // of payloadFor's six sub-steps) never once appearing, across three separate occurrences. note() above
      // writes the breadcrumb only via setStatus+render, so if a stale/cancelled attempt's ticker (the exact
      // bug this whole change fixes) was overwriting a live attempt's step every second, or if setStatus
      // itself ever threw for any reason, every write downstream of that point would silently vanish with
      // no trace, indistinguishable from the app never reaching that line at all. lastCheckpoint is written
      // directly here, before note() touches the screen at all, and does not depend on the ticker or on
      // setStatus succeeding -- so if this same gap ever shows up again, we can finally tell whether the
      // code genuinely never got there, or got there fine and only the on-screen status was lost.
      const mark=name=>{if(gen.cancelled)return;try{writeAttempt({lastCheckpoint:String(name||''),lastCheckpointAt:new Date().toISOString()});}catch{}};
      // 19 Sept 2026, fourth+ occurrence: this exact freeze now reproduces for EVERY swimmer (not just
      // Matthew Robertson) and survives a full app reload, which rules out both today's earlier concurrency
      // fix and anything specific to one athlete's data. Andy separately checked Chrome's own per-site
      // storage figure for this app and found 223MB stored -- for an offline-first app whose real per-athlete
      // evidence should be single-digit-to-low-double-digit MB, that is a strong sign something local has
      // grown unbounded, but there is no safe way to confirm what without risking real, possibly-unsynced
      // coaching data (Andy has marked very few sessions "Finished" while chasing this bug, so a manual
      // storage clear is explicitly NOT being attempted). This purely-observational, read-only snapshot
      // (navigator.storage.estimate() plus the in-memory length of every evidence/reference array this flow
      // touches) costs nothing, changes nothing, and never blocks the flow if unsupported -- it exists so the
      // next breadcrumb can show, in MB and row counts, whether one of these arrays really has ballooned
      // before we go looking for a synchronous loop that may not exist.
      try{
        const est=await(navigator.storage?.estimate?.()||Promise.resolve(null));
        const diagStorageUsageMB=est&&Number.isFinite(est.usage)?Math.round(est.usage/1048576*10)/10:null;
        const diagStorageQuotaMB=est&&Number.isFinite(est.quota)?Math.round(est.quota/1048576*10)/10:null;
        const diagStateCounts={trainingTestTypes:(M.state?.trainingTestTypes||[]).length,trainingTestResults:(M.state?.trainingTestResults||[]).length,resultsPbBoard:(M.state?.resultsPbBoard||[]).length,coachResults:(M.state?.coachResults||[]).length,resultsEventHistory:(M.state?.resultsEventHistory||[]).length,pathwayStandards:(M.state?.pathwayStandards||[]).length,pathwayMeets:(M.state?.pathwayMeets||[]).length,captures:(M.state?.captures||[]).length,athletes:(M.state?.athletes||[]).length,sessions:(M.state?.sessions||[]).length};
        if(!gen.cancelled)writeAttempt({diagStorageUsageMB,diagStorageQuotaMB,diagStateCounts});
      }catch{}
      if(gen.cancelled)return;
      // 19 Sept 2026 (Andy, direct): "I just want to give them access to their info and their squads
      // sessions, this back and forth is wearing me down for 1 simple task" -- and he's right. Every freeze
      // chased across this whole day (wake lock, visibility, the concurrency guard, storage/checkpoint
      // diagnostics, refs-save-outcome diagnostics) traced back to one step: M.swimmerPerformanceBM's live
      // completeEvidence() call, run synchronously in this button's critical path, which pulls PB board /
      // coach results / event history / test results+types and -- worst of all -- refetches the whole
      // ~4400-row pathway_standards/pathway_meets tables whenever the local copy is empty, which it always
      // is on Andy's phone. That live network step is now removed from this button entirely. Access is
      // built from whatever is ALREADY cached locally, which already includes the swimmer's squad sessions
      // (sessionsFor/candidateSessionsFor below was never limited to "today only" -- that part was never
      // the problem, only the live evidence refresh gating it was). A refresh is still kicked off here so
      // the cache keeps improving for next time, but it is fire-and-forget: nothing below ever awaits it,
      // and whatever it does -- succeeds, times out, or throws -- can never hold up or fail this flow again.
      try{M.swimmerPerformanceBM?.completeEvidence?.(a)?.then?.(c=>{try{writeAttempt({backgroundRefreshOutcome:c?.ok===false?'errors':'ok',backgroundRefreshAt:new Date().toISOString()});}catch{}},()=>{try{writeAttempt({backgroundRefreshOutcome:'threw',backgroundRefreshAt:new Date().toISOString()});}catch{}});}catch{}
      if(gen.cancelled)return;
      try{await withTimeout((async()=>{mark('readiness_check');note('Checking swimmer readiness…');const ready=M.swimmerPerformanceBM?.readinessFor?.(a)||{ok:true,issues:[],model:{events:[]}};if(!ready.ok)throw new Error(`Swimmer access held: ${ready.issues.join(' ')}`);if(gen.cancelled)return;const eventCount=Number(ready.model?.events?.length)||0;note('Assembling private swimmer view…');const portal=corePayloadFor(a,name=>{mark(`payload:${name}`);note(`Assembling private swimmer view… (${String(name||'').replace(/_/g,' ')})`);});if(gen.cancelled)return;if(!portal.session?.blocks?.length)throw new Error('Swimmer access held: no current individual session is published.');if(portal.session.blocks.some(b=>(b.items||[]).some(i=>!i.id)))throw new Error('Swimmer access held: one or more session lines do not have stable item identity for Challenge / Edit logging.');mark('bootstrap_owner');note('Establishing secure owner access…');await rpc('msos_bootstrap_owner',{});if(gen.cancelled)return;mark('interaction_layer');note('Checking Challenge / Edit / Finish link…');await verifySessionInteractionLayer(a,portal.session.id);if(gen.cancelled)return;mark('publish_payload');note(`Verified ${eventCount} event${eventCount===1?'':'s'} + current session + feedback link. Publishing private view…`);await rpc('msos_publish_swimmer_payload',{p_athlete_id:String(a.id),p_payload:portal});if(gen.cancelled)return;mark('create_invite');const inv=await rpc('msos_create_swimmer_invite',{p_athlete_id:String(a.id),p_minutes:15});if(gen.cancelled)return;activeUrl=new URL('swimmer-portal.html',location.href);activeUrl.searchParams.set('invite',inv.invite_token);activeUrl=activeUrl.toString();urlBox.textContent=activeUrl;urlBox.hidden=false;copy.hidden=false;qr.innerHTML='';const expiresLabel=new Date(inv.expires_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
        // 20 Sept 2026 (Andy, live, twice on two different builds -- same message both times): by this point
        // access is already fully granted and published -- the invite exists and the link above is real and
        // copyable. Drawing the small QR IMAGE is a cosmetic nicety loaded from an external CDN on top of
        // that, and it failing must never again look like access itself failed. It used to share the SAME
        // try/catch as everything above it, so a flaky CDN load painted the whole attempt red with a scary
        // error while giving a coach no reason to trust the perfectly good link already sitting above it.
        // Isolated into its own try/catch: on success nothing changes; on failure the real "Ready" status
        // still shows (Copy link already works), a plain note says the QR image specifically didn't draw,
        // and the breadcrumb records qrRenderOutcome separately from the attempt's real outcome/step, which
        // stay 'ok'/'done' because access genuinely succeeded.
        mark('load_qr');note('Loading QR renderer…');let qrOutcome='ok',qrMessage='';
        try{if(gen.cancelled)return;drawQr(qr,activeUrl,240,240);}
        catch(qrErr){qrOutcome='error';qrMessage=qrErr?.message||String(qrErr);qr.innerHTML='<span class="muted">QR image unavailable — use Copy link below.</span>';}
        if(gen.cancelled)return;
        setStatus(qrOutcome==='ok'
          ?`Ready · session + ${eventCount} event${eventCount===1?'':'s'} + feedback link verified · one scan only · expires ${expiresLabel}`
          :`Ready · link verified, expires ${expiresLabel} · QR image failed to load (${qrMessage}) — use Copy link`,'ok');
        writeAttempt({resolvedAt:new Date().toISOString(),outcome:'ok',step:'done',message:'',qrRenderOutcome:qrOutcome,qrRenderMessage:qrMessage});
        // 20 Sept 2026, RE-ENABLED (Andy, live: "we need to get them to be able to see all of the information
        // I have for them"). Disabled the same night it first shipped after payloadFor() locked William
        // Callow's phone solid for a later Matthew Robertson attempt -- see payloadForAsync's own comment
        // above for the full account of what was found and fixed since: buildAthletePathways() directly
        // profiled and measurably sped up (~2.3x at Andy's real ~4,400-row standards-table scale, verified
        // against the actual pre-fix file), and this deferred republish now runs as payloadForAsync's real
        // multi-stage generator -- the same unchanged safeX() computations as before, but yielding back to
        // the browser between every stage and bounded by a hard wall-clock ceiling, so no single stage can
        // ever again compound into one unbroken freeze. Deliberately still deferred one tick and never
        // awaited by the Generate button itself -- it can only add data to an access that has already fully
        // succeeded, never delay or fail it.
        (async()=>{
          try{
            const{payload:full,truncatedAt}=await payloadForAsync(a,name=>{try{writeAttempt({enrichmentStep:String(name||'')});}catch{}});
            await rpc('msos_publish_swimmer_payload',{p_athlete_id:String(a.id),p_payload:full});
            writeAttempt({enrichmentOutcome:truncatedAt?'partial':'ok',enrichmentTruncatedAt:truncatedAt||null,enrichmentAt:new Date().toISOString()});
          }catch(err){try{writeAttempt({enrichmentOutcome:'error',enrichmentMessage:err?.message||String(err),enrichmentAt:new Date().toISOString()});}catch{}}
        })();
      })(),X.GENERATE_TIMEOUT_MS,()=>step);}finally{clearInterval(tickTimer);try{document.removeEventListener('visibilitychange',onVisibilityChange);}catch{}try{await wakeLock?.release?.()}catch{}wakeLock=null;}}catch(err){if(!gen.cancelled){qr.innerHTML='<span class="muted">QR not generated</span>';setStatus(err?.message||String(err),'error');writeAttempt({resolvedAt:new Date().toISOString(),outcome:'error',message:err?.message||String(err)});}}finally{if(activeGeneration===gen)activeGeneration=null;if(myGeneration===gen)myGeneration=null;genBtn.disabled=false}};copy.onclick=async()=>{if(!activeUrl)return;try{await navigator.clipboard.writeText(activeUrl);setStatus('Link copied.','ok')}catch{setStatus('Copy failed — use the QR code.','error')}};const revokeBtn=wrap.querySelector('[data-bn-revoke]');revokeBtn.onclick=async()=>{if(revokeBtn.disabled)return;revokeBtn.disabled=true;try{const n=await rpc('msos_revoke_swimmer_devices',{p_athlete_id:String(a.id)});setStatus(`${Number(n)||0} swimmer device${Number(n)===1?'':'s'} revoked.`,'ok')}catch(err){setStatus(err?.message||String(err),'error')}finally{revokeBtn.disabled=false}};}
  // Real coaching failure this fixes (Andy, live, 20 Sept 2026, right after Matthew's first real session
  // reached his phone and came back with his own notes): "will tonight's session show on his phone when I
  // write it?" Until this fix, the honest answer was no. Device pairing itself is permanent -- msos_claim_
  // swimmer_invite exchanges a one-time QR for a device token saved on the swimmer's own phone (localStorage),
  // proven working live tonight, so a swimmer never needs to scan a second QR code -- but the actual SESSION
  // DATA only ever got (re)published to Supabase from inside "Generate 15-minute QR", which required Andy to
  // reopen that one swimmer's own access screen and tap Generate again, every time, per swimmer. That is not
  // what "give swimmers access to their sessions" was ever supposed to mean, and it does not scale past one
  // or two athletes -- the real substance behind tonight's "how much longer" frustration, not a new bug so
  // much as a piece of the original ask that was never actually finished.
  //
  // Fixed here without touching app.js at all: Store.putSession is a checksum-protected release asset (see
  // release-package.test.js's `mutable` set, which app.js is deliberately NOT in) and app.js/Coach Hub stay
  // off-limits without concrete evidence tying them to a real bug, per standing instruction. Instead this
  // wraps the EXISTING M.store.putSession the exact same optional-hook way app.js already layers cloud sync
  // onto it -- Store.putSession's own body already calls `M.cloud?.stageSession?.(...)` right after saving;
  // this is that identical pattern, from a different engine, not a new technique. Whenever ANY session is
  // saved (new session created, session edited, or intake applied -- the three real places app.js calls
  // Store.putSession), every currently-active athlete belonging to that session's squad(s) (the same
  // case-insensitive squad match app.js's own UI.currentAthletes/D.presentAthletes already use) gets their
  // swimmer-portal payload silently republished in the background, using corePayloadFor -- the exact same
  // minimal, twice-proven-fast shape Generate's own critical path already trusts, never the full analytical
  // payloadFor (that stays deliberately disabled -- see the comment above corePayloadFor for why). This can
  // never block or fail the session save itself (fire-and-forget, each athlete's publish independently
  // wrapped in try/catch, so one failure can't affect another athlete or the save that triggered it), and it
  // is harmless to run for an athlete who has never been given access at all: msos_publish_swimmer_payload is
  // a plain upsert nobody can read without their own device token (RLS revokes all direct access to that
  // table -- supabase/20260824_secure_swimmer_portal.sql), so it just sits there ready for whenever Andy does
  // eventually generate that swimmer's first QR.
  function athletesForSquads(squads){
    if(!Array.isArray(squads)||!squads.length)return[];
    const set=new Set(squads.map(s=>String(s||'').toLowerCase()).filter(Boolean));
    if(!set.size)return[];
    return(M.state?.athletes||[]).filter(a=>a.active!==false&&set.has(String(a.squad||'').toLowerCase()));
  }
  // Real coaching failure this fixes (Andy, live, 21 Sept 2026: "add squad on roll also freezes" -- reported
  // right after his own Coach Hub freeze report, on a completely different screen, ruling out Hub's own
  // render as the shared cause once profiling had already cleared it -- see coach-hub-double-tap-freeze test
  // and its 2026-09-21 re-verification for that separate finding). engines/attendance-roster.js's addSquad()
  // calls M.store.putSession() directly (the exact same call app.js makes on every new session, session
  // edit, and intake apply), which this file's installSessionAutoPublishHook wraps. Until this fix,
  // autoPublishSessionToSwimmers() queued EVERY currently-active athlete in the session's (now-larger) squad
  // set as its own Promise.resolve().then() microtask, all in the same synchronous turn -- microtasks all run
  // back-to-back before the browser gets a chance to paint or handle the next tap. Profiled against real
  // Supabase-sourced scale (272 sessions, 72 athletes, a real 2-squad session pulling in 30 athletes -- see
  // /tmp/msos-profile2/profile-autopublish.cjs): the synchronous corePayloadFor()-equivalent work alone
  // (candidateSessionsFor + projectionFor per candidate session) totalled ~167ms on server-grade hardware for
  // just those 30 athletes, with real per-athlete variance up to 52ms -- on a real phone's much slower JS
  // engine this compounds well into freeze territory, on top of firing 30 concurrent network RPCs at once.
  // This is exactly the same "unbounded synchronous burst, no yield to the browser" shape as the double-tap
  // Coach Hub freeze this project already fixed once (engines/coach-loop-ui.js, 16 Sept) and the same shape
  // the 20 Sept re-enable comment above describes payloadForAsync being rewritten to avoid ("yielding back to
  // the browser between every stage ... so no single stage can ever again compound into one unbroken
  // freeze") -- this auto-publish-on-every-save hook was simply added later and never got that same
  // treatment. Fixed by yielding to the browser (a real macrotask boundary, not just a microtask) before
  // each athlete's synchronous work runs, so a squad add (or any session save) can never do more than roughly
  // one athlete's worth of work per turn -- the browser gets to paint and handle input in between every
  // single athlete, no matter how large the squad. Still fire-and-forget (never awaited by putSession, so it
  // can never block or fail the save itself) and still one try/catch per athlete (one failure can't affect
  // another). See tests/swimmer-autopublish-squad-add-freeze-20260921.cjs.
  // The session part only (14 Oct 2026: the publish merges, so results/tests/notes already on the portal stay).
  async function publishSessionsFor(a){const{session:sess,sessions}=await sessionsPartForAsync(a,()=>{});await rpc('msos_publish_swimmer_payload',{p_athlete_id:String(a.id),p_payload:{schema:'msos-swimmer-portal-v6',publishedAt:new Date().toISOString(),athlete:athleteShapeFor(a),session:sess,sessions}});return sessions.length;}
  // 10 Dec 2026: the holiday pack's "Send to the swimmers' app" -- every active swimmer in those squads, one at
  // a time, reporting progress. Owner-only on the server (msos_publish_swimmer_payload); a failure for one
  // swimmer is counted and the rest carry on.
  async function publishSessionsToSquads(squads,onProgress){return publishSessionsToAthletes(athletesForSquads(squads),onProgress);}
  // 10 Dec 2026 (Andy: "a squad or a group or individuals in one go"): the same send for any chosen swimmers.
  async function publishSessionsToAthletes(list,onProgress){const athletes=(list||[]).map(x=>typeof x==='object'?x:(M.state?.athletes||[]).find(a=>String(a.id)===String(x))).filter(a=>a&&a.active!==false);let ok=0,failed=0,sessionsMax=0;for(const[i,a]of athletes.entries()){try{onProgress?.({done:i,total:athletes.length,name:a.full_name||''})}catch{}await new Promise(r=>setTimeout(r,0));try{const n=await publishSessionsFor(a);sessionsMax=Math.max(sessionsMax,n);ok++;}catch{failed++;}}try{onProgress?.({done:athletes.length,total:athletes.length,name:''})}catch{}return{ok,failed,total:athletes.length,sessionsMax};}
  // 10 Dec 2026 (bulk session planner: up to 6 weeks of sessions saved in one go). While a batch runs, each save only
  // notes its squads; when the batch ends every swimmer in those squads gets ONE publish (their whole window).
  let batchSquads=null;
  X.batchPublish=async fn=>{const own=!batchSquads;if(own)batchSquads=new Set();try{return await fn();}finally{if(own){const squads=[...batchSquads];batchSquads=null;if(squads.length)publishSessionsToSquads(squads).catch(()=>{});}}};
  async function autoPublishSessionToSwimmers(session){if(batchSquads){for(const q of session?.identity?.squads||[])batchSquads.add(q);return;}
    try{
      const athletes=athletesForSquads(session?.identity?.squads);
      for(const a of athletes){
        await new Promise(resolve=>setTimeout(resolve,0));
        try{
          // 14 Oct 2026: this publish carries the session only. It used to send empty results/tests/shared-notes
          // too, which replaced everything else on every swimmer's portal at each session save (every portal had
          // 0 results, 0 T400s, 0 notes). The publish now merges, and only the session parts are sent.
          await publishSessionsFor(a);
        }catch{}
      }
    }catch{}
  }
  (function installSessionAutoPublishHook(){
    if(typeof M.store?.putSession!=='function'||M.store.putSession.__msosSwimmerAutoPublish)return;
    const prevPutSession=M.store.putSession;
    const wrapped=(state,session)=>{
      const result=prevPutSession(state,session);
      autoPublishSessionToSwimmers(result||session);
      return result;
    };
    wrapped.__msosSwimmerAutoPublish=true;
    M.store.putSession=wrapped;
  })();
  // Real reliability report (Andy, 2 Oct 2026, flagged then never investigated): "swimmer-facing portal
  // still not right; results shown are out of date." Root cause, found by reading the actual publish paths
  // end to end rather than guessing: the swimmer portal's Performance/Tests/Meet tabs are built ONLY by
  // payloadForAsync, which only ever runs from two places -- Generate's own deferred enrichment call above,
  // and installSessionAutoPublishHook just above this comment (and that one only ever calls the lightweight
  // corePayloadFor, by design, never the full payload). Committing a new meet/PB result, test result, or
  // live meet result through Data & References (engines/data-registry.js's D.commit/D.activate) already
  // invalidates the COACH's own performance/evidence caches (see data-registry.js's invalidate()) but has
  // never once touched any swimmer's published portal payload -- so a swimmer's Performance/Tests/Meet tabs
  // stay exactly as they were the last time Andy happened to open that swimmer's card and tap Generate,
  // however long ago that was, with no signal to Andy or the swimmer that anything is stale.
  //
  // Fixed the same way as the session-save hook above: wrap D.commit/D.activate (the sole writers of these
  // result types -- see data-registry.js's own Task #64 comment), resolve which real athletes a commit's
  // rows actually name (by athlete_id, falling back to a case-insensitive athlete_name match against
  // M.state.athletes -- the same matching precision the rows already carry, nothing invented), and
  // republish each one's FULL payload via the existing, already-safe payloadForAsync (the same wall-clock-
  // bounded, per-stage-yielding generator Generate's own deferred enrichment already trusts above -- never a
  // second, competing computation). Deliberately scoped to the four types that name an individual athlete
  // and feed exactly what a swimmer sees on those tabs (results/tm_results -> Performance, test_results ->
  // Tests, live_meet_results -> Meet). national_standards/meet_qualifying are reference tables that would
  // affect pathway targets for every athlete at once -- republishing every swimmer with access on every
  // standards-table import is a real, separate design decision, not a default to assume here, so those two
  // types are deliberately left out; flagged, not silently dropped. Fire-and-forget, one athlete at a time
  // with a real setTimeout(0) yield in between (the exact same freeze-safety shape
  // autoPublishSessionToSwimmers already uses), one try/catch per athlete so one failure can't affect
  // another or the import/activation itself.
  const RESULT_IMPORT_TYPES=new Set(['results','tm_results','test_results','live_meet_results']);
  function athletesFromResultRows(rows){
    const all=M.state?.athletes||[],found=new Map();
    for(const r of rows||[]){
      const id=text(r?.athlete_id);
      let a=id?all.find(x=>String(x.id)===id):null;
      if(!a){const nm=text(r?.athlete_name).toLowerCase();if(nm)a=all.find(x=>text(x.full_name).toLowerCase()===nm);}
      if(a)found.set(a.id,a);
    }
    return[...found.values()];
  }
  async function republishFullPayloadFor(athletes){
    for(const a of athletes){
      await new Promise(resolve=>setTimeout(resolve,0));
      try{const{payload:full}=await payloadForAsync(a,()=>{});await rpc('msos_publish_swimmer_payload',{p_athlete_id:String(a.id),p_payload:full});}catch{}
    }
  }
  (function installResultsAutoPublishHook(){
    if(typeof M.dataRegistry?.commit!=='function'||M.dataRegistry.commit.__msosSwimmerAutoPublish)return;
    const prevCommit=M.dataRegistry.commit;
    const wrappedCommit=async(pre)=>{
      const result=await prevCommit(pre);
      if(RESULT_IMPORT_TYPES.has(pre?.type)){const athletes=athletesFromResultRows(pre?.rows);if(athletes.length)republishFullPayloadFor(athletes);}
      return result;
    };
    wrappedCommit.__msosSwimmerAutoPublish=true;
    M.dataRegistry.commit=wrappedCommit;
    const prevActivate=M.dataRegistry.activate;
    if(typeof prevActivate==='function'){
      const wrappedActivate=async(id)=>{
        const result=await prevActivate(id);
        if(result&&RESULT_IMPORT_TYPES.has(result.type)){const athletes=athletesFromResultRows(result.rows);if(athletes.length)republishFullPayloadFor(athletes);}
        return result;
      };
      wrappedActivate.__msosSwimmerAutoPublish=true;
      M.dataRegistry.activate=wrappedActivate;
    }
  })();
  // 5 Oct 2026 -- Andy's "sort the swimmer access reverse" direction: the REVERSE of
  // realAccountSectionHtml/bindRealAccountSection above (there, Andy picks a swimmer and sends the
  // invite). Here the swimmer starts it -- Andy shares one stable, per-organisation join link/QR (not a
  // secret; knowing it only lets someone REQUEST to link, never grants access by itself -- every request
  // still needs an explicit decision below), the swimmer signs in with their own email (swimmer-portal.js's
  // existing passwordless flow, unchanged) and self-selects off the roster to avoid a duplicate athlete
  // record, and this modal is where Andy reviews and approves/declines what comes in. Deliberately still a
  // coach-shared QR/link for this round -- matching Andy's own stated scope verbatim, 5 Oct 2026: "short
  // term we should still use QR or link to set up while trialing but at a point we want that to shift to
  // swimmers purchase etc." The open, self-serve "any swimmer finds any coach" flow that sentence points to
  // later is a separate, bigger app-store redesign and deliberately not built here.
  //
  // Known limitation, stated plainly rather than silently skipped: there is no push alert when a new
  // request comes in. push-alerts.js's sendCoachAlert needs M.cloud (the signed-in COACH's own session),
  // and supabase/functions/send-coach-alert/index.ts's own membership check
  // (`if (!membership) return json({ error: "not_a_member" }, 403)`) means it can't be called from the
  // swimmer's side either -- a swimmer who has only just submitted a request has no organisation_members
  // row yet (that row is exactly what approval below creates). Doing this properly needs either a DB
  // trigger or a change to that edge function's membership check, bigger than this round and not done
  // without Andy's sign-off first. The pending-count badge on the button below -- refreshed every time this
  // installer runs, i.e. whenever the athletes view re-renders, same as installButton() above -- is the
  // stated MVP substitute: Andy needs to actually open this screen to see new requests, for now.
  function linkRequestsBadge(btn){
    const org=M.cloud?.org?.()||M.state?.settings?.organisationId;if(!org)return;
    rpc('mclay_list_swimmer_link_requests',{target_org:org}).then(rows=>{
      const n=Array.isArray(rows)?rows.length:0;
      let badge=btn.querySelector('[data-bn-link-badge]');
      if(!n){badge?.remove();return;}
      if(!badge){badge=document.createElement('span');badge.dataset.bnLinkBadge='1';badge.className='bn-link-badge';btn.append(badge);}
      badge.textContent=String(n);
    }).catch(()=>{});
  }
  function linkRequestsModal(){
    const org=M.cloud?.org?.()||M.state?.settings?.organisationId;
    const host=document.querySelector('#modalHost')||document.body,wrap=document.createElement('div');
    wrap.className='modal-backdrop';wrap.dataset.bnLinkRequests='1';
    wrap.innerHTML=`<div class="bn-access-modal"><div class="eyebrow">SWIMMER JOIN REQUESTS</div><h2>Swimmer-requested access</h2><p class="muted">Share this link or QR with your squad while trialling -- a swimmer signs in with their own email, picks themselves off the roster, and you approve or decline below. Knowing the link only lets someone ask; it never grants access by itself.</p><div class="bn-qr" data-bn-link-qr><span class="muted">Loading…</span></div><div class="bn-access-url" data-bn-link-url hidden></div><div class="bn-access-actions"><button data-bn-link-copy hidden>Copy link</button><button class="danger" data-bn-link-rotate>New link</button><button data-bn-link-close>Close</button></div><p class="bn-access-status" data-bn-link-status></p><div class="bn-real-account"><div class="eyebrow">PENDING REQUESTS</div><div class="bn-link-requests" data-bn-link-list><p class="muted">Loading…</p></div></div></div>`;
    host.append(wrap);M.nav?.openLayer?.('modal');
    const status=wrap.querySelector('[data-bn-link-status]'),qr=wrap.querySelector('[data-bn-link-qr]'),urlBox=wrap.querySelector('[data-bn-link-url]'),copyBtn=wrap.querySelector('[data-bn-link-copy]'),rotateBtn=wrap.querySelector('[data-bn-link-rotate]'),list=wrap.querySelector('[data-bn-link-list]');
    let activeUrl='';
    const setStatus=(msg,kind='')=>{status.textContent=msg;status.className=`bn-access-status ${kind}`};
    const closeModal=()=>{wrap.remove();M.nav?.dismissLayer?.();};
    wrap.querySelector('[data-bn-link-close]').onclick=closeModal;
    function showCode(code){
      const link=new URL('swimmer-portal.html',location.href);link.searchParams.set('join',code);
      activeUrl=link.toString();
      urlBox.hidden=false;urlBox.textContent=activeUrl;copyBtn.hidden=false;
      try{drawQr(qr,activeUrl,240,240);}catch{qr.innerHTML='<span class="muted">QR not available -- use Copy link</span>';}
    }
    async function loadRequests(){
      if(!org)return;
      list.innerHTML='<p class="muted">Loading…</p>';
      try{
        const rows=await rpc('mclay_list_swimmer_link_requests',{target_org:org});
        if(!Array.isArray(rows)||!rows.length){list.innerHTML='<p class="muted">No pending requests.</p>';return;}
        list.innerHTML='';
        rows.forEach(r=>{
          const row=document.createElement('div');row.className='bn-link-row';
          row.innerHTML=`<div class="bn-link-row-name">${esc(r.athlete_full_name||'(unknown swimmer)')}</div><div class="bn-link-row-email muted">${esc(r.requester_email||'')}</div><div class="bn-link-row-actions"><button class="primary" data-approve>Approve</button><button class="danger" data-decline>Decline</button></div>`;
          row.querySelector('[data-approve]').onclick=()=>decide(r.request_id,true,row);
          row.querySelector('[data-decline]').onclick=()=>decide(r.request_id,false,row);
          list.append(row);
        });
      }catch(err){list.innerHTML=`<p class="muted">${esc(err?.message||String(err))}</p>`;}
    }
    async function decide(requestId,approve,row){
      const btns=row.querySelectorAll('button');btns.forEach(b=>b.disabled=true);
      try{await rpc('mclay_decide_swimmer_link_request',{request_id:requestId,approve});row.remove();if(!list.children.length)list.innerHTML='<p class="muted">No pending requests.</p>';}
      catch(err){setStatus(err?.message||String(err),'error');btns.forEach(b=>b.disabled=false);}
    }
    rotateBtn.onclick=async()=>{
      if(rotateBtn.disabled||!org)return;rotateBtn.disabled=true;setStatus('Getting a new link… the old one stops working.');
      try{const code=await rpc('mclay_rotate_org_join_code',{target_org:org});showCode(code);setStatus('New link ready.','ok');}
      catch(err){setStatus(err?.message||String(err),'error');}
      finally{rotateBtn.disabled=false;}
    };
    copyBtn.onclick=async()=>{if(!activeUrl)return;try{await navigator.clipboard.writeText(activeUrl);setStatus('Link copied.','ok');}catch{setStatus('Copy failed — use the QR code.','error');}};
    if(!org){setStatus('Organisation not loaded on this device yet.','error');qr.innerHTML='<span class="muted">—</span>';return;}
    rpc('mclay_org_join_code',{target_org:org}).then(showCode).catch(err=>{setStatus(err?.message||String(err),'error');qr.innerHTML='<span class="muted">—</span>';});
    loadRequests();
  }
  function installLinkRequestsButton(){
    if((M.access?.role?.()||'owner')!=='owner')return;
    const head=document.querySelector('#athletesView .cn-owner-actions')||document.querySelector('#athletesView .perf-head .hub-actions')||document.querySelector('#athletesView .perf-head');
    if(!head)return;
    let b=head.querySelector('[data-bn-link-requests]');
    if(!b){b=document.createElement('button');b.dataset.bnLinkRequests='1';b.className='bn-access-btn';b.textContent='Join requests';b.onclick=()=>linkRequestsModal();head.append(b);}
    linkRequestsBadge(b);
  }
  function installButton(){if((M.access?.role?.()||'owner')!=='owner')return;const a=selected(),head=document.querySelector('#athletesView .cn-owner-actions')||document.querySelector('#athletesView .perf-head .hub-actions')||document.querySelector('#athletesView .perf-head');if(!a||!head||head.querySelector('[data-bn-access]'))return;const b=document.createElement('button');b.dataset.bnAccess='1';b.className='bn-access-btn';b.textContent='Swimmer access';b.title='Give this swimmer access to their app';b.onclick=()=>modal(a);head.append(b);}
  function install(){requestAnimationFrame(()=>{installButton();installLinkRequestsButton();});}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
  // 14 Oct 2026 (Andy: Jordan took videos and notes for Matthew, ticked share to swimmer, and nothing reached
  // Matthew's phone). Only the owner's phone may publish to a swimmer's portal, so: a shared capture saved on the
  // owner's phone, or arriving from another coach's phone, republishes just that swimmer's shared notes. A
  // video/photo goes with a private link that lasts 14 days (renewed on every republish); the cloud folder stays
  // coaches-only.
  /* 17 Nov 2026: Kaleb's phone sent ~40 swimmer-page publishes in a second on Monday night, every one refused (owner only):
     the device role read 'owner' before his team membership had loaded. The cloud membership decides; a signed-in phone whose membership hasn't loaded yet publishes nothing. */
  const isOwner=()=>{const tm=M.state?.settings?.teamMembership;if(tm&&tm.role)return tm.role==='owner';return !M.teamAccess?.isSignedIn?.()&&(M.access?.role?.()||'owner')==='owner';};
  async function signedUrl(path){const c=cfg();if(!path||!M.cloud?.fetch)return null;try{const r=await M.cloud.fetch(`/storage/v1/object/sign/${encodeURIComponent(c.mediaBucket||'swimming-media')}/${path}`,{method:'POST',body:JSON.stringify({expiresIn:14*86400})});const u=r?.signedURL||r?.signedUrl;return u?`${c.supabaseUrl.replace(/\/$/,'')}/storage/v1${u.startsWith('/')?'':'/'}${u}`:null}catch{return null}}
  async function sharedEvidenceFor(a){const rows=evidenceRows(a);
    for(const r of rows){if(r.media_path&&['video','photo','voice'].includes(r.type))r.url=await signedUrl(r.media_path);delete r.media_path;}return rows;}
  let sharedQueue=new Set(),sharedTimer=null;const publishWorkingOnSoonAt=new Map();/* opening a swimmer on the owner's phone refreshes their portal card, at most every 10 minutes */
  function publishShared(ids){if(!isOwner())return;for(const id of [].concat(ids||[]))if(id)sharedQueue.add(String(id));clearTimeout(sharedTimer);sharedTimer=setTimeout(async()=>{const list=[...sharedQueue];sharedQueue=new Set();
    for(const id of list){const a=(M.state.athletes||[]).find(x=>String(x.id)===id);if(!a)continue;try{await rpc('msos_publish_swimmer_payload',{p_athlete_id:id,p_payload:await (async()=>{/* 23 Nov 2026: a card that couldn't be built is left out, so the swimmer's last one stays (null used to wipe it) */const out={sharedEvidence:await sharedEvidenceFor(a),publishedAt:new Date().toISOString()};const wo=M.raceElementsUI?.portalWorkingOn?.(a);if(wo)out.workingOn=wo;const st=M.swimmerStory?.forPayload?.(a);if(st)out.story=st;return out;})()});}catch{}await new Promise(r=>setTimeout(r,0));}},1500);}
  const capIds=c=>[c?.athlete_id,...(c?.athlete_ids||[])].filter(Boolean);
  (function installSharedCaptureHook(){const C=M.cloud;if(!C?.stageCapture||C.stageCapture.__msosShared)return;const prev=C.stageCapture;
    const wrapped=cap=>{const r=prev(cap);/* 17 Dec 2026: swimmers see feedback live, so a typed note gets its clean wording straight away, on whichever coach's phone wrote it */try{if(M.swimmerCues?.needsTidy?.(cap))setTimeout(()=>{M.swimmerCues.tidyBacklog(cap.id).catch(()=>{});},1200);}catch{}try{if(['shared','swimmer'].includes(String(cap?.audience||''))||cap?._wasShared)publishShared(capIds(cap));if(cap)cap._wasShared=['shared','swimmer'].includes(String(cap.audience||''));}catch{}return r};
    wrapped.__msosShared=true;C.stageCapture=wrapped;})();
  // Results, T400s and the training record for swimmers who actually have the app: rebuilt in the background on
  // the owner's phone, one swimmer per call, each at most every 6 hours (the session-save publish no longer
  // touches them).
  // 22 Nov 2026 (freeze recorder, Andy's phone, Sun 19:57: 11s stuck while he opened the calendar, 6.5s of it this
  // background rebuild of Matthew's portal page): it is background work, so it never runs while the coach is using the
  // app poolside or has touched the screen in the last 20 seconds, and it doesn't rebuild a swimmer whose results,
  // tests, notes and attendance haven't changed since the last publish.
  let lastInputAt=0;for(const t of['pointerdown','keydown','touchstart','scroll'])try{document.addEventListener(t,()=>{lastInputAt=Date.now()},{capture:true,passive:true})}catch{}
  const POOLSIDE=new Set(['board','roll','times','tv','meet']);
  const coachBusy=()=>POOLSIDE.has(String(M.state?.settings?.view||''))||Date.now()-lastInputAt<20000||document.hidden;
  const portalSig=a=>{const st=M.state||{},id=String(a.id),n=(rows,f)=>(rows||[]).reduce((k,r)=>k+(f(r)?1:0),0);
    let wk='';try{wk=M.swimmerReport?.period?.('week')?.start||''}catch{}
    return['w3'/* 17 Dec 2026: clean cues */,'w2'/* 23 Nov 2026: one fresh publish each, to put back a working-on card a null publish wiped */,wk/* 7 Dec 2026: a new week = a new report */,st.settings?.evidenceRevision||0,n(st.resultsEventHistory,r=>String(r.athlete_id)===id),n(st.coachResults,r=>String(r.athlete_id)===id),n(st.trainingTestResults,r=>String(r.athlete_id)===id),n(st.captures,c=>ownCapture(c,a)),(()=>{try{return M.swimmerCues?.signature?.(a)||0}catch{return 0}})(),n(st.attendance,r=>String(r.athlete_id)===id)].join('|')};
  async function refreshAppSwimmers(){if(!isOwner()||!M.cloud?.ready?.()||refreshAppSwimmers.busy||coachBusy())return null;refreshAppSwimmers.busy=true;
    try{try{await M.swimmerCues?.tidyBacklog?.();}catch{}const rows=await rpc('msos_owner_swimmer_access',{});const st=M.state.settings,done=st.portalFullAt||(st.portalFullAt={}),sigs=st.portalFullSig||(st.portalFullSig={}),now=Date.now();
      const due=(Array.isArray(rows)?rows:[]).filter(r=>r.devices>0||r.has_account).map(r=>({r,a:(M.state.athletes||[]).find(a=>String(a.id)===String(r.athlete_id))})).filter(x=>x.a)
        /* 17 Dec 2026: every 6 hours, or as soon as there is new feedback for them (it could wait most of a day) */.filter(({r,a})=>{if(now-(Date.parse(done[r.athlete_id]||'')||0)>6*3600e3)return true;const cs=st.portalCueSig||{};try{return !!M.swimmerCues&&cs[a.id]!==M.swimmerCues.signature(a);}catch{return false;}}).map(x=>x.a);
      const a=due[0];if(!a)return{refreshed:null};
      const cueSig=(()=>{try{return M.swimmerCues?.signature?.(a)}catch{return undefined}})();const sig=portalSig(a);if(sigs[a.id]===sig){done[a.id]=new Date().toISOString();M.store?.save?.(M.state);return{refreshed:null,unchanged:a.id}}
      if(coachBusy())return{refreshed:null,busy:true};/* the coach came back while the list was loading */
      const{payload,truncatedAt}=await payloadForAsync(a,()=>{});const part={performance:payload.performance,training:payload.training,tests:payload.tests,meet:payload.meet,races:payload.races,publishedAt:payload.publishedAt};
      {const order=['performance','training','tests','meet'],i=order.indexOf(truncatedAt);if(i>=0)for(const k of order.slice(i)){delete part[k];if(k==='meet')delete part.races;}}/* a stage that ran out of time is left as it was on the portal, never blanked */
      try{if(M.swimmerGoals&&Date.now()-(M.swimmerGoals.pulledAt||0)>10*60e3)await M.swimmerGoals.pull();}catch{}try{await M.drylandLogs?.pullSoon?.();}catch{}/* 20 Dec 2026: swimmer-logged dryland in their reports */try{const gl=M.goalLinks?.forSwimmer?.(a,M.state);if(gl)part.goalLinks=gl;}catch{}/* 17 Dec 2026: the sessions go too, so a new note's cue reaches the sets it fits */try{await M.sessionPrint?.ensureRaces?.(a);M.sessionPrint?.resetRaceStats?.();const sp=await sessionsPartForAsync(a,()=>{});if(sp.sessions?.length){part.session=sp.session;part.sessions=sp.sessions;}}catch{}part.sharedEvidence=await sharedEvidenceFor(a);{const wo=M.raceElementsUI?.portalWorkingOn?.(a);if(wo)part.workingOn=wo;}{const st=M.swimmerStory?.forPayload?.(a);if(st)part.story=st;}{const rp=M.swimmerReport?.forSwimmer?.(a,M.state);if(rp)part.reports=rp;}/* 7 Dec 2026: weekly and monthly reports reach the swimmers who actually have the app *//* 16 Nov 2026: "what I'm working on" on the swimmer's own phone */
      await rpc('msos_publish_swimmer_payload',{p_athlete_id:String(a.id),p_payload:part});done[a.id]=new Date().toISOString();if(!truncatedAt)sigs[a.id]=sig;(st.portalCueSig||(st.portalCueSig={}))[a.id]=cueSig;M.store?.save?.(M.state);return{refreshed:a.id,truncatedAt};
    }catch(e){return{error:e?.message||String(e)}}finally{refreshAppSwimmers.busy=false}}
  // 14 Dec 2026 (holiday emails to every family): which swimmers actually have the swimmer app (a device or an account), so a
  // programme only tells the families who have it that the sessions are also on the app. Cached 10 min; null when unknown.
  let appIds=null,appAt=0;X.appSwimmerIds=async()=>{if(appIds&&Date.now()-appAt<600e3)return appIds;if(!isOwner()||!M.cloud?.ready?.())return appIds;
    try{const rows=await rpc('msos_owner_swimmer_access',{});appIds=new Set((Array.isArray(rows)?rows:[]).filter(r=>r.devices>0||r.has_account).map(r=>String(r.athlete_id)));appAt=Date.now();}catch{}return appIds;};
  X.publishWorkingOn=publishShared;X.publishWorkingOnSoon=a=>{if(!a?.id||!isOwner())return false;const k=String(a.id),last=publishWorkingOnSoonAt.get(k)||0;if(Date.now()-last<10*60e3)return false;publishWorkingOnSoonAt.set(k,Date.now());publishShared(k);return true;};X.publishShared=publishShared;X.sharedEvidenceFor=sharedEvidenceFor;X.refreshAppSwimmers=refreshAppSwimmers;
  X.sessionsForAsync=sessionsForAsync;X.openJoinRequests=()=>linkRequestsModal();X.publishSessionsToSquads=publishSessionsToSquads;X.publishSessionsToAthletes=publishSessionsToAthletes;X.PUBLISH_AHEAD=PUBLISH_AHEAD;X.payloadFor=payloadFor;X.corePayloadFor=corePayloadFor;X.safeSession=safeSession;X.safeSessionWhy=safeSessionWhy;X.sessionsFor=sessionsFor;X.safePerformance=safePerformance;X.safeTests=safeTests;X.safeMeet=safeMeet;X.safeRaces=safeRaces;X.sessionActionsFor=sessionActionsFor;X.verifySessionInteractionLayer=verifySessionInteractionLayer;X.acknowledgeSessionAction=acknowledgeSessionAction;X.rpc=rpc;X.installButton=installButton;X.qrEncode=qrEncode;X.drawQr=drawQr;X.athletesForSquads=athletesForSquads;X.autoPublishSessionToSwimmers=autoPublishSessionToSwimmers;X.payloadForAsync=payloadForAsync;X.sessionsPartFor=sessionsPartFor;X.safeTraining=safeTraining;X.ownCapture=ownCapture;X.athletesFromResultRows=athletesFromResultRows;X.republishFullPayloadFor=republishFullPayloadFor;X.RESULT_IMPORT_TYPES=RESULT_IMPORT_TYPES;X.realAccountSectionHtml=realAccountSectionHtml;X.bindRealAccountSection=bindRealAccountSection;X.installLinkRequestsButton=installLinkRequestsButton;X.linkRequestsModal=linkRequestsModal;X.linkRequestsBadge=linkRequestsBadge;
})(globalThis);
