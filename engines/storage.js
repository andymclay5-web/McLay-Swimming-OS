'use strict';
(function(g){
  const M=g.MSOS4;if(!M?.store)return;
  const S=M.storageEngine={build:'v4-storage-owner-planning-restore-20261011'};
  const DB='mclay_swimming_v4_operational_state',STORE='state',KEY='latest',UI_KEY='mclay_swimming_os_v4_ui',GUARDIAN_KEY='guardian';
  let ready=false,hydrateDone=false,writeTimer=0,writeRunning=false,writeAgain=false,compactAfterPending=false,metaTimer=0,uiCache=null,knownAttendance=new Map(),persistWaiters=[],meetCompactSignature='';
  const now=()=>M.util?.now?.()||new Date().toISOString();
  const attendanceKey=r=>`${r.session_id||r.sessionId}|${r.athlete_id||r.athleteId}`;
  const sessionCount=s=>Object.keys(s?.canonicalSessions||{}).length;
  const safeClone=v=>{try{return structuredClone(v)}catch{try{return JSON.parse(JSON.stringify(v))}catch{return v}}};

  function openDb(){return new Promise((resolve,reject)=>{try{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE)};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||new Error('IndexedDB open failed'))}catch(e){reject(e)}})}
  // Real coaching failure this instruments (Andy's "QR stopping at 5/5 0s" reports, 13-14 Sept 2026): every
  // avenue that would normally explain a frozen status ticker and an unresponsive Close button -- a slow or
  // hung Supabase network call, a huge training_test_types table, an expensive RLS policy, a duplicate stacked
  // modal -- was checked directly against Andy's real project/database and a real Chromium reproduction, and
  // none of them reproduce it: a genuinely-hung network request still lets the 1-second ticker and Close button
  // work normally, because JS timers and click handlers are independent of a pending fetch(). The one thing
  // that WOULD explain a true main-thread freeze (both the ticker and clicks stop firing) is the browser's own
  // IndexedDB put() call, which the spec requires to structurally clone its value SYNCHRONOUSLY before the
  // (async) disk write even begins -- and M.store.save() writes the FULL, uncompacted M.state (all sessions,
  // results, and the "Pending v4 writes" queue, which only grows while cloud sync stays off) to IndexedDB on
  // almost every action, ~40ms after each change. If that full-state clone is slow on Andy's phone, it would
  // freeze the whole page for exactly as long as the clone takes, regardless of which swimmer or which modal
  // happens to be open at the time -- matching "every swimmer, every time" exactly. This records how long the
  // synchronous put() hand-off itself takes (lastPutSyncMs) so the next report carries a real number instead of
  // another guess.
  async function putRecord(key,value){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');const t0=Date.now();tx.objectStore(STORE).put(value,key);if(key===KEY)S.lastPutSyncMs=Date.now()-t0;tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>{const e=tx.error;db.close();reject(e||new Error('IndexedDB write failed'))};tx.onabort=()=>{const e=tx.error;db.close();reject(e||new Error('IndexedDB write aborted'))}})}
  async function getRecord(key){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),q=tx.objectStore(STORE).get(key);q.onsuccess=()=>{const v=q.result||null;db.close();resolve(v)};q.onerror=()=>{const e=q.error;db.close();reject(e||new Error('IndexedDB read failed'))}})}
  async function getFull(){return getRecord(KEY)}

  function ensurePresence(state){state.attendance=state.attendance||[];state.presenceEvents=state.presenceEvents||[];state.attendanceSnapshots=state.attendanceSnapshots||{};const next=new Map(),touched=new Set();for(const r of state.attendance){const sid=r?.session_id||r?.sessionId,aid=r?.athlete_id||r?.athleteId;if(!sid||!aid)continue;const k=attendanceKey(r),sig=`${r.status||''}|${r.updated_at||''}`;next.set(k,sig);if(knownAttendance.get(k)!==undefined&&knownAttendance.get(k)!==sig){state.presenceEvents.push({id:M.util?.uid?.('presence')||`presence-${Date.now()}-${Math.random()}`,session_id:sid,athlete_id:aid,status:r.status||'absent',at:r.updated_at||now(),source:'attendance_change'});touched.add(sid)}}knownAttendance=next;for(const sid of touched){const rows=state.attendance.filter(x=>(x.session_id||x.sessionId)===sid),present=rows.filter(x=>['present','modified','late'].includes(String(x.status||'').toLowerCase()));state.attendanceSnapshots[sid]={session_id:sid,rows:safeClone(rows),present_ids:present.map(x=>x.athlete_id||x.athleteId),count:present.length,source:'attendance_change',updated_at:now()}}}

  /* While you were away: what the coach has seen is the union of this device's saved record and this run's -- a copy of
     settings restored from the full save can be older, and must never wipe what he already acknowledged. Kept 90 days. */
  function mergeSeen(a,b){const out={},cut=Date.now()-90*864e5;for(const src of [a,b])if(src&&typeof src==='object')for(const[k,v]of Object.entries(src)){const t=Date.parse(v||'');if(Number.isFinite(t)&&t<cut)continue;if(!out[k]||String(v)>String(out[k]))out[k]=v;}return out}
  function uiSnapshot(state=M.state){const s=state?.settings||{};return{selectedSessionId:s.selectedSessionId||'',selectedAthleteId:s.selectedAthleteId||'',selectedSwimmerId:s.selectedSwimmerId||'',loopAthleteTab:s.loopAthleteTab||'performance',pathwayCourse:s.pathwayCourse||'SCM',boardFocusMode:s.boardFocusMode!==false,t400Stroke:s.t400Stroke||'Freestyle',t400PreferredAthleteId:s.t400PreferredAthleteId||'',v4TimingMode:s.v4TimingMode||'t400',reportScope:s.reportScope||'squad',reportDays:s.reportDays===undefined?7:Number(s.reportDays),reportCourse:s.reportCourse||s.pathwayCourse||'SCM',reportSquad:s.reportSquad||'',reportAthleteId:s.reportAthleteId||'',currentMeetId:s.currentMeetId||'',awaySeen:mergeSeen(readUi()?.awaySeen,s.awaySeen),/* 16 Nov 2026: what the coach has already seen in While you were away survives closing the app */savedAt:Date.now()}}
  function writeUiLater(){if(metaTimer)return;metaTimer=setTimeout(()=>{metaTimer=0;try{localStorage.setItem(UI_KEY,JSON.stringify(uiCache||{}));S.lastUiPersistedAt=Date.now()}catch(e){S.lastUiError=String(e?.message||e)}},0)}
  function saveUi(state=M.state){if(!ready){S.preHydrationUiSaveRequests=Number(S.preHydrationUiSaveRequests||0)+1;return true}try{uiCache=uiSnapshot(state);writeUiLater();return true}catch(e){S.lastUiError=String(e?.message||e);return false}}
  function readUi(){if(uiCache)return uiCache;try{uiCache=JSON.parse(localStorage.getItem(UI_KEY)||'null')||null}catch{uiCache=null}return uiCache}
  function applyUi(state,{operationalSavedAt=0}={}){const ui=readUi();if(!state)return;state.settings=state.settings||{};const uiSavedAt=Number(ui?.savedAt)||0,opSavedAt=Number(operationalSavedAt)||0;if(ui)for(const[k,v]of Object.entries(ui)){if(k==='savedAt'||v===undefined)continue;if(k==='selectedSessionId'&&opSavedAt>uiSavedAt)continue;state.settings[k]=v}state.settings.view='board';state.settings.expandedItemId='';state.settings.boardExpandedTargetId='';state.settings.viewScroll={};state.settings.sessionScroll={};S.sessionSelectionSource=opSavedAt>uiSavedAt?'operational':'ui'}

  function compactMeetImports(rows){return(rows||[]).slice(-12).map(row=>{const x=safeClone(row)||{};delete x.parsed;return x})}
  function compactMeetProgram(program){if(!program||typeof program!=='object')return null;const x=safeClone(program)||{};x.sources=(program.sources||[]).slice(-12).map(src=>({source_id:src?.source_id||'',added_at:src?.added_at||'',raw:String(src?.raw||'')}));return x}
  function meetDurableSignature(state){
    const d=state?.meetFieldDeck||{},imports=state?.meetImports||[],p=state?.meetProgramBA||{},sources=p.sources||[],last=imports.at?.(-1)||imports[imports.length-1]||{},ops=state?.meetOps||{},raceMap=ops.races&&typeof ops.races==='object'?ops.races:{},raceKeys=Object.keys(raceMap).sort(),evidence=Array.isArray(ops.evidence)?ops.evidence:[],lastEvidence=evidence.at?.(-1)||evidence[evidence.length-1]||{},commentaries=Array.isArray(p.commentaries)?p.commentaries:[],lastCommentary=commentaries.at?.(-1)||commentaries[commentaries.length-1]||{};
    return JSON.stringify([
      d.source_id||'',d.created_at||'',d.updated_at||'',(d.races||[]).length,
      imports.length,last.id||'',Number(last.size)||0,
      sources.length,sources.map(src=>[src?.source_id||'',String(src?.raw||'').length]),
      p.nowKey||'',p.selectedSourceId||'',Number(p.selectedEventNumber)||0,p.selectedKey||'',p.selectedAthleteId||'',p.expandedKey||'',
      commentaries.length,lastCommentary.id||'',lastCommentary.created_at||'',
      ops.selectedRaceKey||'',ops.selectedAthleteId||'',
      raceKeys.length,raceKeys.map(k=>{const r=raceMap[k]||{};return[k,r.status||'',Number(r.draft_time_seconds??r.draftTimeSeconds)||0,Number(r.official_result_seconds??r.officialResultSeconds)||0,r.timer_running===true?1:0,r.timer_started_at||r.started_at||'',r.updated_at||'']}),
      evidence.length,lastEvidence.id||'',lastEvidence.created_at||''
    ])
  }
  function compact(state){const sid=state?.settings?.selectedSessionId||'',sessions={};if(sid&&state?.canonicalSessions?.[sid])sessions[sid]=state.canonicalSessions[sid];return{schema:4,build:M.BUILD,canonicalSessions:sessions,athletes:state?.athletes||[],attendance:(state?.attendance||[]).filter(x=>!sid||(x.session_id||x.sessionId)===sid).slice(-300),trainingTestTypes:state?.trainingTestTypes||state?.training_test_types||[],trainingTestResults:(state?.trainingTestResults||state?.training_test_results||[]).slice(-120),adaptationProfiles:state?.adaptationProfiles||state?.athlete_adaptation_profiles||[],adaptationOverrides:(state?.adaptationOverrides||[]).filter(x=>x?.active!==false&&(!sid||!x.sessionId||x.sessionId===sid)).slice(-200),meetFieldDeck:safeClone(state?.meetFieldDeck||null),meetImports:compactMeetImports(state?.meetImports),meetOps:safeClone(state?.meetOps||null),meetProgramBA:compactMeetProgram(state?.meetProgramBA),meets:(state?.meets||[]).slice(-12),meetEntries:(state?.meetEntries||[]).slice(-600),meetRaces:(state?.meetRaces||[]).slice(-600),meetEvidence:(state?.meetEvidence||[]).slice(-600),settings:{...(state?.settings||{}),storageMode:'indexeddb',storageCompacted:true},guardian:{runs:(state?.guardian?.runs||[]).slice(-1)}}}
  function scheduleCompactRecovery(state){const run=()=>{const t0=Date.now();try{localStorage.setItem(M.STORAGE_KEY,JSON.stringify(compact(state)));S.lastMeetCompactSignature=meetDurableSignature(state);S.lastCompactPersistedAt=Date.now()}catch(e){S.lastCompactError=String(e?.message||e)}finally{S.lastCompactDurationMs=Date.now()-t0}};if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:4000});else setTimeout(run,1800)}
  function publish(state){try{M.live?.publishState?.(state)}catch{}}
  function acknowledgeRevision(revision){const r=Number(revision)||0;S.lastPersistedRevision=Math.max(Number(S.lastPersistedRevision)||0,r);if(r>=Number(M.state?.settings?.storageRevision||0))S.lastPersistedAt=Date.now();const keep=[];for(const w of persistWaiters){if(r>=w.revision)w.resolve(r);else keep.push(w)}persistWaiters=keep;}
  function whenPersisted(revision){const r=Number(revision)||0;if((Number(S.lastPersistedRevision)||0)>=r)return Promise.resolve(Number(S.lastPersistedRevision)||0);return new Promise((resolve,reject)=>persistWaiters.push({revision:r,resolve,reject}));}
  async function persistLatest(){if(writeRunning){writeAgain=true;return}writeRunning=true;writeAgain=false;const doCompact=compactAfterPending;compactAfterPending=false;const t0=Date.now();try{const state=M.state;if(!state)return;const revision=Number(state.settings?.storageRevision||0),savedAt=Date.now();await putRecord(KEY,{savedAt,revision,payload:state});S.lastPersistTotalMs=Date.now()-t0;acknowledgeRevision(revision);S.lastOperationalSavedAt=savedAt;S.lastError='';if(doCompact)scheduleCompactRecovery(state)}catch(e){S.lastPersistTotalMs=Date.now()-t0;S.lastError=String(e?.message||e)}finally{writeRunning=false;if(writeAgain)scheduleFull(0)}}
  function scheduleFull(delay=60,{compactAfter=false}={}){if(compactAfter)compactAfterPending=true;if(!ready){S.preHydrationScheduleRequests=Number(S.preHydrationScheduleRequests||0)+1;return true}if(writeRunning)writeAgain=true;if(writeTimer){clearTimeout(writeTimer);writeTimer=0}writeTimer=setTimeout(()=>{writeTimer=0;persistLatest()},Math.max(0,delay));return true}

  M.store.save=state=>{if(state!==M.state){S.blockedForeignStateSaves=Number(S.blockedForeignStateSaves||0)+1;return state}state.build=M.BUILD;state.settings=state.settings||{};ensurePresence(state);if(!ready){S.preHydrationSaveRequests=Number(S.preHydrationSaveRequests||0)+1;return state}if(M.live&&!M.live.suppress)state.settings.liveRevision=Number(state.settings.liveRevision||0)+1;state.settings.storageRevision=Number(state.settings.storageRevision||0)+1;state.settings.storageMode='indexeddb';const nextMeetSig=meetDurableSignature(state),meetChanged=nextMeetSig!==meetCompactSignature;meetCompactSignature=nextMeetSig;if(meetChanged){S.lastCompactPersistedAt=0;S.pendingMeetCompactSignature=nextMeetSig}scheduleFull(40,{compactAfter:meetChanged});saveUi(state);publish(state);return state};

  function guardianShape(result){return{ok:result?.ok===true,passed:Number(result?.passed)||0,total:Number(result?.total)||0,at:result?.at||now(),build:String(result?.build||M.BUILD||''),contract:String(result?.contract||''),tests:Array.isArray(result?.tests)?result.tests.slice(0,12).map(t=>({name:String(t?.name||''),ok:t?.ok===true,detail:String(t?.detail||'').slice(0,280)})):[]}}
  function saveGuardianResult(result){const row=guardianShape(result);M.state.guardian=M.state.guardian&&typeof M.state.guardian==='object'?M.state.guardian:{runs:[]};M.state.guardian.runs=[...(M.state.guardian.runs||[]),row].slice(-3);putRecord(GUARDIAN_KEY,{savedAt:Date.now(),payload:{runs:M.state.guardian.runs}}).catch(e=>S.lastGuardianError=String(e?.message||e));return row}
  async function loadGuardian(){try{const r=await getRecord(GUARDIAN_KEY);if(Array.isArray(r?.payload?.runs)){M.state.guardian=M.state.guardian||{runs:[]};M.state.guardian.runs=r.payload.runs.slice(-3)}}catch(e){S.lastGuardianError=String(e?.message||e)}}

  function mergeMissingById(dest,src){const out=Array.isArray(dest)?dest:[],seen=new Set(out.map(x=>x?.id).filter(Boolean));for(const row of src||[])if(row?.id&&!seen.has(row.id)){out.push(safeClone(row));seen.add(row.id)}return out}
  // 10 Dec 2026 (Andy: "My changes to swimmers squads or active status didn't save ... reverted back"). On a normal
  // reopen the page is already live when the full copy loads, and the merge above only ADDED rows the quick local copy
  // lacked -- an existing row always kept the quick copy's version. The quick copy is rewritten only when the meet
  // signature changes, so it is usually older: every edit to an existing swimmer (squad, Left, name, birth date) --
  // and to an existing Roll mark, modification profile or override -- came back as it was. Reproduced: edit, wait for
  // the full write, reopen -> old squad. Now, for a row in both copies, the newer one by its own edit stamp wins; with
  // no stamps, the full copy wins when it is the newer save overall. A row the coach changed during this page load
  // carries a newer stamp (and makes the quick copy the newer save), so it is kept.
  const stampOf=x=>{const v=Date.parse(x?.updated_at||x?.updatedAt||x?.modified_at||x?.marked_at||'');return Number.isFinite(v)?v:0};
  function mergeNewerById(dest,src,{fullNotOlder=false,keyOf=x=>x?.id}={}){const out=Array.isArray(dest)?dest:[],at=new Map();out.forEach((x,i)=>{const k=keyOf(x);if(k)at.set(k,i)});
    for(const row of src||[]){const k=keyOf(row);if(!k)continue;if(!at.has(k)){out.push(safeClone(row));at.set(k,out.length-1);continue}
      const i=at.get(k),cur=out[i],a=stampOf(cur),b=stampOf(row);if(b>a||(b===a&&fullNotOlder&&JSON.stringify(cur)!==JSON.stringify(row)))out[i]=safeClone(row);}
    return out}
  S.mergeNewerById=mergeNewerById;
  function mergeAttendanceMissing(dest,src){const out=Array.isArray(dest)?dest:[],seen=new Set(out.map(attendanceKey));for(const row of src||[]){const k=attendanceKey(row);if(k&&!seen.has(k)){out.push(safeClone(row));seen.add(k)}}return out}
  function mergeBackgroundDurable(local,full,{fullNotOlder=false}={}){
    if(full?.settings)for(const k of['activeRole','activeUserAthleteId','assistantId','assistantPermissions','assistantSquads','roleBindingVersion','roleBindingKind','roleBindingAthleteId'])if(full.settings[k]!==undefined){local.settings=local.settings||{};local.settings[k]=safeClone(full.settings[k])}
    local.canonicalSessions=local.canonicalSessions||{};for(const[id,s]of Object.entries(full?.canonicalSessions||{}))if(!local.canonicalSessions[id])local.canonicalSessions[id]=safeClone(s);
    local.athletes=mergeNewerById(local.athletes,full?.athletes,{fullNotOlder});local.attendance=mergeNewerById(local.attendance,full?.attendance,{fullNotOlder,keyOf:r=>(r?.session_id||r?.sessionId)&&(r?.athlete_id||r?.athleteId)?attendanceKey(r):''});
    for(const key of ['captures','timedSets','trainingTestTypes','trainingTestResults','adaptationProfiles','coachResults','athleteAchievements','adaptationOverrides','meets','meetEntries','meetRaces','meetEvidence'])local[key]=mergeNewerById(local[key],full?.[key],{fullNotOlder});
    for(const key of ['pending','presenceEvents'])local[key]=mergeMissingById(local[key],full?.[key]);
    local.attendanceSnapshots=local.attendanceSnapshots||{};for(const[k,v]of Object.entries(full?.attendanceSnapshots||{}))if(local.attendanceSnapshots[k]===undefined)local.attendanceSnapshots[k]=safeClone(v);
    /* 8 Dec 2026 (the intermittent meet acceptance failure, caught by its diagnostic: after a reopen the current meet
       programme had 1 source while its saved workspace had 2, and switching meets then saved the short one over it).
       The quick local copy is written only when its meet signature changes, so it can lag the full copy. Meet state is
       not live training state: when the full copy is at least as new as the quick one, the full copy's meet state is
       the record and replaces the quick copy's. A quick copy newer than the full one (a full write that never landed)
       is kept. */
    for(const key of ['meetFieldDeck','meetOps','meetProgramBA']){if(full?.[key]==null)continue;if(local[key]==null||fullNotOlder)local[key]=safeClone(full[key]);}
    if((local.meetImports||[]).length===0&&Array.isArray(full?.meetImports))local.meetImports=safeClone(full.meetImports);
    S.restoredPlanning=mergePlanningAndReference(local,full);
    S.backgroundHydrationMerged=true;return local;
  }
  // 11 Oct 2026, Andy: "the plans not set. I've done a season plan and confirmed the weekly." Root cause: on a
  // normal page load the app is already live when this hydration runs, so only the operational keys above were
  // restored -- everything the coach set up in Data & References (season plan, weekly plan, published calendar,
  // standards, base times, standard timetable, standing weekly template, phase cycle) and the data registry that
  // records which version is active were silently dropped on every reload, and the old Winter 2026 seed took
  // their place. These are coach-authored planning records, not background sync: the saved copy is the truth.
  // A version the coach activated during this page load (before hydration finished) is kept.
  const REGISTRY_FIELDS={season_plan:'seasonPlans',weekly_plan:'weeklyPlans',calendar:'publishedCalendar',swimmers:'athletes',results:'resultsEventHistory',tm_results:'resultsEventHistory',test_sets:'trainingTestTypes',test_results:'trainingTestResults',meet_schedule:'meets',meet_entries:'meetEntries',live_meet_results:'meetRaces',national_standards:'nationalStandards',meet_qualifying:'meetQualifyingTimes',wa_points:'worldAquaticsBaseTimes'};
  const PLANNING_KEYS=['weeklyTemplates','standardTimetable','standardTimetableMeta','seasonPhaseTemplate'];
  function mergePlanningAndReference(local,full){
    const restored=[],fr=full?.dataRegistry;
    if(fr&&typeof fr==='object'&&Array.isArray(fr.versions)){
      const lr=local.dataRegistry&&typeof local.dataRegistry==='object'?local.dataRegistry:{active:{},versions:[],lastImport:null};
      const touched=new Set(Object.entries(lr.active||{}).filter(([t,id])=>id&&id!==fr.active?.[t]).map(([t])=>t));
      const byId=new Map();for(const v of[...(fr.versions||[]),...(lr.versions||[])])if(v?.id)byId.set(v.id,safeClone(v));
      const active={...(fr.active||{})};for(const t of touched)active[t]=lr.active[t];
      const versions=[...byId.values()].slice(-150);for(const v of versions)if(active[v.type])v.status=v.id===active[v.type]?'active':(v.status==='active'?'superseded':v.status);
      const last=[lr.lastImport,fr.lastImport].filter(Boolean).sort((a,b)=>String(b.importedAt||'').localeCompare(String(a.importedAt||'')))[0]||null;
      local.dataRegistry={...lr,active,versions,lastImport:last};
      const types=M.dataRegistry?.TYPES||{};
      for(const t of Object.keys(fr.active||{})){if(touched.has(t)||!fr.active[t])continue;const field=types[t]?.field||REGISTRY_FIELDS[t];if(!field||full[field]===undefined)continue;
        const replace=(types[t]?.mode||(['season_plan','weekly_plan','calendar','national_standards','meet_qualifying','wa_points'].includes(t)?'replace':'upsert'))==='replace';
        if(replace)local[field]=safeClone(full[field]);else if(Array.isArray(full[field]))local[field]=mergeMissingById(local[field],full[field]);restored.push(t);}
    }
    for(const key of PLANNING_KEYS)if(full?.[key]!=null){local[key]=safeClone(full[key]);restored.push(key);}
    return restored;
  }
  function afterPlanningRestore(restored){
    if(!restored?.length)return;
    try{if(restored.includes('calendar'))M.calendar?.reset?.();}catch{}
    try{if(restored.includes('wa_points')){M.state._refs=M.state._refs||{};M.state._refs.world_aquatics_base_times=M.state.worldAquaticsBaseTimes||[];}}catch{}
    try{M.dataRegistry?.exposeStandards?.();}catch{}
    const D=M.dataRegistry;for(const t of restored){try{D?.invalidate?.(t,D?.TYPES?.[t]?.impact||['planning']);}catch{}}
  }
  function operationalAlreadyLive(){if(M.navigationEngine?.initialized===true)return true;if(typeof document==='undefined')return false;return document.readyState!=='loading'||document.body?.dataset?.msosView!==undefined}

  S.save=M.store.save;S.saveUi=saveUi;S.readUi=readUi;S.mergeSeen=mergeSeen;S.applyUi=applyUi;S.compact=compact;S.getFull=getFull;S.ensurePresence=ensurePresence;S.saveGuardianResult=saveGuardianResult;S.scheduleFull=scheduleFull;S.whenPersisted=whenPersisted;S.meetDurableSignature=meetDurableSignature;S.mergeBackgroundDurable=mergeBackgroundDurable;Object.defineProperty(S,'ready',{get:()=>ready});
  async function hydrate(){try{const row=await getFull(),local=M.state||{},live=operationalAlreadyLive();if(row?.payload){const full=row.payload,localRev=Number(local?.settings?.storageRevision||0),fullRev=Number(row.revision||full?.settings?.storageRevision||0),localSessions=sessionCount(local),fullSessions=sessionCount(full),localRicher=localSessions>fullSessions,useFull=!live&&(local?.settings?.storageMode==='indexeddb'||fullRev>=localRev)&&!localRicher;if(useFull){for(const k of Object.keys(local))delete local[k];Object.assign(local,safeClone(full));M.state=local;M.release?.ensure?.();S.hydratedFromIndexedDb=true}else if(live){mergeBackgroundDurable(local,full,{fullNotOlder:fullRev>=localRev});S.liveOperationalStatePreserved=true;/* 21 Nov 2026 (tonight's session written in the afternoon, app reopened: Board came up empty). The quick local copy can lag a just-made session; when the page is already live nothing chose a session yet, so the coach's own stored choice applies once the full copy has brought that session back. An active choice is never replaced. */{const ui=readUi(),want=ui?.selectedSessionId,cur=local.settings?.selectedSessionId;if(want&&(!cur||!local.canonicalSessions?.[cur])&&local.canonicalSessions?.[want]){local.settings=local.settings||{};local.settings.selectedSessionId=want;S.sessionSelectionSource='ui-after-live-merge'}}afterPlanningRestore(S.restoredPlanning)}else if(localRicher)S.recoveredRicherLocalState=true;S.lastPersistedRevision=fullRev}if(!live)applyUi(M.state,{operationalSavedAt:Number(row?.savedAt)||0});await loadGuardian();knownAttendance=new Map((M.state.attendance||[]).filter(x=>(x?.session_id||x?.sessionId)&&(x?.athlete_id||x?.athleteId)).map(x=>[attendanceKey(x),`${x.status||''}|${x.updated_at||''}`]));M.state.settings=M.state.settings||{};M.state.settings.storageMode='indexeddb';meetCompactSignature=meetDurableSignature(M.state);S.lastMeetCompactSignature=meetCompactSignature;ready=true;hydrateDone=true;if(!row?.payload)scheduleFull(250,{compactAfter:true})}catch(e){S.lastError=String(e?.message||e);const live=operationalAlreadyLive();if(!live)applyUi(M.state);meetCompactSignature=meetDurableSignature(M.state);S.lastMeetCompactSignature=meetCompactSignature;ready=true;hydrateDone=true}}
  S.mergeBackgroundDurable=mergeBackgroundDurable;
  S.readyPromise=hydrate();S.hydrated=()=>hydrateDone;
})(globalThis);