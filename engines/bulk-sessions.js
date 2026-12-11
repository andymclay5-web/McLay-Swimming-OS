'use strict';
// Plan many sessions at once (10 Dec 2026). Andy: "a multiple session creator. Select period up to 6 weeks, generate
// sessions from brief for all squads, preview, apply".
//
// Coach Hub > Plan sessions. Pick dates (up to 6 weeks) and squads; every timetable slot in that range that has no
// session yet gets a draft:
//  - from the brief, exactly as the writer's "Draft from brief" makes one (session-methodology.js draftFromBrief:
//    the season/week plan for that slot, sized like that slot's recent sessions);
//  - or, for a lower squad (Intermediate, Junior, Novice -- the squads with a squad-version load), as that squad's
//    version of the top squad's session the same day (engines/squad-version.js), when that option is on.
// Preview lists them by day; each can be read, edited or left out. Apply saves the ticked ones the same way the writer's
// Create does (parse -> the coach's text kept as written -> putSession), never over a session already written, then
// sends the swimmers' app once at the end. This file writes sessions only on Apply.
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const B=M.bulkSessions={build:'v4-bulk-sessions-20261211-redo',MAX_DAYS:42};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text=v=>String(v??'').replace(/\s+/g,' ').trim(),lc=v=>text(v).toLowerCase();
  const nzToday=()=>{try{return new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'})}catch{return new Date().toISOString().slice(0,10)}};
  const addDay=(iso,n)=>new Date(Date.parse(`${iso}T12:00:00Z`)+n*86400000).toISOString().slice(0,10);
  const dayShort=iso=>{try{return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-NZ',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})}catch{return iso}};
  const days=(from,to)=>{const out=[];for(let d=from;d<=to&&out.length<=B.MAX_DAYS;d=addDay(d,1))out.push(d);return out;};
  const yieldTurn=()=>new Promise(r=>setTimeout(r,0));
  const RANK=['national','development','fitness','intermediate','junior','novice','novice para'];
  const rank=q=>{const i=RANK.indexOf(lc(q));return i<0?50:i;};
  const isLower=q=>{const k=lc(q);return !!(M.squadVersion&&(M.squadVersion.DEFAULTS?.[k]||M.state?.settings?.squadVersionRatios?.[k]));};
  const slotsFor=date=>{try{return M.calendar?.slots?.(date)||[]}catch{return[]}};
  B.squadsBetween=(from,to)=>{const set=new Map();for(const d of days(from,to))for(const s of slotsFor(d)){const k=lc(s.squad);if(k&&!set.has(k))set.set(k,text(s.squad));}return[...set.values()].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b));};
  const idOf=id=>M.util?.stableId?M.util.stableId('session',id.date,id.dayPart,id.start,id.end,(id.squads||[]).join('+'),id.venue):`session-${id.date}-${id.dayPart}-${(id.squads||[]).join('+')}`;
  const total=s=>{try{return M.session.total(s)}catch{return 0}};
  // A session already written for a slot (the calendar's own match, else same date + AM/PM + squad).
  const writtenFor=slot=>Object.values(M.state?.canonicalSessions||{}).find(s=>{try{if(M.calendar?.matches?.(s,slot))return true}catch{}const i=s?.identity||{};return i.date===slot.date&&i.dayPart===slot.dayPart&&(i.squads||[]).some(q=>lc(q)===lc(slot.squad));})||null;
  B.writtenFor=writtenFor;

  // Build the drafts (no saving). Top squads first each day, so lower squads can be made as their versions.
  // The timetable can be unloaded (reset after a reopen) until something asks for it -- load it first.
  const ensureCalendar=async()=>{try{if(!M.calendar?.data&&M.calendar?.load)await M.calendar.load();}catch{}};B.ensureCalendar=ensureCalendar;
  B.replaceable=s=>{const md=s?.metadata||{};const today=new Date(Date.now()+13*3600e3).toISOString().slice(0,10);return md.intakeSource==='bulk-plan'&&String(s?.identity?.date||'')>=today&&!(s.changeJournal||[]).length&&!md.finishedAt&&!s.delivered&&!Object.values(M.state.attendance||{}).some(a=>a&&(a.session_id||a.sessionId)===s.id);};
  B.generate=async({from,to,squads,versions=true,redoPlanned=false,onProgress}={})=>{await ensureCalendar();
    const want=new Set((squads||[]).map(lc)),out=[];let n=0;
    const all=days(from,to).flatMap(d=>slotsFor(d).filter(s=>!want.size||want.has(lc(s.squad))).map(s=>({date:d,slot:s})));
    all.sort((a,b)=>a.date.localeCompare(b.date)||rank(a.slot.squad)-rank(b.slot.squad)||String(a.slot.dayPart).localeCompare(String(b.slot.dayPart)));
    // 11 Dec 2026: variety -- no warm-up, pre-set, post set or main piece repeated within a week (Monday to Sunday).
    const weekOf=d=>{const t=Date.parse(`${d}T12:00:00Z`),wd=(new Date(t).getUTCDay()+6)%7;return addDay(d,-wd);};const weekAvoid=new Map();const avoidFor=d=>{const w=weekOf(d);if(!weekAvoid.has(w))weekAvoid.set(w,new Set());return weekAvoid.get(w);};
    const SM=M.sessionMethodology;
    for(const{date,slot}of all){n++;try{onProgress?.({done:n,total:all.length,label:`${dayShort(date)} ${slot.dayPart||''} ${slot.squad||''}`})}catch{}await yieldTurn();
      const identity=M.calendar.identityFromSlot(slot,`${slot.dayPart||''} · ${slot.squad}`.trim());identity.id=idOf(identity);
      const found=writtenFor(slot)||M.state.canonicalSessions?.[identity.id]||null;
      // 11 Dec 2026: "Redo the planner's own drafts" -- a future session this planner saved that nobody has edited or
      // swum is drafted again (with the rests the holiday PDF was missing); anything a coach wrote or changed is kept.
      const redo=!!(redoPlanned&&found&&B.replaceable(found));const existing=redo?null:found;
      const row={key:`${identity.id}`,date,slot,identity,squad:slot.squad,dayPart:slot.dayPart,existing:!!existing,replaces:redo?found.id:null,include:!existing,text:'',metres:0,minutes:0,source:'',error:''};
      if(existing){row.source='Already written';row.metres=total(existing);out.push(row);continue;}
      try{
        let master=null;
        if(versions&&isLower(slot.squad)){const cands=out.filter(r=>r.date===date&&!r.error&&rank(r.squad)<rank(slot.squad)&&!isLower(r.squad));/* the master is the top squad's session that day (National first), same AM/PM when it has two */const pick=cands.slice().sort((a,b)=>rank(a.squad)-rank(b.squad)||(a.dayPart===slot.dayPart?0:1)-(b.dayPart===slot.dayPart?0:1))[0];if(pick)master=pick;}
        if(master){const ms=master.existing?writtenFor(master.slot):M.parser.parse(master.text,{...master.identity,id:`bulk-master-${master.key}`});if(ms){const v=M.squadVersion.derive({...ms,identity:{...ms.identity,squads:[master.squad]}},{squad:slot.squad});row.text=v.text;row.metres=v.metres;row.source=`${slot.squad} version of ${master.dayPart||''} ${master.squad} (${Math.round(v.ratio*100)}%)`;
          // A younger squad keeps its own skills feel (Andy, 11 Dec: Intermediate is skills-led -- streamline, push-offs,
          // dives, UWK): its pre-set comes from that squad's own sessions (Kaleb's, Mike's), with the scaled main set.
          if(M.squadVersion?.youngerFor?.(slot.squad)&&SM?.chooseOwnSection){const av=avoidFor(date);const sk=SM.chooseOwnSection({...identity,squads:[slot.squad]},'PRE SET',{avoid:av});if(sk){row.text=SM.replaceSection(row.text,'PRE SET',sk.text);av.add(lc(sk.text));try{row.metres=total(M.parser.parse(row.text,{...identity,id:'bulk-probe'}));}catch{}row.source+=` · skills from your ${slot.squad} sessions`;}}}}
        if(!row.text){const av=avoidFor(date);const d=SM.draftFromBrief(identity,M.state,{avoid:av});for(const t of d.used||[])av.add(lc(t));row.text=d.text;row.metres=d.metres;row.minutes=d.minutes;row.source=(d.source==='yours'?'From your sessions':'From the brief')+(d.named?` · ${d.named}`:'');}
        if(row.replaces&&row.text)row.source+=' · redoes the planner\'s draft';
      }catch(e){row.error=e?.message||String(e);row.include=false;}
      out.push(row);}
    return out;};

  // Save the ticked drafts. Never over a session already written; one swimmers'-app send at the end.
  B.apply=async(rows,{onProgress}={})=>{const todo=(rows||[]).filter(r=>r.include&&!r.existing&&text(r.text));let saved=0;const failed=[];
    const run=async()=>{for(const[i,r]of todo.entries()){try{onProgress?.({done:i,total:todo.length,label:`${dayShort(r.date)} ${r.dayPart||''} ${r.squad||''}`})}catch{}await yieldTurn();
      try{const cur=writtenFor(r.slot)||M.state.canonicalSessions?.[r.identity.id];if(cur&&!(r.replaces&&cur.id===r.replaces&&B.replaceable(cur)))throw new Error('already written');
        const s=M.parser.parse(r.text,{...r.identity});s.identity={...s.identity,...r.identity};s.id=r.identity.id;s.metadata={...(s.metadata||{}),intakeSource:'bulk-plan',bulkSource:r.source,poolsideCoreBuild:B.build};s.updatedAt=M.util?.now?.()||new Date().toISOString();
        try{M.session.authored?.(s,r.text)}catch{}if(!M.session.validate(s).ok||total(s)<=0)throw new Error('could not read the session');
        if(r.replaces)s.id=r.replaces;M.store.putSession(M.state,s);saved++;}catch(e){failed.push(`${dayShort(r.date)} ${r.dayPart||''} ${r.squad}: ${e?.message||e}`);}}};
    if(M.swimmerInviteBN?.batchPublish)await M.swimmerInviteBN.batchPublish(run);else await run();
    try{M.store.save(M.state)}catch{}try{globalThis.dispatchEvent?.(new CustomEvent('msos:data-updated',{detail:{source:'bulk-plan'}}))}catch{}
    return{saved,failed};};

  // ---------- Coach Hub > Plan sessions ----------
  let ui={from:'',to:'',squads:null,versions:true,redo:false,rows:null,busy:false,msg:'',msgKind:''};
  B.render=body=>{if(!body)return;if(!M.calendar?.data&&M.calendar?.load&&!B._loading){B._loading=true;ensureCalendar().then(()=>{B._loading=false;if(body.isConnected)B.render(body);});}
    if(!ui.from){ui.from=addDay(nzToday(),1);ui.to=addDay(ui.from,13);}
    const squadsAll=B.squadsBetween(ui.from,ui.to);if(!ui.squads)ui.squads=squadsAll.slice();const chosen=ui.squads.filter(q=>squadsAll.some(x=>lc(x)===lc(q)));
    const span=Math.round((Date.parse(`${ui.to}T12:00:00Z`)-Date.parse(`${ui.from}T12:00:00Z`))/86400000)+1;
    const rows=ui.rows,newRows=(rows||[]).filter(r=>!r.existing&&!r.error),ticked=newRows.filter(r=>r.include);
    const byDay=new Map();for(const r of rows||[]){if(!byDay.has(r.date))byDay.set(r.date,[]);byDay.get(r.date).push(r);}
    body.innerHTML=`<section class="page-card"><div class="eyebrow">PLAN SESSIONS</div>
<p class="muted">Pick up to 6 weeks and the squads. Every timetable slot with no session yet gets a draft from the plan brief — lower squads can be made as their version of the top squad's session that day. Check them, then Apply.</p>
<div style="display:flex;gap:10px;flex-wrap:wrap"><label style="display:grid;gap:3px;flex:1 1 140px">From <input type="date" data-bk-from value="${esc(ui.from)}"></label><label style="display:grid;gap:3px;flex:1 1 140px">To <input type="date" data-bk-to value="${esc(ui.to)}"></label></div>
${span>B.MAX_DAYS?`<p class="warn-text">That's ${span} days — up to ${B.MAX_DAYS} (6 weeks) at a time.</p>`:''}
<div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0">${squadsAll.length?squadsAll.map(q=>`<label style="display:inline-flex;gap:6px;align-items:center;width:auto"><input type="checkbox" style="width:auto;margin:0" data-bk-squad="${esc(q)}" ${chosen.some(x=>lc(x)===lc(q))?'checked':''}> ${esc(q)}</label>`).join(''):'<span class="muted">No timetable slots in these dates.</span>'}</div>
<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" style="width:auto;margin:0" data-bk-versions ${ui.versions?'checked':''}> Lower squads as versions of the top squad's session (load + younger-squad rules)</label>
<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" style="width:auto;margin:0" data-bk-redo ${ui.redo?'checked':''}> Redo sessions this planner made (not yet edited or swum)</label>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="primary" data-bk-generate ${ui.busy||span>B.MAX_DAYS||!chosen.length?'disabled':''}>Generate drafts</button>${rows?'<button type="button" data-bk-clear>Start again</button>':''}</div>
<p class="bn-access-status ${esc(ui.msgKind)}" data-bk-status>${esc(ui.msg)}</p></section>
${rows?`<section class="page-card"><div class="eyebrow">PREVIEW</div><p data-bk-summary><b>${ticked.length}</b> of ${newRows.length} new session${newRows.length===1?'':'s'} ticked · ${ticked.reduce((n,r)=>n+(Number(r.metres)||0),0).toLocaleString()}m${rows.some(r=>r.existing)?` · ${rows.filter(r=>r.existing).length} already written (left alone)`:''}</p>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-bk-all>Tick all</button><button type="button" data-bk-none>Untick all</button></div>
${[...byDay.entries()].map(([d,rs])=>`<div style="margin-top:12px"><b>${esc(dayShort(d))}</b>${rs.map(r=>`<div style="border:1px solid #D7E3EC;border-radius:12px;padding:8px 10px;margin-top:6px${r.existing?';opacity:.6':''}"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" style="width:auto;margin:0" data-bk-pick="${esc(r.key)}" ${r.include?'checked':''} ${r.existing||r.error?'disabled':''}> <span><b>${esc(r.dayPart||'')} ${esc(r.squad)}</b> · ${Number(r.metres||0).toLocaleString()}m${r.minutes?` · ~${r.minutes} min`:''}<br><small class="muted">${esc(r.error?`Couldn't draft: ${r.error}`:r.source)}</small></span></label>${!r.existing&&!r.error?`<details style="margin-top:6px"><summary class="muted">Read / edit</summary><textarea rows="10" style="width:100%;font-family:inherit" data-bk-text="${esc(r.key)}">${esc(r.text)}</textarea></details>`:''}</div>`).join('')}</div>`).join('')}
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button type="button" class="primary" data-bk-apply ${ticked.length&&!ui.busy?'':'disabled'}>Apply ${ticked.length} session${ticked.length===1?'':'s'}</button></div><p class="bn-access-status" data-bk-apply-status></p></section>`:''}`;
    const rer=()=>{const y=g.scrollY;B.render(body);try{g.scrollTo(0,y)}catch{}};
    body.querySelector('[data-bk-from]').onchange=e=>{ui.from=e.target.value||ui.from;if(ui.to<ui.from)ui.to=ui.from;ui.squads=null;ui.rows=null;rer();};
    body.querySelector('[data-bk-to]').onchange=e=>{ui.to=e.target.value||ui.to;if(ui.to<ui.from)ui.from=ui.to;ui.squads=null;ui.rows=null;rer();};
    body.querySelectorAll('[data-bk-squad]').forEach(cb=>cb.onchange=()=>{ui.squads=[...body.querySelectorAll('[data-bk-squad]')].filter(x=>x.checked).map(x=>x.dataset.bkSquad);ui.rows=null;rer();});
    body.querySelector('[data-bk-versions]').onchange=e=>{ui.versions=e.target.checked;ui.rows=null;rer();};
    body.querySelector('[data-bk-redo]').onchange=e=>{ui.redo=e.target.checked;ui.rows=null;rer();};
    body.querySelector('[data-bk-clear]')?.addEventListener('click',()=>{ui.rows=null;rer();});
    body.querySelector('[data-bk-generate]').onclick=async()=>{ui.msg='';const st=body.querySelector('[data-bk-status]');ui.busy=true;body.querySelector('[data-bk-generate]').disabled=true;
      try{ui.rows=await B.generate({from:ui.from,to:ui.to,squads:chosen,versions:ui.versions,redoPlanned:ui.redo,onProgress:p=>{if(st.isConnected)st.textContent=`Drafting ${p.done}/${p.total} · ${p.label}`;}});}catch(e){st.className='bn-access-status warn';st.textContent=e?.message||String(e);}
      ui.busy=false;rer();};
    const byKey=k=>(ui.rows||[]).find(r=>r.key===k);
    const summary=()=>{const nr=(ui.rows||[]).filter(r=>!r.existing&&!r.error),tk=nr.filter(r=>r.include);const sm=body.querySelector('[data-bk-summary]');if(sm)sm.innerHTML=`<b>${tk.length}</b> of ${nr.length} new session${nr.length===1?'':'s'} ticked · ${tk.reduce((n,r)=>n+(Number(r.metres)||0),0).toLocaleString()}m`;const ap=body.querySelector('[data-bk-apply]');if(ap){ap.textContent=`Apply ${tk.length} session${tk.length===1?'':'s'}`;ap.disabled=!tk.length||ui.busy;}};
    /* a tick only updates the count -- 6 weeks of drafts is a long page, not redrawn per tap */
    body.querySelectorAll('[data-bk-pick]').forEach(cb=>cb.onchange=()=>{const r=byKey(cb.dataset.bkPick);if(r)r.include=cb.checked;summary();});
    body.querySelectorAll('[data-bk-text]').forEach(t=>t.oninput=()=>{const r=byKey(t.dataset.bkText);if(!r)return;r.text=t.value;try{r.metres=total(M.parser.parse(t.value,{...r.identity,id:'bk-probe'}));}catch{}});
    body.querySelector('[data-bk-all]')?.addEventListener('click',()=>{for(const r of ui.rows||[])if(!r.existing&&!r.error)r.include=true;rer();});
    body.querySelector('[data-bk-none]')?.addEventListener('click',()=>{for(const r of ui.rows||[])r.include=false;rer();});
    body.querySelector('[data-bk-apply]')?.addEventListener('click',async e=>{const st=body.querySelector('[data-bk-apply-status]');e.currentTarget.disabled=true;ui.busy=true;
      const r=await B.apply(ui.rows,{onProgress:p=>{if(st.isConnected)st.textContent=`Saving ${p.done+1}/${p.total} · ${p.label}`;}});ui.busy=false;
      ui.rows=null;ui.msgKind=r.failed.length?'warn':'ok';ui.msg=`Saved ${r.saved} session${r.saved===1?'':'s'}${r.failed.length?` · not saved: ${r.failed.join('; ')}`:''}. They're on the calendar and the swimmers' app.`;rer();});
  };
})(globalThis);
