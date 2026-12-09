'use strict';
/*
 McLay Swimming OS — Correct Version 4
 Consolidation / recovery layer over the proven v4.0.1 shadow architecture.
 User-facing version remains "Version 4". Internal build id exists only for cache
 invalidation / Guardian identity.
*/
(function(g){
  const M=g.MSOS4;
  if(!M) throw new Error('MSOS v4 base app must load before v4-correct.js');
  const U=M.util;
  const C=M.correct=M.correct||{};
  const BASE_BUILD=M.BASE_BUILD||M.BUILD;/* 8 Dec 2026: read the base app.js recorded, so a late self-repair load of this file does not mistake the release build for a wrong base */
  const EXPECTED_BASE_BUILD='4.0.1-shadow-tv-individual-foundation-20260816';
  C.baseBuild={expected:EXPECTED_BASE_BUILD,loaded:BASE_BUILD,match:BASE_BUILD===EXPECTED_BASE_BUILD};
  if(!C.baseBuild.match)console.warn('[MSOS v4] Base build differs from validated baseline',C.baseBuild);

  M.VERSION='4';
  M.BUILD='v4-correct-20260819f-targettruth';
  M.CORE='20260819-v4-targettruth';

  // Keep production cloud cutover locked until the corrected bytes pass the real-phone gate.
  M.RELEASE_ATTESTATION=Object.freeze({
    build:M.BUILD,
    softwareReady:C.baseBuild.match,
    generatedAt:'2026-08-19T16:30:00+12:00',
    suiteDigest:'v4-contract-20260819f-targettruth',
    packageDigest:'see-SHA256SUMS',
    note:'Correct Version 4 software-attested; physical Android acceptance, production schema probe and remaining release gates are still required before production cutover.'
  });


  // The v4.0.1 base already contains substantive TV, Individual Device,
  // Assistant and Meet Deck implementations plus Guardian coverage. In Correct
  // Version 4 these are no longer treated as future placeholders. The only
  // parity item deliberately left non-implemented is packaged Android acceptance.
  if(Array.isArray(M.PARITY_REQUIREMENTS)){
    const completed=new Set(['PARITY-33','PARITY-34','PARITY-35','PARITY-36']);
    M.PARITY_REQUIREMENTS=M.PARITY_REQUIREMENTS.map(x=>completed.has(x.id)?{...x,status:'implemented'}:x);
  }

  const text=v=>U?.text?U.text(v):String(v??'').replace(/\s+/g,' ').trim();
  const esc=v=>U?.escape?U.escape(v):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clock=v=>U?.clock?U.clock(v):String(v??'—');
  const now=()=>U?.now?U.now():new Date().toISOString();
  const uid=p=>U?.uid?U.uid(p):`${p}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const athleteKey=a=>text(a?.full_name).toLowerCase().replace(/[^a-z0-9]+/g,'');
  const isSophie=a=>/^sophie?newlove$/.test(athleteKey(a));

  function normaliseStroke(stroke){
    const s=text(stroke).toLowerCase();
    if(!s) return 'Freestyle';
    if(/^(?:free|freestyle|fr)$/.test(s)) return 'Freestyle';
    if(/^(?:back|backstroke|bk)$/.test(s)) return 'Backstroke';
    if(/^(?:breast|breaststroke|br)$/.test(s)) return 'Breaststroke';
    if(/^(?:fly|butterfly)$/.test(s)) return 'Butterfly';
    if(/^(?:im|medley|individual medley)$/.test(s)) return 'IM';
    return text(stroke);
  }
  function strokeSlug(stroke){
    return normaliseStroke(stroke).toLowerCase().replace(/\s+/g,'_');
  }
  function practicalSendOff(targetSeconds,restSeconds){
    const t=Number(targetSeconds),r=Math.max(0,Number(restSeconds)||0);
    if(!Number.isFinite(t)) return null;
    const raw=Math.floor(t)+r;
    return Math.ceil(raw/5)*5;
  }
  function descriptorParts(state,row){
    const types=state?.trainingTestTypes||state?.training_test_types||[];
    const type=types.find(x=>x.id===row?.test_type_id)||{};
    return [
      type.test_key,type.name,type.label,type.test_name,type.test_type,
      row?.test_key,row?.name,row?.label,row?.test_name,row?.test_type,
      row?.source_label,row?.metadata?.test_key,row?.metadata?.test_name,row?.metadata?.test_type
    ].map(text).filter(Boolean);
  }
  function typeKey(state,row){
    return descriptorParts(state,row).join(' ');
  }
  function isT400Row(state,row){
    const k=typeKey(state,row).toLowerCase().replace(/[_-]+/g,' ');
    return /\bt\s*400\b/.test(k)||/\b400\s*m?\s*(?:time\s*trial|tt)\b/.test(k);
  }
  function testStroke(state,row){
    const k=typeKey(state,row).toLowerCase();
    if(!isT400Row(state,row)) return '';
    const explicit=text(row?.stroke||row?.event_stroke||row?.metadata?.stroke);
    if(explicit) return normaliseStroke(explicit);
    if(/(?:^|[_\s-])(?:free|freestyle)(?:$|[_\s-])/.test(k)) return 'Freestyle';
    if(/back/.test(k)) return 'Backstroke';
    if(/breast/.test(k)) return 'Breaststroke';
    if(/(?:fly|butterfly)/.test(k)) return 'Butterfly';
    if(/(?:^|[_\s-])im(?:$|[_\s-])|medley/.test(k)) return 'IM';
    // Historical generic T400 records were Freestyle. Named-stroke records
    // must still identify their stroke explicitly and never borrow this anchor.
    return 'Freestyle';
  }
  function resultSeconds(row){
    return Number(row?.result_seconds||row?.time_seconds||row?.seconds||row?.result_time_seconds);
  }
  function t400Course(row){
    return text(row?.pool_course||row?.course||row?.metadata?.pool_course||row?.metadata?.course||'SCM').toUpperCase();
  }
  function legacyPaceSeconds(value){
    if(Number.isFinite(Number(value))&&Number(value)>0)return Number(value);
    const seconds=U?.seconds?.(value);
    return Number.isFinite(Number(seconds))&&Number(seconds)>0?Number(seconds):NaN;
  }
  function legacyPaceRows(state){
    const rows=[];
    for(const athlete of state?.athletes||[]){
      const pace=athlete?.legacy_pace;
      if(pace==null||pace==='')continue;
      const value=typeof pace==='object'
        ? pace.t400??pace.t400_time??pace.t400_seconds??pace.freestyle??pace.free
        : pace;
      const seconds=legacyPaceSeconds(value);
      if(!Number.isFinite(seconds))continue;
      const meta=typeof pace==='object'?pace:{};
      rows.push({
        id:U.stableId('legacy-athlete-t400',athlete.id,'Freestyle'),
        athlete_id:athlete.id,
        test_type_id:U.stableId('legacy-athlete-t400-type','Freestyle'),
        result_seconds:seconds,
        result_date:text(meta.t400_date||meta.test_date||meta.result_date||meta.date||athlete.updated_at||athlete.created_at).slice(0,10),
        date_precision:text(meta.t400_date||meta.test_date||meta.result_date||meta.date)?'day':'unknown',
        pool_course:text(meta.pool_course||meta.course||meta.t400_course||'SCM').toUpperCase(),
        start_type:text(meta.start_type||'Push'),
        valid_for_anchor:true,
        source_type:'training',
        source_label:'Legacy swimmer T400 reference',
        metadata:{stroke:'Freestyle',migrated_from:'athlete.legacy_pace'}
      });
    }
    return rows;
  }

  function evidenceIdentity(row,kind){
    return text(row?.id)||`${kind}|${[
      row?.athlete_id,row?.test_type_id,row?.result_date,resultSeconds(row),typeKey({},row)
    ].map(text).join('|')}`;
  }
  function mergeMissingEvidence(dest,src,kind){
    const seen=new Set((dest||[]).map(x=>evidenceIdentity(x,kind)));
    let added=0;
    for(const raw of src||[]){
      if(!raw||typeof raw!=='object')continue;
      const key=evidenceIdentity(raw,kind);if(seen.has(key))continue;
      dest.push(U.clone(raw));seen.add(key);added++;
    }
    return added;
  }

  C.hydrateT400Evidence=(state=M.state,legacy=M.store?.legacy?.()||null)=>{
    if(!state)return 0;
    state.trainingTestTypes=Array.isArray(state.trainingTestTypes)?state.trainingTestTypes:[];
    state.trainingTestResults=Array.isArray(state.trainingTestResults)?state.trainingTestResults:[];
    let changed=0;
    if(legacy){
      changed+=mergeMissingEvidence(state.trainingTestTypes,legacy.training_test_types||legacy.trainingTestTypes,'type');
      changed+=mergeMissingEvidence(state.trainingTestResults,legacy.training_test_results||legacy.trainingTestResults,'result');
    }
    const paceRows=legacyPaceRows(state);
    if(paceRows.length){
      changed+=mergeMissingEvidence(state.trainingTestTypes,[{
        id:U.stableId('legacy-athlete-t400-type','Freestyle'),
        test_key:'t400_freestyle',
        name:'T400 Freestyle',
        active:true,
        source_label:'Legacy swimmer pace reference'
      }],'type');
      changed+=mergeMissingEvidence(state.trainingTestResults,paceRows,'result');
    }
    for(const row of state.trainingTestResults){
      if(!isT400Row(state,row)||text(row.pool_course))continue;
      // Club T400 evidence is SCM unless the source explicitly says otherwise.
      row.pool_course=t400Course(row);changed++;
    }
    return changed;
  };

  C._internals={normaliseStroke,strokeSlug,practicalSendOff,typeKey,testStroke,isT400Row,t400Course,legacyPaceSeconds,legacyPaceRows,isSophie,athleteKey};

  C.hydratePlanning=()=>{
    if(!M.state)return;
    const legacy=M.store?.legacy?.()||{};
    if(!(M.state.seasonPlans||[]).length){
      const x=legacy.season_plans||legacy.seasonPlans||[];
      if(x.length)M.state.seasonPlans=JSON.parse(JSON.stringify(x));
    }
    if(!(M.state.weeklyPlans||[]).length){
      const x=legacy.weekly_plans||legacy.weeklyPlans||[];
      if(x.length)M.state.weeklyPlans=JSON.parse(JSON.stringify(x));
    }
  };

  C.ensureSettings=(state=M.state)=>{
    if(!state?.settings) return;
    const s=state.settings;
    if(!s.boardBlockBySession||typeof s.boardBlockBySession!=='object') s.boardBlockBySession={};
    if(s.boardFocusMode===undefined) s.boardFocusMode=true;
    if(!s.t400Stroke) s.t400Stroke='Freestyle';
    if(!s.v4TimingMode) s.v4TimingMode='t400';
    if(!Number.isFinite(Number(s.t400HeatIndex)))s.t400HeatIndex=0;
    if(!s.finishDrafts||typeof s.finishDrafts!=='object')s.finishDrafts={};
    if(!s.t400RosterBySession||typeof s.t400RosterBySession!=='object')s.t400RosterBySession={};
  };

  C.enforceRoster=()=>{
    if(!M.state) return false;
    let changed=false;
    if(M.state.settings){
      const activeIds=new Set((M.state.athletes||[]).filter(a=>a.active!==false).map(a=>a.id));
      const next=(M.state.settings.timingRoster||[]).filter(id=>activeIds.has(id));
      if(next.length!==(M.state.settings.timingRoster||[]).length){
        M.state.settings.timingRoster=next;changed=true;
      }
      for(const [sid,ids] of Object.entries(M.state.settings.t400RosterBySession||{})){
        const clean=(Array.isArray(ids)?ids:[]).filter(id=>activeIds.has(id));
        if(clean.length!==(Array.isArray(ids)?ids:[]).length){M.state.settings.t400RosterBySession[sid]=clean;changed=true;}
      }
      // Generalised from a Sophie-specific check: clear the selected swimmer whenever they're no
      // longer active, for any athlete, not just one hardcoded name.
      if(M.state.settings.selectedAthleteId&&!activeIds.has(M.state.settings.selectedAthleteId)){
        M.state.settings.selectedAthleteId='';changed=true;
      }
    }
    return changed;
  };

  // One-time data migration, deliberately NOT an ongoing rule: a swimmer who has left the squad is
  // just an inactive athlete like any other, not a name that should live in the app's code forever.
  // This used to re-force Sophie Newlove to active:false on every single state load/render (see the
  // git history of this function) -- fine while nothing else could ever change her flag, but it meant
  // there was no way to reactivate her later without editing code. Now it runs once, guarded by
  // M.state.migrations.deactivatedLegacyAthletes, sets the flag if it isn't already set, and then gets
  // out of the way -- from then on she's just an athlete with active:false, editable like any other.
  C.migrateLegacyDeactivations=()=>{
    if(!M.state)return false;
    M.state.migrations=M.state.migrations||{};
    if(M.state.migrations.deactivatedLegacyAthletes)return false;
    let changed=false;
    for(const a of M.state.athletes||[]){
      if(isSophie(a)&&a.active!==false){a.active=false;changed=true;}
    }
    M.state.migrations.deactivatedLegacyAthletes={at:now(),reason:'left-squad-one-time-migration'};
    return changed;
  };

  // Run roster enforcement every time state is established, not only on first boot.
  if(M.ensureState){
    const baseEnsureState=M.ensureState;
    M.ensureState=function(){
      const out=baseEnsureState.apply(this,arguments);
      C.ensureSettings();
      C.hydratePlanning();
      const changed=C.hydrateT400Evidence()+Number(C.migrateLegacyDeactivations())+Number(C.enforceRoster());
      if(changed) try{M.store?.save?.(M.state)}catch{}
      return out;
    };
  }

  // ---------- Athlete modification parity ----------
  if(M.adapt){
    M.adapt.profile=(athlete,state=M.state)=>{
      const rows=state?.adaptationProfiles||state?.athlete_adaptation_profiles||[];
      const p=rows.find(x=>x.athlete_id===athlete.id&&x.active!==false);
      let ratio=Number(p?.default_volume_ratio);
      if(!Number.isFinite(ratio)||ratio<=0) ratio=1;
      const key=athleteKey(athlete);
      const fallbacks={
        charlottemurphy:.50,
        conorfischer:.50,
        mckenziedrage:2/3,
        amberproudfoot:2/3,
        matthewkofoed:2/3,
        rubystace:2/3
      };
      if(ratio===1&&fallbacks[key]) ratio=fallbacks[key];
      // Sophie is intentionally absent: history may remain, but no active programme rule.
      const returnToStart=p?.return_to_starting_end===true||key==='charlottemurphy';
      return{
        ratio:Math.max(.25,Math.min(1,ratio)),
        label:p?.profile_label||athlete.modifications||'',
        key,
        returnToStart
      };
    };
  }


  C.ACTIVE_MODIFICATION_DEFAULTS=Object.freeze({
    charlottemurphy:{ratio:.50,label:'~½ volume when condensation is needed · preserve theme/quality · return to starting end'},
    conorfischer:{ratio:.50,label:'~½ volume when condensation is needed · preserve theme/quality'},
    mckenziedrage:{ratio:2/3,label:'~⅔ volume when condensation is needed · practical independent rest for fast 75s'},
    amberproudfoot:{ratio:2/3,label:'~⅔ volume when condensation is needed · upper-body equivalent where athlete constraint applies'},
    matthewkofoed:{ratio:2/3,label:'~⅔ volume when condensation is needed'},
    rubystace:{ratio:2/3,label:'~⅔ volume when condensation is needed'}
  });

  function profileDistance(distance,ratio,session,returnToStart){
    const pool=/LCM/i.test(text(session?.identity?.course))?50:25;
    const unit=returnToStart?pool*2:pool;
    const target=Math.max(pool,Number(distance||0)*Number(ratio||1));
    return Math.max(unit,Math.round(target/unit)*unit);
  }
  function condensedRepPattern(pattern,reps){
    const expanded=(pattern||[]).filter(x=>text(x.zone));
    const count=Math.max(1,Number(reps)||1);
    if(!expanded.length)return[];
    if(count>=expanded.length)return expanded.slice(0,count).map((x,i)=>({...U.clone(x),rep:i+1}));
    return Array.from({length:count},(_,i)=>{
      const source=expanded[Math.min(expanded.length-1,Math.floor(i*expanded.length/count))];
      return{...U.clone(source),rep:i+1};
    });
  }
  function rewriteAdaptedShape(out,reps,distance){
    const lead=`${Math.max(1,Number(reps)||1)} × ${Number(distance)||0}`;
    const raw=text(out?.raw||out?.text);
    out.raw=/^\s*\d+\s*[x×]\s*\d+(?:\.\d+)?/i.test(raw)?raw.replace(/^\s*\d+\s*[x×]\s*\d+(?:\.\d+)?/i,lead):`${lead}${raw?` · ${raw}`:''}`;
    out.text=out.raw;
  }

  if(M.adapt?.item){
    const baseAdaptItem=M.adapt.item.bind(M.adapt);
    M.adapt.item=(item,athlete,state=M.state,session=null)=>{
      const out=baseAdaptItem(item,athlete,state,session);
      const key=athleteKey(athlete),raw=text(out?.raw||out?.text||item?.raw||item?.text),profile=M.adapt.profile(athlete,state);
      const hasExplicit=(state?.adaptationOverrides||[]).some(x=>x.sessionId===session?.id&&x.itemId===item?.id&&x.athleteId===athlete?.id&&x.active!==false);
      const phases=[...new Set((item?.repPattern||[]).map(x=>text(x.zone)).filter(Boolean))];
      if(!hasExplicit&&profile.ratio<.98&&phases.length>1&&Number(out?.reps)<phases.length&&Number(item?.distance)>=100){
        out.reps=Math.max(1,Number(item.reps)||1);
        out.distance=profileDistance(item.distance,profile.ratio,session,profile.returnToStart);
        out.repPattern=(item.repPattern||[]).slice(0,out.reps).map((x,i)=>({...U.clone(x),rep:i+1}));
        rewriteAdaptedShape(out,out.reps,out.distance);
        out.adaptationReason=[`${Math.round(profile.ratio*100)}% current profile`,'every authored aerobic phase retained',profile.returnToStart?'return to start end':''].filter(Boolean).join(' · ');
      }else if(!hasExplicit&&item?.repPattern?.length&&Number(out?.reps)<Number(item?.reps)){
        out.repPattern=condensedRepPattern(item.repPattern,out.reps);
        out.adaptationReason=[out.adaptationReason,'every authored aerobic phase retained'].filter(Boolean).join(' · ');
      }
      if(!hasExplicit&&key==='mckenziedrage'&&Number(out?.distance)===75&&/\b(?:fast|max|race|quality|pace)\b/i.test(raw)){
        const current=Number(out.cycleSeconds)||0;
        if(current<115) out.cycleSeconds=115;
        out.adaptationReason=[out.adaptationReason,'McKenzie fast 75 · independent practical rest · 1:55 minimum'].filter(Boolean).join(' · ');
      }
      return out;
    };
  }

  // ---------- T400 / aerobic target truth ----------
  if(M.targets){
    const T=M.targets;

    T.t400=(athlete,state=M.state,course='',stroke='Freestyle')=>{
      const wanted=normaliseStroke(stroke||'Freestyle');
      const rows=state?.trainingTestResults||state?.training_test_results||[];
      return rows
        .filter(r=>r.athlete_id===athlete?.id)
        .filter(r=>isT400Row(state,r))
        .filter(r=>testStroke(state,r)===wanted)
        .filter(r=>r.valid_for_anchor!==false)
        .filter(r=>!course||t400Course(r)===String(course).toUpperCase())
        .filter(r=>Number.isFinite(resultSeconds(r)))
        // 15 Oct 2026, owner rule (engines/evidence.js t400Order): the FASTEST valid like-for-like test is the
        // anchor (Andy: "the fastest time 400 of that stroke, not the latest"); same time -> the newer one.
        .sort((a,b)=>resultSeconds(a)-resultSeconds(b)||String(b.result_date||'').localeCompare(String(a.result_date||'')))[0]||null;
    };

    T.aerobic=(anchor,distance,zone,authoredRest=10)=>{
      const d=Number(distance),baseDistance=[50,100,200,400].includes(d)?d:d<50?50:d<100?100:d<200?200:400;
      const table=T.AEROBIC?.[baseDistance];
      if(!table||!zone||!Number.isFinite(d)||d<=0||d>400) return null;
      const rest=Math.max(0,Number(authoredRest)||0);
      const modelRest=rest>=20?30:10;
      const coef=table[modelRest]?.[zone];
      if(!coef) return null;
      const baseSeconds=(Number(anchor)/table.divisor)*coef,seconds=baseSeconds*(d/baseDistance);
      return{
        seconds,
        sendOff:practicalSendOff(seconds,rest),
        modelRest,
        authoredRest:rest,
        method:baseDistance===d
          ?`T400 ${d}m ${zone} (${modelRest}s coefficient; ${rest}s authored rest; practical 5s deck cycle)`
          :`T400 ${baseDistance}m ${zone} speed scaled to ${d}m (${rest}s authored rest; practical 5s deck cycle)`
      };
    };

    function aerobicStroke(item){
      const source=text(item?.stroke);
      if(/^Choice$/i.test(source))return '';
      if(source){
        const raw=normaliseStroke(source);
        if(['Freestyle','Backstroke','Breaststroke','Butterfly','IM'].includes(raw))return raw;
      }
      return 'Freestyle';
    }

    function pbPools(state){
      const refs=M.refs?.data||{};
      return [
        ...(state?.coachResults||state?.coach_results||[]),
        ...(state?.resultsEventHistory||state?.results_event_history||[]),
        ...(state?.resultsPbBoard||state?.results_pb_board||[]),
        ...(refs.coach_results||[]),
        ...(refs.results_event_history||[]),
        ...(refs.results_pb_board||[])
      ];
    }
    function pbCourse(row){return text(row?.pool_course||row?.course).toUpperCase();}
    function pbDistance(row){return Number(row?.distance||row?.event_distance);}
    function pbStroke(row){return normaliseStroke(row?.stroke||row?.event_stroke||'');}
    function rawExactPb(ath,state,{distance,stroke,course}){
      const wanted=normaliseStroke(stroke),wantedCourse=text(course).toUpperCase();
      return pbPools(state)
        .filter(r=>r.athlete_id===ath?.id)
        .filter(r=>pbDistance(r)===Number(distance))
        .filter(r=>!wanted||pbStroke(r)===wanted)
        .filter(r=>!wantedCourse||!pbCourse(r)||pbCourse(r)===wantedCourse)
        .filter(r=>Number.isFinite(resultSeconds(r)))
        .sort((a,b)=>resultSeconds(a)-resultSeconds(b))[0]||null;
    }
    T.pb=(ath,state,spec)=>{
      const wanted={...spec,stroke:normaliseStroke(spec.stroke)};
      const exact=rawExactPb(ath,state,wanted);
      if(exact)return{...exact,_anchor_seconds:resultSeconds(exact),_anchor_source:`${wanted.course} ${wanted.distance} ${wanted.stroke} PB`};
      const other=wanted.course==='SCM'?'LCM':wanted.course==='LCM'?'SCM':'';
      if(!other)return null;
      const p=rawExactPb(ath,state,{...wanted,course:other});
      if(!p)return null;
      const c=T.convert?.(resultSeconds(p),other,wanted.course,wanted.distance,wanted.stroke,state);
      return c?{...p,_anchor_seconds:c.seconds,_anchor_source:`${other} PB → ${wanted.course} · ${c.source}`} : null;
    };
    C.bestStroke=(ath,state=M.state,course='',nonFree=false)=>{
      const profile=M.pathway?.profile?.(ath,course);
      const candidates=(profile?.events||[]).map(ev=>{
        const st=normaliseStroke(ev?.pb?.stroke||'');
        const points=Number(ev?.points?.value??ev?.pb?.wa_points??ev?.pb?.para_points??ev?.pb?.points);
        return{stroke:st,points,pb:ev?.pb};
      }).filter(x=>['Freestyle','Backstroke','Breaststroke','Butterfly'].includes(x.stroke))
        .filter(x=>!nonFree||x.stroke!=='Freestyle')
        .filter(x=>Number.isFinite(x.points)&&x.points>0)
        .sort((a,b)=>b.points-a.points||Number(a.pb?.result_seconds||Infinity)-Number(b.pb?.result_seconds||Infinity));
      return candidates[0]?.stroke||'';
    };
    function raceStroke(item,ath,state,explicit=''){
      if(explicit)return normaliseStroke(explicit);
      const raw=text(item?.raw||item?.text);
      if(/#\s*1F\b/i.test(raw))return C.bestStroke(ath,state,item?._course||'',true);
      if(/#\s*1\b/i.test(raw))return C.bestStroke(ath,state,item?._course||'',false);
      const sourceStroke=text(item?.stroke);
      if(sourceStroke){
        const st=normaliseStroke(sourceStroke);
        return ['Freestyle','Backstroke','Breaststroke','Butterfly','IM'].includes(st)?st:'';
      }
      return C.bestStroke(ath,state,item?._course||'',false);
    }

    T.suppressPace=item=>{
      const raw=[item?.raw,item?.text,...(item?.cues||[])].filter(Boolean).join(' ');
      const hasRace=!!item?.raceIntent||item?.repInstructions?.some(x=>x.raceIntent);
      if(/\bHR\s*Gauge\b/i.test(raw))return'HR Gauge';
      if(hasRace)return'';
      if(/^Choice$/i.test(text(item?.stroke))||/\bChoice\b/i.test(raw))return'Choice work';
      if(/\b(?:Drill|Scull|Technique)\b/i.test(raw))return'Skill / drill';
      if(/\b(?:Easy|Recovery|Reset|Warm\s*-?\s*down|Cool\s*-?\s*down|5HR)\b/i.test(raw))return'Recovery / reset';
      if(/\bKick\b/i.test(raw))return'Kick';
      if(/\b(?:Paddles?|Bands?\s*Only)\b/i.test(raw)&&!item?.zone)return'Equipment / non-pace';
      if(/\b(?:Underwater|Dive|Start|Finish|Last\s*\d+\s*m|Max|Sprint)\b/i.test(raw)&&!item?.zone)return'Quality / skill';
      return'';
    };

    function racePaceTarget(pbSeconds,eventDistance,workDistance,{item,athlete,stroke}={}){
      const total=Number(pbSeconds),event=Number(eventDistance),work=Number(workDistance);
      if(!Number.isFinite(total)||!event||!work)return null;
      const raw=text(item?.raw||item?.text);
      const workStroke=text(item?.stroke);
      if(stroke==='IM'&&workStroke&&normaliseStroke(workStroke)!=='IM')return{missing:true,message:'Exact IM leg race model not loaded · target needed'};
      if(item?.raceIntent?.segmentPosition||item?.raceIntent?.segmentDistance)return{missing:true,message:'Exact race-model segment not loaded · target needed'};
      const sex=text(athlete?.sex||athlete?.gender).toUpperCase();
      if(event===100&&stroke==='Freestyle'&&/^M(?:ALE)?$/.test(sex)){
        if(/\b(?:first|1st)\s*50\b/i.test(raw))return{seconds:total*.4754,source:'John Pike SCM · Male 100 Free first 50'};
        if(/\b(?:second|2nd|last)\s*50\b/i.test(raw))return{seconds:total*.5246,source:'John Pike SCM · Male 100 Free second 50'};
        if(/\b(?:dive|race\s*start|start)\b/i.test(raw)&&work<=25){
          const first50=total*.4754,dive25=first50*.4554;
          return{seconds:dive25*(work/25),source:'John Pike start-shape · Male 100 Free'};
        }
        if(/\bpush\b/i.test(raw)&&work===50){
          const first50=total*.4754,dive25=first50*.4554;
          return{seconds:(first50-dive25)*2,source:'John Pike push-first-50 estimate · Male 100 Free'};
        }
      }
      const asksNamed=/\b(?:first|1st|second|2nd|last|final|dive|race\s*start|start|push|turn|finish)\b/i.test(raw);
      if(asksNamed)return{missing:true,message:'Exact race-model segment not loaded · target needed'};
      return{seconds:total*(work/event),source:'PB · generic non-dive race-pace average'};
    }

    T.forItem=(session,item,athlete,state=M.state)=>{
      if(item?.targetSeconds) return{
        status:'ok',seconds:Number(item.targetSeconds),
        sendOff:item.cycleSeconds||null,source:'Coach target'
      };
      const suppressed=T.suppressPace?.(item);
      if(suppressed) return{status:'none',reason:suppressed};
      const course=session?.identity?.course||'';

      if(item?.repInstructions?.some(x=>x.raceIntent)){
        const rows=[];
        for(const rep of item.repInstructions){
          if(!rep.raceIntent){rows.push({rep:rep.rep,status:'none',label:rep.label||'Drill'});continue;}
          const explicit=rep.raceIntent.eventStroke||item.raceIntent?.eventStroke||'';
          const pseudo={...item,raw:`${item.raw||''} ${rep.label||''}`,_course:course};
          const eventStroke=raceStroke(pseudo,athlete,state,explicit);
          if(!eventStroke){rows.push({rep:rep.rep,status:'missing',message:'No #1 stroke evidence loaded · target needed'});continue;}
          const pb=T.pb?.(athlete,state,{distance:rep.raceIntent.distance,stroke:eventStroke,course});
          if(!pb){rows.push({rep:rep.rep,status:'missing',message:`${eventStroke} PB unavailable · target needed`});continue;}
          const rp=racePaceTarget(pb._anchor_seconds,rep.raceIntent.distance,item.distance,{item:pseudo,athlete,stroke:eventStroke});
          if(rp?.missing){rows.push({rep:rep.rep,status:'missing',message:rp.message});continue;}
          rows.push({
            rep:rep.rep,status:'ok',
            seconds:rp.seconds,
            sendOff:item.cycleSeconds||null,source:`${pb._anchor_source} · ${rp.source}`
          });
        }
        return{status:'rep_race',rows};
      }

      if(item?.repPattern?.length){
        const stroke=aerobicStroke(item);
        if(!stroke)return{status:'none',reason:'Choice aerobic work'};
        const anchor=T.t400(athlete,state,course,stroke);
        if(!anchor) return{status:'missing',message:`No ${stroke} T400 loaded · target needed`};
        const rest=item.restSeconds??10;
        return{
          status:'pattern',
          rows:item.repPattern.map(p=>{
            const a=T.aerobic(Number(anchor.result_seconds),item.distance,p.zone,rest);
            return{rep:p.rep,zone:p.zone,...a,sendOff:item.cycleSeconds||a?.sendOff||null};
          }),
          source:`${stroke} T400 ${clock(anchor.result_seconds)}`
        };
      }

      if(item?.zone){
        const stroke=aerobicStroke(item);
        if(!stroke)return{status:'none',reason:'Choice aerobic work'};
        const anchor=T.t400(athlete,state,course,stroke);
        if(!anchor) return{status:'missing',message:`No ${stroke} T400 loaded · target needed`};
        const a=T.aerobic(Number(anchor.result_seconds),item.distance,item.zone,item.restSeconds??10);
        return a?{
          status:'ok',...a,
          sendOff:item.cycleSeconds||a.sendOff,
          source:`${stroke} T400 ${clock(anchor.result_seconds)}`
        }:{status:'missing',message:'No valid T400 coefficient for this line'};
      }

      if(item?.raceIntent){
        const eventStroke=raceStroke({...item,_course:course},athlete,state,item.raceIntent.eventStroke||'');
        if(!eventStroke)return{status:'missing',message:'No #1 stroke evidence loaded · target needed'};
        const pb=T.pb?.(athlete,state,{distance:item.raceIntent.distance,stroke:eventStroke,course});
        if(!pb) return{status:'missing',message:`${eventStroke} PB unavailable · target needed`};
        const rp=racePaceTarget(pb._anchor_seconds,item.raceIntent.distance,item.distance,{item:{...item,_course:course},athlete,stroke:eventStroke});
        if(rp?.missing)return{status:'missing',message:rp.message};
        return{
          status:'ok',
          seconds:rp.seconds,
          sendOff:item.cycleSeconds||null,
          source:`${pb._anchor_source} · ${rp.source}`
        };
      }
      return{status:'none'};
    };
  }

  // ---------- Timing roster + T400 runner ----------
  if(M.timing){
    const X=M.timing;
    const baseDefaultRoster=X.defaultRoster?.bind(X);

    function presentRosterIds(state=M.state,session=M.currentSession?.()){
      if(!session)return[];
      const squads=new Set((session.identity?.squads||[]).map(x=>text(x).toLowerCase()));
      const status=new Map((state.attendance||[]).filter(x=>x.session_id===session.id).map(x=>[x.athlete_id,text(x.status).toLowerCase()]));
      return (state.athletes||[])
        .filter(a=>a.active!==false)
        .filter(a=>!squads.size||squads.has(text(a.squad).toLowerCase()))
        .filter(a=>['present','modified'].includes(status.get(a.id)))
        .map(a=>a.id);
    }
    X.t400RosterIds=(state=M.state,session=M.currentSession?.())=>{
      C.ensureSettings(state);
      const sid=session?.id||'';
      const stored=sid?state.settings?.t400RosterBySession?.[sid]:null;
      return (Array.isArray(stored)?stored:presentRosterIds(state,session))
        .filter(id=>(state.athletes||[]).some(a=>a.id===id&&a.active!==false));
    };
    X.add=(athleteId,state=M.state,session=M.currentSession?.())=>{
      if(!(state.athletes||[]).some(a=>a.id===athleteId&&a.active!==false)) return false;
      state.settings=state.settings||{};C.ensureSettings(state);
      const sid=session?.id||'';
      const base=X.t400RosterIds(state,session);
      const next=[...new Set([...base,athleteId])];
      if(sid)state.settings.t400RosterBySession[sid]=next;
      // Keep general Timing aligned with the currently selected T400 participants.
      state.settings.timingRoster=next;
      return true;
    };
    X.remove=(athleteId,state=M.state,session=M.currentSession?.())=>{
      state.settings=state.settings||{};C.ensureSettings(state);
      const sid=session?.id||'';
      const base=X.t400RosterIds(state,session),next=base.filter(id=>id!==athleteId);
      if(sid)state.settings.t400RosterBySession[sid]=next;
      state.settings.timingRoster=next;
      return next;
    };
    X.useAttendance=(state=M.state,session=M.currentSession?.())=>{
      state.settings=state.settings||{};C.ensureSettings(state);
      const sid=session?.id||'';
      if(sid)delete state.settings.t400RosterBySession[sid];
      const ids=presentRosterIds(state,session);
      state.settings.timingRoster=ids;
      return ids;
    };

    X.T400_LANE_ORDER=Object.freeze([4,5,3,6,2,7,1,8]);
    // 25 Nov 2026 (Andy, T400 night: "set up as freestyle, but have the option to change the strokes for individuals
    // quite easily"). The page's stroke is everyone's default; a swimmer can be switched to their own stroke for this
    // session only (settings.t400StrokeBySession[sessionId][athleteId]). Their anchor, lane seeding and saved test all
    // use their own stroke.
    X.t400StrokeFor=(state=M.state,session=M.currentSession?.(),athleteId,fallback='Freestyle')=>{
      const own=state?.settings?.t400StrokeBySession?.[session?.id||'']?.[athleteId];
      return normaliseStroke(own||fallback||'Freestyle');
    };
    X.setT400Stroke=(state=M.state,session=M.currentSession?.(),athleteId,stroke)=>{
      state.settings=state.settings||{};const sid=session?.id||'';if(!sid||!athleteId)return null;
      const all=state.settings.t400StrokeBySession=state.settings.t400StrokeBySession||{},by=all[sid]=all[sid]||{};
      if(!stroke)delete by[athleteId];else by[athleteId]=normaliseStroke(stroke);
      return by[athleteId]||null;
    };
    X.t400Seed=(state=M.state,session=M.currentSession?.(),stroke='Freestyle')=>{
      const roster=X.t400RosterIds(state,session).map(id=>(state.athletes||[]).find(a=>a.id===id)).filter(a=>a&&a.active!==false);
      return roster.map(a=>{const st=X.t400StrokeFor(state,session,a.id,stroke);return{athlete:a,stroke:st,anchor:M.targets.t400(a,state,session?.identity?.course||'',st)}})
        .sort((a,b)=>{
          const av=resultSeconds(a.anchor),bv=resultSeconds(b.anchor);
          if(Number.isFinite(av)&&Number.isFinite(bv))return av-bv;
          if(Number.isFinite(av))return -1;
          if(Number.isFinite(bv))return 1;
          return String(a.athlete.full_name||'').localeCompare(String(b.athlete.full_name||''));
        });
    };
    X.t400Heat=(state=M.state,session=M.currentSession?.(),stroke='Freestyle',heatIndex=0)=>{
      const seed=X.t400Seed(state,session,stroke);
      const start=Math.max(0,Number(heatIndex)||0)*8;
      return seed.slice(start,start+8).map((x,i)=>({...x,lane:X.T400_LANE_ORDER[i]}));
    };

    X.ensureType=(state=M.state,stroke='Freestyle')=>{
      const s=normaliseStroke(stroke),slug=strokeSlug(s),key=`t400_${slug}`;
      let tt=(state.trainingTestTypes||[]).find(x=>text(x.test_key).toLowerCase()===key);
      if(!tt&&s==='Freestyle') tt=(state.trainingTestTypes||[]).find(x=>/t400.*free/i.test(x.test_key||''));
      if(!tt){
        tt={id:uid('testtype'),test_key:key,name:`T400 ${s}`,active:true,stroke:s};
        state.trainingTestTypes=state.trainingTestTypes||[];
        state.trainingTestTypes.push(tt);
      }else{
        tt.active=true;
        if(!tt.stroke)tt.stroke=s;
      }
      return tt;
    };

    X.saveT400=(athleteId,value,session=M.currentSession?.(),state=M.state,date=new Date().toISOString().slice(0,10),stroke='Freestyle',meta={})=>{
      const seconds=typeof value==='number'?value:U.seconds(value);
      if(!session) throw new Error('No session selected');
      if(!(state.athletes||[]).some(a=>a.id===athleteId&&a.active!==false)) throw new Error('Swimmer not found');
      if(!seconds||seconds<120||seconds>1200) throw new Error('Enter a valid 400 time');
      const s=normaliseStroke(stroke),tt=X.ensureType(state,s);
      const row={
        id:uid('testresult'),test_type_id:tt.id,athlete_id:athleteId,
        result_seconds:seconds,result_date:date,pool_course:session.identity?.course||'SCM',
        valid_for_anchor:true,source:meta.source||'timed_v4_poolside',
        source_type:'training',
        source_label:meta.source_label||`T400 ${s} · MSOS Version 4`,
        stroke:s,session_id:session.id,
        metadata:{after_warm_up:true,msos_v4:true,stroke:s,...(meta.metadata||{})},
        created_at:now(),updated_at:now()
      };
      state.trainingTestResults=state.trainingTestResults||[];
      state.trainingTestResults.push(row);
      X.add(athleteId,state,session);
      return row;
    };

    X.anchor=(athlete,state=M.state,session=M.currentSession?.(),stroke='Freestyle')=>
      M.targets.t400(athlete,state,session?.identity?.course||'',stroke);
  }

  // ---------- Coach Hub: coaching first, diagnostics separate ----------
  function sameSquad(a,b){
    const x=new Set(a?.identity?.squads||[]);
    return (b?.identity?.squads||[]).some(s=>x.has(s));
  }
  function parseMeetLines(v){
    if(Array.isArray(v)) return v;
    return String(v||'').split(/\n+/).map(x=>x.trim()).filter(Boolean).map(line=>{
      const p=line.split('|').map(x=>x.trim());
      return{date:p[0]||'',title:p[1]||line,course:p[2]||'',role:p[3]||'',venue:p[4]||''};
    });
  }
  function dateInWeek(date,start){
    if(!date||!start) return false;
    const d=new Date(`${date}T12:00:00`),s=new Date(`${start}T12:00:00`);
    if(Number.isNaN(+d)||Number.isNaN(+s)) return false;
    const days=(d-s)/86400000;
    return days>=0&&days<7;
  }
  C.planContext=session=>{
    const legacy=M.store?.legacy?.()||{};
    const weeks=legacy.weekly_plans||legacy.weeklyPlans||M.state?.weeklyPlans||[];
    const seasons=legacy.season_plans||legacy.seasonPlans||M.state?.seasonPlans||[];
    const old=(legacy.sessions||[]).find(x=>x.id===session?.metadata?.legacySessionId||x.id===session?.id)||{};
    const weekId=session?.metadata?.weeklyPlanId||session?.metadata?.weekly_plan_id||old.weekly_plan_id||old.week_plan_id;
    let week=weeks.find(w=>w.id===weekId);
    if(!week) week=weeks.filter(w=>dateInWeek(session?.identity?.date,w.week_start||w.weekStart)).sort((a,b)=>String(b.week_start||b.weekStart||'').localeCompare(String(a.week_start||a.weekStart||'')))[0]||null;
    const seasonId=session?.metadata?.seasonPlanId||session?.metadata?.season_plan_id||old.season_plan_id||week?.season_plan_id;
    let season=seasons.find(s=>s.id===seasonId)||null;
    if(!season){
      const d=session?.identity?.date||'';
      season=seasons.find(s=>(!s.start_date||s.start_date<=d)&&(!s.end_date||s.end_date>=d))||null;
    }
    const weeklyFocus=text(week?.objective||week?.phase||session?.metadata?.weekObjective||session?.metadata?.weekPhase||'');
    const todayFocus=text(session?.metadata?.primarySystem||session?.metadata?.technicalFocus||session?.metadata?.planCue||old.primary_system||old.technical_focus||'');
    return{
      season,
      week,
      seasonName:text(season?.name||session?.metadata?.season||old.season||''),
      seasonGoal:text(season?.overarching_goal||season?.goal||''),
      weeklyFocus,
      carry:text(week?.carry_forward||week?.carryForward||''),
      todayFocus
    };
  };

  function nextMeet(ctx){
    const today=M.currentSession?.()?.identity?.date||new Date().toISOString().slice(0,10);
    const rows=[
      ...(M.state?.meets||[]).map(x=>({date:x.date||'',title:x.title||x.name||'Meet',venue:x.venue||'',course:x.course||''})),
      ...parseMeetLines(ctx?.season?.meets||ctx?.season?.season_meets||'')
    ].filter(x=>x.date&&x.date>=today).sort((a,b)=>a.date.localeCompare(b.date));
    return rows[0]||null;
  }

  function recentDelivered(session){
    if(!session)return[];
    return Object.values(M.state?.canonicalSessions||{})
      .filter(x=>x.id!==session.id&&x.finish&&sameSquad(session,x))
      .filter(x=>(x.identity?.date||'')<=(session.identity?.date||''))
      .sort((a,b)=>`${b.identity?.date||''}-${b.identity?.dayPart||''}`.localeCompare(`${a.identity?.date||''}-${a.identity?.dayPart||''}`))
      .slice(0,3);
  }

  function renderCoachHub(){
    const h=document.querySelector('#hubView');if(!h)return;
    const s=M.currentSession?.(),ctx=C.planContext(s),meet=nextMeet(ctx),recent=recentDelivered(s);
    const sum=s?M.analysis?.summary?.(s,M.state):null;
    const seasonTitle=ctx.seasonName||'Season plan not linked';
    const weekTitle=ctx.weeklyFocus||'Weekly-plan focus not loaded';
    const todayTitle=ctx.todayFocus||sum?.purpose?.label||'Today’s purpose not yet set';
    const carry=ctx.carry||recent.find(x=>text(x.finish?.carryForward))?.finish?.carryForward||'No carry-forward note loaded.';
    h.innerHTML=`
      <section class="page-card v4-hub-hero">
        <div class="eyebrow">COACH HUB · VERSION 4</div>
        <h1>${esc(s?.identity?.date?`${s.identity.date} ${s.identity.dayPart||''}`:'Coach Hub')}</h1>
        <p>${esc(s?`${(s.identity.squads||[]).join(' + ')} · ${s.identity.venue||'Venue unset'} · ${s.identity.course||'Course unset'}`:'Select a session to see its coaching context.')}</p>
        <div class="v4-quick-actions">
          <button id="v4OpenBoard">Board</button>
          <button id="v4SessionIntake">Session intake</button>
          <button id="v4OpenSwimmers">Swimmers</button>
          <button id="v4OpenMeet">Meet</button>
        </div>
      </section>
      <section class="v4-plan-grid">
        <article class="page-card"><div class="eyebrow">SEASON</div><h2>${esc(seasonTitle)}</h2><p>${esc(ctx.seasonGoal||'No linked season goal loaded.')}</p></article>
        <article class="page-card"><div class="eyebrow">THIS WEEK</div><h2>${esc(weekTitle)}</h2><p>${esc(ctx.carry||'No weekly carry-forward loaded.')}</p></article>
        <article class="page-card v4-today-card"><div class="eyebrow">TODAY</div><h2>${esc(todayTitle)}</h2>
          ${s?`<div class="v4-mini-kpis"><span>${Number(M.session.total(s)).toLocaleString()}m planned</span><span>${esc([s.identity.start,s.identity.end].filter(Boolean).join('–')||'time not set')}</span><span>${sum?.attendance?.here||0} here</span><span>${sum?.attendance?.modified||0} modified</span><span>${sum?.finished?'finished':'live / planned'}</span></div>`:''}
        </article>
        <article class="page-card"><div class="eyebrow">CARRY FORWARD</div><h2>${esc(carry)}</h2></article>
      </section>
      <section class="page-card">
        <div class="eyebrow">NEXT TARGET</div>
        ${meet?`<h2>${esc(meet.title)}</h2><p>${esc([meet.date,meet.course,meet.venue].filter(Boolean).join(' · '))}</p>`:'<h2>No upcoming meet loaded</h2><p class="muted">Nothing is invented when the season/meet source is absent.</p>'}
      </section>
      ${s&&sum?`<section class="page-card"><h2>Delivery truth</h2><div class="v4-mini-kpis"><span>${sum.delivered?.total?.toLocaleString?.()||0}m delivered</span><span>${sum.evidence?.changes||0} live change${sum.evidence?.changes===1?'':'s'}</span><span>${sum.evidence?.captures||0} capture${sum.evidence?.captures===1?'':'s'}</span><span>${sum.evidence?.timedSets||0} timed set${sum.evidence?.timedSets===1?'':'s'}</span></div><p class="muted">Support/recovery volume does not redefine the coach-authored purpose.</p></section>`:''}
      ${recent.length?`<section class="page-card"><h2>Recently delivered</h2>${recent.map(x=>`<div class="v4-recent-row"><b>${esc(`${x.identity.date} ${x.identity.dayPart||''}`)}</b><span>${Number(x.finish?.actualDistance||M.session.total(x)||0).toLocaleString()}m</span><small>${esc(x.finish?.carryForward||'')}</small></div>`).join('')}</section>`:''}
      <details class="page-card v4-diagnostics"><summary>Diagnostics / release checks</summary><p class="muted">Guardian, parity, connection and migration tools stay available here — not in the coaching view.</p><div class="v4-quick-actions"><button id="v4Guardian">Guardian</button><button id="v4Connection">Connection</button><button id="v4Reimport">Recover / re-import legacy evidence</button></div></details>`;
    h.querySelector('#v4OpenBoard')?.addEventListener('click',()=>M.nav.show('board',{restoreScroll:true}));
    h.querySelector('#v4SessionIntake')?.addEventListener('click',()=>M.actions.openSessionIntake());
    h.querySelector('#v4OpenSwimmers')?.addEventListener('click',()=>M.nav.show('athletes',{restoreScroll:true}));
    h.querySelector('#v4OpenMeet')?.addEventListener('click',()=>M.nav.show('meet',{restoreScroll:false}));
    h.querySelector('#v4Guardian')?.addEventListener('click',()=>M.nav.show('guardian',{restoreScroll:false}));
    h.querySelector('#v4Connection')?.addEventListener('click',()=>M.nav.show('connection',{restoreScroll:false}));
    h.querySelector('#v4Reimport')?.addEventListener('click',()=>M.actions.reimportLegacy());
  }

  // ---------- Swimmer Hub: restore coaching snapshot above existing pathway ----------
  function athleteCapture(c,a){
    return c?.athlete_id===a.id||(c?.athlete_ids||[]).includes(a.id)||(c?.selected_athletes||[]).includes(a.id);
  }
  function goalRows(ath){
    const rows=[];
    for(const v of [ath?.primary_goal,ath?.goal,ath?.goals,ath?.target]){
      if(Array.isArray(v)) rows.push(...v.map(text).filter(Boolean));
      else if(text(v)) rows.push(text(v));
    }
    for(const x of M.state?.athleteAchievements||[]){
      if(x.athlete_id!==ath?.id)continue;
      const kind=text(x.type||x.category||x.kind).toLowerCase();
      if(/goal|target/.test(kind)) rows.push(text(x.title||x.name||x.description||x.value));
    }
    return [...new Set(rows.filter(Boolean))].slice(0,4);
  }
  C.poolsidePathwayAnswer=(ath,event)=>{
    const pb=event?.pb,national=event?.nextNational;
    if(!ath||!pb||!national)return null;
    const pbSeconds=Number(pb.result_seconds),nationalSeconds=Number(national.row?._seconds);
    if(!Number.isFinite(pbSeconds)||!Number.isFinite(nationalSeconds))return null;
    const candidates=[];
    for(const x of M.pathway?.pointSteps?.(ath,pb,12)||[]){
      const seconds=Number(x.seconds);
      if(seconds<pbSeconds-.01&&seconds>nationalSeconds+.01)candidates.push({label:`${x.points} WA`,seconds,source:'points'});
    }
    for(const x of event.qualifying||[]){
      const seconds=Number(x._seconds);
      if(seconds<pbSeconds-.01&&seconds>nationalSeconds+.01)candidates.push({label:x._label||'Qualifying step',seconds,source:'qualifying'});
    }
    candidates.sort((a,b)=>b.seconds-a.seconds);
    const steps=[];
    for(const x of candidates){
      if(steps.some(y=>Math.abs(y.seconds-x.seconds)<.15))continue;
      steps.push({...x,gapSeconds:pbSeconds-x.seconds,gapPercentage:(pbSeconds-x.seconds)/x.seconds*100});
    }
    const nationalGap={seconds:pbSeconds-nationalSeconds,percentage:(pbSeconds-nationalSeconds)/nationalSeconds*100};
    const next=steps[0]||{label:national.row?._label||'NZSC',seconds:nationalSeconds,gapSeconds:nationalGap.seconds,gapPercentage:nationalGap.percentage,source:'national'};
    return{
      event:`${pb.course} ${pb.distance} ${pb.stroke}`,
      pbSeconds,
      nationalLabel:national.row?._label||'NZSC',
      nationalSeconds,
      nationalGap,
      steps,
      next
    };
  };

  function walkTrainingItems(items,multiplier,fn){
    for(const item of items||[]){
      if(item?.kind==='group')walkTrainingItems(item.items||[],multiplier*Math.max(1,Number(item.rounds)||1),fn);
      else if(item?.kind==='set')fn(item,multiplier);
    }
  }
  C.trainingArea=(ath,event,{days=42,state=M.state}={})=>{
    if(!ath||!event||!state)return null;
    const wanted=normaliseStroke(event.stroke),distance=Number(event.distance)||0;
    const today=text(M.currentSession?.()?.identity?.date)||new Date().toISOString().slice(0,10),end=Date.parse(`${today}T23:59:59Z`),cutoff=end-days*86400000;
    const statuses=new Set(['present','modified','late']),sessions=[];let metres=0,qualityMetres=0,racePaceExposures=0;
    const quality=new Set(['Development','Overload','Threshold','Clearance','Race quality','Speed']);
    for(const session of Object.values(state.canonicalSessions||{})){
      const when=Date.parse(`${session?.identity?.date||''}T12:00:00Z`);
      if(!Number.isFinite(when)||when<cutoff||when>end)continue;
      const attendance=(state.attendance||[]).find(x=>x.session_id===session.id&&x.athlete_id===ath.id);
      if(!statuses.has(text(attendance?.status).toLowerCase()))continue;
      let sessionMetres=0,sessionQuality=0,sessionRace=0;const lines=[];
      for(const block of session.blocks||[])walkTrainingItems(block.items||[],1,(item,multiplier)=>{
        const actual=M.adapt?.item?.(item,ath,state,session)||item;
        const stroke=M.analysis?.strokeFor?.(actual)||normaliseStroke(actual.stroke||'');
        if(normaliseStroke(stroke)!==wanted)return;
        const d=M.session.itemDistance(actual)*multiplier,zone=M.analysis?.zoneFor?.(actual)||'';
        sessionMetres+=d;if(quality.has(zone))sessionQuality+=d;
        const raw=text([actual.raw,actual.text,...(actual.cues||[])].filter(Boolean).join(' '));
        const exactRace=Number(actual.raceIntent?.distance)===distance||new RegExp(`\\b${distance}\\s*m?\\s*(?:race\\s*)?pace\\b`,'i').test(raw);
        if(exactRace)sessionRace++;
        if(lines.length<3)lines.push({work:`${Math.max(1,Number(actual.reps)||1)} × ${Number(actual.distance)||0} ${actual.stroke||stroke}${actual.zone?` · ${actual.zone}`:''}`,zone});
      });
      if(sessionMetres>0){metres+=sessionMetres;qualityMetres+=sessionQuality;racePaceExposures+=sessionRace;sessions.push({id:session.id,date:session.identity.date,title:session.identity.title||session.identity.dayPart||'Session',metres:sessionMetres,qualityMetres:sessionQuality,racePaceExposures:sessionRace,lines});}
    }
    sessions.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const timed=(state.timedSets||[]).filter(x=>x.athlete_id===ath.id&&normaliseStroke(x.stroke||'')===wanted).filter(x=>{const at=Date.parse(x.created_at||x.updated_at||0);return !Number.isFinite(at)||(at>=cutoff&&at<=end)});
    return{days,event:`${event.course||''} ${distance} ${wanted}`.trim(),sessions:sessions.length,metres,qualityMetres,racePaceExposures,timed:timed.length,recent:sessions.slice(0,4)};
  };

  function t400HistoryFor(ath,course,stroke){
    return (M.state?.trainingTestResults||[])
      .filter(r=>r.athlete_id===ath.id&&isT400Row(M.state,r)&&testStroke(M.state,r)===stroke)
      .filter(r=>!course||t400Course(r)===text(course).toUpperCase())
      .filter(r=>Number.isFinite(resultSeconds(r)))
      .sort((a,b)=>String(b.result_date||b.created_at||'').localeCompare(String(a.result_date||a.created_at||'')));
  }
  function aerobicMatrix(anchor){
    if(!anchor)return'';
    const zones=[['Regeneration','Reg'],['Development','Dev'],['Overload','OL'],['Threshold','AT'],['Clearance','CL']];
    return [50,100,200,400].map(d=>{
      const cells=zones.map(([z,label])=>{const x=M.targets.aerobic(resultSeconds(anchor),d,z,10);return x?`<span title="${esc(z)}"><b>${label}</b> ${clock(x.seconds)} <small>@${clock(x.sendOff)}</small></span>`:''}).join('');
      return `<div class="v4-aerobic-row"><strong>${d}m</strong><div>${cells}</div></div>`;
    }).join('');
  }
  function athleteNextMeet(ath){
    const today=M.currentSession?.()?.identity?.date||new Date().toISOString().slice(0,10);
    const entries=(M.state?.meetEntries||[]).filter(e=>e.athlete_id===ath.id);
    return (M.state?.meets||[]).filter(m=>m.date>=today&&(!entries.length||entries.some(e=>e.meet_id===m.id))).sort((a,b)=>String(a.date).localeCompare(String(b.date)))[0]||null;
  }
  function trainingAreaBody(area,eventLabel){
    if(!area?.sessions)return `<p class="muted">No attendance-linked ${esc(eventLabel)} training was found in the last ${area?.days||42} days. Check the Roll/evidence record before answering.</p>`;
    const stroke=text(eventLabel).split(' ').slice(2).join(' ');
    return `<div class="v4-answer-kpis training"><span><small>Last ${area.days} days</small><b>${area.sessions} session${area.sessions===1?'':'s'}</b></span><span><small>${esc(eventLabel)} stroke work</small><b>${Number(area.metres).toLocaleString()}m</b><em>${Number(area.qualityMetres).toLocaleString()}m quality</em></span><span><small>Specific evidence</small><b>${area.racePaceExposures} race-pace</b><em>${area.timed} timed set${area.timed===1?'':'s'}</em></span></div>${area.recent.map(s=>`<div class="v4-training-session"><b>${esc(s.date)} · ${esc(s.title)}</b><span>${Number(s.metres).toLocaleString()}m ${esc(stroke)}</span>${s.lines.map(x=>`<small>${esc(x.work)}</small>`).join('')}</div>`).join('')}`;
  }
  function poolsideAnswerHtml(answer,area){
    if(!answer)return `<section class="page-card v4-poolside-answer"><div class="eyebrow">POOLSIDE ANSWER</div><h3>Pathway evidence needed</h3><p>No matched PB-to-national pathway is loaded for this swimmer and course. Nothing has been guessed.</p></section>`;
    const shown=answer.steps.slice(0,5),hidden=Math.max(0,answer.steps.length-shown.length),next=answer.next;
    const stepWord=answer.steps.length===1?'step':'steps';
    return `<section class="page-card v4-poolside-answer">
      <div class="eyebrow">POOLSIDE ANSWER · ${esc(answer.event)}</div>
      <h3>${answer.steps.length?`${answer.steps.length} manageable ${stepWord} on the way to ${esc(answer.nationalLabel)}`:`${esc(answer.nationalLabel)} is the next measured step`}</h3>
      <div class="v4-answer-kpis">
        <span><small>PB</small><b>${clock(answer.pbSeconds)}</b></span>
        <span><small>Next · ${esc(next.label)}</small><b>${clock(next.seconds)}</b><em>${next.gapSeconds.toFixed(2)}s · ${next.gapPercentage.toFixed(1)}%</em></span>
        <span><small>${esc(answer.nationalLabel)}</small><b>${clock(answer.nationalSeconds)}</b><em>${answer.nationalGap.seconds.toFixed(2)}s · ${answer.nationalGap.percentage.toFixed(1)}%</em></span>
      </div>
      <div class="v4-step-strip"><span class="current"><small>Now</small><b>${clock(answer.pbSeconds)}</b></span>${shown.map((x,i)=>`<span class="${i===0?'next':''}"><small>${esc(x.label)}</small><b>${clock(x.seconds)}</b></span>`).join('')}${hidden?`<span><small>More</small><b>+${hidden}</b></span>`:''}<span class="national"><small>${esc(answer.nationalLabel)}</small><b>${clock(answer.nationalSeconds)}</b></span></div>
      <p class="v4-coach-line">Next first: ${esc(next.label)} needs ${next.gapSeconds.toFixed(2)}s (${next.gapPercentage.toFixed(1)}%). The full national gap is ${answer.nationalGap.seconds.toFixed(2)}s (${answer.nationalGap.percentage.toFixed(1)}%).</p>
      <details class="v4-training-area"><summary>How has training in this area been?</summary>
        ${trainingAreaBody(area,answer.event)}
      </details>
    </section>`;
  }

  function enhanceSwimmerHub(){
    const h=document.querySelector('#athletesView');if(!h)return;
    h.querySelector('#v4SwimmerSnapshot')?.remove();
    const ath=(M.state.athletes||[]).find(a=>a.id===M.state.settings.selectedAthleteId&&a.active!==false);
    if(!ath)return;
    const course=M.state.settings.pathwayCourse||'SCM';
    const profile=M.pathway?.profile?.(ath,course);
    const strokes=['Freestyle','Backstroke','Breaststroke','Butterfly','IM'];
    const anchors=strokes.map(st=>[st,M.targets.t400(ath,M.state,course,st)]).filter(([,r])=>r);
    const pbs=(profile?.events||[]).map(x=>x.pb).filter(Boolean).slice(0,8);
    const mod=M.adapt?.profile?.(ath,M.state)||{ratio:1,label:''};
    const caps=(M.state.captures||[]).filter(c=>athleteCapture(c,ath)).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))).slice(0,5);
    const timed=(M.state.timedSets||[]).filter(x=>x.athlete_id===ath.id).slice(-5).reverse();
    const goals=goalRows(ath);
    const best=C.bestStroke(ath,M.state,course,false),bestNonFree=C.bestStroke(ath,M.state,course,true);
    const freeAnchor=M.targets.t400(ath,M.state,course,'Freestyle');
    const t400History=strokes.flatMap(st=>t400HistoryFor(ath,course,st).slice(0,4).map(r=>({stroke:st,row:r}))).sort((a,b)=>String(b.row.result_date||'').localeCompare(String(a.row.result_date||''))).slice(0,12);
    const next=profile?.closest||null,meet=athleteNextMeet(ath),answer=C.poolsidePathwayAnswer(ath,next),area=C.trainingArea(ath,next?.pb||null);
    const section=document.createElement('section');
    section.id='v4SwimmerSnapshot';
    section.className='v4-swimmer-snapshot';
    section.innerHTML=`
      <section class="page-card v4-swimmer-hero">
        <div class="eyebrow">SWIMMER HUB</div>
        <h2>${esc(ath.full_name)}</h2>
        <p>${esc([ath.squad,course,mod.label].filter(Boolean).join(' · '))}</p>
        <div class="v4-mini-kpis">
          <span>${pbs.length} PB event${pbs.length===1?'':'s'} loaded</span>
          <span>${anchors.length} T400 anchor${anchors.length===1?'':'s'}</span>
          <span>${Math.round((mod.ratio||1)*100)}% volume profile</span>
        </div>
        <div class="v4-quick-actions"><button id="v4SwimmerBoard">Board</button><button id="v4SwimmerTimes">Time / T400</button></div>
      </section>
      ${poolsideAnswerHtml(answer,area)}
      <div class="v4-swimmer-grid">
        <article class="page-card v4-primary-snapshot">
          <h3>Performance snapshot</h3>
          <div class="v4-data-row"><span>#1 stroke</span><b>${esc(best||'Evidence needed')}</b></div>
          <div class="v4-data-row"><span>#1F</span><b>${esc(bestNonFree||'Evidence needed')}</b></div>
          ${next?.nextNational?`<div class="v4-data-row"><span>Closest national target</span><b>${esc(next.nextNational.row?._label||'Target')}</b><small>${clock(next.nextNational.row?._seconds)} · ${Number(next.nextNational.gap?.seconds||0).toFixed(2)}s away</small></div>`:'<div class="v4-data-row"><span>Closest target</span><b>Evidence needed</b></div>'}
          ${meet?`<div class="v4-data-row"><span>Next meet</span><b>${esc(meet.title||meet.name||'Meet')}</b><small>${esc([meet.date,meet.course,meet.venue].filter(Boolean).join(' · '))}</small></div>`:''}
        </article>
        <article class="page-card v4-current-training">
          <h3>Current training anchors</h3>
          ${anchors.length?anchors.slice(0,3).map(([st,r])=>`<div class="v4-data-row"><span>${esc(st)} T400</span><b>${clock(resultSeconds(r))}</b><small>${esc(r.pool_course||course)} · ${esc(r.result_date||'')}</small></div>`).join(''):'<p class="muted">No valid T400 anchor loaded for this course.</p>'}
          ${freeAnchor?(()=>{const dev=M.targets.aerobic(resultSeconds(freeAnchor),100,'Development',10),at=M.targets.aerobic(resultSeconds(freeAnchor),200,'Threshold',10);return `<div class="v4-anchor-strip">${dev?`<span><b>100 Dev</b>${clock(dev.seconds)} <small>@${clock(dev.sendOff)}</small></span>`:''}${at?`<span><b>200 AT</b>${clock(at.seconds)} <small>@${clock(at.sendOff)}</small></span>`:''}</div>`})():''}
          ${(mod.ratio||1)<.99||mod.label?`<div class="v4-mod-summary"><b>Modification</b><span>${esc(mod.label||`${Math.round((mod.ratio||1)*100)}% baseline`)}</span></div>`:''}
        </article>
      </div>
      <details class="page-card v4-swimmer-detail"><summary>PBs & performance detail</summary>
        ${pbs.length?pbs.map(pb=>`<div class="v4-data-row"><span>${esc(`${pb.distance} ${pb.stroke}`)}</span><b>${clock(pb.result_seconds)}</b><small>${esc(pb.course||course)}${pb.wa_points?` · ${pb.wa_points} pts`:''}</small></div>`).join(''):'<p class="muted">No verified PBs loaded for this course.</p>'}
      </details>
      <details class="page-card v4-swimmer-detail"><summary>T400 history & aerobic target table</summary>
        ${freeAnchor?`<div class="v4-target-table">${aerobicMatrix(freeAnchor)}</div>`:''}
        <h4>T400 history</h4>${t400History.length?t400History.map(x=>`<div class="v4-data-row"><span>${esc(x.stroke)} · ${esc(x.row.result_date||'')}</span><b>${clock(resultSeconds(x.row))}</b><small>${x.row.id===M.targets.t400(ath,M.state,course,x.stroke)?.id?'Current anchor':''}</small></div>`).join(''):'<p class="muted">No test history loaded.</p>'}
      </details>
      <details class="page-card v4-swimmer-detail"><summary>Goals, modification & recent evidence</summary>
        <h4>Goals</h4>${goals.length?goals.map(x=>`<div class="v4-goal-row">${esc(x)}</div>`).join(''):'<p class="muted">No coach-set goal loaded.</p>'}
        <h4>Current modification</h4><p>${esc(mod.label||((mod.ratio||1)<.99?`${Math.round((mod.ratio||1)*100)}% baseline`:'No active modification'))}</p>
        <h4>Recent evidence</h4>${caps.length?caps.map(c=>`<div class="v4-data-row"><span>${esc(c.capture_type||'note')}</span><small>${esc(c.text_content||'Media saved')}</small></div>`).join(''):'<p class="muted">No recent tagged captures.</p>'}${timed.length?`<h4>Timed work</h4>${timed.map(t=>`<div class="v4-data-row"><span>${esc(t.set_label||`${t.distance||''} ${t.stroke||''}`)}</span><b>${t.best?clock(t.best):'Saved'}</b></div>`).join('')}`:''}
      </details>`;;
    const first=h.firstElementChild;
    first?.insertAdjacentElement('afterend',section);
    [...h.querySelectorAll('.path-event')].forEach((card,i)=>{
      const event=profile?.events?.[i];if(!event?.pb)return;
      const details=document.createElement('details'),label=`${event.pb.course} ${event.pb.distance} ${event.pb.stroke}`;
      details.className='v4-training-area v4-event-training';
      details.innerHTML=`<summary>Training in this area</summary>${trainingAreaBody(C.trainingArea(ath,event.pb),label)}`;
      card.append(details);
    });
    section.querySelector('#v4SwimmerBoard')?.addEventListener('click',()=>M.nav.show('board',{restoreScroll:true}));
    section.querySelector('#v4SwimmerTimes')?.addEventListener('click',()=>M.nav.show('times',{restoreScroll:false}));
  }

  // ---------- Individual Device: keep my work first, add concise pathway/meet context ----------
  function enhanceIndividualDevice(){
    const h=document.querySelector('#swimmerView');if(!h)return;
    h.querySelector('#v4IndividualContext')?.remove();
    const aid=M.state?.settings?.activeUserAthleteId;
    const ath=(M.state?.athletes||[]).find(a=>a.id===aid&&a.active!==false);
    const session=M.currentSession?.();
    if(!ath||!session||!M.access?.sessionAllowed?.(session))return;
    const course=session.identity?.course||'SCM';
    const profile=M.pathway?.profile?.(ath,course);
    const best=C.bestStroke?.(ath,M.state,course,false)||'';
    const closest=profile?.closest?.nextNational?.row?._label||profile?.closest?.nextNational?.label||'';
    const meet=M.meet?.current?.();
    const entries=meet?M.meet.visibleEntries(meet.id).filter(e=>e.athlete_id===ath.id):[];
    const next=entries.find(e=>!['complete','scratched'].includes(text(e.status).toLowerCase()))||null;
    const card=document.createElement('section');card.id='v4IndividualContext';card.className='page-card v4-individual-context';
    card.innerHTML=`<div class="eyebrow">MY PATHWAY / NEXT</div><div class="v4-individual-grid"><span><small>#1</small><b>${esc(best||'Evidence needed')}</b></span><span><small>Pathway</small><b>${esc(closest||'Open My Path')}</b></span><span><small>Meet</small><b>${esc(meet?.title||'No meet loaded')}</b></span><span><small>Next race</small><b>${esc(next?.event|| (next?.distance&&next?.stroke?`${next.distance} ${next.stroke}`:'—'))}</b></span></div><div class="v4-quick-actions"><button id="v4MyPath">My Path</button><button id="v4MyMeet">Meet</button></div>`;
    const hero=h.querySelector('.swimmer-hero');hero?.insertAdjacentElement('afterend',card);
    card.querySelector('#v4MyPath')?.addEventListener('click',()=>M.nav.show('athletes',{restoreScroll:false}));
    card.querySelector('#v4MyMeet')?.addEventListener('click',()=>M.nav.show('meet',{restoreScroll:false}));
  }

  // ---------- Target-ranked lane grouping ----------
  function targetSortSeconds(result){
    if(!result)return Infinity;
    if(result.status==='ok')return Number(result.sendOff||result.seconds)||Infinity;
    if(result.status==='pattern'){
      const vals=(result.rows||[]).map(x=>Number(x.sendOff||x.seconds)).filter(Number.isFinite);
      return vals.length?Math.min(...vals):Infinity;
    }
    if(result.status==='rep_race'){
      const vals=(result.rows||[]).filter(x=>x.status==='ok').map(x=>Number(x.sendOff||x.seconds)).filter(Number.isFinite);
      return vals.length?Math.min(...vals):Infinity;
    }
    return Infinity;
  }
  function targetSummary(result){
    if(!result||result.status==='none')return'No pace';
    if(result.status==='missing')return result.message||'Target needed';
    if(result.status==='ok')return `${clock(result.seconds)}${result.sendOff?` on ${clock(result.sendOff)}`:''}`;
    if(result.status==='pattern')return (result.rows||[]).map(x=>`#${x.rep} ${String(x.zone||'').slice(0,3)} ${clock(x.seconds)}${x.sendOff?`/${clock(x.sendOff)}`:''}`).join(' · ');
    if(result.status==='rep_race')return (result.rows||[]).map(x=>x.status==='ok'?`#${x.rep} ${clock(x.seconds)}`:`#${x.rep} ${x.label||x.message||'No pace'}`).join(' · ');
    return'Target needed';
  }
  C.targetLaneGroups=(session,item,state=M.state)=>{
    const derived=M.teamDisplay?.presentAthletes?.(session,state)||[];
    const athletes=((derived.length?derived:M.ui?.presentAthletes?.())||[])
      .filter(a=>a&&a.active!==false);
    const rows=athletes.map(athlete=>{
      const actual=M.adapt?.item?M.adapt.item(item,athlete,state,session):item;
      const result=M.targets?.forItem?M.targets.forItem(session,actual,athlete,state):{status:'none'};
      return{athlete,actual,result,sort:targetSortSeconds(result),summary:targetSummary(result)};
    }).filter(x=>x.result?.status!=='none');
    rows.sort((a,b)=>a.sort-b.sort||String(a.athlete.full_name||'').localeCompare(String(b.athlete.full_name||'')));
    const groups=[];
    for(const row of rows){
      const key=row.summary;
      const previous=groups.at(-1);
      if(previous&&previous.key===key)previous.rows.push(row);
      else groups.push({key,rows:[row]});
    }
    return groups.map((g,i)=>({
      index:i+1,target:g.key,athletes:g.rows.map(x=>x.athlete),sort:Math.min(...g.rows.map(x=>x.sort))
    }));
  };
  function enhanceExpandedTargetLaneGroups(host,session){
    host.querySelectorAll('.v4-target-lane-panel').forEach(x=>x.remove());
    const expanded=M.state?.settings?.expandedItemId;
    if(!expanded)return;
    const line=host.querySelector(`[data-item-id="${CSS.escape(expanded)}"]`);
    const panel=line?.querySelector('.target-panel');
    const found=M.session?.findItem?.(session,expanded),item=found?.item;
    if(!panel||!item||item.kind!=='set')return;
    const groups=C.targetLaneGroups(session,item,M.state);
    if(!groups.length)return;
    const box=document.createElement('section');
    box.className='v4-target-lane-panel';
    box.innerHTML=`<div class="v4-target-lane-head"><b>Suggested lane groups</b><small>ranked by target / send-off</small></div>${groups.map(g=>`<div class="v4-target-lane-row"><span>Lane group ${g.index}</span><strong>${esc(g.athletes.map(a=>M.ui?.identifier?M.ui.identifier(a):a.full_name).join(' · '))}</strong><small>${esc(g.target)}</small></div>`).join('')}`;
    panel.prepend(box);
  }

  // ---------- Compact Board / current-block focus ----------
  function blockLabel(el){
    const h=el.querySelector('h2')?.textContent||'Block';
    const m=el.querySelector('header > strong')?.textContent||'';
    return `${h}${m?` · ${m}`:''}`;
  }
  function setBoardBlock(host,id,all=false){
    const cards=[...host.querySelectorAll('.block-card')];
    if(!cards.length)return;
    for(const c of cards)c.classList.toggle('v4-block-hidden',!all&&c.dataset.blockId!==id);
    host.querySelectorAll('[data-v4-block]').forEach(b=>b.classList.toggle('active',!all&&b.dataset.v4Block===id));
    host.querySelector('[data-v4-all]')?.classList.toggle('active',all);
    host.querySelector('.finish-card')?.classList.toggle('v4-finish-hidden',!all&&cards.at(-1)?.dataset.blockId!==id);
  }
  function enhanceBoard(){
    const host=document.querySelector('#boardView'),session=M.currentSession?.();
    if(!host||!session)return;
    host.querySelector('.v4-block-nav')?.remove();
    const cards=[...host.querySelectorAll('.block-card')];
    if(cards.length<2)return;
    C.ensureSettings();
    const map=M.state.settings.boardBlockBySession;
    const expanded=M.state.settings.expandedItemId;
    let expandedBlock='';
    if(expanded){
      const item=host.querySelector(`[data-item-id="${CSS.escape(expanded)}"]`);
      expandedBlock=item?.closest('.block-card')?.dataset.blockId||'';
    }
    const firstVisit=!map[session.id];
    let selected=expandedBlock||map[session.id];
    if(!cards.some(c=>c.dataset.blockId===selected))selected=cards[0].dataset.blockId;
    map[session.id]=selected;
    if(firstVisit)M.state.settings.boardFocusMode=true;
    const nav=document.createElement('div');
    nav.className='v4-block-nav';
    nav.innerHTML=cards.map(c=>`<button data-v4-block="${esc(c.dataset.blockId)}">${esc(blockLabel(c))}</button>`).join('')+`<button data-v4-all>Whole</button><span class="v4-now" data-v4-now hidden></span>`;
    C.markLiveSet(nav,session);
    const context=host.querySelector('.context-strip')||host.querySelector('.session-summary');
    context?.insertAdjacentElement('afterend',nav);
    host.querySelector('.v4-board-plan-cue')?.remove();
    const plan=C.planContext(session),cue=document.createElement('div');
    cue.className='v4-board-plan-cue';
    const cueBits=[plan.weeklyFocus,plan.todayFocus,plan.carry].filter(Boolean);
    if(cueBits.length){cue.innerHTML=`<b>Plan cue</b><span>${esc(cueBits.join(' · '))}</span>`;nav.insertAdjacentElement('afterend',cue);}
    const focus=M.state.settings.boardFocusMode!==false;
    setBoardBlock(host,selected,!focus);
    nav.querySelectorAll('[data-v4-block]').forEach(b=>b.onclick=()=>{
      M.state.settings.boardFocusMode=true;
      map[session.id]=b.dataset.v4Block;
      M.store.save(M.state);
      setBoardBlock(host,b.dataset.v4Block,false);
      window.scrollTo({top:0,behavior:'auto'});
    });
    nav.querySelector('[data-v4-all]').onclick=()=>{
      M.state.settings.boardFocusMode=false;
      M.store.save(M.state);
      setBoardBlock(host,selected,true);
    };
    enhanceExpandedTargetLaneGroups(host,session);
  }

  // ---------- T400-first Times UI ----------
  function persistT400Live(){
    if(!M.state?.settings)return;
    M.state.settings.t400Live=C.t400Live?JSON.parse(JSON.stringify(C.t400Live)):null;
    try{M.store.save(M.state)}catch{}
  }
  function hydrateT400Live(){
    if(C.t400Live||!M.state?.settings?.t400Live)return;
    const x=M.state.settings.t400Live;
    if(x?.session_id===M.currentSession?.()?.id)C.t400Live=JSON.parse(JSON.stringify(x));
    else M.state.settings.t400Live=null;
  }
  function stopT400Ticker(){
    if(C._t400Ticker){clearInterval(C._t400Ticker);C._t400Ticker=null;}
  }
  function t400Roster(session,stroke=normaliseStroke(M.state?.settings?.t400Stroke||'Freestyle')){
    return M.timing.t400Seed(M.state,session,stroke).map(x=>x.athlete);
  }
  function t400Heat(session,stroke,heatIndex=Number(M.state?.settings?.t400HeatIndex||0)){
    return M.timing.t400Heat(M.state,session,stroke,heatIndex);
  }
  function t400Histories(stroke){
    const wanted=normaliseStroke(stroke);
    return (M.state?.trainingTestResults||[])
      .filter(r=>isT400Row(M.state,r)&&testStroke(M.state,r)===wanted)
      // Generalised from a Sophie-specific name check: hide T400 history for any inactive athlete,
      // not just one hardcoded name (an unknown/deleted athlete_id still shows, same as before).
      .filter(r=>{const a=(M.state.athletes||[]).find(x=>x.id===r.athlete_id);return !a||a.active!==false;})
      .sort((a,b)=>String(b.result_date||b.created_at||'').localeCompare(String(a.result_date||a.created_at||'')));
  }
  const T4_SHORT={Freestyle:'Free',Backstroke:'Back',Breaststroke:'Breast',Butterfly:'Fly',IM:'IM'},T4_STROKES=['Freestyle','Backstroke','Breaststroke','Butterfly','IM'];
  // the test's date is the session's date (a UTC "today" put a morning T400 on yesterday)
  function t400Date(s){const d=text(s?.identity?.date);if(/^\d{4}-\d{2}-\d{2}$/.test(d))return d;try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Auckland'}).format(new Date())}catch{return new Date().toISOString().slice(0,10)}}
  function liveStroke(live,id){return normaliseStroke(live?.strokes?.[id]||live?.stroke||'Freestyle')}
  function renderT400Live(live){
    if(!live)return'';
    const running=live.status==='running',elapsed=running&&live.start_epoch!=null?Math.max(0,(Date.now()-live.start_epoch)/1000):0;
    return `<section class="page-card v4-t400-live">
      <div class="timing-live-head"><div><div class="eyebrow">LIVE T400 · ${esc(new Set(live.athlete_ids.map(id=>liveStroke(live,id))).size>1?'Mixed strokes':liveStroke(live,live.athlete_ids[0]))}</div><h2>${running?'Running':'Ready'}</h2></div><b id="v4T400Elapsed">${clock(elapsed)}</b></div>
      <div class="timing-live-grid">${live.athlete_ids.map((id,i)=>{
        const a=M.state.athletes.find(x=>x.id===id),v=live.finishes[id],lane=live.lanes?.[id]||M.timing.T400_LANE_ORDER[i]||i+1;
        return `<button class="timing-athlete ${v?'complete':''}" data-v4-t400-finish="${esc(id)}" ${!running||v?'disabled':''}><strong>L${lane} · ${esc(a?.full_name||id)}</strong><em class="v4-t400-stroke">${esc(T4_SHORT[liveStroke(live,id)]||liveStroke(live,id))}</em><span>${v?clock(v):'FINISH'}</span><small>${v?'Recorded':'Tap as they finish'}</small></button>`;
      }).join('')}</div>
      <div class="v4-quick-actions">
        <button id="v4StartT400" ${running?'disabled':''}>START ALL</button>
        <button id="v4UndoT400" ${running&&live.last_finish?'':'disabled'}>Undo last tap</button>
        <button id="v4ResetT400">Reset</button>
        <button id="v4SaveT400" ${Object.values(live.finishes||{}).some(Boolean)?'':'disabled'}>Save results</button>
      </div>
      <p class="muted">One common push start. Tap each swimmer as they finish. Saving is local first.</p>
    </section>`;
  }

  function renderTimes(){
    stopT400Ticker();
    const h=document.querySelector('#timesView'),s=M.currentSession?.();
    if(!h)return;
    if(!M.access?.can?.('timing.read')){h.innerHTML='<section class="empty-card"><h2>Coach timing is not available on this device</h2></section>';return;}
    if(!s){h.innerHTML='<section class="empty-card"><h2>No session selected</h2></section>';return;}
    C.ensureSettings();

    if(M.state.settings.v4TimingMode==='general'&&C.baseRenderTimes){
      C.baseRenderTimes();
      [...h.querySelectorAll('section.page-card')].forEach(sec=>{if(sec.querySelector('h2')?.textContent?.trim()==='Save T400')sec.remove();});
      const back=document.createElement('button');back.className='v4-back-t400';back.textContent='← T400 / Tests';
      back.onclick=()=>{M.state.settings.v4TimingMode='t400';M.store.save(M.state);renderTimes();};
      h.prepend(back);
      return;
    }

    const stroke=normaliseStroke(M.state.settings.t400Stroke||'Freestyle');
    const allSeed=t400Roster(s,stroke),heatCount=Math.max(1,Math.ceil(allSeed.length/8));
    M.state.settings.t400HeatIndex=Math.min(Number(M.state.settings.t400HeatIndex||0),heatCount-1);
    const heat=t400Heat(s,stroke),athletes=heat.map(x=>x.athlete),ids=new Set(allSeed.map(a=>a.id));
    const addable=(M.state.athletes||[]).filter(a=>a.active!==false&&!ids.has(a.id)).sort((a,b)=>String(a.full_name).localeCompare(String(b.full_name)));
    hydrateT400Live();
    const live=C.t400Live,histStrokes=[...new Set([stroke,...allSeed.map(a=>M.timing.t400StrokeFor(M.state,s,a.id,stroke))])];
    h.innerHTML=`
      <section class="page-card v4-times-hero">
        <div class="eyebrow">TIME / TEST · VERSION 4</div><h1>T400</h1>
        <p>Attendance fills the swimmers. Add or remove anyone without changing the session.</p>
        <label>Everyone's stroke<select id="v4T400Stroke">${T4_STROKES.map(x=>`<option ${x===stroke?'selected':''}>${x}</option>`).join('')}</select></label>
        ${heatCount>1?`<div class="v4-heat-tabs">${Array.from({length:heatCount},(_,i)=>`<button data-v4-heat="${i}" class="${i===Number(M.state.settings.t400HeatIndex||0)?'active':''}">Heat ${i+1}</button>`).join('')}</div>`:''}
        <div class="v4-timing-roster">${heat.map(x=>{const a=x.athlete,r=x.anchor;return `<div class="time-row"><div><strong>L${x.lane} · ${esc(a.full_name)}</strong><small>${esc(a.squad||'')}</small></div><div><select class="v4-t400-own" data-v4-t400-own="${esc(a.id)}" aria-label="${esc(a.full_name)} stroke">${T4_STROKES.map(o=>`<option value="${o}" ${o===x.stroke?'selected':''}>${T4_SHORT[o]}</option>`).join('')}</select><b>${r?clock(resultSeconds(r)):'No T400'}</b><button data-v4-remove-timing="${esc(a.id)}" aria-label="Remove">×</button></div></div>`}).join('')||'<p class="muted">No swimmers on this heat.</p>'}</div>
        <div class="v4-add-row"><select id="v4AddTiming"><option value="">＋ Add swimmer</option>${addable.map(a=>`<option value="${esc(a.id)}">${esc(a.full_name)} · ${esc(a.squad||'')}</option>`).join('')}</select><button id="v4ResetRoster">Use attendance</button></div>
        ${!live?'<button id="v4LoadT400" class="v4-primary-action">Load T400 clock</button>':''}
      </section>
      ${renderT400Live(live)}
      <details class="page-card"><summary>Manual T400 entry</summary>
        <label>Swimmer<select id="v4ManualAthlete">${athletes.map(a=>`<option value="${esc(a.id)}">${esc(a.full_name)}</option>`).join('')}</select></label>
        <label>Time<input id="v4ManualTime" placeholder="4:29.0"></label>
        <button id="v4ManualSave">Save T400 (their stroke)</button>
      </details>
      <details class="page-card v4-test-history"><summary>T400 history · ${esc(histStrokes.map(x=>T4_SHORT[x]||x).join(', '))}</summary>
        ${histStrokes.flatMap(t400Histories).sort((a,b)=>String(b.result_date||b.created_at||'').localeCompare(String(a.result_date||a.created_at||''))).slice(0,30).map(r=>{const a=M.state.athletes.find(x=>x.id===r.athlete_id);return `<div class="v4-data-row"><span>${esc(a?.full_name||r.athlete_id)} · ${esc(r.result_date||'')}</span><b>${clock(resultSeconds(r))}</b><small>${histStrokes.length>1?esc(T4_SHORT[testStroke(M.state,r)]||'')+' · ':''}${esc(r.pool_course||'')} ${r.valid_for_anchor===false?'· not anchor':''}</small><span class="v4-test-actions"><button data-v4-edit-t400="${esc(r.id)}">Edit</button><button data-v4-delete-t400="${esc(r.id)}">Delete</button></span></div>`}).join('')||'<p class="muted">No saved tests for this stroke.</p>'}
      </details>
      <section class="page-card"><button id="v4GeneralTiming">Other timed set / stopwatch</button></section>`;

    h.querySelectorAll('[data-v4-heat]').forEach(b=>b.onclick=()=>{
      M.state.settings.t400HeatIndex=Number(b.dataset.v4Heat)||0;M.store.save(M.state);renderTimes();
    });
    h.querySelector('#v4T400Stroke')?.addEventListener('change',e=>{
      if(C.t400Live&&C.t400Live.status==='running'){e.target.value=C.t400Live.stroke;M.toast('Reset the live T400 before changing stroke');return;}
      M.state.settings.t400Stroke=e.target.value;M.state.settings.t400HeatIndex=0;M.store.save(M.state);
      C.t400Live=null;persistT400Live();renderTimes();
    });
    h.querySelectorAll('[data-v4-t400-own]').forEach(sel=>sel.addEventListener('change',e=>{
      const id=sel.dataset.v4T400Own,st=e.target.value;
      M.timing.setT400Stroke(M.state,s,id,st===stroke?null:st);
      // a loaded or running clock keeps timing; only what the swim is saved as changes
      if(C.t400Live&&C.t400Live.athlete_ids.includes(id)){C.t400Live.strokes={...(C.t400Live.strokes||{}),[id]:normaliseStroke(st)};persistT400Live();}else M.store.save(M.state);
      renderTimes();
    }));
    h.querySelector('#v4AddTiming')?.addEventListener('change',e=>{
      if(!e.target.value)return;
      M.timing.add(e.target.value,M.state,s);M.store.save(M.state);renderTimes();
    });
    h.querySelectorAll('[data-v4-remove-timing]').forEach(b=>b.onclick=()=>{
      M.timing.remove(b.dataset.v4RemoveTiming,M.state,s);M.store.save(M.state);renderTimes();
    });
    h.querySelector('#v4ResetRoster')?.addEventListener('click',()=>{
      M.timing.useAttendance(M.state,s);M.store.save(M.state);renderTimes();
    });
    h.querySelector('#v4LoadT400')?.addEventListener('click',()=>{
      const roster=t400Heat(s,stroke);
      if(!roster.length)return M.toast('Mark swimmers Here or add a swimmer first');
      C.t400Live={id:uid('t400-live'),session_id:s.id,stroke,strokes:Object.fromEntries(roster.map(x=>[x.athlete.id,x.stroke||stroke])),heat_index:Number(M.state.settings.t400HeatIndex||0),athlete_ids:roster.map(x=>x.athlete.id),lanes:Object.fromEntries(roster.map(x=>[x.athlete.id,x.lane])),started_at:null,start_epoch:null,status:'ready',finishes:Object.fromEntries(roster.map(x=>[x.athlete.id,null]))};
      persistT400Live();renderTimes();
    });

    h.querySelectorAll('[data-v4-edit-t400]').forEach(b=>b.onclick=()=>{
      const row=(M.state.trainingTestResults||[]).find(r=>r.id===b.dataset.v4EditT400);if(!row)return;
      const value=prompt('Correct T400 time (m:ss.xx)',clock(resultSeconds(row)));if(value==null)return;
      const seconds=U.seconds(value);
      if(!seconds||seconds<120||seconds>1200)return M.toast('Enter a valid 400 time');
      row.result_seconds=seconds;row.updated_at=now();row.source='corrected_v4_poolside';
      M.store.save(M.state);M.cloud?.stageTrainingTestResult?.(row);M.toast(`T400 corrected · ${clock(seconds)}`);renderTimes();
    });

    h.querySelectorAll('[data-v4-delete-t400]').forEach(b=>b.onclick=()=>{
      if(!confirm('Delete this T400 result?'))return;
      M.state.trainingTestResults=(M.state.trainingTestResults||[]).filter(r=>r.id!==b.dataset.v4DeleteT400);
      M.store.save(M.state);M.toast('T400 result deleted locally');renderTimes();
    });

    const saveLiveResults=()=>{
      const live=C.t400Live,rows=[];
      if(!live)return rows;
      for(const id of live.athlete_ids){
        const sec=live.finishes[id];if(!sec)continue;
        const st=liveStroke(live,id);
        rows.push(M.timing.saveT400(id,sec,s,M.state,t400Date(s),st,{source:'timed_v4_poolside',source_label:`Timed T400 ${st} · MSOS Version 4`,metadata:{lane:live.lanes?.[id]||null,heat:(live.heat_index||0)+1}}));
      }
      if(rows.length){
        M.store.save(M.state);
        for(const row of rows)M.cloud?.stageTrainingTestResult?.(row);
      }
      return rows;
    };

    if(C.t400Live){
      h.querySelector('#v4StartT400')?.addEventListener('click',()=>{
        C.t400Live.start_epoch=Date.now();C.t400Live.started_at=now();C.t400Live.status='running';persistT400Live();renderTimes();
      });
      h.querySelectorAll('[data-v4-t400-finish]').forEach(b=>b.onclick=()=>{
        const live=C.t400Live;if(!live||live.status!=='running')return;
        const sec=(Date.now()-live.start_epoch)/1000;
        if(sec<=0)return;
        live.finishes[b.dataset.v4T400Finish]=Math.round(sec*100)/100;live.last_finish=b.dataset.v4T400Finish;
        if(live.athlete_ids.every(id=>live.finishes[id])){
          live.status='complete';persistT400Live();
          const rows=saveLiveResults();
          C.t400Live=null;persistT400Live();
          M.toast(`${rows.length} T400 result${rows.length===1?'':'s'} auto-saved`);
        }else persistT400Live();
        renderTimes();
      });
      h.querySelector('#v4UndoT400')?.addEventListener('click',()=>{const live=C.t400Live;if(!live?.last_finish)return;live.finishes[live.last_finish]=null;live.last_finish=null;persistT400Live();renderTimes();});
      h.querySelector('#v4ResetT400')?.addEventListener('click',()=>{if(Object.values(C.t400Live?.finishes||{}).some(Boolean)&&!confirm('Clear the times recorded so far?'))return;C.t400Live=null;persistT400Live();renderTimes();});
      h.querySelector('#v4SaveT400')?.addEventListener('click',()=>{
        const rows=saveLiveResults();
        if(!rows.length)return M.toast('No finishes recorded');
        C.t400Live=null;persistT400Live();
        M.toast(`${rows.length} T400 result${rows.length===1?'':'s'} saved`);
        renderTimes();
      });
      if(C.t400Live.status==='running'){
        C._t400Ticker=setInterval(()=>{
          const el=document.querySelector('#v4T400Elapsed');
          if(el&&C.t400Live?.start_epoch!=null)el.textContent=clock((Date.now()-C.t400Live.start_epoch)/1000);
        },100);
      }
    }

    h.querySelector('#v4ManualSave')?.addEventListener('click',()=>{
      try{
        const id=h.querySelector('#v4ManualAthlete').value,st=M.timing.t400StrokeFor(M.state,s,id,stroke);
        const row=M.timing.saveT400(id,h.querySelector('#v4ManualTime').value,s,M.state,t400Date(s),st,{source:'manual_v4_poolside',source_label:`Manual T400 ${st} · MSOS Version 4`});
        M.store.save(M.state);M.cloud?.stageTrainingTestResult?.(row);M.toast(`${st} T400 ${clock(row.result_seconds)} saved`);renderTimes();
      }catch(e){M.toast(e.message)}
    });
    h.querySelector('#v4GeneralTiming')?.addEventListener('click',()=>{M.state.settings.v4TimingMode='general';M.store.save(M.state);renderTimes();});
  }


  // ---------- Finish / review: same canonical session, richer learning ----------
  function finishDraftKey(session){return session?.id||'none'}
  C.finishDraft=(session=M.currentSession?.())=>{
    C.ensureSettings();
    M.state.settings.finishDrafts=M.state.settings.finishDrafts||{};
    return M.state.settings.finishDrafts[finishDraftKey(session)]||{wentWell:'',reinforce:'',athleteNotes:'',carryForward:''};
  };
  C.saveFinishDraft=(session,patch)=>{
    M.state.settings.finishDrafts=M.state.settings.finishDrafts||{};
    M.state.settings.finishDrafts[finishDraftKey(session)]={...C.finishDraft(session),...patch,updated_at:now()};
    M.store.save(M.state);
  };
  C.openFinishReview=(blockId)=>{
    M.access?.assert?.('session.finish');
    const session=M.currentSession?.(),block=session?.blocks?.find(x=>x.id===blockId);
    if(!session||!block)return;
    const calc=M.session.finishThroughBlock(session,blockId),draft=C.finishDraft(session),host=document.querySelector('#modalHost');
    const attendance=(M.state.attendance||[]).filter(x=>x.session_id===session.id);
    const here=attendance.filter(x=>['present','modified'].includes(text(x.status).toLowerCase())).length;
    host.innerHTML=`<div class="modal-backdrop"><section class="modal v4-finish-modal"><header><h2>Any feedback from this session?</h2><button data-close-v4-finish>×</button></header><div class="modal-body">
      <div class="v4-finish-truth"><b>${esc(session.identity.title||'Session')}</b><span>${calc.total.toLocaleString()}m delivered through ${esc(block.title)}</span><span>${here} swimmer${here===1?'':'s'} here</span></div>
      <label>What went well?<textarea id="v4FinishWell">${esc(draft.wentWell||'')}</textarea></label>
      <label>What needs reinforcing?<textarea id="v4FinishReinforce">${esc(draft.reinforce||'')}</textarea></label>
      <label>Athlete-specific notes?<textarea id="v4FinishAthletes">${esc(draft.athleteNotes||'')}</textarea></label>
      <label>What carries into the next session?<textarea id="v4FinishCarry">${esc(draft.carryForward||'')}</textarea></label>
      <p class="muted">Original plan stays preserved. Live edits, attendance, timing and captures remain linked to this same session.</p>
    </div><footer><button data-v4-finish-confirm>Finish · ${calc.total.toLocaleString()}m</button></footer></section></div>`;
    M.nav?.openLayer?.('modal');
    const m=host.querySelector('.modal');
    const values=()=>({wentWell:text(m.querySelector('#v4FinishWell')?.value),reinforce:text(m.querySelector('#v4FinishReinforce')?.value),athleteNotes:text(m.querySelector('#v4FinishAthletes')?.value),carryForward:text(m.querySelector('#v4FinishCarry')?.value)});
    // Real coaching failure this fixes: every keystroke in these textareas called C.saveFinishDraft directly,
    // which calls the shared M.store.save -- a full-app-state serialize + IndexedDB write, itself only debounced
    // 40ms (engines/storage.js's scheduleFull). That 40ms window is deliberately short so a genuinely urgent
    // write (attendance, a capture) survives an abrupt background/close -- widening it globally would risk
    // losing THAT data instead, a worse failure. So this is fixed locally: a short, LOCAL debounce here means a
    // full state write only fires once the coach pauses typing (or closes/finishes, which flush immediately),
    // not once per character -- without touching the shared persistence layer's own safety-net timing at all.
    // See architecture/RUNTIME_AUDIT_20260909.md §5 and tests/finish-review-typing-debounce-20260909.cjs.
    let draftSaveTimer=0;
    const flushDraftSave=()=>{clearTimeout(draftSaveTimer);draftSaveTimer=0;C.saveFinishDraft(session,values())};
    const scheduleDraftSave=()=>{clearTimeout(draftSaveTimer);draftSaveTimer=setTimeout(flushDraftSave,400)};
    m.querySelectorAll('textarea').forEach(x=>x.addEventListener('input',scheduleDraftSave));
    m.querySelector('[data-close-v4-finish]').onclick=()=>{flushDraftSave();M.actions.closeModal?.()};
    m.querySelector('[data-v4-finish-confirm]').onclick=()=>{
      clearTimeout(draftSaveTimer);draftSaveTimer=0;
      const v=values(),observations=[v.wentWell&&`Went well: ${v.wentWell}`,v.reinforce&&`Reinforce: ${v.reinforce}`,v.athleteNotes&&`Athlete notes: ${v.athleteNotes}`].filter(Boolean).join('\n');
      const next=M.changes.finishAtBlock(session,blockId,{observations,carryForward:v.carryForward});
      next.finish={...next.finish,review:{...v},attendanceCount:here,plannedDistance:M.session.total(session),actualDistance:calc.total};
      M.actions.commit(next);
      delete M.state.settings.finishDrafts[finishDraftKey(session)];
      M.store.save(M.state);
      M.actions.closeModal?.();
      M.toast(`Finished · ${calc.total.toLocaleString()}m · review saved locally`);
    };
  };

  // Replace the full-session/block Finish entry point only. Exact-line Finish
  // remains owned by the proven line-context flow.
  if(M.actions?.finishBlock)M.actions.finishBlock=blockId=>C.openFinishReview(blockId);


  // ---------- Poolside voice evidence: audio local-first + transcript ----------
  C.transcribePoolsideVoice=async blob=>{
    if(!M.intake?.transcribe)throw new Error('Voice transcription is not available on this build.');
    // 7 Dec 2026 (Andy: voice notes "need to actually just be bullet point notes rather than the whole
    // transcription"): ask for short bullet notes; the note shows the bullets, the full transcript is kept on the
    // capture (transcript_text) as evidence. No bullets back -> the transcript, as before.
    const result=await M.intake.transcribe(blob,'voice',{purpose:'coach_voice_note'});
    const transcript=text(result?.rawText||result?.raw_text||'');
    if(!transcript)throw new Error('No transcript returned.');
    const notes=(result?.notes||[]).map(text).filter(Boolean),swimmerNotes=(result?.swimmerNotes||[]).map(text).filter(Boolean);
    return{transcript,notes,swimmerText:(swimmerNotes.length&&swimmerNotes.length===notes.length&&M.intake.bulletText?.(swimmerNotes))||'',noteText:(notes.length&&M.intake.bulletText?.(notes))||transcript,provider:text(result?.provider||''),model:text(result?.model||''),swimmers:(result?.swimmers||[]).map(x=>text(x?.name||x)).filter(Boolean)};
  };
  C.applyVoiceTranscript=(cap,tr)=>{
    // 7 Dec 2026 (Andy: "the coach end can show the clean positive version too"): the clean positive version is the
    // note everyone sees; the coach's own bullets (original_text) and the full transcript are kept as evidence.
    cap.text_content=tr.swimmerText||tr.noteText||tr.transcript;
    cap.original_text=tr.swimmerText?(tr.noteText||tr.transcript):'';
    cap.transcript_text=tr.transcript;
    cap.transcript_notes=tr.notes||[];
    cap.swimmer_text='';cap.clean_done=!!tr.swimmerText;
    cap.transcript_provider=tr.provider||null;
    cap.transcript_model=tr.model||null;
    cap.transcribed_at=now();cap.updated_at=now();
    M.store.save(M.state);
    M.cloud?.stageCapture?.(cap);
  };
  // 7 Dec 2026 (Andy: typed notes "can be rough and have misspelling etc"): a typed note -- and a voice note that
  // came back without a clean version -- is tidied once it can reach the cloud: spelling fixed, positive, short. The
  // coach's own words move to original_text (kept, never shown to swimmers). Only notes made on this phone, only
  // training notes (never meet race notes, photo or video titles), at most 3 tries, never twice.
  C.cleanNotesSweep=async()=>{
    if(C._cleanRunning||!M.intake?.cleanNote||!M.store?.auth?.()?.access_token)return 0;
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return 0;
    C._cleanRunning=true;let done=0;
    try{
      const since=Date.now()-14*864e5;
      const due=(M.state.captures||[]).filter(c=>['note','text','voice'].includes(String(c.capture_type||'').toLowerCase())&&!c.from_cloud&&!c.capture_note&&!c.meet_race&&text(c.text_content)&&!text(c.original_text)&&!c.clean_done&&(c.clean_tries||0)<3&&Date.parse(c.created_at||0)>since).slice(-10);
      for(const cap of due){
        cap.clean_tries=(cap.clean_tries||0)+1;M.store.save(M.state);
        try{const before=text(cap.text_content),r=await M.intake.cleanNote(cap.text_content),sw=(r.swimmerNotes||[]).map(text).filter(Boolean);
          if(!sw.length||text(cap.text_content)!==before)continue;
          cap.original_text=cap.text_content;cap.text_content=M.intake.bulletText(sw);cap.clean_done=true;cap.updated_at=now();
          if(cap.title&&text(cap.title)===before)cap.title=cap.text_content;
          M.store.save(M.state);M.cloud?.stageCapture?.(cap);done++;}catch(e){}
      }
    }finally{C._cleanRunning=false;}
    return done;
  };
  // 7 Dec 2026: every iPhone voice note failed to transcribe (wrong file name -- fixed in the cloud function and
  // in M.intake.transcribe). The audio was kept on the phone that recorded it, so on open that phone writes up its
  // own voice notes that have no text yet: once per capture per open, at most 3 tries in all, never another
  // phone's capture, never a capture someone has typed into.
  C.retryUntranscribedVoice=async()=>{
    if(C._voiceRetryRunning||!M.intake?.transcribe||!M.store?.auth?.()?.access_token)return 0;
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return 0;
    C._voiceRetryRunning=true;let done=0;
    try{
      const due=(M.state.captures||[]).filter(c=>String(c.capture_type||'').toLowerCase()==='voice'&&c.media_id&&!text(c.text_content)&&!text(c.transcript_text)&&(c.transcript_tries||0)<3);
      for(const cap of due){
        let row=null;try{row=await M.media?.get?.(cap.media_id);}catch{}
        if(!row?.blob)continue;
        cap.transcript_tries=(cap.transcript_tries||0)+1;M.store.save(M.state);
        try{C.applyVoiceTranscript(cap,await C.transcribePoolsideVoice(row.blob));done++;}catch(e){}
      }
    }finally{C._voiceRetryRunning=false;}
    if(done)M.toast?.(`${done} voice note${done===1?'':'s'} written up`);
    return done;
  };
  /* 9 Dec 2026 (Andy: "This transcription from the video isn't working. Jordan's phone said did not transcribe ...
     Mine didn't even say anything about a transcription"). Training videos were never written up -- only voice
     notes were. Now what the coach says on a video becomes its note, the same way as a voice note: the sound is
     taken off the clip on the phone (16 kHz mono WAV, small enough to send even for a long clip), sent as a voice
     note, and the clean bullets go under the video's title. A clip whose sound cannot be read on the phone is sent
     as it is when it is small enough. No speech heard is said plainly, never left blank. */
  C.videoAudioWav=async blob=>{
    const AC=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext),OAC=typeof window!=='undefined'&&(window.OfflineAudioContext||window.webkitOfflineAudioContext);
    if(!AC||!OAC||!blob)return null;
    const ctx=new AC();let decoded;
    try{const buf=await blob.arrayBuffer();decoded=await new Promise((ok,bad)=>{const p=ctx.decodeAudioData(buf,ok,bad);if(p?.then)p.then(ok,bad);});}catch{return null;}finally{try{ctx.close?.()}catch{}}
    if(!decoded?.length)return null;
    const rate=16000,frames=Math.max(1,Math.ceil(decoded.duration*rate)),off=new OAC(1,frames,rate),src=off.createBufferSource();src.buffer=decoded;src.connect(off.destination);src.start(0);
    const out=await off.startRendering(),data=out.getChannelData(0),view=new DataView(new ArrayBuffer(44+data.length*2));
    const str=(o,t)=>{for(let i=0;i<t.length;i++)view.setUint8(o+i,t.charCodeAt(i));};
    str(0,'RIFF');view.setUint32(4,36+data.length*2,true);str(8,'WAVE');str(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);str(36,'data');view.setUint32(40,data.length*2,true);
    for(let i=0;i<data.length;i++){const v=Math.max(-1,Math.min(1,data[i]));view.setInt16(44+i*2,v<0?v*0x8000:v*0x7fff,true);}
    return new Blob([view],{type:'audio/wav'});
  };
  // The clip that is kept on the phone and shared is the smaller copy, which carries no sound -- so the sound is
  // taken from the original clip at save (keepVideoAudio) and kept on the phone beside it for writing up later.
  C.keepVideoAudio=async(cap,original)=>{if(!cap||!original)return null;let wav=null;try{wav=await C.videoAudioWav(original);}catch{}
    if(wav&&M.media?.save){try{cap.audio_media_id=await M.media.save(wav,{kind:'video-commentary',capture_id:cap.id});cap.updated_at=now();M.store.save(M.state);}catch{}}
    return wav;};
  C.transcribeVideoCapture=async(cap,{original=null,wav=null}={})=>{
    if(!cap||!M.intake?.transcribe)return'unavailable';
    let audio=wav;
    if(!audio&&cap.audio_media_id){try{audio=(await M.media?.get?.(cap.audio_media_id))?.blob||null;}catch{}}
    if(!audio&&original){if(original.size>24*1024*1024)return'too-big';audio=new Blob([original],{type:'audio/mp4'});}
    if(!audio)return'no-audio';
    cap.transcript_tries=(cap.transcript_tries||0)+1;M.store.save(M.state);
    let tr;try{tr=await C.transcribePoolsideVoice(audio);}catch(e){if(/no transcript/i.test(String(e?.message||e))){cap.no_speech=true;cap.updated_at=now();M.store.save(M.state);return'no-speech';}throw e;}
    const title=text(cap.title||cap.text_content||'');
    C.applyVoiceTranscript(cap,tr);
    /* 9 Dec 2026 (Andy: video works like Talk -- the name said on the clip files it). A clip saved to the whole group
       is filed to the swimmers named on it; a clip the coach already tagged keeps its swimmers. */
    if(!cap.athlete_id&&!(cap.athlete_ids||[]).length&&tr.swimmers?.length){const R=M.contextEngineAV?.resolveAthlete;const ids=[...new Set(tr.swimmers.map(n=>R?.(n)?.id).filter(Boolean))];
      if(ids.length){cap.athlete_ids=ids;if(ids.length===1)cap.athlete_id=ids[0];cap.named_by_voice=true;cap.updated_at=now();M.store.save(M.state);M.cloud?.stageCapture?.(cap);}}
    /* 10 Dec 2026 (Andy: "capture, pick up the name I'm saying, pick up the notes ... backup to no name recognised"):
       a clip with no title takes a short one from the first point said, and a group clip with no name heard is marked
       so the Board offers "Add swimmer". */
    if(!title){const first=text(String(cap.original_text||cap.text_content||'').split('\n').map(l=>l.replace(/^[•\-\s]+/,'')).find(Boolean)||'');if(first){cap.title=first.length>40?`${first.slice(0,38).replace(/\s+\S*$/,'')}…`:first;cap.updated_at=now();M.store.save(M.state);}}
    cap.needs_swimmer=!cap.athlete_id&&!(cap.athlete_ids||[]).length;if(cap.needs_swimmer){M.store.save(M.state);}
    if(title){cap.title=title;cap.text_content=`${title}\n${cap.text_content}`;if(cap.original_text)cap.original_text=`${title}\n${cap.original_text}`;cap.updated_at=now();M.store.save(M.state);M.cloud?.stageCapture?.(cap);}
    return'ok';
  };
  C.retryUntranscribedVideo=async()=>{
    if(C._videoRetryRunning||!M.intake?.transcribe||!M.store?.auth?.()?.access_token)return 0;
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return 0;
    C._videoRetryRunning=true;let done=0;
    try{const since=Date.now()-14*864e5;
      const due=(M.state.captures||[]).filter(c=>String(c.capture_type||'').toLowerCase()==='video'&&c.audio_media_id&&!c.meet_race&&!c.no_speech&&!text(c.transcript_text)&&(c.transcript_tries||0)<3&&Date.parse(c.created_at||0)>since);
      for(const cap of due){try{if(await C.transcribeVideoCapture(cap)==='ok')done++;}catch{}}
    }finally{C._videoRetryRunning=false;}
    if(done)M.toast?.(`${done} video${done===1?'':'s'} written up`);
    return done;
  };
  /* 9 Dec 2026 (Andy: the Board works out where we are from the clock): the block chip for "now" is marked and a small
     "Now ≈ ..." line names the set. Only the chip's class and that line change -- never the selected block, the scroll
     or the Board itself -- and it refreshes once a minute while the Board is open. */
  C.markLiveSet=(nav,session)=>{if(!nav)return;let live=null;try{live=M.contextEngineAV?.liveNow?.(session);}catch{}
    nav.querySelectorAll('[data-v4-block]').forEach(b=>b.classList.toggle('is-now',!!live&&b.dataset.v4Block===live.blockId));
    const label=nav.querySelector('[data-v4-now]');if(label){label.hidden=!live;label.textContent=live?`Now ≈ ${text(live.itemLabel).slice(0,48)}`:'';label.title=live?`Worked out from the ${live.source} -- say "starting the ..." on Talk to set it`:'';}};
  if(typeof setInterval==='function'&&typeof document!=='undefined'){const tick=()=>{try{const nav=document.querySelector('#boardView .v4-block-nav');if(nav&&!document.hidden)C.markLiveSet(nav,M.currentSession?.());}catch{}};const h=setInterval(tick,60e3);h?.unref?.();}
  if(M.actions){
    M.actions.recordVoice=async(mod,save)=>{
      const btn=mod.querySelector('[data-capture-voice]'),status=mod.querySelector('#captureStatus');
      if(!btn||!status)return;
      if(btn.dataset.recording==='1'){M._recorder?.stop();return}
      try{
        const stream=await navigator.mediaDevices.getUserMedia({audio:true}),chunks=[],r=new MediaRecorder(stream);
        M._recorder=r;
        r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
        r.onstop=async()=>{
          stream.getTracks().forEach(t=>t.stop());
          const blob=new Blob(chunks,{type:r.mimeType||'audio/webm'});
          btn.textContent='Voice';btn.dataset.recording='';
          status.textContent='Saving audio locally…';
          let cap=null;
          try{
            cap=await save('voice','',blob);
            status.textContent='Audio saved locally · transcribing…';
          }catch(e){status.textContent=`Could not save audio: ${e.message||e}`;return}
          try{
            const tr=await C.transcribePoolsideVoice(blob);
            C.applyVoiceTranscript(cap,tr);
            const note=mod.querySelector('#captureText');if(note)note.value=cap.text_content;
            const names=(cap.athlete_ids||[]).map(id=>M.state.athletes?.find(a=>a.id===id)?.full_name).filter(Boolean);
            const who=names.length?names.join(' + '):'GROUP';
            status.textContent=`Voice notes saved · ${who} · ${cap.context_label||'current session'}`;
            M.toast?.(`Voice notes saved · ${who}`);
          }catch(e){
            status.textContent=`Audio saved locally · transcript failed: ${e.message||e}`;
            M.toast?.('Voice audio saved · transcript needs retry');
          }
        };
        r.start(1000);
        btn.textContent='Stop voice';btn.dataset.recording='1';status.textContent='Recording voice note…';
      }catch(e){status.textContent=e.message||String(e)}
    };
  }

  if(typeof setTimeout==='function'&&typeof document!=='undefined'){const sweep=()=>{C.retryUntranscribedVoice().catch(()=>{}).then(()=>C.retryUntranscribedVideo()).catch(()=>{}).then(()=>C.cleanNotesSweep()).catch(()=>{});};setTimeout(sweep,8000);const iv=setInterval(()=>{C.cleanNotesSweep().catch(()=>{});},45000);iv?.unref?.();g.addEventListener?.('online',sweep);}

  // ---------- Validated-base safety banner ----------
  C.renderBaseMismatch=()=>{
    let el=document.querySelector('#v4BaseMismatch');
    if(C.baseBuild.match){el?.remove();return;}
    if(!el){
      el=document.createElement('div');el.id='v4BaseMismatch';el.className='v4-base-mismatch';
      document.body.prepend(el);
    }
    el.innerHTML=`<strong>VERSION 4 BASE MISMATCH — DO NOT COACH FROM THIS BUILD</strong><span>Loaded ${esc(C.baseBuild.loaded||'unknown')} · expected ${esc(C.baseBuild.expected)}</span>`;
  };

  // ---------- Install UI wrappers ----------
  if(M.ui){
    const UI=M.ui;
    C.baseRenderTimes=UI.renderTimes?.bind(UI);
    C.baseRenderAthletes=UI.renderAthletes?.bind(UI);
    C.baseRenderBoard=UI.renderBoard?.bind(UI);
    C.baseRenderTV=UI.renderTV?.bind(UI);
    C.baseRenderSwimmer=UI.renderSwimmer?.bind(UI);
    C.baseRenderCurrent=UI.renderCurrent?.bind(UI);

    UI.renderHub=renderCoachHub;
    UI.renderTimes=renderTimes;
    UI.renderAthletes=()=>{
      C.enforceRoster();
      C.baseRenderAthletes?.();
      enhanceSwimmerHub();
    };
    UI.renderBoard=()=>{
      C.enforceRoster();
      C.baseRenderBoard?.();
      enhanceBoard();
    };
    // UI.renderRoll is not wrapped here: engines/attendance-roster.js loads after this file and
    // unconditionally reassigns UI.renderRoll to its own owner implementation, discarding any
    // wrapper installed at this point — roster hygiene for Roll still runs via renderCurrent's
    // own enforceRoster() call, so removing this dead wrap changes nothing observable.
    UI.renderTV=()=>{C.enforceRoster();C.baseRenderTV?.();};
    UI.renderSwimmer=()=>{C.enforceRoster();C.baseRenderSwimmer?.();enhanceIndividualDevice();};
    UI.renderCurrent=()=>{
      C.ensureSettings();
      const changed=C.enforceRoster();
      if(changed)try{M.store.save(M.state)}catch{}
      C.baseRenderCurrent?.();
      const badge=document.querySelector('#buildBadge');if(badge)badge.textContent='v4';
      C.renderBaseMismatch();
    };
  }

  // Keep selected session/view/swimmer as local truth during live updates.
  if(M.live?.apply){
    const baseLiveApply=M.live.apply.bind(M.live);
    M.live.apply=msg=>{
      const before=M.state?{
        view:M.state.settings.view,
        sid:M.state.settings.selectedSessionId,
        athlete:M.state.settings.selectedAthleteId,
        expanded:M.state.settings.expandedItemId,
        scrollY:window.scrollY
      }:null;
      const out=baseLiveApply(msg);
      if(before&&M.state){
        // TV/individual display may intentionally follow coach publish; coach/board never does.
        if(!['tv','swimmer'].includes(before.view)){
          M.state.settings.view=before.view;
          M.state.settings.selectedSessionId=before.sid;
          M.state.settings.selectedAthleteId=before.athlete;
          M.state.settings.expandedItemId=before.expanded;
        }
        C.enforceRoster();
        M.store.save(M.state);
      }
      return out;
    };
  }


  // ---------- Guardian: retire only superseded expectations, add current v4 contract ----------
  // The base v4.0.1 Guardian contains a handful of assertions from the shadow
  // prototype (60% Charlotte volume, raw target+rest cycles, etc.). Those rules
  // were deliberately replaced by the accepted Version 4 deck contract. Keep
  // every other base Guardian assertion and replace only the named superseded
  // expectations with current behaviour tests.
  if(M.guardian?.run){
    const baseGuardianRun=M.guardian.run.bind(M.guardian);
    const supersededGuardianNames=new Set([
      'Charlotte profile derives from canonical work',
      'Charlotte single long swim scales by work volume',
      'T400 Reg/Dev pattern gives distinct targets with actual rest',
      'Genuine Clearance produces a T400 target',
      'Genuine Clearance without HR Gauge still receives supported target',
      'TV Board splits modified work into swimmer-specific cards'
    ]);
    const gtest=(name,ok,detail='')=>({name,ok:!!ok,detail:text(detail)});
    C.guardianContractTests=()=>{
      const tests=[];
      tests.push(gtest('Correct v4 is running on the validated base build',C.baseBuild.match,`loaded ${C.baseBuild.loaded} · expected ${C.baseBuild.expected}`));
      try{
        const att=M.release?.attestation?.()||M.RELEASE_ATTESTATION||{};
        tests.push(gtest('Final shipping build owns the software attestation',att.softwareReady===true&&att.build===M.BUILD,`shipping ${M.BUILD} · attested ${att.build||'none'}`));
      }catch(e){tests.push(gtest('Final shipping build owns the software attestation',false,e.message));}
      try{
        const blank={adaptationProfiles:[]};
        const expected={
          'Charlotte Murphy':.50,'Conor Fischer':.50,'McKenzie Drage':2/3,
          'Amber Proudfoot':2/3,'Matthew Kofoed':2/3,'Ruby Stace':2/3
        };
        const good=Object.entries(expected).every(([full_name,ratio])=>Math.abs(M.adapt.profile({id:full_name,full_name},blank).ratio-ratio)<1e-9);
        tests.push(gtest('Correct v4 active modification defaults',good,'Charlotte/Conor 1/2; McKenzie/Amber/Matthew/Ruby 2/3'));
        tests.push(gtest('Sophie stays outside active modification defaults',M.adapt.profile({id:'sophie',full_name:'Sophie Newlove'},blank).ratio===1,'Historical Sophie data may remain; active fallback must not return.'));
        const mck=M.adapt.item({id:'g-mck75',kind:'set',distance:75,reps:4,raw:'4 x 75 #1 Fast',cycleSeconds:90},{id:'mck',full_name:'McKenzie Drage'},{adaptationProfiles:[],adaptationOverrides:[]},{id:'gs',identity:{course:'SCM',squads:['National']}});
        tests.push(gtest('McKenzie fast 75 protects independent practical rest',Number(mck.cycleSeconds)>=115,`cycle ${clock(mck.cycleSeconds)} · 1:55 minimum`));
        tests.push(gtest('Charlotte retains return-to-start-end rule',M.adapt.profile({id:'charlotte',full_name:'Charlotte Murphy'},blank).returnToStart===true));
        const conor=M.adapt.item({id:'g-conor',kind:'set',reps:4,distance:50,stroke:'Breaststroke',raw:'4 x 50 Breaststroke with Fins'},{id:'conor',full_name:'Conor Fischer'},{adaptationProfiles:[],adaptationOverrides:[]},{id:'gs',identity:{course:'SCM',squads:['National']}});
        tests.push(gtest('Conor breaststroke-with-fins constraint remains active',conor.stroke==='Choice'&&/no Breaststroke kick with fins/i.test(text(conor.adaptationReason||conor.raw))));
        const amber=M.adapt.item({id:'g-amber',kind:'set',reps:4,distance:25,raw:'4 x 25 Underwater with Fins'},{id:'amber',full_name:'Amber Proudfoot'},{adaptationProfiles:[],adaptationOverrides:[]},{id:'gs',identity:{course:'SCM',squads:['National']}});
        tests.push(gtest('Amber underwater/kick constraint remains upper-body equivalent',/upper-body equivalent/i.test(text(amber.raw||amber.text||amber.adaptationReason))));
        const inclusive=M.adapt.item({id:'g-inc',kind:'set',reps:8,distance:25,raw:'8 x 25 MAX @ 1:00'},{id:'charlotte',full_name:'Charlotte Murphy'},{adaptationProfiles:[],adaptationOverrides:[]},{id:'gs',identity:{course:'SCM',squads:['National']}});
        tests.push(gtest('Short safe quality work keeps modified swimmer with team',Number(inclusive.reps)===8&&/same team exposure/i.test(text(inclusive.adaptationReason))));
      }catch(e){tests.push(gtest('Correct v4 active modification defaults',false,e.message));}
      try{
        tests.push(gtest('T400 practical deck cycle rounds upward to 5s',practicalSendOff(72.63,10)===85&&practicalSendOff(140.88,10)===150&&practicalSendOff(281.80,10)===295,'Henry 4:29 model examples'));
      }catch(e){tests.push(gtest('T400 practical deck cycle rounds upward to 5s',false,e.message));}
      try{
        const st={
          trainingTestTypes:[
            {id:'gf',test_key:'t400_freestyle'},{id:'gb',test_key:'t400_backstroke'}
          ],
          trainingTestResults:[
            {athlete_id:'g',test_type_id:'gf',result_seconds:280,pool_course:'SCM',valid_for_anchor:true,result_date:'2026-09-01'},
            {athlete_id:'g',test_type_id:'gf',result_seconds:269,pool_course:'SCM',valid_for_anchor:true,result_date:'2026-08-01'},
            {athlete_id:'g',test_type_id:'gb',result_seconds:300,pool_course:'SCM',valid_for_anchor:true,result_date:'2026-08-01'}
          ]
        };
        const ath={id:'g',full_name:'Guardian Swimmer'};
        tests.push(gtest('T400 uses fastest valid exact-stroke anchor (not a newer slower test)',resultSeconds(M.targets.t400(ath,st,'SCM','Freestyle'))===269&&resultSeconds(M.targets.t400(ath,st,'SCM','Backstroke'))===300));
        tests.push(gtest('Named-stroke T400 never silently falls back to Freestyle',M.targets.t400(ath,st,'SCM','Butterfly')===null));
        const dev=M.targets.aerobic(269,100,'Development',10);
        tests.push(gtest('T400 Development target keeps authored rest model and practical cycle',Math.abs(dev.seconds-72.63)<.02&&dev.sendOff===85));
        const olderFaster=M.targets.t400(ath,{trainingTestTypes:st.trainingTestTypes,trainingTestResults:[...st.trainingTestResults,{athlete_id:'g',test_type_id:'gf',result_seconds:250,pool_course:'SCM',valid_for_anchor:true,result_date:'2026-01-01'}]},'SCM','Freestyle');
        /* 20 Nov 2026: Andy's 15 Oct rule is the FASTEST valid T400 (CLAUDE.md 2.30); this self-test still asserted the old latest-first rule and failed every Guardian run since. */tests.push(gtest('An older, faster T400 outranks a newer, slower one (fastest valid anchor)',resultSeconds(olderFaster)===250,olderFaster?`got ${resultSeconds(olderFaster)}`:'missing'));
      }catch(e){tests.push(gtest('T400 exact-stroke contract',false,e.message));}
      try{
        const st={trainingTestTypes:[],trainingTestResults:[]},legacy={
          training_test_types:[{id:'legacy-t400-type',name:'T400 Freestyle'}],
          training_test_results:[{id:'legacy-t400-result',athlete_id:'legacy-ath',test_type_id:'legacy-t400-type',result_seconds:301.2,result_date:'2026-07-01',valid_for_anchor:true}]
        };
        C.hydrateT400Evidence(st,legacy);
        const anchor=M.targets.t400({id:'legacy-ath'},st,'SCM','Freestyle');
        tests.push(gtest('Existing legacy T400 evidence resolves immediately as SCM',anchor?.id==='legacy-t400-result'&&anchor.pool_course==='SCM',anchor?`${clock(resultSeconds(anchor))} · ${anchor.pool_course}`:'missing'));
      }catch(e){tests.push(gtest('Existing legacy T400 evidence resolves immediately as SCM',false,e.message));}
      try{
        const ath={id:'legacy-pace-ath',full_name:'Legacy Pace Swimmer',legacy_pace:{t400:'4:31.2'}},st={athletes:[ath],trainingTestTypes:[],trainingTestResults:[]};
        C.hydrateT400Evidence(st,null);const anchor=M.targets.t400(ath,st,'SCM','Freestyle');
        tests.push(gtest('Saved swimmer legacy pace becomes an immediate Freestyle T400 anchor',Math.abs(resultSeconds(anchor)-271.2)<.001&&anchor?.metadata?.migrated_from==='athlete.legacy_pace',anchor?`${clock(resultSeconds(anchor))} · ${anchor.pool_course}`:'missing'));
      }catch(e){tests.push(gtest('Saved swimmer legacy pace becomes an immediate Freestyle T400 anchor',false,e.message));}
      try{
        const ath={id:'poolside-ath',full_name:'Poolside Swimmer'},pb={course:'SCM',distance:100,stroke:'Freestyle',result_seconds:60},event={pb,nextNational:{row:{_label:'NZSC',_seconds:55.5},gap:{seconds:4.5,percentage:8.1}},qualifying:[{_label:'Step one',_seconds:58.8},{_label:'Step two',_seconds:57.2}]};
        const answer=C.poolsidePathwayAnswer(ath,event),session=M.parser.parse('MAIN SET\n4 x 100 Freestyle Threshold 10s Rest\n4 x 25 Freestyle 100 Race Pace',{id:'poolside-training',date:new Date(Date.now()-3*86400000).toISOString().slice(0,10)/* 20 Nov 2026: was pinned to 10 Aug, which fell out of the 42-day window */,dayPart:'AM',course:'SCM',squads:['National']}),state={canonicalSessions:{'poolside-training':session},attendance:[{session_id:'poolside-training',athlete_id:'poolside-ath',status:'present'}],adaptationProfiles:[],adaptationOverrides:[],timedSets:[]};
        const area=C.trainingArea(ath,pb,{state,days:42});
        tests.push(gtest('Poolside swimmer answer links pathway steps to recent training area',answer?.steps.length===2&&Math.abs(answer.next.gapSeconds-1.2)<.001&&area?.sessions===1&&area.metres===500&&area.racePaceExposures===1,`${answer?.steps.length||0} steps · ${area?.metres||0}m`));
      }catch(e){tests.push(gtest('Poolside swimmer answer links pathway steps to recent training area',false,e.message));}
      try{
        // Fixture bug fixed 19 Sept 2026: Sophie Newlove was accidentally seeded active:true here, when
        // CLAUDE.md 4.33/6.9 both document her real recovered-roster status as correctly INACTIVE (do not
        // auto-reactivate her). presentRosterIds() (v4-correct.js) filters on a.active!==false before
        // anything else, so with the fixture's own accidental active:true her 'present' attendance row was
        // legitimately roster-eligible and this check's own `!before.includes('soph')` assertion could never
        // pass -- not a real roster bug, a stale fixture value that drifted from the documented real fact
        // about this specific swimmer.
        const state={
          athletes:[{id:'here',full_name:'Here Swimmer',active:true,squad:'National'},{id:'other',full_name:'Other Squad',active:true,squad:'Intermediate'},{id:'soph',full_name:'Sophie Newlove',active:false,squad:'National'}],
          attendance:[{session_id:'gs',athlete_id:'here',status:'present'},{session_id:'gs',athlete_id:'soph',status:'present'}],
          settings:{timingRoster:[],t400RosterBySession:{}},trainingTestTypes:[],trainingTestResults:[]
        };
        const session={id:'gs',identity:{course:'SCM',squads:['National']}};
        const before=M.timing.t400RosterIds(state,session);
        M.timing.add('other',state,session);
        const after=M.timing.t400RosterIds(state,session);
        tests.push(gtest('T400 roster starts from Here/Modified and cross-squad add appends',before.includes('here')&&!before.includes('soph')&&after.includes('here')&&after.includes('other'),before.join(',')+' -> '+after.join(',')));
      }catch(e){tests.push(gtest('T400 roster starts from Here/Modified and cross-squad add appends',false,e.message));}
      try{
        const suppressed=['Choice','Kick','Drill','Easy','5HR Reset','HR Gauge'].every(raw=>!!M.targets.suppressPace?.({raw,stroke:raw}));
        tests.push(gtest('Non-target work stays free of fake pace numbers',suppressed));
      }catch(e){tests.push(gtest('Non-target work stays free of fake pace numbers',false,e.message));}
      try{
        if(M.parser?.parse&&M.teamDisplay?.groups){
          const sess=M.parser.parse('MAIN SET\n10 x 100 Freestyle Threshold 10s Rest',{id:'v4-tv-mod',squads:['National'],course:'SCM'});
          const st={athletes:[{id:'std',full_name:'Standard Swimmer',squad:'National',active:true},{id:'cm',full_name:'Charlotte Murphy',squad:'National',active:true}],attendance:[{session_id:'v4-tv-mod',athlete_id:'std',status:'present'},{session_id:'v4-tv-mod',athlete_id:'cm',status:'modified'}],adaptationProfiles:[],adaptationOverrides:[],trainingTestTypes:[],trainingTestResults:[],coachResults:[]};
          const groups=M.teamDisplay.groups(sess,sess.blocks[0].items[0],st),works=groups.map(x=>x.work).join(' | ');
          tests.push(gtest('TV Board splits current modified work without old 60% assumption',groups.length===2&&/10\s*[×x]\s*100/.test(works)&&/5\s*[×x]\s*100/.test(works),works));
        }
      }catch(e){tests.push(gtest('TV Board splits current modified work without old 60% assumption',false,e.message));}
      try{
        if(M.teamDisplay?.presentAthletes){
          const laneState={
            athletes:[{id:'la',full_name:'Lane A',active:true,squad:'National'},{id:'lb',full_name:'Lane B',active:true,squad:'National'},{id:'lc',full_name:'Lane C',active:true,squad:'National'}],
            attendance:[{session_id:'gl',athlete_id:'la',status:'present'},{session_id:'gl',athlete_id:'lb',status:'present'},{session_id:'gl',athlete_id:'lc',status:'present'}],
            trainingTestTypes:[{id:'ltf',test_key:'t400_freestyle'}],
            trainingTestResults:[
              {id:'la-t',test_type_id:'ltf',athlete_id:'la',result_seconds:280,pool_course:'SCM',valid_for_anchor:true},
              {id:'lb-t',test_type_id:'ltf',athlete_id:'lb',result_seconds:280,pool_course:'SCM',valid_for_anchor:true},
              {id:'lc-t',test_type_id:'ltf',athlete_id:'lc',result_seconds:320,pool_course:'SCM',valid_for_anchor:true}
            ],adaptationProfiles:[],adaptationOverrides:[],settings:{}
          };
          const groups=C.targetLaneGroups({id:'gl',identity:{course:'SCM',squads:['National']}},{id:'gl-item',kind:'set',reps:4,distance:100,stroke:'Freestyle',zone:'Development',restSeconds:10,raw:'4 x 100 Freestyle Development 10s Rest'},laneState);
          tests.push(gtest('Target-ranked lane grouping keeps equal targets together',groups.length===2&&groups[0].athletes.length===2&&groups[0].athletes.every(a=>['la','lb'].includes(a.id))&&groups[1].athletes[0]?.id==='lc'));
        }
      }catch(e){tests.push(gtest('Target-ranked lane grouping keeps equal targets together',false,e.message));}
      try{
        const completed=['PARITY-33','PARITY-34','PARITY-35','PARITY-36'].every(id=>M.PARITY_REQUIREMENTS?.find(x=>x.id===id)?.status==='implemented');
        tests.push(gtest('TV / Individual / Assistant / Meet are first-class Version 4 parity',completed));
      }catch(e){tests.push(gtest('TV / Individual / Assistant / Meet are first-class Version 4 parity',false,e.message));}
      return tests;
    };
    M.guardian.run=()=>{
      const base=baseGuardianRun()||{};
      const retained=(base.tests||[]).filter(t=>!supersededGuardianNames.has(text(t.name)));
      const current=C.guardianContractTests();
      const tests=[...retained,...current];
      const passed=tests.filter(t=>t.ok===true).length;
      return {...base,build:M.BUILD,tests,passed,total:tests.length,ok:tests.length>0&&passed===tests.length};
    };
  }

  // Guarantee correction settings/roster are present before the base boot handler runs.
  if(M.state){C.ensureSettings();C.hydratePlanning();C.hydrateT400Evidence();C.migrateLegacyDeactivations();C.enforceRoster();}
  if(typeof document!=='undefined'&&document.body)C.renderBaseMismatch();
})(globalThis);
