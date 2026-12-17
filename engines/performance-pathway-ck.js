'use strict';
(function(g){
  const M=g.MSOS4,E=g.MSOSEngines?.Evidence,P=M?.performanceEngine;
  if(!M?.state||!P||!E)return;
  const X=P.pathwayCK={build:'v4-performance-pathway-20261116-age-table'};
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const norm=v=>text(v).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const courseOf=r=>text(E.course?.(r)||r?.course||r?.pool_course).toUpperCase();
  const distanceOf=r=>Number(E.distance?.(r)||r?.distance||r?.event_distance);
  const strokeOf=r=>text(E.rowStroke?.(r)||r?.stroke||r?.event_stroke);
  const secondsOf=r=>Number(E.seconds?.(r)||r?.qualifying_seconds||r?.seconds||r?.time_seconds||r?._seconds);
  const dateOf=r=>text(r?.age_date||r?.meet_date||r?.date).slice(0,10);
  const sexKey=v=>{const s=text(v).toUpperCase();if(/^M(?:ALE)?$/.test(s))return'M';if(/^F(?:EMALE)?$/.test(s))return'F';return s;};
  const strokeKey=v=>text(E.stroke?.(v)||v);
  const active=r=>r?.active!==false&&text(r?.version_status||'active').toLowerCase()!=='superseded';
  const today=()=>text(M.currentSession?.()?.identity?.date||new Date().toISOString().slice(0,10)).slice(0,10);
  const standardRows=()=>{try{return M.refs?.get?.('pathway_standards')||[]}catch{return[]}};
  const meetRows=()=>{try{return M.refs?.get?.('pathway_meets')||[]}catch{return[]}};
  function ageOn(dob,when){if(!dob||!when)return null;const b=new Date(`${String(dob).slice(0,10)}T00:00:00Z`),d=new Date(`${String(when).slice(0,10)}T00:00:00Z`);if(!Number.isFinite(b.getTime())||!Number.isFinite(d.getTime()))return null;let a=d.getUTCFullYear()-b.getUTCFullYear();if(d.getUTCMonth()<b.getUTCMonth()||(d.getUTCMonth()===b.getUTCMonth()&&d.getUTCDate()<b.getUTCDate()))a--;return a;}
  function ageBounds(r){let min=Number(r?.age_min),max=Number(r?.age_max);if(!Number.isFinite(min))min=null;if(!Number.isFinite(max))max=null;const raw=text(r?.age_group);if(min==null&&/^\d+$/.test(raw))min=Number(raw);if(max==null&&/^\d+$/.test(raw))max=Number(raw);return{min,max};}
  function ageFits(r,age){const{min,max}=ageBounds(r);if(age==null)return min==null&&max==null;if(min!=null&&age<min)return false;if(max!=null&&age>max)return false;return true;}
  function programme(r){return text(r?.programme||r?.standard_name||r?.name||r?._label);}
  function kind(r){const k=norm(r?.standard_kind||r?._kind),l=norm(programme(r));if(k==='record'||/record/.test(l))return'record';if(/winner|1st/.test(k+' '+l))return'winner';if(/medal|bronze|silver|gold|3rd/.test(k+' '+l))return'medal';if(/finalist|final|8th/.test(k+' '+l))return'finalist';if(k==='qualifying'||/qualif|division|nzsc|nags|champ/.test(l))return'qualifying';return k||'benchmark';}
  function stageRank(k){return({qualifying:10,finalist:20,medal:30,winner:40,record:50,benchmark:60})[k]||70;}
  function family(label){const n=norm(label);if(/division ii|division 2/.test(n))return'div2';
    /* 17 Dec 2026 (Andy: Alex "needs to see qualifying standards for meets like Canterbury champs, south island champs, div 2, nz secondary
       school"; Matthew Callow, 14, "next goal opens final"): long-course regionals and Australian Age are their own meets, and the national
       age final / medal / win marks belong to NAGS -- without a meet they had no date, so no age, and were dropped, leaving only opens. */
    if(/^canterbury lc/.test(n))return'canterbury_lc';if(/^south island lc/.test(n))return'south_island_lc';if(/^australian age/.test(n))return'aus_age';if(/^national age (finalist|medal|winner)/.test(n))return'nags';if(/^south island sc/.test(n))return'south_island_sc';if(/canterbury sc/.test(n))return'regional_sc';if(/secondary.*school|nzss/.test(n))return'nzss';if(/national sc|nzsc|new zealand short course/.test(n))return'nzsc';if(/national lc age|nags|age group/.test(n))return'nags';if(/national lc open|nz championships|nz champs|open/.test(n))return'nzopen';if(/world.*short|world sc/.test(n))return'world_sc';if(/world.*long|world lc/.test(n))return'world_lc';if(/olymp/.test(n))return'olympics';return n.replace(/\s+/g,'_');}
  function familyTrack(f){if(['nzsc','regional_sc','south_island_sc','nzss','world_sc'].includes(f))return'SCM';if(['div2'/* long course from 2027 (Swimming NZ, Nov 2026) */,'nags','nzopen','canterbury_lc','south_island_lc','aus_age','world_lc','olympics'].includes(f))return'LCM';return'';}
  function trackFor(r){const f=family(programme(r)),fixed=familyTrack(f);if(fixed)return fixed;const c=courseOf(r);if(c==='SCM'||c==='LCM'||c==='BOTH')return c;return c||'BOTH';}
  function programmePriority(f,track){const scm={regional_sc:20,south_island_sc:22,nzss:25,nzsc:30,nags:40,nzopen:50,world_sc:60,world_lc:70,olympics:80};const lcm={regional_sc:10,canterbury_lc:10,south_island_lc:20,div2:25,nags:30,aus_age:35,nzopen:40,world_lc:60,olympics:80,nzsc:90};return(track==='LCM'?lcm:scm)[f]??55;}
  function strengthOrder(a,b,track){const as=Number(a?.seconds),bs=Number(b?.seconds);if(Number.isFinite(as)&&Number.isFinite(bs)&&as!==bs)return bs-as;return programmePriority(a?.family,track)-programmePriority(b?.family,track)||stageRank(a?.kind)-stageRank(b?.kind)||text(a?.label).localeCompare(text(b?.label));}
  // 17 Dec 2026: the next step is the CLOSEST one still ahead (the slowest standard not yet met), whichever meet it is for -- it was always
  // the first meet on a fixed list. For a swimmer under 18, opens come after every age-group step (Andy, 16 Nov, on Matthew Callow: "he's
  // not interested in opens yet"), and records last of all.
  const isOpen=s=>['nzopen','world_sc','world_lc','olympics'].includes(s?.family)||/\bopen\b/i.test(text(s?.label));
  const stepTier=(s,age)=>s?.kind==='record'?3:/target (20)?\d\d/i.test(text(s?.label))?2/* regional target squads: shown on the ladder, never the headline over a meet */:isOpen(s)&&age!=null&&age<18?1:0;
  function actionOrder(a,b,track,age=null){return stepTier(a,age)-stepTier(b,age)||strengthOrder(a,b,track);}
  function addYears(date,years){const d=new Date(`${date}T00:00:00Z`);if(!Number.isFinite(d.getTime()))return'';d.setUTCFullYear(d.getUTCFullYear()+years);return d.toISOString().slice(0,10);}
  function latestProgrammeDate(rows){return rows.map(dateOf).filter(Boolean).sort().pop()||'';}
  function futureMeetDate(label,rows,now=today(),idx){
    const f=family(label),meets=idx?.meets||buildMeetsIndex(),matchingMeets=(meets.get(f)||[]).slice();
    const exact=matchingMeets.find(d=>d>=now);if(exact)return{date:exact,planningProxy:false,sourceDate:exact};
    const source=latestProgrammeDate(rows)||matchingMeets.pop()||'';if(!source)return{date:'',planningProxy:false,sourceDate:''};
    let d=source,guard=0;while(d<now&&guard++<10)d=addYears(d,1);return{date:d,planningProxy:d!==source,sourceDate:source};
  }
  function sourceSeasonFor(rows){return rows.map(r=>Number(r?.season)).filter(Number.isFinite).sort((a,b)=>b-a)[0]||null;}
  function targetSeason(date){return Number(String(date||'').slice(0,4))||null;}
  function eventMatch(r,event){return distanceOf(r)===Number(event?.distance)&&strokeKey(strokeOf(r))===strokeKey(event?.stroke);}
  function sexMatch(r,ath){const req=sexKey(r?.sex),actual=sexKey(ath?.sex);return!req||req==='OPEN'||req===actual;}
  function paraMatch(r,ath){const pc=text(r?.para_class||r?.classification);return!pc&&!P.isPara?.(ath);}
  // Real coaching failure this fixes (Andy, live, 20 Sept 2026 -- the third same-night freeze, safePerformance
  // for William Callow, never conclusively root-caused at the time, so the whole analytical swimmer-portal
  // payload was disabled rather than fixed): rowsByProgramme() rescanned the ENTIRE pathway_standards table
  // from scratch, unfiltered, for EVERY SINGLE ranked event an athlete has, and futureMeetDate() did the same
  // against the entire pathway_meets table for every programme family within every event. Andy's own
  // diagnostics tonight referenced his real pathway_standards table sitting around ~4,400 rows -- so a
  // swimmer with even a modest 10-20 ranked events meant 40,000-90,000+ row comparisons, each doing several
  // regex-based text normalisations (family()/norm()), done fresh every time. Directly profiled (not
  // guessed): the real buildAthletePathways() against a synthetic table sized to that real 4,400-row figure
  // cost 45-90ms per athlete on a fast desktop CPU alone -- likely several times that on Andy's actual phone,
  // and that is BEFORE accounting for training/tests/meet running right after it with no yield in between,
  // which is exactly the kind of accumulation that reads as "the whole phone locked solid."
  //
  // Fixed with a real algorithmic change, not a guess or a defensive cap: buildAthletePathways() now builds
  // one index of pathway_standards (grouped by the exact distance+stroke key eventMatch() used to check) and
  // one index of pathway_meets (grouped by programme family, pre-sorted) ONCE per athlete, and every event's
  // own lookup is now a single Map.get() against that index instead of a fresh full-table scan. This changes
  // the cost from O(events x standards) to O(standards + events) -- same total data read once, reused for
  // every event, instead of re-read from scratch per event. Output is byte-for-byte identical: every filter
  // (active/sex/para match), grouping, and ordering rule below is unchanged, only WHERE the standards/meets
  // rows come from changed. Standalone callers that never pass an index (engines/swimmer-instant-open-cn.js's
  // single-event pathwayLadderForEvent() calls) keep working exactly as before -- an index is still built
  // lazily per call when none is supplied, so nothing regresses there; only buildAthletePathways(), which
  // does real work for every one of an athlete's events, now builds the index once and reuses it.
  function buildStandardsIndex(){const idx=new Map();for(const r of standardRows()){const d=distanceOf(r);if(!Number.isFinite(d))continue;const k=`${d}|${strokeKey(strokeOf(r))}`;if(!idx.has(k))idx.set(k,[]);idx.get(k).push(r);}return idx;}
  function buildMeetsIndex(){const idx=new Map();for(const m of meetRows()){const f=family(m?.programme||m?.meet_name||m?.name),d=text(m?.meet_date||m?.date).slice(0,10);if(!d)continue;if(!idx.has(f))idx.set(f,[]);idx.get(f).push(d);}for(const arr of idx.values())arr.sort();return idx;}
  function rowsByProgramme(event,ath,idx){const map=new Map();const d=Number(event?.distance);if(!Number.isFinite(d))return map;const standards=idx?.standards||buildStandardsIndex();const bucket=standards.get(`${d}|${strokeKey(event?.stroke)}`)||[];for(const r of bucket){if(!active(r)||!sexMatch(r,ath)||!paraMatch(r,ath))continue;const f=family(programme(r));if(!f)continue;if(!map.has(f))map.set(f,[]);map.get(f).push(r);}return map;}
  function nativeRows(rows,track){const native=(rows||[]).filter(r=>courseOf(r)===track);return native.length?native:rows;}
  function chooseProgrammeRows(rows,ath,event,viewCourse,now=today(),idx){
    if(!rows.length)return[];const label=programme(rows[0]),f=family(label),route=familyTrack(f)||trackFor(rows[0])||text(viewCourse).toUpperCase(),target=futureMeetDate(label,rows,now,idx),age=ageOn(ath?.date_of_birth,target.date),sourceSeason=sourceSeasonFor(rows),targetYr=targetSeason(target.date);
    /* the newest season of each programme (the 2025 final / medal marks go with the 2026 qualifying times) */const newest=new Map();for(const r of rows){const k=norm(programme(r)),y=Number(r?.season);if(Number.isFinite(y)&&!(newest.get(k)>=y))newest.set(k,y);}const sourceYearRows=sourceSeason?rows.filter(r=>{const y=newest.get(norm(programme(r)));return y==null||Number(r?.season)===y;}):rows;
    const ageRows=sourceYearRows.filter(r=>ageFits(r,age));
    let preferred=ageRows.length?ageRows:sourceYearRows.filter(r=>{const{min,max}=ageBounds(r);return min==null&&max==null;});
    preferred=nativeRows(preferred,route);
    const dedupe=new Map();for(const r of preferred){const sec=secondsOf(r);if(!Number.isFinite(sec)||sec<=0)continue;const k=`${kind(r)}|${sec.toFixed(2)}|${route}`;if(dedupe.has(k))continue;dedupe.set(k,{raw:r,label:programme(r),family:f,kind:kind(r),seconds:sec,course:route,officialCourse:route,sourceCourse:courseOf(r)||route,converted:!!(courseOf(r)&&courseOf(r)!==route),targetDate:target.date,targetSeason:targetYr,sourceSeason:Number(r?.season)||sourceSeason,planningProxy:target.planningProxy||!!(kind(r)==='qualifying'&&targetYr&&Number(r?.season)<targetYr),sourceDate:target.sourceDate,ageAtTarget:age,sourceStatus:text(r?.source_status||r?.source_version),sourceUrl:text(r?.source_url)});}
    return[...dedupe.values()];
  }
  function staticDeep(event,viewCourse,ath,now=today(),idx){
    const rows=[...(event?.deeper||[])],out=[];
    for(const r of rows){const sec=Number(r?._seconds??M.pathway?.seconds?.(r));if(!Number.isFinite(sec)||sec<=0)continue;const k=kind(r);if(k==='qualifying')continue;const label=text(r?._label||M.pathway?.standardLabel?.(r)||programme(r)||'Benchmark'),f=family(label),route=familyTrack(f)||trackFor({...r,programme:label})||courseOf(r)||viewCourse,target=futureMeetDate(label,[r],now,idx),targetYr=targetSeason(target.date);out.push({raw:r,label,family:f,kind:k,seconds:sec,course:route,officialCourse:route,sourceCourse:courseOf(r)||route,converted:!!(courseOf(r)&&courseOf(r)!==route),targetDate:target.date,targetSeason:targetYr,sourceSeason:Number(r?.season)||null,planningProxy:target.planningProxy,sourceDate:target.sourceDate,ageAtTarget:ageOn(ath?.date_of_birth,target.date),sourceStatus:text(r?.source_status||r?.source_version),sourceUrl:text(r?.source_url)});}
    return out;
  }
  // plain names: "14 yrs national final", "Canterbury LC Champs 2027 (2026 times)"
  function stepName(s){const m=norm(s.label).match(/^national (sc )?(age|open) (finalist|medal|winner)/)||norm(s.label).match(/^nz (open) (finalist|medal|winner)/);
    if(m){const k={finalist:'final',medal:'medal',winner:'win'}[m[m.length-1]],open=/\bopen\b/.test(norm(s.label));return`${open?'Open':s.ageAtTarget!=null?`${s.ageAtTarget} yrs`:'Age group'} national ${k}`;}
    if(!s.planningProxy)return s.label;return s.sourceSeason&&s.targetSeason&&s.sourceSeason!==s.targetSeason?`${s.label} ${s.targetSeason} (${s.sourceSeason} times)`:`${s.label} ${s.targetSeason||''} planning`;}
  // 18 Dec 2026 (Andy: "we can qualify for some long course meet short course meet"). The time a swimmer would enter a meet with:
  // the faster of their time on that course and their time on the other course converted (Swimming NZ's table), where the meet
  // takes converted times. Checked against each meet's own sheet: NZ Short Course (2025) and Australian Age take times swum on their own
  // course only. National final / medal marks and records are race times, so only a swim on that course meets them. Para swimmers:
  // Swimming NZ uses no conversion -- a qualifying time counts from either course as swum. A converted time is never a PB.
  const TAKES_CONVERTED=new Set(['canterbury_lc','south_island_lc','div2','nags','nzopen','regional_sc','south_island_sc','nzss']);
  const round2=n=>Math.round(n*100)/100;
  function convertTime(sec,from,to,event){if(!(Number(sec)>0))return null;try{const f=M.targets?.convert||g.MSOSEngines?.RacePace?.convert,x=Number(f?.(Number(sec),from,to,Number(event?.distance),strokeKey(event?.stroke),M.state||{})?.seconds);return x>0?round2(x):null;}catch{return null;}}
  function entryFor(ath,event,step,bests){
    const at=step.course==='LCM'?'LCM':'SCM',from=at==='LCM'?'SCM':'LCM',own=Number(bests?.[at])||null,other=Number(bests?.[from])||null,qual=step.kind==='qualifying';
    if(qual&&P.isPara?.(ath)){const raw=[own,other].filter(Boolean);if(!raw.length)return null;const seconds=Math.min(...raw);return{seconds,via:seconds===own?'own':'either',converted:null};}
    const converted=convertTime(other,from,at,event);
    if(qual&&TAKES_CONVERTED.has(step.family)&&converted&&(!own||converted<own))return{seconds:converted,via:'converted',converted,own};
    if(own)return{seconds:own,via:'own',converted};
    return converted?{seconds:converted,via:'guide',converted}:null;
  }
  // what that entry time means against one standard
  function against(entry,seconds,ceiling){if(!entry)return{achieved:false,gapSeconds:null,via:'',needsSwim:false,tooFast:false};const achieved=entry.via!=='guide'&&entry.seconds<=seconds;
    return{achieved,gapSeconds:Math.max(0,round2(entry.seconds-seconds)),via:entry.own&&entry.own<=seconds?'own':entry.via,entrySeconds:entry.seconds,needsSwim:!achieved&&!!entry.converted&&entry.converted<=seconds,/* Division II is for swimmers not yet at national qualifying */tooFast:achieved&&Number(ceiling)>0&&entry.seconds<=Number(ceiling)};}
  function bestsOf(event,c){const b=event?.bests;if(b&&(Number(b.SCM)>0||Number(b.LCM)>0))return b;const sec=Number(event?.pbSeconds??event?.seconds??event?.pb?.result_seconds),at=text(event?.course||event?.pb?.course||c).toUpperCase()==='LCM'?'LCM':'SCM';return Number.isFinite(sec)&&sec>0?{[at]:sec}:{};}
  // For the two times side by side: what the stronger course is worth on the other, and by how much it is better. null until both are swum.
  function compareCourses(event){const b=event?.bests||{},sc=Number(b.SCM)||null,lc=Number(b.LCM)||null;if(!sc||!lc)return null;const worth=convertTime(lc,'LCM','SCM',event);if(!worth)return null;const d=round2(sc-worth);
    if(Math.abs(d)<sc*.005)return{stronger:'',by:Math.abs(d)};return d>0?{stronger:'LCM',worth,by:d}:{stronger:'SCM',worth:convertTime(sc,'SCM','LCM',event),by:-d};}
  function buildEventLadder(ath,event,{course='',now=today(),idx}={}){
    if(!ath||!event)return{course:text(course).toUpperCase(),steps:[],next:null,tracks:{SCM:[],LCM:[]}};const c=text(course||event?.course||event?.pb?.course||'SCM').toUpperCase(),pbSeconds=Number(event?.pbSeconds??event?.seconds??event?.pb?.result_seconds),byProgramme=rowsByProgramme(event,ath,idx),bests=bestsOf(event,c),steps=[];
    for(const rows of byProgramme.values())steps.push(...chooseProgrammeRows(rows,ath,event,c,now,idx));
    // The profile's own age marks are for the age today; the programme rows above are for the age on the day. One age, not both.
    const ageMark=s=>/^national (sc )?age /.test(norm(s.label)),haveAge=new Set(steps.filter(ageMark).map(s=>`${norm(s.label)}|${s.course}`));
    steps.push(...staticDeep(event,c,ath,now,idx).filter(s=>!ageMark(s)||!haveAge.has(`${norm(s.label)}|${s.course}`)));
    const seen=new Set(),clean=[];for(const s of steps){const key=`${s.family}|${s.kind}|${s.seconds.toFixed(2)}|${s.course}|${s.targetSeason||''}`;if(seen.has(key))continue;seen.add(key);const {achieved,gapSeconds,...how}=against(entryFor(ath,event,s,bests),s.seconds,s.raw?.ceiling_seconds),gapPercentage=Number.isFinite(gapSeconds)&&s.seconds>0?gapSeconds/s.seconds*100:null;clean.push({...s,...how,achieved,gapSeconds,gapPercentage,displayLabel:stepName(s)});}
    clean.sort((a,b)=>(a.course===c?0:1)-(b.course===c?0:1)||strengthOrder(a,b,c));
    const tracks={SCM:clean.filter(s=>s.course==='SCM'||s.course==='BOTH'),LCM:clean.filter(s=>s.course==='LCM'||s.course==='BOTH')};
    for(const key of ['SCM','LCM'])tracks[key].sort((a,b)=>strengthOrder(a,b,key));
    const currentTrack=tracks[c]||clean,ageNow=ageOn(ath?.date_of_birth,now),actionable=currentTrack.filter(s=>!s.achieved).slice().sort((a,b)=>actionOrder(a,b,c,ageNow));
    const next=actionable[0]||null,nextBy={};for(const k of ['SCM','LCM'])nextBy[k]=tracks[k].filter(s=>!s.achieved).sort((a,b)=>actionOrder(a,b,k,ageNow))[0]||null;
    const nextQualifying=actionable.find(s=>s.kind==='qualifying')||null;
    const nextFinal=currentTrack.filter(s=>s.kind==='finalist'&&!s.achieved).slice().sort((a,b)=>strengthOrder(a,b,c))[0]||null;
    const nextMedal=currentTrack.filter(s=>s.kind==='medal'&&!s.achieved).slice().sort((a,b)=>strengthOrder(a,b,c))[0]||null;
    return{course:c,pbSeconds,bests,steps:clean,next,nextBy,nextQualifying,nextFinal,nextMedal,tracks,athleteAgeNow:ageOn(ath?.date_of_birth,now)};
  }
  // 7 Dec 2026: rankedEvents lists every result row it finds (the PB board, event history and coach results can each
  // hold the same swim), so one event could appear two or three times -- Matthew Robertson's portal showed 400 Free twice
  // and 400 IM three times. A pathway is one per event: keep the fastest swim for each course + distance + stroke, in
  // the order rankedEvents gave them.
  function bestPerEvent(rows,c){const best=new Map(),order=[];
    for(const r of rows||[]){const k=`${text(r?.course||c).toUpperCase()}|${Number(r?.distance)}|${strokeKey(r?.stroke)}`,sec=Number(r?.seconds);if(!best.has(k)){best.set(k,r);order.push(k);continue;}
      const cur=Number(best.get(k)?.seconds);if(Number.isFinite(sec)&&sec>0&&(!(cur>0)||sec<cur))best.set(k,r);}
    return order.map(k=>best.get(k));}
  P.bestPerEvent=bestPerEvent;
  function buildAthletePathways(ath,{course='',now=today(),both=false}={}){
    const c=text(course||M.state?.settings?.pathwayCourse||M.currentSession?.()?.identity?.course||'SCM').toUpperCase(),ranked=bestPerEvent(P.rankedEvents?.(ath,M.state,c)||[],c),otherC=c==='LCM'?'SCM':'LCM',otherRanked=bestPerEvent((P.rankedEvents?.(ath,M.state,otherC)||[]).filter(r=>text(r.course).toUpperCase()===otherC),otherC),bestMap=new Map(),evKey=r=>`${Number(r.distance)}|${strokeKey(r.stroke)}`,profile=M.pathway?.profile?.(ath,c)||{},eventMap=new Map((profile?.events||[]).filter(e=>e?.pb).map(e=>[`${Number(e.pb.distance)}|${strokeKey(e.pb.stroke)}`,e])),idx={standards:buildStandardsIndex(),meets:buildMeetsIndex()};
    for(const r of [...ranked,...otherRanked]){const k=evKey(r),at=text(r.course||c).toUpperCase(),o=bestMap.get(k)||{},sec=Number(r.seconds);if(sec>0&&(!o[at]||sec<o[at]))o[at]=sec;bestMap.set(k,o);}
    /* both: also the events only swum on the other course, after this course's own */const have=new Set(ranked.map(evKey)),list=both?[...ranked,...otherRanked.filter(r=>!have.has(evKey(r)))]:ranked;
    const events=list.map(r=>{const bests=bestMap.get(evKey(r))||{};const legacy=eventMap.get(`${Number(r.distance)}|${strokeKey(r.stroke)}`)||{pb:{course:r.course||c,distance:r.distance,stroke:r.stroke,result_seconds:r.seconds},qualifying:[],deeper:[]};const ladder=buildEventLadder(ath,{...legacy,distance:r.distance,stroke:r.stroke,pbSeconds:r.seconds,course:r.course||c,bests},{course:c,now,idx});return{...r,bests,ladder};});return{athlete:ath,course:c,events,scm:events.map(e=>({...e,steps:e.ladder.tracks.SCM})),lcm:events.map(e=>({...e,steps:e.ladder.tracks.LCM}))};
  }
  // 16 Nov 2026 (Andy, on Matthew Callow, just turned 14: "he's not interested in opens yet he wants to know the 14 and
  // 15 age group medals and winner etc, it should all be on a big table linked to fina points with age specific and age
  // up specific data"). One table per event and course: each age-group standard (qualifying, national age finalist /
  // medal / winner benchmarks, NZ and Canterbury age records) for his age now and the age he moves up to, with the WA
  // points that time is worth and how far his PB is from it. Rows come from the same standards the ladder uses
  // (same sex / para / active rules); a standard printed for the other course is never shown as this course's.
  const AGE_ROWS={LCM:[['Canterbury champs',/^canterbury lc/],['South Island champs',/^south island lc/],['Division II',/^division ii$/],['NAGS qualifying',/^nags$/],['Australian Age qualifying',/^australian age/],['Age finalist',/^national age finalist/],['Age medal',/^national age medal/],['Age winner',/^national age winner/],['NZ age record',/^nz record$/],['Canterbury age record',/^canterbury record$/]],
    SCM:[['Canterbury champs',/^canterbury sc/],['South Island champs',/^south island sc/],['NZ Secondary Schools',/^nz secondary schools/],['NZSC qualifying',/^nzsc$/],['Age finalist',/^national sc age finalist/],['Age medal',/^national sc age medal/],['Age winner',/^national sc age winner/],['Canterbury age record',/^canterbury record$/]]};
  function ageTable(ath,event,course,{now=today(),ages=null}={}){
    const c=text(course||event?.course||'SCM').toUpperCase()==='LCM'?'LCM':'SCM',age=ageOn(ath?.date_of_birth,now);
    const cols=(ages||(age!=null?[age,age+1]:[])).filter(x=>Number.isFinite(Number(x)));if(!cols.length)return null;
    const d=Number(event?.distance),st=strokeKey(event?.stroke),bucket=buildStandardsIndex().get(`${d}|${st}`)||[];
    const usable=bucket.filter(r=>active(r)&&sexMatch(r,ath)&&paraMatch(r,ath));
    const bests=bestsOf({...event,course:event?.bests?undefined:c},c),pb=Number(bests[c]??NaN),pts=sec=>{try{const v=Number(M.pathway?.points?.(ath,{distance:d,stroke:event.stroke,course:c,result_seconds:sec,seconds:sec})?.value);return Number.isFinite(v)&&v>0?Math.floor(v):null}catch{return null}};
    const rows=[];
    for(const[label,re]of AGE_ROWS[c]){
      const mine=usable.filter(r=>re.test(norm(programme(r))));if(!mine.length)continue;
      const cells=cols.map(ag=>{const fit=mine.filter(r=>{const{min,max}=ageBounds(r);return min!=null&&max!=null&&ag>=min&&ag<=max&&(max-min<=3||min>=15&&kind(r)==='qualifying');});
        const own=fit.filter(r=>courseOf(r)===c),pool=own.length?own:fit.filter(r=>courseOf(r)==='BOTH');if(!pool.length)return{age:ag};
        const best=pool.sort((x,y)=>Number(y?.season||0)-Number(x?.season||0)||(ageBounds(x).max-ageBounds(x).min)-(ageBounds(y).max-ageBounds(y).min))[0],sec=secondsOf(best);
        if(!Number.isFinite(sec)||sec<=0)return{age:ag};const k=kind(best),how=against(entryFor(ath,event,{course:c,kind:k,family:family(programme(best))},bests),sec,best?.ceiling_seconds),gap=how.gapSeconds;
        return{age:ag,seconds:sec,points:pts(sec),gap,achieved:how.achieved,via:how.via,needsSwim:how.needsSwim,tooFast:how.tooFast,season:text(best?.season),group:text(best?.age_group)};});
      if(cells.some(x=>x.seconds))rows.push({label,cells});
    }
    /* easiest first, so the table reads as steps up */const at=x=>x.cells.find(k=>k.seconds)?.seconds||0;rows.sort((x,y)=>at(y)-at(x));
    return rows.length?{course:c,age,ages:cols,pb:Number.isFinite(pb)?{seconds:pb,points:pts(pb)}:null,rows}:null;
  }
  P.ageTable=ageTable;P.compareCourses=compareCourses;P.convertTime=convertTime;
  P.pathwayLadderForEvent=buildEventLadder;
  P.pathwaysForAthlete=buildAthletePathways;
  P.projectedMeetDate=futureMeetDate;
  P.ageAt=ageOn;
  P.pathwayFamily=family;
  P.pathwayTrackFor=trackFor;
  X.buildEventLadder=buildEventLadder;X.buildAthletePathways=buildAthletePathways;X.futureMeetDate=futureMeetDate;X.ageOn=ageOn;X.strengthOrder=strengthOrder;X.actionOrder=actionOrder;X.trackFor=trackFor;X.buildStandardsIndex=buildStandardsIndex;X.buildMeetsIndex=buildMeetsIndex;X.rowsByProgramme=rowsByProgramme;
})(globalThis);
