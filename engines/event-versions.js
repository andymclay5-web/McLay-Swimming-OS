'use strict';
// Event versions of a set (21 Dec 2026). Andy: "split sessions, distance, sprint, form etc multiple main sets for diff
// swimmers" -- "Can all be tied to fina points top event range to determine. If base set is for 200 to 400 fr then sprint
// version is shorter w more rest and dist longer with less, form to suit etc optional to add all swimmers some or none" --
// "200 400 middle, ... with an IMers version, 800 up dist or 400 swimmers that swim up" -- "Base recommendations on some
// research about needs of different events".
//
// Owner of one policy: turning a base set the coach marked for an event range ("MAIN SET (200-400 FR)", "8 x 100 @1:30
// (200-400)") into the version that fits each swimmer's own event range. It runs before Modification, so a modified swimmer
// gets their version of the right version. Nothing here edits the canonical session; the coach's on/off choices per swimmer
// live in state.eventVersionChoices and are written only by V.setChoice.
//
// Each swimmer's range: their top events by World Aquatics points (performance engine), season course.
//   Sprint   -- best event 50 or 100.
//   Middle   -- best event 200 or 400.
//   Distance -- best event 400 Free, 800 or 1500 (21 Dec 2026: a 400-only freestyler counts as distance).
//   IM       -- best event 200 / 400 IM (a middle-range swimmer with an IM version).
//   Form     -- best event back, breast or fly: the version is swum in that stroke.
// The research the versions follow (energy share by race distance, aerobic %: 50m 31, 100m 45, 200m 61, 400m 81, 800m 87,
// 1500m 91 -- ICAR/Troup; 200-specific race work is 100s at about 1:2 work:rest, and longer rest makes the same pace more
// anaerobic and more race-specific, shorter rest more aerobic -- ICAR 1989-90; race-pace reps at least half race distance):
//   Sprint version   -- reps halved (200 -> 100, 100 -> 50, 50 -> 25) on the same send-off: about double the rest,
//                       faster and more anaerobic, the reps still at least half a 50/100 race.
//   Distance version -- reps 1.5-2x longer (50 -> 100, 100 -> 200, 200 -> 300, 400 stays) on 15% less send-off per 100,
//                       the same time in the water: shorter rest, more aerobic, nearer 800/1500 demand.
//   IM version       -- same reps in IM (IM order for 25s/50s), send-off x 1.12 (200 IM vs 200 free world-record ratio).
//   Form version     -- same reps in their stroke, send-off by stroke (WR 200 ratios vs free: back / fly x 1.09,
//                       breast x 1.23). A modelled starting point, labelled as such -- never a PB or a test.
(function(g){
  const M=g.MSOS4,E=g.MSOSEngines;if(!M||!E)return;
  const V=E.EventVersions=M.eventVersions={build:'v4-event-versions-20261221'};
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const STROKES={fr:'Freestyle',free:'Freestyle',freestyle:'Freestyle',bk:'Backstroke',back:'Backstroke',backstroke:'Backstroke',br:'Breaststroke',breast:'Breaststroke',breaststroke:'Breaststroke',fly:'Butterfly',butterfly:'Butterfly',im:'IM'};
  const STROKE_FACTOR={Backstroke:1.09,Butterfly:1.09,Breaststroke:1.23,IM:1.12};
  const cls=d=>d<=100?'sprint':d<=400?'middle':'distance';
  const round5=s=>Math.max(5,Math.round(s/5)*5);
  // the range a block heading or the set itself was written for: "(200-400 FR)", "200 to 400 free", "for 200-400"
  const RANGE=/\b(50|100|200|400|800|1500)\s*(?:-|–|to)\s*(50|100|200|400|800|1500)\s*(?:m\b)?\s*(fr(?:ee(?:style)?)?|b(?:ac)?k(?:stroke)?|br(?:east(?:stroke)?)?|fly|butterfly|im)?\b/i;
  function blockOf(session,item){for(const b of session?.blocks||[]){const has=xs=>(xs||[]).some(x=>x===item||x?.id===item?.id||(x?.kind==='group'&&has(x.items)));if(has(b.items))return b;}return null;}
  // 24 Dec 2026 (Andy: "I can't see any split sets"): none of his real sessions mark a range, so a main set that doesn't
  // gets one from its own structure (rep length is the best guide to which events a set serves -- ICAR/coachsci: reps of
  // at least half race distance; aerobic share rises with event distance). Only a repeated freestyle/choice MAIN SET set
  // of real work: not #1 / named-stroke / IM (already individual), not race pace, max, kick, pull, drill, easy, or
  // equipment. 25-75 reps -> sprint (50-100); 100-200 -> middle (200-400); 300+ -> distance (800-1500). Labelled "auto".
  const NOT_AUTO=/#\s*1|\bim\b|back|bk\b|breast|\bbr\b|fly|butterfly|kick|pull|drill|scull|easy|recover|regen|warm|loosen|max|sprint|pace|\d\s*p\b|\bp\s*\d|fins|paddle|snorkel|parachute|cord|band|choice of stroke|stroke count|dive|start|turn|underwater/i;
  function inferRange(session,item){const b=blockOf(session,item);if(!/main/i.test(text(b?.heading||b?.title||b?.label||'')))return null;
    const own=[item?.raw,item?.text,...(item?.cues||[])].map(text).join(' ');if(NOT_AUTO.test(own))return null;const reps=Number(item?.reps)||1,d=Number(item?.distance)||0;if(reps<3||!d)return null;
    /* 24 Dec 2026 (Andy: "an 8 minute set will now blow the whole session out for some"): 25-75 reps on a long send-off
       are speed work everyone does together -- no automatic range for them. */if(d<100)return null;
    const [from,to]=d<=200?[200,400]:[800,1500];return{from,to,stroke:'Freestyle',classes:new Set([50,100,200,400,800,1500].filter(x=>x>=from&&x<=to).map(cls)),label:`${from}-${to} FR · auto`,auto:true};}
  function setRange(session,item){const own=[item?.raw,item?.text,...(item?.cues||[])].map(text).join(' ');const b=blockOf(session,item);const src=RANGE.test(own)?own:text(b?.heading||b?.title||b?.label||'');const m=src.match(RANGE);if(!m)return inferRange(session,item);
    const a=Number(m[1]),z=Number(m[2]),from=Math.min(a,z),to=Math.max(a,z),stroke=m[3]?STROKES[m[3].toLowerCase().replace(/^(fr|bk|br).*/,'$1')]||STROKES[m[3].toLowerCase()]||'Freestyle':'';return{from,to,stroke,classes:new Set([50,100,200,400,800,1500].filter(x=>x>=from&&x<=to).map(cls)),label:`${from}-${to}${m[3]?` ${m[3].toUpperCase()}`:''}`};}
  function swimmerRange(ath,state,session){const P=M.performanceEngine;if(!P?.rankedEvents)return null;let course='';try{course=P.seasonCourse?.(ath,state,session?.identity?.date)||session?.identity?.course||'';}catch{}
    let ranked=[];try{ranked=(P.rankedEvents(ath,state,course)||[]).filter(x=>Number(x.points)>0);}catch{}if(!ranked.length)return null;
    const top=ranked[0],top3=ranked.slice(0,3),d=Number(top.distance)||0,stroke=E.Evidence?.stroke?.(top.stroke)||top.stroke;
    let range=cls(d);/* 21 Dec 2026 (Andy: yes, a 400 freestyler counts as distance) -- 400 IM stays IM */if(d===400&&(stroke!=='IM'||top3.some(x=>Number(x.distance)>=800)))range='distance';
    return{range,im:stroke==='IM'&&d>=200,form:['Backstroke','Breaststroke','Butterfly'].includes(stroke)?stroke:'',distance:d,event:`${d} ${stroke}`,points:Math.round(Number(top.points)||0)};}
  const choices=(state=M.state)=>state.eventVersionChoices||(state.eventVersionChoices={});
  // 29 Dec 2026 (Andy: "I want the split sessions to be secondary and the written set the default, might say today
  // sprinters will break off and do..."): a set is swum as written until the coach splits it (it.split); then each
  // eligible swimmer swims their version unless switched back (it.off). Choices saved before this read as not split.
  V.isOn=(session,item,ath,state=M.state)=>{const it=choices(state)?.[session?.id]?.[item?.id];return !!it?.split&&!it.off?.[ath?.id];};
  V.setKind=(session,item,kind,on,state=M.state,pool=null)=>{const list=(V.athletesFor?.(session,item,pool)||[]).filter(a=>V.plan(session,item,a,state)?.kind===kind);for(const a of list)V.setChoice(session,item,a.id,on,state,pool);return list.length;};
  V.isSplit=(session,item,state=M.state)=>!!choices(state)?.[session?.id]?.[item?.id]?.split;
  // only writer of the coach's choices: switch one swimmer's version on or off for one set, or everyone (athleteId '*')
  V.setChoice=(session,item,athleteId,on,state=M.state,pool=null)=>{const c=choices(state),s=c[session.id]||(c[session.id]={}),it=s[item.id]||(s[item.id]={off:{}});it.off=it.off||{};if(athleteId==='*'){it.split=!!on;it.off={};}
    else if(on&&!it.split){/* one swimmer split off: only them, everyone else stays on the set as written */it.split=true;it.off={};for(const a of V.athletesFor?.(session,item,pool)||[])if(a.id!==athleteId)it.off[a.id]=true;}
    else if(on)delete it.off[athleteId];else it.off[athleteId]=true;
    {const el=V.athletesFor?.(session,item,pool)||[];if(it.split&&athleteId!=='*'&&el.length&&el.every(a=>it.off[a.id])){it.split=false;it.off={};}}state.settings&&(state.settings.storageRevision=(Number(state.settings.storageRevision)||0)+1);M.store?.save?.(state);};
  function swimmable(d,dir){const n=Number(d)||0;if(dir<0)return n>=400?200:n>=200?100:n>=100?50:25;if(n<=25)return 50;if(n<=50)return 100;if(n<=75)return 150;if(n<=100)return 200;if(n<=200)return 300;return n;}
  // which version (if any) this swimmer gets for this set
  // the easy, drill and skill work inside a marked block stays as written -- only the work sets get versions (a set that
  // carries its own range mark always does)
  const RECOVERY=/\b(?:easy|recovery|loosen|warm.?down|cool.?down|drill|scull|skill|technique|regen(?:eration)?)\b/i;
  function plan(session,item,ath,state=M.state){if(!item||item.kind!=='set'||!ath)return null;const r=setRange(session,item);if(!r)return null;const own=[item.raw,item.text,...(item.cues||[])].map(text).join(' ');if(!RANGE.test(own)&&RECOVERY.test(own))return null;if(r.from<=100&&r.to>=800)return null;/* marked for every event: all together, no IM/form versions either */const sr=swimmerRange(ath,state,session);if(!sr)return null;
    const baseStroke=r.stroke||E.Evidence?.stroke?.(item.stroke||'')||'Freestyle',freeBase=['Freestyle','Choice',''].includes(baseStroke);
    // 21 Dec 2026 (Andy: "If the set is beneficial then they should do it together ... some sets give a broad spread across
    // all events and some are more specific"): a swimmer whose best event lies inside the range the set is marked for swims
    // it as written with the group (a 400 freestyler on a 200-400 set); only a swimmer outside the range gets a version. A
    // broad set is either left unmarked or marked wide (50-1500), and then everyone swims it together.
    const inRange=sr.distance>=r.from&&sr.distance<=r.to;
    let kind='';if(!inRange&&!r.classes.has(sr.range))kind=sr.range;else if(!r.auto&&sr.im&&freeBase&&r.classes.has('middle'))kind='im';
    /* an automatic range only changes distance and rest by event length; IM and stroke versions need the coach's own mark */
    const form=!r.auto&&freeBase&&sr.form&&kind!=='im'?sr.form:'';if(!kind&&!form)return null;
    return{kind:kind||'form',form,range:r,swimmer:sr,on:V.isOn(session,item,ath,state)};}
  V.plan=plan;V.setRange=setRange;V.swimmerRange=swimmerRange;
  const LABEL={sprint:'Sprint version',distance:'Distance version',middle:'Middle version',im:'IM version',form:'Form version'};
  function apply(session,item,ath,state=M.state,{force=false}={}){const p=plan(session,item,ath,state);if(!p||(!p.on&&!force))return item;
    const d=Number(item.distance)||0,reps=Math.max(1,Number(item.reps)||1),cyc=Number(item.cycleSeconds)||0;let nd=d,nreps=reps,ncyc=cyc,stroke=item.stroke,why=[];
    if(p.kind==='sprint'&&d>25){nd=swimmable(d,-1);why.push(`${LABEL.sprint}: ${d}s become ${nd}s on the same send-off -- more rest, faster (best event ${p.swimmer.event})`);}
    else if(p.kind==='distance'&&d<400){nd=swimmable(d,1);if(cyc>0){ncyc=round5(cyc/d*nd*0.85);nreps=Math.max(1,Math.round(reps*cyc/ncyc));}else nreps=Math.max(1,Math.round(reps*d/nd));why.push(`${LABEL.distance}: longer reps, less rest (best event ${p.swimmer.event})`);}
    else if(p.kind==='middle'){/* base set for sprint or distance, swimmer is middle -- one step toward 200-400; longer reps get proportionally less rest */const up=[...p.range.classes].includes('sprint');nd=up?swimmable(d,1):swimmable(d,-1);if(cyc>0)ncyc=round5(cyc/d*nd*(up?0.85:1));why.push(`${LABEL.middle} (best event ${p.swimmer.event})`);}
    // 24 Dec 2026 (Andy: "an 8 minute set will now blow the whole session out for some"): a version never takes longer
    // than the set as written -- on a send-off, the reps are re-counted to fit the same time (8 x 4:00 can't come out of
    // 8 x 1:00).
    if(p.kind==='im'){stroke='IM';if(cyc>0)ncyc=round5((ncyc||cyc)*STROKE_FACTOR.IM);why.push(`${LABEL.im}${nd<100?' -- IM order':''} (best event ${p.swimmer.event})`);}
    else if(p.form){stroke=p.form;if(cyc>0)ncyc=round5((ncyc||cyc)*STROKE_FACTOR[p.form]);why.push(`${LABEL.form}: ${p.form} (best event ${p.swimmer.event})`);}
    if(cyc>0&&ncyc>0&&ncyc!==cyc)nreps=Math.max(1,Math.floor((reps*cyc+1)/ncyc));
    // 24 Dec 2026 (Andy: "sprint version is shorter w more rest and dist longer with less"): a set written on rest
    // instead of a send-off ("10 sec rest") keeps that rule -- sprint doubles the rest, distance halves it.
    const rest=Number(item.restSeconds)||0;let nrest=rest;if(!cyc&&rest>0){if(p.kind==='sprint')nrest=Math.max(rest*2,rest+10);else if(p.kind==='distance')nrest=Math.max(5,round5(rest/2));if(nrest!==rest)why.push(`rest ${rest}s → ${nrest}s`);}
    const swapRest=t=>typeof t==='string'&&nrest!==rest?t.replace(new RegExp(`\\b${rest}(\\s*(?:s\\b|sec|secs|seconds))`,'i'),`${nrest}$1`):t;
    if(nd===d&&nreps===reps&&ncyc===cyc&&stroke===item.stroke&&nrest===rest)return item;
    const C=E.Coordinator;let out={...item,reps:nreps,distance:nd,stroke,...(nrest!==rest?{restSeconds:nrest,cues:(item.cues||[]).map(swapRest),raw:swapRest(item.raw),text:swapRest(item.text)}:{}),eventVersion:{kind:p.kind,form:p.form,range:p.range.label,event:p.swimmer.event,points:p.swimmer.points},adaptationReason:[item.adaptationReason,...why].filter(Boolean).join(' · ')};
    if(ncyc!==cyc&&C?.syncDerivedTiming)out=C.syncDerivedTiming(out,ncyc);else out.cycleSeconds=ncyc||item.cycleSeconds;
    out.raw=`${nreps} x ${nd} ${stroke&&stroke!==item.stroke?`${stroke} `:''}${String(out.raw||'').replace(/^\s*\d+\s*[x×]\s*\d+(?:\.\d+)?\s*/i,'').replace(new RegExp(`^\\s*${d}\\b\\s*`),'')}`.trim();out.text=out.raw;return out;}
  V.apply=apply;
  // swimmers on the Board whose version of this set differs from the base (on or switched off, so the coach can pick)
  V.athletesFor=(session,item,athletes=null,state=M.state)=>{const list=athletes||(()=>{const p=M.ui?.presentAthletes?.()||[];return p.length?p:(M.ui?.currentAthletes?.()||[]);})();return list.filter(a=>!!plan(session,item,a,state));};
  V.label=k=>LABEL[k]||'Version';
})(globalThis);
