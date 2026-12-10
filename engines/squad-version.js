'use strict';
// Squad versions of a master session (10 Dec 2026). Andy: "add our modification to lower squads versions of a master
// session, intermediate might be .66 with aerobic work dictated by time and t400. Junior might be .5 -- this session
// would be the starting point for ass coaches with it as an option along with build it for me etc".
//
// Owner of one job: turn a written session (the master, e.g. National) into a starting draft for another squad.
// It does not invent a second modification policy -- every set goes through the same Modification engine that
// modifies an individual swimmer (engines/modification.js adaptItem/adaptGroup), with the lower squad standing in as
// one "swimmer":
//   - load ratio = the squad's ratio (Intermediate .66, Junior .5 by default; changeable per squad in the writer);
//   - aerobic sets: the squad's median T400 against the master squad's median T400 -> the same time on the same
//     send-offs with distances cut to the speed difference ("dictated by time and T400"); with no T400s for the squad
//     the ratio is used and the note says so;
//   - quality / max / skill / IM / kick / descend sets follow the same rules a modified swimmer gets (common starts,
//     fewer reps with the set window kept, whole IMs, short team work kept whole).
// The result is plain session text for the writer box; the coach edits it like any draft. Nothing is saved here.
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const X=M.squadVersion={build:'v4-squad-version-20261210'};
  const text=v=>String(v??'').replace(/\s+/g,' ').trim(),lc=v=>text(v).toLowerCase();
  const DEFAULTS={intermediate:.66,junior:.5};
  X.DEFAULTS=DEFAULTS;
  X.ratioFor=squad=>{const k=lc(squad),saved=Number(M.state?.settings?.squadVersionRatios?.[k]);if(saved>0&&saved<=1)return saved;return DEFAULTS[k]||.75;};
  // 10 Dec 2026 (Andy: "Make auto" -- his 15 Oct rule for younger squads: capacities over powers, anaerobic power
  // only as short tastes). On by default for Intermediate, Junior and Novice; switchable per squad in the writer.
  const YOUNGER=new Set(['intermediate','junior','novice','novice para']);
  X.youngerFor=squad=>{const k=lc(squad),saved=M.state?.settings?.squadVersionYounger?.[k];return typeof saved==='boolean'?saved:YOUNGER.has(k);};
  X.setYounger=(squad,on)=>{M.state.settings=M.state.settings||{};M.state.settings.squadVersionYounger={...(M.state.settings.squadVersionYounger||{}),[lc(squad)]:!!on};try{M.storageEngine?.saveUi?.(M.state);}catch{}};
  // Aerobic power (overload, threshold, clearance) becomes aerobic capacity (Development) on the same reps and send-off.
  const POWER_WORDS=/\b(?:overload|threshold|clearance|thresh)\b/gi,POWER_ABBR=/\b(?:OL|Thr|THR)\b/g;
  const RACE_RE=/\b(?:race\s*pace|r\.?p\.?|lactate|tolerance|\d{2,3}\s*p(?:ace)?)\b|@\s*\d{2,3}\s*p\b/i;
  function isRacePace(item){return !!(item?.raceIntent||(item?.repInstructions||[]).some(x=>x?.raceIntent))||RACE_RE.test([item?.raw,item?.text,...(item?.cues||[])].join(' '));}
  const TASTE_METRES=200,TASTE_REPS=4;
  function youngerRules(item,notes){
    if(!item)return item;if(item.kind==='group')return{...item,items:(item.items||[]).map(x=>youngerRules(x,notes))};if(item.kind!=='set')return item;
    const out={...item};const raw=String(out.raw||out.text||'');
    if(isRacePace(out)){const d=Number(out.distance)||0,reps=Math.max(1,Number(out.reps)||1),keep=d>0?Math.max(1,Math.min(TASTE_REPS,Math.floor(TASTE_METRES/d)||1)):reps;
      if(keep<reps){out.reps=keep;out.raw=raw.replace(/^(\s*)\d+(\s*[x×]\s*)/i,`$1${keep}$2`);out.text=out.raw;notes.push(`Race pace kept to a short taste: ${reps} → ${keep} × ${d}`);}
      return out;}
    if(POWER_WORDS.test(raw)||POWER_ABBR.test(raw)){POWER_WORDS.lastIndex=0;POWER_ABBR.lastIndex=0;const next=raw.replace(POWER_WORDS,'Development').replace(POWER_ABBR,'Dev');if(next!==raw){out.raw=next;out.text=next;if(Array.isArray(out.cues))out.cues=out.cues.map(c=>String(c).replace(POWER_WORDS,'Development').replace(POWER_ABBR,'Dev'));if(out.zone&&/overload|threshold|clearance/i.test(out.zone))out.zone='Development';notes.push(`Aerobic power → aerobic capacity: ${text(raw)} → ${text(next)}`);}}
    POWER_WORDS.lastIndex=0;POWER_ABBR.lastIndex=0;return out;}
  X.youngerRules=youngerRules;
  X.setRatio=(squad,ratio)=>{const r=Number(ratio);if(!(r>0&&r<=1))return;M.state.settings=M.state.settings||{};M.state.settings.squadVersionRatios={...(M.state.settings.squadVersionRatios||{}),[lc(squad)]:r};try{M.storageEngine?.saveUi?.(M.state);}catch{}};
  const median=v=>{const x=v.filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>a-b);if(!x.length)return null;const m=Math.floor(x.length/2);return x.length%2?x[m]:(x[m-1]+x[m])/2;};
  const inSquad=(a,squad)=>a&&a.active!==false&&lc(a.squad).split(/[,/]+/).map(s=>s.trim()).includes(lc(squad));
  function t400(a,stroke='Freestyle'){const E=g.MSOSEngines?.Evidence;try{const row=(E?.t400Rows?.(a,M.state,stroke)||[])[0];const s=Number(E?.seconds?.(row));return Number.isFinite(s)&&s>0?s:null;}catch{return null}}
  X.squadT400=(squad,stroke='Freestyle')=>{const vals=(M.state?.athletes||[]).filter(a=>inSquad(a,squad)).map(a=>t400(a,stroke)).filter(Boolean);return{seconds:vals.length>=2?median(vals):null,count:vals.length};};
  // Higher-squad sessions to start from: written sessions on that date for other squads (same AM/PM first).
  X.mastersFor=identity=>{const date=text(identity?.date),part=text(identity?.dayPart),own=new Set((identity?.squads||[]).map(lc));if(!date)return[];
    return Object.values(M.state?.canonicalSessions||{}).filter(s=>s?.identity?.date===date&&(s.blocks||[]).length&&!(s.identity.squads||[]).some(q=>own.has(lc(q)))&&!s.identity.squadVersionOf)
      .sort((a,b)=>(a.identity.dayPart===part?0:1)-(b.identity.dayPart===part?0:1)||(M.session?.total?.(b)||0)-(M.session?.total?.(a)||0));};
  // A stand-in "swimmer" for the squad: its ratio and its median T400, compared against the master squad's swimmers.
  function standIn(master,squad,ratio){const masterSquad=text(master?.identity?.squads?.[0]||'');const id=`squad-version:${lc(squad)}`;const t=X.squadT400(squad);
    const ath={id,full_name:`${squad} squad`,squad:masterSquad,active:true};
    const state={...M.state,athletes:[...(M.state.athletes||[]).filter(a=>a.id!==id),ath],
      adaptationProfiles:[...(M.state.adaptationProfiles||[]).filter(p=>p.athlete_id!==id),{athlete_id:id,default_volume_ratio:ratio,active:true,profile_label:`${squad} squad version`}],
      adaptationOverrides:[],
      trainingTestResults:[...(M.state.trainingTestResults||[]).filter(r=>r.athlete_id!==id),...(t.seconds?[{id:`${id}:t400`,athlete_id:id,test_name:'T400',test_type:'T400',stroke:'Freestyle',result_seconds:t.seconds,course:text(master?.identity?.course)||'SCM',result_date:text(master?.identity?.date),valid_for_anchor:true}]:[])]};
    return{ath,state,t400:t};}
  X.derive=(master,opts={})=>{let{squad,ratio}=opts;
    const Mod=g.MSOSEngines?.Modification,S=M.session;if(!master||!Mod||!S)throw new Error('Master session or modification engine missing.');
    ratio=Number(ratio)||X.ratioFor(squad);const{ath,state,t400:t}=standIn(master,squad,ratio);const ref=X.squadT400(master.identity?.squads?.[0]||'');
    const younger=X.youngerFor(squad)&&opts.younger!==false,youngerNotes=[];
    const reasons=[];const blocks=(master.blocks||[]).map(b=>({...b,items:(b.items||[]).map(it=>{let out=it.kind==='set'?Mod.adaptItem(it,ath,state,master):it.kind==='group'?Mod.adaptGroup(it,ath,state,master):it;if(out?.adaptationReason)reasons.push(out.adaptationReason);if(younger)out=youngerRules(out,youngerNotes);return out;})}));
    const draft={...master,blocks};
    const body=blocks.map(b=>`${text(b.title||'Block').toUpperCase()}\n${(b.items||[]).map(S.itemText).join('\n')}`).join('\n\n');
    const aerobicByT400=!!(t.seconds&&ref.count>=3);
    const head=`${squad} version of ${text(master.identity?.title)||[master.identity?.dayPart,(master.identity?.squads||[]).join(' + ')].filter(Boolean).join(' ')} (${Math.round(ratio*100)}% load${aerobicByT400?', aerobic sets kept to the same time from T400s':''}${younger&&youngerNotes.length?', younger-squad rules: capacity over power, race pace as a short taste':''})`;
    return{text:body,metres:S.total(draft),masterMetres:S.total(master),ratio,aerobicByT400,squadT400:t,referenceT400:ref,head,reasons,younger,youngerNotes};
  };
})(globalThis);
