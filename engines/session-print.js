'use strict';
// Session PDFs and the holiday pack (10 Dec 2026). Andy: "Christmas break ... I've got to give out sessions for
// everyone. I'd like to be able to do this within the app ... generate PDFs of workouts that I can distribute and
// get as many people on the app over the break ... sessions all loaded in, ready to go."
//
// One Coach Hub screen (engines/coach-loop-ui.js opens it as the 'pack' panel):
//  - pick a date range and squads -> the written sessions in that range are listed;
//  - Squad PDF: one page per session in the coach's own words (block, lines, metres), with a cover schedule;
//  - Swimmer PDF: the same sessions as one swimmer's own version (their modifications and targets), or every
//    swimmer in the chosen squads one after another, ready to print and hand out;
//  - Send to the swimmers' app (owner): publishes every session in the window to each swimmer's app
//    (engines/swimmer-invite-bn.js publishSessionsToSquads), plus the swimmer join link for the trial.
//
// This file only reads: sessions come from M.state.canonicalSessions (session owner = app.js M.session), a
// swimmer's version from swimmer-invite-bn.js safeSession (the same projection their app shows). Nothing here
// writes session, roster or evidence state. "PDF" is the phone's own print sheet (Save as PDF / Print), from a
// print view drawn inside the app, so it works in the installed app with no extra download.
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const P=M.sessionPrint={build:'v4-session-print-20261210'};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const num=n=>Math.round(Number(n)||0).toLocaleString('en-NZ');
  const clock=s=>{try{return M.util?.clock?M.util.clock(s):String(s)}catch{return String(s)}};
  const nzToday=()=>{try{return new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'})}catch{return new Date().toISOString().slice(0,10)}};
  const addDay=(iso,n)=>new Date(Date.parse(`${iso}T12:00:00Z`)+n*86400000).toISOString().slice(0,10);
  const dayLong=iso=>{try{return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-NZ',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})}catch{return iso}};
  const dayShort=iso=>{try{return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-NZ',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})}catch{return iso}};
  const SLOT={AM:'Morning',PM:'Afternoon'};
  const isOwner=()=>(M.access?.role?.()||'owner')==='owner';

  // ---------- reads ----------
  function allowed(s){try{return !M.access?.sessionAllowed||M.access.sessionAllowed(s)}catch{return true}}
  function sessionsBetween(from,to,squads){
    const want=squads&&squads.length?new Set(squads.map(x=>text(x).toLowerCase())):null;
    return Object.values(M.state?.canonicalSessions||{})
      .filter(s=>{const d=String(s?.identity?.date||'').slice(0,10);return d&&d>=from&&d<=to&&allowed(s)&&(s.blocks||[]).length;})
      .filter(s=>!want||(s.identity.squads||[]).some(q=>want.has(text(q).toLowerCase())))
      .sort((a,b)=>`${a.identity.date}T${a.identity.start||(a.identity.dayPart==='PM'?'15:00':'06:00')}`.localeCompare(`${b.identity.date}T${b.identity.start||(b.identity.dayPart==='PM'?'15:00':'06:00')}`));
  }
  function squadsBetween(from,to){const set=new Map();for(const s of sessionsBetween(from,to,null))for(const q of s.identity.squads||[]){const k=text(q);if(k&&!set.has(k.toLowerCase()))set.set(k.toLowerCase(),k);}return[...set.values()].sort();}
  function total(s){try{return M.session?.total?.(s)||0}catch{return 0}}
  function blockMetres(b){try{return M.session?.blockDistance?.(b)||0}catch{return 0}}
  function brief(s){try{const b=M.sessionMethodology?.brief?.(s);if(!b||b.source==='none')return'';return uniq([text(b.system),text(b.sessionFocus),text(b.technical)]).join(' · ');}catch{return''}}
  function uniq(parts){const seen=new Set(),out=[];for(const x of parts)for(const bit of String(x||'').split(/\s*·\s*/)){const k=bit.trim().toLowerCase();if(k&&!seen.has(k)){seen.add(k);out.push(bit.trim());}}return out;}
  function purposeHtml(p){const bits=String(p||'').split(/\s*·\s*/).filter(Boolean);return bits.length?`<div class="sp-chips"><span class="lbl">Today</span>${bits.map(b=>`<span>${esc(b)}</span>`).join('')}</div>`:'';}
  function itemLines(item){try{return String(M.session?.itemText?.(item)||item.raw||item.text||'').split('\n');}catch{return[String(item?.raw||item?.text||'')]}}
  function title(s){const i=s.identity||{};return text(i.title)||[SLOT[i.dayPart]||i.dayPart,(i.squads||[]).join(' + ')].filter(Boolean).join(' · ')||'Session';}
  function athletesIn(squads){const want=new Set((squads||[]).map(x=>text(x).toLowerCase()));return(M.state?.athletes||[]).filter(a=>a&&a.active!==false&&text(a.squad).toLowerCase().split(/[,/]+/).map(x=>x.trim()).some(x=>want.has(x))).sort((a,b)=>text(a.full_name).localeCompare(text(b.full_name)));}
  const yieldTurn=()=>new Promise(r=>setTimeout(r,0));

  // ---------- page builders ----------
  const initials=n=>text(n).split(' ').filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('');
  // 10 Dec 2026 (Andy: "raz it up a bit to reflect the swimmer portal"): the pages wear the swimmer app's Deep Water
  // look (swimmer-portal-deep.css) -- deep-navy hero with the aqua metres, cards per block, aqua targets, warm cues --
  // on white paper so a printed pack does not burn a cartridge of ink.
  function headerHtml(s,who,metres,mod){const i=s.identity||{};return`<header class="sp-hero">${who?`<span class="sp-ava">${esc(initials(who))}</span>`:''}<div class="sp-hero-main"><small>${esc([dayLong(i.date),SLOT[i.dayPart]||i.dayPart,i.course].filter(Boolean).join(' · '))}</small><h2>${esc(title(s))}</h2>${who?`<p class="sp-pg-who">${esc(who)}${mod?` <em>${esc(mod)}</em>`:''}</p>`:''}</div><div class="sp-hero-m"><strong>${num(metres)}</strong><span>metres</span></div></header>`;}
  function squadPage(s){
    const purpose=brief(s);
    const blocks=(s.blocks||[]).map(b=>`<section class="sp-pg-block"><h3><span>${esc(b.title||'Block')}</span><span>${num(blockMetres(b))}m</span></h3><div class="sp-pg-lines">${(b.items||[]).flatMap(it=>itemLines(it).map(l=>{const ind=(l.match(/^\s*/)||[''])[0].length;const t=l.trim();if(!t)return'';return`<p class="${it.kind==='cue'?'cue':''}" style="padding-left:${Math.min(ind,8)*6}px">${esc(t)}</p>`;})).join('')}</div></section>`).join('');
    return`<article class="sp-pg">${headerHtml(s,'',total(s))}${purposeHtml(purpose)}${blocks}</article>`;
  }
  const targetText=(t,item)=>{const v=targetTextCore(t,item);const st=t&&t.stroke&&t.stroke!=='Auto'?String(t.stroke):'';return v&&st&&!v.toLowerCase().startsWith(st.toLowerCase())?`${st} · ${v}`:v;};function targetTextCore(t,item){if(!t)return'';if(t.status==='ok')return[t.seconds?`Target ${clock(t.seconds)}`:'',t.sendOff?`leave ${clock(t.sendOff)}`:''].filter(Boolean).join(' · ');if(t.status==='pattern'||t.status==='pattern_fallback'){const seen=[];for(const r of t.rows||[]){const v=r.seconds?`${r.zone||''} ${clock(r.seconds)}`.trim():r.hr?`${r.zone||''} HR ${r.hr}${r.sr?` / SR ${r.sr}`:''}`.trim():'';if(v&&!seen.includes(v))seen.push(v);}return seen.join(' · ');}if(t.status==='rep_race')return(t.rows||[]).filter(r=>r.status==='ok'&&r.seconds).map(r=>`#${r.rep} ${clock(r.seconds)}`).join(' · ');if(t.status==='hr_sr'||t.kind==='hr_sr'){const z=t.zone||item?.how?.zone||item?.zone||'';return[`${z?`${z} `:''}HR ${t.hr||'—'}`,t.sr?`SR ${t.sr}`:''].filter(Boolean).join(' · ');}return'';}
  // 11 Dec 2026 (Andy: "Want to see notes show on sets"): his shared capture notes put on the set they belong to, in each
  // swimmer's own pages -- a note about breaststroke kick goes on the breaststroke kick set, a starts note on the dive
  // set. Matched by the stroke and the skill words in the note and in the set (a #1 set uses the swimmer's own stroke);
  // each note at most once per session. Shared captures only, as for "What we're working on".
  const STROKE_WORDS={Breaststroke:/\b(breast(stroke)?|br)\b/i,Backstroke:/\b(back(stroke)?|bk)\b/i,Butterfly:/\b(fly|butterfly)\b/i,Freestyle:/\b(free(style)?|fr)\b/i,IM:/\b(im|imo|medley)\b/i};
  const TOPIC_WORDS={technique:/\b(hand entry|entry|catch|head|eyes|chin|forehead|hips?|body ?line|rotation|roll|shoulders?|elbows?|stroke length|stroke rate|rate|tempo|rhythm|timing|connection|glide|extension|recovery|in-?sweep|power|breath(?:ing|e)?)\b/i,legs:/\b(legs?|kick(?:s|ing)?)\b/i,kick:/\bkick/i,start:/\b(dive|start|blocks?)\b/i,turn:/\b(turns?|tumble|walls)\b/i,underwater:/\b(under\s*water|uw|uwk|streamline|dolphin|pull\s*-?\s*outs?)\b/i,breakout:/\bbreak\s*outs?\b/i,pull:/\b(pull|paddles?|catch)\b/i,drill:/\b(drill|scull)/i,finish:/\b(finish|into the wall)/i,breathing:/\bbreath/i};
  const keysOf=(str,extraStroke)=>{const k={strokes:new Set(),topics:new Set()};for(const[n,re]of Object.entries(STROKE_WORDS))if(re.test(str))k.strokes.add(n);if(extraStroke)k.strokes.add(extraStroke);for(const[n,re]of Object.entries(TOPIC_WORDS))if(re.test(str))k.topics.add(n);return k;};
  // 13 Dec 2026 (Andy: "still not really seeing the recent notes that I've taken ... the whole idea is to have them coming back
  // when they need to"): his training notes come first (newest first), then the race points
  function setNotesFor(a){const f=swimmerFocus(a);return[...(f.notes||[]).map(n=>({text:n.text,k:keysOf(n.text),src:'note'})),...(f.racePoints||[]).map(r=>({text:r.from?`${r.text} (${r.from})`:r.text,k:keysOf(r.text,r.stroke),src:'race'}))].filter(n=>n.k.strokes.size||n.k.topics.size);}
  function noteForSet(notes,used,i){if(!notes.length)return'';const h=i.how||{};const str=[i.label,h.raw,...(h.pattern||[]),...(h.composition||[]),...(h.cues||[])].map(text).join(' ');const st=text(i.target?.stroke||i.stroke||'');const k=keysOf(str,st&&st!=='Auto'&&!/\bkick\b/i.test(str)?st:'');
    let best=null,score=0;for(const n of notes){if(used.has(n.text))continue;const ts=[...n.k.topics].filter(t=>k.topics.has(t)).length,ss=[...n.k.strokes].filter(t=>k.strokes.has(t)).length;
      // a stroke note needs the stroke; a skill note needs the skill; both match best
      const nonFree=[...n.k.strokes].filter(x=>x!=='Freestyle'),skills=[...n.k.topics].filter(t=>t!=='technique'&&t!=='legs');
      // a skill note needs that skill in the set (and its stroke, if not free); a stroke-technique note (hand entry, head, legs...) goes on a
      // swim set of that stroke -- not a drill or a kick set, unless it is about the legs and the set is a kick set
      const swimSet=!k.topics.has('drill')&&!/\bscull|easy|warm|loosen|choice\b/i.test(str),strokeOk=!n.k.strokes.size||[...n.k.strokes].some(x=>k.strokes.has(x));
      // 13 Dec: a note that names no stroke fits any swim set of the stroke the set is; a finish or breathing note ("hold your
      // breath through the last two strokes; keep your speed into the wall") fits any fast swim -- race pace, max, build, overload
      const fastSet=swimSet&&!k.topics.has('kick')&&(/\b(max|race|pace|\d{2,3}\s*p|rp|build|sprint|fast|overload|ol|speed)\b/i.test(str)||i.target?.kind==='race');
      const fastSkill=skills.length&&skills.every(t=>t==='finish'||t==='breathing')&&fastSet&&(!nonFree.length||nonFree.some(x=>k.strokes.has(x)));
      if(n.only==='fast'&&!(swimSet&&(/\b(max|race|pace|\d{2,3}\s*p|rp|sprint)\b/i.test(str)||i.target?.kind==='race')))continue;
      const okSkill=skills.length&&skills.some(t=>k.topics.has(t))&&(nonFree.length?nonFree.some(x=>k.strokes.has(x)):true);
      // a note about a skill (starts, turns, underwater, finish...) only goes where that skill is -- its technique words
      // ("hips up off the blocks") don't make it fit an ordinary swim set
      const okTech=!skills.length&&(n.k.topics.has('technique')||n.k.topics.has('legs'))&&strokeOk&&(n.k.topics.has('legs')&&k.topics.has('kick')?true:swimSet&&!k.topics.has('kick'));
      // 13 Dec: a note naming a stroke ("Backstroke: check your hand entry path") goes only on a swim set of that one stroke -- not
      // an IM or mixed-stroke warm-up ("4 x 75 IM (25 fly / 25 bk / 25 br)"), not drill/kick; legs never on a pull set
      const oneStroke=k.strokes.size===1&&!k.strokes.has('IM'),pullSet=/\b(pull|paddles?|pads|buoy)\b/i.test(str);
      if(nonFree.length&&!(oneStroke&&nonFree.some(x=>k.strokes.has(x))))continue;
      if(n.k.topics.has('legs')&&pullSet)continue;
      const okStroke=!n.k.topics.size&&nonFree.length&&nonFree.some(x=>k.strokes.has(x))&&swimSet&&!k.topics.has('kick');
      const ok=okSkill||fastSkill||okTech||okStroke;
      // the note shown least so far in this programme first, so each one keeps coming back on the sets it fits; his training
      // notes before race points; then the closest fit
      const sc=ok?1000-(Number(n.count)||0)*100+(n.src==='note'?50:0)+ts*2+ss+(okSkill?2:0):0;if(sc>score){score=sc;best=n;}}
    noteForSet.lastScore=best?score:0;if(!best)return'';used.add(best.text);best.count=(Number(best.count)||0)+1;return best.text;}
  // One set's lines without repeats (11 Dec: "10s rest" and "Rest · 10 sec" both printed; "Desc 1-4" twice).
  function lineParts(i){const h=i.how||{};const seen=new Set();const keep=x=>{const k=text(x).toLowerCase().replace(/[^a-z0-9]+/g,'');if(!k||seen.has(k))return false;seen.add(k);return true;};
    const extra=[...(h.composition||[]),...(h.pattern||[])].map(x=>text(x)).filter(keep);
    const restLine=/^\s*(rest\b|\d+\s*s(ec(onds?)?)?\s*rest\b)/i;const cues=(h.cues||[]).map(x=>text(x)).filter(x=>!(h.rest&&restLine.test(x))).filter(keep).filter(x=>!text(i.label).toLowerCase().includes(x.toLowerCase()));
    // 14 Dec 2026 (29 Dec PM: '@ 200 Pace · @ 100 Pace' above '#1—2 @ 200 Pace · #3—4 @ 100 Pace'): a part the coach's own lines already say goes
    const said=cues.map(x=>x.toLowerCase());const extra2=extra.filter(x=>!said.some(c=>c.includes(x.toLowerCase().replace(/^#\d+\s+/,''))));
    return{extra:extra2,cues,rest:h.rest?`${h.rest}s rest`:'',tt:targetText(i.target,i)};}
  // 11 Dec 2026 (Andy: "the focus stuff should be on the main set"): main-set sets get first pick of the notes, then
  // pre-set and post-set, warm-up and warm-down last.
  // a note appears on a set at most once a week across the whole programme, not in every session (12 Dec)
  // placed counts per swimmer across one programme (reset per pack/email): a note fits a set -> it can come back every session
  // it fits, the least-shown first; each note once per session, at most two Focus lines a session
  const weekPlaced=new Map();P.resetPlaced=()=>weekPlaced.clear();P.resetPlacedFor=id=>weekPlaced.delete(id);
  function placeNotes(notes,v,a,date){const map=new Map();if(!notes.length)return map;const key=a?.id||'';const counts=weekPlaced.get(key)||new Map();
    // 13 Dec (William's PDF: the one hand-entry note on every session): a note rests the session after it was shown
    const idx=(counts.get('#session')||0)+1;counts.set('#session',idx);
    for(const n of notes)n.count=counts.get(n.text)||0;const used=new Set();const rank=b=>{const l=text(b.label).toLowerCase();return/main/.test(l)?0:/pre|post/.test(l)?1:2;};
    // 13 Dec: never on the warm-up or warm-down (Andy, 12 Dec: "the focus stuff should be on the main set")
    // each note (least shown first, his notes before race points) goes on the set it fits best -- main set first -- not just
    // the first set that fits, so a starts note still lands on the dive set when an earlier set takes another note
    const items=[];for(const b of (v.blocks||[]).slice().sort((x,y)=>rank(x)-rank(y)))if(!/warm/i.test(text(b.label)))for(const it of b.items||[])items.push({it,r:rank(b)});
    const order=notes.slice().sort((x,y)=>(x.count||0)-(y.count||0)||(x.src==='note'?0:1)-(y.src==='note'?0:1));
    for(const n of order){if(map.size>=2)break;if(counts.get(`#last|${n.text}`)===idx-1)continue;let best=null,bs=0;for(const {it,r} of items){if(map.has(it))continue;const probe=new Set();const c=n.count;if(noteForSet([n],probe,it)){const sc=noteForSet.lastScore-r*5;n.count=c;if(sc>bs){bs=sc;best=it;}}}
      if(best){map.set(best,n.text);used.add(n.text);n.count=(Number(n.count)||0)+1;counts.set(`#last|${n.text}`,idx);}}
    for(const n of notes)counts.set(n.text,n.count||0);weekPlaced.set(key,counts);return map;}
  // 13 Dec 2026 (Andy: Thomas's PDF had no times or cues -- every page was the squad session): when a swimmer's own
  // version can't be built the page says so and why, and the reason is sent to the cloud log once per pack (freeze
  // recorder, source 'pack-own-version') so it can be fixed at its owner -- never a silent squad copy.
  const whySent=new Set();
  function noVersionPage(a,s,X){let why='';try{why=X?.safeSessionWhy?X.safeSessionWhy(a,s):(X?'':'swimmer app module not loaded');}catch(e){why=String(e?.message||e);}
    if(why&&!whySent.has(why)){whySent.add(why);try{M.freezeRecorder?.note?.('pack-own-version',{athlete:a?.id||'',sessionId:s?.id||'',date:s?.identity?.date||'',reason:why});}catch{}}
    try{console.warn('[MSOS pack] own version not built',a?.full_name,s?.id,why);}catch{}
    return squadPage(s).replace('<article class="sp-pg">',`<article class="sp-pg"><p class="sp-pg-note sp-pg-warn">${esc(a.full_name||'')} · squad session — their own version (times, send-offs) couldn't be built${why?`: ${esc(why.split(' @')[0])}`:''}</p>`);}
  // 13 Dec: a Focus line that only repeats the coach point already in a last-race line on the same page is dropped
  const coreOf=t=>String(t||'').replace(/^Focus:\s*/,'').replace(/\s*\([^)]*\)\s*$/,'').toLowerCase().replace(/&[a-z#0-9]+;/g,'').replace(/[^a-z ]+/g,' ').replace(/\s+/g,' ').trim();
  function dropEchoes(html){const stats=[...String(html).matchAll(/<p class="sp-racestat">([^<]*)<\/p>/g)].map(m=>coreOf(m[1]));if(!stats.length)return html;
    return String(html).replace(/<p class="sp-setnote">([^<]*)<\/p>/g,(m,t)=>{const c=coreOf(t);return c&&stats.some(x=>x.includes(c))?'':m;});}
  // 14 Dec 2026 (Andy: "Younger swimmers aren't going to get the thr etc, we need it to show threshold, intensity ... plain english
  // explaining, could go for the junior and intermediate"). For Junior and Intermediate swimmers the programme says the coaching
  // shorthand in words, and each set with an effort zone gets one plain line: what it is, how hard (out of 10, the same scale the
  // swimmer app uses for "How hard was it?"), and what it should feel like. Older squads keep the shorthand.
  const youngSwimmer=a=>/\b(junior|intermediate)\b/i.test(text(a?.squad));
  const ZONE_PLAIN={Regeneration:['Easy','3','relaxed and smooth — you could chat'],Development:['Steady','5','comfortable but working, long smooth strokes'],
    Overload:['Strong','6–7','working hard and breathing deeply — keep your technique'],Threshold:['Threshold','7–8','hard but steady — the fastest pace you can hold for the whole set'],
    Clearance:['Hard','8–9','very hard — it should hurt by the end'],'Race pace':['Race pace','9','the speed you would swim in a race'],'Lactate tolerance':['Lactate tolerance','9','very hard on short rest — hold your speed as it starts to hurt'],'Lactate production':['All out','10','all out, then a long rest'],Max:['Max','10','flat out, as fast as you can go']};
  function zoneOf(i){const z=text(i?.how?.zone||i?.target?.zone||'');if(ZONE_PLAIN[z])return z;const l=text(i?.label);if(/\bmax\b/i.test(l))return'Max';if(/\b\d{2,3}\s*p\b|\bpace\b|\brp\b/i.test(l))return'Race pace';return'';}
  function plainZoneLine(i){const z=zoneOf(i);if(!z)return'';const [name,eff,feel]=ZONE_PLAIN[z];return`${name} · effort ${eff} out of 10 — ${feel}`;}
  function plainLabel(l){return text(l).replace(/\bAT\b/g,'threshold').replace(/\bThr\b/gi,'threshold').replace(/\bOL\b/g,'strong').replace(/\bDev\b/gi,'steady').replace(/\bReg\b/gi,'easy').replace(/\bCL\b/g,'hard')
    /* 15 Dec 2026 (Andy): 5HR = "5 hit reset", a body-position drill, not a breathing pattern */.replace(/\b([35])\s*HR\b/gi,'$1 stroke reset').replace(/\bHBS\b/gi,'hands by sides').replace(/\bmsc\b/gi,'fewest strokes').replace(/\bIMO\b/g,'IM order')
    .replace(/\bdesc\b/gi,'descend (faster each one)').replace(/(\d+)\s*s\s*R\b/gi,'$1 sec rest').replace(/\bfr\b/gi,'free').replace(/\bbk\b/gi,'back').replace(/\bbr\b/gi,'breast')
    .replace(/@\s*(\d{2,3})\s*p\b/gi,'at $1 race pace').replace(/(^|\s)#1(?=\s|$)/g,'$1best stroke');}
  const plainPurpose=p=>text(p).replace(/Aerobic \+ Anaerobic Capacity/g,'Steady swimming + top speed').replace(/\bAnaerobic Capacity\b/g,'Top speed').replace(/\bAnaerobic Power\b/g,'Race pace').replace(/\bAerobic Power\b/g,'Hard steady swimming').replace(/\bAerobic Capacity\b/g,'Steady swimming').replace(/#1 stroke\b/g,'your best stroke');
  // 14 Dec 2026 (Andy: "do I have to put first name in brackets to trigger the actual swimmer's first name"): a message he writes
  // gets the swimmer's name wherever it says (first name), [first name], {first}, (name) or (swimmer's name)
  function fillName(t,a,first){if(!t)return t;return String(t).replace(/[([{]\s*first(?:\s*name)?\s*[)\]}]/gi,first).replace(/[([{]\s*(?:swimmer'?s\s*)?(?:full\s*)?name\s*[)\]}]/gi,text(a?.full_name)||first);}
  P.fillName=fillName;
  P.plainLabel=plainLabel;P.plainZoneLine=plainZoneLine;/* 17 Dec 2026: the swimmer app puts cues on sets with the same placement (swimmer-cues.js) */P.placeNotes=placeNotes;P.keysOf=keysOf;P.youngSwimmer=youngSwimmer;
  function swimmerPage(a,s,v){
    // v = swimmer-invite-bn.js safeSession(a,s): this swimmer's own version (null = no individual version).
    if(!v)return squadPage(s).replace('<article class="sp-pg">',`<article class="sp-pg"><p class="sp-pg-note">${esc(a.full_name||'')} · squad session</p>`);
    const mod=v.modification?.finishLabel&&v.modification.finishSource&&v.modification.finishSource!=='planned'?`Your version · ${text(v.modification.finishLabel)}`:'';
    const purpose=v.purpose?uniq([text(v.purpose.system),text(v.purpose.sessionFocus),text(v.purpose.technical)]).join(' · '):brief(s);
    const noteMap=placeNotes(setNotesFor(a),v,a,s?.identity?.date);const statSeen=new Set();
    const blocks=(v.blocks||[]).map(b=>{let g=null;return`<section class="sp-pg-block"><h3><span>${esc(b.label||'Block')}</span><span>${num(b.metres)}m</span></h3><div class="sp-pg-lines">${(b.notes||[]).map(n=>`<p class="cue">${esc(n)}</p>`).join('')}${(b.items||[]).map(i=>{const L=lineParts(i);
      // "N Rounds" heads the sets it repeats (each set then shows its metres for one round)
      let head='';const gi=i.group||null;if(gi&&gi.id!==g?.id){const gm=(b.items||[]).filter(x=>x.group?.id===gi.id).reduce((t,x)=>t+(Number(x.metres)||0),0);head=`<p class="sp-rounds">${esc(gi.rounds)} Rounds${gi.label&&!/^\d+\s*rounds?$/i.test(gi.label)?` · ${esc(gi.label)}`:''} <span class="m">${num(gm)}m</span></p>`;}g=gi;
      const per=gi?Math.round((Number(i.metres)||0)/gi.rounds):i.metres;const note=noteMap.get(i)||'';const ev=raceEventOf(i),sk=ev?`${ev.distance}|${ev.stroke}`:'',stat=ev&&!statSeen.has(sk)?raceStat(a,ev):'';if(stat)statSeen.add(sk);
      const young=youngSwimmer(a),plainLine=young?plainZoneLine(i):'';
      return`${head}<div class="sp-pg-item${gi?' in-rounds':''}"><p><b>${esc((young?plainLabel(i.label):i.label)||'Set')}</b> <span class="m">${num(per)}m</span></p>${L.extra.length?`<p class="sub">${esc(L.extra.join(' · '))}</p>`:''}${L.rest?`<p class="sub">${esc(L.rest)}</p>`:''}${L.cues.length?`<p class="cue">${esc(L.cues.join(' · '))}</p>`:''}${L.tt?`<p class="tgt"><span>${esc(L.tt)}</span></p>`:''}${plainLine?`<p class="sp-plain">${esc(plainLine)}</p>`:''}${stat?`<p class="sp-racestat">${esc(stat)}</p>`:''}${note?`<p class="sp-setnote">Focus: ${esc(note)}</p>`:''}</div>`;}).join('')}</div></section>`;}).join('');
    return`<article class="sp-pg">${headerHtml(s,a.full_name||'',v.metres||total(s),mod)}${purposeHtml(youngSwimmer(a)?plainPurpose(purpose):purpose)}${dropEchoes(blocks)}</article>`;
  }
  // =====================================================================================================================
  // 12 Dec 2026 -- READING RACE NOTES FOR WHAT MATTERS IN TRAINING. Andy: "notes in a race that are really relevant.
  // Technical cues I've noticed, skill things that we need to work on, splits and just general pacing stuff's not. And
  // that's the challenge, to be able to actually extract useful information from those race notes and feedbacks."
  // A race report reads "Meet · E43 · 100 Freestyle · H3 L3 — <summary> · <pacing> · <observations; ...> · Work on: a; b"
  // (or his own free words: "Nice stroke length, too literal with step up last 500. Need to build the middle 500 more").
  // Each phrase is kept only if it is about HOW they swim -- a body part, a skill or a stroke mechanic (legs, hand entry,
  // head, hips, breathing, breakout, pull-outs, turns, start, kick, stroke length, rate...). Splits, times, stroke-rate
  // lists, "out in / back in", "dropped off in the second 50", "step up the last 500", the race summary and the name are
  // left behind. "Work on:" items are the coaching points; a good observation is kept as a strength. Each point carries
  // the stroke and race it came from. Nothing technical in it -> nothing comes out of it.
  // =====================================================================================================================
  const TECH=/\b(legs?|kick(s|ing)?|feet|foot|ankles?|knees?|hips?|head|eyes|chin|forehead|neck|shoulders?|elbows?|hands?|arms?|wrists?|fingers?|hand entry|entry|catch|pull(?:\s*-?\s*outs?)?|push|recovery|in-?sweep|out-?sweep|squeeze|glide|extension|extend|reach|rotation|roll|body(?:\s*line)?|streamline|underwater|dolphin|breakouts?|turns?|walls?|start|blocks?|dive|finish|touch|breath(?:e|ing|s)?|stroke (?:length|rate|count)|stroke|rate|tempo|rhythm|timing|connection|connect|drive|power|splash|line|posture|core|chest|core)\b/i;
  const PACE_ONLY=/\b(splits?|out in|back in|sr\s*\d|step up|negative split|pace[ds]?|pacing|front half|back half|first half|second half|last \d{2,4}|middle \d{2,4}|first \d{2,4}|second \d{2,4}|third \d{2,4}|final time|finished in|swam the|personal best|pb|seconds?|faded|held on|held together|no drop-?off|consolidated)\b/i;
  const TIMEISH=/\d+[:.]\d{2}|\b\d{2}\.\d\b/;
  const GOOD=/\b(good|great|nice|strong|solid|decent|smooth(?:er)?|beautiful|well|better|improved|excellent|tight)\b/i,NEEDS=/(\b(needs?|need to|should|could|too|not|lack(?:ed|ing)?|no|didn'?t|couldn'?t|heavy|late|early|flat|low|high|stuck|slow|losing|lost|pause|crouched|creeping|spinning|splashy|inconsistent|sometimes)\b|dropp|dangl|struggl|impeded|short(?:en)|looking around|moving around)/i;
  const tidy=x=>text(x).replace(/^[\s•\-–—;,.]+|[\s;,.]+$/g,'').replace(/^(and|but|so|then)\s+/i,'').replace(/\s+/g,' ');
  const cap1=x=>x?x[0].toUpperCase()+x.slice(1):x;
  function raceLessons(c){const raw=text(c?.text_content||''),m=raw.match(/^(.*?)\s+[—-]\s+(.*)$/s);const head=m?m[1]:'',body=m?m[2]:raw;
    const ev=head.match(/(\d{2,4})\s+(Freestyle|Backstroke|Breaststroke|Butterfly|IM|Individual Medley)\b/i);const meet=text(head.split('·')[0]);
    const stroke=ev?{freestyle:'Freestyle',backstroke:'Backstroke',breaststroke:'Breaststroke',butterfly:'Butterfly'}[ev[2].toLowerCase()]||'IM':'';
    const work=[],good=[],fix=[];const segs=body.split(/\s+·\s+/);
    segs.forEach((sg,si)=>{const w=sg.match(/^\s*work on\s*:\s*(.*)$/i);if(w){for(const it of w[1].split(/;\s*|\.\s+(?=[A-Z])/)){const t=tidy(it);if(t&&TECH.test(t)&&!TIMEISH.test(t))work.push(t);}return;}
      // the summary line ("<Name>, 100 Freestyle, 1:04.51. Heavy hand entry ... were the key issues.") and pacing lines are left behind,
      // except a technical sentence inside them
      // "Nice stroke length, too literal with step up last 500" is two things: a strength, then a pacing remark
      const parts=sg.split(/;\s*|\.\s+/).flatMap(x=>{const i=x.indexOf(', ');if(i<0)return[x];const a=x.slice(0,i),b=x.slice(i+2);return GOOD.test(a)&&!NEEDS.test(a)&&NEEDS.test(b)?[a,b]:[x];});for(const p0 of parts){const p=tidy(p0);if(!p||p.split(/\s+/).length<2)continue;if(/\b(main thing|the key|key issues?|main issue|main factor|coach noted|no (?:final time|splits))\b/i.test(p))continue;
        if(TIMEISH.test(p)||/^sr\b/i.test(p)||/\b(swam|finished|in the \d+|no final time|main thing|the key|key issue|main issue|nothing stood out)\b/i.test(p)&&!TECH.test(p.replace(/main thing|the key|key issues?|main issue/ig,'')))continue;
        if(!TECH.test(p))continue;if(PACE_ONLY.test(p)&&!/\b(legs?|kick|head|hips?|breath|hand|arm|stroke length|rate|tempo|body|turn|breakout|start|underwater|pull)\b/i.test(p))continue;
        (GOOD.test(p)&&!NEEDS.test(p)?good:fix).push(p);}});
    const uniq=a=>{const s=new Set();return a.filter(x=>{const k=x.toLowerCase().replace(/[^a-z]+/g,' ').trim();if(s.has(k))return false;s.add(k);return true;});};
    return{event:ev?`${ev[1]} ${stroke==='IM'?'IM':stroke}`:'',stroke,meet,work:uniq(work).map(cap1),fix:uniq(fix).map(cap1),good:uniq(good).map(cap1),at:String(c?.created_at||'').slice(0,10)};}
  P.raceLessons=raceLessons;
  // =====================================================================================================================
  // 12 Dec 2026 -- LAST RACE ON RACE-PACE SETS. Andy: "Splits and stroke rates can be shown during race pace sets, we
  // should have stats based off splits etc available to use -- last race 3rd 50 dropped to 35.2, last 200 coach said
  // focus on breakouts". A race-pace set (@100p, 200 pace, 100 RP, "of 200 race", a short MAX) gets one line from the
  // swimmer's latest swim of that event: its 50 splits (official race_results splits via race-elements, or the splits /
  // "out in, back in" he gave in his race report), where it dropped off, stroke rates if he gave them, and the coach's
  // work-on from that race report. Real numbers only -- no splits, no line.
  // =====================================================================================================================
  const STROKE_SHORT={Freestyle:'Free',Backstroke:'Back',Breaststroke:'Breast',Butterfly:'Fly',IM:'IM'};
  const ORD=n=>n+(['th','st','nd','rd'][(n%100>10&&n%100<14)?0:n%10]||'th');
  const strokeNorm=v=>{try{return M.raceElements?.strokeOf?.(v)||''}catch{return''}};
  const secs=t=>{const m=String(t).match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);return m?(Number(m[1]||0)*60+Number(m[2])):NaN;};
  const fmt=x=>x>=60?clock(x):x.toFixed(2).replace(/0$/,'');
  // which race a set is pacing: "@100p", "200 pace", "100 RP", "second 100 of 200 race"; a MAX of 50 or less is a 50
  function raceEventOf(i){const h=i?.how||{};const str=[i?.label,h.raw,...(h.pattern||[]),...(h.cues||[])].map(text).join(' ');
    let m=str.match(/@?\s*(\d{2,4})\s*p\b/i)||str.match(/\b(\d{2,4})\s*m?\s*(?:race\s*)?pace\b/i)||str.match(/\b(\d{2,4})\s*m?\s*rp\b/i)||str.match(/\bof\s+(?:the\s+)?(\d{2,4})\s*m?\s*race\b/i);
    let d=m?Number(m[1]):0;if(!d&&/\bmax\b/i.test(str)){const r=str.match(/\b\d+\s*x\s*(\d+(?:\.\d+)?)\b/i)||str.match(/^\s*(\d+(?:\.\d+)?)\b/);const rep=r?Number(r[1]):0;if(rep>=15&&rep<=50)d=50;else if(rep===100||rep===200)d=rep;}
    if(![50,100,200,400,800,1500].includes(d))return null;
    // 13 Dec (Thomas's PDF: a 50 Back race line on '6x25 UNDERWATER KICK MAX' and kick-set 15m maxes): only a swim at race pace --
    // not kick, underwater, drill, scull, pull or equipment work
    if(/\b(kick|under\s*water|uw|uwk|drill|scull|pull|fins?|bands?|paddles?|pads|parachutes?|cords?|resisted|snorkel)\b/i.test(str))return null;
    const st=strokeNorm(i?.target?.stroke&&i.target.stroke!=='Auto'?i.target.stroke:'')||strokeNorm(i?.stroke||'')||strokeNorm(str);return st?{distance:d,stroke:st}:null;}
  // laps (each 50, or each 25 for a 50) from cumulative points
  function lapsFrom(pts,D){const step=D<=50?25:50,at=m=>pts.find(x=>Math.abs(x.m-m)<0.01)?.t;const laps=[];let prev=0;for(let m=step;m<=D+0.01;m+=step){const t=at(m);if(!(t>0))return[];laps.push(Math.round((t-prev)*100)/100);prev=t;}return laps;}
  // splits he wrote in a race report: "Out in 30.72, back in 33.79" (laps) or "Splits 50 36.13 · 100 41.86 ..." (laps or cumulative)
  function reportLaps(raw,D){const o=raw.match(/(?:out in|first 50 in|opened in)\s+((?:\d+:)?\d+\.\d+)[^.]*?back in\s+((?:\d+:)?\d+\.\d+)/i);if(o&&D===100)return[secs(o[1]),secs(o[2])];
    // "Splits 50 36.13 · 100 41.86" is what the Meet screen writes from the split boxes -- each 50 on its own; read as
    // running totals only when every number climbs by more than a lap could take (a total typed into a box)
    const sp=raw.match(/\bsplits?\b([\s\S]*)/i);if(!sp)return[];const pairs=[...sp[1].matchAll(/\b(\d{2,4})\s+((?:\d+:)?\d{2}\.\d{1,2})\b/g)].map(x=>({m:Number(x[1]),t:secs(x[2])})).filter(x=>x.m>0&&x.t>0&&x.m%50===0);
    if(pairs.length<2)return[];const cum=pairs.every((x,k)=>!k||x.t>pairs[k-1].t*1.5);if(cum){const pts=pairs;let prev=0;const laps=[];for(let k=0;k<pts.length;k++){if(pts[k].m!==(k+1)*50)return[];laps.push(Math.round((pts[k].t-prev)*100)/100);prev=pts[k].t;}return laps;}
    const laps=pairs.map(x=>x.t);if(pairs.some((x,k)=>x.m!==(k+1)*50))laps.marks=pairs.map(x=>x.m);return laps;}
  // what he said or typed at the meet (Meet screen records on this phone): the race report from his spoken times (each 50,
  // and its stroke rates; a 50 worked out from a total he said is marked), else the split boxes, else his stopwatch taps
  const nzDate=v=>{const t=Date.parse(v||'');return Number.isFinite(t)?new Date(t).toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'}):String(v||'').slice(0,10);};
  const metaOf=c=>{try{const j=JSON.parse(String(c?.note||''));return j&&j.kind==='meet_race'?j:null;}catch{return null;}};
  // laps that are a real race: every 50 after the first within 0.8-1.35x of his usual 50, the dive 50 not under 0.7x
  // (13 Dec: "31.97 · 59.21 · back half +27.2" was a spoken total read as a split)
  const lapsOkIM=(laps,D,sex)=>{const RP=window.MSOSEngines?.RacePace;const pr=RP?.fiftyProfile?.(laps.reduce((a,b)=>a+b,0),/^f|^w/i.test(String(sex||''))?'F':'M',D,'IM');if(!pr?.fifties||pr.fifties.length!==laps.length)return false;return laps.every((x,k)=>x>=pr.fifties[k]*0.8&&x<=pr.fifties[k]*1.25);};
  const lapsOk=(laps,D,stroke,sex)=>{if(stroke==='IM')return!!laps?.length&&lapsOkIM(laps,D,sex);if(!laps?.length)return false;if(laps.length===1)return true;const rest=laps.slice(1).slice().sort((x,y)=>x-y),med=rest[Math.floor(rest.length/2)];return laps.slice(1).every(x=>x>=med*0.8&&x<=med*1.35)&&laps[0]>=med*0.7&&laps[0]<=med*1.15;};
  function spokenSwims(a,D,stroke){const races=Object.values(M.state?.meetOps?.races||{});const out=[];
    // his race reports carry what he said (race_report rows) in the capture itself, synced to every device
    for(const c of M.state?.captures||[]){const j=metaOf(c);if(!j)continue;const ids=[c?.athlete_id,...(c?.athlete_ids||[])].filter(Boolean).map(String);if(!ids.includes(String(a.id)))continue;if(Number(j.distance)!==D||strokeNorm(j.stroke)!==stroke)continue;
      const n=Math.round(D/50),rows=(j.race_report?.rows||[]).filter(r=>r&&r.split>0);if(D<100||rows.length!==n||!rows.every((r,k)=>r.at===(k+1)*50))continue;
      const laps=rows.map(r=>Math.round(r.split*100)/100);laps.calc=rows.map(r=>!!r.calc);const rates=rows.map(r=>{const v=(r.rates||[]).map(Number).filter(Number.isFinite);return v.length?Math.round(v.reduce((t,y)=>t+y,0)/v.length*10)/10:null;});
      out.push({date:nzDate(c.created_at),laps,sr:rates.filter(v=>v).map(String),meet:text(j.meet||''),key:String(j.race_key||'')});}
    for(const x of races){if(!x||x.relay)continue;const ids=[x.athlete_id,...(x.athlete_ids||[])].filter(Boolean).map(String);if(!ids.includes(String(a.id)))continue;if(Number(x.distance)!==D||strokeNorm(x.stroke)!==stroke)continue;
      const n=Math.round(D/50);let laps=[],rates=[];const rows=(x.race_report?.rows||[]).filter(r=>r&&r.split>0);
      if(D>=100&&rows.length===n&&rows.every((r,k)=>r.at===(k+1)*50)){laps=rows.map(r=>Math.round(r.split*100)/100);laps.calc=rows.map(r=>!!r.calc);rates=rows.map(r=>{const v=(r.rates||[]).map(Number).filter(Number.isFinite);return v.length?Math.round(v.reduce((t,y)=>t+y,0)/v.length*10)/10:null;});}
      else if(D>=100&&Array.isArray(x.coach_splits)&&x.coach_splits.length>=n&&x.coach_splits.slice(0,n).every(v=>secs(text(v))>0))laps=x.coach_splits.slice(0,n).map(v=>secs(text(v)));
      else{const t=(x.splits||[]).filter(y=>y&&Number(y.cumulative_seconds)>0).map(y=>({m:Number(y.distance),t:Number(y.cumulative_seconds)}));laps=lapsFrom(t,D);}
      if(!laps.length)continue;if(out.some(o=>o.key&&o.key===String(x.race_key||'')))continue;
      const srText=text(x.stroke_rate_notes||'');const srs=rates.some(v=>v)?rates.filter(v=>v).map(String):(srText.match(/\d{2}(?:\.\d)?/g)||[]);
      out.push({date:nzDate(x.created_at||x.updated_at),laps,sr:srs,meet:'',key:String(x.race_key||'')});}
    return out.sort((p,q)=>q.date.localeCompare(p.date));}
  function dropOf(laps,len,D){if(laps.length<2)return'';if(laps.length===2){const d=laps[1]-laps[0];return d>=1?`back half +${d.toFixed(1)}`:'';}
    const at=k=>laps.marks?laps.marks[k]:(k+1)*Number(len);
    // 400 and up: the slowest 50 once settled (after the first two) against his usual 50 in that race
    if(D>=400){const rest=laps.slice(2),med=rest.slice().sort((x,y)=>x-y)[Math.floor(rest.length/2)];let k=2;for(let j=2;j<laps.length;j++)if(laps[j]>laps[k])k=j;return laps[k]-med>=1?`slowest 50 ${fmt(laps[k])} at ${at(k)}m (usual ${fmt(med)})`:'';}
    // up to 200: the biggest step slower lap to lap; the first 50 has the dive, so the 2nd lap isn't judged against it
    let k=0,big=0;for(let j=2;j<laps.length;j++){const d=laps[j]-laps[j-1];if(d>big){big=d;k=j;}}
    if(!(big>=Math.max(0.8,laps[k-1]*0.025)))return'';return laps.marks?`dropped to ${fmt(laps[k])} at ${at(k)}m`:`${ORD(k+1)} ${len} dropped to ${fmt(laps[k])}`;}
  const statMemo=new Map();P.resetRaceStats=()=>statMemo.clear();
  function raceStat(a,ev){if(!a||!ev)return'';const key=`${a.id}|${ev.distance}|${ev.stroke}`;if(statMemo.has(key))return statMemo.get(key);let out='';
    try{const D=ev.distance,len=D<=50?'25':'50';
      // official swims (race-elements owns loading them)
      const off=(M.raceElements?.raceRows?.(a)||[]).filter(r=>Number(r.distance)===D&&strokeNorm(r.stroke)===ev.stroke).filter(r=>Date.parse(String(r.result_date||'').slice(0,10))>=Date.now()-365*864e5).map(r=>({date:String(r.result_date||'').slice(0,10),laps:lapsFrom(M.raceElements.splitsOf(r),D),time:Number(r.result_time_seconds)||0,meet:text(r.meets?.meet_name||'')})).sort((x,y)=>y.date.localeCompare(x.date));
      // his race reports of that event
      const mine=c=>[c?.athlete_id,c?.athleteId,...(c?.athlete_ids||[])].filter(Boolean).map(String).includes(String(a.id));
      const reps=(M.state?.captures||[]).filter(c=>mine(c)&&['shared','swimmer'].includes(String(c?.audience||''))&&/^meetobs-|·\s*E\d+\s*·/i.test(`${c?.id||''} ${c?.text_content||''}`)).map(c=>{const L=raceLessons(c),raw=text(c.text_content||'');const em=L.event.match(/^(\d+)/);return{L,raw,date:nzDate(c.created_at),d:em?Number(em[1]):0,key:String(metaOf(c)?.race_key||'')};}).filter(r=>r.d===D&&r.L.stroke===ev.stroke).sort((x,y)=>y.date.localeCompare(x.date));
      const rep=reps[0]||null,repLaps=rep?reportLaps(rep.raw.replace(/^.*?\s[—-]\s/s,''),D):[];
      // 12 Dec (Andy: "Splits can come from my spoken times if results not loaded or don't contain splits"): the newest
      // swim with splits wins; on the same day the official splits come first, then what he said at the meet, then his report text
      const said=spokenSwims(a,D,ev.stroke);const ok=l=>lapsOk(l,D,ev.stroke,a.sex);const cands=[...off.filter(x=>ok(x.laps)).map(x=>({...x,rank:0})),...said.filter(x=>ok(x.laps)).map(x=>({...x,rank:1})),...(rep&&ok(repLaps)?[{laps:repLaps,date:rep.date,meet:rep.L.meet,rank:2,key:rep.key}]:[])];
      const use=cands.sort((p,q)=>q.date.localeCompare(p.date)||p.rank-q.rank)[0]||null;
      if(use&&!use.meet){const same=reps.find(r=>r.date===use.date);if(same)use.meet=same.L.meet;}
      // stroke rates only from the same race as the splits (what he said at the meet, or his report of it)
      const sameSaid=use?said.find(x=>x.date===use.date&&x.sr.length):null;const srAll=use?.sr?.length?use.sr:sameSaid?sameSaid.sr:rep&&(!use||rep.date===use.date)?[...rep.raw.matchAll(/\bSR\s*~?\s*(\d{2}(?:\.\d)?(?:\s*\/\s*~?\s*\d{2}(?:\.\d)?)*)/gi)].flatMap(x=>x[1].split('/').map(y=>y.replace(/[~\s]/g,''))).filter(Boolean):[];
      // a long list of rates (a 1500) reads as where it started and finished
      const sr=srAll.length>6?[srAll[0],srAll[srAll.length-1]]:srAll;
      // the coach point from the report of the same race as the splits when there is one
      const pRep=(use&&reps.find(r=>(use.key&&r.key===use.key)||r.date===use.date&&(r.L.work.length||r.L.fix.length)))||rep;
      const point=pRep?(pRep.L.work[0]||pRep.L.fix[0]||''):'';
      const bits=[];if(use){const full=use.laps.length===Math.round(D/Number(len));const show=full&&use.laps.length<=8?use.laps.map((x,k)=>use.laps.calc?.[k]?`${fmt(x)} (worked out)`:fmt(x)).join(' · '):'';// 13 Dec: read against the race model (John Pike, race-pace.js) -- an IM leg by leg, never as a back-half fade
      const mr=window.MSOSEngines?.RacePace?.modelRead?.(use.laps,{distance:D,stroke:ev.stroke,sex:a.sex});const drop=mr?mr.headline:(ev.stroke==='IM'?'':dropOf(use.laps,len,D));if(show)bits.push(show);if(drop)bits.push(drop);}
      if(sr.length>1)bits.push(`SR ${sr.join(' → ')}`);else if(sr.length===1)bits.push(`SR ${sr[0]}`);
      // the coach point says which race it is from when that isn't the race whose splits are shown
      if(point)bits.push(`coach${use&&pRep.date!==use.date&&(pRep.L.meet||'')!==(use.meet||'')?` (${(pRep.L.meet||'').replace(/^\d{4}\s+/,'')||dayShort(pRep.date)})`:''}: ${point[0].toLowerCase()}${point.slice(1)}`);
      if(bits.length){const when=use?.date||rep?.date||'',where=(use?use.meet:rep?.L?.meet||'').replace(/^\d{4}\s+/,'');out=`Last ${D} ${STROKE_SHORT[ev.stroke]||ev.stroke}${where||when?` (${where||dayShort(when)})`:''}: ${bits.join(' · ')}`;}
    }catch{out='';}
    statMemo.set(key,out);return out;}
  P.raceStat=raceStat;P.raceEventOf=raceEventOf;
  // the official swims are loaded on demand (race-elements, cached 6 h); a pack waits up to 5 s per swimmer for them
  async function ensureRaces(a){const R=M.raceElements;if(!a?.id||!R?.loadSplits||!M.cloud?.ready?.())return;try{await Promise.race([R.loadSplits(a),new Promise(r=>setTimeout(r,5000))]);}catch{}}
  P.ensureRaces=ensureRaces;
  // 11 Dec 2026 (Andy: the parent should open it and think "he's sat down and written sessions for my child" -- "times
  // they have to hit", "things they're working on that are really clear", "what the main event is"). One swimmer's
  // focus for the front of their PDF and their email: their best events by points (PB and the next real milestone,
  // from the pathway owner via the swimmer view), and what they are working on -- ONLY what the coach has shared
  // with the swimmer (race-elements-ui portalWorkingOn, the same text the swimmer app shows), never private notes.
  // 11 Dec 2026 (Andy: "it takes a very long time to load"): the swimmer's focus was rebuilt (full training-history
  // view) for the cover AND every session page and every email part; now once per swimmer per build (30 s memo).
  const focusMemo=new Map();
  function swimmerFocus(a){const caps=M.state?.captures||[];const k=`${a?.id||''}|${caps.length}|${caps.reduce((m,c)=>String(c?.updated_at||'')>m?String(c.updated_at):m,'')}|${M.state?.settings?.evidenceRevision||0}`,hit=focusMemo.get(k);if(hit&&Date.now()-hit.at<30000)return hit.v;if(focusMemo.size>200)focusMemo.clear();const v=swimmerFocusBuild(a);focusMemo.set(k,{at:Date.now(),v});return v;}
  // the course a swimmer is training for: their squad's season plan covering today, its next target meet's course (else its last)
  // the course a swimmer is training for -- one owner: performance.js seasonCourse (also used for #1 stroke)
  function seasonCourse(a,date){try{return M.performanceEngine?.seasonCourse?.(a,M.state,date)||'';}catch{return'';}}
  P.seasonCourse=seasonCourse;
  function swimmerFocusBuild(a){let events=[],working=[];
    // 13 Dec 2026 (Andy: "why is it showing SC PBs ... we're training for LC nationals, that should be there from a cue from
    // the season plan"): the events and PBs are for the course of the swimmer's season target meet; short course only when the
    // plan names none or there are no PBs in that course yet
    const course=seasonCourse(a);
    try{const B=M.swimmerTrainingBG;const pick=c=>{const v=B?.viewFor?.(a,c?{course:c}:undefined);return(v?.performanceLinks||[]).filter(e=>Number(e?.pbSeconds)>0&&(!c||text(e.course).toUpperCase()===c));};let links=course?pick(course):[];if(!links.length)links=pick('');events=links.slice().sort((x,y)=>(Number(y.points)||0)-(Number(x.points)||0)).slice(0,3).map(e=>({event:text(e.event),course:text(e.course),pb:Number(e.pbSeconds),next:e.next&&Number(e.next.seconds)>0?{label:text(e.next.label),seconds:Number(e.next.seconds)}:null}));}catch{}
    try{const w=M.raceElementsUI?.portalWorkingOn?.(a);working=(w?.lines||[]).map(l=>({key:text(l.key),head:text(l.head),body:text(l.body),helps:text(l.helps)})).filter(l=>l.head&&!/^race-note:/.test(l.key)/* race points are read below, with the race they came from */&&!/·\s*E\d+\s*·|\bH\d+\s*L\d+\b/.test(l.head)&&l.head.split(/\s+/).length>=3).slice(0,3);}catch{}
    // His notes from the last 90 days on captures he SHARED (audience shared/swimmer -- the ones the swimmer app shows;
    // coach-only captures never). 11 Dec (Andy, on the test email: "I'd like to see notes from captures"): the swimmer
    // wording when there is one, otherwise his note on the capture, led by what it's about ("Breaststroke — ...").
    let notes=[];try{const cut=Date.now()-90*864e5,mine=c=>[c?.athlete_id,c?.athleteId,...(c?.athlete_ids||[])].filter(Boolean).map(String).includes(String(a.id));
      // 13 Dec 2026 (Thomas's PDF: "Backstroke: check your hand entry path • Time your rotation into the stroke • Work on: watch
      // your hand entry path • Work on: time your rotation into stroke"): a bulleted voice/video note says each thing twice -- the
      // cue and its "Work on:" echo. Keep the cues (first two), or the work-ons when there are no cues.
      const otherName=(()=>{const call=x=>globalThis.MSOSEngines?.Evidence?.callNames?.(x,M.state)||[text(x.full_name).split(' ')[0]],own=new Set(call(a).map(n=>n.toLowerCase())),l=[...new Set((M.state?.athletes||[]).flatMap(call).filter(n=>n.length>2&&!own.has(n.toLowerCase())))].map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));return l.length?new RegExp(`\\b(?:${l.join('|')})\\b`):null;})();const bullets=v=>{const raw=String(v||'');if(!/[•\n]/.test(raw))return text(raw);const items0=raw.split(/\s*(?:\n|•)\s*/).map(x=>x.trim().replace(/^[-–]\s*/,'')).filter(Boolean);/* 17 Dec 2026: 'William, continue kicking well' inside Luke's note lost the name and read as Luke's */const items=items0.filter(x=>!(otherName&&otherName.test(x)));if(items0.length<2)return text(raw);if(!items.length)return'';
        // 13 Dec (William's PDF: "William, focus on your hand entry in freestyle; good you've seen the video, keep thinking about it"):
        // the swimmer's name at the front goes, and a line with nothing to coach in it (no stroke, skill or technique) is left out
        const tidy=x=>{const y=x.replace(/^[A-Z][a-z]+,\s+(?=[a-z])/,'');return y?y[0].toUpperCase()+y.slice(1):y;},coachy=x=>{const k=keysOf(x);return k.strokes.size||k.topics.size;};
        const all=items.map(tidy).filter(coachy);if(!all.length)return text(raw);
        const work=all.filter(x=>/^work on:/i.test(x)).map(x=>tidy(x.replace(/^work on:\s*/i,''))),cues=all.filter(x=>!/^work on:/i.test(x));const pick=(cues.length?cues:work).slice(0,2);
        return pick.map((x,k)=>k?x[0].toLowerCase()+x.slice(1):x).join('; ').replace(/[.;]\s*;/g,';');};
      const short=v=>{v=bullets(v).replace(/^[•\-]\s*/gm,'').replace(/\s*\n\s*/g,'; ');if(v.length<=160)return v;const m=v.match(/^(.{20,160}?[.!?;])(\s|$)/);return m?m[1].replace(/;$/,''):'';};
      // a meet race note is the race report -- too long for a programme (11 Dec: "that's too much"); its first line only
      const noteOf=c=>{const n0=noteOf0(c);return n0?short(n0):'';};const noteOf0=c=>{const sw=text(c.swimmer_text);if(sw)return sw;/* 17 Dec 2026: on the phone a typed note is capture_note (note is the cloud column), so his typed notes never reached a PDF. A typed note goes in once it reads as a clean cue */const cn=text(c.capture_note),n=text(c.note)||(cn&&cn[0]!=='{'?(M.swimmerCues?.cleanLine?.(cn,{own:text(a.full_name).split(' ')[0]})?.text||''):''),lab=text(c.text_content||c.title);if(n)return lab&&lab.length<=40&&!n.toLowerCase().startsWith(lab.toLowerCase())?`${lab} — ${n}`:n;return lab.split(' ').length>=4?lab:'';};
      /* 12 Dec 2026 (Andy, on Seth's programme: "needs to actually comprehend the message ... not just random garble repeated, if
         there's not enough info there yet leave it"): a meet race report ("2026 Jasi Christmas Cracker · E76 · 1500 Freestyle · H3 L8 —
         splits ...") is race evidence for the race report, not a training focus, so it never goes in a programme. Only real coaching
         notes do, and only when the note says something whole; otherwise nothing is shown until there is. */
      const raceReport=c=>/^meetobs-/i.test(String(c?.id||''))||!!(c?.meet_id||c?.meetId||c?.meet_race_id)||/·\s*E\d+\s*·|\bH\d+\s*L\d+\b|\bsplits?\b.*\d+[.:]\d/i.test(String(c?.text_content||''));
      notes=(M.state?.captures||[]).filter(c=>mine(c)&&!raceReport(c)&&['shared','swimmer'].includes(String(c?.audience||''))&&Date.parse(c.created_at||c.createdAt||0)>=cut).sort((x,y)=>String(y.created_at||y.createdAt||'').localeCompare(String(x.created_at||x.createdAt||''))).map(c=>({id:String(c.id||''),text:noteOf(c),at:String(c.created_at||c.createdAt||'').slice(0,10)})).filter(n=>n.text);
      const seen=new Set();notes=notes.filter(n=>{const k=n.text.toLowerCase();if(seen.has(k)||n.text.split(/\s+/).length<3)return false;seen.add(k);return true;}).slice(0,5);}catch{}
    // the same note as a working-on line: keep his note (it is what goes on the sets), drop the line (12 Dec)
    working=working.filter(w=>!notes.some(n=>w.head.toLowerCase().includes(n.text.toLowerCase().slice(0,40))||n.text.toLowerCase().includes(w.head.toLowerCase().slice(0,40))));
    // a working-on line made from one capture is the same note again: keep the note in his words, drop the line
    {const ids=new Set(notes.map(n=>n.id));working=working.filter(w=>!(w.key.startsWith('clip:')&&ids.has(w.key.slice(5))));}
    // race reports: their coaching points (work-ons; else the problems seen) and one or two strengths, newest race first
    let racePoints=[],strengths=[];try{const cut=Date.now()-120*864e5,mine=c=>[c?.athlete_id,c?.athleteId,...(c?.athlete_ids||[])].filter(Boolean).map(String).includes(String(a.id));
      const races=(M.state?.captures||[]).filter(c=>mine(c)&&['shared','swimmer'].includes(String(c?.audience||''))&&/^meetobs-|·\s*E\d+\s*·/i.test(`${c?.id||''} ${c?.text_content||''}`)&&Date.parse(c.created_at||c.createdAt||0)>=cut).sort((x,y)=>String(y.created_at||'').localeCompare(String(x.created_at||''))).map(raceLessons);
      // 13 Dec ("Drive legs more" and "More drive from the legs" both listed): the same point in other words counts once --
      // compared on its main words, stemmed (legs/leg, driving/drive)
      const STOP=new Set(['more','the','a','an','and','or','your','you','to','of','in','on','through','with','for','be','get','keep','make','throughout','it','his','her','their','be','is','up','out','from','at','into']);
      const words=x=>new Set(x.toLowerCase().replace(/[^a-z ]+/g,' ').split(/\s+/).filter(w=>w&&!STOP.has(w)).map(w=>w.replace(/(ing|ed|es|s)$/,'')));
      const sameAs=(x,y)=>{const A=words(x),B=words(y);if(!A.size||!B.size)return false;let n=0;for(const w of A)if(B.has(w))n++;return n/Math.min(A.size,B.size)>=0.75;};
      const seen=new Set(),seenText=[],add=(arr,list,x,r)=>{const k=x.toLowerCase().replace(/[^a-z]+/g,' ').trim();if(seen.has(k)||seenText.some(y=>sameAs(x,y)))return;seen.add(k);seenText.push(x);list.push({text:x,from:r.event?r.event.replace('Freestyle','Free').replace('Backstroke','Back').replace('Breaststroke','Breast').replace('Butterfly','Fly'):'',meet:r.meet,stroke:r.stroke,at:r.at});};
      for(const r of races){for(const x of (r.work.length?r.work:r.fix).slice(0,2))add(null,racePoints,x,r);for(const x of r.good.slice(0,1))add(null,strengths,x,r);}
      racePoints=racePoints.slice(0,4);strengths=strengths.slice(0,2);}catch{}
    working=working.filter(w=>!racePoints.some(rp=>w.head.toLowerCase().includes(rp.text.toLowerCase().slice(0,30))));
    // shown first in "What we're working on": the race coaching points, then what is going well, then the rest
    const src=r=>[r.from&&`from the ${r.from}`,r.meet].filter(Boolean).join(', ');
    working=[...racePoints.map(r=>({key:'race',head:r.text,body:src(r),helps:''})),...strengths.map(r=>({key:'good',head:`Going well: ${r.text[0].toLowerCase()}${r.text.slice(1)}`,body:src(r),helps:''})),...working].slice(0,6);
    return{events,working,notes,racePoints,strengths};}
  P.swimmerFocus=swimmerFocus;
  function focusHtml(f){if(!f||(!f.events.length&&!f.working.length&&!(f.notes||[]).length))return'';
    const ev=f.events.map((e,i)=>`<div class="sp-ev${i===0?' main':''}"><small>${i===0?'Main event':'Event'}</small><b>${esc(e.event)}${e.course?` <i>${esc(e.course)}</i>`:''}</b><span>PB ${esc(clock(e.pb))}</span>${e.next?`<em>Next: ${esc(e.next.label)} ${esc(clock(e.next.seconds))} <i>(${esc((e.pb-e.next.seconds).toFixed(2))}s to go)</i></em>`:''}</div>`).join('');
    const wk=f.working.map(l=>`<li><b>${esc(l.head)}</b>${l.body?` — ${esc(l.body)}`:''}${l.helps?`<br><small>${esc(l.helps)}</small>`:''}</li>`).join('');
    const nt=(f.notes||[]).map(n=>`<li>${esc(n.text)} <small>${esc(dayShort(n.at))}</small></li>`).join('');
    return`<section class="sp-focus">${ev?`<div class="sp-evs">${ev}</div>`:''}${wk||nt?`<h3>What we're working on</h3><ul>${nt}${wk}</ul>`:''}</section>`;}
  function coverPage(heading,who,list,from,to,focus='',a=null){
    const metres=list.reduce((n,s)=>n+total(s),0);
    return`<article class="sp-pg sp-cover"><header class="sp-hero sp-hero-cover">${who?`<span class="sp-ava">${esc(initials(who))}</span>`:''}<div class="sp-hero-main"><small>${esc(`${dayShort(from)} – ${dayShort(to)}`)}</small><h1>${esc(heading)}</h1>${who?`<p class="sp-pg-who">${esc(who)}</p>`:''}</div></header><div class="sp-stats"><div><strong>${list.length}</strong><span>sessions</span></div><div><strong>${num(metres)}</strong><span>metres</span></div><div><strong>${num(list.length?metres/list.length:0)}</strong><span>avg per session</span></div></div><table><thead><tr><th>Day</th><th>Session</th><th>Metres</th></tr></thead><tbody>${list.map(s=>`<tr><td>${esc(dayShort(s.identity.date))}${s.identity.dayPart?` <small>${esc(s.identity.dayPart)}</small>`:''}</td><td>${esc(title(s))}</td><td>${num(total(s))}m</td></tr>`).join('')}</tbody></table>${focus}${onApp(a)?`<p class="sp-cover-app"><b>Your sessions are also on the swimmer app.</b> Open the link from your coach — each session is your own version, and you can tell your coach how it went.</p>`:''}</article>`;
  }
  P.squadPackHtml=({from,to,squads})=>{const list=sessionsBetween(from,to,squads);return list.length?coverPage('Holiday training',(squads||[]).join(' · '),list,from,to)+list.map(squadPage).join(''):'';};
  // One swimmer's pack (or several, one after another). Async: one session projection per turn, never one long freeze.
  // 14 Dec 2026: the "also on the swimmer app" line only for swimmers who have the app (most families don't yet)
  let appSet=null;const onApp=a=>!!(a&&appSet&&appSet.has(String(a.id)));
  async function loadAppSet(){try{appSet=await (M.swimmerInviteBN||M.swimmerInvite)?.appSwimmerIds?.()||appSet;}catch{}}
  P.swimmerPackHtml=async({from,to,squads,athleteIds,onProgress})=>{weekPlaced.clear();statMemo.clear();await loadAppSet();
    const X=M.swimmerInviteBN||M.swimmerInvite||null,project=X?.safeSession||null;
    const ids=new Set((athleteIds||[]).map(String)),ath=(M.state?.athletes||[]).filter(a=>ids.has(String(a.id)));
    const parts=[];let n=0;
    for(const a of ath){
      const mine=text(a.squad).toLowerCase().split(/[,/]+/).map(x=>x.trim()).filter(Boolean);
      const want=(squads||[]).length?(squads||[]).filter(q=>mine.includes(text(q).toLowerCase())):mine;
      const list=sessionsBetween(from,to,want.length?want:mine);
      if(!list.length)continue;
      await ensureRaces(a);
      const pages=[coverPage('Holiday training',a.full_name||'',list,from,to,focusHtml(swimmerFocus(a)),a)];
      for(const s of list){await yieldTurn();let v=null;try{v=project?project(a,s):null}catch{}pages.push(v?swimmerPage(a,s,v):noVersionPage(a,s,X));n++;try{onProgress?.({done:n,name:a.full_name||''})}catch{}}
      parts.push(pages.join(''));
    }
    return parts.join('');
  };

  // ---------- one swimmer's programme as an email (10 Dec 2026: "send individual programs ... in one go") ----------
  // Email programs strip <style> and most layout, so this is tables and inline styles only, in the same Deep Water
  // colours as the PDF and the swimmer app. Each swimmer's own version (safeSession), sessions of their own squads.
  function sessionsFor(a,from,to,squads){const mine=text(a.squad).toLowerCase().split(/[,/]+/).map(x=>x.trim()).filter(Boolean);const want=(squads||[]).length?(squads||[]).filter(q=>mine.includes(text(q).toLowerCase())):mine;return sessionsBetween(from,to,want.length?want:mine);}
  P.sessionsFor=sessionsFor;
  const E={navy:'#0A1626',card:'#0F2033',aqua:'#3DD6D0',aquaDark:'#0F8E8A',quiet:'#5A7084',warm:'#B8621B',line:'#D7E3EC',font:'font-family:Helvetica,Arial,sans-serif;'};
  function emailSession(a,s,v){const i=s.identity||{},metres=v?.metres||total(s);
    const noteMap=v?placeNotes(setNotesFor(a),v,a,s?.identity?.date):new Map();const statSeen=new Set();
    const blocks=v?(v.blocks||[]).map(b=>{let g=null;const out=[...(b.notes||[]).map(n=>({cue:n}))];for(const it of b.items||[]){const L=lineParts(it),gi=it.group||null;
        if(gi&&gi.id!==g?.id){const gm=(b.items||[]).filter(x=>x.group?.id===gi.id).reduce((t,x)=>t+(Number(x.metres)||0),0);out.push({rounds:`${gi.rounds} Rounds`,m:gm});}g=gi;
        const ev=raceEventOf(it),sk=ev?`${ev.distance}|${ev.stroke}`:'',stat=ev&&!statSeen.has(sk)?raceStat(a,ev):'';if(stat)statSeen.add(sk);out.push({main:(youngSwimmer(a)?plainLabel(it.label):it.label)||'Set',plain:youngSwimmer(a)?plainZoneLine(it):'',m:gi?Math.round((Number(it.metres)||0)/gi.rounds):it.metres,indent:!!gi,sub:[...L.extra,L.rest].filter(Boolean).join(' · '),cue:L.cues.join(' · '),tgt:L.tt,note:noteMap.get(it)||'',stat});}
      return{title:b.label||'Block',metres:b.metres,lines:out};}).map((b,_,all)=>{const stats=all.flatMap(x=>x.lines).filter(l=>l.stat).map(l=>coreOf(l.stat));if(stats.length)for(const l of b.lines)if(l.note&&stats.some(x=>x.includes(coreOf(l.note))))l.note='';return b;})
      :(s.blocks||[]).map(b=>({title:b.title||'Block',metres:blockMetres(b),lines:(b.items||[]).flatMap(it=>itemLines(it).map(l=>text(l)).filter(Boolean).map(l=>it.kind==='cue'?{cue:l}:{main:l}))}));
    const purpose=v?.purpose?uniq([text(v.purpose.system),text(v.purpose.sessionFocus),text(v.purpose.technical)]).join(' · '):brief(s);
    return`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 18px;border:1px solid ${E.line};border-radius:14px;${E.font}">
<tr><td style="background:${E.card};color:#EAF2F8;padding:12px 14px;border-radius:14px 14px 0 0"><div style="font-size:12px;color:#9FB3C8">${esc([dayLong(i.date),SLOT[i.dayPart]||i.dayPart,i.course].filter(Boolean).join(' · '))}</div><div style="font-size:17px;font-weight:bold;color:#EAF2F8">${esc(title(s))}</div></td><td align="right" style="background:${E.card};padding:12px 14px;border-radius:0 14px 0 0;white-space:nowrap"><span style="font-size:22px;font-weight:bold;color:${E.aqua}">${num(metres)}</span><span style="font-size:11px;color:#9FB3C8"> m</span></td></tr>
${purpose?`<tr><td colspan="2" style="padding:8px 14px 0;font-size:12px;color:#0F4F52">${esc(purpose)}</td></tr>`:''}
${blocks.map(b=>`<tr><td colspan="2" style="padding:10px 14px 2px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-left:4px solid ${E.aqua}"><tr><td style="padding:2px 8px;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#12304A">${esc(b.title)}</td><td align="right" style="padding:2px 8px;font-size:11px;font-weight:bold;color:${E.aquaDark}">${num(b.metres)}m</td></tr>${b.lines.map(l=>l.rounds?`<tr><td colspan="2" style="padding:5px 8px;font-size:15px;font-weight:900;letter-spacing:.02em;text-transform:uppercase;color:#0B3B52;background:#DDF4F3;border-left:4px solid ${E.aquaDark}">${esc(l.rounds)} <span style="font-weight:normal;text-transform:none;color:${E.quiet};font-size:12px">${num(l.m)}m</span></td></tr>`:l.cue&&!l.main?`<tr><td colspan="2" style="padding:1px 8px;font-size:12px;font-style:italic;color:${E.warm}">${esc(l.cue)}</td></tr>`:`<tr><td colspan="2" style="padding:2px 8px 2px ${l.indent?'18px':'8px'};font-size:14px;color:#0F2033"><b>${esc(l.main)}</b>${l.m?` <span style="font-size:12px;color:${E.quiet}">${num(l.m)}m</span>`:''}${l.sub?`<div style="font-size:12px;color:#33505F">${esc(l.sub)}</div>`:''}${l.cue?`<div style="font-size:12px;font-style:italic;color:${E.warm}">${esc(l.cue)}</div>`:''}${l.tgt?`<div style="margin-top:2px"><span style="display:inline-block;background:${E.card};color:${E.aqua};border-radius:6px;padding:2px 8px;font-size:12px;font-weight:bold">${esc(l.tgt)}</span></div>`:''}${l.plain?`<div style="margin-top:3px;font-size:12px;color:#3D4A5C;font-style:italic">${esc(l.plain)}</div>`:''}${l.stat?`<div style="margin-top:3px"><span style="display:inline-block;background:#E8F6F6;color:#0F4F52;border-radius:6px;padding:2px 8px;font-size:12px">${esc(l.stat)}</span></div>`:''}${l.note?`<div style="margin-top:3px"><span style="display:inline-block;background:#FFF4EA;color:#7A3F0E;border-radius:6px;padding:2px 8px;font-size:12px">Focus: ${esc(l.note)}</span></div>`:''}</td></tr>`).join('')}</table></td></tr>`).join('')}
<tr><td colspan="2" style="height:10px"></td></tr></table>`;}
  P.emailFor=async(a,{from,to,squads,intro='',heading='Holiday training'}={})=>{await loadAppSet();await ensureRaces(a);for(const k of [...statMemo.keys()])if(k.startsWith(`${a?.id||''}|`))statMemo.delete(k);weekPlaced.delete(a?.id||'');
    const X=M.swimmerInviteBN||null,project=X?.safeSession||null,list=sessionsFor(a,from,to,squads);if(!list.length)return null;
    const parts=[];let metres=0;for(const s of list){await yieldTurn();let v=null;try{v=project?project(a,s):null}catch{}if(!v)noVersionPage(a,s,X);metres+=Number(v?.metres||total(s))||0;parts.push(emailSession(a,s,v));}
    const first=text(a.preferred_name)||text(a.full_name).split(' ')[0]||'';intro=fillName(intro,a,first);
    const html=`<!doctype html><html><body style="margin:0;padding:0;background:#EEF3F7"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF3F7"><tr><td align="center" style="padding:16px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border-radius:18px;${E.font}">
<tr><td style="background:${E.navy};padding:22px 20px;border-radius:18px 18px 0 0"><div style="font-size:12px;color:#9FB3C8">${esc(`${dayShort(from)} – ${dayShort(to)}`)}</div><div style="font-size:26px;font-weight:bold;color:#EAF2F8">${esc(heading)}</div><div style="font-size:15px;font-weight:bold;color:#BFD3E4">${esc(a.full_name||'')}</div><div style="margin-top:10px;font-size:13px;color:#9FB3C8"><span style="font-size:20px;font-weight:bold;color:${E.aqua}">${list.length}</span> sessions &nbsp;·&nbsp; <span style="font-size:20px;font-weight:bold;color:${E.aqua}">${num(metres)}</span> metres</div></td></tr>
<tr><td style="padding:18px 20px 4px;font-size:15px;line-height:1.5;color:#0F2033">${intro?esc(intro).replace(/\n/g,'<br>'):`Hi ${esc(first)}, here's your programme. Each session is your own version.`}</td></tr>
${(()=>{const f=swimmerFocus(a);if(!f.events.length&&!f.working.length&&!f.notes.length)return'';const ev=f.events.map((e,i)=>`<tr><td style="padding:8px 12px;border-bottom:1px solid ${E.line}"><div style="font-size:11px;color:${E.quiet};text-transform:uppercase;letter-spacing:.06em">${i===0?'Main event':'Event'}</div><div style="font-size:16px;font-weight:bold;color:#0F2033">${esc(e.event)} <span style="font-weight:normal;color:${E.quiet};font-size:12px">${esc(e.course)}</span></div><div style="font-size:14px;color:#0F2033">PB <b style="color:${E.aquaDark}">${esc(clock(e.pb))}</b>${e.next?` &nbsp;·&nbsp; Next: ${esc(e.next.label)} <b>${esc(clock(e.next.seconds))}</b> <span style="color:${E.quiet}">(${esc((e.pb-e.next.seconds).toFixed(2))}s to go)</span>`:''}</div></td></tr>`).join('');const wk=f.notes.map(n=>`<li style="margin:0 0 6px">${esc(n.text)} <span style="color:${E.quiet};font-size:12px">${esc(dayShort(n.at))}</span></li>`).join('')+f.working.map(l=>`<li style="margin:0 0 6px"><b>${esc(l.head)}</b>${l.body?` — ${esc(l.body)}`:''}</li>`).join('');return`<tr><td style="padding:6px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${E.line};border-radius:14px">${ev}${wk?`<tr><td style="padding:10px 12px"><div style="font-size:13px;font-weight:bold;color:${E.warm};margin-bottom:6px">What we're working on</div><ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.45;color:#0F2033">${wk}</ul></td></tr>`:''}</table></td></tr>`;})()}<tr><td style="padding:10px 16px">${parts.join('')}</td></tr>
<tr><td style="padding:4px 20px 20px;font-size:12px;color:${E.quiet}">Reply to this email to reach your coach.${onApp(a)?' Your sessions are also on the swimmer app.':''}</td></tr>
</table></td></tr></table></body></html>`;
    const plain=[`${heading} — ${a.full_name||''}`,`${dayShort(from)} – ${dayShort(to)}`,'',intro||`Hi ${first}, here's your programme.`,'',...(()=>{const f=swimmerFocus(a);return[...f.events.map((e,i)=>`${i===0?'Main event':'Event'}: ${e.event} ${e.course} · PB ${clock(e.pb)}${e.next?` · Next: ${e.next.label} ${clock(e.next.seconds)}`:''}`),...(f.working.length||f.notes.length?['',"What we're working on:",...f.working.map(l=>`- ${l.head}${l.body?` — ${l.body}`:''}`),...f.notes.map(n=>`- ${n.text}`)]:[]),''];})(),...list.map(s=>`${dayShort(s.identity.date)} ${s.identity.dayPart||''} · ${title(s)} · ${num(total(s))}m\n${(s.blocks||[]).map(b=>`${b.title||'Block'}\n${(b.items||[]).flatMap(itemLines).map(l=>`  ${l.trim()}`).filter(l=>l.trim()).join('\n')}`).join('\n')}`),'','Reply to this email to reach your coach.'].join('\n');
    return{html,text:plain,sessions:list.length};
  };
  // Sends through supabase/functions/msos-send-programmes (head coach only; it looks up the addresses itself).
  const fnUrl=()=>`${String((M.store?.config?.()||g.MCLAY_CONFIG||{}).supabaseUrl||'').replace(/\/$/,'')}/functions/v1/msos-send-programmes`;
  async function callSend(body){const c=M.store?.config?.()||g.MCLAY_CONFIG||{},t=M.store?.auth?.()?.access_token;if(!t)throw new Error('Sign in first (Coach Hub › Coaches & devices).');
    const res=await fetch(fnUrl(),{method:'POST',headers:{apikey:c.supabaseAnonKey,Authorization:`Bearer ${t}`,'Content-Type':'application/json'},body:JSON.stringify({organisation_id:M.cloud?.org?.()||M.state?.settings?.organisationId||'',...body})});
    const d=await res.json().catch(()=>({}));if(!res.ok){const e=new Error(d?.message||d?.error||`Send failed (${res.status})`);e.code=d?.error;throw e;}return d;}
  P.emailReady=()=>callSend({check:true}).then(d=>!!d.ready).catch(()=>null);
  // 15 Dec 2026: pdf (default on) also attaches the swimmer's own pages as a PDF; then each swimmer goes in its own call
  // (the file makes the request large). A swimmer whose PDF can't be made still gets the email, and is named.
  P.emailProgrammes=async({athletes,from,to,squads,audience='parents',subject,subjectFor,intro,onProgress,pdf=true,test=false})=>{
    const items=[],skipped=[],noPdf=[];let i=0;
    for(const a of athletes){i++;try{onProgress?.({stage:'build',done:i,total:athletes.length,name:a.full_name||''})}catch{}const e=await P.emailFor(a,{from,to,squads,intro});if(!e){skipped.push(a.full_name);continue;}
      const item={athlete_id:String(a.id),audience,subject:(subjectFor&&subjectFor(a))||subject||`Holiday training: ${a.full_name}`,html:e.html,text:e.text};
      if(pdf){try{onProgress?.({stage:'pdf',done:i,total:athletes.length,name:a.full_name||''})}catch{}try{const f=await P.pdfFor(a,{from,to,squads});if(f){item.pdf=M.packPdf.base64(f.bytes);item.pdf_name=f.name;}else noPdf.push(a.full_name);}catch(err){noPdf.push(a.full_name);try{M.freezeLog?.note?.('pack-pdf',String(err?.message||err).slice(0,200));}catch{}}
        // send each as soon as it's made, so the phone never holds every file at once
        try{onProgress?.({stage:'send',done:i-1,total:athletes.length,name:a.full_name||''})}catch{}const r=await callSend({items:[item],...(test?{test:true}:{})});items.push({athlete_id:item.athlete_id,sentWith:r.results||[]});if(test)break;continue;}
      items.push(item);if(test)break;}
    const results=[];
    if(pdf)for(const it of items)results.push(...(it.sentWith||[]));
    else for(let k=0;k<items.length;k+=40){try{onProgress?.({stage:'send',done:k,total:items.length})}catch{}const r=await callSend({items:items.slice(k,k+40),...(test?{test:true}:{})});results.push(...(r.results||[]));}
    const by=st=>results.filter(r=>r.status===st);const name=id=>(M.state?.athletes||[]).find(a=>String(a.id)===String(id))?.full_name||id;
    return{sent:by('sent').length,failed:by('failed').map(r=>name(r.athlete_id)),noAddress:by('no_address').map(r=>name(r.athlete_id)),noSessions:skipped,noPdf,error:by('failed')[0]?.error||''};
  };

  // 15 Dec 2026 (Andy: "can i have the sessions send as a pdf attachment not just the email body?"): the swimmer's own
  // pages, as on the Swimmer PDF, made into a file on the phone by engines/pack-pdf.js.
  P.pdfFor=async(a,{from,to,squads,onPage}={})=>{if(!M.packPdf)throw new Error('PDF maker not loaded');
    const html=await P.swimmerPackHtml({from,to,squads,athleteIds:[a.id]});if(!html||!/sp-pg/.test(html))return null;
    const bytes=await M.packPdf.fromPages(()=>{ensureStyle();const root=document.createElement('div');root.id='msos-pdf-root';root.setAttribute('aria-hidden','true');
      root.style.cssText='position:fixed;left:-20000px;top:0;width:794px;background:#fff;z-index:-1;pointer-events:none';
      root.innerHTML=`<div class="sp-print-pages" style="max-width:none;margin:0;padding:0">${html}</div>`;document.body.append(root);
      return{root,pages:[...root.querySelectorAll('.sp-pg')],close:()=>root.remove()};},{onPage});
    const name=`${String(a.full_name||'Programme').replace(/[^\w .-]+/g,' ').replace(/\s+/g,' ').trim()} programme ${from}${to&&to!==from?` to ${to}`:''}.pdf`;
    return{bytes,name};};
  // ---------- print view ----------
  const CSS=`#msos-print-root{position:fixed;inset:0;z-index:99990;background:#0A1626;overflow:auto;-webkit-overflow-scrolling:touch}
#msos-print-root .sp-print-bar{position:sticky;top:0;z-index:2;display:flex;gap:8px;align-items:center;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;background:#12233A;border-bottom:1px solid #1F3A57;color:#EAF2F8}
#msos-print-root .sp-print-bar b{flex:1;font-size:14px}#msos-print-root .sp-print-bar button{border:0;border-radius:12px;padding:10px 14px;font-weight:700;font-size:14px}
#msos-print-root .sp-print-bar [data-print-go]{background:#3DD6D0;color:#06101C}#msos-print-root .sp-print-bar [data-print-close]{background:#1F3A57;color:#EAF2F8}
#msos-print-root .sp-print-pages{max-width:800px;margin:14px auto;padding:0 10px}
.sp-pg{background:#fff;color:#0F2033;font:13px/1.4 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:0 0 16px;margin:0 0 14px;border-radius:22px;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sp-pg h1,.sp-pg h2,.sp-pg h3{font-family:"Space Grotesk",Inter,system-ui,sans-serif;letter-spacing:-.01em}
.sp-hero{display:flex;align-items:center;gap:14px;background:#0A1626;background-image:linear-gradient(135deg,#12304A 0%,#0A1626 70%);color:#EAF2F8;padding:18px 20px;margin:0 0 12px}
.sp-hero small{color:#9FB3C8;font-size:12px;font-weight:600;letter-spacing:.02em}.sp-hero h2{margin:3px 0 0;font-size:21px;line-height:1.15;color:#EAF2F8}.sp-hero h1{margin:4px 0 0;font-size:30px;line-height:1.1;color:#EAF2F8}
.sp-hero-main{flex:1;min-width:0}.sp-pg-who{margin:4px 0 0;font-weight:700;font-size:14px;color:#BFD3E4}.sp-pg-who em{font-style:normal;font-weight:600;color:#FFB37A;font-size:12px;margin-left:6px}
.sp-ava{width:46px;height:46px;flex:0 0 46px;border-radius:50%;background:#12304A;border:1px solid #2A5577;color:#3DD6D0;display:flex;align-items:center;justify-content:center;font:700 16px "Space Grotesk",Inter,sans-serif}
.sp-hero-m{text-align:right}.sp-hero-m strong{display:block;font:700 30px/1 "Space Grotesk",Inter,sans-serif;color:#3DD6D0}.sp-hero-m span{font-size:11px;color:#9FB3C8;text-transform:uppercase;letter-spacing:.08em}
.sp-pg>.sp-chips,.sp-pg>.sp-pg-block,.sp-pg>.sp-pg-note,.sp-cover>.sp-stats,.sp-cover>table,.sp-cover>.sp-cover-app{margin-left:20px;margin-right:20px}
.sp-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.sp-chips span{background:#E8F8F7;color:#0F4F52;border-radius:999px;padding:3px 10px;font-size:11.5px;font-weight:600}.sp-chips .lbl{background:#0F2033;color:#3DD6D0}
.sp-pg-note{color:#5A7084;font-size:12px}
.sp-pg-block{margin-bottom:10px;border:1px solid #D7E3EC;border-left:4px solid #3DD6D0;border-radius:14px;padding:8px 12px 6px;break-inside:avoid}
.sp-pg-block h3{display:flex;justify-content:space-between;margin:0 0 5px;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:#12304A}.sp-pg-block h3 span:last-child{color:#0F8E8A}
.sp-pg-lines p{margin:2px 0}.sp-pg-lines p.cue{color:#B8621B;font-style:italic}.sp-pg-item{margin:0 0 6px;break-inside:avoid}.sp-pg-item b{font-size:13.5px}.sp-pg-item .m{color:#5A7084;font-size:12px;margin-left:4px}
.sp-pg-item .sub{color:#33505F;font-size:12px;margin-left:10px}.sp-pg-item .cue{margin-left:10px;font-size:12px}
.sp-pg-item .tgt{margin:3px 0 0 10px}.sp-pg-item .tgt span{display:inline-block;background:#0F2033;color:#3DD6D0;border-radius:8px;padding:2px 8px;font:700 12px "Space Grotesk",Inter,sans-serif}
.sp-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}.sp-stats div{background:#0F2033;border-radius:14px;padding:10px 12px}.sp-stats strong{display:block;font:700 22px/1.1 "Space Grotesk",Inter,sans-serif;color:#3DD6D0}.sp-stats span{font-size:11px;color:#9FB3C8;text-transform:uppercase;letter-spacing:.06em}
.sp-cover table{width:calc(100% - 40px);border-collapse:collapse;font-size:13px}.sp-cover th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#5A7084;padding:6px;border-bottom:2px solid #0F2033}
.sp-cover td{padding:6px;border-bottom:1px solid #E1EAF0}.sp-cover td small{color:#5A7084}.sp-cover td:last-child,.sp-cover th:last-child{text-align:right;white-space:nowrap;font-weight:700;color:#0F8E8A}
.sp-cover>.sp-focus{margin-left:14px;margin-right:14px}
.sp-focus{margin-top:14px}.sp-evs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.sp-ev{border:1px solid #D7E3EC;border-radius:14px;padding:9px 11px;display:flex;flex-direction:column;gap:2px}
.sp-ev.main{background:#0A1626;color:#EAF2F8;border-color:#0A1626}.sp-ev small{font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:#5A7084}.sp-ev.main small{color:#9FB3C8}
.sp-ev b{font-size:14px}.sp-ev b i{font-style:normal;font-weight:normal;font-size:11px;opacity:.7}.sp-ev span{font-size:15px;font-weight:800;color:#0F8E8A}.sp-ev.main span{color:#3DD6D0}.sp-ev em{font-style:normal;font-size:11.5px}.sp-ev em i{font-style:normal;opacity:.7}
.sp-focus h3{margin:12px 0 6px;font-size:13px;color:#B8621B}.sp-focus ul{margin:0;padding-left:18px;font-size:12.5px;line-height:1.45}.sp-focus li small{color:#5A7084}
.sp-report>.sp-stats{grid-template-columns:repeat(4,1fr)}
.sp-rp-intro{margin:14px 14px 0;font-size:13.5px;line-height:1.5}.sp-rp-story{margin:10px 14px 0;font-size:13px;color:#34485A}.sp-rp-story p{margin:3px 0}
.sp-report .sp-focus{margin-left:14px;margin-right:14px}.sp-rp-h{margin:16px 14px 6px;font-size:13px;color:#B8621B}.sp-rp-h small{color:#5A7084;font-weight:normal}
.sp-report>table{margin-left:14px;margin-right:14px;width:calc(100% - 28px)}.sp-rp-pb{background:#3DD6D0;color:#0A1626;border-radius:8px;padding:1px 6px;font-size:10.5px;font-weight:800}
.sp-rp-goal{margin:12px 14px 0;padding:10px 12px;border-radius:14px;background:#0F2033;color:#EAF2F8;display:flex;flex-direction:column;gap:2px}.sp-rp-goal small{font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:#9FB3C8}.sp-rp-goal b{font-size:15px}.sp-rp-goal span{font-size:12px;color:#BFD3E4}.sp-rp-goal em{font-style:normal;color:#3DD6D0;font-weight:700;font-size:13px}
.sp-rp-bar{display:grid;grid-template-columns:150px 1fr 44px;gap:8px;align-items:center;margin:4px 14px;font-size:12.5px}.sp-rp-bar i{height:9px;background:#EEF3F7;border-radius:6px;overflow:hidden}.sp-rp-bar i b{display:block;height:100%;background:#3DD6D0}.sp-rp-bar em{font-style:normal;text-align:right;font-weight:700}
.sp-rp-ul{margin:0 14px;padding-left:18px;font-size:12.5px;line-height:1.45}.sp-rp-quiet{margin:6px 14px;font-size:11.5px;color:#5A7084}.sp-rp-foot{margin-top:16px}
/* 15 Dec 2026 (Andy, from Kaleb: the round counts were too small -- "bolder, bigger, clearer") */.sp-rounds{margin:10px 0 3px;padding:4px 8px;font-weight:900;font-size:15px;letter-spacing:.02em;text-transform:uppercase;color:#0B3B52;background:#DDF4F3;border-left:4px solid #0F8E8A;border-radius:3px;display:flex;justify-content:space-between;align-items:baseline}.sp-rounds .m{font-size:12px;font-weight:700;text-transform:none;color:#0F8E8A}.sp-pg-item.in-rounds{border-left:3px solid #3DD6D0;padding-left:8px;margin-left:2px}
.sp-pg-warn{color:#8A3B12!important;background:#FFF1E6;border-radius:6px;padding:3px 8px}
.sp-plain{margin:3px 0 0;font-size:12px;color:#3D4A5C;font-style:italic}
.sp-racestat{margin:3px 0 2px;font-size:11.5px;color:#0F4F52;background:#E8F6F6;border-radius:8px;padding:3px 8px;display:table}
.sp-setnote{margin:3px 0 0;font-size:11.5px;color:#7A3F0E;background:#FFF4EA;border-radius:8px;padding:3px 8px;display:inline-block}
.sp-cover-app{margin-top:14px;padding:10px 12px;border-radius:14px;background:#FFF4EA;color:#7A3F0E;font-size:12.5px}.sp-cover-app b{color:#7A3F0E}
@media print{@page{size:A4;margin:10mm}body.msos-printing>*:not(#msos-print-root){display:none!important}body.msos-printing,html:has(body.msos-printing){background:#fff!important}
#msos-print-root{position:static!important;overflow:visible!important;background:#fff!important}#msos-print-root .sp-print-bar{display:none!important}
#msos-print-root .sp-print-pages{max-width:none;margin:0;padding:0}.sp-pg{border-radius:0;margin:0;break-after:page;page-break-after:always}.sp-pg:last-child{break-after:auto;page-break-after:auto}.sp-hero{border-radius:16px}}`;
  function ensureStyle(){if(document.getElementById('msos-print-style'))return;const st=document.createElement('style');st.id='msos-print-style';st.textContent=CSS;document.head.append(st);}
  P.showPrintView=(html,label)=>{
    ensureStyle();document.getElementById('msos-print-root')?.remove();
    const root=document.createElement('div');root.id='msos-print-root';
    root.innerHTML=`<div class="sp-print-bar"><b>${esc(label||'Sessions')}</b><button type="button" data-print-close>Close</button><button type="button" data-print-go>Save as PDF / Print</button></div><div class="sp-print-pages">${html}</div>`;
    document.body.append(root);document.body.classList.add('msos-printing');
    const prevTitle=document.title;
    const close=()=>{root.remove();document.body.classList.remove('msos-printing');document.title=prevTitle;};
    root.querySelector('[data-print-close]').onclick=close;
    // The file name the phone suggests for "Save as PDF" comes from the page title.
    root.querySelector('[data-print-go]').onclick=()=>{document.title=String(label||'Sessions').replace(/[^\w .-]+/g,' ').replace(/\s+/g,' ').trim();try{g.print();}catch{}setTimeout(()=>{document.title=prevTitle},1500);};
    return{root,close};
  };

  // ---------- Coach Hub screen ----------
  // 10 Dec 2026 (Andy: "send individual programs to all swimmers, a squad or a group or individuals in one go"): one
  // "who gets it" choice -- everyone in the ticked squads, or picked swimmers (saved as named groups on this phone) --
  // drives the Swimmer PDF, the swimmers' app send and the email send alike.
  const GROUPS_KEY='msos_send_groups_v1';
  const readGroups=()=>{try{const v=JSON.parse(localStorage.getItem(GROUPS_KEY)||'{}');return v&&typeof v==='object'?v:{}}catch{return{}}};
  const writeGroups=v=>{try{localStorage.setItem(GROUPS_KEY,JSON.stringify(v))}catch{}};
  let ui={from:'',to:'',squads:null,mode:'squads',picked:new Set(),find:'',audience:'parents',subject:'',intro:''};
  // =====================================================================================================================
  // 11 Dec 2026 -- SWIMMER REPORTS. Andy: "for a monthly report or a season report, I could just go generate individual
  // reports ... a report on little Johnny and all of his races and all of his trainings and what we've been working on
  // ... what he has done, what he hasn't done, what his goals are ... a beautiful looking report ... the branding is on
  // point". One page per swimmer in the same Deep Water look as the programmes, and the same as an email. Every number
  // comes from its owner (swimmer-report.js builds the period; pathway via swimmerFocus; goals via swimmer-goals.js), in
  // the SWIMMER-SAFE wording (swimmer:true -- shared coaching only, meet notes in the swimmer's positive version).
  // =====================================================================================================================
  function reportFor(a,{from,to,label}){const R=M.swimmerReport;if(!R?.build)return null;const rep=R.build(a,{range:{start:from,end:to,label},swimmer:true});const focus=swimmerFocus(a);
    let goal=null;try{const g=M.swimmerGoals?.get?.(a.id)?.goal;if(g&&Number(g.seconds)>0){const ev=`${g.distance} ${g.stroke}`;const pb=focus.events.find(e=>e.event.toLowerCase()===ev.toLowerCase()&&(!g.course||e.course===g.course))?.pb||null;goal={event:ev,course:g.course||'',seconds:Number(g.seconds),label:text(g.label),pb};}}catch{}
    return{rep,focus,goal};}
  P.reportFor=reportFor;
  const pct=(x)=>Math.max(2,Math.min(100,Number(x)||0));
  // 20 Dec 2026 (Andy: detailed reporting everywhere): each zone's parts, same words as the coach reports
  const partLines=x=>(x.parts||[]).map(p=>M.dosageEngine?.partText?M.dosageEngine.partText(p,x.group):`${p.label} ${p.metres}m`);
  function reportPage(a,r,{from,to,heading,intro}){intro=fillName(intro,a,text(a.preferred_name)||text(a.full_name).split(' ')[0]||'');const rep=r.rep,t=rep.training,f=r.focus;const races=rep.racing.races,bests=races.filter(x=>x.best);
    const attended=t.missed?`<div><strong>${t.sessions}/${t.sessions+t.missed}</strong><span>sessions attended</span></div>`:`<div><strong>${t.sessions}</strong><span>sessions</span></div>`;
    return`<article class="sp-pg sp-cover sp-report"><header class="sp-hero sp-hero-cover"><span class="sp-ava">${esc(initials(a.full_name))}</span><div class="sp-hero-main"><small>${esc(`${dayShort(from)} – ${dayShort(to)}`)}</small><h1>${esc(heading)}</h1><p class="sp-pg-who">${esc(a.full_name||'')}${a.squad?` · ${esc(a.squad)}`:''}</p></div></header>
<div class="sp-stats">${attended}<div><strong>${(t.metres/1000).toFixed(1)}</strong><span>km swum</span></div><div><strong>${races.length}</strong><span>races</span></div><div><strong>${bests.length}</strong><span>new PBs</span></div></div>`+`${intro?`<p class="sp-rp-intro">${esc(intro).replace(/\n/g,'<br>')}</p>`:''}${rep.story.length?`<div class="sp-rp-story">${rep.story.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`:''}
${focusHtml({events:f.events,working:[],notes:[]})}
${r.goal?`<div class="sp-rp-goal"><small>Goal</small><b>${esc(r.goal.event)} ${esc(r.goal.course)} · ${esc(clock(r.goal.seconds))}</b>${r.goal.label?`<span>${esc(r.goal.label)}</span>`:''}${r.goal.pb?`<em>PB ${esc(clock(r.goal.pb))} · ${esc(Math.max(0,r.goal.pb-r.goal.seconds).toFixed(2))}s to go</em>`:''}</div>`:''}
${races.length?`<h3 class="sp-rp-h">Races</h3><table><thead><tr><th>Date</th><th>Event</th><th>Time</th></tr></thead><tbody>${races.map(x=>`<tr><td>${esc(dayShort(x.date))}${x.meet?` <small>${esc(x.meet)}</small>`:''}</td><td>${esc(x.event)} <small>${esc(x.course||'')}</small></td><td><b>${esc(x.time)}</b>${x.best?' <span class="sp-rp-pb">PB</span>':''}</td></tr>`).join('')}</tbody></table>`:''}
${rep.racing.notes.length?`<h3 class="sp-rp-h">From the meets</h3><ul class="sp-rp-ul">${rep.racing.notes.map(x=>`<li><b>${esc(x.title)}</b><br><small>${esc(x.note)}</small></li>`).join('')}</ul>`:''}
${t.rushton.length?`<h3 class="sp-rp-h">Training <small>what was swum, by energy system</small></h3>${t.rushton.map(x=>`<div class="sp-rp-bar"><span>${esc(x.group)}</span><i><b style="width:${pct(x.pct)}%"></b></i><em>${x.pct}%</em></div>${partLines(x).map(l=>`<p class="sp-rp-quiet sp-rp-part">${esc(l)}</p>`).join('')}`).join('')}${t.strokes.length?`<p class="sp-rp-quiet">Strokes: ${t.strokes.map(x=>`${esc(x.stroke)} ${x.pct}%`).join(' · ')}</p>`:''}`:''}${t.dryland?`<p class="sp-rp-quiet">Dryland in sessions: ${esc(t.dryland)}</p>`:''}${t.drylandLogged?`<p class="sp-rp-quiet">Dryland &amp; gym logged: ${esc(t.drylandLogged)}</p>`:''}
${rep.tests.length?`<h3 class="sp-rp-h">Test sets</h3><table><tbody>${rep.tests.map(x=>`<tr><td>${esc(dayShort(x.date))}</td><td>${esc(x.name)}</td><td><b>${esc(x.time)}</b>${x.change!=null?` <small>${x.change<0?'−':'+'}${Math.abs(x.change).toFixed(1)}s</small>`:''}</td></tr>`).join('')}</tbody></table>`:''}
${f.working.length||f.notes.length?`<section class="sp-focus"><h3>What we're working on</h3><ul>${f.working.map(l=>`<li><b>${esc(l.head)}</b>${l.body?` — ${esc(l.body)}`:''}</li>`).join('')}${f.notes.map(n=>`<li>${esc(n.text)} <small>${esc(dayShort(n.at))}</small></li>`).join('')}</ul></section>`:''}
<p class="sp-rp-quiet sp-rp-foot">Built by McLay Swimming from the Roll, sessions, results, test sets and coaching notes. Times are official or coach-recorded; nothing is estimated.</p></article>`;}
  P.reportPackHtml=async({from,to,athleteIds,heading='Swimmer report',intro='',onProgress})=>{try{await M.drylandLogs?.pullSoon?.(5*60e3);}catch{}/* 20 Dec 2026: swimmer-logged dryland */const ids=new Set((athleteIds||[]).map(String));const ath=(M.state?.athletes||[]).filter(a=>ids.has(String(a.id)));const out=[];let n=0;
    for(const a of ath){await yieldTurn();const r=reportFor(a,{from,to});if(!r)continue;out.push(reportPage(a,r,{from,to,heading,intro}));n++;try{onProgress?.({done:n,total:ath.length,name:a.full_name||''})}catch{}}return out.join('');};
  P.reportEmailFor=(a,{from,to,heading='Swimmer report',intro=''}={})=>{const r=reportFor(a,{from,to});if(!r)return null;const rep=r.rep,t=rep.training,f=r.focus,races=rep.racing.races;const first=text(a.preferred_name)||text(a.full_name).split(' ')[0]||'';intro=fillName(intro,a,first);
    const row=(k,v)=>`<tr><td style="padding:6px 0;color:${E.quiet};font-size:13px">${k}</td><td style="padding:6px 0;text-align:right;font-size:14px;color:#0F2033">${v}</td></tr>`;
    const box=(title,inner)=>`<tr><td style="padding:8px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${E.line};border-radius:14px"><tr><td style="padding:12px 14px"><div style="font-size:13px;font-weight:bold;color:${E.warm};margin-bottom:6px">${title}</div>${inner}</td></tr></table></td></tr>`;
    const html=`<!doctype html><html><body style="margin:0;padding:0;background:#EEF3F7"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF3F7"><tr><td align="center" style="padding:16px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border-radius:18px;${E.font}">
<tr><td style="background:${E.navy};padding:22px 20px;border-radius:18px 18px 0 0"><div style="font-size:12px;color:#9FB3C8">${esc(`${dayShort(from)} – ${dayShort(to)}`)}</div><div style="font-size:26px;font-weight:bold;color:#EAF2F8">${esc(heading)}</div><div style="font-size:15px;font-weight:bold;color:#BFD3E4">${esc(a.full_name||'')}</div><div style="margin-top:10px;font-size:13px;color:#9FB3C8"><span style="font-size:20px;font-weight:bold;color:${E.aqua}">${t.sessions}</span> sessions &nbsp;·&nbsp; <span style="font-size:20px;font-weight:bold;color:${E.aqua}">${(t.metres/1000).toFixed(1)}</span> km &nbsp;·&nbsp; <span style="font-size:20px;font-weight:bold;color:${E.aqua}">${races.length}</span> races &nbsp;·&nbsp; <span style="font-size:20px;font-weight:bold;color:${E.aqua}">${races.filter(x=>x.best).length}</span> PBs</div></td></tr>
<tr><td style="padding:18px 20px 4px;font-size:15px;line-height:1.5;color:#0F2033">${intro?esc(intro).replace(/\n/g,'<br>'):`Here's ${esc(first)}'s report.`}${rep.story.length?`<div style="margin-top:8px;color:#34485A">${rep.story.map(l=>esc(l)).join(' ')}</div>`:''}</td></tr>
${f.events.length?box('Events &amp; PBs',`<table role="presentation" width="100%">${f.events.map((e,i)=>row(`${i===0?'<b style="color:#0F2033">Main event</b> · ':''}${esc(e.event)} ${esc(e.course)}`,`PB <b style="color:${E.aquaDark}">${esc(clock(e.pb))}</b>${e.next?`<br><span style="font-size:12px;color:${E.quiet}">Next: ${esc(e.next.label)} ${esc(clock(e.next.seconds))} (${esc((e.pb-e.next.seconds).toFixed(2))}s)</span>`:''}`)).join('')}</table>`):''}
${r.goal?box('Goal',`<div style="font-size:16px;font-weight:bold;color:#0F2033">${esc(r.goal.event)} ${esc(r.goal.course)} · ${esc(clock(r.goal.seconds))}</div>${r.goal.label?`<div style="font-size:13px;color:${E.quiet}">${esc(r.goal.label)}</div>`:''}${r.goal.pb?`<div style="font-size:13px">PB ${esc(clock(r.goal.pb))} · ${esc(Math.max(0,r.goal.pb-r.goal.seconds).toFixed(2))}s to go</div>`:''}`):''}
${races.length?box('Races',`<table role="presentation" width="100%">${races.map(x=>row(`${esc(dayShort(x.date))} · ${esc(x.event)} ${esc(x.course||'')}`,`<b>${esc(x.time)}</b>${x.best?` <span style="background:${E.aqua};color:#0A1626;border-radius:8px;padding:1px 6px;font-size:11px;font-weight:bold">PB</span>`:''}`)).join('')}</table>`):''}
${t.rushton.length?box('Training',`<table role="presentation" width="100%">${t.rushton.map(x=>row(esc(x.group),`${x.pct}%`)+partLines(x).map(l=>`<tr><td colspan="2" style="padding:0 0 4px 10px;font-size:12px;color:${E.quiet}">${esc(l)}</td></tr>`).join('')).join('')}</table>${t.strokes.length?`<div style="font-size:12px;color:${E.quiet};margin-top:6px">Strokes: ${t.strokes.map(x=>`${esc(x.stroke)} ${x.pct}%`).join(' · ')}</div>`:''}${t.dryland?`<div style="font-size:12px;color:${E.quiet};margin-top:6px">Dryland in sessions: ${esc(t.dryland)}</div>`:''}${t.drylandLogged?`<div style="font-size:12px;color:${E.quiet};margin-top:6px">Dryland &amp; gym logged: ${esc(t.drylandLogged)}</div>`:''}`):''}
${rep.tests.length?box('Test sets',`<table role="presentation" width="100%">${rep.tests.map(x=>row(`${esc(dayShort(x.date))} · ${esc(x.name)}`,`<b>${esc(x.time)}</b>${x.change!=null?` <span style="color:${E.quiet};font-size:12px">${x.change<0?'−':'+'}${Math.abs(x.change).toFixed(1)}s</span>`:''}`)).join('')}</table>`):''}
${f.working.length||f.notes.length?box("What we're working on",`<ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.45;color:#0F2033">${f.working.map(l=>`<li style="margin:0 0 6px"><b>${esc(l.head)}</b>${l.body?` — ${esc(l.body)}`:''}</li>`).join('')}${f.notes.map(n=>`<li style="margin:0 0 6px">${esc(n.text)}</li>`).join('')}</ul>`):''}
<tr><td style="padding:8px 20px 20px;font-size:12px;color:${E.quiet}">Reply to this email to reach your coach.</td></tr>
</table></td></tr></table></body></html>`;
    const plain=[`${heading} — ${a.full_name||''}`,`${dayShort(from)} – ${dayShort(to)}`,'',intro||`Here's ${first}'s report.`,...rep.story,'',...f.events.map((e,i)=>`${i===0?'Main event':'Event'}: ${e.event} ${e.course} · PB ${clock(e.pb)}${e.next?` · Next: ${e.next.label} ${clock(e.next.seconds)}`:''}`),...(races.length?['','Races:',...races.map(x=>`- ${x.date} ${x.event} ${x.course||''} ${x.time}${x.best?' (PB)':''}`)]:[]),...(f.working.length||f.notes.length?['',"What we're working on:",...f.working.map(l=>`- ${l.head}${l.body?` — ${l.body}`:''}`),...f.notes.map(n=>`- ${n.text}`)]:[]),'','Reply to this email to reach your coach.'].join('\n');
    return{html,text:plain};};
  P.emailReports=async({athletes,from,to,audience='parents',subjectFor,heading,intro,test=false,onProgress})=>{const items=[];let i=0;for(const a of athletes){i++;await yieldTurn();try{onProgress?.({stage:'build',done:i,total:athletes.length,name:a.full_name||''})}catch{}const e=P.reportEmailFor(a,{from,to,heading,intro});if(!e)continue;items.push({athlete_id:String(a.id),audience,subject:(subjectFor&&subjectFor(a))||`${heading||'Swimmer report'}: ${a.full_name}`,html:e.html,text:e.text});if(test)break;}
    const results=[];for(let k=0;k<items.length;k+=40){try{onProgress?.({stage:'send',done:k,total:items.length})}catch{}const r=await callSend({...(test?{test:true}:{}),items:items.slice(k,k+40)});results.push(...(r.results||[]));}
    const name=id=>(M.state?.athletes||[]).find(a=>String(a.id)===String(id))?.full_name||id;const by=st=>results.filter(r=>r.status===st);
    return{sent:by('sent').length,failed:by('failed').map(r=>name(r.athlete_id)),noAddress:by('no_address').map(r=>name(r.athlete_id)),error:by('failed')[0]?.error||''};};
  // ---- the Coach Hub panel: Swimmer reports ----
  const rui={preset:'season',from:'',to:'',mode:'squads',squads:null,picked:new Set(),find:'',heading:'Swimmer report',intro:'',audience:'parents',msg:''};
  function presetRange(p){const today=nzToday();if(p==='month'){const r=M.swimmerReport?.period?.('month')||{};return[r.start,r.end,r.label];}if(p==='3m')return[addDay(today,-91),today,'Last three months'];if(p==='season'){const y=Number(today.slice(0,4)),m=Number(today.slice(5,7));const start=`${m>=9?y:y-1}-09-01`;return[start,today,'Season so far'];}return[rui.from||addDay(today,-30),rui.to||today,''];}
  P.renderReports=body=>{if(!body)return;if(rui.preset!=='custom'){const[a,b]=presetRange(rui.preset);rui.from=a;rui.to=b;}
    const active=(M.state?.athletes||[]).filter(a=>a&&a.active!==false).sort((x,y)=>text(x.squad).localeCompare(text(y.squad))||text(x.full_name).localeCompare(text(y.full_name)));
    const squads=[...new Set(active.map(a=>text(a.squad)).filter(Boolean))].sort();if(!rui.squads)rui.squads=squads.slice();
    const people=rui.mode==='pick'?active.filter(a=>rui.picked.has(String(a.id))):athletesIn(rui.squads);const owner=isOwner(),C=M.swimmerContacts;
    const reachR=a=>{const r=C?.get?.(a.id)||{},ok=e=>/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(text(e));return rui.audience==='swimmer'?ok(r.swimmer_email):rui.audience==='both'?[r.swimmer_email,r.parent1_email,r.parent2_email].some(ok):[r.parent1_email,r.parent2_email].some(ok);};
    const f=text(rui.find).toLowerCase();const bySquad=new Map();for(const a of active){const q=text(a.squad)||'No squad';if(!bySquad.has(q))bySquad.set(q,[]);bySquad.get(q).push(a);}
    body.innerHTML=`<section class="page-card"><div class="eyebrow">SWIMMER REPORTS</div><p class="muted">One report per swimmer: races and PBs, training swum, test sets, goals and what we're working on — shared coaching only, in the swimmer's wording.</p>
<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">${[['month','Last month'],['3m','Last 3 months'],['season','Season so far'],['custom','Pick dates']].map(([k,l])=>`<button type="button" data-rp-preset="${k}" ${rui.preset===k?'class="primary"':''}>${l}</button>`).join('')}</div>
<div style="display:flex;gap:10px;flex-wrap:wrap"><label style="display:grid;gap:3px;flex:1 1 140px">From <input type="date" data-rp-from value="${esc(rui.from)}"></label><label style="display:grid;gap:3px;flex:1 1 140px">To <input type="date" data-rp-to value="${esc(rui.to)}"></label></div>
<label style="display:grid;gap:3px;margin-top:8px">Title <input data-rp-heading value="${esc(rui.heading)}"></label>
<label style="display:grid;gap:3px;margin-top:8px">Message at the top <textarea data-rp-intro rows="3" placeholder="e.g. Great term — here's where things are at.">${esc(rui.intro)}</textarea></label></section>
<section class="page-card"><div class="eyebrow">WHO</div><div style="display:grid;gap:6px"><label style="display:flex;gap:8px;align-items:center"><input type="radio" name="rp-mode" style="width:auto;margin:0" data-rp-mode="squads" ${rui.mode!=='pick'?'checked':''}> Squads</label><label style="display:flex;gap:8px;align-items:center"><input type="radio" name="rp-mode" style="width:auto;margin:0" data-rp-mode="pick" ${rui.mode==='pick'?'checked':''}> Pick swimmers</label></div>
${rui.mode!=='pick'?`<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">${squads.map(q=>`<label style="display:inline-flex;gap:6px;align-items:center;width:auto"><input type="checkbox" style="width:auto;margin:0" data-rp-squad="${esc(q)}" ${rui.squads.includes(q)?'checked':''}> ${esc(q)}</label>`).join('')}</div>`
:`<input type="search" placeholder="Find a swimmer" data-rp-find value="${esc(rui.find)}" style="margin-top:8px"><div style="max-height:320px;overflow:auto;border:1px solid #D7E3EC;border-radius:12px;padding:6px 10px;margin-top:6px">${[...bySquad.entries()].map(([q,as])=>{const shown=as.filter(a=>!f||text(a.full_name).toLowerCase().includes(f));return shown.length?`<div style="margin:6px 0"><b>${esc(q)}</b>${shown.map(a=>`<label style="display:flex;gap:8px;align-items:center;padding:3px 0"><input type="checkbox" style="width:auto;margin:0" data-rp-pick="${esc(a.id)}" ${rui.picked.has(String(a.id))?'checked':''}> ${esc(a.full_name)}</label>`).join('')}</div>`:'';}).join('')}</div>`}
<p style="margin-top:8px"><b>${people.length}</b> swimmer${people.length===1?'':'s'}</p>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="primary" data-rp-pdf ${people.length?'':'disabled'}>Report PDFs</button><button type="button" data-rp-preview ${people.length?'':'disabled'}>Preview one</button></div><p class="bn-access-status" data-rp-status></p></section>
${owner?`<section class="page-card"><div class="eyebrow">EMAIL EACH FAMILY THEIR REPORT</div><label style="display:grid;gap:3px">Send to <select data-rp-aud><option value="parents" ${rui.audience==='parents'?'selected':''}>Parents</option><option value="swimmer" ${rui.audience==='swimmer'?'selected':''}>Swimmers</option><option value="both" ${rui.audience==='both'?'selected':''}>Swimmers and parents</option></select></label>
<p class="muted">${people.filter(reachR).length} of ${people.length} have an address (Coach Hub › Contacts).</p>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-rp-test ${people.length?'':'disabled'}>Send me a test</button><button type="button" class="primary" data-rp-email ${people.filter(reachR).length?'':'disabled'}>Email ${people.filter(reachR).length} report${people.filter(reachR).length===1?'':'s'}</button></div><p class="bn-access-status" data-rp-email-status></p></section>`:''}`;
    const re=()=>P.renderReports(body),q=s=>body.querySelector(s),st=q('[data-rp-status]'),est=q('[data-rp-email-status]');
    body.querySelectorAll('[data-rp-preset]').forEach(b=>b.onclick=()=>{rui.preset=b.dataset.rpPreset;re();});
    q('[data-rp-from]').onchange=e=>{rui.preset='custom';rui.from=e.target.value;re();};q('[data-rp-to]').onchange=e=>{rui.preset='custom';rui.to=e.target.value;re();};
    q('[data-rp-heading]').oninput=e=>{rui.heading=e.target.value;};q('[data-rp-intro]').oninput=e=>{rui.intro=e.target.value;};
    body.querySelectorAll('[data-rp-mode]').forEach(r=>r.onchange=()=>{rui.mode=r.dataset.rpMode;re();});
    body.querySelectorAll('[data-rp-squad]').forEach(c=>c.onchange=()=>{const v=c.dataset.rpSquad;rui.squads=c.checked?[...new Set([...rui.squads,v])]:rui.squads.filter(x=>x!==v);re();});
    body.querySelectorAll('[data-rp-pick]').forEach(c=>c.onchange=()=>{c.checked?rui.picked.add(c.dataset.rpPick):rui.picked.delete(c.dataset.rpPick);re();});
    const fd=q('[data-rp-find]');if(fd)fd.oninput=e=>{rui.find=e.target.value;const pos=e.target.selectionStart;re();const n=body.querySelector('[data-rp-find]');n.focus();try{n.setSelectionRange(pos,pos)}catch{}};
    const pdf=async(list)=>{st.textContent='Building…';const html=await P.reportPackHtml({from:rui.from,to:rui.to,athleteIds:list.map(a=>a.id),heading:rui.heading||'Swimmer report',intro:rui.intro,onProgress:p=>{st.textContent=`Building ${p.done}/${p.total} · ${p.name}`;}});st.textContent='';if(!html){st.textContent='Nothing to show for those swimmers.';return;}P.showPrintView(html,`${rui.heading||'Swimmer report'} ${list.length===1?list[0].full_name:`${list.length} swimmers`} ${rui.from} to ${rui.to}`);};
    q('[data-rp-pdf]').onclick=()=>pdf(people);q('[data-rp-preview]').onclick=()=>pdf(people.slice(0,1));
    const send=async(test)=>{est.className='bn-access-status';est.textContent=test?'Sending a test to you…':'Building…';const list=test?people.slice(0,1):people.filter(reachR);
      try{const r=await P.emailReports({athletes:list,from:rui.from,to:rui.to,audience:rui.audience,heading:rui.heading||'Swimmer report',intro:rui.intro,test,subjectFor:test?(a=>`TEST · ${rui.heading||'Swimmer report'}: ${a.full_name}`):null,onProgress:p=>{est.textContent=p.stage==='build'?`Building ${p.done}/${p.total}${p.name?` · ${p.name}`:''}`:'Sending…';}});
        est.className=`bn-access-status ${r.failed.length?'warn':'ok'}`;est.textContent=test?(r.sent?`Test sent to you — ${list[0]?.full_name}'s report. Check your inbox.`:`Test didn't go${r.error?`: ${r.error}`:''}.`):[`Sent ${r.sent} report${r.sent===1?'':'s'}.`,r.failed.length?`Didn't go (${r.failed.length}): ${r.failed.join(', ')}${r.error?` — ${r.error}`:''}.`:'',r.noAddress.length?`No address: ${r.noAddress.join(', ')}.`:'',r.noPdf?.length?`Sent without the PDF (couldn't make it): ${r.noPdf.join(', ')}.`:''].filter(Boolean).join(' ');
      }catch(err){est.className='bn-access-status warn';est.textContent=err?.code==='not_set_up'?"Email sending isn't switched on yet — it needs the Gmail app password step.":(err?.message||String(err));}};
    const t=q('[data-rp-test]');if(t)t.onclick=()=>send(true);const em=q('[data-rp-email]');if(em)em.onclick=()=>{if(confirm(`Email ${people.filter(reachR).length} reports now?`))send(false);};
  };
  P.render=body=>{
    if(!body)return;
    if(!ui.from){ui.from=nzToday();ui.to=addDay(ui.from,27);}
    const squadsAll=squadsBetween(ui.from,ui.to);
    if(!ui.squads)ui.squads=squadsAll.slice();
    const chosen=ui.squads.filter(q=>squadsAll.some(x=>x.toLowerCase()===q.toLowerCase()));
    const list=sessionsBetween(ui.from,ui.to,chosen);
    const owner=isOwner(),active=(M.state?.athletes||[]).filter(a=>a&&a.active!==false).sort((x,y)=>text(x.squad).localeCompare(text(y.squad))||text(x.full_name).localeCompare(text(y.full_name)));
    const people=ui.mode==='pick'?active.filter(a=>ui.picked.has(String(a.id))):athletesIn(chosen);
    const scope=ui.mode==='pick'?[]:chosen;
    const withSessions=people.filter(a=>sessionsFor(a,ui.from,ui.to,scope).length);
    const groups=readGroups(),C=M.swimmerContacts;
    const reach=a=>{const r=C?.get?.(a.id)||{},ok=e=>/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(text(e));return ui.audience==='swimmer'?ok(r.swimmer_email):ui.audience==='both'?[r.swimmer_email,r.parent1_email,r.parent2_email].some(ok):[r.parent1_email,r.parent2_email].some(ok);};
    const emailable=withSessions.filter(reach).length;
    const bySquad=new Map();for(const a of active){const q=text(a.squad)||'No squad';if(!bySquad.has(q))bySquad.set(q,[]);bySquad.get(q).push(a);}
    const f=text(ui.find).toLowerCase();
    body.innerHTML=`<section class="page-card sp-pack"><div class="eyebrow">SESSION PDFs · HOLIDAY PACK</div>
<p class="muted">Pick the dates and squads. Every session written in that range goes into the PDFs, the swimmers' app and the emails.</p>
<div class="sp-pack-dates" style="display:flex;gap:10px;flex-wrap:wrap"><label style="display:grid;gap:3px;flex:1 1 140px">From <input type="date" data-pack-from value="${esc(ui.from)}"></label><label style="display:grid;gap:3px;flex:1 1 140px">To <input type="date" data-pack-to value="${esc(ui.to)}"></label></div>
<div class="sp-pack-squads" style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0">${squadsAll.length?squadsAll.map(q=>`<label style="display:inline-flex;gap:6px;align-items:center;width:auto"><input type="checkbox" style="width:auto;margin:0" data-pack-squad="${esc(q)}" ${chosen.some(x=>x.toLowerCase()===q.toLowerCase())?'checked':''}> ${esc(q)}</label>`).join(''):'<span class="muted">No sessions written in these dates yet.</span>'}</div>
<div class="sp-pack-list" data-pack-list>${list.length?`<p><b>${list.length} session${list.length===1?'':'s'}</b> · ${num(list.reduce((n,s)=>n+total(s),0))}m</p><ul style="margin:4px 0 0;padding-left:18px">${list.map(s=>`<li>${esc(dayShort(s.identity.date))}${s.identity.dayPart?` ${esc(s.identity.dayPart)}`:''} · ${esc(title(s))} · ${num(total(s))}m</li>`).join('')}</ul>`:'<p class="muted">Write the sessions first (Write session, pick each date), then come back here.</p>'}</div>
</section>
<section class="page-card"><div class="eyebrow">WHO GETS IT</div>
<div style="display:grid;gap:6px"><label style="display:flex;gap:8px;align-items:center"><input type="radio" name="sp-mode" style="width:auto;margin:0" data-pack-mode="squads" ${ui.mode!=='pick'?'checked':''}> Everyone in the ticked squads</label><label style="display:flex;gap:8px;align-items:center"><input type="radio" name="sp-mode" style="width:auto;margin:0" data-pack-mode="pick" ${ui.mode==='pick'?'checked':''}> Pick swimmers or a group</label></div>
${ui.mode==='pick'?`<div style="margin-top:10px;display:grid;gap:8px">${Object.keys(groups).length?`<div style="display:flex;gap:6px;flex-wrap:wrap">${Object.keys(groups).sort().map(n=>`<button type="button" data-pack-group="${esc(n)}">${esc(n)} (${(groups[n]||[]).length})</button>`).join('')}</div>`:''}
<input type="search" placeholder="Find a swimmer" data-pack-find value="${esc(ui.find)}">
<div data-pack-people style="max-height:340px;overflow:auto;border:1px solid #D7E3EC;border-radius:12px;padding:6px 10px">${[...bySquad.entries()].map(([q,as])=>{const shown=as.filter(a=>!f||text(a.full_name).toLowerCase().includes(f));if(!shown.length)return'';return`<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;align-items:center"><b>${esc(q)}</b>${f?'':`<button type="button" data-pack-all="${esc(q)}" style="padding:2px 8px">All</button>`}</div>${shown.map(a=>`<label style="display:flex;gap:8px;align-items:center;padding:3px 0"><input type="checkbox" style="width:auto;margin:0" data-pack-pick="${esc(a.id)}" ${ui.picked.has(String(a.id))?'checked':''}> ${esc(a.full_name)}</label>`).join('')}</div>`;}).join('')}</div>
<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input type="text" placeholder="Group name" data-pack-group-name style="flex:1 1 140px"><button type="button" data-pack-group-save ${ui.picked.size?'':'disabled'}>Save as group</button>${ui.picked.size?'<button type="button" data-pack-clear>Clear</button>':''}</div></div>`:''}
<p style="margin-top:10px"><b>${people.length}</b> swimmer${people.length===1?'':'s'} chosen${people.length?` · ${withSessions.length} with sessions in these dates`:''}.</p></section>
<section class="page-card"><div class="eyebrow">PDF</div>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-pack-squad-pdf ${list.length&&ui.mode!=='pick'?'':'disabled'}>Squad PDF</button><button type="button" data-pack-swimmer-pdf ${withSessions.length?'':'disabled'}>Swimmer PDF${withSessions.length>1?`s (${withSessions.length})`:''}</button></div>
<p class="muted" style="margin-top:6px">Swimmer PDF: each chosen swimmer's own version (their modifications and targets), one after another.</p>
<p class="bn-access-status" data-pack-pdf-status></p></section>
${owner?`<section class="page-card"><div class="eyebrow">EMAIL EACH SWIMMER THEIR PROGRAMME</div>
<p class="muted">One email per swimmer with their own sessions, from MSOS; replies come to you.</p>
<div style="display:grid;gap:8px"><label style="display:grid;gap:3px">Send to <select data-pack-aud><option value="parents" ${ui.audience==='parents'?'selected':''}>Parents</option><option value="swimmer" ${ui.audience==='swimmer'?'selected':''}>Swimmers</option><option value="both" ${ui.audience==='both'?'selected':''}>Parents + swimmers</option></select></label>
<label style="display:grid;gap:3px">Subject <input type="text" data-pack-subject placeholder="Holiday training: (swimmer's name)" value="${esc(ui.subject)}"></label>
<label style="display:grid;gap:3px">Message at the top <textarea rows="3" data-pack-intro placeholder="Hi (first name), here's your programme. Each session is your own version.">${esc(ui.intro)}</textarea></label></div>
<p style="margin-top:8px"><b>${emailable}</b> of ${withSessions.length} have an email address${withSessions.length-emailable?` · ${withSessions.length-emailable} missing (Coach Hub › Contacts)`:''}.</p>
<label style="display:flex;gap:6px;align-items:center;margin:0 0 8px"><input type="checkbox" data-pack-pdf ${ui.pdf===false?'':'checked'}> Attach their programme as a PDF too <small style="opacity:.75">(takes a few seconds per swimmer)</small></label>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-pack-email ${emailable?'':'disabled'}>Email ${emailable} programme${emailable===1?'':'s'}</button><button type="button" data-pack-email-preview ${withSessions.length?'':'disabled'}>Preview one</button><button type="button" data-pack-email-test ${withSessions.length?'':'disabled'}>Send me a test</button></div>
<p class="bn-access-status" data-pack-email-status></p></section>
<section class="page-card"><div class="eyebrow">SWIMMERS' APP</div>
<p class="muted">Puts these sessions on each chosen swimmer's app (up to 6 weeks ahead), each in their own version. Saving a session also updates it automatically.</p>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-pack-send ${people.length&&M.swimmerInviteBN?.publishSessionsToAthletes?'':'disabled'}>Send to ${people.length===1?"1 swimmer's":`${people.length} swimmers'`} app</button>${M.swimmerInviteBN?.openJoinRequests?'<button type="button" data-pack-join>Swimmer join link + requests</button>':''}</div>
<p class="bn-access-status" data-pack-send-status></p></section>`:''}`;
    const rerender=()=>{const y=g.scrollY;P.render(body);try{g.scrollTo(0,y)}catch{}};
    body.querySelector('[data-pack-from]').onchange=e=>{ui.from=e.target.value||ui.from;if(ui.to<ui.from)ui.to=ui.from;ui.squads=null;rerender();};
    body.querySelector('[data-pack-to]').onchange=e=>{ui.to=e.target.value||ui.to;if(ui.to<ui.from)ui.from=ui.to;ui.squads=null;rerender();};
    body.querySelectorAll('[data-pack-squad]').forEach(cb=>cb.onchange=()=>{ui.squads=[...body.querySelectorAll('[data-pack-squad]')].filter(x=>x.checked).map(x=>x.dataset.packSquad);rerender();});
    body.querySelectorAll('[data-pack-mode]').forEach(r=>r.onchange=()=>{ui.mode=r.dataset.packMode;rerender();});
    body.querySelectorAll('[data-pack-pick]').forEach(cb=>cb.onchange=()=>{const id=cb.dataset.packPick;if(cb.checked)ui.picked.add(id);else ui.picked.delete(id);rerender();});
    body.querySelectorAll('[data-pack-all]').forEach(bt=>bt.onclick=()=>{const as=bySquad.get(bt.dataset.packAll)||[];const all=as.every(a=>ui.picked.has(String(a.id)));for(const a of as){if(all)ui.picked.delete(String(a.id));else ui.picked.add(String(a.id));}rerender();});
    body.querySelectorAll('[data-pack-group]').forEach(bt=>bt.onclick=()=>{ui.picked=new Set((groups[bt.dataset.packGroup]||[]).map(String));rerender();});
    const find=body.querySelector('[data-pack-find]');if(find){find.oninput=()=>{ui.find=find.value;const pos=find.selectionStart;rerender();const nf=body.querySelector('[data-pack-find]');nf?.focus();try{nf.setSelectionRange(pos,pos)}catch{}};}
    body.querySelector('[data-pack-group-save]')?.addEventListener('click',()=>{const n=text(body.querySelector('[data-pack-group-name]')?.value);if(!n)return;const v=readGroups();v[n]=[...ui.picked];writeGroups(v);rerender();});
    body.querySelector('[data-pack-clear]')?.addEventListener('click',()=>{ui.picked=new Set();rerender();});
    const pdfStatus=body.querySelector('[data-pack-pdf-status]');
    body.querySelector('[data-pack-squad-pdf]').onclick=()=>{const html=P.squadPackHtml({from:ui.from,to:ui.to,squads:chosen});if(!html){pdfStatus.textContent='No sessions in these dates.';return;}P.showPrintView(html,`Holiday training ${chosen.join(' ')} ${ui.from} to ${ui.to}`);};
    body.querySelector('[data-pack-swimmer-pdf]').onclick=async e=>{const btn=e.currentTarget;btn.disabled=true;pdfStatus.textContent='Building…';
      try{const html=await P.swimmerPackHtml({from:ui.from,to:ui.to,squads:scope,athleteIds:withSessions.map(a=>a.id),onProgress:p=>{pdfStatus.textContent=`Building… ${p.done} pages${p.name?` · ${p.name}`:''}`;}});
        if(!html){pdfStatus.textContent='No sessions for those swimmers in these dates.';return;}
        const who=withSessions.length===1?withSessions[0].full_name:ui.mode==='pick'?`${withSessions.length} swimmers`:chosen.join(' ');pdfStatus.textContent='';P.showPrintView(html,`Holiday training ${who} ${ui.from} to ${ui.to}`);
      }catch(err){pdfStatus.textContent=err?.message||String(err);}finally{btn.disabled=false;}};
    const aud=body.querySelector('[data-pack-aud]');if(aud)aud.onchange=()=>{ui.audience=aud.value;rerender();};
    const subj=body.querySelector('[data-pack-subject]');if(subj)subj.oninput=()=>{ui.subject=subj.value;};
    const intro=body.querySelector('[data-pack-intro]');if(intro)intro.oninput=()=>{ui.intro=intro.value;};
    const pdfBox=body.querySelector('[data-pack-pdf]');if(pdfBox)pdfBox.onchange=()=>{ui.pdf=pdfBox.checked;};
    const est=body.querySelector('[data-pack-email-status]');
    if(est)P.emailReady().then(r=>{if(r===false&&est.isConnected&&!est.textContent){est.className='bn-access-status warn';est.textContent="Email sending isn't switched on yet — it needs the one-off email service setup.";}});
    body.querySelector('[data-pack-email-preview]')?.addEventListener('click',async()=>{const a=withSessions[0];if(!a)return;const e=await P.emailFor(a,{from:ui.from,to:ui.to,squads:scope,intro:ui.intro});if(!e)return;const inner=(/<body[^>]*>([\s\S]*)<\/body>/i.exec(e.html)||[,e.html])[1];const w=P.showPrintView(`<div data-email-preview>${inner}</div>`,`Email preview · ${a.full_name}`);w.root.querySelector('[data-print-go]').hidden=true;});
    // 11 Dec 2026: "send a test to you first" -- the first swimmer's email, to the signed-in head coach only.
    body.querySelector('[data-pack-email-test]')?.addEventListener('click',async e=>{const btn=e.currentTarget,a=withSessions[0];if(!a)return;btn.disabled=true;est.className='bn-access-status';est.textContent='Sending a test to you…';
      try{const m=await P.emailFor(a,{from:ui.from,to:ui.to,squads:scope,intro:ui.intro});if(!m)throw new Error('No sessions for that swimmer in these dates.');const subject=`TEST · ${(ui.subject||'Holiday training: (swimmer name)').replace(/\(swimmer'?s? name\)|\{name\}/gi,a.full_name)}`;
        const item={athlete_id:String(a.id),audience:'parents',subject,html:m.html,text:m.text};
        if(ui.pdf!==false){est.textContent='Making the PDF…';try{const f=await P.pdfFor(a,{from:ui.from,to:ui.to,squads:scope});if(f){item.pdf=M.packPdf.base64(f.bytes);item.pdf_name=f.name;}}catch(err){est.textContent=`PDF couldn't be made (${err?.message||err}) — sending the email without it…`;}}
        const r=await callSend({test:true,items:[item]});const x=(r.results||[])[0]||{};
        est.className=`bn-access-status ${x.status==='sent'?'ok':'warn'}`;est.textContent=x.status==='sent'?`Test sent to you — ${a.full_name}'s programme${item.pdf?' with the PDF':''}. Check your inbox.`:`Test didn't go${x.error?`: ${x.error}`:''}.`;
      }catch(err){est.className='bn-access-status warn';est.textContent=err?.code==='not_set_up'?"Email sending isn't switched on yet — it needs the one-off email service setup.":(err?.message||String(err));}finally{btn.disabled=false;}});
    body.querySelector('[data-pack-email]')?.addEventListener('click',async e=>{const btn=e.currentTarget;btn.disabled=true;est.className='bn-access-status';est.textContent='Building…';
      try{const subjectFor=ui.subject?a=>ui.subject.replace(/\(swimmer'?s name\)|\{name\}/gi,a.full_name):null;
        const r=await P.emailProgrammes({athletes:withSessions.filter(reach),from:ui.from,to:ui.to,squads:scope,audience:ui.audience,subject:'',intro:ui.intro,subjectFor,pdf:ui.pdf!==false,onProgress:p=>{est.textContent=p.stage==='build'?`Building ${p.done}/${p.total}${p.name?` · ${p.name}`:''}`:p.stage==='pdf'?`Making PDF ${p.done}/${p.total}${p.name?` · ${p.name}`:''}`:p.stage==='send'&&p.name?`Sending ${p.done+1}/${p.total} · ${p.name}`:'Sending…';}});
        est.className=`bn-access-status ${r.failed.length?'warn':'ok'}`;
        est.textContent=[`Sent ${r.sent} programme${r.sent===1?'':'s'}.`,r.failed.length?`Didn't go (${r.failed.length}): ${r.failed.join(', ')}${r.error?` — ${r.error}`:''}.`:'',r.noAddress.length?`No address: ${r.noAddress.join(', ')}.`:''].filter(Boolean).join(' ');
      }catch(err){est.className='bn-access-status warn';est.textContent=err?.code==='not_set_up'?"Email sending isn't switched on yet — it needs the one-off email service setup.":(err?.message||String(err));}finally{btn.disabled=false;}});
    const send=body.querySelector('[data-pack-send]');
    if(send)send.onclick=async()=>{const out=body.querySelector('[data-pack-send-status]');send.disabled=true;out.className='bn-access-status';out.textContent='Sending…';
      try{const r=await M.swimmerInviteBN.publishSessionsToAthletes(people,p=>{out.textContent=`Sending… ${p.done}/${p.total}${p.name?` · ${p.name}`:''}`;});
        out.className=`bn-access-status ${r.failed?'warn':'ok'}`;
        out.textContent=r.total?`Sent to ${r.ok} of ${r.total} swimmers${r.failed?` · ${r.failed} didn't go (check you're signed in and online, then send again)`:''}.`:'No active swimmers chosen.';
      }catch(err){out.className='bn-access-status warn';out.textContent=err?.message||String(err);}finally{send.disabled=false;}};
    body.querySelector('[data-pack-join]')?.addEventListener('click',()=>M.swimmerInviteBN.openJoinRequests());
  };
})(globalThis);
