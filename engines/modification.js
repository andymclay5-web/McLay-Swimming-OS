'use strict';
(function(root,factory){
  const api=factory(root.MSOSEngines?.Evidence,root.MSOSEngines?.Aerobic);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else{root.MSOSEngines=root.MSOSEngines||{};root.MSOSEngines.Modification=api;}
})(typeof globalThis!=='undefined'?globalThis:this,function(E,A){
  const VERSION='3.2.4-kick-base-needs-send-off';
  const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const FIXED={charlottemurphy:.50,conorfischer:.50,mckenziedrage:2/3,mackenziedrage:2/3,amberproudfoot:2/3,matthewkofoed:2/3,rubystace:2/3};
  const ZONES=['Regeneration','Development','Overload','Threshold','Clearance'];
  const AMBER_MODES=Object.freeze([
    {id:'Pull',label:'Pull'},
    {id:'Swim',label:'Swim'},
    {id:'Paddles',label:'Paddles'},
    {id:'Drill',label:'Drill'},
    {id:'Scull',label:'Scull',scullCyclePer50:120,note:'Very slow · allow up to 2:00 per 50'},
    {id:'Body alignment',label:'Body alignment'}
  ]);
  const AMBER_STROKES=Object.freeze(['Freestyle','Backstroke','Breaststroke','Butterfly','IM','Choice']);
  const CONOR_MODES=Object.freeze([
    {id:'Choice non-Breaststroke',label:'Choice non-Breaststroke'},
    {id:'Freestyle',label:'Freestyle'},
    {id:'Backstroke',label:'Backstroke'},
    {id:'Butterfly',label:'Butterfly'}
  ]);
  const cycleClock=s=>`${Math.floor(Number(s||0)/60)}:${String(Math.round(Number(s||0)%60)).padStart(2,'0')}`;
  const ceil5=n=>Math.ceil(Number(n||0)/5)*5;

  function profile(ath,state){
    const rows=state?.adaptationProfiles||state?.athlete_adaptation_profiles||[];
    const aliases=E?.athleteAliases?.(ath,state)||new Set([ath?.id]);
    const p=rows.find(x=>aliases.has(x.athlete_id)&&x.active!==false)||{};
    const k=E?.key?.(ath?.full_name)||text(ath?.full_name).toLowerCase().replace(/[^a-z0-9]/g,'');
    let ratio=Number(p.default_volume_ratio),ratioSource='profile';
    if(!Number.isFinite(ratio)||ratio<=0){if(FIXED[k]){ratio=FIXED[k];ratioSource='legacy-load-fallback';}else{ratio=1;ratioSource='none';}}
    const clipped=Math.max(.25,Math.min(1,ratio));
    const returnToStart=p.return_to_starting_end===false?false:(p.return_to_starting_end===true||clipped<.98);
    return{ratio:clipped,key:k,label:p.profile_label||ath?.modifications||'',returnToStart,ratioSource};
  }

  const poolLength=s=>/LCM/i.test(text(s?.identity?.course))?50:25;
  const courseOf=s=>/LCM/i.test(text(s?.identity?.course))?'LCM':'SCM';
  const rawOf=item=>text([item?.raw,item?.text,...(item?.cues||[]),...(item?.pattern||[]).map(x=>x?.text||x?.label||''),...(item?.repPattern||[]).map(x=>x?.text||x?.label||x?.zone||''),...(item?.repInstructions||[]).map(x=>x?.label||x?.text||''),item?.repeatBreakdownCue||''].filter(Boolean).join(' '));

  function energyZones(item){const out=[];if(item?.zone)out.push(item.zone);for(const p of item?.repPattern||[])if(p?.zone)out.push(p.zone);const raw=rawOf(item);for(const z of ZONES)if(new RegExp(`\\b${z}|\\b${z.slice(0,3)}`,'i').test(raw))out.push(z);return[...new Set(out)];}
  function isAerobic(item){return energyZones(item).length>0||/\b(?:aerobic|capacity|vo2)\b/i.test(rawOf(item));}
  function isIM(item){return E?.stroke?.(item?.stroke)==='IM'||/\bIM\b|individual\s+medley/i.test(rawOf(item));}
  function hasRaceIntent(item){return !!(item?.raceIntent||(item?.repInstructions||[]).some(x=>x?.raceIntent));}
  // Real coaching failure this fixes (Andy's real 18 Sept session): a "4 x 50 @ 1:00, Descend 1-4" set was
  // never recognised as quality/effort work because "descend"/"descending" was missing from this keyword
  // list -- so it fell all the way to the generic no-comparator reps-reduction fallback, which (correctly,
  // for an aerobic/endurance set, per Andy's own 16 Sept guidance) stretches the interval to keep the
  // swimmer's TOTAL time in the water matching the squad's window. Applied to a short descend/quality 50 that
  // math gave Charlotte a 2:00 cycle on a set the main group swims at 1:00 -- far more rest, proportionally,
  // than the squad ever gets, breaking the work:rest ratio the set is meant to deliver. Recognising "descend"
  // here routes it through the quality-specific common-interval / evidence-based performance-plan paths
  // instead, same as any other effort/quality set.
  function isQuality(item){return hasRaceIntent(item)||/\b(?:max|sprint|race|pace|quality|fast|underwater|dive|start|build|turn|finish|desc(?:end|ending)?)\b/i.test(rawOf(item));}
  /* 30 Nov 2026 (Andy: "I thought we already had a default of 2.15" -- her 50 kick base never applied to "16x50 (3 hbs, 1 swim)"): hbs / hands by side is kick */const KICK_RE=/\b(?:kick|hbs|hands\s+by\s+(?:your\s+)?sides?)\b/i;function isKick(item){return KICK_RE.test(rawOf(item));}
  function independentSkill(item){/* 28 Nov 2026 (Andy's modified lane kept '100 sharpeners' while 200s halved): sharpeners are short max-stroke bursts done with the squad */if(/\bsharpeners?\b/i.test(rawOf(item)))return true;return /\b(?:dive|start|turn|finish)\b/i.test(rawOf(item))&&!/\b(?:kick|fins?|underwater)\b/i.test(rawOf(item));}
  function targetDriven(item){return !!(item?.targetSeconds||hasRaceIntent(item)||item?.zone||(item?.repPattern||[]).length);}
  // Andy (17 Sept 2026, coaching-judgment call, confirmed after comparing his own whiteboard to the Board):
  // "They need to do the same as the main group but reduced dist to have it take the same time, reduced reps
  // when set integrity can be maintained." Real case: a 4x400 with a per-round stroke rotation (#1 IM, #2 Fr,
  // #3 IM, #4 Choice) gave a modified swimmer 2x400/3x400 -- fewer full-length rounds, silently DROPPING
  // whole stroke exposures (e.g. losing the Choice round entirely) -- when his whiteboard wanted 4x200/4x300:
  // every round kept, each one just shorter. A set where each rep/round carries genuinely different authored
  // content (item.pattern with more than one distinct label -- exactly this "#1 IM / #2 Fr / #3 IM / #4
  // Choice" shape) loses real, distinct, intended stimulus the moment a rep is dropped -- that is what "set
  // integrity" means here. A set where every rep is the same content (plain "6x100 Threshold", or a uniform
  // "4x200 IM" with no per-round breakdown) has no such risk, and reps CAN safely reduce there -- unaffected
  // by this. Distance-reduction keeping the same reps and the same authored interval automatically preserves
  // the group's total time (reps x interval is unchanged), which is exactly the other half of Andy's rule.
  // 20 Oct 2026 (Andy, Tue AM: Charlotte's mod showed the full squad 24 x 50 -- 8 Free / 8 IM Order / 8 #1 -- "she can't do
  // 24 x 50 in the time it takes the group"). A 50 can't be shortened, so the distinct-pattern branch used to keep the
  // whole set. Now each authored part keeps its stroke/purpose but loses reps by the swimmer's ratio (at least one
  // each): 8/8/8 at 0.6 -> 5/5/5. Returns false when that changes nothing.
  function reducePatternGroups(out,item,ratio){
    const groups=(item?.pattern||[]).map(x=>({...x,count:Math.max(0,Number(x?.count)||0)})),total=groups.reduce((n,x)=>n+x.count,0),baseReps=Math.max(1,Number(item?.reps)||1);
    // 30 Nov 2026 (Andy's Mon AM "16x50 (3 hbs, 1 swim) desc 1to4" -- Charlotte kept all 16): a part pattern that REPEATS
    // through the set (3 hbs / 1 swim, four times) loses whole repeats, so every repeat stays complete (16 -> 8).
    if(ratio<.98&&groups.length&&total>0&&baseReps>total&&baseReps%total===0){const cycles=Math.max(1,Math.round(baseReps/total*ratio)),reps=cycles*total;if(reps>=baseReps)return false;reshapeWithReps(out,item,reps);out.pattern=groups.filter(g=>g.count>0);return true;}
    if(!(ratio<.98)||!groups.length||total!==baseReps)return false;
    const next=groups.map(x=>x.count>0?Math.max(1,Math.round(x.count*ratio)):0),reps=next.reduce((n,x)=>n+x,0);if(reps>=baseReps)return false;
    const keep=new Map();let from=0,to=0;groups.forEach((g,i)=>{for(let k=0;k<next[i];k++)keep.set(from+k+1,to+k+1);from+=g.count;to+=next[i];});
    reshapeWithReps(out,item,reps);out.pattern=groups.map((g,i)=>({...g,count:next[i]})).filter(g=>g.count>0);
    if(Array.isArray(item?.repPattern)&&item.repPattern.length)out.repPattern=item.repPattern.filter(x=>keep.has(Number(x?.rep))).map(x=>({...x,rep:keep.get(Number(x.rep))}));
    return true;
  }
  function hasDistinctRepPattern(item){const rows=(item?.pattern||[]).filter(x=>x?.text&&Number(x.count)>0);if(rows.length<2)return false;return new Set(rows.map(x=>text(x.text).toLowerCase())).size>1;}
  function sameTeamExposure(item){const d=Number(item?.distance)||0,r=Math.max(1,Number(item?.reps)||1),metres=d*r,kick=isKick(item);if(isAerobic(item)||d<=0||d>100||metres>300)return false;if(kick&&!(d<=25&&isQuality(item)))return false;return hasRaceIntent(item)||/\b(?:max|sprint|race|pace|quality|fast|underwater|dive|start|drill|scull|skill|build|turn|finish)\b/i.test(rawOf(item));}

  function safeReps(reps,distance,ratio,session,returnToStart){
    reps=Math.max(1,Number(reps)||1);if(ratio>=.98)return reps;const d=Number(distance)||0,target=reps*d*ratio,c=[];
    for(let r=1;r<=reps;r++){const metres=r*d;if(returnToStart&&d){const unit=poolLength(session)*2;if(Math.abs(metres/unit-Math.round(metres/unit))>.001)continue;}c.push({r,delta:Math.abs(metres-target),metres});}
    if(!c.length)return Math.max(1,Math.round(reps*ratio));c.sort((a,b)=>a.delta-b.delta||b.metres-a.metres);return c[0].r;
  }
  function safeDistance(distance,ratio,session,returnToStart,minDistance=25){
    const d=Number(distance)||0;if(ratio>=.98||!d)return d;const pool=poolLength(session),unit=returnToStart?pool*2:pool,target=Math.max(minDistance,d*ratio),c=[];
    for(let x=unit;x<=d;x+=unit)c.push({d:x,delta:Math.abs(x-target)});if(!c.length)return Math.max(pool,Math.round(target/pool)*pool);c.sort((a,b)=>a.delta-b.delta||b.d-a.d);return c[0].d;
  }
  function nearestPracticalDistance(distance,session,{returnToStart=false,minDistance=25,maxDistance=null}={}){
    const pool=poolLength(session),unit=returnToStart?pool*2:pool,max=Number(maxDistance)||Math.max(pool,Number(distance)||pool),target=Math.max(minDistance,Number(distance)||pool),c=[];
    for(let d=unit;d<=max;d+=unit)c.push({d,delta:Math.abs(d-target)});if(!c.length)return Math.min(max,Math.max(pool,Math.round(target/pool)*pool));c.sort((a,b)=>a.delta-b.delta||b.d-a.d);return c[0].d;
  }

  function remapRepPattern(pattern,oldReps,newReps){
    if(!Array.isArray(pattern)||!pattern.length||oldReps===newReps)return clone(pattern||[]);const src=Array.from({length:oldReps},(_,i)=>pattern.find(x=>Number(x.rep)===i+1)||pattern[Math.min(pattern.length-1,i)]||{}),out=[];
    for(let i=0;i<newReps;i++){const idx=Math.min(oldReps-1,Math.floor(((i+.5)*oldReps)/newReps));out.push({...clone(src[idx]||{}),rep:i+1});}return out;
  }
  function remapRepInstructions(rows,oldReps,newReps){
    if(!Array.isArray(rows)||!rows.length||oldReps===newReps)return clone(rows||[]);const src=Array.from({length:oldReps},(_,i)=>rows.find(x=>Number(x.rep)===i+1)||rows[Math.min(rows.length-1,i)]||{}),out=[];
    for(let i=0;i<newReps;i++){const idx=Math.min(oldReps-1,Math.floor(((i+.5)*oldReps)/newReps));out.push({...clone(src[idx]||{}),rep:i+1});}return out;
  }
  function remapComposition(rows,oldDistance,newDistance,session){
    if(!Array.isArray(rows)||!rows.length||oldDistance===newDistance)return clone(rows||[]);const valid=rows.map(x=>({...clone(x),distance:Number(x.distance)||0})).filter(x=>x.distance>0),total=valid.reduce((n,x)=>n+x.distance,0);if(!valid.length||total<=0||newDistance<=0)return clone(rows||[]);
    const pool=poolLength(session),out=[],count=valid.length;let remaining=Number(newDistance);
    for(let i=0;i<count;i++){const x=valid[i],left=count-i-1;if(i===count-1){out.push({...x,distance:remaining});break;}const proportional=newDistance*(x.distance/total),minLeft=left*pool;let d=Math.round(proportional/pool)*pool;d=Math.max(pool,d);d=Math.min(Math.max(pool,remaining-minLeft),d);out.push({...x,distance:d});remaining-=d;}
    if(out.some(x=>x.distance<=0)||Math.abs(out.reduce((n,x)=>n+x.distance,0)-newDistance)>.001)return clone(rows||[]);return out;
  }
  function repeatCue(rb,reps){const unit=rb?.unit||[],unitReps=Math.max(1,Number(rb?.unitReps)||unit.reduce((n,x)=>n+Math.max(1,Number(x.count)||1),0)||1),total=Math.max(1,Number(reps)||1),rounds=Math.floor(total/unitReps),rem=total%unitReps,expanded=[];for(const x of unit)for(let i=0;i<Math.max(1,Number(x.count)||1);i++)expanded.push(text(x.text||'Choice'));const core=unit.map(x=>{const n=Math.max(1,Number(x.count)||1),t=text(x.text||'Choice');return `${n>1?n+' ':''}${t}`}).join(' / ');let out=rounds?`${rounds} round${rounds===1?'':'s'} · ${core}`:'';if(rem)out+=`${out?' + ':''}${expanded.slice(0,rem).join(' / ')}`;return out||core;}
  function syncRepeatBreakdown(out,source){const rb=out?.repeatBreakdown||source?.repeatBreakdown;if(!rb)return out;out.repeatBreakdown=clone(rb);const old=source?.repeatBreakdownCue||out.repeatBreakdownCue||'',next=repeatCue(rb,Math.max(1,Number(out.reps)||1));out.cues=[...(out.cues||[])].filter(c=>text(c)!==text(old)&&text(c)!==text(out.repeatBreakdownCue));out.repeatBreakdownCue=next;if(next&&!out.cues.some(c=>text(c)===text(next)))out.cues.push(next);out.pattern=[];return out;}
  function rewriteLead(out,reps,distance){const raw=text(out?.raw||out?.text),n=Math.max(1,Number(reps)||1),d=Number(distance)||0,lead=n>1?`${n} × ${d}`:`${d}`;out.reps=n;out.distance=d;if(/^\d+\s*[x×]\s*\d+(?:\.5)?/i.test(raw))out.raw=raw.replace(/^\d+\s*[x×]\s*\d+(?:\.5)?/i,lead);else if(/^\d+(?:\.5)?\b/.test(raw))out.raw=raw.replace(/^\d+(?:\.5)?\b/,lead);else out.raw=`${lead}${raw?` · ${raw}`:''}`;out.text=out.raw;return out;}
  function rewriteCycle(out,oldCycle,newCycle){
    if(!newCycle)return out;const next=cycleClock(newCycle),old=Number(oldCycle)||0;const fix=s=>{s=text(s);if(old){const o=cycleClock(old);const re=new RegExp(`(?:@|on)\\s*${o.replace(':','[:.]')}`,'i');if(re.test(s))return s.replace(re,`@ ${next}`);}return /(?:@|on)\s*\d{1,2}[:.]\d{2}\b/i.test(s)?s.replace(/(?:@|on)\s*\d{1,2}[:.]\d{2}\b/i,`@ ${next}`):s;};
    out.raw=fix(out.raw||out.text);out.text=out.raw;out.cycleSeconds=Number(newCycle);if(Array.isArray(out.cues))out.cues=out.cues.map(fix);if(Array.isArray(out.pattern))out.pattern=out.pattern.map(x=>({...x,text:fix(x.text||'')}));if(Array.isArray(out.repPattern))out.repPattern=out.repPattern.map(x=>({...x,text:x.text?fix(x.text):x.text}));if(Array.isArray(out.repInstructions))out.repInstructions=out.repInstructions.map(x=>({...x,label:x.label?fix(x.label):x.label}));if(out.repeatBreakdownCue)out.repeatBreakdownCue=fix(out.repeatBreakdownCue);return out;
  }
  function preserveAuthoredTiming(out,item,reason='Common starts preserved; authored send-off still protects the intended stimulus'){const cycle=Number(item?.cycleSeconds)||null;if(!cycle)return out;rewriteCycle(out,Number(out?.cycleSeconds)||cycle,cycle);out.adaptationTiming={mode:'common-start',cycleSeconds:cycle,source:'Coach-authored session timing',reason};out.cyclePolicy='common send-off retained because the individual stimulus remains valid';return out;}

  function bestEventSeconds(ath,state,distance,strokeWanted,session){const course=courseOf(session),rows=E?.pbRows?.(ath,state)||[],wanted=E?.stroke?.(strokeWanted)||strokeWanted;const vals=rows.filter(r=>Number(E?.distance?.(r))===Number(distance)&&E?.stroke?.(E?.rowStroke?.(r)||r?.stroke||r?.event_stroke||'')===wanted&&String(E?.course?.(r)||'').toUpperCase()===course).map(r=>Number(E?.seconds?.(r))).filter(v=>Number.isFinite(v)&&v>0);return vals.length?Math.min(...vals):null;}
  function t400Seconds(ath,state,stroke='Freestyle'){try{const row=A?.t400?.(ath,state,stroke)||(E?.t400Rows?.(ath,state,stroke)||[])[0];const s=Number(E?.seconds?.(row));return Number.isFinite(s)&&s>0?s:null;}catch{return null;}}
  function median(values){const x=values.filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b);if(!x.length)return null;const m=Math.floor(x.length/2);return x.length%2?x[m]:(x[m-1]+x[m])/2;}
  function assignedSquad(ath,session){if(text(ath?.squad))return text(ath.squad).toLowerCase();const squads=[...(session?.identity?.squads||[]),...(session?.squads||[])].map(x=>text(x).toLowerCase()).filter(Boolean);return squads[0]||'';}
  function referenceCandidate(a,state,squad){if(!a||a.active===false)return false;if(squad&&text(a.squad).toLowerCase()!==squad)return false;return profile(a,state).ratio>=.98;}
  function relevantGroupAthletes(ath,state,session){const squad=assignedSquad(ath,session),all=(state?.athletes||[]).filter(a=>a?.id!==ath?.id&&referenceCandidate(a,state,squad));const liveIds=new Set((state?.attendance||[]).filter(r=>r?.session_id===session?.id&&['present','modified','late'].includes(text(r?.status).toLowerCase())).map(r=>r.athlete_id).filter(Boolean));const live=all.filter(a=>liveIds.has(a.id));return live.length?live:all;}
  function referenceValues(ath,state,session,valueFor){const squad=assignedSquad(ath,session),all=(state?.athletes||[]).filter(a=>a?.id!==ath?.id&&referenceCandidate(a,state,squad));const liveIds=new Set((state?.attendance||[]).filter(r=>r?.session_id===session?.id&&['present','modified','late'].includes(text(r?.status).toLowerCase())).map(r=>r.athlete_id).filter(Boolean));const live=all.filter(a=>liveIds.has(a.id)).map(valueFor).filter(Boolean);if(live.length>=3)return{values:live,source:'current assigned-squad cohort',confidence:'high'};const stable=all.map(valueFor).filter(Boolean);if(stable.length>=3)return{values:stable,source:'assigned-squad reference bank',confidence:'high'};return{values:stable,source:'insufficient assigned-squad evidence',confidence:'low'};}
  function comparisonEventSpec(item,strokeOverride=''){const race=item?.raceIntent||item?.repInstructions?.find(x=>x?.raceIntent)?.raceIntent||null,d=Number(item?.distance)||0,eventDistance=Number(race?.distance)||(d<=50?50:d<=125?100:d<=300?200:400);let stroke=E?.stroke?.(strokeOverride||race?.eventStroke||item?.stroke||'')||'';if(stroke==='Choice')stroke='';return{distance:eventDistance,stroke};}
  // 21 Oct 2026 (Andy, Wed PM: Charlotte "2×50 #1 @ 9:05", Ruby "@ 7:00" -- the squad was on 1:15): T400 evidence is a
  // 400m time, but carried no distance, so performancePlan() scaled by 1 and treated Charlotte's whole 8:46 T400 as the
  // work time of ONE 50 (8:46 + 15s recovery = 9:05). distance:400 makes every consumer scale it to the rep distance.
  function relativeEvidence(item,ath,state,session,strokeOverride=''){
    if(!ath||!state)return null;
    if(isKick(item))return null;
    if(isAerobic(item)){let stroke=E?.stroke?.(strokeOverride||item?.stroke||'Freestyle')||'Freestyle';if(!stroke||stroke==='Choice')stroke='Freestyle';const athleteSeconds=t400Seconds(ath,state,stroke);if(!athleteSeconds)return null;const ref=referenceValues(ath,state,session,a=>t400Seconds(a,state,stroke));if(ref.values.length<3)return{kind:'t400',distance:400,stroke,athleteSeconds,referenceCount:ref.values.length,confidence:'low',missingReference:true,source:ref.source};const referenceSeconds=median(ref.values);return{kind:'t400',distance:400,stroke,athleteSeconds,referenceSeconds,referenceCount:ref.values.length,timeRatio:athleteSeconds/referenceSeconds,speedFactor:referenceSeconds/athleteSeconds,source:ref.source,confidence:ref.confidence};}
    const spec=comparisonEventSpec(item,strokeOverride);if(!spec.stroke)return null;const athleteSeconds=bestEventSeconds(ath,state,spec.distance,spec.stroke,session);if(!athleteSeconds)return null;const ref=referenceValues(ath,state,session,a=>bestEventSeconds(a,state,spec.distance,spec.stroke,session));if(ref.values.length<3)return{kind:'pb',...spec,athleteSeconds,referenceCount:ref.values.length,confidence:'low',missingReference:true,source:ref.source};const referenceSeconds=median(ref.values);return{kind:'pb',...spec,athleteSeconds,referenceSeconds,referenceCount:ref.values.length,timeRatio:athleteSeconds/referenceSeconds,speedFactor:referenceSeconds/athleteSeconds,source:ref.source,confidence:ref.confidence};
  }
  function commonIntervalSafe(item,evidence){const cycle=Number(item?.cycleSeconds)||0,d=Number(item?.distance)||0;if(!isQuality(item)||!cycle||d<=0)return false;if(evidence?.referenceSeconds&&evidence?.athleteSeconds&&evidence?.distance){const scale=d/Number(evidence.distance),groupWork=evidence.referenceSeconds*scale,athleteWork=evidence.athleteSeconds*scale,groupRest=cycle-groupWork,athleteRest=cycle-athleteWork;return groupRest>=groupWork&&athleteRest>=athleteWork&&athleteRest>0;}return d<=50&&sameTeamExposure(item);}
  function performancePlan(item,ath,state,session,evidence=relativeEvidence(item,ath,state,session)){
    const baseReps=Math.max(1,Number(item?.reps)||1),baseCycle=Number(item?.cycleSeconds)||0;if(!baseCycle||!evidence?.referenceSeconds||!evidence?.athleteSeconds)return null;
    const p=profile(ath,state),distance=Number(item?.distance)||Number(evidence?.distance)||0,reps=safeReps(baseReps,distance,p.ratio,session,p.returnToStart),groupWindowSeconds=baseReps*baseCycle,scale=evidence?.distance?distance/Number(evidence.distance):1,referenceWork=evidence.referenceSeconds*scale,athleteWork=evidence.athleteSeconds*scale,groupRest=Math.max(0,baseCycle-referenceWork),recoveryFloor=groupRest>0?Math.max(10,Math.min(groupRest,Math.max(15,groupRest*.5))):15,windowCycle=groupWindowSeconds/reps,cycleSeconds=ceil5(Math.max(windowCycle,athleteWork+recoveryFloor)),totalSeconds=reps*cycleSeconds;
    return{reps,cycleSeconds,athleteSeconds:evidence.athleteSeconds,referenceSeconds:evidence.referenceSeconds,referenceCount:evidence.referenceCount,baseCycleSeconds:baseCycle,groupWindowSeconds,totalSeconds,finishDeltaSeconds:totalSeconds-groupWindowSeconds,timeRatio:evidence.timeRatio,speedFactor:evidence.speedFactor,evidenceKind:evidence.kind,athleteWorkSeconds:athleteWork,referenceWorkSeconds:referenceWork,groupRestSeconds:groupRest,recoveryFloorSeconds:recoveryFloor,source:`${evidence.kind==='t400'?'T400':'PB'} · ${evidence.source} · athlete work + recovery floor + squad window`,confidence:evidence.confidence};
  }
  function imPerformancePlan(item,ath,state,session,strokeOverride=''){return performancePlan(item,ath,state,session,relativeEvidence(item,ath,state,session,strokeOverride));}

  function descentCueForReps(reps,group=0){const n=Math.max(1,Number(reps)||1);if(n<=1)return'';/* 30 Nov 2026: a descend written in groups ('desc 1-3' on 16) stays in those groups */if(group>1&&n>group&&n%group===0){const parts=[];for(let a=1;a<=n;a+=group)parts.push(`${a===1?'Desc ':''}${a}-${a+group-1}`);return parts.join(' / ');}if(n===2)return'1 Build / 1 Fast';if(n<=4)return`Desc 1-${n}`;let sizes=null;for(let fours=Math.floor(n/4);fours>=0;fours--){const rem=n-(fours*4);if(rem>=0&&rem%3===0){sizes=[...Array(fours).fill(4),...Array(rem/3).fill(3)];break;}}if(!sizes)sizes=n===5?[3,2]:[n];let start=1;return sizes.map((size,i)=>{const end=start+size-1,part=`${i===0?'Desc ':''}${start}-${end}`;start=end+1;return part;}).join(' / ');}
  function rewriteInstructionRanges(out,oldReps,newReps,group=0){
    if(!out||oldReps===newReps||newReps<1)return out;const genericDesc=/\bDesc(?:end|ending)?\s+1\s*[-–—]\s*(\d+)\b/i,hasGenericDesc=s=>genericDesc.test(text(s)),hadGenericDesc=[out.raw,out.text,...(out.cues||[]),...(out.repInstructions||[]).map(x=>x.label||''),...(out.pattern||[]).map(x=>x.text||''),out.repeatBreakdownCue||''].some(hasGenericDesc),nextDesc=descentCueForReps(newReps,group);const remap=s=>text(s).replace(/\bDesc(?:end|ending)?\s+Stroke\s+Count\s+1\s*[-–—]\s*(\d+)\b/ig,(m,end)=>Number(end)===Number(oldReps)?`Desc SC 1-${newReps}`:m).replace(/\bDesc(?:end|ending)?\s+SC\s+1\s*[-–—]\s*(\d+)\b/ig,(m,end)=>Number(end)===Number(oldReps)?`Desc SC 1-${newReps}`:m).replace(/\bDesc(?:end|ending)?\s+1\s*[-–—]\s*\d+\b(?!\s*\/\s*\d+\s*[-–—]\s*\d+)/ig,nextDesc);/* 21 Oct 2026: never renumber an already-renumbered 'Desc 1-4 / 5-7' again -- a second pass made 'Desc 1-4 / 5-7 / 5-7' */
    out.raw=remap(out.raw||out.text);out.text=out.raw;if(Array.isArray(out.cues))out.cues=out.cues.map(remap);if(Array.isArray(out.repInstructions))out.repInstructions=out.repInstructions.map((x,i)=>({...x,rep:i+1,label:remap(x.label||'')}));if(Array.isArray(out.pattern))out.pattern=out.pattern.map(x=>({...x,text:remap(x.text||'')}));if(out.repeatBreakdownCue)out.repeatBreakdownCue=remap(out.repeatBreakdownCue);
    if(hadGenericDesc){out.adaptationPattern={mode:newReps===2?'two-rep-descent-collapse':'regenerated-descent',source:'Coach-confirmed modification rule',label:nextDesc,reason:'Descent pattern regenerated from the delivered repetition count'};if(newReps===2){const existing=(out.repInstructions||[]).some(x=>x?.raceIntent||(/\S/.test(text(x?.label))&&!/\bdesc/i.test(text(x?.label))&&!/1\s+Build\s*\/\s*1\s+Fast/i.test(text(x?.label))));if(!existing)out.repInstructions=[{rep:1,label:'Build',raceIntent:null},{rep:2,label:'Fast',raceIntent:null}];}}
    return out;
  }
  // 30 Nov 2026 (Andy's Mon AM: "16x100 kick fins desc 1to3" -- Charlotte read 10x100 "Desc 1-4 / 5-7 / 8-10"). A
  // descend written in groups smaller than the set (1-3 on 16) is a repeating group: her reps go to a whole number of
  // groups (10 -> 9) and the groups stay that size (1-3 / 4-6 / 7-9).
  function descGroup(item){const all=[rawOf(item),...(item?.cues||[]).map(text)].join(' ');const m=all.match(/\bdesc(?:end|ending)?\s+1\s*(?:[-–—]|to)\s*(\d+)\b/i);const k=m?Number(m[1]):0;return k>1&&k<(Number(item?.reps)||0)?k:0;}
  function groupReps(item,reps){const group=descGroup(item);return group&&reps>=group&&reps%group?Math.max(group,Math.round(reps/group)*group):reps;}
  function reshapeWithReps(out,item,reps){const baseReps=Math.max(1,Number(item?.reps)||1),d=Number(item?.distance)||0,group=descGroup(item);reps=groupReps(item,reps);rewriteLead(out,reps,d);out.repPattern=remapRepPattern(item.repPattern,baseReps,reps);out.repInstructions=remapRepInstructions(item.repInstructions,baseReps,reps);rewriteInstructionRanges(out,baseReps,reps,group);syncRepeatBreakdown(out,item);return out;}
  function invalidateDistanceTarget(out,item,oldDistance,newDistance){if(Number(oldDistance)===Number(newDistance))return out;out.targetMustRecalculate=targetDriven(item);out.adaptationTarget={mode:out.targetMustRecalculate?'recalculate-for-distance':'none',fromDistance:Number(oldDistance)||0,toDistance:Number(newDistance)||0,source:'Stimulus-safe modification'};if(out.targetMustRecalculate&&Number.isFinite(Number(out.targetSeconds))){out.referenceTargetSeconds=Number(out.targetSeconds);delete out.targetSeconds;}if(out.targetMustRecalculate)out.adaptationTiming={mode:'recalculate-target-recovery',source:'Distance changed',reason:'Target/recovery must be recomputed from athlete evidence for the delivered distance'};return out;}
  function reshapeWithDistance(out,item,distance,session){const baseDist=Number(item?.distance)||0,reps=Math.max(1,Number(item?.reps)||1);rewriteLead(out,reps,distance);out.composition=remapComposition(item.composition,baseDist,distance,session);out.repPattern=clone(item.repPattern||[]);out.repInstructions=clone(item.repInstructions||[]);invalidateDistanceTarget(out,item,baseDist,distance);return out;}
  function applyPerformancePlan(out,item,plan,label='Relative stimulus'){
    if(!plan)return out;reshapeWithReps(out,item,plan.reps);rewriteCycle(out,Number(item?.cycleSeconds)||0,plan.cycleSeconds);out.relativeStimulusPlan=clone(plan);out.imPerformancePlan=isIM(item)?clone(plan):out.imPerformancePlan;out.adaptationTiming={mode:'performance-relative',cycleSeconds:plan.cycleSeconds,source:plan.source,reason:'Use athlete work evidence, protect useful recovery and stay near the squad set window'};out.cyclePolicy='athlete work + stimulus recovery + squad-window connection';out.adaptationReason=`${label} · ${cycleClock(plan.athleteWorkSeconds)} expected work + ${Math.round(plan.recoveryFloorSeconds)}s recovery floor · ${plan.reps} reps near ${cycleClock(plan.groupWindowSeconds)} squad window`;return out;
  }
  function applyIMPerformancePlan(out,item,plan){return applyPerformancePlan(out,item,plan,'Modified IM');}
  function alignIMTeamWindow(out,item,baseReps,newReps){const cycle=Number(item?.cycleSeconds)||0,from=Math.max(1,Number(baseReps)||1),to=Math.max(1,Number(newReps)||1);if(!cycle||to>=from)return out;const next=ceil5(cycle*from/to);rewriteCycle(out,cycle,next);out.adaptationTiming={mode:'low-confidence-team-window-fallback',cycleSeconds:next,source:'No fair squad performance comparator available',reason:'Fallback only: keep complete IM units near the squad set window'};out.cyclePolicy='low-confidence IM set-window fallback';out.adaptationConfidence='low';return out;}
  function alignTimedKickWindow(out,item,baseReps,newReps){const cycle=Number(item?.cycleSeconds)||0,from=Math.max(1,Number(baseReps)||1),to=Math.max(1,Number(newReps)||1);if(!cycle||to>=from)return out;const groupWindowSeconds=from*cycle,next=ceil5(groupWindowSeconds/to);rewriteCycle(out,Number(out?.cycleSeconds)||cycle,next);out.kickTimingPlan={mode:'team-window-fallback',baseReps:from,reps:to,baseCycleSeconds:cycle,cycleSeconds:next,groupWindowSeconds,totalSeconds:to*next,source:'No valid kick-speed comparator · preserve authored repeat distance and squad set window'};out.adaptationTiming={mode:'kick-team-window-fallback',cycleSeconds:next,source:'Kick stimulus owner',reason:'No valid kick-speed evidence: preserve the repeat distance, reduce total reps and spread those starts across the squad set window'};out.cyclePolicy='kick repeat distance retained; individual cycle aligned to squad set window';out.adaptationConfidence='low';return out;}
  // Andy (16 Sept 2026, coaching-judgment call): when a fallback path cuts a swimmer's reps but leaves
  // their distance/stroke as authored, the swimmer must still land in roughly the same TOTAL TIME window
  // as the main group -- never just keep the original interval/send-off with fewer reps, which finishes
  // the swimmer early and leaves them idle/out of sync with the squad. His own example: main group does
  // 3x200 @3:30 (10:30 total); a swimmer who can't hold 3:30 pace should get ~2x200 @5:40-ish (close to
  // that same ~10:30 total), not 2x200 @3:30 (only 7:00, a full 3:30 short of the group). This mirrors
  // alignTimedKickWindow/alignIMTeamWindow above (same groupWindowSeconds/newReps math), generalised to
  // every reps-reduction fallback. Distance-only reductions (reps unchanged) are NOT touched by this --
  // keeping the interval frozen there already preserves the same total group time by construction, which
  // is exactly what Andy confirmed he wants (see preserveAuthoredTiming call sites left unchanged).
  function alignReducedRepsToGroupWindow(out,item,baseReps,newReps,{source='No fair performance comparator available',reason='Reps reduced to fit this swimmer; interval recalculated so total time still matches the squad set window',confidence='low'}={}){
    const cycle=Number(item?.cycleSeconds)||0,from=Math.max(1,Number(baseReps)||1),to=Math.max(1,Number(newReps)||1);
    if(!cycle||to>=from)return preserveAuthoredTiming(out,item,reason);
    // 3 Nov 2026 (Andy, Tue PM: squad 8x50 Fins MAX @2:30; Charlotte and Matt K got 5x50 @4:00, Conor 4x50 @5:00).
    // Stretching the send-off to fill the squad's time is right for aerobic work (his 3x200 @3:30 example) but
    // not for max-effort reps: the authored send-off already gives full recovery, so the extra rest only splits
    // them off the group. Max / sprint reps keep the squad send-off and start with the group; they do fewer reps.
    if(/\b(?:max|sprint|all[- ]?out)\b/i.test(rawOf(item))&&!isAerobic(item))return preserveAuthoredTiming(out,item,'Max-effort reps keep the squad send-off: it already gives full recovery, and they start with the group');
    const groupWindowSeconds=from*cycle,next=ceil5(groupWindowSeconds/to);
    rewriteCycle(out,Number(out?.cycleSeconds)||cycle,next);
    out.adaptationTiming={mode:'reps-reduced-window-matched',cycleSeconds:next,source,reason,groupWindowSeconds};
    out.cyclePolicy='interval recalculated so total time still matches the squad set window';
    out.adaptationConfidence=confidence;
    return out;
  }
  function relativeDistance(item,evidence,session,p,{protectIM=false}={}){const base=Number(item?.distance)||0;if(base<=50||protectIM||hasRaceIntent(item)||!evidence?.speedFactor)return null;const desired=base*evidence.speedFactor;if(desired>=base-.01)return null;const d=nearestPracticalDistance(desired,session,{returnToStart:p?.returnToStart,minDistance:poolLength(session),maxDistance:base});return d<base?d:null;}

  function activeOverride(item,ath,state,session){return(state?.adaptationOverrides||[]).find(x=>x.sessionId===session?.id&&x.itemId===item?.id&&x.athleteId===ath?.id&&x.active!==false)||null;}
  function shapeOverride(ov){if(!ov)return false;if(ov.raw)return true;const p=ov.patch||{};return['reps','distance','cycleSeconds','restSeconds','equipment','raw','text'].some(k=>Object.prototype.hasOwnProperty.call(p,k));}
  function strokeOverride(ov){const s=E?.stroke?.(ov?.patch?.stroke||'')||'';return s&&s!=='Choice'?s:'';}
  function applyOverride(out,ov){if(!ov)return out;if(ov.raw)out.raw=ov.raw;Object.assign(out,ov.patch||{});out.text=out.raw||out.text;if(shapeOverride(ov))out.adaptationReason='Coach override';else if(ov?.patch?.stroke){out.strokeOverrideSource='Coach poolside stroke';out.strokeOverrideReason=`Individual stroke changed to ${E?.stroke?.(ov.patch.stroke)||ov.patch.stroke}`;}return out;}

  function adaptiveMeta(out,opts,strokes,note,status='coach-confirmed'){out.adaptiveOptions=opts.map(x=>({...x}));out.adaptiveStrokeChoices=[...strokes];out.adaptiveRuleStatus=status;out.adaptiveNote=note;return out;}
  const amberNoArmCue=s=>/\b(?:hands?|arms?)\s+(?:by|at)\s+(?:the\s+)?side\b|\bno\s+arms?\b/i.test(text(s));
  function applyAmberConstraint(item,ath,ov){const raw=rawOf(item),legDependent=/\b(?:kick|fins?|underwater)\b/i.test(raw)||amberNoArmCue(raw),independent=/\b(?:dive|start|turn|finish)\b/i.test(raw)&&!/\b(?:kick|fins?|underwater)\b/i.test(raw);if(!legDependent||independent)return clone(item);const out=clone(item),requested=text(ov?.patch?.adaptiveMode),mode=AMBER_MODES.some(x=>x.id===requested)?requested:'',selectedStroke=E?.stroke?.(ov?.patch?.stroke||'Choice')||'Choice';out.stroke=selectedStroke;out.equipment=[...(out.equipment||[])].filter(x=>!/\b(?:fins?|kick|paddles?)\b/i.test(String(x)));out.cues=[...(out.cues||[])].filter(c=>!amberNoArmCue(c));adaptiveMeta(out,AMBER_MODES,AMBER_STROKES,'Amber has no functional leg use. Use an upper-body equivalent that preserves the set purpose and rejoin timing. Scull may need up to 2:00 per 50.');out.adaptiveMode=mode;out.adaptivePending=!mode;out.functionalConstraint='no-functional-leg-use';out.constraintApplied='amber-upper-body';return out;}
  function applyConorConstraint(item,ov){const raw=rawOf(item);if(!/\b(?:breaststroke|breast|br)\b/i.test(raw)||!/\bfins?\b/i.test(raw))return clone(item);const out=clone(item),requested=text(ov?.patch?.adaptiveMode),mode=CONOR_MODES.some(x=>x.id===requested)?requested:'Choice non-Breaststroke';adaptiveMeta(out,CONOR_MODES,['Freestyle','Backstroke','Butterfly','Choice'],'No Breaststroke kick with fins.','starter');out.adaptiveMode=mode;out.stroke=mode==='Choice non-Breaststroke'?'Choice':mode;out.adaptationReason='No Breaststroke kick with fins';return out;}
  function adaptiveLabel(out,item,ath){const k=E?.key?.(ath?.full_name)||text(ath?.full_name).toLowerCase().replace(/[^a-z0-9]/g,''),reps=Math.max(1,Number(out?.reps)||1),d=Number(out?.distance)||0,cycle=Number(out?.cycleSeconds)||0;if(k==='amberproudfoot'&&out?.adaptiveOptions?.length){const mode=text(out.adaptiveMode),stroke=E?.stroke?.(out.stroke||'Choice')||'Choice';if(!mode){out.raw=`${reps} × ${d} Upper-body choice${cycle?` @ ${cycleClock(cycle)}`:''}`;out.text=out.raw;out.adaptationReason='Amber upper-body choice · option not selected';return out;}let label='';if(mode==='Pull')label=`Upper-body ${stroke} Pull`;else if(mode==='Paddles'){label=`Upper-body ${stroke} Paddles`;if(!out.equipment.some(x=>/paddles/i.test(String(x))))out.equipment.push('Paddles');}else if(mode==='Swim')label=`Upper-body ${stroke} Swim`;else if(mode==='Drill')label=`Upper-body ${stroke} Drill`;else if(mode==='Scull'){label=`Upper-body ${stroke} Scull`;const min=ceil5((d||50)/50*120);if(cycle<min)rewriteCycle(out,cycle,min);}else label='Upper-body · Body alignment';out.adaptivePending=false;out.raw=`${reps} × ${d} ${label}${Number(out.cycleSeconds)?` @ ${cycleClock(out.cycleSeconds)}`:''}`;out.text=out.raw;out.adaptationReason=`Amber adaptive upper-body · ${mode}`;return out;}if(k==='conorfischer'&&out?.adaptiveOptions?.length){const mode=text(out.adaptiveMode)||'Choice non-Breaststroke';out.raw=`${reps} × ${d} ${mode} with Fins${cycle?` @ ${cycleClock(cycle)}`:''}`;out.text=out.raw;out.adaptationReason='No Breaststroke kick with fins';}return out;}
  // 6 Nov 2026 (Andy, Fri AM: squad 8 x 50 (4 Kick / 4 Drill); Charlotte read "5 × 50 (4 Kick / 4 Drill)"). A written
  // split that adds up to the reps keeps its proportions: fewer reps are rounded to the nearest whole split (4 / 4 -> 2 / 2),
  // and a send-off stretched to the squad's time is worked out again for the new rep count.
  function syncWrittenSplit(out,item){const raw=text(out?.raw||out?.text),m=raw.match(/\((\d{1,2})\s+([A-Za-z][A-Za-z ]*?)\s*\/\s*(\d{1,2})\s+([A-Za-z][A-Za-z ]*?)\)/);if(!m)return out;
    const a=+m[1],b=+m[3],base=Math.max(1,Number(item?.reps)||1),now=Math.max(1,Number(out?.reps)||1);if(a+b!==base||now>=base)return out;
    const g=(x,y)=>y?g(y,x%y):x,unit=base/g(a,b),k=Math.max(1,Math.ceil(now/unit-.5)),reps=k*unit;if(reps>=base)return out;
    const na=a*reps/base,nb=b*reps/base;rewriteLead(out,reps,out.distance);out.raw=text(out.raw).replace(m[0],`(${na} ${m[2]} / ${nb} ${m[4]})`);if(out.text)out.text=text(out.text).replace(m[0],`(${na} ${m[2]} / ${nb} ${m[4]})`);
    const t=out.adaptationTiming;if(t?.mode==='reps-reduced-window-matched'&&t.groupWindowSeconds>0){const next=ceil5(t.groupWindowSeconds/reps);rewriteCycle(out,Number(out.cycleSeconds)||next,next);t.cycleSeconds=next;}
    return out;}
  function applyCharlotteKickBase(out,ath,manualShape){if(manualShape||(E?.key?.(ath?.full_name)||'')!=='charlottemurphy'||Number(out?.distance)!==50)return out;if(!KICK_RE.test(rawOf(out)))return out;if(!(Number(out.cycleSeconds)>0))return out;/* 6 Nov 2026 (Andy, Fri AM: squad 8x50 (4 Kick / 4 Drill) on 10 s rest; Charlotte got @2:15 + 10 s rest). The 2:10-2:20 base replaces a coach send-off; a set on rest has none, so she keeps the squad's rest. */const c=Number(out.cycleSeconds),base=(c>=130&&c<=140)?c:135;if(base!==c)rewriteCycle(out,c,base);out.kickCycleRange={min:130,base:135,max:140,source:'Coach-confirmed Charlotte 50 kick base'};out.adaptationReason='50 kick base 2:10–2:20';out.adaptationTiming={mode:'athlete-rule',cycleSeconds:base,source:'Coach-confirmed Charlotte 50 kick base'};return out;}

  function adaptItem(item,ath,state,session){
    if(item?.kind==='cue')return clone(item);if(item?.kind==='group'){const g=clone(item);g.items=(item.items||[]).map(x=>adaptItem(x,ath,state,session));return g;}if(item?.kind!=='set')return clone(item);
    state=state||{};session=session||{};const p=profile(ath,state),ov=activeOverride(item,ath,state,session),manualShape=shapeOverride(ov),individualStroke=strokeOverride(ov),baseReps=Math.max(1,Number(item.reps)||1),baseDist=Number(item.distance)||0,raw=rawOf(item),key=p.key;
    let out=key==='amberproudfoot'?applyAmberConstraint(item,ath,ov):key==='conorfischer'?applyConorConstraint(item,ov):clone(item);if(individualStroke&&key!=='amberproudfoot')out.stroke=individualStroke;
    if(!manualShape&&p.ratio<.98&&Number(item.timeBoxMinutes)>0){out.adaptationReason=`Timed circuit (${Number(item.timeBoxMinutes)} min) · same as the squad`;return out;}
    if(!manualShape&&p.ratio<.98){
      const evidence=relativeEvidence(item,ath,state,session,individualStroke),quality=isQuality(item),aerobic=isAerobic(item),im=individualStroke?individualStroke==='IM':isIM(item),skill=independentSkill(item),evidenceItem=individualStroke?{...item,stroke:individualStroke}:item,commonSafe=quality&&commonIntervalSafe(evidenceItem,evidence);out.relativeStimulusEvidence=evidence?clone(evidence):null;
      if(skill){out.adaptationReason='Same team exposure · independent skill quality';preserveAuthoredTiming(out,item,'Independent skill quality remains a common-start squad activity');}
      else if(commonSafe){out=clone(out);if(individualStroke)out.stroke=individualStroke;out.adaptationReason='Same team exposure · common interval preserves short quality stimulus';preserveAuthoredTiming(out,item,'Work/rest remains a full-recovery quality stimulus for this swimmer');}
      else{
        if(key==='charlottemurphy'&&baseDist===50&&isKick(item)){const reps=groupReps(item,safeReps(baseReps,baseDist,p.ratio,session,p.returnToStart));if(reps!==baseReps)reshapeWithReps(out,item,reps);}
        const evidenceDistance=relativeDistance(item,evidence,session,p,{protectIM:im}),preservePattern=!!item?.repeatBreakdown||/\bdesc(?:end|ending)?(?:\s+stroke\s+count|\s+sc|\s+1\s*[-–—])/i.test(raw);
        if(evidenceDistance){reshapeWithDistance(out,item,evidenceDistance,session);if(individualStroke)out.stroke=individualStroke;preserveAuthoredTiming(out,item,'Distance adjusted from relative performance evidence so the swimmer can keep common starts');out.adaptationReason=`Relative ${evidence.kind} · ${Math.round(evidence.speedFactor*100)}% squad speed · ${baseDist}→${evidenceDistance} to preserve group rhythm`;out.adaptationConfidence=evidence.confidence;}
        else if(baseReps>1&&hasDistinctRepPattern(item)){
          const labels=[...new Set(item.pattern.filter(x=>x?.text).map(x=>text(x.text)))],desired=nearestPracticalDistance(baseDist*p.ratio,session,{returnToStart:p.returnToStart,minDistance:poolLength(session),maxDistance:baseDist});
          if(desired<baseDist){reshapeWithDistance(out,item,desired,session);if(individualStroke)out.stroke=individualStroke;preserveAuthoredTiming(out,item,'Every round carries a distinct authored stroke; dropping a round would drop that stimulus entirely, so distance is reduced instead and every round is kept at the squad send-off');out.adaptationReason=`Distinct per-round pattern (${labels.join('/')}) retained · ${baseDist}→${desired} so every round stays represented at the squad's time`;out.adaptationConfidence='low';}
          else if(reducePatternGroups(out,item,p.ratio)){if(individualStroke)out.stroke=individualStroke;out.adaptationReason=`Distinct per-round pattern (${labels.join('/')}) retained · ${baseDist}m can't be shortened, so each part is cut to ${out.pattern.map(x=>x.count).join('/')} reps`;out.adaptationConfidence='low';if(Number(item.cycleSeconds)>0)alignReducedRepsToGroupWindow(out,item,baseReps,out.reps,{source:'Distinct per-round pattern',reason:'Each authored part kept; reps reduced per part because the distance cannot be shortened',confidence:'low'});else preserveAuthoredTiming(out,item,'Each authored part kept with fewer reps; authored rest unchanged');}else{out.adaptationReason=`Distinct per-round pattern (${labels.join('/')}) retained · no safe smaller distance available, authored distance kept`;preserveAuthoredTiming(out,item,'Every round carries a distinct authored stroke and could not be safely shortened further; authored distance/interval kept so every round stays represented');}
        }
        else if((im||hasRaceIntent(item)||quality||individualStroke)&&evidence?.referenceSeconds&&Number(item.cycleSeconds)>0){const plan=performancePlan(item,ath,state,session,evidence);applyPerformancePlan(out,item,plan,im?'Modified IM':individualStroke?`Modified ${individualStroke}`:'Relative quality');if(individualStroke)out.stroke=individualStroke;}
        else if(im&&baseReps===1&&baseDist>=200){/* 28 Nov 2026 (Andy: '400 IM' in the warm-up "isn't carrying over" -- Charlotte kept the full 400 while the 400s round it became 200s; his own board had 200 IM). One IM swim shortens to a whole IM: 400 -> 200 -> 100. */const want=baseDist*p.ratio,options=[100,200,400].filter(x=>x<baseDist),desired=options.reduce((a,b)=>Math.abs(b-want)<Math.abs(a-want)?b:a,options[0]);if(desired&&desired<baseDist){reshapeWithDistance(out,item,desired,session);if(individualStroke)out.stroke=individualStroke;preserveAuthoredTiming(out,item,'Whole IM retained at a shorter distance');out.adaptationReason=`Load fallback · ${baseDist} IM→${desired} IM (whole IM)`;out.adaptationConfidence='low';}}
        else if(im){const reps=groupReps(item,safeReps(baseReps,baseDist,p.ratio,session,p.returnToStart));if(reps!==baseReps){reshapeWithReps(out,item,reps);alignIMTeamWindow(out,item,baseReps,reps);}else preserveAuthoredTiming(out,item,'Complete IM units retained; authored interval remains valid');out.adaptationReason='Complete IM units retained · load adjusted by reps while preserving the squad set window';out.adaptationConfidence='low';}
        else if(isKick(item)&&baseDist>=100&&Number(item.cycleSeconds)>0){const reps=groupReps(item,safeReps(baseReps,baseDist,p.ratio,session,p.returnToStart));if(reps!==baseReps){reshapeWithReps(out,item,reps);alignTimedKickWindow(out,item,baseReps,reps);out.adaptationReason=`Kick stimulus · ${baseReps}→${reps} reps · authored ${baseDist}m repeat retained · individual cycle aligned to squad window`;}}
        else if(aerobic&&baseDist>=100){const ratio=evidence?.speedFactor||p.ratio,aerobicReturnToStart=p.returnToStart&&(key==='charlottemurphy'||key==='amberproudfoot'||Number(item.cycleSeconds)>0),desired=nearestPracticalDistance(baseDist*ratio,session,{returnToStart:aerobicReturnToStart,minDistance:Math.min(100,baseDist),maxDistance:baseDist});if(desired<baseDist){reshapeWithDistance(out,item,desired,session);if(individualStroke)out.stroke=individualStroke;preserveAuthoredTiming(out,item,'Aerobic work distance adjusted while the target engine recalculates athlete pace/recovery');out.adaptationReason=`${evidence?.referenceSeconds?'Relative T400':'Load fallback'} · ${baseDist}→${desired} · authored phases retained`;out.adaptationConfidence=evidence?.confidence||'low';}else{const reps=groupReps(item,safeReps(baseReps,baseDist,p.ratio,session,aerobicReturnToStart));if(reps!==baseReps){reshapeWithReps(out,item,reps);alignReducedRepsToGroupWindow(out,item,baseReps,reps,{source:evidence?.referenceSeconds?'Relative T400':'Load fallback',reason:'Aerobic reps reduced because distance cannot shorten without losing the aerobic unit; interval recalculated so total time still matches the squad set window',confidence:evidence?.confidence||'low'});out.adaptationReason=`${evidence?.referenceSeconds?'Relative T400':'Load fallback'} · reps adjusted because distance cannot shorten without losing the aerobic unit · interval recalculated to match squad set time`;out.adaptationConfidence=evidence?.confidence||'low';}}}
        else if(baseDist>50&&!preservePattern){if(baseReps===1){const desired=nearestPracticalDistance(baseDist*p.ratio,session,{returnToStart:p.returnToStart,minDistance:poolLength(session),maxDistance:baseDist});if(desired<baseDist){reshapeWithDistance(out,item,desired,session);out.adaptationReason=`Load fallback · ${baseDist}→${desired} single continuous work`;out.adaptationConfidence='low';}}else{const reps=groupReps(item,safeReps(baseReps,baseDist,p.ratio,session,p.returnToStart));if(reps!==baseReps){reshapeWithReps(out,item,reps);alignReducedRepsToGroupWindow(out,item,baseReps,reps,{source:'No fair performance evidence available',reason:'No fair performance evidence requires a shorter repeat; interval recalculated so total time still matches the squad set window',confidence:'low'});out.adaptationReason=`Load fallback · ${baseReps}→${reps} reps · authored ${baseDist}m repeat retained · interval recalculated to match squad set time`;out.adaptationConfidence='low';}}}
        else if(baseDist<=50&&baseReps*baseDist<=300&&sameTeamExposure(item)){out.adaptationReason='Same team exposure · short work retained with squad · load recovered elsewhere';preserveAuthoredTiming(out,item,'Short work remains connected to the squad; global load is not enforced by cutting every small set');}
        else{const reps=groupReps(item,safeReps(baseReps,baseDist,p.ratio,session,p.returnToStart));if(reps!==baseReps){reshapeWithReps(out,item,reps);out.adaptationReason=`${Math.round(p.ratio*100)}% load fallback · no fair performance comparator · interval recalculated to match squad set time`;out.adaptationConfidence='low';if(Number(item.cycleSeconds)>0)alignReducedRepsToGroupWindow(out,item,baseReps,reps,{source:'No fair performance comparator available',reason:'Fallback rep reduction; interval recalculated so total time still matches the squad set window',confidence:'low'});}}
      }
    }
    // Real coaching failure this fixes (Andy, live, 21 Sept 2026, direct instruction): "mckenzies kick times
    // need to change, why would we reduce reps if she was capable of going on the same send off." A
    // McKenzie-specific rule right here used to unconditionally call preserveAuthoredTiming() after the
    // general reps-reduction logic above had ALREADY correctly computed a reduced rep count (12->8) AND a
    // proportionally longer interval via alignReducedRepsToGroupWindow (the same "fewer reps -> longer
    // interval, same total squad-window time" rule every other swimmer in this app already gets, per Andy's
    // own 4 Sept design comment above alignReducedRepsToGroupWindow) -- silently overwriting that correct
    // interval back to the original, unchanged send-off. Her rep count changing at all already means the
    // engine judged she could not hold the full volume at that send-off; locking the interval afterward
    // directly contradicted the reason the reps were reduced in the first place, with no documented reason
    // for the exception. Removed entirely -- her 50m kicks now go through the exact same general fallback
    // (line ~210 above) as every other swimmer's kick set, with no name-specific carve-out. See
    // tests/mckenzie-kick-interval-not-locked-20260921.cjs.
    syncWrittenSplit(out,item);applyCharlotteKickBase(out,ath,manualShape);adaptiveLabel(out,item,ath);applyOverride(out,ov);syncRepeatBreakdown(out,item);return out;
  }

  function samePrescription(a,b){return Number(a?.reps||1)===Number(b?.reps||1)&&Number(a?.distance||0)===Number(b?.distance||0)&&E?.stroke?.(a?.stroke||'')===E?.stroke?.(b?.stroke||'')&&Number(a?.restSeconds||0)===Number(b?.restSeconds||0)&&Number(a?.cycleSeconds||0)===Number(b?.cycleSeconds||0)&&text(a?.raw).replace(/@\s+/g,'@')===text(b?.raw).replace(/@\s+/g,'@')&&text(a?.repeatBreakdownCue)===text(b?.repeatBreakdownCue);}

  // 19 Oct 2026 (Andy, Mon AM: Charlotte got the full "5 Rounds: 100 Kick Build / 2 x 25 Kick" -- 750m, the same as the
  // squad -- in a session where she does just over half). A single 100 or 2 x 25 can't sensibly be shortened, so the
  // sets inside a round set came back unchanged and nothing reduced her volume. When none of the sets inside the round
  // set were reduced, she does fewer ROUNDS instead (her volume ratio, at least one round) -- same work, same purpose,
  // less of it. If the sets themselves were reduced, the rounds stay as written (no double reduction).
  function adaptGroup(node,ath,state,session){state=state||{};let items=(node?.items||[]).map(x=>x?.kind==='set'?adaptItem(x,ath,state,session):x?.kind==='group'?adaptGroup(x,ath,state,session):x);
    const base=Math.max(1,Number(node?.rounds)||1),ratio=Number(profile(ath,state)?.ratio);let rounds=base;
    // 1 Dec 2026 (Andy's Tue PM "24x50 / 1 build on 60 / 2 @200p on 1:15 / 1 max on 3 00" -- six rounds of four 50s):
    // rounds of short reps (50s and under) keep each round whole for a modified swimmer and drop whole rounds instead
    // (Charlotte 4 rounds, not 6 rounds of 1 build / 1 @200p / 1 max). Her own send-off stays where a rep count wasn't
    // cut; otherwise the squad's.
    const sets=(node?.items||[]).filter(x=>x?.kind==='set');
    if(Number.isFinite(ratio)&&ratio<0.98&&base>1&&sets.length&&sets.every(x=>Number(x.distance)>0&&Number(x.distance)<=50)&&(node?.items||[]).every(x=>x?.kind==='set')){
      items=(node.items||[]).map((x,i)=>{const a=items[i];if(Number(a?.reps||1)===Number(x.reps||1)&&Number(a?.distance||0)===Number(x.distance||0))return a;const out={...a,reps:x.reps,distance:x.distance,cycleSeconds:x.cycleSeconds,restSeconds:x.restSeconds,raw:x.raw,text:x.text,cues:[...(x.cues||[])],adaptationReason:'Whole round kept · fewer rounds'};return out;});
      rounds=Math.max(1,Math.round(base*ratio));return{...node,items,rounds,baseRounds:base,roundsAdapted:rounds!==base};}
    const sameVolume=(node?.items||[]).every((x,i)=>x?.kind!=='set'||(Number(x.reps||1)===Number(items[i]?.reps||1)&&Number(x.distance||0)===Number(items[i]?.distance||0)));
    if(Number.isFinite(ratio)&&ratio<0.98&&base>1&&sameVolume)rounds=Math.max(1,Math.round(base*ratio));
    return{...node,items,rounds,baseRounds:base,roundsAdapted:rounds!==base};}
  return{VERSION,profile,adaptItem,adaptGroup,samePrescription,poolLength,safeReps,safeDistance,isIM,isAerobic,isQuality,isKick,hasRaceIntent,targetDriven,sameTeamExposure,shapeOverride,AMBER_MODES,AMBER_STROKES,CONOR_MODES,relativeEvidence,commonIntervalSafe,performancePlan,relevantGroupAthletes,internals:{remapRepPattern,remapRepInstructions,remapComposition,rewriteInstructionRanges,descentCueForReps,energyZones,applyCharlotteKickBase,preserveAuthoredTiming,bestEventSeconds,t400Seconds,relevantGroupAthletes,relativeEvidence,performancePlan,imPerformancePlan,applyPerformancePlan,applyIMPerformancePlan,alignIMTeamWindow,alignTimedKickWindow,alignReducedRepsToGroupWindow,invalidateDistanceTarget,rewriteCycle,rewriteLead,repeatCue,syncRepeatBreakdown,nearestPracticalDistance,comparisonEventSpec,referenceValues,strokeOverride}};
});
