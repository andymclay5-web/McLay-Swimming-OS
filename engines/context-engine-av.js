'use strict';
(function(g){
  const M=g.MSOS4,E=g.MSOSEngines;if(!M)return;
  const BUILD='v4-context-voice-foundation-20260822av';
  const C=M.contextEngineAV={build:BUILD};
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const nzDate=d=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Auckland',year:'numeric',month:'2-digit',day:'2-digit'}).format(d||new Date());}catch{return new Date(d||Date.now()).toISOString().slice(0,10);}};
  const clock=s=>M.util?.clock?M.util.clock(Number(s)):String(s??'—');
  const current=()=>M.currentSession?.()||null;
  const itemText=i=>text([i?.raw,i?.text,...(i?.cues||[])].filter(Boolean).join(' '));
  const ordered=(session)=>{const out=[];for(const b of session?.blocks||[]){const walk=(items,rounds=1)=>{for(const x of items||[]){if(x?.kind==='group')walk(x.items||[],rounds*Math.max(1,Number(x.rounds)||1));else if(x?.kind==='set')out.push({block:b,item:x,rounds});}};walk(b.items||[]);}return out;};
  function swimEstimate(item,rounds=1){
    const reps=Math.max(1,Number(item?.reps)||1)*Math.max(1,Number(rounds)||1),d=Math.max(0,Number(item?.distance)||0),cycle=Number(item?.cycleSeconds),rest=Number(item?.restSeconds);
    if(cycle>0)return Math.max(cycle,15)*reps;
    if(rest>=0&&d>0){const pace=/\b(?:max|sprint|race|pace|fast)\b/i.test(itemText(item))?1.0:/\b(?:easy|regen|recovery|warm)\b/i.test(itemText(item))?1.7:1.35;return Math.max(10,d*pace)+Math.max(0,reps-1)*(Math.max(10,d*pace)+rest);}
    if(d>0){const pace=/\b(?:max|sprint|race|pace|fast)\b/i.test(itemText(item))?1.0:/\b(?:easy|regen|recovery|warm)\b/i.test(itemText(item))?1.7:1.35;return Math.max(15,reps*d*pace);}
    return 20;
  }
  function transitionSeconds(item,next){const a=itemText(item),b=itemText(next);let x=18;if(/\b(?:fins?|paddles?|pull|bands?|parachute|cords?)\b/i.test(a+b))x+=12;if(/\b(?:dive|start|video|test|t400)\b/i.test(a+b))x+=20;return x;}
  function sessionStart(session){
    const date=session?.identity?.date||session?.session_date||nzDate(),raw=text(session?.identity?.time||session?.start_time||session?.identity?.startTime||'');const m=raw.match(/(\d{1,2}):(\d{2})/);if(!m)return null;const d=new Date(`${date}T${String(m[1]).padStart(2,'0')}:${m[2]}:00`);return Number.isFinite(d.getTime())?d:null;
  }
  function plannedTimeline(session,{startAt=null,coachingBufferSeconds=420}={}){
    const rows=ordered(session),start=startAt instanceof Date?startAt:sessionStart(session)||new Date(),base=start.getTime();let elapsed=0;const line=[];
    const perItemBuffer=rows.length?Math.max(0,Number(coachingBufferSeconds)||0)/rows.length:0;
    for(let i=0;i<rows.length;i++){const r=rows[i],duration=swimEstimate(r.item,r.rounds),from=new Date(base+elapsed*1000);elapsed+=duration+perItemBuffer+(i<rows.length-1?transitionSeconds(r.item,rows[i+1].item):0);line.push({index:i,blockId:r.block.id,itemId:r.item.id,blockLabel:r.block.title||r.block.label||r.block.type||'Set',itemLabel:itemText(r.item),plannedStart:from.toISOString(),plannedEnd:new Date(base+elapsed*1000).toISOString(),durationSeconds:Math.round(duration)});}
    return{sessionId:session?.id||'',start:start.toISOString(),end:new Date(base+elapsed*1000).toISOString(),durationSeconds:Math.round(elapsed),rows:line,method:'authored cycles/rest + practical swim estimate + transition/coaching allowance'};
  }
  const anchorStore=()=>{M.state.contextAnchors=M.state.contextAnchors||[];return M.state.contextAnchors;};
  function addAnchor({session=current(),itemId='',blockId='',rep=null,label='',source='coach',at=new Date()}={}){
    if(!session)return null;const a={id:M.util?.uid?.('ctx')||`ctx-${Date.now()}`,sessionId:session.id,itemId:itemId||'',blockId:blockId||'',rep:Number(rep)||null,label:text(label),source:text(source)||'coach',at:(at instanceof Date?at:new Date(at)).toISOString(),createdAt:new Date().toISOString()};anchorStore().push(a);if(anchorStore().length>300)M.state.contextAnchors=anchorStore().slice(-300);M.store?.save?.(M.state);return a;
  }
  function latestAnchor(session=current()){if(!session)return null;return[...anchorStore()].reverse().find(a=>a.sessionId===session.id)||null;}
  function indexFromAnchor(timeline,anchor){if(!anchor)return-1;if(anchor.itemId){const i=timeline.rows.findIndex(r=>r.itemId===anchor.itemId);if(i>=0)return i;}if(anchor.blockId){const i=timeline.rows.findIndex(r=>r.blockId===anchor.blockId);if(i>=0)return i;}return-1;}
  function nowContext(session=current(),now=new Date()){
    if(!session)return{status:'none',confidence:0};const timeline=plannedTimeline(session),anchor=latestAnchor(session),nowMs=(now instanceof Date?now:new Date(now)).getTime();let idx=-1,confidence=.48,source='estimated timeline',driftSeconds=0;
    if(anchor){const ai=indexFromAnchor(timeline,anchor);if(ai>=0){idx=ai;const planned=Date.parse(timeline.rows[ai].plannedStart),actual=Date.parse(anchor.at);driftSeconds=Math.round((actual-planned)/1000);const adjusted=timeline.rows.map(r=>({...r,adjustedStart:new Date(Date.parse(r.plannedStart)+driftSeconds*1000).toISOString(),adjustedEnd:new Date(Date.parse(r.plannedEnd)+driftSeconds*1000).toISOString()}));let found=adjusted.findIndex(r=>nowMs>=Date.parse(r.adjustedStart)&&nowMs<Date.parse(r.adjustedEnd));if(found>=0)idx=found;confidence=.9;source=`${anchor.source||'coach'} anchor`;}}
    if(idx<0){idx=timeline.rows.findIndex(r=>nowMs>=Date.parse(r.plannedStart)&&nowMs<Date.parse(r.plannedEnd));if(idx<0&&timeline.rows.length)idx=nowMs<Date.parse(timeline.rows[0].plannedStart)?0:timeline.rows.length-1;}
    const row=timeline.rows[idx]||null,block=session.blocks?.find(b=>b.id===row?.blockId)||null,item=row?ordered(session).find(x=>x.item.id===row.itemId)?.item:null;return{status:row?'active':'none',sessionId:session.id,blockId:row?.blockId||'',itemId:row?.itemId||'',blockLabel:row?.blockLabel||'',itemLabel:row?.itemLabel||'',rep:anchor&&anchor.itemId===row?.itemId?anchor.rep:null,confidence,source,driftSeconds,planned:row,timeline,anchor,item,block};
  }
  function resolveAthlete(name,state=M.state){const q=text(name).toLowerCase();if(!q)return null;const here=M.ui?.presentAthletes?.()||[],pool=here.length?here:(state?.athletes||[]),exact=pool.find(a=>text(a.full_name).toLowerCase()===q);if(exact)return exact;const first=pool.filter(a=>text(a.full_name).toLowerCase().split(' ')[0]===q);if(first.length===1)return first[0];/* 18 Dec 2026: the other names a swimmer answers to (Maddy for Madison) */const called=pool.filter(a=>[...(globalThis.MSOSEngines?.Evidence?.callNames?.(a,state)||[]),...(a.source_profile?.results_aliases||[]).map(x=>text(x?.name||x))].some(n=>n.toLowerCase()===q));if(called.length===1)return called[0];const incl=pool.filter(a=>text(a.full_name).toLowerCase().includes(q));return incl.length===1?incl[0]:null;}
  // 2 Oct 2026 (voice/earbud build, Andy's own words: "make comments to be added to swimmers by saying
  // their name or the group by saying their squad"): squad names are derived live from the real roster's
  // own athlete.squad values (the same pattern engines/attendance-roster.js already uses), never a
  // hardcoded list -- so a squad renamed or added in the roster is recognised immediately, with no second
  // list to keep in sync. Only consulted when no individual athlete was matched, so a coach saying a
  // swimmer's name always wins over an incidental squad-name match in the same sentence.
  function squadsFromRoster(state=M.state){return[...new Set((state?.athletes||[]).map(a=>text(a.squad)).filter(Boolean))];}
  function resolveSquadMention(raw,state=M.state){const squads=squadsFromRoster(state);for(const sq of squads){const re=new RegExp(`\\b${sq.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i');if(re.test(raw))return sq;}return null;}
  function parseVoice(input,{session=current(),state=M.state}={}){
    const raw=text(input),ctx=nowContext(session),lower=raw.toLowerCase(),athletes=state?.athletes||[];let athlete=null;for(const a of athletes){const full=text(a.full_name),first=full.split(' ')[0];if(new RegExp(`\\b${full.replace(/[.*+?^${}()|[\\]\\]/g,'\\$&')}\\b`,'i').test(raw)||(globalThis.MSOSEngines?.Evidence?.callNames?.(a,state)||[first]).some(n=>new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i').test(raw))){athlete=a;break;}}
    const squad=athlete?null:resolveSquadMention(raw,state);
    let m=lower.match(/(?:starting|start|on)\s+(?:the\s+)?(.+)/i);if(m&&/\b(?:set|main|warm|pre|post|round|x|×|\d)\b/i.test(m[1]))return{intent:'context_anchor',athlete:null,squad:null,query:null,payload:{label:text(m[1])},context:ctx,raw};
    m=lower.match(/\b(?:rep|number|#)\s*(\d+)\b/);const rep=m?Number(m[1]):null;
    if(/\b(?:pb|personal best)\b/.test(lower))return{intent:'query_pb',athlete,squad,query:raw,payload:{},context:ctx,raw};
    if(/\b(?:target|targets|times? for this set|what.*hit|supposed to hit)\b/.test(lower))return{intent:'query_targets',athlete,squad,query:raw,payload:{},context:ctx,raw};
    if(/\b(?:tv|board)\b/.test(lower)&&/\b(?:video|photo|show|display)\b/.test(lower))return{intent:'display_evidence',athlete,squad,query:raw,payload:{destination:'tv'},context:ctx,raw};
    if(/\b(?:conversation|record conversation)\b/.test(lower))return{intent:'conversation',athlete,squad,query:null,payload:{},context:ctx,raw};
    if(/\bvideo\b/.test(lower))return{intent:'video',athlete,squad,query:null,payload:{},context:ctx,raw};
    const nums=[...raw.matchAll(/(?<!\d)(\d{1,3}(?:\.\d)?)(?!\d)/g)].map(x=>Number(x[1]));const sr=raw.match(/stroke\s*rate\s*(\d{1,3}(?:\.\d)?)/i),rpe=raw.match(/\brpe\s*(\d{1,2}(?:\.\d)?)/i),hr=raw.match(/(?:heart\s*rate|\bhr)\s*(\d{2,3})/i);return{intent:'capture_note',athlete,squad,query:null,payload:{rep,strokeRate:sr?Number(sr[1]):null,rpe:rpe?Number(rpe[1]):null,heartRate:hr?Number(hr[1]):null,numbers:nums,note:raw},context:ctx,raw};
  }
  // 2 Oct 2026 (Andy, real field report from South Island Champs): tried talking through Matthew's race
  // via an earbud at poolside and got back a transcript that was just a couple of words looping --
  // "Matthew, Matthew, gay, gay, Matthew, Matthew, gay, gay, Matthew, Mac, Matthew, Matthew, gay, gay,
  // gay, gay, gay." Andy chose to stay on the free browser speech engine (no per-use cost) and add a
  // confirm-or-discard step instead of switching to a paid engine -- so a garbled capture can be caught
  // and binned before it ever gets attached to the wrong swimmer, rather than silently saved. This
  // heuristic flags that specific failure shape (one word dominating an utterance -- exactly what a
  // noisy/echoing poolside mic produces when the recognizer loses the actual speech) so the confirm UI
  // (engines/voice-ui-av.js) can visually warn the coach rather than relying on them to read it closely
  // on a small screen. Deliberately not used to auto-discard -- Andy asked to see and decide, not have
  // the app silently drop anything.
  function looksGarbled(raw){const words=String(raw||'').toLowerCase().split(/\s+/).filter(Boolean);if(words.length<6)return false;const counts={};for(const w of words)counts[w]=(counts[w]||0)+1;const top=Math.max(...Object.values(counts));return top/words.length>=0.4;}
  function compactContext(ctx=nowContext()){if(!ctx||ctx.status!=='active')return'No live session context';const bits=[ctx.blockLabel,ctx.itemLabel,ctx.rep?`rep ${ctx.rep}`:'',ctx.driftSeconds?`${ctx.driftSeconds>0?'+':''}${Math.round(ctx.driftSeconds/60)} min drift`:'',`${Math.round(ctx.confidence*100)}% context`].filter(Boolean);return bits.join(' · ');}
  /* 9 Dec 2026 (Andy: the Board works out where we are in the session from the clock). Only for today's session, and
     only once it has a start: its written start time, else when Roll was first taken (the first swimmer marked here).
     The latest coach anchor ("starting the main set" on Talk) moves the whole timeline. Returns null before the start,
     after the planned end (+20 min), or for any other day -- the Board then shows nothing rather than a guess. */
  function rollStart(session,state=M.state){const ts=(state?.attendance||[]).filter(a=>a.session_id===session?.id&&a.status==='present').map(a=>Date.parse(a.created_at||a.updated_at||'')).filter(Number.isFinite);return ts.length?new Date(Math.min(...ts)):null;}
  function liveNow(session=current(),now=new Date(),state=M.state){
    if(!session)return null;const day=session?.identity?.date||session?.session_date||'';const nowD=now instanceof Date?now:new Date(now);if(!day||day!==nzDate(nowD))return null;
    const start=sessionStart(session)||rollStart(session,state);if(!start)return null;
    const tl=plannedTimeline(session,{startAt:start});if(!tl.rows.length)return null;const anchor=latestAnchor(session);let drift=0;
    if(anchor){const ai=indexFromAnchor(tl,anchor);if(ai>=0)drift=Date.parse(anchor.at)-Date.parse(tl.rows[ai].plannedStart);}
    const t=nowD.getTime()-drift;if(t<Date.parse(tl.start)-5*60e3||t>Date.parse(tl.end)+20*60e3)return null;
    let idx=tl.rows.findIndex(r=>t>=Date.parse(r.plannedStart)&&t<Date.parse(r.plannedEnd));if(idx<0)idx=t<Date.parse(tl.rows[0].plannedStart)?0:tl.rows.length-1;
    const r=tl.rows[idx],it=ordered(session).find(x=>x.item.id===r.itemId)?.item;return{blockId:r.blockId,itemId:r.itemId,blockLabel:r.blockLabel,itemLabel:text(it?.raw||it?.text||r.itemLabel),index:idx,of:tl.rows.length,source:anchor?'anchor':sessionStart(session)?'start time':'Roll',endsAt:tl.end};}
  C.liveNow=liveNow;C.rollStart=rollStart;
  C.plannedTimeline=plannedTimeline;C.addAnchor=addAnchor;C.latestAnchor=latestAnchor;C.now=nowContext;C.resolveAthlete=resolveAthlete;C.resolveSquadMention=resolveSquadMention;C.squadsFromRoster=squadsFromRoster;C.parseVoice=parseVoice;C.looksGarbled=looksGarbled;C.compact=compactContext;C.ordered=ordered;C.swimEstimate=swimEstimate;
})(globalThis);
