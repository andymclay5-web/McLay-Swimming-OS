'use strict';
(function(g){
  const M=g.MSOS4;if(!M?.session||!M?.util)return;
  const U=M.util,S=M.session,E=g.MSOSEngines||{};
  const D=M.dosageEngine={build:'v4-dosage-20261105-work-rest'};
  const WEIGHTS=Object.freeze({
    'Regeneration':0.25,
    'Development':0.45,
    'Overload':0.70,
    'Threshold':0.85,
    'Clearance':1.00,
    'Race pace':1.00,
    'Speed / Max':1.10,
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
  const EFFORT=/\b(?:max(?:imal|imum)?|sprint|fast|hard|strong|all[\s-]?out|best\s+average|desc(?:end(?:ing)?)?)\b/i;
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
    const dist=Number(item?.distance)||0,rr=restRatio(item,ctx),long=rr?rr.ratio>=0.5:null;
    if(dist>=400)return'Threshold';
    if(dist>=200)return long?'Clearance':'Threshold';
    if(dist>50)return'Clearance';
    return long===false?'Clearance':'Speed / Max';
  }
  function descentOf(item){const d=item?.descent;const to=Number(d?.to);return to>=2&&to<=12?{from:Number(d.from)||1,to}:null;}
  function descentRep(item,rep,ctx){
    const d=descentOf(item);if(!d)return null;const pos=((Math.max(1,rep)-1)%d.to)+1,top=Math.max(0,LADDER.indexOf(hardZone(item,ctx)));
    return LADDER[Math.round(top*(pos-1)/(d.to-1))];
  }
  function systemFrom(value,item={},ctx={}){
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
    if(eitherZone(/\b(?:regeneration|regen|\breg\b|easy|recovery|loosen|warm.?down|cool.?down)\b/i))return'Regeneration';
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
    if(item?.raceIntent||shorthand||either(/\b(?:race\s*pace|\bRP\s*\d|\d+\s*pace)\b/i))return'Race pace';
    /* 28 Nov 2026 (Andy: "so sharpeners will be logged as top end speed too") -- bursts of 4-6 max strokes */if(either(/\b(?:speed|alactic|neural|sharpeners?)\b/i))return'Speed / Max';
    // A part-rep max ("15m MAX", "4 x 25 Fins 15m Underwater MAX") is alactic work whatever the rest (partialMax splits it).
    const effortText=raw.replace(restWords,' ');
    if(/(?<!#\s*)\b\d{1,3}\s*m?\s+(?:underwater\s+)?max\b/i.test(effortText))return'Speed / Max';
    if((EFFORT.test(effortText)||descentOf(item))&&!hrZone(raw)/* a written HR figure wins (checked below) */){const hard=/\b(?:max(?:imal|imum)?|sprint|all[\s-]?out)\b/i.test(effortText);
      const skill=/\b(?:drill|scull|skill|techni|start|turn|finish|underwater|breakout)\b/i.test(effortText);
      // Max on skill work (starts, turns, finishes, drill lines) is speed work as before -- work:rest only reads swims.
      if(hard&&skill)return'Speed / Max';if(!skill){if(Number(item?.distance)>0)return hardZone(item,ctx);if(hard)return'Speed / Max';}}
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
    if(/\b(?:starts?|dives?|turns?|breakouts?|skills?)\b/i.test(head))return'Skills';
    return'Swim';
  }
  const EQUIPMENT=Object.freeze(['Fins','Paddles','Snorkel','Bands','Parachute','Cords']);
  function equipmentFrom(item){const own=(Array.isArray(item?.equipment)?item.equipment:[]).map(x=>txt(x));const t=txt([item?.raw,item?.text].filter(Boolean).join(' '));return EQUIPMENT.filter(e=>own.some(x=>x.toLowerCase()===e.toLowerCase()||(e==='Cords'&&/^tether$/i.test(x)))||new RegExp(`\\b${e.replace(/s$/,'')}s?\\b`,'i').test(t)||(e==='Cords'&&/\btether\b/i.test(t)));}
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
  function merge(rows=[]){const out=blank();for(const r of rows){if(!r)continue;out.rawMetres+=Number(r.rawMetres)||0;out.stimulusUnits+=Number(r.stimulusUnits)||0;out.unclassifiedMetres+=Number(r.unclassifiedMetres)||0;for(const k of SYSTEMS){out.systems[k].metres+=Number(r.systems?.[k]?.metres)||0;out.systems[k].units+=Number(r.systems?.[k]?.units)||0;}for(const k of STROKES){out.strokes[k].metres+=Number(r.strokes?.[k]?.metres)||0;out.strokes[k].units+=Number(r.strokes?.[k]?.units)||0;}for(const k of COMPONENTS)out.components[k].metres+=Number(r.components?.[k]?.metres)||0;for(const k of EQUIPMENT)out.equipment[k].metres+=Number(r.equipment?.[k]?.metres)||0;}return finish(out);}
  function repSystem(item,rep,ctx={}){
    const p=(item?.repPattern||[]).find(x=>Number(x?.rep)===rep)||(item?.repPattern||[])[rep-1];
    // Classify the rep's own zone line only -- passing the whole item let its other cue lines ("#1-3 Dev")
    // win, so a "#4-6 OL" rep dosed as Development (10 Oct 2026, from Andy's methodology examples).
    if(p?.zone)return systemFrom(p.zone,{raw:p.text||p.zone});
    const ri=(item?.repInstructions||[]).find(x=>Number(x?.rep)===rep)||(item?.repInstructions||[])[rep-1];
    if(ri?.raceIntent)return'Race pace';if(ri?.drill||/\bdrill\b/i.test(txt(ri?.label)))return'Skill / Technical';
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
  function explicitOnly(item){const raw=txt([item?.raw,item?.text,...(item?.cues||[])].filter(Boolean).join(' '));return /\b(?:regeneration|regen|development|overload|threshold|clearance|\bCL\b|\bOL\b|\bthr\b|race\s*pace|speed|alactic)\b/i.test(raw)||/\bAT\b/.test(raw)||!!hrZone(raw)||!!item?.raceIntent;}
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
  function addSet(out,session,item,athlete,state,mult=1){const before=out.rawMetres;addSetDose(out,session,item,athlete,state,mult);const m=out.rawMetres-before;if(!(m>0))return;const actual=out._lastActual||item;out._lastActual=null;/* 30 Nov 2026: '16x50 (3 hbs, 1 swim)' is 3/4 kick and 1/4 swim, not all kick */const parts=(actual.pattern||[]).filter(x=>x?.text&&Number(x.count)>0),n=parts.reduce((a,x)=>a+Number(x.count),0);const sp=String(actual?.raw||'').match(/(?:\bas\s+|\()(\d{1,3})\s+([A-Za-z#][^/()]*?)\s*\/\s*(\d{1,3})\s*([A-Za-z#][A-Za-z#.\d ]*?)(?=\)|\s+(?:(?:reg|dev|ol|thr|cl|desc|at|e)\b|@)|$)/i),dd=Number(actual?.distance)||0;/* 30 Nov 2026 (Mike: '4 x 50 fr as 25 swim/25 kick'): half kick, half swim */if(!(parts.length>1)&&sp&&dd&&dd%(+sp[1]+ +sp[3])===0){const a=componentFrom({raw:sp[2]}),b=componentFrom({raw:sp[4]});if(a!==b){const tot=+sp[1]+ +sp[3];out.components[a].metres+=m*sp[1]/tot;out.components[b].metres+=m*sp[3]/tot;for(const e of equipmentFrom(actual))out.equipment[e].metres+=m;return;}}if(parts.length>1&&n>0){const kinds=parts.map(x=>componentFrom({raw:x.text}));if(new Set(kinds).size>1){parts.forEach((x,i)=>{out.components[kinds[i]].metres+=m*Number(x.count)/n;});}else out.components[componentFrom(actual)].metres+=m;}else out.components[componentFrom(actual)].metres+=m;for(const e of equipmentFrom(actual))out.equipment[e].metres+=m;}
  function addSetDose(out,session,item,athlete,state,mult=1){
    const actual=out._lastActual=actualItem(session,item,athlete,state),rawReps=Number(actual?.reps),reps=Math.max(1,Number.isFinite(rawReps)?rawReps:1),dist=Math.max(0,Number(actual?.distance)||0),stroke=ownStroke(session,item,actual,athlete);
    // Bounded: per-rep classification only for a real swimmable rep count. A non-finite or absurd rep count
    // (bad data) is dosed once at the item level instead of looping without limit on the main thread.
    if(!Number.isFinite(rawReps)||reps>MAX_PER_REP){const sys=repSystem(actual,1,{athlete,state,session}),weight=WEIGHTS[sys]??WEIGHTS.Unclassified;add(out,sys,stroke,dist*mult*(Number.isFinite(rawReps)?reps:1),weight);out.repCountWarnings=(out.repCountWarnings||0)+1;return;}
    const part=partialMax(actual,dist);
    // 1 Dec 2026 (Andy: "why's this session off brief" -- Aerobic + Anaerobic Capacity, pre-set "20x50 #1" with
    // "1 15-20 max / 1 drill / 1 mid 20 max / 1 drill / 1 last 15-20 max" under it, dosed all Development). A rep pattern
    // written under the set is what each rep is: each rep is dosed as its own part (max metres of a max part as speed,
    // drill as skill), cycling through the pattern.
    const pat=(actual?.pattern||[]).filter(x=>x?.text&&Number(x.count)>0),cyc=pat.reduce((a,x)=>a+Number(x.count),0);
    if(pat.length>1&&cyc>0&&!(actual?.repPattern||[]).length){const order=pat.flatMap(x=>Array(Number(x.count)).fill(x.text));
      for(let rep=1;rep<=reps;rep++){const t=String(order[(rep-1)%cyc]),sub={...actual,raw:`${dist} ${t}`,text:t,cues:[],pattern:[],reps:1},sys=repSystem(sub,1,{athlete,state,session}),pm=partialMax(sub,dist),weight=WEIGHTS[sys]??WEIGHTS.Unclassified;
        if(pm&&sys==='Speed / Max'){add(out,sys,stroke,pm.max*mult,weight);add(out,pm.rest,stroke,(dist-pm.max)*mult,WEIGHTS[pm.rest]??WEIGHTS.Unclassified);continue;}
        add(out,sys,stroke,dist*mult,weight);}
      return;}
    for(let rep=1;rep<=reps;rep++){const sys=repSystem(actual,rep,{athlete,state,session}),weight=WEIGHTS[sys]??WEIGHTS.Unclassified;
      /* 15 Dec 2026 (Andy's "50 15 max - 35 easy" dosed all Regeneration because of 'easy'): a written max part is speed even when the rest of the rep is easy or steady */
      if(part&&['Speed / Max','Regeneration','Development'].includes(sys)){add(out,'Speed / Max',stroke,part.max*mult,WEIGHTS['Speed / Max']);add(out,part.rest,stroke,(dist-part.max)*mult,WEIGHTS[part.rest]??WEIGHTS.Unclassified);continue;}
      add(out,sys,stroke,dist*mult,weight);}
  }
  // 19 Oct 2026 (Andy: "session analysis is putting too much weight on sprint components of kick set"): "2 x 25 Kick
  // / 15m MAX" dosed all 25m as Speed / Max. Only the max part is speed work; the rest of the rep is the easy/kick
  // work around it (dosed as what the line is without the MAX words -- usually Development, Regeneration if easy).
  function partialMax(item,dist){const t=[item?.raw,item?.text,...(item?.cues||[])].filter(Boolean).join(' ');const m=t.match(/(?<!#\s*)\b(\d{1,3})\s*m?\s+max\b/i);/* 27 Oct 2026: '4 x 25 #1 MAX' was dosed as a 1m MAX */const n=Number(m?.[1]);if(!m||!(n>0)||!(n<dist))return null;
    const stripped=t.replace(/(?<!#\s*)\b\d{1,3}\s*m?\s+max\b/ig,' ').replace(/\b(?:sprint|max(?:imal)?|speed)\b/ig,' ');let rest=systemFrom('',{raw:stripped,text:stripped,cues:[]});if(!rest||rest==='Speed / Max'||rest==='Unclassified')rest=/\beasy\b/i.test(stripped)?'Regeneration':'Development';/* 24 Oct 2026: '800 fins (every 4th 25 max ...)' = one 25 MAX in every 100, so 8 x 25 = 200m speed, not a single 25 */const every=t.match(/\bevery\s+(\d+)(?:st|nd|rd|th)\s+(\d{1,3})\s*m?\s+max\b/i);if(every){const k=Number(every[1]),seg=Number(every[2]);if(k>0&&seg>0&&seg<dist){const count=Math.floor(dist/(k*seg));if(count>0)return{max:count*seg,rest};}}return{max:n,rest};}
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
    const src=delivered?deliveredProjection(session):session,out=blank();if(!src)return finish(out);for(const b of src.blocks||[])for(const n of b.items||[])walk(out,src,n,athlete,state,1);out.sessionId=session?.id||'';out.athleteId=athlete?.id||'';out.delivery=delivered&&session?.finish?'delivered':'prescribed';out.actualDistance=Number(session?.finish?.actualDistance)||null;return finish(out);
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
    {group:'Anaerobic Power',note:'race pace · lactate tolerance',always:true,systems:[
      {system:'Race pace',label:'Race pace',note:'race pace · lactate tolerance'}]},
    {group:'Anaerobic Capacity',note:'top-end speed · ATP-PC · assisted / resisted',always:true,systems:[
      {system:'Speed / Max',label:'Top-end speed',note:'ATP-PC · assisted / resisted'}]},
    {group:'Skills',note:'drill · technique',systems:[{system:'Skill / Technical',label:'Skills',note:'drill · technique'}]}]);
  const coachLabel=sys=>{for(const g of RUSHTON)if(g.systems.some(r=>r.system===sys))return g.group;return sys;};
  const groupOf=sys=>{for(const g of RUSHTON)if(g.systems.some(r=>r.system===sys))return g.group;return'';};
  // metres by system ({system: metres} or a dose's {system:{metres}}) -> the grouped rows; aerobic rows with no metres
  // are left out, anaerobic rows always stay.
  function rushton(map){const m=k=>{const v=map?.[k];return Math.max(0,Number(typeof v==='object'&&v?v.metres:v)||0);};
    const all=RUSHTON.reduce((n,g)=>n+g.systems.reduce((a,r)=>a+m(r.system),0),0);
    return RUSHTON.map(g=>{const rows=g.systems.map(r=>({...r,metres:m(r.system),pct:all?m(r.system)/all*100:0}));const total=rows.reduce((a,r)=>a+r.metres,0);
      return{group:g.group,note:g.note,always:!!g.always,total,pct:all?total/all*100:0,rows:g.systems.length>1?rows.filter(r=>r.metres>0):rows};}).filter(g=>g.always||g.total>0);}
  function rushtonHtml(map,{empty='No classified training yet.'}={}){const groups=rushton(map);if(!groups.some(g=>g.total>0))return`<p class="muted">${esc(empty)}</p>`;
    const n=v=>Math.round(v).toLocaleString(),p=v=>`${Math.round(v)}%`;
    return`<div class="rushton" data-rushton>${groups.map(g=>`<div class="rushton-group rushton-${g.group.toLowerCase().replace(/[^a-z]+/g,'-')}"><div class="rushton-head"><b>${esc(g.group)}</b><span>${g.total?`${p(g.pct)} · ${n(g.total)}m`:'none'}</span></div>${g.rows.map(r=>`<div class="rushton-row${r.metres?'':' none'}" data-rushton-system="${esc(r.system)}"><span>${esc(r.label)}<small>${esc(r.note)}</small></span><i style="width:${Math.max(r.metres?2:0,Math.round(r.pct))}%"></i><b>${r.metres?`${p(r.pct)} · ${n(r.metres)}m`:'none'}</b></div>`).join('')}</div>`).join('')}</div>`;}
  // one set line (no swimmer) -> {system: metres}, the same per-rep / partial-MAX split the reports use. Used by the
  // swimmer training history and Session detail so every screen classifies work the same way.
  function itemSplit(item){if(!item||item.kind!=='set')return{};const out=blank();addSet(out,null,item,null,M.state,1);const r={};for(const[k,v]of Object.entries(out.systems))if(v.metres>0&&k!=='Unclassified')r[k]=v.metres;return r;}
  D.RUSHTON=RUSHTON;D.coachLabel=coachLabel;D.groupOf=groupOf;D.rushton=rushton;D.rushtonHtml=rushtonHtml;D.itemSplit=itemSplit;
  D.WEIGHTS=WEIGHTS;D.SYSTEMS=SYSTEMS;D.STROKES=STROKES;D.systemFrom=systemFrom;D.zoneDetail=zoneDetail;D.repSystem=repSystem;D.strokeFrom=strokeFrom;D.COMPONENTS=COMPONENTS;D.componentFrom=componentFrom;D.EQUIPMENT=EQUIPMENT;D.equipmentFrom=equipmentFrom;D.deliveredProjection=deliveredProjection;D.session=sessionDose;D.scopeSummary=scopeSummary;D.athleteWindow=athleteWindow;D.merge=merge;D.top=top;
  if(M.reportingEngine?.registerProvider){
    M.reportingEngine.registerProvider('dosage',({athlete,state,days})=>athleteWindow(athlete,state,days),{
      metric:{id:'dosage',label:'Energy-system / dosage',source:'Dosage + delivered session truth'},
      fields:[
        {id:'stimulus_units',label:'Weighted stimulus units',source:'Dosage'},
        {id:'energy_system_mix',label:'Energy-system stimulus mix',source:'Dosage'},
        {id:'stroke_dose',label:'Weighted stroke focus',source:'Dosage + Stroke Balance'}
      ]
    });
  }
})(globalThis);
