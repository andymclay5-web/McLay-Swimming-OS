/* McLay Swimming OS — squad themes from racing, carried into planning.
 *
 * 6 Dec 2026 (Andy, after the Jasi Christmas Cracker): "trends across the squad is something that can be used when
 * writing sessions. Ie this meet I noticed lots of head movement in breaststroke. I want that to carry through without
 * adding another layer to have to navigate" ... "on the board so it's a visible link to the meet. On the planner is
 * good for writing ... with season plan and weekly plan prompts".
 *
 * One owner for squad themes. A theme = a stroke + what was seen (head, kick, breathing ...), counted by how many
 * different swimmers it came up for at the latest meet, from the coach's own race notes (the written race summary's
 * points when there is one, else what was said). Plain word rules, listed below, so any theme can be checked.
 *  - shown: top 3 with 2+ swimmers, plus any the coach named out loud ("squad theme: ...") even from one race
 *  - shown where the coach already looks: the session writer's TODAY'S BRIEF (next to the season/weekly plan) and the
 *    Board's brief line; a nudge when the session being written works that stroke
 *  - fades by itself: replaced by the next meet, gone after 28 days, or ticked done (stored on the device)
 * Read-only over state except the coach's own "done" ticks.
 */
(function(g){'use strict';
  const M=g.MSOS4=g.MSOS4||{};
  const BUILD='v4-squad-themes-20261206';
  const t=v=>String(v??'').replace(/\s+/g,' ').trim();
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const DAY=864e5,KEEP=28*DAY;
  // what was seen -> theme area. First match wins per note sentence, several areas can come from one note.
  const AREAS=[
    ['head','head movement',/\b(head|neck|bob|bobbing|looking up|eyes)\b/i],
    ['breathing','breathing',/\b(breath|breathing|breathes|breathed)\b/i],
    ['kick','kick / legs',/\b(kick|kicking|legs?|leg drive|dangl\w*)\b/i],
    ['underwater','underwater / breakout',/\b(underwater|breakout|break out|dolphin|streamline)\b/i],
    ['walls','turns / walls',/\b(turns?|turning|walls?|tumble)\b/i],
    ['start','start / dive',/\b(start|dive|blocks|reaction)\b/i],
    ['finish','finish',/\b(finish|finishing|touch)\b/i],
    ['pull','pull / catch',/\b(pull|catch|in-?sweep|hands?|arms?|stroke length|crossover|connection|connect)\b/i],
    ['rate','stroke rate / tempo',/\b(stroke rate|rate|tempo|rhythm)\b/i],
    ['body','body line / core',/\b(body|line|core|hips?|rotation|flat|position|alignment)\b/i],
    ['pacing','pacing / back half',/\b(fade|faded|fading|dropped off|back half|lift|went out|held on)\b/i],
  ];
  const STROKE_WORD={Breaststroke:/\b(breast|breaststroke|br)\b/i,Butterfly:/\b(fly|butterfly)\b/i,Backstroke:/\b(back|backstroke)\b/i,Freestyle:/\b(free|freestyle)\b/i,IM:/\bIM\b/};
  const strokeName=s=>{const x=t(s);if(/breast/i.test(x))return'Breaststroke';if(/fly|butter/i.test(x))return'Butterfly';if(/back/i.test(x))return'Backstroke';if(/free/i.test(x))return'Freestyle';if(/\bIM\b|medley/i.test(x))return'IM';return x||'Any stroke'};
  const short=s=>({Breaststroke:'Breast',Butterfly:'Fly',Backstroke:'Back',Freestyle:'Free'}[s]||s);
  function notePoints(meta,text){const sm=meta?.race_summary;if(sm&&((sm.technique||[]).length||(sm.focus||[]).length))return[...(sm.technique||[]),...(sm.focus||[])].map(t);
    return String(meta?.notes||text||'').replace(/🎙/g,' ').split(/(?<=[.!?])\s+|\n+/).map(t).filter(x=>x.split(' ').length>=4&&!/^\s*(stroke rate|splits?)\b/i.test(x))}
  function athleteName(state,id){const a=(state?.athletes||[]).find(x=>x.id===id);return t(a?.preferred_name||a?.first_name||a?.name||'').split(' ')[0]||''}
  function done(state){return new Set(state?.settings?.squadThemesDone||[])}
  // all race notes from the newest meet, plus the coach's spoken "squad theme: ..." lines
  function themes(state=M.state,{now=Date.now(),limit=3}={}){
    const races=(state?.captures||[]).filter(c=>c?.meet_race&&Date.parse(c.updated_at||c.created_at||'')>=now-KEEP);
    if(!races.length&&!(state?.squadThemesSpoken||[]).length)return{meet:'',items:[]};
    const newest=races.map(c=>[c.meet_race.meet,c.updated_at||c.created_at||'']).sort((a,b)=>String(b[1]).localeCompare(String(a[1])))[0],meet=t(newest?.[0]||'');
    const counts=new Map();
    for(const c of races){if(meet&&t(c.meet_race.meet)!==meet)continue;const st=strokeName(c.meet_race.stroke),who=c.athlete_id;
      for(const p of notePoints(c.meet_race,c.text_content)){for(const [key,label,re] of AREAS){if(!re.test(p))continue;
        // an IM note names its stroke ("breaststroke leg ..."); use it when it does
        let s=st;if(st==='IM'){const hit=Object.entries(STROKE_WORD).find(([k,r])=>k!=='IM'&&r.test(p));if(hit)s=hit[0]}
        const id=`${meet}|${s}|${key}`;const row=counts.get(id)||{id,stroke:s,area:key,label:`${s} · ${label}`,who:new Set(),notes:[]};row.who.add(who);if(row.notes.length<4)row.notes.push(p);counts.set(id,row);break}}}
    const off=done(state);
    const found=[...counts.values()].filter(r=>r.who.size>=2&&!off.has(r.id)).sort((a,b)=>b.who.size-a.who.size).map(r=>({...r,count:r.who.size,swimmers:[...r.who].map(id=>athleteName(state,id)).filter(Boolean),meet,spoken:false}));
    const spoken=(state?.squadThemesSpoken||[]).filter(x=>Date.parse(x.at||'')>=now-KEEP&&!off.has(x.id)).map(x=>({id:x.id,stroke:strokeName(x.text),area:'spoken',label:t(x.text),count:0,swimmers:[],meet:t(x.meet||meet),spoken:true}));
    return{meet,items:[...spoken,...found].slice(0,Math.max(limit,spoken.length))}}
  function sessionText(s){const out=[];for(const b of s?.blocks||[])for(const it of b?.items||[])out.push(t(it?.raw||it?.text||''),t(it?.stroke||''));return out.join(' \n ')}
  // a nudge for each theme whose stroke this session works
  function nudges(session,state=M.state){const th=themes(state);if(!th.items.length||!session)return[];const text=sessionText(session);
    return th.items.filter(x=>x.stroke==='Any stroke'||(STROKE_WORD[x.stroke]&&STROKE_WORD[x.stroke].test(text))).map(x=>`${short(x.stroke)} in this session: ${x.spoken?x.label:x.label.split(' · ')[1]} is a squad theme${x.count?` (${x.count} at ${th.meet})`:` (${th.meet})`}`)}
  function html(session,state=M.state,{compact=false}={}){const th=themes(state);if(!th.items.length)return'';const nd=compact?[]:nudges(session,state);
    return`<div class="msos-squad-themes" data-squad-themes><p><b>From ${esc(th.meet||'racing')}:</b> ${th.items.map(x=>`<details class="sq-theme"><summary>${esc(x.spoken?x.label:`${short(x.stroke)} ${x.label.split(' · ')[1]}`)}${x.count?` (${x.count})`:''}</summary><small>${x.swimmers.length?esc(x.swimmers.join(', ')):'Named by you'}${x.notes?.length?` — “${esc(x.notes[0])}”`:''}</small> <button type="button" data-squad-theme-done="${esc(x.id)}">Done</button></details>`).join(' ')}</p>${nd.length?nd.map(n=>`<div class="msos-brief-check sq">🏁 ${esc(n)}</div>`).join(''):''}</div>`}
  function line(state=M.state){const th=themes(state);return th.items.length?`🏁 ${th.items.length} meet theme${th.items.length===1?'':'s'}`:''}
  function markDone(id,state=M.state){if(!id||!state)return;state.settings=state.settings||{};const l=state.settings.squadThemesDone=state.settings.squadThemesDone||[];if(!l.includes(id))l.push(id);try{M.store?.save?.()}catch{}}
  // "squad theme: breaststroke head movement" said in a talk-through
  function fromSpeech(text,meet,state=M.state){const out=[];const re=/\bsquad\s+theme\b[\s:,-]*([^.!?\n]{4,80})/gi;let m;while((m=re.exec(String(text||'')))){const said=t(m[1]);if(!said)continue;state.squadThemesSpoken=state.squadThemesSpoken||[];const id=`spoken|${said.toLowerCase()}`;if(!state.squadThemesSpoken.some(x=>x.id===id)){state.squadThemesSpoken.push({id,text:said,meet:t(meet),at:new Date().toISOString()});out.push(said)}}return out}
  // the Done button, wherever a theme is shown
  if(typeof document!=='undefined')document.addEventListener('click',e=>{const b=e.target?.closest?.('[data-squad-theme-done]');if(!b)return;e.preventDefault();e.stopPropagation();markDone(b.dataset.squadThemeDone);b.closest('details')?.remove();M.toast?.('Theme ticked off');},true);
  if(typeof document!=='undefined'&&!document.getElementById('msos-squad-themes-css')){const st=document.createElement('style');st.id='msos-squad-themes-css';st.textContent='.msos-squad-themes{margin:.35rem 0;font-size:.92rem}.msos-squad-themes p{margin:.1rem 0}.msos-squad-themes .sq-theme{display:inline-block;margin:.1rem .25rem .1rem 0;padding:.1rem .45rem;border-radius:999px;background:#fff4e5;border:1px solid #f0c27a}.msos-squad-themes .sq-theme[open]{display:block;border-radius:8px}.msos-squad-themes .sq-theme summary{cursor:pointer}.msos-squad-themes .sq-theme button{font-size:.8rem;padding:.05rem .4rem;margin-left:.3rem}.msos-brief-check.sq{background:#fff4e5;border-left:3px solid #e08a00}';document.head.appendChild(st)}
  M.squadThemes={build:BUILD,themes,nudges,html,line,markDone,fromSpeech,AREAS};
})(typeof window!=='undefined'?window:globalThis);
