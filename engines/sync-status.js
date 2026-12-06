'use strict';
// Cloud status dot (27 Oct 2026). Andy: "the constant need to refresh and add to cloud, still we need to come up with that."
// Everything already saves on the phone first and goes to the cloud by itself (app.js cloud queue + flush on the 25 s
// team tick; engines/live-sync.js brings other coaches' changes in live). What was missing: (1) a coach can't SEE that
// it worked, so he refreshes and syncs to be sure; (2) a change waited up to 25 s before it was sent.
//
// Owner of one thing: the small dot beside the build badge that says, in plain words, where this phone's work is --
// "All saved", "Saving… 3 waiting", "Offline — kept on this phone", "Not signed in — kept on this phone only".
// It sends waiting changes a few seconds after they are made (it asks the cloud owner, M.cloud.flush; it never builds
// or changes a record itself), and nothing else.
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const X=M.syncStatus={build:'v4-sync-status-20261027'};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pending=()=>(M.state.pending||[]).length;
  const signedIn=()=>!!M.store?.auth?.()?.access_token;
  // 6 Dec 2026: a change the cloud refuses three times is set aside (app.js C.refused). That used to be silent: race notes
  // were refused for a week (captures.session_id NOT NULL) while this dot said "All saved". Now anything set aside, or
  // already being refused, turns the dot red until it is sent or the coach chooses to keep it on this phone only.
  // Attendance for a swimmer who has left the roster is set aside on purpose (13 Oct) and stays in Roll, so it is not counted.
  const DELIBERATE=/^Swimmer not on this roster$/;
  X.stuck=()=>(M.state.pendingParked||[]).filter(p=>!p.keptLocal&&!DELIBERATE.test(String(p.reason||'')));
  X.refusing=()=>(M.state.pending||[]).filter(p=>(p.refusals||0)>0);
  const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
  X.reasons=()=>{const m=new Map();for(const p of X.stuck()){const k=`${String(p.table||'record').replace(/_/g,' ')} · ${p.reason||'Refused by the cloud'}`;m.set(k,(m.get(k)||0)+1);}return[...m].map(([k,n])=>({text:k,n}));};
  X.state=()=>{
    if((M.access?.role?.()||'owner')==='swimmer')return{k:'none'};
    const n=pending(),online=typeof navigator==='undefined'||navigator.onLine!==false;
    if(!signedIn())return{k:'local',label:'Not signed in',detail:'Everything is kept on this phone only. Sign in to share it with your other coaches and keep a copy in the cloud.',n};
    if(!M.state.settings?.cloudWritesEnabled)return{k:'local',label:'Cloud saving off',detail:'Changes are kept on this phone. Cloud saving is turned off on the Connection screen.',n};
    const stuck=X.stuck().length;
    if(stuck)return{k:'bad',label:`${plural(stuck,'change')} not in cloud`,detail:`The cloud refused ${stuck===1?'this change':'these changes'}. ${stuck===1?'It is':'They are'} safe on this phone, but other coaches and the cloud copy don't have ${stuck===1?'it':'them'}.`,n,stuck,reasons:X.reasons()};
    const refusing=X.refusing().length;
    if(refusing&&online)return{k:'bad',label:`${plural(refusing,'change')} refused`,detail:'The cloud is refusing some changes. Trying again shortly; they are safe on this phone.',n};
    if(!online)return{k:'wait',label:n?`Offline · ${n} waiting`:'Offline',detail:'No signal. Everything is kept on this phone and goes up by itself when the signal is back.',n};
    if(n)return{k:'wait',label:`Saving · ${n} waiting`,detail:'Sending your latest changes to the cloud now. Nothing to do.',n};
    const live=!!M.liveSync?.live?.();
    return{k:'ok',label:live?'All saved · live':'All saved',detail:live?'Everything on this phone is in the cloud, and other coaches\' changes arrive as they happen.':'Everything on this phone is in the cloud. Other coaches\' changes come in about once a minute.',n};};
  function paint(){const badge=document.querySelector('#buildBadge');if(!badge)return;let d=document.querySelector('#syncDot');const st=X.state();
    if(st.k==='none'){d?.remove();return;}
    if(!d){d=document.createElement('button');d.id='syncDot';d.type='button';d.className='sync-dot';d.onclick=()=>explain();badge.insertAdjacentElement('beforebegin',d);}
    d.dataset.k=st.k;d.innerHTML=`<i aria-hidden="true"></i>${esc(st.label)}`;d.title=st.detail;}
  X.paint=paint;
  function explain(){const st=X.state();const host=document.querySelector('#modalHost');if(!host)return;
    const why=st.reasons?.length?`<ul class="sync-why">${st.reasons.map(r=>`<li>${r.n>1?`${r.n} × `:''}${esc(r.text)}</li>`).join('')}</ul>`:'';
    host.innerHTML=`<div class="modal-backdrop"><section class="modal"><header><h2>${esc(st.label)}</h2><button data-sync-close>×</button></header><div class="modal-body"><p>${esc(st.detail)}</p>${why}${st.k==='local'&&!signedIn()?'<div class="hub-actions"><button type="button" data-sync-signin>Sign in</button></div>':''}${st.k==='wait'&&st.n?'<div class="hub-actions"><button type="button" data-sync-now>Try sending now</button></div>':''}${st.stuck?'<div class="hub-actions"><button type="button" data-sync-retry>Try again</button><button type="button" data-sync-keep>Keep on this phone only</button></div>':''}</div></section></div>`;
    const close=()=>{host.innerHTML='';};host.querySelector('[data-sync-close]').onclick=close;
    host.querySelector('[data-sync-signin]')?.addEventListener('click',()=>{close();try{M.teamAccess?.signInScreen?.()}catch{}});
    host.querySelector('[data-sync-now]')?.addEventListener('click',()=>{close();send(true);});
    host.querySelector('[data-sync-retry]')?.addEventListener('click',()=>{close();X.retry();});
    host.querySelector('[data-sync-keep]')?.addEventListener('click',()=>{close();X.keepLocal();});}
  // "Try again" puts the set-aside changes back in the send queue (the cloud owner's C.retryParked) and sends now.
  X.retry=()=>{let n=0;try{n=M.cloud?.retryParked?.()||0;}catch{}send(true);paint();return n;};
  // "Keep on this phone only": the coach has seen them and chosen not to send; the dot stops being red for these.
  X.keepLocal=()=>{let n=0;for(const p of X.stuck()){p.keptLocal=new Date().toISOString();n++;}try{M.store?.save?.(M.state)}catch{}paint();return n;};
  // A send that doesn't shrink the queue (no signal, a refused row) backs off up to a minute, so a stuck queue never
  // means the phone hammering the pool's connection every few seconds.
  let lastSend=0,gap=4000;
  function send(force=false){if(!signedIn()||!M.state.settings?.cloudWritesEnabled||!M.cloud?.flush||!M.cloud?.ready?.())return;if(!pending())return;
    if(!force&&(M._flushing||Date.now()-lastSend<gap))return;if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
    lastSend=Date.now();const before=pending();M.cloud.flush().catch(()=>{}).finally(()=>{gap=pending()<before?4000:Math.min(gap*2,60000);setTimeout(paint,50);});}
  X.send=send;
  function tick(){try{paint();}catch{}if(document.visibilityState==='visible'&&!M.resume?.isQuiet?.())X.send();}
  function install(){paint();setInterval(tick,3000);addEventListener('online',()=>{paint();send(true);});addEventListener('offline',paint);
    try{M.liveSync?.on?.('_status',()=>setTimeout(paint,0));}catch{}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})(globalThis);
