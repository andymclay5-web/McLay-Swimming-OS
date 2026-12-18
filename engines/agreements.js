'use strict';
/* 19 Dec 2026 (Andy: privacy statement, swimmer terms and coach agreement agreed to inside MSOS). Owner of agreements
   in the coach app:
   - an assistant coach taps I agree to the coach agreement before the coach view opens (again whenever its version
     goes up). Recorded in the cloud (msos_agreement_accept, checked by the server against their sign-in).
     Offline-first: an agreement tapped with no signal lets them in and is sent when the phone is next online.
   - Coach Hub > Agreements (head coach only): who has agreed to which version, and who is still waiting -- swimmers
     with app access or a parent link, and assistant coaches (msos_agreements_overview, owner-only on the server).
   The wording is engines/agreements-text.js. The head coach agrees to nothing: it is his business. */
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const A=M.agreements={build:'v4-agreements-20261219'};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const KEY='msos_coach_agreed_v1';
  const docs=()=>g.MSOS_AGREEMENTS||null;
  const fetcher=()=>M.cloudSessionEngine?.fetch||M.cloud?.fetch||null;
  async function rpc(name,body){const f=fetcher();if(!f)throw new Error('Cloud connection is not available on this device.');return f(`/rest/v1/rpc/${name}`,{method:'POST',body:JSON.stringify(body||{})});}
  function local(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch{return null}}
  function saveLocal(v){try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}}
  const isAssistant=()=>M.access?.role?.()==='assistant'&&!!M.teamAccess?.isSignedIn?.();
  A.needsCoachAgreement=()=>{const d=docs();if(!d||!isAssistant())return false;const l=local();return!(l&&Number(l.version)>=d.versions.coach_agreement&&l.user===userKey());};
  function userKey(){return String(M.store?.auth?.()?.user?.id||M.teamAccess?.signedInEmail?.()||'');}

  let checking=false,shown=false;
  // Cheap when already agreed (a local read); otherwise asks the cloud once, and only shows the screen if the cloud
  // has no agreement either. A pending offline agreement is sent here when the phone is online.
  A.check=async()=>{
    const d=docs();if(!d||!isAssistant()||checking)return;
    const l=local(),v=d.versions.coach_agreement;
    if(l&&l.user===userKey()&&Number(l.version)>=v){if(!l.synced)sendPending(l);return;}
    checking=true;
    try{const st=await rpc('msos_agreement_status',{p_for_coach:true});const have=Number(st?.agreed?.coach_agreement)||0;
      if(have>=v){saveLocal({version:have,user:userKey(),synced:true});hide();}else show();}
    catch{show();}
    finally{checking=false;}
  };
  async function sendPending(l){try{await rpc('msos_agreement_accept',{p_doc:'coach_agreement',p_version:Number(l.version),p_role:'coach',p_device_label:String(navigator.userAgent||'').slice(0,120)});saveLocal({...l,synced:true});}catch{}}

  function style(){if(document.querySelector('#msos-agree-style'))return;const s=document.createElement('style');s.id='msos-agree-style';
    s.textContent=`.msos-agree{position:fixed;inset:0;z-index:100000;background:#f4f7fa;overflow:auto;-webkit-overflow-scrolling:touch;color:#0b2233}
.msos-agree-in{max-width:640px;margin:0 auto;padding:max(20px,env(safe-area-inset-top)) 18px 32px}
.msos-agree .eyebrow{font-size:12px;letter-spacing:.08em;color:#4a6478;font-weight:700}
.msos-agree-doc{background:#fff;border:1px solid #d6e1ea;border-radius:14px;padding:12px 16px;margin:12px 0;font-size:15px;line-height:1.5}
.msos-agree-doc h2{font-size:19px;margin:6px 0 8px}.msos-agree-doc h3{font-size:16px;margin:14px 0 4px}.msos-agree-doc ul{padding-left:20px}
.msos-agree details summary{cursor:pointer;font-weight:600;padding:8px 0}
.msos-agree-yes{display:block;width:100%;min-height:52px;border:0;border-radius:14px;background:#0d4566;color:#fff;font:inherit;font-weight:800;font-size:17px;margin-top:8px}
.msos-agree-err{color:#a12a2a;font-weight:600}
.agr-table{width:100%;border-collapse:collapse;font-size:14px}.agr-table th,.agr-table td{text-align:left;padding:7px 6px;border-bottom:1px solid #e3ebf1;vertical-align:top}
.agr-wait{color:#a15c00;font-weight:700}.agr-ok{color:#1d6b3a;font-weight:700}`;document.head.appendChild(s);}
  function hide(){shown=false;document.querySelector('#msos-agree')?.remove();}
  function show(err=''){
    const d=docs();if(!d)return;style();shown=true;
    let el=document.querySelector('#msos-agree');if(!el){el=document.createElement('div');el.id='msos-agree';el.className='msos-agree';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.appendChild(el);}
    el.innerHTML=`<div class="msos-agree-in"><p class="eyebrow">MCLAY SWIMMING OS · BEFORE YOU START</p><p>Please read and agree to the coach agreement to open the coach view.</p>
      <div class="msos-agree-doc">${d.html.coach_agreement}</div>
      <details><summary>Read our privacy statement</summary><div class="msos-agree-doc">${d.html.privacy}</div></details>
      ${err?`<p class="msos-agree-err">${esc(err)}</p>`:''}<button type="button" class="msos-agree-yes" data-agree-yes>I agree</button></div>`;
    el.querySelector('[data-agree-yes]').onclick=async e=>{e.target.disabled=true;e.target.textContent='Saving…';
      const v=d.versions.coach_agreement;
      try{await rpc('msos_agreement_accept',{p_doc:'coach_agreement',p_version:v,p_role:'coach',p_device_label:String(navigator.userAgent||'').slice(0,120)});saveLocal({version:v,user:userKey(),synced:true});hide();}
      catch(err){
        // No signal at the pool: let the coach in and send it later. A refusal from the cloud is shown instead.
        if(navigator.onLine===false||/Failed to fetch|NetworkError|network|not available/i.test(String(err?.message||err))){saveLocal({version:v,user:userKey(),synced:false,at:new Date().toISOString()});hide();}
        else show(err?.message||String(err));}};
  }
  A.isShowing=()=>shown;

  // Coach Hub > Agreements (head coach). Read-only list from the cloud.
  A.render=async body=>{
    const d=docs();style();body.innerHTML='<p class="page-card muted">Loading agreements…</p>';
    const org=M.cloud?.org?.();
    if(!d){body.innerHTML='<p class="page-card warn-text">The agreement wording did not load on this phone. Reload the app.</p>';return;}
    if(!org){body.innerHTML='<p class="page-card muted">Turn on cloud sync on this phone to see agreements.</p>';return;}
    let o;try{o=await rpc('msos_agreements_overview',{p_org:org});}catch(err){body.innerHTML=`<p class="page-card warn-text">${esc(err?.message||err)}</p>`;return;}
    const sv=d.versions.swimmer_terms,cv=d.versions.coach_agreement,ag=Array.isArray(o?.agreements)?o.agreements:[];
    const when=t=>{try{return new Date(t).toLocaleDateString('en-NZ',{day:'numeric',month:'short',year:'numeric',timeZone:'Pacific/Auckland'})}catch{return''}};
    const latestFor=(pred,v)=>ag.find(x=>pred(x)&&Number(x.version)>=v)||null;
    const coachRows=(o?.coaches||[]).map(c=>{const a=latestFor(x=>x.user_id===c.user_id&&x.doc==='coach_agreement',cv);
      return`<tr><td>${esc(c.name||'Coach')}</td><td>${a?`<span class="agr-ok">Agreed</span> ${esc(when(a.agreed_at))}`:'<span class="agr-wait">Waiting</span>'}</td></tr>`;}).join('');
    const swimRows=(o?.swimmers||[]).map(s=>{const a=latestFor(x=>x.athlete_id===s.athlete_id&&x.doc==='swimmer_terms',sv);
      const access=[s.device?'App (QR)':'',s.account?'App (account)':'',s.parent_link?'Parent link':''].filter(Boolean).join(', ');
      const by=a?(a.role==='parent'?`parent${a.name?` (${esc(a.name)})`:''}`:'swimmer'):'';
      return`<tr><td>${esc(s.name||'')}</td><td>${esc(access)}</td><td>${a?`<span class="agr-ok">Agreed</span> by ${by}, ${esc(when(a.agreed_at))}`:'<span class="agr-wait">Waiting</span>'}</td></tr>`;}).join('');
    const waiting=(o?.swimmers||[]).filter(s=>!latestFor(x=>x.athlete_id===s.athlete_id&&x.doc==='swimmer_terms',sv)).length+(o?.coaches||[]).filter(c=>!latestFor(x=>x.user_id===c.user_id&&x.doc==='coach_agreement',cv)).length;
    body.innerHTML=`<section class="page-card"><p>${waiting?`<b>${waiting} still to agree.</b> They see the terms the next time they open the app.`:'Everyone with access has agreed.'}</p>
        <p class="muted">Swimmer terms version ${sv} · coach agreement version ${cv}. Swimmers under 13 need a parent to agree.</p></section>
      <section class="page-card"><h3>Coaches</h3>${coachRows?`<table class="agr-table"><thead><tr><th>Coach</th><th>Coach agreement</th></tr></thead><tbody>${coachRows}</tbody></table>`:'<p class="muted">No assistant coaches yet.</p>'}</section>
      <section class="page-card"><h3>Swimmers</h3>${swimRows?`<table class="agr-table"><thead><tr><th>Swimmer</th><th>Access</th><th>Terms</th></tr></thead><tbody>${swimRows}</tbody></table>`:'<p class="muted">No swimmers have app access or a parent link yet.</p>'}</section>
      <section class="page-card"><details><summary>Swimmer and parent terms</summary><div class="msos-agree-doc">${d.html.swimmer_terms}</div></details>
        <details><summary>Coach agreement</summary><div class="msos-agree-doc">${d.html.coach_agreement}</div></details>
        <details><summary>Privacy statement</summary><div class="msos-agree-doc">${d.html.privacy}</div></details></section>`;
  };

  // Checks on open and every 30s (cheap once agreed), so a coach who signs in or is switched to assistant mid-session
  // is asked straight away. Never navigates, never touches the session: it only covers the screen until agreed.
  function tick(){A.check().catch(()=>{});}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(tick,1200));else setTimeout(tick,1200);
  setInterval(tick,30000);
  addEventListener('online',tick);
})(window);
