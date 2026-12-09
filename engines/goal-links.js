'use strict';
// Goal links (9 Dec 2026). Andy: goals should be reinforced by "the season and weekly plan" and "key sessions", and
// process success ("out in 57.3 vs 58.2") counts. Owner of one thing: which training serves which swimmer goal.
// It reads goals (engines/swimmer-goals.js -- the coach goal and the swimmer's own goals), canonical sessions and
// attendance; it writes nothing. A session serves a goal when one of its MAIN-SET lines is race or speed work in the
// goal's stroke (the swimmer's #1 stroke resolved the same way race pace resolves it) at or below the goal distance --
// never warm-up, never total metres.
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const L=M.goalLinks={build:'v4-goal-links-20261209'};
  const t=v=>String(v??'').replace(/\s+/g,' ').trim();
  const DAY=864e5;
  const STROKES={Butterfly:/\b(?:fly|butterfly|bf)\b/i,Backstroke:/\b(?:back|backstroke|bk)\b/i,Breaststroke:/\b(?:breast|breaststroke|br)\b/i,Freestyle:/\b(?:free|freestyle|fr)\b/i,IM:/\bIM\b/};
  const RACEY=/race\s?pace|\bRP\b|@\s?\d{2,4}\s?p\b|\b\d{2,4}\s?pace|goal pace|PB pace|\bmax\b|sprint|speed|all[\s-]*out|\bdive\b|broken|\bfast\b|quality/i;
  const NOT_RACE=/\b(?:kick|drill|scull|under\s*-?\s*water|uw|pull|pads?|paddles?|bands?|snorkel|easy|recovery|warm)\b/i;
  const isMain=b=>/^main/i.test(t(b?.type))||/\bmain\b/i.test(t(b?.title));
  const dateOf=s=>t(s?.identity?.date||s?.date||'');
  const short=d=>{const x=new Date(`${d}T12:00:00`);return Number.isFinite(x.getTime())?x.toLocaleDateString('en-NZ',{weekday:'short',day:'numeric',month:'short'}):d;};
  const strokeName=v=>{const s=t(v);for(const[k,re]of Object.entries(STROKES))if(k.toLowerCase()===s.toLowerCase()||re.test(s))return k;return'';};
  L.strokeName=strokeName;

  // A process goal names its event in its own words ("Out in 57.3 on my 100 Free") -- read it when it is there.
  function eventFromText(s){const x=t(s),d=x.match(/\b(50|100|200|400|800|1500)\s*(?:m\b)?/i),st=strokeName(x.replace(/\b(?:my|on|in|the)\b/gi,' '));return d&&st?{distance:Number(d[1]),stroke:st}:null;}
  // "out in 57.3" / "out in 1:05.2" / "first 50 in 31.0" -> the split at half the event (or the named one)
  function splitTarget(s,ev){const x=t(s);let m=x.match(/\bout\s+(?:in|at|under)\s+((?:\d{1,2}:)?\d{1,2}(?:\.\d{1,2})?)/i),at=ev?ev.distance/2:0;
    if(!m){m=x.match(/\bfirst\s+(25|50|100|200)\s+(?:in|at|under)\s+((?:\d{1,2}:)?\d{1,2}(?:\.\d{1,2})?)/i);if(m){at=Number(m[1]);m=[m[0],m[2]];}}
    if(!m||!at)return null;const p=m[1].split(':'),sec=p.length===2?Number(p[0])*60+Number(p[1]):Number(p[0]);return sec>0?{at,seconds:sec}:null;}
  L.eventFromText=eventFromText;L.splitTarget=splitTarget;

  // every goal for a swimmer, one shape: {id, kind, distance, stroke, course, seconds, text, label, split?}
  L.goals=athleteId=>{const out=[],G=M.swimmerGoals;
    const cg=G?.get?.(athleteId)?.goal;if(cg&&Number(cg.distance)>0&&t(cg.stroke))out.push({id:'coach',kind:'time',distance:Number(cg.distance),stroke:strokeName(cg.stroke)||t(cg.stroke),course:t(cg.course),seconds:Number(cg.seconds)||null,text:t(cg.label),label:`${cg.distance} ${strokeName(cg.stroke)||cg.stroke}`,coach:true});
    for(const x of (G?.own?.(athleteId)?.goals||[])){if(x.status==='achieved')continue;
      if(x.kind==='time'&&Number(x.distance)>0)out.push({id:x.id,kind:'time',distance:Number(x.distance),stroke:strokeName(x.stroke)||t(x.stroke),course:t(x.course),seconds:Number(x.target_seconds)||null,text:t(x.text),label:`${x.distance} ${strokeName(x.stroke)||x.stroke}`});
      else{const ev=eventFromText(x.text);out.push({id:x.id,kind:'process',distance:ev?.distance||0,stroke:ev?.stroke||'',course:'',seconds:null,text:t(x.text),label:t(x.text),split:splitTarget(x.text,ev)});}}
    return out;};

  // the main-set lines of one session that serve one goal for one swimmer
  function athleteStroke(it,a,s){try{const RP=g.MSOSEngines?.RacePace;if(RP?.resolveStroke&&/#\s*1|\bstroke\b/i.test(t(it?.raw)))return strokeName(RP.resolveStroke(it,a,M.state,s?.identity?.course||s?.course||'SCM'))||'';}catch{}return'';}
  function serving(s,goal,a){if(!goal?.stroke||!goal.distance)return[];const out=[];
    const walk=(items,main)=>{for(const it of items||[]){if(it?.kind==='set'||Number(it?.distance)>0){const raw=t(it.raw||it.text);
      if(main&&raw&&RACEY.test(raw)&&!NOT_RACE.test(raw)){const st=strokeName(it.stroke)||(STROKES[goal.stroke]?.test(raw)?goal.stroke:'')||athleteStroke(it,a,s);
        const d=Number(it.raceIntent?.distance)||Number(it.distance)||0;if(st===goal.stroke&&d>0&&d<=goal.distance)out.push(raw);}}
      walk(it?.items,main);}};
    for(const b of s?.blocks||[])walk(b.items,isMain(b));
    return[...new Set(out)];}
  L.serving=serving;

  // key sessions for a goal: sessions the swimmer was at in the last `days` whose main set served it (newest first)
  L.keySessions=(a,goal,{days=28,now=Date.now(),state=M.state}={})=>{if(!a||!goal)return[];const since=now-days*DAY;
    const at=new Set((state?.attendance||[]).filter(x=>x.athlete_id===a.id&&x.status!=='absent').map(x=>x.session_id));
    return Object.values(state?.canonicalSessions||{}).filter(s=>s&&at.has(s.id)&&Date.parse(`${dateOf(s)}T12:00:00`)>=since&&Date.parse(`${dateOf(s)}T12:00:00`)<=now+DAY)
      .sort((x,y)=>dateOf(y).localeCompare(dateOf(x))).map(s=>({s,lines:serving(s,goal,a)})).filter(x=>x.lines.length)
      .map(({s,lines})=>({session_id:s.id,date:dateOf(s),when:`${short(dateOf(s))}${s.identity?.slot||s.slot?` ${s.identity?.slot||s.slot}`:''}`,line:lines[0]}));};

  // what the swimmer page carries for each goal: how often training served it lately, and the latest line
  L.forSwimmer=(a,state=M.state)=>{const out={};for(const goal of L.goals(a?.id)){if(!goal.stroke)continue;const ks=L.keySessions(a,goal,{state});out[goal.id]={count:ks.length,latest:ks.slice(0,3).map(k=>({when:k.when,line:k.line}))};}return out;};

  // today's session: which swimmers' goals it serves (swimmers on Roll first, then the squad)
  L.inPlay=(s,state=M.state)=>{if(!s)return[];const here=new Set((state?.attendance||[]).filter(x=>x.session_id===s.id&&x.status!=='absent').map(x=>x.athlete_id));
    const squads=new Set((s.identity?.squads||s.squads||[]).map(t));const ath=(state?.athletes||[]).filter(a=>a&&a.active!==false&&(here.size?here.has(a.id):squads.has(t(a.squad))));
    const out=[];for(const a of ath)for(const goal of L.goals(a.id)){const lines=serving(s,goal,a);if(lines.length)out.push({athlete:a,goal,line:lines[0]});}
    return out;};
  L.inPlayHtml=(s,esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])))=>{const list=L.inPlay(s);if(!list.length)return'';
    const name=a=>t(a.preferred_name||a.board_name||a.full_name).split(' ')[0];const clock=v=>{const n=Number(v);if(!(n>0))return'';const m=Math.floor(n/60),r=(n-m*60).toFixed(2).padStart(5,'0');return m?`${m}:${r}`:n.toFixed(2);};
    return`<div class="msos-goals-in-play"><b>Goals in play</b>${list.slice(0,8).map(x=>`<div>${esc(name(x.athlete))} · ${esc(x.goal.kind==='time'?`${x.goal.label}${x.goal.seconds?` ${clock(x.goal.seconds)}`:''}`:x.goal.label)} <small>${esc(x.line)}</small></div>`).join('')}${list.length>8?`<small>+${list.length-8} more</small>`:''}</div>`;};
})(typeof window!=='undefined'?window:globalThis);
