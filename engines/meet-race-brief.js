/* McLay Swimming OS — the pre-race brief for one of our swimmers in one race.
 *
 * 5 Dec 2026 (Andy, at the Jasi Christmas Cracker): "We need to see race details last 3 to 5 swims, what we have been
 * working on, evidence from data, notes, sessions, captures etc. Info has to add value to race discussion ... set info
 * helps for confidence, we did this set, you have done 5 sessions with specific focus points for this event."
 *
 * One owner for gathering that evidence from what MSOS already holds on this phone — nothing modelled, nothing invented:
 *  - swims: the last 5 swims of this event (passed in from the meet screen's own event history, already course-matched)
 *  - sets: sets from sessions this swimmer was on the Roll for (last 6 weeks) that work this stroke, quality/race-pace
 *    sets first, with their date
 *  - focus: the technical focus written on those sessions, and how many sessions carried it
 *  - notes: what coaches recorded about this swimmer lately (training captures and earlier race summaries), newest first
 * Pure over the state it is given.
 */
(function(g){'use strict';
  const M=g.MSOS4=g.MSOS4||{};
  const BUILD='v4-meet-race-brief-20261205';
  const t=v=>String(v??'').replace(/\s+/g,' ').trim();
  const STROKE={Butterfly:/\b(?:fly|butterfly|bf)\b/i,Backstroke:/\b(?:back|backstroke|bk)\b/i,Breaststroke:/\b(?:breast|breaststroke|br)\b/i,Freestyle:/\b(?:free|freestyle|fr)\b/i,IM:/\bIM\b/};
  const QUALITY=/race\s?pace|\bRP\b|@\s?\d{2,3}\s?p\b|\b\d{2,3}\s?pace|goal pace|PB pace|\bmax\b|sprint|speed|\bdive\b|broken|\bfast\b|quality/i;
  const DAY=864e5;
  function dateOf(s){return t(s?.identity?.date||s?.date||'')}
  function short(d){const x=new Date(`${d}T12:00:00`);return Number.isFinite(x.getTime())?x.toLocaleDateString('en-NZ',{weekday:'short',day:'numeric',month:'short'}):d}
  /* 8 Dec 2026 (Andy: racing links to the relevant main sets, never warm-up or total metres): only main-set lines
     count as the training behind a race. */
  const isMain=b=>/^main/i.test(t(b?.type||''))||/\bmain\b/i.test(t(b?.title||''));
  function items(s){const out=[];for(const b of s?.blocks||[]){if(!isMain(b))continue;for(const it of b?.items||[]){const raw=t(it?.raw||it?.text||'');if(raw)out.push({raw,block:t(b?.title||b?.type||''),stroke:t(it?.stroke||'')})}}return out}
  // 6 Dec 2026 (Andy: "I'm just seeing the whole transcription ... I just need to see the notes from the transcription
  // there. Brief summary, bullet points, what am I working on, boom, boom, boom"). A race note becomes up to 3 short
  // points: the summary's "seen"/"work on" points when the race has been written up, otherwise the sentences that are
  // about the swim (stroke, kick, breathing, walls ...), cut to about a dozen words. Nothing reworded beyond cutting.
  const COACHING=/\b(head|kick|legs?|breath|breathing|stroke|turn|turns|wall|walls|underwater|breakout|pull|catch|rate|length|body|line|hands?|arms?|finish|start|dive|rhythm|tempo|connection|rotation|hips?|core|recovery|timing|glide|pace|fade|lift)\b/i;
  function points(sm,text){if(sm&&((sm.technique||[]).length||(sm.focus||[]).length))return[...(sm.focus||[]).map(f=>`Work on: ${t(f)}`),...(sm.technique||[]).map(t)].slice(0,3);
    const sentences=String(text||'').split(/(?<=[.!?])\s+/).map(t).filter(x=>x.split(' ').length>=4&&COACHING.test(x)&&!/\d+\.\d{2}/.test(x));
    const out=[];for(const x of sentences){const w=x.replace(/^(?:and|so|but|just|still|now|okay|ok|all right)[, ]+/i,'').split(' ');const p=w.length>14?`${w.slice(0,13).join(' ')}…`:w.join(' ');if(!out.some(o=>o.toLowerCase()===p.toLowerCase()))out.push(p.charAt(0).toUpperCase()+p.slice(1));if(out.length===3)break}
    return out}
  function make(a,r,state,{history=[],now=Date.now(),excludeCaptureId=''}={}){
    if(!a||!r)return null;const st=t(r.stroke),re=STROKE[st]||null,d=Number(r.distance)||0,since=now-42*DAY;
    const attended=new Set((state?.attendance||[]).filter(x=>x.athlete_id===a.id&&x.status!=='absent').map(x=>x.session_id));
    const sessions=Object.values(state?.canonicalSessions||{}).filter(s=>s&&attended.has(s.id)&&Date.parse(`${dateOf(s)}T12:00:00`)>=since).sort((x,y)=>dateOf(y).localeCompare(dateOf(x)));
    const sets=[],focus=new Map();let strokeSessions=0;
    for(const s of sessions){let hit=false;
      for(const it of items(s)){const strokeHit=re?(re.test(it.raw)||re.test(it.stroke)):false;if(!strokeHit)continue;hit=true;const q=QUALITY.test(it.raw),dist=d&&new RegExp(`(?:@\\s?${d}\\s?p|\\b${d}\\s?pace|\\b${d}\\b)`,'i').test(it.raw);
        sets.push({date:dateOf(s),when:short(dateOf(s)),text:it.raw,score:(q?2:0)+(dist?1:0)})}
      if(hit)strokeSessions++;const f=t(s?.metadata?.technicalFocus||s?.identity?.technicalFocus||'');if(f)focus.set(f,(focus.get(f)||0)+1)}
    sets.sort((x,y)=>y.score-x.score||y.date.localeCompare(x.date));
    const seen=new Set(),topSets=[];for(const x of sets){const k=x.text.toLowerCase();if(seen.has(k))continue;seen.add(k);topSets.push(x);if(topSets.length===3)break}
    const notes=(state?.captures||[]).filter(c=>c&&c.id!==excludeCaptureId&&(c.athlete_id===a.id||(c.athlete_ids||[]).includes(a.id))&&Date.parse(c.created_at||c.updated_at||'')>=since)
      .map(c=>{const m=c.meet_race||null,sm=m?.race_summary;let text=sm?.summary?[sm.summary,sm.pacing,...(sm.technique||[]),...(sm.focus||[]).map(f=>`Work on: ${f}`)].filter(Boolean).join(' '):t(c.text_content||c.title||'');
        // 6 Dec 2026: older race notes are the raw shared line ("2026 Jasi ... · E34 · 100 Breaststroke · H1 L9 — 🎙 ...") --
        // keep what was said, drop the header, the mic mark and split/SR lists (the race history has the times)
        text=t(text.replace(/^.*?\s—\s/,'').replace(/🎙/g,'').replace(/(?:^|·)\s*(?:Splits|SR)\b[^·]*/g,' ').replace(/\s*·\s*$/,''));
        // a race of this same event (e.g. this morning's heat before tonight's final) comes first
        const same=!!m&&Number(m.distance)===d&&t(m.stroke)===st,sameStroke=!!m&&(t(m.stroke)===st||(st&&new RegExp(st.slice(0,5),'i').test(t(m.event||m.stroke||''))));return{date:t(c.created_at||c.updated_at||'').slice(0,10),text,points:m?points(sm,text):[],kind:m?'race':'training',same,sameStroke,label:m?[`${m.distance||''} ${t(m.stroke||'').replace('stroke','')}`.trim(),m.heat?`H${m.heat}`:''].filter(Boolean).join(' '):'',where:m?[t(m.meet),m.heat?`H${m.heat}`:''].filter(Boolean).join(' '):''}})
      .filter(n=>n.text.split(' ').length>=3&&(n.kind!=='race'||n.sameStroke)).sort((x,y)=>(y.same-x.same)||y.date.localeCompare(x.date)).slice(0,5).map(n=>({...n,when:short(n.date),text:n.text.length>260?`${n.text.slice(0,257)}…`:n.text}));
    const swims=(history||[]).slice(0,5);
    return{build:BUILD,swims,sets:topSets,focus:[...focus.entries()].sort((x,y)=>y[1]-x[1]).slice(0,2).map(([text,count])=>({text,count})),notes,sessions:sessions.length,strokeSessions,stroke:st,distance:d};
  }
  // 6 Dec 2026 (Andy: racing has to carry back into training): the swimmer's latest meet in a few words -- what to work
  // on (the race summaries' "work on" points first), what was seen, and each race's result once official results are in.
  function racingFor(a,state,{now=Date.now()}={}){if(!a)return null;const mine=(state?.captures||[]).filter(c=>c?.meet_race&&(c.athlete_id===a.id||(c.athlete_ids||[]).includes(a.id))&&Date.parse(c.updated_at||c.created_at||'')>=now-60*DAY);
    if(!mine.length)return null;const meet=t(mine.map(c=>[c.meet_race.meet,c.updated_at||c.created_at||'']).sort((x,y)=>String(y[1]).localeCompare(String(x[1])))[0][0]);
    const races=mine.filter(c=>t(c.meet_race.meet)===meet),work=[],seen=[],results=[];
    for(const c of races){const m=c.meet_race,sm=m.race_summary||{},ev=`${m.distance||''} ${String(m.stroke||'').replace('stroke','')}`.trim();
      for(const f of sm.focus||[])if(!work.some(w=>w.toLowerCase()===t(f).toLowerCase()))work.push(t(f));
      for(const x of sm.technique||[])if(seen.length<2&&!seen.includes(t(x)))seen.push(t(x));
      if(m.result)results.push(`${ev} ${m.result}`)}
    return{meet,work:work.slice(0,3),seen,results:results.slice(0,4),races:races.length}}
  M.meetRaceBrief={build:BUILD,make,points,racingFor,STROKE,QUALITY};
})(typeof window!=='undefined'?window:globalThis);
