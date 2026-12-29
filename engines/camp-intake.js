/* McLay Swimming OS — adding a visiting team's swimmers to a camp (29 Dec 2026).
 *
 * Andy: "Can we send an invite to Shane for camp to add his swimmers details and t400 results, tm file or database info
 * so it's live for camp". Shane (Timaru) is invited as a coach for the "Camp" group. On the Board a "Camp swimmers"
 * button opens one screen with two ways in:
 *   - a TM Results File (.zip / .hy3, e.g. from SwimInfo): MSOS lists the clubs and swimmers in it, he ticks his club,
 *     and those swimmers come in with their dates of birth, SNZ numbers and every swim in the file;
 *   - typed lines, one swimmer each: "Name, birth year or date, M/F, T400 time, stroke" (T400 optional).
 * The saving is done by the msos-camp-intake edge function (one owner), which only ever adds camp visitors and never
 * changes a club swimmer. T400s typed here go through the normal T400 owner (M.timing.saveT400).
 */
(function(){
  'use strict';
  const M=window.MSOS4=window.MSOS4||{};
  const X=M.campIntake=M.campIntake||{};
  if(X.installed)return;X.installed=true;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const lc=s=>String(s||'').trim().toLowerCase();
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Auckland'}).format(new Date());
  const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
  // the group (name, first and last day) that is on or coming up within three weeks, and that this coach may add to
  X.group=(state=M.state)=>{const role=M.access?.role?.()||'owner',mine=M.access?.assignedSquads?.()||new Set();const t=today();const span=new Map();
    for(const a of state?.athletes||[])for(const g of Array.isArray(a?.source_profile?.msos_groups)?a.source_profile.msos_groups:[]){if(!g?.name)continue;const k=lc(g.name),s=span.get(k)||{name:g.name,from:g.from,to:g.to};if(g.from&&(!s.from||g.from<s.from))s.from=g.from;if(g.to&&(!s.to||g.to>s.to))s.to=g.to;span.set(k,s);}
    for(const s of span.values()){if(!s.from||!s.to)continue;if(t<shift(s.from,-21)||t>shift(s.to,1))continue;if(role==='owner'||mine.has(lc(s.name)))return s;}return null;};
  X.button=()=>{const g=X.group();return g?`<button data-msos-camp-intake title="Add ${esc(g.name)} swimmers">${esc(g.name)} swimmers</button>`:'';};
  const org=()=>M.cloud?.org?.()||M.state?.settings?.organisationId||'';
  async function call(body){const f=M.cloud?.fetch||M.cloudSessionEngine?.fetch;if(!f)throw new Error('Sign in first (Connection page).');
    const r=await f('/functions/v1/msos-camp-intake',{method:'POST',body:JSON.stringify({organisation_id:org(),...body})});if(r?.error)throw new Error(r.error);return r;}
  async function fileB64(file){const buf=new Uint8Array(await file.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=0x8000)s+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000));return btoa(s);}
  // "Jane Smith, 2011, F, 5:12.3, Free" -> {name, birth_year|dob, sex, t400, stroke}
  const STROKES={fr:'Freestyle',free:'Freestyle',freestyle:'Freestyle',bk:'Backstroke',back:'Backstroke',backstroke:'Backstroke',br:'Breaststroke',breast:'Breaststroke',breaststroke:'Breaststroke',fly:'Butterfly',butterfly:'Butterfly',im:'IM'};
  X.parseLines=txt=>String(txt||'').split(/\n/).map(l=>l.split(/[,\t;]/).map(x=>x.trim()).filter(Boolean)).filter(p=>p.length).map(p=>{const o={name:p[0].replace(/\s+/g,' ')};
    for(const v of p.slice(1)){let m;if(/^(19|20)\d{2}$/.test(v))o.birth_year=v;else if(/^\d{4}-\d{2}-\d{2}$/.test(v))o.dob=v;else if((m=v.match(/^(\d{1,2})[/.](\d{1,2})[/.]((?:19|20)\d{2})$/)))o.dob=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
      else if(/^(m|f|male|female|boy|girl)$/i.test(v))o.sex=/^(f|female|girl)$/i.test(v)?'F':'M';else if(/^\d{1,2}:\d{2}(\.\d{1,2})?$/.test(v))o.t400=v;else if(STROKES[lc(v)])o.stroke=STROKES[lc(v)];}
    return o;}).filter(o=>o.name.split(' ').length>=2);
  function take(rows,group){let n=0;for(const r of rows||[]){if((M.state.athletes||[]).some(a=>a.id===r.id))continue;(M.state.athletes=M.state.athletes||[]).push({...r});n++;}if(n)try{M.store?.save?.(M.state)}catch{}return n;}
  X.open=()=>{const g=X.group();if(!g){M.toast?.('No camp is set up yet.');return;}const UI=M.ui;
    UI.modal(`${g.name} swimmers · ${g.from} – ${g.to}`,`
      <label>Home club<input data-ci-club type="text" value="Timaru" placeholder="Club"></label>
      <h4 style="margin:12px 0 4px">From a results file</h4>
      <p class="muted" style="margin:0 0 6px">A TM Results File (.zip or .hy3) from a meet your swimmers swam, e.g. from SwimInfo. Brings in names, birth dates and every time in the file.</p>
      <input data-ci-file type="file" accept=".zip,.hy3,.ZIP,.HY3"><div data-ci-read></div>
      <h4 style="margin:14px 0 4px">Or type them</h4>
      <p class="muted" style="margin:0 0 6px">One swimmer a line: name, birth year, M/F, T400 time and stroke if you have one.<br><code>Jane Smith, 2011, F, 5:12.3, Free</code></p>
      <textarea data-ci-lines rows="6" style="width:100%" placeholder="Jane Smith, 2011, F, 5:12.3, Free"></textarea>
      <div data-ci-out class="muted" style="margin-top:8px"></div>`,`<button data-ci-add-lines>Add typed swimmers</button>`);
    const host=document.querySelector('#modalHost')||document;const $=s=>host.querySelector(s);const out=$('[data-ci-out]');const club=()=>$('[data-ci-club]')?.value||'';
    let file=null,b64='';
    $('[data-ci-file]').onchange=async e=>{file=e.target.files?.[0];if(!file)return;const box=$('[data-ci-read]');box.textContent='Reading the file…';
      try{b64=await fileB64(file);const r=await call({action:'read',group:g.name,name:file.name,file_b64:b64});const want=lc(club());
        const pick=(r.clubs.find(c=>want&&(lc(c.name).includes(want)||lc(c.code)===want))||{}).code;
        box.innerHTML=`<p><b>${esc(r.meet?.name||file.name)}</b> · ${r.swimmers.length} swimmers</p><div style="display:flex;gap:6px;flex-wrap:wrap">${r.clubs.map(c=>`<button data-ci-club-pick="${esc(c.code)}" class="${c.code===pick?'active':''}">${esc(c.name||c.code)} · ${c.count}</button>`).join('')}</div>
          <div data-ci-list style="max-height:40vh;overflow:auto;margin-top:8px">${r.swimmers.map(s=>`<label style="display:flex;gap:8px;align-items:center;padding:3px 0"><input type="checkbox" data-ci-key="${esc(s.key)}" data-ci-of="${esc(s.club)}" ${s.club===pick&&s.state!=='ours'?'checked':''} ${s.state==='ours'?'disabled':''}><span><b>${esc(s.name)}</b> <span class="muted">${esc(s.club)} · ${esc(s.dob||'')} · ${s.swims} swims${s.state==='ours'?' · already one of ours':s.state==='camp'?' · already in camp (adds new times)':''}</span></span></label>`).join('')}</div>
          <button data-ci-add-file style="margin-top:8px">Add ticked swimmers and their times</button>`;
        box.querySelectorAll('[data-ci-club-pick]').forEach(b=>b.onclick=()=>{box.querySelectorAll('[data-ci-club-pick]').forEach(x=>x.classList.toggle('active',x===b));box.querySelectorAll('[data-ci-key]:not([disabled])').forEach(c=>c.checked=c.dataset.ciOf===b.dataset.ciClubPick);});
        box.querySelector('[data-ci-add-file]').onclick=async()=>{const keys=[...box.querySelectorAll('[data-ci-key]:checked')].map(c=>c.dataset.ciKey);if(!keys.length){out.textContent='Tick the swimmers to add.';return;}out.textContent='Adding…';
          try{const a=await call({action:'add',group:g.name,name:file.name,file_b64:b64,keys,home_club:club()});take(a.added,g);out.innerHTML=`<b>Added ${a.added.length} swimmer${a.added.length===1?'':'s'}</b> and ${a.swims} times from ${esc(a.meet||'the file')}.${a.already.length?` ${a.already.length} already here.`:''}`;try{M.ui.renderCurrent?.()}catch{}}catch(e){out.textContent=e.message;}};
      }catch(e){box.textContent=e.message;}};
    $('[data-ci-add-lines]').onclick=async()=>{const rows=X.parseLines($('[data-ci-lines]').value);if(!rows.length){out.textContent='Type at least one swimmer: first and last name.';return;}out.textContent='Adding…';
      try{const r=await call({action:'add_manual',group:g.name,home_club:club(),swimmers:rows.map(({t400,stroke,...s})=>s)});take(r.added,g);
        // T400s go through the T400 owner, matched back by name
        let t=0;const all=[...(r.added||[]),...(r.already||[]).map(x=>({id:x.athlete_id,full_name:x.name,ours:x.ours}))];
        for(const row of rows){if(!row.t400)continue;const a=all.find(x=>lc(x.full_name)===lc(row.name)&&!x.ours);if(!a)continue;try{M.timing?.saveT400?.(a.id,row.t400,M.currentSession?.(),M.state,today(),row.stroke||'Freestyle');t++;}catch{}}
        out.innerHTML=`<b>Added ${r.added.length} swimmer${r.added.length===1?'':'s'}</b>${t?` and ${t} T400${t===1?'':'s'}`:''}.${r.already.length?` ${r.already.length} already here${r.already.some(x=>x.ours)?' (club swimmers are left as they are)':''}.`:''}`;try{M.ui.renderCurrent?.()}catch{}}catch(e){out.textContent=e.message;}};
  };
  document.addEventListener('click',e=>{const b=e.target?.closest?.('[data-msos-camp-intake]');if(b){e.preventDefault();X.open();}});
})();
