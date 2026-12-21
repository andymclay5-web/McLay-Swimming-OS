'use strict';
(function(root,factory){const api=factory(root.MSOSEngines||{},root);if(typeof module==='object'&&module.exports)module.exports=api;else{root.MSOSEngines=root.MSOSEngines||{};root.MSOSEngines.Coordinator=api;}})(typeof globalThis!=='undefined'?globalThis:this,function(E,root){
  const VERSION='2.9.0-makeable-send-off',text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const cache=new Map();
  const clock=s=>{const n=Math.round(Number(s)||0),m=Math.floor(n/60);return `${m}:${String(n%60).padStart(2,'0')}`};
  function normalizeIntent(item){try{return E.RaceTargetIntent?.resolve?.(item)||item}catch{return item}}
  function overrideStroke(item,ath,state,session){const ov=(state?.adaptationOverrides||[]).find(x=>x.sessionId===session?.id&&x.itemId===item?.id&&x.athleteId===ath?.id&&x.active!==false),s=ov?.patch?.stroke;return s||''}
  function explicitStroke(raw){const s=text(raw);if(/\b(?:free(?:style)?|fr)\s+kick\b/i.test(s))return'Freestyle';if(/\b(?:back(?:stroke)?|bk)\s+kick\b/i.test(s))return'Backstroke';if(/\b(?:breast(?:stroke)?|br)\s+kick\b/i.test(s))return'Breaststroke';if(/\b(?:fly|butterfly)\s+kick\b/i.test(s))return'Butterfly';if(/\b(?:im|medley)\s+kick\b/i.test(s))return'IM';return''}
  function needsContext(item){const raw=text(item?.raw||item?.text);return (/\bKick\b/i.test(raw)&&!explicitStroke(raw))||/#\s*1(?:\b|F\b)/i.test(raw)}
  function contextualStroke(session,item,ath,state){const raw=text(item?.raw||item?.text),explicit=explicitStroke(raw);if(explicit)return explicit;const over=overrideStroke(item,ath,state,session);if(over)return E.Evidence?.stroke?E.Evidence.stroke(over):over;if(!needsContext(item))return item?.stroke||'';try{const p=root.MSOS4?.performanceEngine?.selectStrokeForContext?.(ath,item,state,session,{formOnly:/#\s*1F\b/i.test(raw)});if(p?.stroke)return E.Evidence?.stroke?E.Evidence.stroke(p.stroke):p.stroke}catch{}
    // A bare, unlabelled Kick set safely defaults to Freestyle (matches the same convention already used
    // elsewhere for aerobic-shaped work). A #1/#1F race-intent item must NOT: this value can go on to drive
    // a real race-pace target computed from evidence for a specific stroke, and RacePace.forItem/board.js's
    // own strokeInfo() already report "unresolved" (never fabricate a stroke) for the identical case. Prior
    // code returned 'Freestyle' here unconditionally, so the same item could simultaneously show a fabricated
    // "Fr" on its prescribed label while its own target panel said "#1 stroke needed" for the same swimmer --
    // three parts of one screen contradicting each other. See tests/prescription-stroke-authority-20260906.cjs.
    const ambiguousNumberOne=/#\s*1(?:\b|F\b)/i.test(raw);
    return item?.stroke||(ambiguousNumberOne?'':'Freestyle')}
  function resolvePrescriptionContext(session,item,ath,state){if(!item||!ath||!needsContext(item))return item;const stroke=contextualStroke(session,item,ath,state);if(!stroke)return item;return{...item,stroke,strokeResolution:{kind:'number-one',source:overrideStroke(item,ath,state,session)?'coach':'performance-context',stroke}}}
  function suppress(item){const raw=[item?.raw,item?.text,...(item?.cues||[])].filter(Boolean).join(' '),hasRace=!!item?.raceIntent||item?.repInstructions?.some(x=>x.raceIntent);if(hasRace)return'';if(/\bHR\s*Gauge\b/i.test(raw))return'HR Gauge';if(/^Choice$/i.test(text(item?.stroke))||/\bChoice\b/i.test(raw))return'Choice';if(/\b(?:Drill|Scull|Technique|Easy|Recovery|Reset|Warm\s*-?down|Cool\s*-?down|5HR|Kick|Underwater|Dive|Start|Finish|Max|Sprint)\b/i.test(raw)&&!item?.zone)return'Non-target work';return''}
  function itemKey(item){return [item?.id,item?.reps,item?.distance,item?.stroke,item?.zone,item?.restSeconds,item?.cycleSeconds,item?.raw,item?.text,JSON.stringify(item?.repPattern||[]),JSON.stringify(item?.repInstructions||[]),JSON.stringify(item?.raceIntent||null)].join('|')}
  function cacheKey(session,item,ath,state,ov){return [Number(state?.settings?.storageRevision||0),session?.id||'',ath?.id||'',ov||'',itemKey(item)].join('::')}
  function compute(session,item,ath,state,ov){if(item?.targetSeconds)return{status:'ok',seconds:Number(item.targetSeconds),sendOff:item.cycleSeconds||null,source:'Coach target'};const reason=suppress(item);if(reason)return{status:'none',reason};if(item?.raceIntent||item?.repInstructions?.some(x=>x.raceIntent))return E.RacePace.forItem(session,item,ath,state,ov);if(item?.zone||item?.repPattern?.length)return E.Aerobic.forItem(session,item,ath,state,ov);return{status:'none'}}
  function executableRows(target){if(!target)return[];if(target.status==='ok')return[target];return Array.isArray(target.rows)?target.rows.filter(r=>r?.status==='ok'||Number.isFinite(Number(r?.seconds))):[]}
  function targetConflict(target,item){const fallbackCycle=Number(item?.cycleSeconds)||0;for(const row of executableRows(target)){const seconds=Number(row?.seconds),sendOff=Number(row?.sendOff)||fallbackCycle;if(Number.isFinite(seconds)&&seconds>0&&sendOff>0&&seconds>sendOff)return{seconds,sendOff,rep:row?.rep||null,label:row?.label||''}}return null}
  function enforceExecutable(target,item){const conflict=targetConflict(target,item);if(!conflict)return target;return{status:'missing',message:'Adjust work/send-off · target exceeds cycle',conflict:'target_exceeds_sendoff',seconds:conflict.seconds,sendOff:conflict.sendOff,rep:conflict.rep,label:conflict.label,source:target?.source||'',originalTarget:target}}
  function referenceWork(target){const rows=executableRows(target).map(r=>Number(r.seconds)).filter(v=>Number.isFinite(v)&&v>0);return rows.length?Math.min(...rows):null}
  function policyPlan(item,target,ath,state){if(!E.TrainingPolicy)return null;const rows=executableRows(target),seconds=rows.length?Math.max(...rows.map(r=>Number(r.seconds)||0)):Number(target?.seconds)||0,ratio=Number(E.Modification?.profile?.(ath,state)?.ratio)||1;return E.TrainingPolicy.safeCycle({item,targetSeconds:seconds,referenceWorkSeconds:referenceWork(target),athlete:ath,volumeRatio:ratio})}
  function rewriteCycleText(value,oldCycle,newCycle){let s=String(value??'');const old=Number(oldCycle)||0,next=Number(newCycle)||0;if(!(old>0&&next>0&&old!==next))return s;const o=clock(old),n=clock(next),re=new RegExp(`((?:@|on)\\s*)${o.replace(':','[:.]')}(?!\\d)`,'ig');return s.replace(re,`$1${n}`)}
  function syncDerivedTiming(item,newCycle){const old=Number(item?.cycleSeconds)||0,next=Number(newCycle)||0;if(!(next>0))return item;const out={...item,cycleSeconds:next};if(old>0&&old!==next){out.raw=rewriteCycleText(item?.raw,old,next);out.text=rewriteCycleText(item?.text??item?.raw,old,next);if(Array.isArray(item?.cues))out.cues=item.cues.map(x=>rewriteCycleText(x,old,next));if(Array.isArray(item?.repInstructions))out.repInstructions=item.repInstructions.map(x=>({...x,label:rewriteCycleText(x?.label,old,next)}));if(Array.isArray(item?.repPattern))out.repPattern=item.repPattern.map(x=>({...x,text:rewriteCycleText(x?.text,old,next)}));if(item?.repeatBreakdownCue)out.repeatBreakdownCue=rewriteCycleText(item.repeatBreakdownCue,old,next);}return out}
  function applyPolicy(item,target,ath,state){const plan=policyPlan(item,target,ath,state);if(!plan)return{item,target,plan:null};const timed=syncDerivedTiming(item,plan.cycleSeconds),nextItem={...timed,prescriptionTiming:{...plan,source:'TrainingPolicy'}};let nextTarget=target;if(target?.status==='ok')nextTarget={...target,sendOff:plan.cycleSeconds,prescriptionTiming:plan};else if(Array.isArray(target?.rows)){const ratio=Number(E.Modification?.profile?.(ath,state)?.ratio)||1,ref=referenceWork(target);nextTarget={...target,rows:target.rows.map(r=>{const sec=Number(r?.seconds);if(!(Number.isFinite(sec)&&sec>0))return r;const p=E.TrainingPolicy.safeCycle({item,targetSeconds:sec,referenceWorkSeconds:ref,athlete:ath,volumeRatio:ratio});return p?{...r,sendOff:p.cycleSeconds,prescriptionTiming:p}:r}),prescriptionTiming:plan};}return{item:nextItem,target:nextTarget,plan};}
  function targetForItem(session,item,ath,state){const intent=normalizeIntent(item),ov=overrideStroke(intent,ath,state,session),k=cacheKey(session,intent,ath,state,ov);if(cache.has(k))return cache.get(k);const contextual=resolvePrescriptionContext(session,intent,ath,state),raw=compute(session,contextual,ath,state,ov),planned=applyPolicy(contextual,raw,ath,state),out=enforceExecutable(planned.target,planned.item);cache.set(k,out);if(cache.size>1500){const first=cache.keys().next().value;cache.delete(first)}return out}
  function peekTarget(session,item,ath,state){const intent=normalizeIntent(item),ov=overrideStroke(intent,ath,state,session),k=cacheKey(session,intent,ath,state,ov);return cache.get(k)||null}
  // adaptItem() is called via the engine bridge's M.adapt.item wrapper when available, not E.Modification.adaptItem
  // directly -- the bridge's preserveRepeatingDescent() restores an authored "Desc 1-3"-style cue that adaptItem's
  // own condensed-reps regeneration would otherwise lose or mislabel. Every OTHER caller of adaptItem in this app
  // (app.js's mod-edit modal, v4-correct.js's lane grouping) already goes through that bridge wrapper; this
  // function -- the one Board/Times-panel rendering has depended on since the 9 Sept modified-target-authority fix
  // (see tests/modified-target-authority-20260909.cjs) -- was the one caller still bypassing it, so a descending-
  // pattern cue could show correctly in the mod-edit modal but wrong/regenerated on the live Board for the exact
  // same item/athlete. Falls back to a direct adaptItem call when the bridge hasn't loaded (e.g. this module used
  // standalone in a test harness without engines/bridge.js) -- identical to this function's pre-fix behaviour in
  // that case. See tests/prescription-bridge-descent-preservation-20260921.cjs.
  // prescribedItem() (5 Oct 2026): the volume-only half of prescription() -- the same normalize -> context ->
  // bridge-adapt path, WITHOUT compute()/applyPolicy() target work. applyPolicy only rewrites timing
  // (syncDerivedTiming), never reps/distance/stroke, so reps/distance/stroke here are identical to
  // prescription().item's. Exists for engines/dosage.js, which needs every present swimmer's adapted
  // volume for every item in one synchronous pass on Coach Hub; computing full race-pace/T400/pathway
  // targets for all of them there froze Andy's phone (Hub stall trace, 5 Oct: "Stuck at: Dosage /
  // stimulus card"). See tests/dosage-volume-without-targets-20261005.cjs.
  // 21 Dec 2026: the swimmer's event version of a set marked for an event range (engines/event-versions.js) comes first, so a
  // modified swimmer is modified from their own version and every report counts what each swimmer actually swam.
  function versioned(session,item,ath,state){const v=(E.EventVersions||root.MSOSEngines?.EventVersions)?.apply;return v?v(session,item,ath,state):item;}
  function prescribedItem(session,item,ath,state){const intent=normalizeIntent(item),contextual=versioned(session,resolvePrescriptionContext(session,intent,ath,state),ath,state),adapt=root.MSOS4?.adapt?.item;return adapt?adapt(contextual,ath,state,session):E.Modification.adaptItem(contextual,ath,state,session);}
  // 29 Oct 2026 (Andy, Thu AM Board: "Charlotte's still not making sense"): with no target on a set (100 Minimum Stroke
  // Count @1:45, 50 Build @1:00), nothing checked whether a modified swimmer could make the squad's send-off at all --
  // her T400 (8:46) puts a steady 100 at about 2:10. When a modified swimmer's own T400 says the send-off leaves her less
  // than 10 s (50s) / 15 s (100s+) rest at Development pace, the send-off goes out to that, rounded up to 5 s. Real T400
  // evidence only (CLAUDE.md 2.33/2.42) -- never a pace from the load ratio, never a named stroke from her Freestyle,
  // never a longer coach send-off made shorter, and kick and short MAX work keep their own owners.
  function makeableCycle(session,item,ath,state){
    const cyc=Number(item?.cycleSeconds)||0,d=Number(item?.distance)||0;if(!(cyc>0&&d>=50&&d<=400))return null;
    if(E.TrainingPolicy?.isKick?.(item)||E.TrainingPolicy?.isRacePace?.(item))return null;
    // 6 Nov 2026 (Andy, Fri AM: 3 Rounds of 4 x 50 @1:15 -- 1 Build / 2 Middle 20m MAX / 3 First 15m MAX / 4 Easy -- became
    // @1:20 for Charlotte, "makes no sense"). Reps with MAX efforts keep the squad send-off (same rule as 3 Nov's max 50s):
    // the send-off is the recovery for the max reps, and the makeable send-off is for steady work.
    if([item?.raw,item?.text,...(item?.pattern||[]).map(x=>x?.text)].some(t=>/\b(?:max|sprint|all[\s-]?out)\b/i.test(String(t||''))))return null;
    const ratio=Number(E.Modification?.profile?.(ath,state)?.ratio)||1;if(ratio>=.98)return null;
    let st=E.Evidence?.stroke?.(item?.stroke||'')||'';if(!st||st==='Choice')st='Freestyle';
    const row=E.Aerobic?.t400?.(ath,state,st,session?.identity?.course||'');const anchor=row?Number(E.Evidence?.seconds?.(row)):0;if(!(anchor>0))return null;
    const est=E.Aerobic?.target?.(anchor,d,'Development',10)?.seconds;if(!(est>0))return null;
    const need=Math.ceil((est+(d<=50?10:15))/5)*5;return need>cyc?{cycleSeconds:need,estimateSeconds:Math.round(est),stroke:st}:null;}
  function makeable(session,planned,ath,state){if(planned.plan||planned.target?.status==='ok')return planned;
const m=makeableCycle(session,planned.item,ath,state);if(!m)return planned;
    const item=syncDerivedTiming(planned.item,m.cycleSeconds);item.adaptationReason=[planned.item?.adaptationReason,`Send-off ${clock(m.cycleSeconds)} so the work is makeable (${m.stroke} T400: about ${clock(m.estimateSeconds)} per rep)`].filter(Boolean).join(' · ');
    return{...planned,item,plan:{cycleSeconds:m.cycleSeconds,owner:'makeable',source:'T400',estimateSeconds:m.estimateSeconds}};}
  function prescription(session,item,ath,state){const intent=normalizeIntent(item),contextual=versioned(session,resolvePrescriptionContext(session,intent,ath,state),ath,state),adapt=root.MSOS4?.adapt?.item,modified=adapt?adapt(contextual,ath,state,session):E.Modification.adaptItem(contextual,ath,state,session),rawTarget=compute(session,modified,ath,state,overrideStroke(modified,ath,state,session)),planned=makeable(session,applyPolicy(modified,rawTarget,ath,state),ath,state),target=enforceExecutable(planned.target,planned.item);return{item:planned.item,target,athlete:ath,sessionId:session?.id,prescriptionTiming:planned.plan,evidence:{source:target?.source||'',status:target?.status||'none',conflict:target?.conflict||''}}}
  function clearCache(){cache.clear()}
  return{VERSION,targetForItem,peekTarget,prescription,makeableCycle,prescribedItem,normalizeIntent,overrideStroke,explicitStroke,needsContext,contextualStroke,resolvePrescriptionContext,suppress,targetConflict,enforceExecutable,applyPolicy,policyPlan,syncDerivedTiming,rewriteCycleText,clearCache};
});