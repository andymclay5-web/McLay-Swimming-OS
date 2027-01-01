'use strict';
(function(g){
  const M=g.MSOS4;if(!M?.session||!M?.util)return;
  const U=M.util,S=M.session,E=g.MSOSEngines||{};
  const D=M.dosageEngine={build:'v4-dosage-20261220-anp-split'};
  const WEIGHTS=Object.freeze({
    'Regeneration':0.25,
    'Development':0.45,
    'Overload':0.70,
    'Threshold':0.85,
    'Clearance':1.00,
    'Race pace':1.00,
    'Lactate tolerance':1.00,
    'Lactate production':1.00,
    'Speed / Max':1.10,
    'Resisted speed':1.10,
    'Assisted speed':1.10,
    'Skill / Technical':0.70,
    'Unclassified':0.35
  });
  const SYSTEMS=Object.freeze(Object.keys(WEIGHTS));
  // 19 Nov 2026 (Andy + Mike): no "Choice" stroke any more -- work with no stroke named counts as Freestyle. IM stays its
  // own stroke here (session distance / session stroke mix); swimmer stroke volumes split it four ways (stroke-balance.js).
  // "#1 Stroke" is each swimmer's own stroke, so a session-wide count can't name it (per swimmer it resolves).
  const STROKES=Object.freeze(['Freestyle','Backstroke','Breaststroke','Butterfly','IM','#1 Stroke']);
  const txt=v=>String(v??'').replace(/\s+/g,' ').trim();
  const clone=v=>U.clone?U.clone(v):JSON.parse(JSON.stringify(v));
  const nowDate=()=>new Date();
  // 23 Sept 2026 (Andy, live, correcting an assumption in systemFrom()'s own 21 Sept "correction #2" comment
  // below, which said the reverse HR->zone mapping wasn't built yet "since Andy hasn't given the exact
  // boundary numbers for it"): he had already spent hours wiring Clive Rushton's Swim Ontario heart-rate/
  // stroke-rate cone into this app -- it's engines/aerobic.js's own RUSHTON table (Regeneration/Development
  // <140bpm, Overload ~150bpm, Threshold 160-165bpm, Clearance 165-185bpm), used there to show an HR/SR guide
  // when no T400 evidence exists for a zone. "It should already be there" -- it was, just never read in
  // REVERSE (an authored HR figure in a set's own text -> which zone that implies) for systemFrom()
  // specifically, which is exactly the gap the 17 Sept and 21 Sept comments below both flagged. These
  // boundaries are the same numbers as engines/aerobic.js's RUSHTON table, kept in sync by this file's own
  // drift-guard test (tests/dosage-rushton-hr-zone-20260923.cjs) rather than parsed from that table at
  // runtime, since the table's string format ("<140", "~150", "160–165") is written for display, not for
  // arithmetic. Matches the same "HR <number>" / "Heart Rate <number>" phrasing engines/context-engine-av.js
  // already recognises for voice-captured HR observations, extended here to also accept an authored range
  // ("HR 160-165"), using its midpoint. Below 140bpm intentionally resolves to Development, not Regeneration:
  // the table gives both zones the identical "<140" HR band (they're only distinguished by stroke rate, which
  // authored session text does not reliably carry), so this keeps the same "neutral middle" default already
  // used elsewhere in systemFrom() for genuinely easy work -- Andy can ask for a stroke-rate-based split later
  // if it turns out to matter in practice.
  function hrZone(raw){
    const m=raw.match(/(?:heart\s*rate|\bhr)\b\s*:?\s*(\d{2,3})(?:\s*(?:[-–—]|to)\s*(\d{2,3}))?/i);
    if(!m)return null;
    const lo=Number(m[1]),hi=m[2]!=null?Number(m[2]):lo,mid=(lo+hi)/2;
    if(mid>=165)return'Clearance';
    if(mid>=160)return'Threshold';
    if(mid>=140)return'Overload';
    return'Development';
  }
  // Real coaching failure this fixes (Andy, 17 Sept 2026, looking at a real session's dosage/methodology
  // report showing 93-95% "Unclassified"): every check below used to test `v||raw` -- a single string
  // picked by which of the two was non-empty, NOT both. `v` is the item's own `zone` field; `raw` is its
  // authored text. Whenever an item had ANY non-empty zone value that didn't happen to match one of these
  // keywords exactly (a squad-authored zone tag spelled differently, a stray default, "Technical" as a
  // zone label rather than a recognised keyword, an HR-range string, etc.), `v||raw` picked that zone value
  // and `raw` -- the coach's own actual description, e.g. "150 Easy" or "4 x dive 15 max" -- was never even
  // looked at, silently discarding real classification signal that was sitting right there in the item's
  // own text. Now both `v` and `raw` are checked independently, so a real keyword in either one is enough --
  // fixing this alone should recover a meaningful share of what's currently showing as "Unclassified" for
  // items that already say "Easy"/"Max"/etc. in their own text but carry an unrecognised zone value.
  // One gap NOT fixed here at the time, deliberately, since it needed Andy's own input rather than a guess:
  // plain HR-range text ("HR 170-180", "Heart Rate 170—180") wasn't recognised at all -- the Rushton Cone
  // HR/SR reference (engines/aerobic.js's RUSHTON table) existed but only ran forward (an already-assigned
  // zone -> HR/SR guidance to aim for), not in reverse (an authored HR figure -> which zone that implies).
  // Fixed 23 Sept 2026 -- see hrZone() and its call site below for the reverse mapping, now built using that
  // same table's own boundaries. A second gap remains open: a descending set ("Desc 1-3") genuinely spans a
  // RANGE of zones by its own nature, and a
  // single classification for the whole item is inherently wrong for it -- proper handling needs per-rep
  // zone data (dosage.js's addSet/repSystem already supports this via item.repPattern, if the parser
  // populates it for descending sets) rather than a single system-wide label.
  // 5 Nov 2026 (Andy, after "12 x 200 Free on 3:45 -- descend 1 to 3; descending to max effort" read as a MAX set and
  // flagged off brief: "we need to have work to rest incorporated ... so that we can actually start to have a better
  // measure of what the energy systems are working"). Agreed rules, in order:
  //   1. no effort word -> easy (Development), unchanged from 21 Sept;
  //   2. a zone the coach writes (Threshold / CL / HR 165 / @200p / speed) always wins, unchanged;
  //   3. an effort word without a zone (max, sprint, fast, hard, strong, all out, best average, descend) takes its
  //      zone from the hard rep's distance and its rest -- send-off minus a likely swim time from the swimmers' own
  //      Freestyle T400 pace (rest "long" when at least half the swim time):
  //        400+ Threshold | 200 short Threshold, long Clearance | 51-199 Clearance | 50 or less short Clearance, long Speed / Max
  //      With no T400 to estimate from, rest is unknown: 50s or less stay Speed / Max (as before), longer reps take the
  //      short-rest (lower) zone;
  //   4. a descending set gets a zone per rep: the fast rep the table's zone, the first rep Development, reps between
  //      stepped evenly along Development -> Overload -> Threshold -> Clearance -> Speed / Max.
  // Zones from rule 3/4 are estimates; zoneDetail() says so for the Board and reports. Provisional coaching model
  // (CLAUDE.md 2.71), Andy agreed the table 5 Nov 2026.
  const LADDER=['Development','Overload','Threshold','Clearance','Speed / Max'];
  const EFFORT=/\b(?:max(?:imal|imum)?|sprint|fast|hard|strong|all[\s-]?out|best\s+average|best\s+effort|desc(?:end(?:ing)?)?)\b/i;
  const paceMemo={key:null,map:new Map()};
  function t400Per100(ath,state,course){
    try{const Ev=E.Evidence;const r=(Ev?.t400Rows?.(ath,state,'Freestyle',course)||[])[0]||(course?(Ev?.t400Rows?.(ath,state,'Freestyle','')||[])[0]:null);const sec=r?Number(Ev.seconds(r)):NaN;return sec>0?sec/4:null;}catch{return null}
  }
  function per100(ctx){
    const state=ctx.state||M.state,course=txt(ctx.session?.identity?.course||'').toUpperCase();
    if(ctx.athlete){const own=t400Per100(ctx.athlete,state,course);if(own)return own;}
    const squads=(ctx.session?.identity?.squads||[]).map(x=>txt(x).toLowerCase()),key=`${state?.settings?.storageRevision}|${course}|${squads.join(',')}`;
    if(paceMemo.state!==state||paceMemo.key!==key){paceMemo.state=state;paceMemo.key=key;paceMemo.value=undefined;}
    if(paceMemo.value!==undefined)return paceMemo.value;
    const pool=(state?.athletes||[]).filter(a=>a&&a.active!==false&&(!squads.length||squads.includes(txt(a.squad).toLowerCase())));
    const xs=pool.map(a=>t400Per100(a,state,course)).filter(Boolean).sort((a,b)=>a-b);
    paceMemo.value=xs.length?xs[Math.floor(xs.length/2)]:null;return paceMemo.value;
  }
  function restRatio(item,ctx){
    const dist=Number(item?.distance)||0,p=per100(ctx);if(!(dist>0)||!p)return null;
    const swim=dist/100*p,cyc=Number(item?.cycleSeconds),rst=Number(item?.restSeconds);
    // Voice write-ups sometimes repeat the send-off as rest ("on 3:45 ... 225sR"): the same number is the send-off.
    let rest=null;if(cyc>0)rest=cyc-swim;else if(rst>0)rest=rst;
    if(rest==null)return null;return{ratio:Math.max(0,rest)/swim,swim,rest:Math.max(0,rest)};
  }
  function hardZone(item,ctx){
    const dist=Number(item?.distance)||0,rr=restRatio(item,ctx),long=item?.continuous?false:(rr?rr.ratio>=0.5:null);/* a piece inside a rep runs straight into the next piece: no rest */
    if(dist>=400)return'Threshold';
    if(dist>=200)return long?'Clearance':'Threshold';
    if(dist>50)return'Clearance';
    return long===false?'Clearance':'Speed / Max';
  }
  function descentOf(item){const d=item?.descent;let to=Number(d?.to),from=Number(d?.from)||1;/* 20 Dec 2026: 'D1-3' / 'desc 1 to 4' written but not read by the parser */if(!(to>=2)){const m=txt([item?.raw,item?.text,...(item?.cues||[])].filter(Boolean).join(' ')).match(/\b(?:desc(?:end(?:ing)?)?|D)\s*(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\b/i);if(m){from=Number(m[1])||1;to=Number(m[2]);}}return to>=2&&to<=12?{from,to}:null;}
  function descentRep(item,rep,ctx){
    const d=descentOf(item);if(!d)return null;const pos=((Math.max(1,rep)-1)%d.to)+1,top=Math.max(0,LADDER.indexOf(hardZone(item,ctx)));
    return LADDER[Math.round(top*(pos-1)/(d.to-1))];
  }
  // 20 Dec 2026 (Andy: "we probably need to break anaerobic power into its components ... different variances within
  // that zone that we're just grouping in as anything that's race specific"). Anaerobic Power is now three systems:
  //   Race pace          -- pace-specific work the coach writes (@100p, 200 pace, broken swims, race simulation, AnP);
  //   Lactate tolerance  -- hard work on short rest, acid building across the set ("lactate tolerance", LT), and a
  //                         whole-race-distance MAX (50/100/200) whose rest is shorter than the swim;
  //   Lactate production -- all-out on long rest, peak lactate ("lactate production", "peak lactate", LP), and a
  //                         whole-race-distance MAX whose rest is at least the swim time, or unknown.
  // A MAX shorter than 50 (dive 15 / 25 max) is top-end speed (Anaerobic Capacity), not Anaerobic Power. Andy agreed the
  // split 20 Dec 2026; weights stay 1.00 like race pace (provisional, CLAUDE.md 2.71).
  const ANP_SYSTEMS=Object.freeze(['Race pace','Lactate tolerance','Lactate production']);
  const ANP_WORD=/\banaerobic\s+power\b|\bhvo\b|\bbroken\b|\brace\s+sim(?:ulation)?\b/i;/* 20 Dec 2026 (Andy): 'broken' is always a broken swim at race intensity */
  function anpText(item){return txt([item?.raw,item?.text,...(item?.cues||[])].filter(Boolean).join(' '));}
  function anpWords(item){const t=anpText(item);if(/\blactate\s+production\b|\bpeak\s+lactate\b/i.test(t)||/\bLP\b/.test(t))return'Lactate production';if(/\blactate\s+tolerance\b|\btolerance\b/i.test(t)||/\bLT\b/.test(t))return'Lactate tolerance';if(ANP_WORD.test(t)||/\bAnP\b/.test(t))return'Race pace';return null;}
  // the race distance a pace set is written at (@200p, 200 pace, @100 race pace) -- null when none is written
  function paceOf(item){const ri=item?.raceIntent;if(ri&&ri.effort!=='max'&&Number(ri.distance)>0)return Number(ri.distance);let sh=null;try{sh=E.RaceTargetIntent?.shorthandPace?.(item);}catch{}if(Number(sh?.eventDistance)>0)return Number(sh.eventDistance);
    const t=anpText(item),m=t.match(/@\s*(50|100|200|400|800|1500)\s*(?:m\s*)?(?:p|pace|rp)\b/i)||t.match(/\b(50|100|200|400|800|1500)\s*(?:m\s*)?(?:(?:im|free(?:style)?|back(?:stroke)?|breast(?:stroke)?|fly|butterfly)\s+)?(?:race\s*)?(?:pace|rp)\b/i);if(m)return Number(m[1]);/* a broken swim is race pace for the distance it breaks: 'Broken 200' / '4 x 50 broken 200' */const bk=t.match(/\bbroken\s+(50|100|200|400|800|1500)\b/i)||(/\bbroken\b/i.test(t)&&[50,100,200,400,800,1500].includes(Number(item?.distance))?[null,item.distance]:null);return bk?Number(bk[1]):null;}
  // A whole-distance MAX (20 Dec 2026, Andy: "a whole 50 with enough rest can still be anaerobic capacity"):
  //   50 or less with rest at least 3x the swim (or rest not written) -> top-end speed (Anaerobic Capacity), returns null;
  //   rest shorter than the swim -> lactate tolerance; otherwise -> lactate production.
  function maxKind(item,ctx){if(item?.continuous)return'Lactate tolerance';const rr=restRatio(item,ctx),d=Number(item?.distance)||0;/* no T400 to time the swim: written rest shorter than a fast swim of the distance (~0.6 s a metre) is short rest */if(!rr&&Number(item?.restSeconds)>0&&Number(item.restSeconds)<d*0.6)return'Lactate tolerance';if(d>0&&d<=50&&(!rr||rr.ratio>=3))return null;return rr&&rr.ratio<1?'Lactate tolerance':'Lactate production';}
  // Which Anaerobic Power system a line is, or null when it is not Anaerobic Power work.
  function anpKind(item,ctx={}){const w=anpWords(item);if(w)return w;if(paceOf(item))return'Race pace';const ri=item?.raceIntent;
    // a descending set that ends at max ('descend 1 to 3 ... to max effort') climbs the zones rep by rep (5 Nov rule), it
    // isn't all-out every rep
    if(ri?.effort==='max'){const d=Number(item?.distance)||0;if(descentOf(item)||/\bdesc/i.test(anpText(item)))return null;return d>0&&d<50?null:maxKind(item,ctx);}
    if(ri)return'Race pace';if(/\brace\s*pace\b|\bRP\s*\d/i.test(anpText(item)))return'Race pace';return null;}
  function systemFromBase(value,item={},ctx={}){
    const v=txt(value),base=item.raw||item.text||'';
    // 18 Sept 2026 (Andy, real session, "I don't see this as 72% unclassified do you?"): a genuine chunk of
    // that 72% was a coach line like "4 x 25 Small Parachute" with its own real intensity word -- "15m MAX" --
    // written as the very next line, which the parser correctly keeps as the item's own cue (item.cues), not
    // as part of item.raw/item.text. systemFrom() never looked at cues at all, so "MAX" sitting one line down
    // was invisible to the classifier even though it's unambiguously part of what that line means. Same root
    // pattern as the 17 Sept zone/raw fix (real signal in a field the checker didn't look at) -- extended here
    // to also check the item's authored cue text, not just its own raw/text.
    const raw=txt([base,...(item?.cues||[])].filter(Boolean).join(' ')||v);
    const either=re=>re.test(v)||re.test(raw);
    // 15 Oct 2026 (Andy's reference library: "4 x 15m Dive Start MAX / Full Recovery Between Reps", "4 x 25 Fins
    // 15m Underwater MAX / Easy Finish"): wording about the REST or the swim-out of a hard rep ("full recovery",
    // "recovery between reps", "easy finish", "easy swim out") describes how the rep is recovered, not the rep's
    // purpose -- it used to classify a MAX set as Regeneration. Only the zone test below ignores those phrases;
    // a plain "200 Easy" or "Recovery" line is still Regeneration.
    const restWords=/\b(?:full\s+recovery|recovery\s+between(?:\s+reps)?|easy\s+(?:finish|swim[\s-]?out)|\d+\s*s(?:ec(?:onds?)?)?\s+recovery)\b/gi;
    const eitherZone=re=>either({test:x=>re.test(String(x??'').replace(restWords,' '))});
    // 20 Dec 2026: '4 x 50 200 pace / 50 easy' is race pace -- an easy part written beside explicit anaerobic power work
    // doesn't make the set Regeneration.
    const anpEarly=anpWords(item)||(paceOf(item)?'Race pace':null);
    if(!anpEarly&&eitherZone(/\b(?:regeneration|regen|\breg\b|easy|recovery|loosen|warm.?down|cool.?down)\b/i))return'Regeneration';
    if(either(/\b(?:development|\bdev\b)\b/i))return'Development';
    if(either(/\b(?:overload|\bol\b)\b/i))return'Overload';
    // "AT" (Anaerobic Threshold) is Andy's shorthand -- matched case-sensitively so the English word "at" never counts.
    if(either(/\b(?:threshold|\bthr\b)\b/i)||/\bAT\b/.test(v)||/\bAT\b/.test(raw))return'Threshold';
    if(either(/\b(?:clearance|\bcl\b)\b/i))return'Clearance';
    // 6 Oct 2026: Andy's deck shorthand "@100p" / "@200p" (CLAUDE.md 2.27: race-target intent) was not
    // recognised here, so "4 x 50 #1 @100p @1:30" fell through to the structural default and dosed as
    // Development -- found when the new brief check called an Anaerobic Power main set "off brief". Asks
    // the race-target-intent engine (the one owner of that shorthand) instead of a second regex.
    let shorthand=null;try{shorthand=E.RaceTargetIntent?.shorthandPace?.(item);}catch{}
    if(anpEarly)return anpEarly;
    if(item?.raceIntent||shorthand||either(/\b(?:race\s*pace|\bRP\s*\d|\d+\s*pace)\b/i)){const k=anpKind(item,ctx);if(k)return k;if(!(item?.raceIntent?.effort==='max'))return'Race pace';}
    /* 28 Nov 2026 (Andy: "so sharpeners will be logged as top end speed too") -- bursts of 4-6 max strokes */if(either(/\b(?:speed|alactic|neural|sharpeners?)\b/i))return'Speed / Max';
    // A part-rep max ("15m MAX", "4 x 25 Fins 15m Underwater MAX") is alactic work whatever the rest (partialMax splits it).
    const effortText=raw.replace(restWords,' ');
    // 20 Dec 2026: only a part of the rep -- '100 MAX' on a 100 is the whole rep (Anaerobic Power below), not a part-rep burst.
    {const dist0=Number(item?.distance)||0;for(const pm of effortText.matchAll(/(?<!#\s*)(?<![\d.])\b(\d{1,3})\s*m?\s+(?:underwater\s+)?max\b/ig)){if(!(dist0>0)||Number(pm[1])<dist0)return'Speed / Max';}}
    if((EFFORT.test(effortText)||descentOf(item))&&!hrZone(raw)/* a written HR figure wins (checked below) */){const hard=/\b(?:max(?:imal|imum)?|sprint|all[\s-]?out|best\s+effort)\b/i.test(effortText);
      const skill=/\b(?:drill|scull|skill|techni|start(?!\s*(?:@|at|on|from|with)\b)|turn|finish|underwater|breakout)\b/i.test(effortText.replace(/\bfast\s+finish\b/ig,' '));/* 20 Dec 2026: 'start @ #2' (start the descend at rep 2) and a 'fast finish' cue aren't skill work */
      // Max on skill work (starts, turns, finishes, drill lines) is speed work as before -- work:rest only reads swims.
      if(hard&&skill)return'Speed / Max';/* a MAX piece inside a rep ('25 max / 25 easy') is a part-rep burst, as partialMax reads '15m MAX' */if(hard&&item?.continuous)return'Speed / Max';if(!skill){const dd=Number(item?.distance)||0;/* 20 Dec 2026: a whole-rep MAX of 50-200 is Anaerobic Power (tolerance on short rest, production on long) */if(hard&&dd>=50&&dd<=200&&!descentOf(item)&&!/\bdesc/i.test(effortText)&&speedKind(item)==='Speed / Max')return maxKind(item,ctx)||'Speed / Max';/* fins / parachute / cords MAX stays top-end speed (assisted / resisted) */if(dd>0)return hardZone(item,ctx);if(hard)return'Speed / Max';}}
    // 15 Dec 2026 (Andy: 5HR = "5 hit reset", a body-position drill, not breathing): 3HR / 5HR are technique work
    if(either(/\b(?:drill|scull|skill|techni|underwater|breakout|streamline|[35]\s*HR|\d\s*(?:hit|stroke)\s*reset)\b/i))return'Skill / Technical';
    // 23 Sept 2026: an authored heart-rate figure/range is as strong an explicit signal as any keyword above
    // it, and is checked here on the same footing -- after every keyword (a coach's own word for the zone
    // always wins over a derived HR reading), before the historical/structural notes and Development default
    // below. See hrZone()'s own comment above for the Rushton Cone sourcing and boundary reasoning.
    const hr=hrZone(raw);if(hr)return hr;
    // 18 Sept 2026 (Andy, answering the "should untagged sets get a default" question raised alongside the
    // cues fix above): his own stated logic -- "all easy swimming would fit into Aerobic Capicity and/or
    // aerobic development or regentration... a hard 400 prob is threashold, a hard 200 is prob cl, a hard 100
    // is prob 400 to 200p... max is max, atp cp for short dist... through the other anaerobic zones based on
    // dist and rest" -- and he originally asked for this inferred from STRUCTURE (distance + rest) alone, no
    // keyword required. A first pass (same day) built a distance+rest ladder on that basis (400+->Threshold,
    // 200-399->Clearance, 100-199->[race pace, later removed], <100->Speed/Max whenever a real authored rest
    // was present). Both later corrected below -- superseded, kept only as history.
    //
    // 21 Sept 2026, correction #1 (Andy, live: "There is no world those aerobic 100s should and could be race
    // pace, race pace is only race pace is it is specified @ ... pace"): removed "Race pace" from the
    // distance+rest ladder; folded that band into "Clearance" instead. Itself superseded minutes later by
    // correction #2 below -- kept only as history.
    //
    // 21 Sept 2026, correction #2 (Andy, live, immediately after seeing correction #1's Clearance result --
    // his full instruction, verbatim): "Those one hundreds definitely wouldn't be clearance... The low key
    // hundreds with no intensity gauge. They're always going to fit into regeneration or development. No, not
    // clearance. Clearance is like high intensity aerobic. That's only ever going to happen if it's specified,
    // with a heart rate or the word clearance. If it's a descending set... descending one to three, we might
    // have an incorporation of up to clearance or threshold in there. But again, I said it's common sense
    // around this -- you understand physiology, you should be able to use a little bit more logic for this. If
    // it's got no intensity, it's going to be easy, so that's going to fit into regeneration [or development]."
    //
    // This is a full retraction of the distance+rest STRUCTURAL ladder, not just its Race-pace rung: an
    // authored rest interval alone was never a reliable "worked/hard" signal -- a rest-bearing 400, 200 or 100
    // is just as often an easy set broken into reps with a short recovery as it is a genuinely hard one, and
    // guessing "hard" from rest+distance shape produced the exact same category of wrong answer for every rung
    // of the ladder, not only the 100-199m one. So: Threshold, Clearance and Speed/Max are no longer reachable
    // from distance+rest structure AT ALL -- only from an explicit signal (a real keyword, already checked
    // above this point, e.g. "threshold"/"clearance"/"max"; an authored heart-rate figure/range, via hrZone()
    // above, reading engines/aerobic.js's own RUSHTON Cone boundaries -- see hrZone()'s comment, added 23
    // Sept once it turned out this table already existed; or item.raceIntent for Race pace, unaffected by
    // this correction). Any real,
    // distance-bearing item with no explicit signal anywhere is "got no intensity, it's going to be easy" --
    // Regeneration or Development, matching Andy's own latitude for continuous/easy swimming from 18 Sept
    // (picking the same neutral middle default, Development, for consistency with that existing choice; rest
    // presence no longer distinguishes anything here). Deliberately NOT built here: descending-set escalation
    // ("descending one to three... incorporation of up to clearance or threshold") -- Andy floated this as a
    // "maybe", not a concrete rule, and a single whole-item classification is inherently wrong for a set that
    // by its own nature spans a range of zones across its reps (needs per-rep zone data via item.repPattern,
    // already flagged as a real, deliberately-deferred gap in the 17 Sept comment above). Items with no real
    // distance at all (bare/synthetic fixtures, a genuinely non-distance line) keep returning Unclassified
    // exactly as before. See tests/dosage-no-intensity-defaults-to-development-20260921.cjs.
    if(Number(item?.distance)>0)return'Development';
    return'Unclassified';
  }
  // 20 Dec 2026 (Andy: "on the top end speed, there's like resisted speed, assisted speed, and just max short bursts.
  // They all kind of need to be ... separated as well, just like the others"). Anaerobic Capacity is three systems:
  //   Resisted speed -- max work against a load: parachute / chute, drag, cords or tether pulling back, "resisted";
  //   Assisted speed -- max work faster than the swimmer can go alone: fins, zoomers, "assisted" / towing cords;
  //   Speed / Max    -- plain max short bursts (sharpeners, 12.5s, 15m max, dive 15).
  // Bands and paddles are not counted as either (ankle bands change the stroke, they don't load or assist it).
  const SPEED_SYSTEMS=Object.freeze(['Speed / Max','Resisted speed','Assisted speed']);
  function speedKind(item){const t=anpText(item),eq=equipmentFrom(item);
    if(/\bassist(?:ed|ance)?\b|\btow(?:ed|ing)?\b/i.test(t))return'Assisted speed';
    if(/\bresist(?:ed|ance)?\b|\bparachutes?\b|\bchutes?\b|\bdrag\b|\bpower\s*rack\b/i.test(t)||eq.includes('Parachute')||eq.includes('Cords'))return'Resisted speed';
    if(eq.includes('Fins')||/\bzoomers?\b/i.test(t))return'Assisted speed';return'Speed / Max';}
  function systemFrom(value,item={},ctx={}){const s=systemFromBase(value,item,ctx);return s==='Speed / Max'?speedKind(item):s;}
  // for one swimmer, a #1 set counts as the stroke the Board gives them on it (coach pick, recent, PB)
  function ownStroke(session,item,actual,athlete){const st=strokeFrom(actual);if(st!=='#1 Stroke'||!athlete)return st;try{const B=M.boardEngine;const own=B?.displayStroke?.(session,item,athlete)||'';const ev=E.Evidence?.stroke?.(own)||own;return['Freestyle','Backstroke','Breaststroke','Butterfly','IM'].includes(ev)?ev:st;}catch{return st}}
  function strokeFrom(item){
    const direct=E.Evidence?.stroke?.(item?.stroke||'')||txt(item?.stroke||'');
    if(['Freestyle','Backstroke','Breaststroke','Butterfly','IM'].includes(direct))return direct;
    const raw=txt(item?.raw||item?.text);
    if(/\b(?:freestyle|free|\bfr\b)\b/i.test(raw))return'Freestyle';
    if(/\b(?:backstroke|back|\bbk\b)\b/i.test(raw))return'Backstroke';
    if(/\b(?:breaststroke|breast|\bbr\b)\b/i.test(raw))return'Breaststroke';
    if(/\b(?:butterfly|fly)\b/i.test(raw))return'Butterfly';
    if(/\b(?:individual medley|\bIM\b)\b/i.test(raw))return'IM';
    if(/#\s*\d\s*stroke\b/i.test(raw))return'#1 Stroke';
    // 14 Dec 2026 (Andy: "Why's the session reporting 5k free when there's 2 number 1 components" -- '4x50 #1 build' and
    // '20x50 kick #1 on ...' were counted as Freestyle). A #1 on the set line itself is each swimmer's #1 stroke, as the
    // Board reads it (a following '#1 IM' / '#2 Free' line is a rep label and lives in item.pattern, not here).
    if(/#\s*1\b/.test(raw))return'#1 Stroke';
    return'Freestyle';
  }
  // 19 Nov 2026 (Andy + Mike: "we also need to log kick, pretty much the stroke of the kick if we can, pull, drill, all
  // of the different components and report on each of them"). The one owner for what KIND of work a line is.
  // Read from the work itself (the part before a " — " cue), so a cue like "attack the last turn" doesn't make a set
  // "Skills". Fins/paddles are equipment, not a component: "6 x 50 Fins" is Swim, "Paddles + Pull" is Pull.
  const COMPONENTS=Object.freeze(['Swim','Kick','Pull','Drill','Scull','Underwater','Skills']);
  function componentFrom(item){
    const head=txt(String(item?.raw||item?.text||'').split(/\s+[—–]\s+|\s+-\s+(?=[A-Za-z])/)[0]+' '+txt(item?.stroke||''));
    if(/\bunderwater\b|\bu\/?w\b|\bh2o\b|⬇️|\bdolphin\s+kick\b|\bsdk\b/i.test(head))return'Underwater';
    if(/\bkick(?:ing)?\b|\bkk\b|\bhbs\b|\bhands?\s+by\s+(?:your\s+)?sides?\b/i.test(head))return'Kick';/* 21 Nov 2026 (Andy): hands by side is a kick set (also a body-alignment drill) */
    if(/\bpull\b|\bpb\b/i.test(head))return'Pull';
    if(/\bdrills?\b/i.test(head))return'Drill';
    if(/\bscull(?:ing)?\b/i.test(head))return'Scull';
    if(/\b(?:starts?(?!\s*(?:@|at|on|from|with)\b)|dives?|turns?|breakouts?|skills?)\b/i.test(head))return'Skills';
    return'Swim';
  }
  const EQUIPMENT=Object.freeze(['Fins','Paddles','Snorkel','Bands','Parachute','Cords']);
  function equipmentFrom(item){const own=(Array.isArray(item?.equipment)?item.equipment:[]).map(x=>txt(x));const t=txt([item?.raw,item?.text].filter(Boolean).join(' '));return EQUIPMENT.filter(e=>own.some(x=>x.toLowerCase()===e.toLowerCase()||(e==='Cords'&&/^tether$/i.test(x)))||new RegExp(`\\b${e.replace(/s$/,'')}s?\\b`,'i').test(t)||(e==='Cords'&&/\btether\b/i.test(t)));}
  const RACE_PACE_KEYS=Object.freeze(['50','100','200','400','800+','Not stated']);
  function paceKey(p){const n=Number(p);if(!(n>0))return'Not stated';if(n>=800)return'800+';return['50','100','200','400'].includes(String(n))?String(n):'Not stated';}
  // 20 Dec 2026 (Andy: "When they do a build set, they're increasing the speed to their maximum effort into the finish. So it
  // probably does need to ... have a bit of a spectrum of effects within the systems and the distances"). A build rep with no
  // zone written is a spectrum: its first third easy (Development), its middle third a step up, its last third the zone a
  // max effort of that distance and rest reaches (the 5 Nov work:rest table) -- e.g. a 50 build: Development / Threshold /
  // top-end speed; a 200 build: Development / Overload / Threshold-or-Clearance. Metres are the rep's own, shared out.
  // 20 Dec 2026 (Andy: "I might write 4x50 #1 build to 200p or 3x200 build to p160 or build to threshold this will slide the
  // scale"): "build to <target>" sets the top of the build -- a race pace (200p / 100 pace), a heart rate (p160 / HR 160) or a
  // zone word (threshold, clearance, max). The build still starts easy and steps up through the middle.
  function buildTarget(item){const m=anpText(item).match(/\bbuild(?:s|ing)?\s+(?:up\s+)?(?:to|into|till|until)\s+(.{1,30})/i);if(!m)return null;const t=m[1];
    const pace=t.match(/^@?\s*(50|100|200|400|800|1500)\s*(?:m\s*)?(?:p|pace|rp|race\s*pace)\b/i);if(pace)return{sys:'Race pace',pace:Number(pace[1])};
    const hr=t.match(/^(?:hr|p|pulse|heart\s*rate)?\s*:?\s*(1\d{2})\b/i);if(hr)return{sys:hrZone(`HR ${hr[1]}`)};
    if(/^(?:max|sprint|all[\s-]?out|race\s+speed)\b/i.test(t))return{sys:'max'};
    const z=systemFromBase(t,{raw:t,text:t});return z&&!['Unclassified','Development'].includes(z)?{sys:z}:null;}
  function buildTop(item,ctx){if(!/\bbuild(?:s|ing)?\b/i.test(anpText(item)))return null;const tg=buildTarget(item);
    if(!tg&&(explicitOnly(item)||item?.zone))return null;
    // 21 Dec 2026 (Andy: yes, kick builds top out at max speed): a kick build with no target ends flat out, whatever its distance.
    let top=tg&&tg.sys!=='max'?tg.sys:(!tg&&componentFrom(item)==='Kick'?'Speed / Max':hardZone(item,ctx));
    if(top==='Race pace')return[LADDER[0],'Threshold',{sys:'Race pace',pace:tg?.pace||paceOf(item)}];
    const ti=LADDER.indexOf(top);if(ti<1)return null;return[LADDER[0],LADDER[Math.max(1,Math.floor(ti/2))],top];}
  function addWork(out,sys,stroke,metres,item,ctx){if(sys==='Development'||buildTarget(item)){const b=buildTop(item,ctx);if(b){for(const z of b){if(typeof z==='object'){add(out,'Race pace',stroke,metres/3,WEIGHTS['Race pace']);out.racePace[paceKey(z.pace)]+=metres/3;continue;}add(out,z,stroke,metres/3,WEIGHTS[z]??WEIGHTS.Unclassified);}return;}}if(sys!=='Race pace'){add(out,sys,stroke,metres,WEIGHTS[sys]??WEIGHTS.Unclassified);return;}const p=paceOf(item),k=paceKey(p);if(Number(p)===400){add(out,'Race pace',stroke,metres/2,WEIGHTS['Race pace']);add(out,'Clearance',stroke,metres/2,WEIGHTS.Clearance);out.racePace[k]+=metres/2;return;}add(out,'Race pace',stroke,metres,WEIGHTS['Race pace']);out.racePace[k]+=metres;}
  function blank(){
    return{
      rawMetres:0,stimulusUnits:0,
      systems:Object.fromEntries(SYSTEMS.map(k=>[k,{metres:0,units:0,pctMetres:0,pctDose:0}])),
      strokes:Object.fromEntries(STROKES.map(k=>[k,{metres:0,units:0,pctMetres:0,pctDose:0}])),
      unclassifiedMetres:0,
      // 30 Nov 2026 (Andy: "we need to be able to see how much distance and percentage of volume is in kick or pull or
      // with fins or etc"): metres by kind of work, and metres done with each piece of equipment.
      components:Object.fromEntries(COMPONENTS.map(k=>[k,{metres:0,pctMetres:0}])),
      equipment:Object.fromEntries(EQUIPMENT.map(k=>[k,{metres:0,pctMetres:0}])),
      // 20 Dec 2026: race-pace metres by the race distance written (@100p, 200 pace ...). 400 pace counts half here and
      // half in Aerobic Power (Clearance) -- Andy: "it's race pace ... but then it's got an aero power component too".
      racePace:Object.fromEntries(RACE_PACE_KEYS.map(k=>[k,0])),
      dryland:{minutes:0,exercises:{}},
      method:'Distance-based dosage · metres × training-intent weighting',
      provisional:true
    };
  }
  function add(out,system,stroke,metres,weight){
    const m=Math.max(0,Number(metres)||0),w=Number.isFinite(Number(weight))?Number(weight):(WEIGHTS[system]??WEIGHTS.Unclassified),u=m*w;
    system=SYSTEMS.includes(system)?system:'Unclassified';stroke=STROKES.includes(stroke)?stroke:'Freestyle';
    out.rawMetres+=m;out.stimulusUnits+=u;out.systems[system].metres+=m;out.systems[system].units+=u;out.strokes[stroke].metres+=m;out.strokes[stroke].units+=u;if(system==='Unclassified')out.unclassifiedMetres+=m;
  }
  function finish(out){
    const rm=out.rawMetres,du=out.stimulusUnits;
    for(const row of Object.values(out.systems)){row.pctMetres=rm?row.metres/rm*100:0;row.pctDose=du?row.units/du*100:0;}
    for(const row of Object.values(out.strokes)){row.pctMetres=rm?row.metres/rm*100:0;row.pctDose=du?row.units/du*100:0;}
    for(const row of [...Object.values(out.components||{}),...Object.values(out.equipment||{})])row.pctMetres=rm?row.metres/rm*100:0;
    delete out._lastActual;out.rawMetres=Math.round(out.rawMetres*100)/100;out.stimulusUnits=Math.round(out.stimulusUnits*100)/100;return out;
  }
  function merge(rows=[]){const out=blank();for(const r of rows){if(!r)continue;out.rawMetres+=Number(r.rawMetres)||0;out.stimulusUnits+=Number(r.stimulusUnits)||0;out.unclassifiedMetres+=Number(r.unclassifiedMetres)||0;for(const k of SYSTEMS){out.systems[k].metres+=Number(r.systems?.[k]?.metres)||0;out.systems[k].units+=Number(r.systems?.[k]?.units)||0;}for(const k of STROKES){out.strokes[k].metres+=Number(r.strokes?.[k]?.metres)||0;out.strokes[k].units+=Number(r.strokes?.[k]?.units)||0;}for(const k of COMPONENTS)out.components[k].metres+=Number(r.components?.[k]?.metres)||0;for(const k of EQUIPMENT)out.equipment[k].metres+=Number(r.equipment?.[k]?.metres)||0;for(const k of RACE_PACE_KEYS)out.racePace[k]+=Number(r.racePace?.[k])||0;addDryland(out.dryland,r.dryland);}return finish(out);}
  function repSystem(item,rep,ctx={}){
    const p=(item?.repPattern||[]).find(x=>Number(x?.rep)===rep)||(item?.repPattern||[])[rep-1];
    // Classify the rep's own zone line only -- passing the whole item let its other cue lines ("#1-3 Dev")
    // win, so a "#4-6 OL" rep dosed as Development (10 Oct 2026, from Andy's methodology examples).
    if(p?.zone)return systemFrom(p.zone,{raw:p.text||p.zone});
    const ri=(item?.repInstructions||[]).find(x=>Number(x?.rep)===rep)||(item?.repInstructions||[])[rep-1];
    if(ri?.raceIntent)return'Race pace';if(ri?.drill||/\bdrill\b/i.test(txt(ri?.label)))return'Skill / Technical';
    // 20 Dec 2026: '6 x 25 #1 Build / #2-6 @100 Pace' -- the build rep is not race pace just because its siblings are.
    if(ri&&(item?.repInstructions||[]).some(x=>x?.raceIntent)){const lab=txt(ri.label).replace(/^#\s*\d+\s*/,'');return systemFrom('',{raw:lab,text:lab,distance:item?.distance,cycleSeconds:item?.cycleSeconds,restSeconds:item?.restSeconds,equipment:item?.equipment},ctx);}
    if(item?.zone)return systemFrom(item.zone,item,ctx);
    // Descending set with no zone written: zone per rep (rule 4 above). A written zone on the set wins.
    const whole=systemFrom('',item,ctx);if(descentOf(item)&&(LADDER.includes(whole))){const z=descentRep(item,rep,ctx);if(z)return z;}
    return whole;
  }
  // For the Board and reports: what zone(s) a set works, and whether the app worked them out (est.) or the coach wrote them.
  function zoneDetail(item,ctx={}){
    if(!item||item.kind!=='set')return null;const reps=Math.max(1,Math.min(MAX_PER_REP,Number(item.reps)||1)),d=descentOf(item);
    const written=!!(item.zone||(item.repPattern||[]).some(p=>p?.zone)||explicitOnly(item));
    const perRep=Array.from({length:d?Math.min(d.to,reps):1},(_,i)=>repSystem(item,i+1,ctx));
    const rr=restRatio(item,ctx);
    return{zones:perRep,descending:!!d&&!written,estimated:!written&&perRep.some(z=>z!=='Development'),restSeconds:rr?Math.round(rr.rest):null,swimSeconds:rr?Math.round(rr.swim):null};
  }
  function explicitOnly(item){const raw=txt([item?.raw,item?.text,...(item?.cues||[])].filter(Boolean).join(' '));return /\b(?:regeneration|regen|development|overload|threshold|clearance|\bCL\b|\bOL\b|\bthr\b|race\s*pace|speed|alactic)\b/i.test(raw)||/\bAT\b/.test(raw)||!!hrZone(raw)||!!(item?.raceIntent&&item.raceIntent.effort!=='max')/* a whole-distance MAX is worked out, not a written zone */;}
  function actualItem(session,item,athlete,state){
    if(!athlete)return item;
    // Volume only: use the Coordinator's target-free prescribedItem() when available. Full prescription()
    // also computes race-pace/T400/pathway targets that dosage never reads, and doing that for every
    // present swimmer x every item synchronously froze Coach Hub on Andy's phone (5 Oct 2026).
    try{if(typeof E.Coordinator?.prescribedItem==='function'){const it=E.Coordinator.prescribedItem(session,item,athlete,state);if(it)return it;}}catch{}
    try{const p=E.Coordinator?.prescription?.(session,item,athlete,state);if(p?.item)return p.item;}catch{}
    try{const a=E.Modification?.adaptItem?.(item,athlete,state,session);if(a)return a;}catch{}
    return item;
  }
  const MAX_PER_REP=500;
  function addSet(out,session,item,athlete,state,mult=1){const before=out.rawMetres;addSetDose(out,session,item,athlete,state,mult);const m=out.rawMetres-before;if(!(m>0))return;const actual=out._lastActual||item;out._lastActual=null;{const mx=usefulPlan(actual,mixedPlan(actual),{athlete,state,session});if(mx){/* 20 Dec 2026: a mixed set's kick / swim / drill pieces each get their share */const ws=mx.kind==='within'?mx.parts.map(x=>x.metres):mx.parts.map(x=>x.count||1),tw=ws.reduce((a,b)=>a+b,0)||1;mx.parts.forEach((x,i)=>{const k=componentFrom({raw:x.text});out.components[k].metres+=m*ws[i]/tw;});for(const e of equipmentFrom(actual))out.equipment[e].metres+=m;return;}}/* 30 Nov 2026: '16x50 (3 hbs, 1 swim)' is 3/4 kick and 1/4 swim, not all kick */const parts=patternRows(actual),n=parts.reduce((a,x)=>a+Number(x.count),0);const sp=String(actual?.raw||'').match(/(?:\bas\s+|\()(\d{1,3})\s+([A-Za-z#][^/()]*?)\s*\/\s*(\d{1,3})\s*([A-Za-z#][A-Za-z#.\d ]*?)(?=\)|\s+(?:(?:reg|dev|ol|thr|cl|desc|at|e)\b|@)|$)/i),dd=Number(actual?.distance)||0;/* 30 Nov 2026 (Mike: '4 x 50 fr as 25 swim/25 kick'): half kick, half swim */if(!(parts.length>1)&&sp&&dd&&dd%(+sp[1]+ +sp[3])===0){const a=componentFrom({raw:sp[2]}),b=componentFrom({raw:sp[4]});if(a!==b){const tot=+sp[1]+ +sp[3];out.components[a].metres+=m*sp[1]/tot;out.components[b].metres+=m*sp[3]/tot;for(const e of equipmentFrom(actual))out.equipment[e].metres+=m;return;}}if(parts.length>1&&n>0){const kinds=parts.map(x=>componentFrom({raw:x.text}));if(new Set(kinds).size>1){parts.forEach((x,i)=>{out.components[kinds[i]].metres+=m*Number(x.count)/n;});}else out.components[componentFrom(actual)].metres+=m;}else out.components[componentFrom(actual)].metres+=m;for(const e of equipmentFrom(actual))out.equipment[e].metres+=m;}
  // 20 Dec 2026 (Andy: "Mixed sets need to pull two different components for reporting but hold the value/dosage as they
  // are within the set itself"). A set whose reps or parts of a rep are different work is reported as each piece, with the
  // set's own metres shared out -- nothing added or lost. Read from the coach's own words (the canonical session is not
  // changed):
  //   by rep count  -- "3x50 1 build, 1@200pace, 1 max" / "6 x 50" + "1 build / 1 @200 pace / 1 max" (cycles through);
  //   odd / even    -- "8 x 100" + "Odd Threshold / Even Easy";
  //   inside a rep  -- "4 x 100 (50 @200 pace / 50 easy)", "4 x 50 as 25 swim / 25 kick" (parts add up to the rep).
  // A part-line that is only a send-off ("#1 @ 1:00") is a per-rep interval, not different work, so no plan is made.
  function mixedPlan(item){
    if(!item||item.kind!=='set'||(item.repPattern||[]).length||(item.repInstructions||[]).some(x=>x?.raceIntent))return null;
    const reps=Math.max(1,Number(item.reps)||1),dist=Number(item.distance)||0;if(!(dist>0))return null;
    const head=String(item.raw||item.text||'').replace(/^\s*\d+\s*[x×]\s*\d+(?:\.\d+)?\s*/i,'').replace(/^\d+(?:\.\d+)?\s*[x×]\s*\d+(?:\.\d+)?\s*/i,'');
    const pats=(item.pattern||[]).filter(x=>x?.text&&Number(x.count)>0).map(x=>`${x.count} ${x.text}`);
    const sources=[head,...(item.cues||[]),...pats].map(txt).filter(Boolean);
    const noComma=src=>{const i=src.search(/\b\d{1,2}\s+[A-Za-z@#]/);if(i<0)return null;const out=src.slice(0,i)+src.slice(i).replace(/\s+(?=\d{1,2}\s+[A-Za-z@#])/g,' / ');return out!==src?out:null;};
    const inh=src=>src===head||src===noComma(head)?'':txt(item.raw||item.text||'');/* pieces on lines under the set keep the set's own words ("4 x 25 #1 max" + "1 bands only / 2 fins") */
    for(const src of sources){const oe=src.match(/\bodd(?:s)?\s+([^/;,]+?)\s*[/;,]\s*even(?:s)?\s+([^/;,]+)$/i);if(oe&&reps>1)return{kind:'oddeven',inherit:inh(src),parts:[{text:oe[1]},{text:oe[2]}]};}
    // 20 Dec 2026 (Andy: "fix the no comma parsing"): '6 x 100 Free 3 Dev 3 OL' -- a count starting each piece, no separator
    for(const src of [...sources,...sources.map(noComma).filter(Boolean)]){
      const inner=(src.match(/\(([^)]*)\)/)||[])[1]||src.replace(/^(?:as\s+)/i,'');
      const segs=inner.split(/\s*(?:,|\/|;|\bthen\b)\s*/i).map(x=>x.trim()).filter(Boolean);if(segs.length<2)continue;
      const parts=[];let ok=true;for(let si=0;si<segs.length;si++){/* a stroke word before the first count ('Choice 2 x 15m max; 2 x underwater') and a send-off after the last ('@ 1:00') aren't part of the pieces */let sg=segs[si].replace(/\s*(?:@|\bon\b)\s*\d+[:.]\d+.*$/i,'').trim();if(si===0)sg=sg.replace(/^(?:[A-Za-z#][A-Za-z#1]*\s+){1,2}(?=\d)/,'');const m=sg.match(/^(?:as\s+)?(\d{1,3})\s*(?:x\s*)?(?:m\b\s*)?(.*)$/i);if(!m||!txt(m[2])||/^@\s*\d+[:.]\d/.test(txt(m[2]))){ok=false;break;}parts.push({n:Number(m[1]),text:txt(m[2])});}
      if(!ok||new Set(parts.map(x=>x.text.toLowerCase())).size<2)continue;
      const sum=parts.reduce((a,x)=>a+x.n,0);
      if(sum===dist)return{kind:'within',inherit:inh(src),parts:parts.map(x=>({metres:x.n,text:x.text}))};
      if(sum>1&&sum<=reps&&reps%sum===0)return{kind:'cycle',inherit:inh(src),parts:parts.map(x=>({count:x.n,text:x.text}))};
    }
    return null;
  }
  // 20 Dec 2026: lines numbered 1, 2, 3, 4 under a 4-rep set ("4 x 25 #1 max" / "1 bands only" / "2 fins" / "3 paddles and
  // fins" / "4 swim") name each rep in turn -- they are not "1 rep, then 2 reps, then 3...".
  function patternRows(actual){const pat=(actual?.pattern||[]).filter(x=>x?.text&&Number(x.count)>0),reps=Math.max(1,Number(actual?.reps)||1),sum=pat.reduce((a,x)=>a+Number(x.count),0);
    if(pat.length>1&&pat.every((x,i)=>Number(x.count)===i+1)&&sum!==reps&&reps%pat.length===0)return pat.map(x=>({...x,count:1}));return pat;}
  const parentWords=actual=>txt(actual?.raw||actual?.text||'');
  // A plan is only worth using when its pieces really are different work -- '4 x 75 IM (25 fly / 25 bk / 25 br) Desc 1-4' is
  // a stroke breakdown, and the set (with its descend) is read whole.
  function usefulPlan(actual,mix,ctx){if(!mix)return null;const d=Number(actual?.distance)||0,sig=new Set(mix.parts.map(p=>{const sub=pieceOf(actual,p.text,mix.kind==='within'?p.metres:d,mix.kind==='within',mix.inherit);let sys='';try{sys=repSystem(sub,1,ctx);}catch{}return`${sys}|${componentFrom({raw:p.text})}|${buildTop(sub,ctx)?'build':''}`;}));return sig.size>1?mix:null;}
  // one piece of a mixed set, classified on its own words -- it doesn't inherit the whole line's race-pace intent
  function pieceOf(actual,text,distance,continuous=false,inherit=''){const t=txt(text);return{kind:'set',raw:`${distance} ${t}`,text:t,cues:inherit?[inherit]:[],pattern:[],reps:1,distance,continuous,cycleSeconds:continuous?undefined:actual?.cycleSeconds,restSeconds:continuous?undefined:actual?.restSeconds,equipment:actual?.equipment,stroke:actual?.stroke,zone:'',raceIntent:null,repInstructions:[],repPattern:[]};}
  function addSetDose(out,session,item,athlete,state,mult=1){
    const actual=out._lastActual=actualItem(session,item,athlete,state),rawReps=Number(actual?.reps),reps=Math.max(1,Number.isFinite(rawReps)?rawReps:1),dist=Math.max(0,Number(actual?.distance)||0),stroke=ownStroke(session,item,actual,athlete);
    // Bounded: per-rep classification only for a real swimmable rep count. A non-finite or absurd rep count
    // (bad data) is dosed once at the item level instead of looping without limit on the main thread.
    if(!Number.isFinite(rawReps)||reps>MAX_PER_REP){const sys=repSystem(actual,1,{athlete,state,session}),weight=WEIGHTS[sys]??WEIGHTS.Unclassified;addWork(out,sys,stroke,dist*mult*(Number.isFinite(rawReps)?reps:1),actual,{athlete,state,session});out.repCountWarnings=(out.repCountWarnings||0)+1;return;}
    const part=partialMax(actual,dist);
    // 1 Dec 2026 (Andy: "why's this session off brief" -- Aerobic + Anaerobic Capacity, pre-set "20x50 #1" with
    // "1 15-20 max / 1 drill / 1 mid 20 max / 1 drill / 1 last 15-20 max" under it, dosed all Development). A rep pattern
    // written under the set is what each rep is: each rep is dosed as its own part (max metres of a max part as speed,
    // drill as skill), cycling through the pattern.
    const pat=patternRows(actual),cyc=pat.reduce((a,x)=>a+Number(x.count),0);
    if(pat.length>1&&cyc>0&&!(actual?.repPattern||[]).length){const order=pat.flatMap(x=>Array(Number(x.count)).fill(x.text));
      for(let rep=1;rep<=reps;rep++){const t=String(order[(rep-1)%cyc]),sub=pieceOf(actual,t,dist,false,parentWords(actual)),sys=repSystem(sub,1,{athlete,state,session}),pm=partialMax(sub,dist),weight=WEIGHTS[sys]??WEIGHTS.Unclassified;
        if(pm&&SPEED_SYSTEMS.includes(sys)){add(out,sys,stroke,pm.max*mult,weight);add(out,pm.rest,stroke,(dist-pm.max)*mult,WEIGHTS[pm.rest]??WEIGHTS.Unclassified);continue;}
        addWork(out,sys,stroke,dist*mult,sub,{athlete,state,session});}
      return;}
    const mix=usefulPlan(actual,mixedPlan(actual),{athlete,state,session});
    if(mix){const ctx0={athlete,state,session},piece=(t,d,cont=false)=>{const sub=pieceOf(actual,t,d,cont,mix.inherit),sys=repSystem(sub,1,ctx0),pm=partialMax(sub,d);if(pm&&SPEED_SYSTEMS.includes(sys)){const sk=speedKind(sub);add(out,sk,stroke,pm.max*mult,WEIGHTS[sk]);add(out,pm.rest,stroke,(d-pm.max)*mult,WEIGHTS[pm.rest]??WEIGHTS.Unclassified);return;}addWork(out,sys,stroke,d*mult,sub,ctx0);};
      if(mix.kind==='within'){for(let rep=1;rep<=reps;rep++)for(const p of mix.parts)piece(p.text,p.metres,true);return;}
      const order=mix.kind==='oddeven'?[mix.parts[0].text,mix.parts[1].text]:mix.parts.flatMap(x=>Array(x.count).fill(x.text));
      for(let rep=1;rep<=reps;rep++)piece(order[(rep-1)%order.length],dist);return;}
    for(let rep=1;rep<=reps;rep++){const sys=repSystem(actual,rep,{athlete,state,session}),weight=WEIGHTS[sys]??WEIGHTS.Unclassified;
      /* 15 Dec 2026 (Andy's "50 15 max - 35 easy" dosed all Regeneration because of 'easy'): a written max part is speed even when the rest of the rep is easy or steady */
      if(part&&[...SPEED_SYSTEMS,'Regeneration','Development'].includes(sys)){const sk=speedKind(actual);add(out,sk,stroke,part.max*mult,WEIGHTS[sk]);add(out,part.rest,stroke,(dist-part.max)*mult,WEIGHTS[part.rest]??WEIGHTS.Unclassified);continue;}
      /* 1 Jan 2027: '#1-2 @200 Pace / #3-4 @100 Pace' -- each rep's metres go to its own race distance (all four went to @200) */
      const own=sys==='Race pace'&&((actual?.repInstructions||[]).find(x=>Number(x?.rep)===rep)||{}).raceIntent;
      addWork(out,sys,stroke,dist*mult,own&&Number(own.distance)>0?{...actual,raceIntent:own}:actual,{athlete,state,session});}
  }
  // 19 Oct 2026 (Andy: "session analysis is putting too much weight on sprint components of kick set"): "2 x 25 Kick
  // / 15m MAX" dosed all 25m as Speed / Max. Only the max part is speed work; the rest of the rep is the easy/kick
  // work around it (dosed as what the line is without the MAX words -- usually Development, Regeneration if easy).
  function partialMax(item,dist){const t=[item?.raw,item?.text,...(item?.cues||[])].filter(Boolean).join(' ');const m=t.match(/(?<!#\s*)(?<![\d.])\b(\d{1,3})\s*m?\s+max\b/i);/* 27 Oct 2026: '4 x 25 #1 MAX' was dosed as a 1m MAX */const n=Number(m?.[1]);if(!m||!(n>0)||!(n<dist))return null;
    const stripped=t.replace(/(?<!#\s*)(?<![\d.])\b\d{1,3}\s*m?\s+max\b/ig,' ').replace(/\b(?:sprint|max(?:imal)?|speed)\b/ig,' ');let rest=systemFrom('',{raw:stripped,text:stripped,cues:[]});if(!rest||SPEED_SYSTEMS.includes(rest)||rest==='Unclassified')rest=/\beasy\b/i.test(stripped)?'Regeneration':'Development';/* 24 Oct 2026: '800 fins (every 4th 25 max ...)' = one 25 MAX in every 100, so 8 x 25 = 200m speed, not a single 25 */const every=t.match(/\bevery\s+(\d+)(?:st|nd|rd|th)\s+(\d{1,3})\s*m?\s+max\b/i);if(every){const k=Number(every[1]),seg=Number(every[2]);if(k>0&&seg>0&&seg<dist){const count=Math.floor(dist/(k*seg));if(count>0)return{max:count*seg,rest};}}return{max:n,rest};}
  // 20 Dec 2026 (Andy: "I'd like dry land stuff to show in the reporting somewhere, because it does show that it's happening").
  // Dryland written in a session ("15 burpees", "10 push ups", "1 LAP SL Lunges", "20 mins") is kept by exercise -- reps (or
  // laps) and land minutes -- beside the swimming, never as swim metres.
  const DRY_RE=/\b(?:burpees?|push[\s-]*ups?|press[\s-]*ups?|pull[\s-]*ups?|chin[\s-]*ups?|sit[\s-]*ups?|crunch(?:es)?|squats?|lunges?|planks?|jumps?|star[\s-]*jumps?|mountain[\s-]*climbers?|bridges?|dead[\s-]*bugs?|superman|med(?:icine)?[\s-]*ball|skipping|stretch(?:es|ing)?|band\s+work|theraband|core)\b/i;
  function drylandLine(raw){const t=txt(raw);if(!t||/\b(?:swim|kick|pull\s+buoy|drill|scull|free|back|breast|fly|im)\b/i.test(t.replace(DRY_RE,' ')))return null;
    const mins=t.match(/^(\d{1,3})\s*(?:mins?|minutes)\b\s*(.*)$/i);if(mins&&!/\d/.test(mins[2]))return{minutes:Number(mins[1]),label:txt(mins[2])};
    if(!DRY_RE.test(t))return null;const m=t.match(/^(\d{1,3})\s*(?:[x×]\s*(\d{1,3})\s*)?(laps?\s+|sec(?:ond)?s?\s+|s\s+)?(.+)$/i);if(!m)return null;/* '3x10 streamline jumps' = 3 sets of 10 */const sets=m[2]?Number(m[1]):1,per=m[2]?Number(m[2]):Number(m[1]);m[1]=String(sets*per);m.splice(2,1);/* a cue like 'engage your core' has no count: not an exercise */
    const name=txt(m[3]).toLowerCase().replace(/stream\s+line/g,'streamline').replace(/\bsl\b/g,'streamline').replace(/push[\s-]*ups?/,'push ups').replace(/sit[\s-]*ups?/,'sit ups');const unit=/^lap/i.test(m[2]||'')?'laps':/^s/i.test(m[2]||'')?'sec':'reps';return{name,reps:Number(m[1]),unit};}
  function addDryland(into,from){if(!from)return;into.minutes+=Number(from.minutes)||0;for(const[k,v]of Object.entries(from.exercises||{})){const cur=into.exercises[k]||(into.exercises[k]={name:v.name,unit:v.unit,reps:0,times:0});cur.reps+=Number(v.reps)||0;cur.times+=Number(v.times)||0;}}
  function sessionDryland(session){const out={minutes:0,exercises:{}};const look=(items)=>{for(const x of items||[]){if(x?.kind==='group'){look(x.items);continue;}/* a dryland line written right after a swim is kept as that set's cue */const lines=x?.kind==='set'?[...(x.cues||[]),...(x.pattern||[]).map(p=>`${p.count} ${p.text}`)]:[x?.raw||x?.text||''];for(const line of lines){const d=drylandLine(line);if(!d)continue;if(d.minutes){out.minutes+=d.minutes;continue;}const k=`${d.name}|${d.unit}`,cur=out.exercises[k]||(out.exercises[k]={name:d.name,unit:d.unit,reps:0,times:0});cur.reps+=d.reps;cur.times+=1;}}};for(const b of session?.blocks||[])look(b.items);return out;}
  function drylandText(dry){if(!dry)return'';const parts=[];if(Number(dry.minutes)>0)parts.push(`${Math.round(dry.minutes)} min on land`);for(const v of Object.values(dry.exercises||{}))parts.push(`${v.reps} ${v.unit==='laps'?(v.reps===1?'lap ':'laps '):v.unit==='sec'?'s ':''}${v.name}`);return parts.join(' · ');}
  function walk(out,session,node,athlete,state,mult=1){
    if(!node)return;if(node.kind==='set'){addSet(out,session,node,athlete,state,mult);return;}if(node.kind==='group'){let rounds=Math.max(1,Number(node.rounds)||1);if(athlete&&E.Modification?.adaptGroup){try{const g=E.Modification.adaptGroup(node,athlete,state,session);if(Number(g?.rounds)>0)rounds=Number(g.rounds);}catch{}}for(const x of node.items||[])walk(out,session,x,athlete,state,mult*rounds);}
  }
  function deliveredProjection(session){
    if(!session)return null;if(!session.finish)return session;
    if(session.finish.throughItemId&&typeof S.prefixThroughItem==='function'){
      try{const p=S.prefixThroughItem(session,session.finish.throughItemId,{roundByGroup:session.finish.roundByGroup||{}});if(p?.found)return{...clone(session),blocks:clone(p.blocks||[])};}catch{}
    }
    if(session.finish.throughBlockId){const i=(session.blocks||[]).findIndex(b=>b.id===session.finish.throughBlockId);if(i>=0)return{...clone(session),blocks:clone(session.blocks.slice(0,i+1))};}
    return session;
  }
  // Memo (5 Oct 2026): Hub's dosage card, Reports (per swimmer x every finished session in the window, run
  // twice per paint) and the athlete page all recompute the same per-swimmer session doses. Keyed by storage
  // revision -- every edit to a session, Roll, roster or profile saves and bumps it -- plus the session's own
  // source hash/finish marker, so a changed session can never reuse a stale dose. Results are read-only to
  // every caller (merge() builds new objects). See tests/dosage-volume-without-targets-20261005.cjs.
  const doseMemo={rev:null,map:new Map()};
  function sessionDose(session,state=M.state,{athlete=null,delivered=true}={}){
    const rev=state?.settings?.storageRevision;
    if(rev===undefined||rev===null||!session?.id)return computeSessionDose(session,state,{athlete,delivered});
    if(doseMemo.rev!==rev||doseMemo.state!==state){doseMemo.rev=rev;doseMemo.state=state;doseMemo.map.clear();}
    const k=`${session.id}|${session.currentSource?.hash||''}|${session.updatedAt||''}|${session.finish?(session.finish.throughItemId||session.finish.throughBlockId||'f'):''}|${athlete?.id||''}|${delivered?1:0}`;
    let hit=doseMemo.map.get(k);if(!hit){hit=computeSessionDose(session,state,{athlete,delivered});if(doseMemo.map.size>5000)doseMemo.map.clear();doseMemo.map.set(k,hit);}return hit;
  }
  function computeSessionDose(session,state=M.state,{athlete=null,delivered=true}={}){
    const src=delivered?deliveredProjection(session):session,out=blank();if(!src)return finish(out);for(const b of src.blocks||[])for(const n of b.items||[])walk(out,src,n,athlete,state,1);out.dryland=sessionDryland(src);out.sessionId=session?.id||'';out.athleteId=athlete?.id||'';out.delivery=delivered&&session?.finish?'delivered':'prescribed';out.actualDistance=Number(session?.finish?.actualDistance)||null;return finish(out);
  }
  function attendanceStatus(sessionId,athleteId,state=M.state){return(state?.attendance||[]).find(x=>String(x.session_id||x.sessionId)===String(sessionId)&&String(x.athlete_id||x.athleteId)===String(athleteId))?.status||'';}
  function isHere(status){return /^(?:present|here|modified|late|partial)$/i.test(txt(status));}
  function athletesForSession(session,state=M.state){
    const rows=(state?.athletes||[]).filter(a=>a.active!==false),marked=rows.filter(a=>isHere(attendanceStatus(session?.id,a.id,state)));if(marked.length)return marked;return[];
  }
  function scopeSummary(session,state=M.state,{delivered=true}={}){
    const athletes=athletesForSession(session,state),individual=athletes.map(a=>({athleteId:a.id,name:a.full_name||'',squad:a.squad||'',status:attendanceStatus(session.id,a.id,state),dose:sessionDose(session,state,{athlete:a,delivered})}));
    const squads={};for(const r of individual)(squads[r.squad||'Unassigned']??=[]).push(r);
    const squad=Object.fromEntries(Object.entries(squads).map(([k,v])=>[k,{swimmers:v.length,dose:merge(v.map(x=>x.dose))}]));
    return{sessionId:session?.id||'',delivery:delivered&&session?.finish?'delivered':'prescribed',session:sessionDose(session,state,{delivered}),individual,squad,team:{swimmers:individual.length,dose:merge(individual.map(x=>x.dose))}};
  }
  function sessionDate(s){const d=s?.finish?.finishedAt||s?.identity?.date||s?.updatedAt||'';const n=Date.parse(d);return Number.isFinite(n)?n:0;}
  function relevant(session,athlete,state){const st=attendanceStatus(session.id,athlete.id,state);if(st)return isHere(st);return false;}
  function athleteWindow(athlete,state=M.state,days=7){
    const cut=days?nowDate().getTime()-Number(days)*86400000:0,rows=[];for(const s of Object.values(state?.canonicalSessions||{})){const finished=!!s?.finish||/finished|complete/i.test(txt(s?.status));const t=sessionDate(s);if(cut&&t&&t<cut)continue;if(!relevant(s,athlete,state))continue;/* 7 Dec 2026: Roll taken = delivered (training-history-core.js sessionDelivered) */if(!finished&&!(t&&t<=nowDate().getTime()))continue;rows.push(sessionDose(s,state,{athlete,delivered:true}));}const dose=merge(rows);dose.sessions=rows.length;dose.days=Number(days)||0;dose.athleteId=athlete?.id||'';return dose;
  }
  function top(map={},field='pctDose',n=4){return Object.entries(map).filter(([,v])=>Number(v?.[field])>0).sort((a,b)=>Number(b[1][field])-Number(a[1][field])).slice(0,n).map(([label,v])=>({label,...v}));}
  // 19 Oct 2026 (Andy: "it shows volumes of regeneration development overload threshold clearance but there's nothing
  // to do with the anaerobic side showing up ... We need to probably categorize that and actually display it again, tie
  // back to Clive Rushton's ethos"). The grouping every report shows, in Andy's own reading of Rushton (verbatim, 4 Oct,
  // see session-methodology.js): "anaerobic capacity is atp, top end speed, assisted and resisted ... anaerobic power is
  // race pace work, lactate tolerance etc with clearance fitting into the top of aerobic power ... Ac, ap, anp, anc in
  // the progression." The systems themselves are unchanged (systemFrom stays the one classifier); this only names and
  // groups them, and the Anaerobic group is always shown -- 0m is information ("none this week"), not something to hide.
  const esc=v=>U.escape?U.escape(String(v??'')):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // 25 Nov 2026 (Andy, verbatim: "aerobic capacity is the zone that includes regeneration & development, aerobic power is
  // overload, threshold and clearance, anaerobic power is high intensity anaerobic work such as race pace sets and
  // anaerobic cap is top end speed"): four zones in his progression (AC, AP, AnP, AnC) plus Skills; each set word he
  // writes (Regen, Dev, Overload, Thr, Clearance) sits inside its zone. The four zones always show -- 0m is information.
  const RUSHTON=Object.freeze([
    {group:'Aerobic Capacity',note:'regeneration · development',always:true,systems:[
      {system:'Regeneration',label:'Regeneration',note:'recovery · under 140 bpm'},
      {system:'Development',label:'Development',note:'aerobic base'}]},
    {group:'Aerobic Power',note:'overload · threshold · clearance',always:true,systems:[
      {system:'Overload',label:'Overload',note:'~150 bpm'},
      {system:'Threshold',label:'Threshold',note:'160–165 bpm'},
      {system:'Clearance',label:'Clearance',note:'165–185 bpm'}]},
    // 20 Dec 2026: Anaerobic Power and Anaerobic Capacity each split into their parts (see anpKind / speedKind).
    {group:'Anaerobic Power',note:'race pace · lactate tolerance · lactate production',always:true,systems:[
      {system:'Race pace',label:'Race pace',note:'specific pace · by race distance'},
      {system:'Lactate tolerance',label:'Lactate tolerance',note:'hard on short rest · acid builds'},
      {system:'Lactate production',label:'Lactate production',note:'all-out on long rest · peak lactate'}]},
    {group:'Anaerobic Capacity',note:'top-end speed · ATP-PC · max bursts · resisted · assisted',always:true,systems:[
      {system:'Speed / Max',label:'Max bursts',note:'sharpeners · 12.5s · 15m max'},
      {system:'Resisted speed',label:'Resisted speed',note:'parachute · cords · drag'},
      {system:'Assisted speed',label:'Assisted speed',note:'fins · assisted cords'}]},
    {group:'Skills',note:'drill · technique',systems:[{system:'Skill / Technical',label:'Skills',note:'drill · technique'}]}]);
  const coachLabel=sys=>{for(const g of RUSHTON)if(g.systems.some(r=>r.system===sys))return g.group;return sys;};
  const groupOf=sys=>{for(const g of RUSHTON)if(g.systems.some(r=>r.system===sys))return g.group;return'';};
  // metres by system ({system: metres} or a dose's {system:{metres}}) -> the grouped rows; aerobic rows with no metres
  // are left out, anaerobic rows always stay.
  function rushton(map){const m=k=>{const v=map?.[k];return Math.max(0,Number(typeof v==='object'&&v?v.metres:v)||0);};
    const all=RUSHTON.reduce((n,g)=>n+g.systems.reduce((a,r)=>a+m(r.system),0),0);
    return RUSHTON.map(g=>{const rows0=g.systems.map(r=>({...r,metres:m(r.system),pct:all?m(r.system)/all*100:0}));const total=rows0.reduce((a,r)=>a+r.metres,0);/* 20 Dec 2026 (Andy): each part as a share of all the work AND of its own zone */const rows=rows0.map(r=>({...r,pctGroup:total?r.metres/total*100:0}));
      return{group:g.group,note:g.note,always:!!g.always,total,pct:all?total/all*100:0,rows:g.systems.length>1?rows.filter(r=>r.metres>0):rows};}).filter(g=>g.always||g.total>0);}
  function rushtonHtml(map,{empty='No classified training yet.',racePace=null,dryland=null}={}){const dryLine=drylandText(dryland),dryHtml=dryLine?`<div class="rushton-group rushton-dryland" data-rushton-dryland><div class="rushton-head"><b>Dryland</b><span>${esc(dryLine)}</span></div></div>`:'';const groups=rushton(map);const rpLine=racePace?RACE_PACE_KEYS.filter(k=>Number(racePace[k])>0).map(k=>`${k==='Not stated'||k==='800+'?k:`@${k}`} ${Math.round(racePace[k]).toLocaleString()}m`).join(' · '):'';if(!groups.some(g=>g.total>0))return`<p class="muted">${esc(empty)}</p>${dryHtml}`;
    const n=v=>Math.round(v).toLocaleString(),p=v=>v>0&&v<0.5?'<1%':`${Math.round(v)}%`;
    return`<div class="rushton" data-rushton>${groups.map(g=>`<div class="rushton-group rushton-${g.group.toLowerCase().replace(/[^a-z]+/g,'-')}"><div class="rushton-head"><b>${esc(g.group)}</b><span>${g.total?`${p(g.pct)} · ${n(g.total)}m`:'none'}</span></div>${g.rows.map(r=>`<div class="rushton-row${r.metres?'':' none'}" data-rushton-system="${esc(r.system)}"><span>${esc(r.label)}<small>${esc(r.note)}</small></span><i style="width:${Math.max(r.metres?2:0,Math.round(r.pct))}%"></i><b>${r.metres?`${n(r.metres)}m · ${p(r.pct)} of total${g.rows.length>1?` · ${p(r.pctGroup)} of zone`:''}`:'none'}</b></div>${r.system==='Race pace'&&r.metres&&rpLine?`<div class="rushton-row rushton-pace" data-rushton-pace><span><small>${esc(rpLine)}${Number(racePace?.['400'])>0?' · 400 pace counts half here, half in Aerobic Power':''}</small></span></div>`:''}`).join('')}</div>`).join('')}${dryHtml}</div>`;}
  // one set line (no swimmer) -> {system: metres}, the same per-rep / partial-MAX split the reports use. Used by the
  // swimmer training history and Session detail so every screen classifies work the same way.
  function itemRacePace(item){if(!item||item.kind!=='set')return{};const out=blank();addSet(out,null,item,null,M.state,1);const r={};for(const[k,v]of Object.entries(out.racePace))if(v>0)r[k]=v;return r;}
  function itemSplit(item){if(!item||item.kind!=='set')return{};const out=blank();addSet(out,null,item,null,M.state,1);const r={};for(const[k,v]of Object.entries(out.systems))if(v.metres>0&&k!=='Unclassified')r[k]=v.metres;return r;}
  // The brief check and other system-level comparisons ask "is this Anaerobic Power / Anaerobic Capacity work" -- fold the
  // parts back into Race pace / Speed / Max for those questions.
  const FOLD={'Lactate tolerance':'Race pace','Lactate production':'Race pace','Resisted speed':'Speed / Max','Assisted speed':'Speed / Max'};
  function foldSystems(systems={}){const out={};for(const[k,v]of Object.entries(systems||{})){const to=FOLD[k]||k,cur=out[to]||(out[to]={metres:0,units:0,pctMetres:0,pctDose:0});if(typeof v==='object'&&v){for(const f of['metres','units','pctMetres','pctDose'])cur[f]+=Number(v[f])||0;}else cur.metres+=Number(v)||0;}return out;}
  const foldName=sys=>FOLD[sys]||sys;
  D.ANP_SYSTEMS=ANP_SYSTEMS;D.SPEED_SYSTEMS=SPEED_SYSTEMS;D.foldSystems=foldSystems;D.foldName=foldName;D.RACE_PACE_KEYS=RACE_PACE_KEYS;D.anpKind=anpKind;D.speedKind=speedKind;D.paceOf=paceOf;
  // 20 Dec 2026 (Andy: "I want detailed reporting to show everywhere there's reporting"): one shape every report can carry
  // and render -- each zone with its parts, every part as metres, share of all the work and share of its own zone, and race
  // pace by race distance. Plain data, so it can be published to the swimmer app and printed.
  function rushtonDetail(map,racePace=null){const rp=racePace?RACE_PACE_KEYS.filter(k=>Number(racePace[k])>0).map(k=>({distance:k,metres:Math.round(Number(racePace[k]))})):[];
    return rushton(map).filter(g=>g.total>0||g.always).map(g=>({group:g.group,metres:Math.round(g.total),pct:Math.round(g.pct),parts:g.rows.filter(r=>r.metres>0).map(r=>({system:r.system,label:r.label,metres:Math.round(r.metres),pct:Math.round(r.pct),pctGroup:Math.round(r.pctGroup),...(r.system==='Race pace'&&rp.length?{racePace:rp}:{})}))}));}
  // "Race pace 400m · 10% of total · 67% of Anaerobic Power (@200 400m)" -- the same words on every surface
  function partText(part,group){const rp=(part.racePace||[]).map(x=>`${/^\d/.test(x.distance)?'@':''}${x.distance} ${x.metres.toLocaleString()}m`).join(' · ');return`${part.label} ${part.metres.toLocaleString()}m · ${part.pct}% of total${group?` · ${part.pctGroup}% of ${group}`:''}${rp?` (${rp})`:''}`;}
  D.rushtonDetail=rushtonDetail;D.sessionDryland=sessionDryland;D.drylandText=drylandText;D.drylandLine=drylandLine;D.partText=partText;D.itemRacePace=itemRacePace;
  D.ownStroke=ownStroke;D.RUSHTON=RUSHTON;D.coachLabel=coachLabel;D.groupOf=groupOf;D.rushton=rushton;D.rushtonHtml=rushtonHtml;D.itemSplit=itemSplit;
  D.WEIGHTS=WEIGHTS;D.SYSTEMS=SYSTEMS;D.STROKES=STROKES;D.systemFrom=systemFrom;D.zoneDetail=zoneDetail;D.repSystem=repSystem;D.strokeFrom=strokeFrom;D.COMPONENTS=COMPONENTS;D.componentFrom=componentFrom;D.EQUIPMENT=EQUIPMENT;D.equipmentFrom=equipmentFrom;D.deliveredProjection=deliveredProjection;D.session=sessionDose;D.scopeSummary=scopeSummary;D.athleteWindow=athleteWindow;D.merge=merge;D.top=top;
  if(M.reportingEngine?.registerProvider){
    M.reportingEngine.registerProvider('dosage',({athlete,state,days})=>athleteWindow(athlete,state,days),{
      metric:{id:'dosage',label:'Energy systems and strokes',source:'Dosage + delivered session truth'},
      fields:[
        {id:'stimulus_units',label:'Weighted stimulus units',source:'Dosage'},
        {id:'energy_system_mix',label:'Energy systems',source:'Dosage'},
        {id:'stroke_dose',label:'Stroke mix',source:'Dosage + Stroke Balance'}
      ]
    });
  }
})(globalThis);
