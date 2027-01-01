'use strict';
// 13 Nov 2026 (Andy: "The connection to the races and training needs to be broadened ... if we're doing underwater kick,
// that's specific to a lot of races, needs to show. If we're doing back-end speed work, it needs to show ... dive starts,
// that's helping all of these races. We're doing an endurance set, that's helping your distance races ... the notes that we're
// taking and the captures that we're taking, we can actually pull them back to races." Then: "Keep it broad as a range,
// auto, put things that you see in sessions I have done ... under waters, turns, max kick etc").
//
// One shared list of race elements. Every set (and the cue lines under it), every capture / note, and every race event is
// read against the same list, automatically, from the words Andy actually writes (mined from his 88 cloud sessions,
// 22 Jul - 12 Nov 2026: "15m max", "uw fins", "fob", "dive start", "breakout", "turns", "parachute", "bands only max",
// "MSC", "hypoxic", "clearance", "@100p", "back-end speed", "last 10m max", ...). A race event says how much each element
// matters to it (0-3, by distance / stroke / course). "Training behind this race" = every set the swimmer was at in the
// weeks before, labelled, dosed (sets / efforts / metres) and weighted by what that race needs, plus the captures and notes
// that carry the same labels. Patterns, not proof: the views say so.
(function(g){
  const M=g.MSOS4;if(!M)return;
  const RE=M.raceElements=M.raceElements||{};RE.VERSION='1.9.0-20261117-capture-library';
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const low=v=>text(v).toLowerCase();

  // family, id, label, short chip, matcher
  RE.FAMILIES=[['skills','Race skills'],['speed','Speed'],['race','Race-specific'],['engine','Engine'],['technique','Technique']];
  RE.ELEMENTS=[
    {id:'starts',family:'skills',label:'Starts',chip:'Start',re:/\bdives?\b|dive[- ]?start|\b(?<!push )starts?\b(?! at)|\bblocks?\b|reaction time|\brelay start/},
    {id:'underwater',family:'skills',label:'Underwater kick',chip:'Underwater',re:/under\s*-?\s*waters?\b|\buw\b|under\s*h2o|\bfob\b|fly kick on (?:the )?back|dolphin|kayak kick|streamline (?:kick|uw|build)|kick (?:in )?streamline|max dist(?:ance)? under/},
    {id:'breakout',family:'skills',label:'Breakouts',chip:'Breakout',re:/break\s*-?\s*outs?\b|pull\s*-?\s*outs?\b/},
    {id:'turns',family:'skills',label:'Turns',chip:'Turns',re:/\bturns?\b|off the walls?|through the wall|attack (?:off )?the wall|tight touch|\btransitions?\b|\d+\s*kicks out|start at (?:the )?flags|into (?:the )?turn/},
    {id:'finish',family:'skills',label:'Finishes',chip:'Finish',re:/\bfinish(?:es|ing)?\b(?!\s*\/\s*kick)|last (?:5|10|15|20)\s*m\b|medal finish|into the wall|\btouch(?:es)?\b/},
    {id:'maxSpeed',family:'speed',label:'Max speed',chip:'Max',re:/\bmax\b(?! dist)|\bsprints?\b|\bspeed\b|sharpeners?|\bfast\b|(?<!aerobic )\bpower\b|all[- ]out/},
    {id:'resisted',family:'speed',label:'Resisted / assisted',chip:'Resisted',re:/parachute|resist(?:ed|ance)|assisted|\bcords?\b|bands? only|\btether|\bdrag\b|bucket/},
    {id:'frontEnd',family:'speed',label:'Front-end speed',chip:'Front-end',re:/front[- ]end|first (?:10|15|20|25)\s*m?\b|fast first|out fast|first 25/},
    {id:'backEnd',family:'speed',label:'Back-end speed',chip:'Back-end',re:/back[- ]end|back half|second (?:half|100|50)|last (?:25|50)\b|neg(?:ative)?[- ]split|closing speed|last turn|strong home|home strong|final (?:25|50)\b/},
    // race pace is Andy's anaerobic power (race pace / lactate tolerance, as in his dosage model) -- one element, not two
    {id:'racePace',family:'race',label:'Race pace / anaerobic power',chip:'Race pace',re:/anaerobic|lactate|tolerance|max effort|\bhvo\b|race[- ]?pace|@\s*\d{2,4}\s*p(?:ace)?\b|\b\d{2,4}\s*p\b|\b\d{2,4}\s*pace\b|\brp\b|race (?:simulation|quality|skills|specific|tempo|intensity|speed|feel)|broken (?:50|100|200|400)|goal pace|of \d{2,4} race/},
    {id:'pacing',family:'race',label:'Pacing control',chip:'Pacing',re:/\bdesc(?:end(?:ing)?)?\b|even pac|hold (?:pace|time|speed|fastest)|\bpacing\b|heart[- ]?rate range|\bhr gauge|negative split/},
    // Andy's four-zone focus (reference library, 15 Oct): Aerobic Capacity / Aerobic Power / Anaerobic Power (race pace,
    // lactate) / Anaerobic Capacity (top-end speed) -- aerobic is split so distance work and threshold work read apart.
    {id:'aerobic',family:'engine',label:'Aerobic capacity',chip:'Aerobic cap',re:/(?<!an)aerobic(?! power)|regen(?:eration)?|\bdevelopment\b|\bdev\b|\breg\b|\bsteady\b|(?<!anaerobic )capacity/},
    {id:'aerobicPower',family:'engine',label:'Aerobic power',chip:'Aerobic pwr',re:/aerobic power|threshold|\boverload\b|\bthr\b|\bol\b|clearance|\bcl\b|vo2|heart[- ]?rate|\bhr\b(?! gauge)|\bhr gauge/},
    {id:'kick',family:'engine',label:'Kick',chip:'Kick',re:/\bkick(?:s|ing)?\b|\bhbs\b|hands?\s+by\s+(?:your\s+)?sides?/},/* 21 Nov 2026 (Andy): hands by side is a kick set, and a drill for body alignment / position -- it tags Kick and Technique */
    {id:'pull',family:'engine',label:'Pull / upper-body',chip:'Pull',re:/\bpull\b|paddles?|\bpads\b|\bbuoy\b/},
    {id:'efficiency',family:'technique',label:'Stroke efficiency',chip:'Efficiency',re:/stroke count|\bmsc\b|\bmsl\b|distance per stroke|\bdps\b|stroke length|hold (?:the )?count|\b\d?msc\b|efficien/},
    {id:'technique',family:'technique',label:'Technique / drill',chip:'Technique',re:/\bdrills?\b|\bscull(?:ing)?\b|body ?line|\bposture\b|\brotation\b|\btiming\b|\bcatch\b|technique|\bhbs\b|hands?\s+by\s+(?:your\s+)?sides?|alignment|body\s+position|\bhips\b|perfect\b|\bclean\b/},
    {id:'breathing',family:'technique',label:'Breathing control',chip:'Breathing',re:/hypoxic|\bhyp\s*\d|breath(?:e|ing)?|\b\d\s*hr\b|\bbr\s*\d\b/},
    {id:'relay',family:'skills',label:'Relay takeovers',chip:'Relay',re:/\brelays?\b|takeovers?|changeovers?/}
  ];
  RE.byId=Object.fromEntries(RE.ELEMENTS.map(e=>[e.id,e]));
  const ZONE_ELEMENTS={regeneration:'aerobic',development:'aerobic',overload:'aerobicPower',threshold:'aerobicPower',clearance:'aerobicPower','race pace':'racePace',sprint:'maxSpeed'};

  RE.tagText=(raw,{zone=''}={})=>{const t=low(raw).replace(/[—–]/g,' - ');const out=[];if(!t&&!zone)return out;for(const e of RE.ELEMENTS)if(e.re.test(t))out.push(e.id);const z=ZONE_ELEMENTS[low(zone)];if(z&&!out.includes(z))out.push(z);return out;};

  // ---- what each race event needs (0-3) ----
  const band=d=>d<=50?50:d<=100?100:d<=200?200:d<=400?400:800;
  const W={
    starts:{50:3,100:2,200:1,400:1,800:0},underwater:{50:3,100:3,200:2,400:1,800:1},breakout:{50:3,100:3,200:2,400:1,800:1},
    turns:{50:1,100:2,200:3,400:3,800:3},finish:{50:3,100:3,200:2,400:1,800:1},
    maxSpeed:{50:3,100:2,200:1,400:0,800:0},resisted:{50:3,100:2,200:1,400:0,800:0},frontEnd:{50:3,100:2,200:1,400:1,800:0},backEnd:{50:1,100:3,200:3,400:2,800:1},
    racePace:{50:2,100:3,200:3,400:3,800:2},pacing:{50:0,100:1,200:2,400:3,800:3},
    aerobic:{50:0,100:1,200:2,400:3,800:3},aerobicPower:{50:0,100:2,200:3,400:3,800:2},kick:{50:2,100:2,200:2,400:1,800:1},pull:{50:1,100:1,200:2,400:2,800:2},
    efficiency:{50:1,100:2,200:2,400:3,800:3},technique:{50:1,100:1,200:1,400:1,800:1},breathing:{50:2,100:1,200:1,400:1,800:1},relay:{50:1,100:1,200:0,400:0,800:0}
  };
  RE.strokeOf=v=>{const t=low(v);if(/\bim\b|medley/.test(t))return'IM';if(/back|\bbk\b/.test(t))return'Backstroke';if(/breast|\bbr\b(?!\s*\d)/.test(t))return'Breaststroke';if(/\bfly\b|butter/.test(t))return'Butterfly';if(/free|\bfr\b/.test(t))return'Freestyle';return'';};
  RE.weight=(id,{distance,stroke,course='SCM'}={})=>{const row=W[id];if(!row)return 0;let w=row[band(Number(distance)||100)]??0;const s=RE.strokeOf(stroke),c=String(course||'').toUpperCase();
    if((id==='turns'||id==='underwater'||id==='breakout')&&c==='SCM'&&w>0&&w<3)w+=id==='turns'&&Number(distance)<=50?1:0.5;
    if(id==='turns'&&Number(distance)<=50&&c==='LCM')w=0;
    if(id==='kick'&&/Butterfly|Backstroke|Breaststroke/.test(s))w=Math.min(3,w+1);
    if(id==='underwater'&&s==='Breaststroke')w=Math.max(0,w-1);
    if(id==='breakout'&&s==='Breaststroke')w=Math.min(3,w+0.5);
    if(id==='turns'&&s==='IM')w=Math.min(3,w+0.5);
    if(id==='breathing'&&s==='Breaststroke')w=Math.max(0,w-1);
    if(id==='breathing'&&s==='Backstroke')w=0;
    return Math.min(3,w);};
  RE.needs=event=>RE.ELEMENTS.map(e=>({id:e.id,label:e.label,weight:RE.weight(e.id,event)})).filter(x=>x.weight>=1).sort((a,b)=>b.weight-a.weight);

  // ---- sets in a session, labelled and dosed ----
  const repsInCue=t=>{const m=String(t||'').match(/^\s*(\d{1,2})\s*[x×]\s*(?!\d)/i);return m?Number(m[1]):1;};
  RE.sessionSets=session=>{if(!session)return[];if(session.__reSets&&session.__reSetsRev===session.updated_at)return session.__reSets;const out=[];
    for(const bl of session.blocks||[]){const blockFocus=[];const pending=[];
      const items=bl.items||[];for(const it of items)if(it?.kind==='cue'&&/^\s*(focus|target|goal)\b/i.test(it.raw||it.text||''))blockFocus.push(it.raw||it.text);
      const walk=(xs,rounds)=>{let last=null;for(const it of xs||[]){
        if(it?.kind==='group'){walk(it.items,(rounds||1)*(Number(it.rounds)||1));last=null;continue;}
        if(it?.kind==='cue'){const raw=text(it.raw||it.text);if(!raw||/^\s*(focus|target|goal)\b/i.test(raw))continue;
          // a cue under a set adds to that set ("15m max" under "8 x 25"); a cue with its own "4 x ..." is its own effort ("4 x dive start")
          if(last&&!/^\s*\d{1,2}\s*[x×]/i.test(raw)){last.text+=' · '+raw;continue;}
          const row={id:it.id||'',session,block:bl.type,item:it,label:raw,text:raw,stroke:RE.strokeOf(raw),reps:repsInCue(raw)*(rounds||1),metres:0,cueOnly:true};out.push(row);last=row;continue;}
        if(it?.kind!=='set')continue;
        const raw=text(it.raw||it.text),reps=(Number(it.reps)||1)*(rounds||1),d=Number(it.distance)||0;
        // a "6 x Turn" / "6 x 15m Finish" line the parser keeps under a set is its own effort, not part of that set
        const own=[],extra=[];let cur=own;for(const pt of [...(it.pattern||[]).map(p=>p?.text),...(it.cues||[]).map(c=>typeof c==='string'?c:c?.text)].filter(Boolean)){if(/^\s*\d{1,2}\s*[x×]\s*(?!\d)/i.test(pt)){cur=[pt];extra.push(cur);}else cur.push(pt);}
        const row={id:it.id||'',session,block:bl.type,item:it,label:raw,text:[raw,...own].filter(Boolean).join(' · '),stroke:RE.strokeOf(it.stroke)||RE.strokeOf(raw),zone:it.zone||'',reps,metres:reps*d};out.push(row);last=row;
        for(const e of extra){const er={id:'',session,block:bl.type,item:it,label:text(e[0]),text:e.join(' · '),stroke:RE.strokeOf(e[0]),reps:repsInCue(e[0])*(rounds||1),metres:0,cueOnly:true};out.push(er);last=er;}}};
      walk(items,1);
      for(const r of out.filter(x=>x.block===bl.type&&!x.tagged)){r.tags=RE.tagText(r.text,{zone:r.zone});/* 14 Nov 2026: a library set's focus is the purpose of the SESSION it came from, so it only fills in a line whose own words say nothing ("12 x 50 Scull / Drill / Swim Perfect Technique" had picked up race pace from a race-pace session) */const own=[...r.tags];const ref=RE.refFor(r.label);if(ref){r.ref=ref;if(!own.length)for(const t of ref.tags)if(!r.tags.includes(t))r.tags.push(t);}/* 13 Nov 2026 (Andy: "most repeated race pace effort sets are working back end speed in some way"): race pace repeated 3+ times, in the set's own words */if(own.includes('racePace')&&r.reps>=3&&!r.tags.includes('backEnd')){r.tags.push('backEnd');r.backEndWhy='repeated race pace';}if(blockFocus.length)for(const t of RE.tagText(blockFocus.join(' ')))if(!r.tags.includes(t))r.tags.push(t);r.tagged=true;}
      void pending;}
    try{Object.defineProperty(session,'__reSets',{value:out,configurable:true,writable:true,enumerable:false});Object.defineProperty(session,'__reSetsRev',{value:session.updated_at,configurable:true,writable:true,enumerable:false});}catch{}
    return out;};
  // ---- Andy's reference library (engines/session-methodology.js SM.REFLIB, built with ChatGPT 15 Oct from his sessions,
  // and his own built-in sets SM.LIB): a session line that is one of those sets takes that set's focus as well ----
  const FOCUS={aerobic:['aerobic'],threshold:['aerobicPower'],race:['racePace'],speed:['maxSpeed'],skill:['technique'],acanc:['maxSpeed']};
  // a line shared by several library sets, or a plain easy / choice / free line, says nothing about purpose on its own
  const GENERIC=/^(?:\d+\s*x\s*)?\d+(?:\.\d)?\s*(?:easy|choice|free(?:style)?|swim|scull|drill|im|kick|pull|back|breast|fly|#1)?\s*(?:\d+\s*s\s*r)?$/;
  const normLine=v=>low(v).replace(/[×]/g,'x').replace(/[—–]/g,'-').replace(/\s*([@:/-])\s*/g,'$1').replace(/\s+/g,' ').trim();
  let refIdx=null;RE.refIndex=()=>{if(refIdx)return refIdx;const SM=M.sessionMethodology;/* main and pre sets only: a warm-up / post-set / warm-down line's library focus is the day's purpose, not its own */const lib=[...(SM?.REFLIB||[]),...((SM?.LIB||[]).filter(x=>!x.ref))].filter(x=>/^(?:MAIN|PRE)/i.test(String(x.section||'')));if(!lib.length)return new Map();refIdx=new Map();
    for(const x of lib){const focus=[...(x.focus||[]),...(x.for||[]),...(x.fits||[]).map(f=>low(f).includes('speed')||low(f).includes('max')?'speed':low(f).includes('threshold')?'threshold':low(f).includes('aerobic')?'aerobic':'')].filter(Boolean);
      const tags=[...new Set(focus.flatMap(f=>FOCUS[f]||[]))];const lines=String(x.text||'').split('\n').map(normLine).filter(l=>/\d/.test(l)&&l.length>=8);
      for(const l of lines){if(GENERIC.test(l))continue;if(refIdx.has(l)){if(refIdx.get(l).code!==(x.code||x.id))refIdx.get(l).shared=true;continue;}refIdx.set(l,{code:x.code||x.id,label:x.label,tags,use:x.use||''});}}
    for(const[k,v]of refIdx)if(v.shared)refIdx.delete(k);return refIdx;};
  RE.refFor=label=>RE.refIndex().get(normLine(label))||null;
  RE.tagsForItem=(session,itemId)=>RE.sessionSets(session).find(r=>r.id===itemId)?.tags||[];

  // ---- which sessions a swimmer was at ----
  const dateOf=s=>String(s?.identity?.date||s?.session_date||s?.date||'').slice(0,10);
  RE.sessionsFor=(ath,from,to,state=M.state)=>{const all=Object.values(state?.canonicalSessions||{}).filter(s=>{const d=dateOf(s);return d&&d>=from&&d<to;});
    const att=state?.attendance||[];const bySession=new Map();for(const a of att){if(!bySession.has(a.session_id))bySession.set(a.session_id,[]);bySession.get(a.session_id).push(a);}
    const out=[];for(const s of all){const rows=bySession.get(s.id);if(rows?.length){const mine=rows.find(r=>r.athlete_id===ath.id);if(mine&&['present','modified'].includes(mine.status))out.push({session:s,how:'present'});continue;}
      const squads=s.identity?.squads||s.squads||[];if(ath.squad&&squads.includes(ath.squad))out.push({session:s,how:'squad'});}
    return out.sort((a,b)=>dateOf(a.session).localeCompare(dateOf(b.session)));};

  const strokeFits=(setStroke,event)=>{const e=RE.strokeOf(event.stroke);if(!setStroke||e==='IM'||setStroke==='IM')return 1;return setStroke===e?1:0.5;};
  const iso=d=>d.toISOString().slice(0,10);
  const minusDays=(day,n)=>{const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()-n);return iso(d);};

  // ---- captures / notes for a swimmer, labelled ----
  RE.capturesFor=(ath,sessions,state=M.state)=>{const ids=new Set(sessions.map(x=>x.session.id));const out=[];
    for(const c of state?.captures||[]){if(!ids.has(c.session_id))continue;const who=[...(c.athlete_ids||[]),c.athlete_id].filter(Boolean);if(who.length&&!who.includes(ath.id))continue;
      const sess=sessions.find(x=>x.session.id===c.session_id)?.session;const itemTags=c.item_id?RE.tagsForItem(sess,c.item_id):[];const note=text([c.capture_note,c.metadata?.capture_note,c.note,c.text_content].filter(Boolean).join(' · '));
      const tags=[...new Set([...RE.tagText(note),...itemTags])];if(!tags.length&&!note)continue;
      out.push({capture:c,date:dateOf(sess),tags,note,type:String(c.capture_type||'text'),group:!who.length,setLabel:c.item_id?RE.sessionSets(sess).find(r=>r.id===c.item_id)?.label||'':''});}
    return out.sort((a,b)=>String(b.date).localeCompare(String(a.date)));};

  // ---- training behind a race (or behind an event right now) ----
  RE.behind=(ath,event,{weeks=8,before='',state=M.state}={})=>{const to=before||iso(new Date(Date.now()+864e5)),from=minusDays(to,weeks*7);
    const sessions=RE.sessionsFor(ath,from,to,state);const acc=new Map();
    for(const{session,how}of sessions){for(const r of RE.sessionSets(session)){for(const id of r.tags||[]){const w=RE.weight(id,event);if(w<1)continue;const fit=strokeFits(r.stroke,event);
      const a=acc.get(id)||{id,label:RE.byId[id].label,weight:w,sets:0,efforts:0,metres:0,sessions:new Set(),examples:[]};a.sets+=fit;a.efforts+=r.reps*fit;a.metres+=r.metres*fit;a.sessions.add(session.id);
      if(a.examples.length<4&&!a.examples.some(x=>x.label===r.label))a.examples.push({date:dateOf(session),label:r.label,how});acc.set(id,a);}}}
    const elements=[...acc.values()].map(a=>({...a,sessions:a.sessions.size,score:a.weight*a.sets})).sort((x,y)=>y.score-x.score);
    const caps=RE.capturesFor(ath,sessions,state).filter(c=>c.tags.some(t=>RE.weight(t,event)>=2));
    const missing=RE.needs(event).filter(n=>n.weight>=2&&!acc.has(n.id));
    return{from,to,weeks,sessions:sessions.length,attended:sessions.filter(s=>s.how==='present').length,elements,captures:caps,missing};};

  // ---- whole-swimmer mix: what each element got, and which of their events it feeds ----
  RE.mix=(ath,{weeks=8,state=M.state,events=[]}={})=>{const to=iso(new Date(Date.now()+864e5)),from=minusDays(to,weeks*7),sessions=RE.sessionsFor(ath,from,to,state);const acc=new Map();
    for(const{session}of sessions)for(const r of RE.sessionSets(session))for(const id of r.tags||[]){const a=acc.get(id)||{id,label:RE.byId[id].label,family:RE.byId[id].family,sets:0,efforts:0,metres:0,sessions:new Set()};a.sets++;a.efforts+=r.reps;a.metres+=r.metres;a.sessions.add(session.id);acc.set(id,a);}
    const rows=[...acc.values()].map(a=>({...a,sessions:a.sessions.size,feeds:events.filter(ev=>RE.weight(a.id,ev)>=2).map(ev=>ev)}));
    return{from,to,weeks,sessions:sessions.length,rows};};

  // ---- races in a window, with the change against the swimmer's previous best in that event ----
  RE.results=(ath,state=M.state)=>{const pools=[...(state?.resultsEventHistory||state?.results_event_history||[]),...(state?.coachResults||state?.coach_results||[]),...((state?._refs||{}).results_event_history||[])];const seen=new Set(),rows=[];
    for(const r of pools){if(r?.athlete_id!==ath.id)continue;const sec=Number(r.result_time_seconds??r.result_seconds);const d=String(r.result_date||'').slice(0,10);const stroke=RE.strokeOf(r.stroke||r.event_stroke),dist=Number(r.distance||r.event_distance),course=String(r.course||r.pool_course||'').toUpperCase().replace(/^SC$/,'SCM').replace(/^LC$/,'LCM');
      if(!(sec>0)||!d||!stroke||!dist)continue;const k=`${d}|${dist}|${stroke}|${course}|${sec.toFixed(2)}`;if(seen.has(k))continue;seen.add(k);rows.push({date:d,distance:dist,stroke,course,seconds:sec,meet:r.meet_name||'',round:r.round||''});}
    return rows.sort((a,b)=>a.date.localeCompare(b.date)||a.seconds-b.seconds);};
  // 22 Dec 2026 (Andy's Matthew Callow page: "New best 100 Free 59.45 (-19.41s)"): the previous LCM 100 Free was 1:18.86 in
  // Dec 2023. A best that old isn't a fair comparison, so a swim with no race in that event for over a year has no "change on
  // best"; it carries lastSwum and reads "first LCM swim since Dec 2023".
  /* every: each swim on its own (a heat and its final); otherwise the best of the day */
  RE.recentRaces=(ath,{weeks=12,state=M.state,every=false}={})=>{const all=RE.results(ath,state),from=minusDays(iso(new Date()),weeks*7),out=[];const best=new Map(),last=new Map();
    for(const r of all){const k=`${r.distance}|${r.stroke}|${r.course}`;const prev=best.get(k),prevDate=last.get(k);const stale=prevDate&&prevDate<minusDays(r.date,365);if(r.date>=from){const day=every?null:out.find(x=>x.key===k&&x.date===r.date);if(!day||r.seconds<day.seconds){if(day)out.splice(out.indexOf(day),1);out.push({...r,key:k,prevBest:stale?null:prev??null,change:prev!=null&&!stale?r.seconds-prev:null,lastSwum:stale?prevDate:null});}}
      if(prev==null||r.seconds<prev)best.set(k,r.seconds);if(!prevDate||r.date>prevDate)last.set(k,r.date);}
    return out.sort((a,b)=>b.date.localeCompare(a.date));};

  // ---- patterns: an element's dose before races in the events it matters to, and how those races went ----
  RE.patterns=(ath,{weeks=12,state=M.state}={})=>{const races=RE.recentRaces(ath,{weeks,state}).filter(r=>r.change!=null);const out=[];
    for(const e of RE.ELEMENTS){const rel=races.filter(r=>RE.weight(e.id,r)>=2);if(!rel.length)continue;let sets=0;const lines=[];
      for(const r of rel){const b=RE.behind(ath,r,{weeks:6,before:r.date,state});const hit=b.elements.find(x=>x.id===e.id);sets+=hit?.sets||0;lines.push({race:r,sets:hit?.sets||0});}
      if(!sets)continue;const faster=lines.filter(l=>l.sets>0&&l.race.change<0).length,withWork=lines.filter(l=>l.sets>0).length;out.push({id:e.id,label:e.label,sets:Math.round(sets),races:lines,faster,withWork});}
    return out.sort((a,b)=>b.sets-a.sets);};

  // ---- back-end speed from race splits (race_results.splits, cumulative times). Short-course imports label every 25 m
  // lap as 50 m (a 200 IM's markers run to 400), so markers are rescaled to the race distance before halves are taken. ----
  RE.splitsOf=row=>{let sp=row?.splits;if(typeof sp==='string'){try{sp=JSON.parse(sp);}catch{sp=null;}}if(!Array.isArray(sp)||!sp.length)return[];
    const pts=sp.map(x=>({m:Number(x?.metres??x?.distance??x?.m),t:Number(x?.cumulative??x?.time??x?.seconds)})).filter(x=>x.m>0&&x.t>0).sort((a,b)=>a.m-b.m);if(!pts.length)return[];
    const dist=Number(row.distance),last=pts[pts.length-1].m,k=dist>0&&last!==dist&&Math.abs(last/dist-Math.round(last/dist))<1e-6&&Math.round(last/dist)>=2?dist/last:1;
    return pts.map(x=>({m:Math.round(x.m*k*10)/10,t:x.t}));};
  RE.backEndOf=row=>{const pts=RE.splitsOf(row),D=Number(row.distance),total=Number(row.result_time_seconds??row.seconds)||pts[pts.length-1]?.t;if(!pts.length||!(D>0)||!(total>0))return null;
    const at=m=>pts.find(x=>Math.abs(x.m-m)<0.01)?.t;const half=at(D/2);if(!(half>0)||half<total*0.35||half>total*0.65)return null;const front=half,back=total-half;
    const q3=at(D*3/4),close=q3>0?total-q3:null;return{front,back,diff:back-front,pct:(back-front)/front*100,close,closeOf:q3>0?D/4:null,total};};
  RE.splitRows=ath=>(M.state?.raceSplits?.[ath?.id]?.rows||[]).filter(r=>RE.splitsOf(r).length);
  /* 16 Nov 2026 (Andy: "Meet results also need to show where and when it was done with splits showing where possible"):
     every official swim for the swimmer, with its meet and venue, splits or not */
  RE.raceRows=ath=>M.state?.raceSplits?.[ath?.id]?.rows||[];
  RE.loadSplits=async(ath,{force=false}={})=>{const C=M.cloud;if(!ath?.id||!C?.ready?.()||!C.fetchPages)return null;const st=M.state.raceSplits=M.state.raceSplits||{},have=st[ath.id];
    if(have&&have.v===2&&!force&&Date.now()-Date.parse(have.at||0)<6*36e5)return have.rows;
    const rows=await C.fetchPages(`/rest/v1/race_results?select=id,result_date,distance,stroke,course,round,result_time_seconds,result_time_text,splits,meet_id,official_place,result_status,meets(meet_name,venue,city,start_date,end_date)&athlete_id=eq.${encodeURIComponent(ath.id)}&approved=eq.true&order=result_date.desc,id.asc`,1000,5000);
    st[ath.id]={v:2,at:new Date().toISOString(),rows:(rows||[]).filter(r=>!/^(dq|dns|dnf|scr)/i.test(String(r.result_status||'')))};try{M.store?.save?.(M.state);}catch{}return st[ath.id].rows;};
  // per event: each swim's back half against front half, newest first, and whether the latest closes better than before
  RE.imModelRace=(ath,event)=>{const c=String(event.course||'').toUpperCase(),D=Number(event.distance);const RP=(typeof window!=='undefined'?window:globalThis).MSOSEngines?.RacePace;if(!RP?.modelRead)return null;
    const rows=RE.splitRows(ath).filter(r=>Number(r.distance)===D&&RE.strokeOf(r.stroke)==='IM'&&(!c||String(r.course||'').toUpperCase().replace(/^SC$/,'SCM').replace(/^LC$/,'LCM')===c)).sort((a,b)=>String(b.result_date||'').localeCompare(String(a.result_date||'')));
    for(const r of rows){const pts=RE.splitsOf(r);const at=m=>pts.find(x=>Math.abs(x.m-m)<0.01)?.t;const laps=[];let prev=0,ok=true;for(let m=50;m<=D;m+=50){const t=at(m);if(!(t>0)){ok=false;break;}laps.push(Math.round((t-prev)*100)/100);prev=t;}if(!ok)continue;
      const m=RP.modelRead(laps,{distance:D,stroke:'IM',sex:ath?.sex});if(!m)continue;const back=m.rows.filter(x=>/breast|free/.test(x.label)&&x.diff>=1);
      return{date:String(r.result_date||'').slice(0,10),im:true,model:m.headline,rows:m.rows,diff:null,pct:null,trend:null,change:null,fading:back.length>0,swims:rows.length};}
    return null;};
  RE.backEndHistory=(ath,event)=>{const s=RE.strokeOf(event.stroke),c=String(event.course||'').toUpperCase();const rows=RE.splitRows(ath).filter(r=>Number(r.distance)===Number(event.distance)&&RE.strokeOf(r.stroke)===s&&(!c||String(r.course||'').toUpperCase().replace(/^SC$/,'SCM').replace(/^LC$/,'LCM')===c))
      .map(r=>({date:String(r.result_date||'').slice(0,10),round:r.round||'',seconds:Number(r.result_time_seconds),...RE.backEndOf(r)})).filter(x=>x.front>0).sort((a,b)=>b.date.localeCompare(a.date)||a.seconds-b.seconds);
    if(!rows.length)return null;const latest=rows[0],earlier=rows.slice(1);const avg=earlier.length?earlier.reduce((t,x)=>t+x.diff,0)/earlier.length:null;
    return{rows,latest,earlierAvg:avg,better:avg!=null?latest.diff<avg:null,change:avg!=null?latest.diff-avg:null};};
  // ---- plain-language summary (Andy, 14 Nov: "a brief summary tied to training and each event ... what is lacking and
  // what is being done ... anyone swimmer coach parent can see straight up what's happening and what needs to be worked
  // on"). Per event: each element the race leans on (2-3 dots) is done / light / missing by sessions in the last 8 weeks
  // (a 3-dot element wants 4+ sessions, a 2-dot one 2+); race splits add whether the back half is fading; the next focus
  // is the race evidence first, then the biggest gaps, each with a set from Andy's reference library to try. ----
  const enough=w=>w>=3?4:2;
  let sugg=null;RE.suggestFor=(id,used=null)=>{if(!sugg){sugg=new Map();const SM=M.sessionMethodology;const lib=(SM?.REFLIB||[]).filter(x=>/^(?:MAIN|PRE)/i.test(x.section||'')).sort((a,b)=>(/^MAIN/i.test(a.section)?0:1)-(/^MAIN/i.test(b.section)?0:1));
      for(const x of lib){const tg=RE.tagText(x.text);if(tg.includes('racePace')&&/\b(?:[3-9]|1\d)\s*(?:x|rounds?)\b/i.test(x.text))tg.push('backEnd');for(const t of tg){if(!sugg.has(t))sugg.set(t,[]);const fit=(x.focus||[]).flatMap(f=>FOCUS[f]||[]).includes(t==='backEnd'?'racePace':t)?1:0;sugg.get(t).push({fit,code:x.code||x.id,label:x.label,text:String(x.text||'').split('\n').map(text).filter(Boolean).join(' / '),use:x.use||''});}}}
    const opts=[...(sugg.get(id)||[])].sort((p,q)=>q.fit-p.fit);const pick=opts.find(o=>!used?.has(o.code))||null;if(pick&&used)used.add(pick.code);return pick;};
  // ---- the week's sessions: which slot (Mon PM, Wed AM ...) carries each kind of work, and how often the swimmer is at it.
  // Andy, 15 Nov: "it could say something more broad like aim to target Monday nights aerobic power focused session, could
  // benefit from increase exposure". ----
  const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const slotOf=s=>{const d=dateOf(s);if(!d)return'';const part=String(s?.identity?.dayPart||s?.day_part||s?.dayPart||'').toUpperCase();return`${DAYS[new Date(`${d}T12:00:00`).getDay()]}${part?` ${part}`:''}`;};
  RE.slotProfile=(ath,{weeks=8,state=M.state}={})=>{const to=iso(new Date(Date.now()+864e5)),from=minusDays(to,weeks*7);
    const att=new Map();for(const a of state?.attendance||[])if(a.athlete_id===ath.id)att.set(a.session_id,a.status);
    const held=Object.values(state?.canonicalSessions||{}).filter(s=>{const d=dateOf(s);const sq=s.identity?.squads||s.squads||[];return d&&d>=from&&d<to&&(!ath.squad||sq.includes(ath.squad))&&RE.sessionSets(s).length;});
    const slots=new Map(),squadHad=new Map(),athHad=new Map();
    for(const s of held){const k=slotOf(s);const sl=slots.get(k)||{slot:k,held:0,attended:0,el:new Map(),elAtt:new Map()};sl.held++;const here=['present','modified'].includes(att.get(s.id));if(here)sl.attended++;
      const tags=new Set(RE.sessionSets(s).flatMap(r=>r.tags||[]));for(const t of tags){sl.el.set(t,(sl.el.get(t)||0)+1);if(here)sl.elAtt.set(t,(sl.elAtt.get(t)||0)+1);squadHad.set(t,(squadHad.get(t)||0)+1);if(here)athHad.set(t,(athHad.get(t)||0)+1);}slots.set(k,sl);}
    return{weeks,from,to,held:held.length,slots:[...slots.values()],squadHad,athHad};};
  RE.advice=(ath,id,profile)=>{const p=profile;if(!p?.held)return null;const name=String(ath.full_name||'').split(' ')[0]||'They';const label=RE.byId[id]?.label||id;
    const squadN=p.squadHad.get(id)||0,athN=p.athHad.get(id)||0;
    const carriers=p.slots.filter(sl=>sl.held>=2&&(sl.el.get(id)||0)/sl.held>=0.4).sort((a,b)=>(b.el.get(id)/b.held)-(a.el.get(id)/a.held)||b.held-a.held);
    const best=carriers[0];const out={squadN,athN,slot:best?.slot||'',slotShare:best?`${best.el.get(id)} of ${best.held}`:'',slotAttended:best?`${best.elAtt.get(id)||0} of ${best.el.get(id)}`:'',text:''};
    const missed=squadN-athN>=2&&athN/Math.max(1,squadN)<0.7,thin=squadN<4,slotLow=best&&(best.elAtt.get(id)||0)/best.el.get(id)<0.6;
    if(missed)out.text=`The squad had ${label.toLowerCase()} in ${squadN} session${squadN===1?'':'s'}; ${name} was at ${athN} — could benefit from more exposure.${best?` ${slotLow?'Aim to get to':'Keep getting to'} ${best.slot} — ${out.slotShare} ${best.slot}s had it; ${name} made ${best.elAtt.get(id)||0} of those.`:''}`;
    else if(thin)out.text=`Light across the whole squad — ${squadN?`only ${squadN} session${squadN===1?'':'s'}`:'none'} in ${p.weeks} weeks${squadN?` (${name} was at ${athN})`:''}. Worth building into the programme${best?` — it sits in ${best.slot} now`:''}.`;
    else out.text=`${name} has been at most of it (${athN} of ${squadN} squad sessions)${best?`, mostly ${best.slot}`:''} — add more into ${name}'s own programme.`;
    return out;};
  // the event's own stroke: how much of the training was in it (Choice is shown apart -- it may or may not have been)
  RE.strokeExposure=(ath,event,{weeks=8,state=M.state}={})=>{const st=RE.strokeOf(event.stroke);if(!st||st==='Freestyle')return null;const to=iso(new Date(Date.now()+864e5)),from=minusDays(to,weeks*7);let mine=0,total=0,choice=0,sets=0;
    for(const{session}of RE.sessionsFor(ath,from,to,state))for(const r of RE.sessionSets(session)){total+=r.metres;if(r.stroke===st||(st==='IM'&&/\bim\b|medley|reverse im/i.test(r.label))){mine+=r.metres;sets++;}else if(!r.stroke&&/choice|#1/i.test(r.label))choice+=r.metres;}
    return total?{stroke:st,metres:mine,sets,total,choice,share:mine/total}:null;};
  RE.summary=(ath,event,{weeks=8,state=M.state}={})=>{const b=RE.behind(ath,event,{weeks,state});const byId=new Map(b.elements.map(e=>[e.id,e]));const need=RE.needs(event).filter(n=>n.weight>=2);
    const done=[],light=[],missing=[];for(const n of need){const e=byId.get(n.id),ses=e?.sessions||0,row={id:n.id,label:n.label,weight:n.weight,sessions:ses,sets:Math.round(e?.sets||0)};(ses>=enough(n.weight)?done:ses>0?light:missing).push(row);}
    // 13 Dec 2026 (Andy: "It talks about back half fading in IM events but that's not relevant, we need to look at race
    // modelling"): an IM is four strokes -- its back half is meant to be slower. It is read leg by leg against the race model
    // (race-pace.js modelRead) at the swimmer's time; it counts as a back-end problem only when breast or free is 1s+ over model.
    const imRace=RE.strokeOf(event.stroke)==='IM'?RE.imModelRace(ath,event):undefined;
    const h=imRace!==undefined?null:RE.backEndHistory(ath,event);let race=imRace||null;if(h){const l=h.latest,fading=h.better===false||(h.earlierAvg==null&&l.pct>8);race={date:l.date,diff:l.diff,pct:l.pct,trend:h.earlierAvg==null?null:h.better?'better':'worse',change:h.change,fading,swims:h.rows.length};}
    const res=RE.results(ath,state).filter(r=>r.distance===Number(event.distance)&&r.stroke===RE.strokeOf(event.stroke)&&(!event.course||r.course===event.course));const lastRace=res.length?res[res.length-1]:null;
    const focus=[],used=new Set();const add=(id,why)=>{if(focus.length>=2||focus.some(f=>f.id===id))return;focus.push({id,label:RE.byId[id].label,why,suggest:RE.suggestFor(id,used)});};
    if(race?.fading&&RE.weight('backEnd',event)>=2)add('backEnd',race.im?`against the race model: ${race.model}`:race.trend==='worse'?'back half fading more than before in races':'back half much slower than the front in races');
    for(const g of [...missing.filter(x=>x.weight>=3),...light.filter(x=>x.weight>=3),...missing,...light])add(g.id,g.sessions?`only ${g.sessions} session${g.sessions===1?'':'s'} in ${weeks} weeks`:`none in ${weeks} weeks`);
    const prof=RE.slotProfile(ath,{weeks,state});for(const f of focus)f.advice=RE.advice(ath,f.id,prof);
    return{event,weeks,sessions:b.sessions,attended:b.attended,done,light,missing,race,focus,lastRace,captures:b.captures.length,stroke:RE.strokeExposure(ath,event,{weeks,state})};};
  // whole swimmer: across the events they race most, what is strong, what keeps coming up short, and the top priorities
  RE.overview=(ath,{course='SCM',weeks=8,state=M.state}={})=>{const yearAgo=new Date(Date.now()-365*864e5).toISOString().slice(0,10);const count=new Map();
    for(const r of RE.results(ath,state))if(r.date>=yearAgo&&r.course===course){const k=`${r.distance}|${r.stroke}`;count.set(k,(count.get(k)||0)+1);}
    const events=[...count.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k])=>{const[d,st]=k.split('|');return{distance:Number(d),stroke:st,course};});
    const sums=events.map(ev=>RE.summary(ath,ev,{weeks,state}));const tally=new Map();
    for(const s of sums){for(const[k,list]of [['done',s.done],['light',s.light],['missing',s.missing]])for(const x of list){const t=tally.get(x.id)||{id:x.id,label:x.label,done:[],light:[],missing:[],sessions:x.sessions,weight:0};t[k].push(s.event);t.weight=Math.max(t.weight,x.weight);tally.set(x.id,t);}}
    const all=[...tally.values()];const strong=all.filter(t=>t.done.length&&t.done.length>=t.light.length+t.missing.length).sort((a,b)=>b.sessions-a.sessions);
    const gaps=all.filter(t=>t.light.length+t.missing.length>=Math.max(1,Math.ceil(events.length/2))).sort((a,b)=>(b.missing.length*2+b.light.length)*b.weight-(a.missing.length*2+a.light.length)*a.weight);
    const fading=sums.filter(s=>s.race?.fading&&RE.weight('backEnd',s.event)>=2);const priorities=[],used=new Set();const add=(id,why)=>{if(priorities.length>=3||priorities.some(p=>p.id===id))return;priorities.push({id,label:RE.byId[id].label,why,suggest:RE.suggestFor(id,used)});};
    if(fading.some(f=>RE.weight('backEnd',f.event)>=2))add('backEnd',fading.every(f=>f.race?.im)?`over the race model in ${fading.map(s=>`${s.event.distance} ${s.event.stroke}`).join(', ')}`:`back half fading in ${fading.map(s=>`${s.event.distance} ${s.event.stroke}`).join(', ')}`);for(const g of gaps)add(g.id,g.sessions?`light — ${g.sessions} session${g.sessions===1?'':'s'} in ${weeks} weeks`:`none in ${weeks} weeks`);
    {const prof=RE.slotProfile(ath,{weeks,state});for(const f of priorities)f.advice=RE.advice(ath,f.id,prof);}
    return{events,sums,strong,gaps,fading,priorities,weeks,sessions:sums[0]?.sessions??RE.sessionsFor(ath,new Date(Date.now()-weeks*7*864e5).toISOString().slice(0,10),new Date(Date.now()+864e5).toISOString().slice(0,10),state).length};};
  // ---- captures as coaching story (Andy, 16 Nov: "i have taken captures of Matthew today. These should be visible on his
  // profile with intelligence around what, when, why or what we were working on"). Each clip is tied to the set it was
  // taken on (item link, else the capture title matched to a set in that block -- "Fob fins" -> "400 fins fly kick
  // (fob)"), the set's labels, Andy's note, and which of the swimmer's events that work feeds. Clips on the same set in
  // one session read as a sequence ("after instruction ..." marks the after). Recurring words across notes become themes. ----
  const THEMES=[['knees?|knee bend\\w*','Kick from the hips, not the knees'],['hands?|hand position','Hand position'],['streamline|body ?line|line','Streamline / body line'],['rhythm|tempo|rate','Rhythm / tempo'],['breath|breathing|head','Breathing / head position'],['turns?|walls?|tumble','Turns'],['breakouts?','Breakouts'],['underwater|uw|dolphin|fob','Underwater kick'],['catch|pull|elbow','Catch / pull'],['finish|touch','Finishes'],['start|dive|reaction','Starts'],['hips?|rotation','Hips / rotation']];
  const wordsOf=t=>low(t).replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>=3&&!/^(the|and|with|for|set|kick|fins|free|swim|easy|from)$/.test(w));
  const raceClock=s=>{s=Number(s);if(!(s>0))return'';const m=Math.floor(s/60),r=(s-m*60).toFixed(2);return m?`${m}:${r.padStart(5,'0')}`:r;};
  const meetMetaOf=c=>{if(c?.meet_race&&typeof c.meet_race==='object')return c.meet_race;if(c?.metadata?.kind==='meet_race')return c.metadata;
    const raw=String(c?.capture_note||c?.note||'');if(raw[0]!=='{')return null;/* the cloud column is note */try{const m=JSON.parse(raw);return m?.kind==='meet_race'?m:null}catch{return null}};
  // 1 Jan 2027 (Andy, on Seth's page: "what's wrong with it from a coach or swimmer perspective"). One race talked through and
  // re-opened later is several captures, and each was printed: three 800s, one with 113 stroke rates, all "6:24.77" -- the
  // time at 450 m, where that recording's splits ran out. A race is one record: the official result where there is one, the
  // fullest recording's splits, the stroke-rate range, and the coach's work-ons. Partial splits never read as a finish time.
  const nzDate=v=>{const t=Date.parse(v||'');return Number.isFinite(t)?new Date(t).toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'}):String(v||'').slice(0,10);};
  const tidyTimes=v=>text(M.raceReport?.tidyTimes?.(v)??v);
  function raceRows(m){const D=Number(m.distance)||0,RR=M.raceReport;let rep=m.race_report;
    if(!(rep?.rows||[]).length&&RR?.make&&/🎙/u.test(String(m.notes||'')))try{rep=RR.make(RR.collapseLoops?.(m.notes)?.text||m.notes,{distance:D,stroke:m.stroke});}catch{}
    if(rep&&!Number(rep.distance)&&D)rep={...rep,distance:D};if(rep&&RR?.settle)rep=RR.settle(rep);
    let rows=(rep?.rows||[]).filter(r=>Number(r.split)>0).map((r,i)=>({at:Number(r.at)||(i+1)*50,split:Number(r.split),total:Number(r.total)||0,calc:!!r.calc,covers:Number(r.covers)||50,rates:(r.rates||[]).map(Number).filter(Boolean)}));
    if(!rows.length){const typed=[...String(m.splits||'').matchAll(/\b(\d{2,4})\s+((?:\d+:)?\d{1,2}\.\d{1,2})\b/g)].map(x=>({at:Number(x[1]),split:x[2].split(':').reduce((t,v)=>t*60+Number(v),0)})).filter(r=>r.at%50===0&&r.split>0&&(!D||r.at<=D));let run=0;rows=typed.map(r=>({...r,total:run=Math.round((run+r.split)*100)/100,calc:false,covers:50,rates:[]}));}
    return{rows,final:Number(rep?.final)||0};}
  const gapsIn=rows=>{let at=0;const out=[];for(const r of rows){for(let x=at+50;x<=r.at-r.covers;x+=50)out.push(x);at=r.at;}return out;};
  function raceOne(c,ath,results){const m=meetMetaOf(c);if(!m)return null;const D=Number(m.distance)||0,stroke=RE.strokeOf(m.stroke)||text(m.stroke),sum=m.race_summary||{},date=nzDate(c.created_at||c.createdAt);
    let{rows,final}=raceRows(m);const last=rows[rows.length-1],whole=!!last&&(!D||last.at===D)&&!gapsIn(rows).length;
    const said=Number(m.official_result_seconds)||final||(whole?last.total:0)||0;
    const near=results.filter(r=>r.distance===D&&r.stroke===stroke&&r.date>=minusDays(date,2)&&r.date<=minusDays(date,-1));
    let official=said?near.filter(r=>Math.abs(r.seconds-said)<=0.6).sort((a,b)=>Math.abs(a.seconds-said)-Math.abs(b.seconds-said))[0]:null;
    if(!official&&!said){const words=tidyTimes([sum.summary,sum.pacing,m.notes].filter(Boolean).join(' '));official=near.find(r=>words.includes(raceClock(r.seconds)))||(near.length===1?near[0]:null);}
    return{id:c.id,c,m,D,stroke,date,rows,whole,said,official:official||null,focus:(sum.focus||[]).map(x=>text(x).replace(/\.$/,'')).filter(Boolean),shared:['shared','swimmer'].includes(String(c.audience||''))};}
  function mergeRace(list){const main=list.find(x=>x.focus.length)||list.find(x=>x.m.race_summary)||list[0],official=list.map(x=>x.official).find(Boolean)||null,D=main.D;
    const fits=x=>x.whole&&(!official||Math.abs((x.rows[x.rows.length-1]?.total||0)-official.seconds)<=0.6);
    const best=list.slice().sort((a,b)=>(fits(b)-fits(a))||b.rows.length-a.rows.length)[0];let rows=best.rows.map(r=>({...r}));
    /* exactly one 50 not heard and an official time: that 50 is worked out, and marked so */
    const gaps=gapsIn(rows);if(gaps.length===1&&official&&rows[rows.length-1]?.at===D){const split=Math.round((official.seconds-rows.reduce((t,r)=>t+r.split,0))*100)/100,mid=rows.map(r=>r.split).sort((a,b)=>a-b)[Math.floor(rows.length/2)];
      if(split>mid*0.7&&split<mid*1.4){rows.push({at:gaps[0],split,total:0,calc:true,covers:50,rates:[]});rows.sort((a,b)=>a.at-b.at);let run=0;for(const r of rows){run+=r.split;r.total=Math.round(run*100)/100;}}}
    const last=rows[rows.length-1],complete=!!last&&(!D||last.at===D)&&!gapsIn(rows).length;
    const rates=rows.flatMap(r=>r.rates).length?rows.flatMap(r=>r.rates):(String(main.m.stroke_rate||list.map(x=>x.m.stroke_rate).find(Boolean)||'').match(/\d{2}(?:\.\d)?/g)||[]).map(Number);
    const typed=list.map(x=>x.m.notes).map(text).find(n=>n&&!/🎙/u.test(n))||'';
    return{ids:list.map(x=>x.id),capture:main.c,meta:main.m,distance:D,stroke:main.stroke,event:[main.m.distance,main.m.stroke].filter(Boolean).join(' ')||text(main.m.event||'Race'),meet:text(main.m.meet).replace(/^\d{4}\s+/,''),
      date:official?.date||list.map(x=>x.date).sort()[0],round:text(official?.round),official:official?.seconds||Number(main.m.official_result_seconds)||null,seconds:official?.seconds||best.said||(complete?last.total:0)||null,
      rows,complete,splitsFrom:best.id,rate:rates.length?[Math.min(...rates),Math.max(...rates)]:null,focus:main.focus,typed,summary:tidyTimes(main.m.race_summary?.summary||''),shared:main.shared};}
  RE.raceRecords=(ath,{from='',to='',state=M.state}={})=>{const all=RE.results(ath,state),groups=new Map();
    for(const c of state?.captures||[]){const who=[...(c.athlete_ids||[]),c.athlete_id].filter(Boolean);if(!who.includes(ath.id))continue;const x=raceOne(c,ath,all);if(!x)continue;
      const k=[x.D,x.stroke,low(x.m.meet),x.m.heat&&x.m.lane?`${x.m.heat}/${x.m.lane}`:x.date].join('|');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
    const out=[];for(const list of groups.values()){/* same heat and lane in a heat and a final: two official times, two races */const times=[...new Set(list.map(x=>x.official?.seconds).filter(Boolean))];
      if(times.length<2)out.push(mergeRace(list));else times.forEach((t,i)=>out.push(mergeRace(list.filter(x=>x.official?x.official.seconds===t:!i))));}
    return out.filter(r=>(!from||r.date>=from)&&(!to||r.date<=to)).sort((a,b)=>a.date.localeCompare(b.date)||String(a.capture.created_at||'').localeCompare(String(b.capture.created_at||'')));};
  // splits a coach can read at a glance: every 50 up to a 400, 100s for an 800, 500s for a 1500
  RE.raceSplits=r=>{const rows=r.rows,by=r.complete?(r.distance>=1500?500:r.distance>=800?100:0):0;if(!by)return{by:0,rows};
    const out=[];let t=0,calc=false;for(const x of rows){t+=x.split;calc=calc||x.calc;if(x.at%by===0){out.push({at:x.at,split:Math.round(t*100)/100,calc,covers:by});t=0;calc=false;}}return{by,rows:out};};
  function splitLine(r){if(r.rows.length<2)return'';const s=RE.raceSplits(r);return s.by?`${s.by}s ${s.rows.map(x=>raceClock(x.split)).join(' / ')}`:`splits ${s.rows.map(x=>`${raceClock(x.split)}${x.covers>50?` (first ${x.covers})`:''}`).join(' / ')}`;}
  RE.raceNote=(r,{swimmer=false}={})=>{const last=r.rows[r.rows.length-1],part=last&&!r.complete&&r.rows.length>1?`first ${last.at}m ${raceClock(last.total)}`:'';
    const sw=r.meta?.race_summary?.swimmer,focus=swimmer?(r.shared?(sw?.focus||r.focus).map(x=>text(x).replace(/\.$/,'')):[]):r.focus;
    const pacing=r.rows.length<2&&(!swimmer||r.shared)?tidyTimes(swimmer?sw?.pacing:r.meta?.race_summary?.source==='written'?r.meta.race_summary.pacing:''):'';
    const note=[raceClock(r.seconds),part,splitLine(r),pacing.replace(/\.$/,''),r.rate&&`SR ${r.rate[0]===r.rate[1]?r.rate[0]:`${r.rate[0]}–${r.rate[1]}`}`,focus.length&&`Work on: ${focus.join('; ')}`,!swimmer&&r.typed].filter(Boolean).join(' · ');
    return note||(!swimmer||r.shared?tidyTimes((swimmer&&sw?.summary)||r.summary):'');};
  RE.raceTitle=r=>`${r.event} ${/heat|final/i.test(r.round)?r.round.toLowerCase():'race'}${r.meet?` · ${r.meet}`:''}`;
  const meetRace=c=>{const x=raceOne(c,null,[]);if(!x)return null;const r=mergeRace([x]);return{title:RE.raceTitle(r),note:RE.raceNote(r),focus:r.focus};};
  RE.meetRace=meetRace;RE.meetMeta=meetMetaOf;
  RE.captureStory=(ath,{weeks=8,state=M.state,events=[]}={})=>{const from=minusDays(iso(new Date(Date.now()+864e5)),weeks*7);const out=[];const races=new Map();for(const r of RE.raceRecords(ath,{state}))for(const id of r.ids)races.set(id,r);
    for(const c of state?.captures||[]){const who=[...(c.athlete_ids||[]),c.athlete_id].filter(Boolean);const mine=who.includes(ath.id);if(who.length&&!mine)continue;const rr=races.get(c.id);if(rr&&rr.capture.id!==c.id)continue;/* one race, one entry */
      const session=state?.canonicalSessions?.[c.session_id];const d=dateOf(session)||String(c.created_at||'').slice(0,10);if(!d||d<from)continue;
      if(!who.length){const a=(state?.attendance||[]).find(x=>x.session_id===c.session_id&&x.athlete_id===ath.id);if(!a||!['present','modified'].includes(a.status))continue;}
      // 7 Dec 2026: a meet race note keeps its whole race record (JSON) in capture_note and a long summary in its title
      // (engines/meet-program-ba.js publishObs). Read raw, that dumped the JSON and the full transcript into "What X is
      // working on" (Andy: "long garbled data, just the notes splits and relevant info"). A race is shown as the race:
      // event, time, splits and what to work on.
      const race=rr?{title:RE.raceTitle(rr),note:RE.raceNote(rr),focus:rr.focus}:meetRace(c);
      const block=(session?.blocks||[]).find(b=>b.id===c.block_id||b.id===c.session_block_id);const title=race?race.title:text(c.title||c.text_content||'');
      const sets=RE.sessionSets(session).filter(r=>!block||r.block===block.type);let set=c.item_id?sets.find(r=>r.id===c.item_id):null;
      if(!set&&title){const tw=wordsOf(title).concat(/\bfob\b/i.test(title)?['fob']:[]),score=r=>{const lw=new Set(wordsOf(r.text).concat(/\bfob\b/i.test(r.text)?['fob']:[]));return tw.filter(w=>lw.has(w)).length+(RE.strokeOf(title)&&RE.strokeOf(title)===r.stroke?1:0)+(/\bkick\b/i.test(title)&&/\bkick\b/i.test(r.text)?1:0)};
        const best=[...sets].map(r=>[score(r),r]).sort((x,y)=>y[0]-x[0])[0];if(best&&best[0]>0)set=best[1];}
      const note=race?race.note:text(c.capture_note||c.note||'');const tags=[...new Set([...(set?.tags||[]),...RE.tagText(`${title} ${note}`)])];
      const themes=THEMES.filter(([re])=>new RegExp(`\\b(?:${re})\\b`,'i').test(`${note} ${title}`)).map(t=>t[1]).filter((t,_,all)=>!(t==='Hips / rotation'&&all.includes('Kick from the hips, not the knees')));
      out.push({capture:c,race:race||null,date:d,time:String(c.created_at||''),session,block:block?.type||'',blockLabel:block?.title||block?.label||'',set:set?{label:set.label,id:set.id,zone:set.zone||''}:null,stroke:RE.strokeOf(`${title} ${note}`)||set?.stroke||'',title,note,tags,themes,type:String(c.capture_type||'text').toLowerCase(),group:!who.length,after:!race&&/\bafter\b|\bthen\b|\bnow\b|\bbetter\b|\bimproved\b/i.test(note),
        feeds:events.filter(ev=>tags.some(t=>RE.weight(t,ev)>=2))});}
    out.sort((a,b)=>String(b.time).localeCompare(String(a.time)));
    // group by session + set, oldest first inside a group so the coaching sequence reads in order
    const groups=new Map();for(const x of out){const k=`${x.session?.id||x.date}|${x.set?.id||x.set?.label||x.title}`;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
    const story=[...groups.values()].map(list=>list.sort((a,b)=>String(a.time).localeCompare(String(b.time))));
    const themeCount=new Map();for(const x of out)for(const t of x.themes)themeCount.set(t,(themeCount.get(t)||0)+1);
    return{weeks,count:out.length,story,themes:[...themeCount.entries()].sort((a,b)=>b[1]-a[1]),latest:out[0]||null};};
  // ---- "Working on now" (Andy, 16 Nov: "a place where me and the swimmers can see what we're working on at the moment,
  // what things are coming through, what evidence we've got around those things ... key points, not big long lists").
  // Up to three focus cards: what the coach keeps noting in captures (grouped by theme, else by the set's main element),
  // plus the race-evidence priority if a race shows one. Each card: the focus in the coach's words, how long it has been
  // noted, latest note, before/after clips, why it matters (which events), and how much of that work is in training. ----
  /* what the coaches filmed and noted on one swimmer: one card per set ("Fob fins" / "Fob fins 2" are one), newest work first.
     Used by the profile card and by the Roll, so whoever runs the next session sees it. dose is optional (the Roll skips it). */
  RE.focusCards=(ath,{weeks=8,state=M.state,events=[],dose=()=>null}={})=>{const st=RE.captureStory(ath,{weeks,state,events});/* a race is something to work on only when the coach wrote a work-on for it */const clips=st.story.flat().filter(x=>(!x.group||x.note)&&(!x.race||x.race.focus?.length));
    /* one card per set the clips were taken on ("Fob fins" / "Fob fins 2" are one), themes listed inside it */
    const setKey=x=>x.set?.label||String(x.title||'').replace(/\s*\d+\s*$/,'')||'Technique';const by=new Map();for(const x of clips){const k=setKey(x);if(!by.has(k))by.set(k,[]);by.get(k).push(x);}
    return[...by.entries()].map(([setLabel,list])=>{const tc=new Map();for(const x of list)for(const t of x.themes)tc.set(t,(tc.get(t)||0)+1);const theme=[...tc.entries()].sort((a,b)=>b[1]-a[1]).map(e=>e[0]).slice(0,3).join(', ')||RE.byId[list.flatMap(x=>x.tags).find(t=>RE.byId[t]?.family==='skills')]?.label||'technique';list.sort((a,b)=>String(a.time).localeCompare(String(b.time)));const last=list[list.length-1],first=list[0];
      const tagCount=new Map();for(const x of list)for(const t of x.tags)tagCount.set(t,(tagCount.get(t)||0)+1);const el=[...tagCount.entries()].sort((a,b)=>b[1]-a[1]).map(e=>e[0]).find(t=>RE.byId[t]&&RE.byId[t].family!=='engine')||[...tagCount.keys()][0]||'';
      const where=String(list.find(x=>x.title)?.title||setLabel).replace(/\s*\d+\s*$/,'');const days=[...new Set(list.map(x=>x.date))];
      const feeds=events.filter(ev=>el&&RE.weight(el,ev)>=2);const d=el?dose(el):null;const after=list.filter(x=>x.after);
      return{kind:'capture',theme,where,element:el,elementLabel:RE.byId[el]?.label||'',clips:list.length,days:days.length,first:first.date,last:last.date,latestNote:(last.race?last.race.focus.join('; '):last.note)||'',before:after.length?(list.filter(x=>!x.after&&x.time<after[after.length-1].time).pop()?.capture?.id||first.capture.id):null,after:after.length?after[after.length-1].capture.id:null,latestClip:last.capture.id,ids:list.map(x=>x.capture?.id).filter(Boolean),session:last.capture?.session_id||last.session?.id||'',feeds,dose:d?{sessions:d.sessions,sets:d.sets}:null,score:list.length+days.length*2+(last.date>=minusDays(iso(new Date()),7)?5:0)};})
      .sort((a,b)=>b.score-a.score);};
  RE.workingOn=(ath,{weeks=8,state=M.state}={})=>{const yearAgo=new Date(Date.now()-365*864e5).toISOString().slice(0,10);const cnt=new Map();
    for(const r of RE.results(ath,state))if(r.date>=yearAgo){const k=`${r.distance}|${r.stroke}|${r.course}`;cnt.set(k,(cnt.get(k)||0)+1);}
    const events=[...cnt.entries()].sort((x,y)=>y[1]-x[1]).slice(0,6).map(([k])=>{const[d,st,c]=k.split('|');return{distance:Number(d),stroke:st,course:c};});
    const mix=RE.mix(ath,{weeks:4,state,events});const dose=id=>mix.rows.find(r=>r.id===id);
    const cards=RE.focusCards(ath,{weeks,state,events,dose});
    const ov=RE.overview(ath,{course:events[0]?.course||'SCM',weeks,state});const race=ov.priorities.find(p=>p.id==='backEnd'&&ov.fading.length)||null;
    const out=cards.slice(0,race?2:3);if(race){const f=ov.fading[0];const d=dose('backEnd');out.push({kind:'race',theme:'Back-end speed',where:`${f.event.distance} ${f.event.stroke}`,element:'backEnd',elementLabel:'Back-end speed',race:f.race,feeds:ov.fading.map(x=>x.event),dose:d?{sessions:d.sessions,sets:d.sets}:null,advice:race.advice,suggest:race.suggest});}
    if(!out.length&&ov.priorities[0]){const pr=ov.priorities[0];const d=dose(pr.id);out.push({kind:'gap',theme:pr.label,element:pr.id,elementLabel:pr.label,why:pr.why,advice:pr.advice,suggest:pr.suggest,feeds:ov.events.filter(ev=>RE.weight(pr.id,ev)>=2),dose:d?{sessions:d.sessions,sets:d.sets}:null});}
    return{cards:out,captures:cards.reduce((n,c)=>n+c.clips,0),events,more:Math.max(0,cards.length-out.filter(c=>c.kind==='capture').length)};};
  RE.chips=(tags,max=4)=>(tags||[]).slice(0,max).map(id=>RE.byId[id]?.chip).filter(Boolean);
})(globalThis);
