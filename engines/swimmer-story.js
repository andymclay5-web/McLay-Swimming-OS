/* McLay Swimming OS — a swimmer's story, from the coach's own notes (28 Dec 2026).
 *
 * Andy: "At the moment we've got the feedback is just all of the notes scattered everywhere. I kind of want interpretation
 * of that feedback to tell a story that ties to the swimmer ... This is what we have been working on, this is what we are
 * working on now, from the information that we've actually created." / "I would like ai write ups that are interpretation
 * of the feedback that I don't have to double check."
 *
 * This file gathers the notes a swimmer is allowed to see (their own and multi-swimmer captures, shared with the swimmer,
 * with words in them), sends them to the msos-swimmer-story edge function, and keeps what comes back on this phone with
 * a fingerprint of the notes it was written from. The edge function drops any sentence that doesn't cite a real note, has
 * a number not in the notes it cites, names another swimmer or uses a put-down word; it decides "now" / "earlier" from the
 * notes' dates. A story is rewritten only when the notes change, in the background, never while the coach waits.
 * Shown on the swimmer page (with each line's source dates for the coach), in the swimmer app and in the swimmer report.
 */
(function(){
  'use strict';
  const M=window.MSOS4=window.MSOS4||{};
  const X=M.swimmerStory=M.swimmerStory||{};
  if(X.installed)return;X.installed=true;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clean=t=>String(t||'').replace(/🎙\s*/g,'').replace(/\s+/g,' ').trim();
  const VISIBLE=new Set(['shared','swimmer','both','']);
  const today=()=>new Date(Date.now()+13*36e5).toISOString().slice(0,10);
  const day=d=>{try{return new Date(d+'T12:00:00').toLocaleDateString('en-NZ',{day:'numeric',month:'short'})}catch{return d}};
  const first=a=>String(a?.preferred_name||a?.full_name||'').trim().split(/\s+/)[0]||'';

  function sessionDate(id){const s=M.state?.canonicalSessions?.[id];return String(s?.identity?.date||s?.date||s?.session_date||'').slice(0,10);}
  function setLabel(c){try{const s=M.state?.canonicalSessions?.[c.session_id];const it=c.item_id&&s&&M.session?.findItem?.(s,c.item_id);return it?String(it.raw||it.text||'').split('\n')[0].slice(0,80):'';}catch{return''}}
  X.notesFor=(a,state=M.state)=>{if(!a)return[];const out=[];
    for(const c of state?.captures||[]){const who=[...(c.athlete_ids||[]),c.athlete_id].filter(Boolean).map(String);if(!who.includes(String(a.id)))continue;
      if(!VISIBLE.has(String(c.audience||'')))continue;
      const text=clean(c.swimmer_text||c.capture_note||c.metadata?.capture_note||c.note||c.text_content||c.original_text);if(!text)continue;
      const date=String(c.created_at||'').slice(0,10)||sessionDate(c.session_id);
      out.push({id:String(c.id),date,text,kind:String(c.capture_type||'text'),set:setLabel(c)});}
    return out.sort((x,y)=>x.date.localeCompare(y.date)).slice(-80);};
  const hash=notes=>{let h=0;const s=notes.map(n=>`${n.id}|${n.date}|${n.text}`).join('\n');for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return `${notes.length}:${h}`;};
  const store=()=>{M.state.swimmerStories=M.state.swimmerStories||{};return M.state.swimmerStories;};
  X.get=a=>a?store()[a.id]||null:null;
  X.stale=a=>{const s=X.get(a),n=X.notesFor(a);return !n.length?false:(!s||s.hash!==hash(n));};

  const pending=new Map();
  X.refresh=async(a,{force=false}={})=>{if(!a)return null;const notes=X.notesFor(a);if(!notes.length)return null;const h=hash(notes);const have=X.get(a);
    if(!force&&have?.hash===h)return have;if(pending.has(a.id))return pending.get(a.id);
    const f=M.cloudSessionEngine?.fetch||M.cloud?.fetch;let ready=false;try{ready=!!(M.store?.config?.()?.supabaseUrl&&(M.store?.auth?.()?.access_token||M.store?.auth?.()?.refresh_token));}catch{}
    if(!f||!ready||navigator.onLine===false)return have;
    const others=[...new Set((M.state.athletes||[]).filter(x=>x.id!==a.id&&x.active!==false).map(first).filter(Boolean))];
    const p=(async()=>{try{const res=await f('/functions/v1/msos-swimmer-story',{method:'POST',body:JSON.stringify({first_name:first(a),today:today(),notes,others})});
        const d=res&&typeof res.json==='function'?await res.json().catch(()=>({})):(res||{});if((res&&res.ok===false)||d.error)throw new Error(d.error||`HTTP ${res?.status}`);
        const story={hash:h,at:new Date().toISOString(),themes:d.themes||[],next:d.next||[],dropped:(d.dropped||[]).length,model:d.model||''};
        store()[a.id]=story;try{M.store?.save?.()}catch{}/* goes to the swimmer's app with the next working-on publish */try{M.swimmerInviteBN?.publishWorkingOnSoon?.(a)}catch{}try{dispatchEvent(new CustomEvent('msos:story-updated',{detail:{athleteId:a.id}}))}catch{}return story;}
      catch(e){X.lastError=String(e?.message||e);return have;}finally{pending.delete(a.id);}})();
    pending.set(a.id,p);return p;};
  X.refreshSoon=a=>{if(a&&X.stale(a))setTimeout(()=>X.refresh(a),400);};

  // What the swimmer app and report carry: the story itself, no note ids or source dates.
  X.forPayload=a=>{const s=X.get(a);if(!s||(!s.themes.length&&!s.next.length))return null;
    return{at:s.at,themes:s.themes.map(t=>({title:t.title,status:t.status,since:t.since,latest:t.latest,text:t.sentences.map(x=>x.text)})),next:s.next.map(x=>x.text)};};

  // Coach's swimmer page: same story, each line with the dates of the notes it came from.
  X.html=(a,{coach=true}={})=>{const s=X.get(a);const name=first(a)||'Swimmer';
    const notes=new Map(X.notesFor(a).map(n=>[n.id,n]));
    const src=x=>coach?` <small class="st-src">${[...new Set((x.sources||[]).map(id=>notes.get(id)?.date).filter(Boolean))].sort().map(day).join(' · ')}</small>`:'';
    const theme=t=>`<div class="st-theme"><b>${esc(t.title)}</b><small> · since ${esc(day(t.since))}</small><p>${t.sentences.map(x=>`${esc(x.text)}${src(x)}`).join(' ')}</p></div>`;
    if(!s||(!s.themes.length&&!s.next.length)){const n=notes.size;return n?`<section class="page-card st-card"><div class="eyebrow">${esc(name.toUpperCase())}'S STORY</div><p class="muted">${X.stale(a)?'Writing it from '+n+' note'+(n===1?'':'s')+'…':'Not enough in the notes yet.'}</p></section>`:'';}
    const now=s.themes.filter(t=>t.status==='now'),earlier=s.themes.filter(t=>t.status!=='now');
    return`<section class="page-card st-card"><div class="eyebrow">${esc(name.toUpperCase())}'S STORY</div>
      ${now.length?`<h3>Working on now</h3>${now.map(theme).join('')}`:''}
      ${s.next.length?`<div class="st-next"><b>Next</b><p>${s.next.map(x=>`${esc(x.text)}${src(x)}`).join(' ')}</p></div>`:''}
      ${earlier.length?`<h3>What we've worked on</h3>${earlier.map(theme).join('')}`:''}
      ${coach?`<p class="muted st-foot">Written from your notes${X.stale(a)?' · updating with new notes…':''}</p>`:''}</section>`;};

  const css=document.createElement('style');css.textContent=`.st-card h3{margin:10px 0 4px;font-size:15px}.st-theme{margin:6px 0 10px}.st-theme p,.st-next p{margin:4px 0 0;line-height:1.45}.st-theme small,.st-src{color:#5a6f7a;font-size:11px}.st-next{background:#eef6f9;border-radius:10px;padding:8px 10px;margin:6px 0}.st-foot{font-size:12px;margin-top:6px}`;
  (document.head||document.documentElement).appendChild(css);
})();
