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
  function itemLines(item){try{return String(M.session?.itemText?.(item)||item.raw||item.text||'').split('\n');}catch{return[String(item?.raw||item?.text||'')]}}
  function title(s){const i=s.identity||{};return text(i.title)||[SLOT[i.dayPart]||i.dayPart,(i.squads||[]).join(' + ')].filter(Boolean).join(' · ')||'Session';}
  function athletesIn(squads){const want=new Set((squads||[]).map(x=>text(x).toLowerCase()));return(M.state?.athletes||[]).filter(a=>a&&a.active!==false&&text(a.squad).toLowerCase().split(/[,/]+/).map(x=>x.trim()).some(x=>want.has(x))).sort((a,b)=>text(a.full_name).localeCompare(text(b.full_name)));}
  const yieldTurn=()=>new Promise(r=>setTimeout(r,0));

  // ---------- page builders ----------
  function headerHtml(s,who){const i=s.identity||{};return`<header class="sp-pg-head"><div><small>${esc([dayLong(i.date),SLOT[i.dayPart]||i.dayPart,i.course].filter(Boolean).join(' · '))}</small><h2>${esc(title(s))}</h2>${who?`<p class="sp-pg-who">${esc(who)}</p>`:''}</div><strong>${num(total(s))}m</strong></header>`;}
  function squadPage(s){
    const purpose=brief(s);
    const blocks=(s.blocks||[]).map(b=>`<section class="sp-pg-block"><h3><span>${esc(b.title||'Block')}</span><span>${num(blockMetres(b))}m</span></h3><div class="sp-pg-lines">${(b.items||[]).flatMap(it=>itemLines(it).map(l=>{const ind=(l.match(/^\s*/)||[''])[0].length;const t=l.trim();if(!t)return'';return`<p class="${it.kind==='cue'?'cue':''}" style="padding-left:${Math.min(ind,8)*6}px">${esc(t)}</p>`;})).join('')}</div></section>`).join('');
    return`<article class="sp-pg">${headerHtml(s,'')}${purpose?`<p class="sp-pg-purpose">${esc(purpose)}</p>`:''}${blocks}</article>`;
  }
  function targetText(t){if(!t)return'';if(t.status==='ok')return[t.seconds?`Target ${clock(t.seconds)}`:'',t.sendOff?`leave ${clock(t.sendOff)}`:''].filter(Boolean).join(' · ');if(t.status==='pattern'||t.status==='pattern_fallback'){const seen=[];for(const r of t.rows||[]){const v=r.seconds?`${r.zone||''} ${clock(r.seconds)}`.trim():r.hr?`${r.zone||''} HR ${r.hr}${r.sr?` / SR ${r.sr}`:''}`.trim():'';if(v&&!seen.includes(v))seen.push(v);}return seen.join(' · ');}if(t.status==='rep_race')return(t.rows||[]).filter(r=>r.status==='ok'&&r.seconds).map(r=>`#${r.rep} ${clock(r.seconds)}`).join(' · ');if(t.status==='hr_sr')return[`HR ${t.hr||'—'}`,t.sr?`SR ${t.sr}`:''].filter(Boolean).join(' · ');return'';}
  function swimmerPage(a,s,v){
    // v = swimmer-invite-bn.js safeSession(a,s): this swimmer's own version (null = no individual version).
    if(!v)return squadPage(s).replace('<article class="sp-pg">',`<article class="sp-pg"><p class="sp-pg-note">${esc(a.full_name||'')} · squad session</p>`);
    const mod=v.modification?.finishLabel&&v.modification.finishSource&&v.modification.finishSource!=='planned'?`Your version · ${text(v.modification.finishLabel)}`:'';
    const purpose=v.purpose?uniq([text(v.purpose.system),text(v.purpose.sessionFocus),text(v.purpose.technical)]).join(' · '):brief(s);
    const blocks=(v.blocks||[]).map(b=>`<section class="sp-pg-block"><h3><span>${esc(b.label||'Block')}</span><span>${num(b.metres)}m</span></h3><div class="sp-pg-lines">${(b.notes||[]).map(n=>`<p class="cue">${esc(n)}</p>`).join('')}${(b.items||[]).map(i=>{const h=i.how||{},extra=[...(h.composition||[]),...(h.pattern||[])].map(x=>text(x)).filter(Boolean),cues=(h.cues||[]).map(x=>text(x)).filter(Boolean),tt=targetText(i.target);return`<div class="sp-pg-item"><p><b>${esc(i.label||'Set')}</b> <span class="m">${num(i.metres)}m</span></p>${extra.length?`<p class="sub">${esc(extra.join(' · '))}</p>`:''}${h.rest?`<p class="sub">${esc(h.rest)}s rest</p>`:''}${cues.length?`<p class="cue">${esc(cues.join(' · '))}</p>`:''}${tt?`<p class="tgt">${esc(tt)}</p>`:''}</div>`;}).join('')}</div></section>`).join('');
    const i=s.identity||{};
    return`<article class="sp-pg"><header class="sp-pg-head"><div><small>${esc([dayLong(i.date),SLOT[i.dayPart]||i.dayPart,i.course].filter(Boolean).join(' · '))}</small><h2>${esc(title(s))}</h2><p class="sp-pg-who">${esc(a.full_name||'')}${mod?` · ${esc(mod)}`:''}</p></div><strong>${num(v.metres||total(s))}m</strong></header>${purpose?`<p class="sp-pg-purpose">${esc(purpose)}</p>`:''}${blocks}</article>`;
  }
  function coverPage(heading,who,list,from,to){
    const metres=list.reduce((n,s)=>n+total(s),0);
    return`<article class="sp-pg sp-cover"><small>${esc(`${dayShort(from)} – ${dayShort(to)}`)}</small><h1>${esc(heading)}</h1>${who?`<p class="sp-pg-who">${esc(who)}</p>`:''}<table><thead><tr><th>Day</th><th>Session</th><th>Metres</th></tr></thead><tbody>${list.map(s=>`<tr><td>${esc(dayShort(s.identity.date))}${s.identity.dayPart?` ${esc(s.identity.dayPart)}`:''}</td><td>${esc(title(s))}</td><td>${num(total(s))}m</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">${list.length} session${list.length===1?'':'s'}</td><td>${num(metres)}m</td></tr></tfoot></table><p class="sp-cover-app">Your sessions are also on the swimmer app — open your link from your coach.</p></article>`;
  }
  P.squadPackHtml=({from,to,squads})=>{const list=sessionsBetween(from,to,squads);return list.length?coverPage('Holiday training',(squads||[]).join(' · '),list,from,to)+list.map(squadPage).join(''):'';};
  // One swimmer's pack (or several, one after another). Async: one session projection per turn, never one long freeze.
  P.swimmerPackHtml=async({from,to,squads,athleteIds,onProgress})=>{
    const X=M.swimmerInviteBN||M.swimmerInvite||null,project=X?.safeSession||null;
    const ids=new Set((athleteIds||[]).map(String)),ath=(M.state?.athletes||[]).filter(a=>ids.has(String(a.id)));
    const parts=[];let n=0;
    for(const a of ath){
      const mine=text(a.squad).toLowerCase().split(/[,/]+/).map(x=>x.trim()).filter(Boolean);
      const want=(squads||[]).length?(squads||[]).filter(q=>mine.includes(text(q).toLowerCase())):mine;
      const list=sessionsBetween(from,to,want.length?want:mine);
      if(!list.length)continue;
      const pages=[coverPage('Holiday training',a.full_name||'',list,from,to)];
      for(const s of list){await yieldTurn();let v=null;try{v=project?project(a,s):null}catch{}pages.push(swimmerPage(a,s,v));n++;try{onProgress?.({done:n,name:a.full_name||''})}catch{}}
      parts.push(pages.join(''));
    }
    return parts.join('');
  };

  // ---------- print view ----------
  const CSS=`#msos-print-root{position:fixed;inset:0;z-index:99990;background:#e9eef2;overflow:auto;-webkit-overflow-scrolling:touch}
#msos-print-root .sp-print-bar{position:sticky;top:0;z-index:2;display:flex;gap:8px;align-items:center;padding:10px 12px;background:#0d4566;color:#fff}
#msos-print-root .sp-print-bar b{flex:1;font-size:14px}#msos-print-root .sp-print-bar button{border:0;border-radius:10px;padding:10px 14px;font-weight:700;font-size:14px}
#msos-print-root .sp-print-bar [data-print-go]{background:#3DD6D0;color:#06101C}#msos-print-root .sp-print-bar [data-print-close]{background:#fff;color:#0d4566}
#msos-print-root .sp-print-pages{max-width:800px;margin:12px auto;padding:0 8px}
.sp-pg{background:#fff;color:#10202c;font:13px/1.35 -apple-system,system-ui,Segoe UI,Roboto,sans-serif;padding:18px 20px;margin:0 0 12px;border-radius:6px;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.sp-pg-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:2px solid #0d4566;padding-bottom:8px;margin-bottom:10px}
.sp-pg-head small{color:#4b6474;font-size:12px}.sp-pg-head h2{margin:2px 0 0;font-size:19px;color:#0d4566}.sp-pg-head strong{font-size:20px;color:#0d4566;white-space:nowrap}
.sp-pg-who{margin:3px 0 0;font-weight:700;font-size:13px}.sp-pg-note{margin:0 0 6px;color:#4b6474;font-size:12px}
.sp-pg-purpose{margin:0 0 10px;padding:6px 9px;background:#eef6f8;border-left:3px solid #3DD6D0;font-size:12px}
.sp-pg-block{margin:0 0 10px;break-inside:avoid}.sp-pg-block h3{display:flex;justify-content:space-between;margin:0 0 4px;padding:3px 0;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:#0d4566;border-bottom:1px solid #cbdde5}
.sp-pg-lines p{margin:2px 0}.sp-pg-lines p.cue{color:#4b6474;font-style:italic}.sp-pg-item{margin:0 0 5px;break-inside:avoid}.sp-pg-item .m{color:#4b6474;font-size:12px}
.sp-pg-item .sub{color:#33505f;font-size:12px;margin-left:10px}.sp-pg-item .cue{margin-left:10px}.sp-pg-item .tgt{margin-left:10px;font-weight:700;color:#0d4566;font-size:12px}
.sp-cover h1{margin:2px 0 4px;font-size:26px;color:#0d4566}.sp-cover small{color:#4b6474}.sp-cover table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}
.sp-cover th,.sp-cover td{text-align:left;padding:5px 6px;border-bottom:1px solid #dbe6ec}.sp-cover td:last-child,.sp-cover th:last-child{text-align:right;white-space:nowrap}.sp-cover tfoot td{font-weight:700;border-top:2px solid #0d4566}
.sp-cover-app{color:#4b6474;font-size:12px}
@media print{@page{size:A4;margin:12mm}body.msos-printing>*:not(#msos-print-root){display:none!important}body.msos-printing{background:#fff!important}
#msos-print-root{position:static!important;overflow:visible!important;background:#fff!important}#msos-print-root .sp-print-bar{display:none!important}
#msos-print-root .sp-print-pages{max-width:none;margin:0;padding:0}.sp-pg{box-shadow:none;border-radius:0;margin:0;padding:0;break-after:page;page-break-after:always}.sp-pg:last-child{break-after:auto;page-break-after:auto}}`;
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
  let ui={from:'',to:'',squads:null,athlete:''};
  P.render=body=>{
    if(!body)return;
    if(!ui.from){ui.from=nzToday();ui.to=addDay(ui.from,27);}
    const squadsAll=squadsBetween(ui.from,ui.to);
    if(!ui.squads)ui.squads=squadsAll.slice();
    const chosen=ui.squads.filter(q=>squadsAll.some(x=>x.toLowerCase()===q.toLowerCase()));
    const list=sessionsBetween(ui.from,ui.to,chosen);
    const swimmers=athletesIn(chosen),owner=isOwner();
    const swimmerSendable=!!(M.swimmerInviteBN?.publishSessionsToSquads);
    body.innerHTML=`<section class="page-card sp-pack"><div class="eyebrow">SESSION PDFs · HOLIDAY PACK</div>
<p class="muted">Pick the dates and squads. Every session written in that range goes into the PDF and onto the swimmers' app.</p>
<div class="sp-pack-dates" style="display:flex;gap:10px;flex-wrap:wrap"><label style="display:grid;gap:3px;flex:1 1 140px">From <input type="date" data-pack-from value="${esc(ui.from)}"></label><label style="display:grid;gap:3px;flex:1 1 140px">To <input type="date" data-pack-to value="${esc(ui.to)}"></label></div>
<div class="sp-pack-squads" style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0">${squadsAll.length?squadsAll.map(q=>`<label style="display:inline-flex;gap:6px;align-items:center;width:auto"><input type="checkbox" style="width:auto;margin:0" data-pack-squad="${esc(q)}" ${chosen.some(x=>x.toLowerCase()===q.toLowerCase())?'checked':''}> ${esc(q)}</label>`).join(''):'<span class="muted">No sessions written in these dates yet.</span>'}</div>
<div class="sp-pack-list" data-pack-list>${list.length?`<p><b>${list.length} session${list.length===1?'':'s'}</b> · ${num(list.reduce((n,s)=>n+total(s),0))}m</p><ul style="margin:4px 0 0;padding-left:18px">${list.map(s=>`<li>${esc(dayShort(s.identity.date))}${s.identity.dayPart?` ${esc(s.identity.dayPart)}`:''} · ${esc(title(s))} · ${num(total(s))}m</li>`).join('')}</ul>`:'<p class="muted">Write the sessions first (Write session, pick each date), then come back here.</p>'}</div>
</section>
<section class="page-card"><div class="eyebrow">PDF</div>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-pack-squad-pdf ${list.length?'':'disabled'}>Squad PDF</button></div>
<p class="muted" style="margin-top:10px">Swimmer PDF — each swimmer's own version (their modifications and targets):</p>
<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><select data-pack-athlete><option value="">Choose a swimmer…</option><option value="*" ${ui.athlete==='*'?'selected':''}>Every swimmer in these squads (${swimmers.length})</option>${swimmers.map(a=>`<option value="${esc(a.id)}" ${String(ui.athlete)===String(a.id)?'selected':''}>${esc(a.full_name||'')}${a.squad?` · ${esc(a.squad)}`:''}</option>`).join('')}</select><button type="button" data-pack-swimmer-pdf ${list.length?'':'disabled'}>Swimmer PDF</button></div>
<p class="bn-access-status" data-pack-pdf-status></p></section>
${owner?`<section class="page-card"><div class="eyebrow">SWIMMERS' APP</div>
<p class="muted">Puts these sessions on every swimmer's app in the chosen squads (up to 6 weeks ahead), each in their own version. Saving a session also updates it automatically.</p>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-pack-send ${list.length&&swimmerSendable?'':'disabled'}>Send to the swimmers' app</button>${M.swimmerInviteBN?.openJoinRequests?'<button type="button" data-pack-join>Swimmer join link + requests</button>':''}</div>
<p class="bn-access-status" data-pack-send-status></p></section>`:''}`;
    const rerender=()=>P.render(body);
    body.querySelector('[data-pack-from]').onchange=e=>{ui.from=e.target.value||ui.from;if(ui.to<ui.from)ui.to=ui.from;ui.squads=null;rerender();};
    body.querySelector('[data-pack-to]').onchange=e=>{ui.to=e.target.value||ui.to;if(ui.to<ui.from)ui.from=ui.to;ui.squads=null;rerender();};
    body.querySelectorAll('[data-pack-squad]').forEach(cb=>cb.onchange=()=>{ui.squads=[...body.querySelectorAll('[data-pack-squad]')].filter(x=>x.checked).map(x=>x.dataset.packSquad);rerender();});
    const sel=body.querySelector('[data-pack-athlete]');sel.onchange=()=>{ui.athlete=sel.value;};
    const pdfStatus=body.querySelector('[data-pack-pdf-status]');
    body.querySelector('[data-pack-squad-pdf]').onclick=()=>{const html=P.squadPackHtml({from:ui.from,to:ui.to,squads:chosen});if(!html){pdfStatus.textContent='No sessions in these dates.';return;}P.showPrintView(html,`Holiday training ${chosen.join(' ')} ${ui.from} to ${ui.to}`);};
    body.querySelector('[data-pack-swimmer-pdf]').onclick=async e=>{
      const v=sel.value;if(!v){pdfStatus.textContent='Choose a swimmer first.';return;}
      const ids=v==='*'?swimmers.map(a=>a.id):[v];const btn=e.currentTarget;btn.disabled=true;pdfStatus.textContent='Building…';
      try{const html=await P.swimmerPackHtml({from:ui.from,to:ui.to,squads:chosen,athleteIds:ids,onProgress:p=>{pdfStatus.textContent=`Building… ${p.done} pages${p.name?` · ${p.name}`:''}`;}});
        if(!html){pdfStatus.textContent='No sessions for that swimmer in these dates.';return;}
        const who=v==='*'?chosen.join(' '):(swimmers.find(a=>String(a.id)===String(v))?.full_name||'Swimmer');
        pdfStatus.textContent='';P.showPrintView(html,`Holiday training ${who} ${ui.from} to ${ui.to}`);
      }catch(err){pdfStatus.textContent=err?.message||String(err);}finally{btn.disabled=false;}
    };
    const send=body.querySelector('[data-pack-send]');
    if(send)send.onclick=async()=>{const out=body.querySelector('[data-pack-send-status]');send.disabled=true;out.className='bn-access-status';out.textContent='Sending…';
      try{const r=await M.swimmerInviteBN.publishSessionsToSquads(chosen,p=>{out.textContent=`Sending… ${p.done}/${p.total}${p.name?` · ${p.name}`:''}`;});
        out.className=`bn-access-status ${r.failed?'warn':'ok'}`;
        out.textContent=r.total?`Sent to ${r.ok} of ${r.total} swimmers${r.failed?` · ${r.failed} didn't go (check you're signed in and online, then send again)`:''}.`:'No active swimmers in these squads.';
      }catch(err){out.className='bn-access-status warn';out.textContent=err?.message||String(err);}finally{send.disabled=false;}};
    body.querySelector('[data-pack-join]')?.addEventListener('click',()=>M.swimmerInviteBN.openJoinRequests());
  };
})(globalThis);
