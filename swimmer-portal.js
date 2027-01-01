'use strict';
(function(){
  const ROOT=document.querySelector('#portal'),CFG=window.MCLAY_CONFIG||{},DEVICE_KEY='msos_swimmer_device_token_v1',ATHLETE_KEY='msos_swimmer_athlete_id_v1';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const clock=v=>{const n=Number(v);if(!Number.isFinite(n))return'—';const m=Math.floor(n/60),s=n-m*60,txt=s.toFixed(Math.abs(s-Math.round(s))>.001?2:0);return m?`${m}:${txt.padStart(txt.includes('.')?5:2,'0')}`:txt};
  async function rpc(name,body){if(!CFG.supabaseUrl||!CFG.supabaseAnonKey)throw new Error('Secure swimming service is not configured.');const res=await fetch(`${String(CFG.supabaseUrl).replace(/\/$/,'')}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:CFG.supabaseAnonKey,Authorization:`Bearer ${CFG.supabaseAnonKey}`,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const raw=await res.text();let data=null;try{data=raw?JSON.parse(raw):null}catch{data=raw}if(!res.ok)throw new Error(data?.message||data?.hint||`Secure access failed (${res.status})`);return data;}
  // 4 Oct 2026 -- Andy's 3 Oct "future proof, app store ready" direction (real swimmer accounts, not a
  // per-device QR token) finally has something to actually DO once a swimmer signs in: accept a coach's
  // invite and view the same portal through a real, portable identity instead of one phone's localStorage.
  // supabase/20261003_swimmer_accounts_and_chat_extensions.sql already shipped the invite/accept RPCs and
  // athletes.linked_user_id; supabase/20261004_swimmer_real_account_portal_access.sql (delivered alongside
  // this file, NOT yet applied by Andy) adds the one missing piece -- mclay_swimmer_portal_snapshot(), the
  // real-account equivalent of the existing device-token msos_swimmer_portal_snapshot -- reading from the
  // exact SAME msos_swimmer_payloads row/publish path, never a second payload store. Everything below is
  // purely ADDITIVE: the existing device-token flow (DEVICE/rpc() above, ?invite= on load) is completely
  // unchanged, so an existing swimmer's QR-paired phone keeps working exactly as it always has.
  //
  // Reuses the EXACT passwordless-email-one-time-code pattern engines/team-access.js already proved out for
  // assistant coaches (no password is ever created or typed) -- this file just can't import that engine
  // (it's a standalone page with no M.store/cloud-session.js loaded), so the same two small pieces
  // (pre-session auth calls with just the anon key; a refresh-on-expiry wrapper matching cloud-session.js's
  // own ensureFresh, same endpoint/body shape) are reimplemented here, self-contained.
  const ACCOUNT_KEY='msos_swimmer_account_session_v1';
  async function accountAuthRequest(path,body){
    if(!CFG.supabaseUrl||!CFG.supabaseAnonKey)throw new Error('Secure swimming service is not configured.');
    const res=await fetch(`${String(CFG.supabaseUrl).replace(/\/$/,'')}${path}`,{method:'POST',headers:{apikey:CFG.supabaseAnonKey,'Content-Type':'application/json'},body:JSON.stringify(body||{})});
    const raw=await res.text();let data=null;try{data=raw?JSON.parse(raw):null}catch{data=raw}
    if(!res.ok)throw new Error(data?.msg||data?.message||data?.error_description||`Sign-in request failed (${res.status})`);
    return data;
  }
  function loadAccountSession(){try{return JSON.parse(localStorage.getItem(ACCOUNT_KEY)||'null')}catch{return null}}
  function saveAccountSession(s){try{s?localStorage.setItem(ACCOUNT_KEY,JSON.stringify(s)):localStorage.removeItem(ACCOUNT_KEY)}catch{}}
  function clearAccountSession(){saveAccountSession(null)}
  async function sendAccountSignInCode(email){
    email=text(email).toLowerCase();if(!email)throw new Error('Enter your email address.');
    await accountAuthRequest('/auth/v1/otp',{email,create_user:false});
    return email;
  }
  async function verifyAccountSignInCode(email,code){
    email=text(email).toLowerCase();code=text(code).replace(/\s+/g,'');
    if(!email)throw new Error('Enter your email address.');
    if(!code)throw new Error('Enter the sign-in code you were sent.');
    const data=await accountAuthRequest('/auth/v1/verify',{type:'email',email,token:code});
    if(!data?.access_token)throw new Error('Sign-in did not return an access token.');
    const exp=Number(data.expires_at)||Math.floor(Date.now()/1000)+Number(data.expires_in||3600);
    const session={access_token:data.access_token,refresh_token:data.refresh_token||'',expires_at:exp,email};
    saveAccountSession(session);
    return session;
  }
  // Mirrors engines/cloud-session.js's own ensureFresh exactly (same endpoint, same body shape, same
  // 90-second-early-refresh margin) -- not a new technique, just one this standalone page can't import.
  async function ensureFreshAccountSession(force=false){
    const s=loadAccountSession();if(!s?.access_token)throw new Error('Sign in first.');
    const now=Math.floor(Date.now()/1000);
    if(!force&&s.expires_at&&Number(s.expires_at)>now+90)return s;
    if(!s.refresh_token)return s;
    const res=await fetch(`${String(CFG.supabaseUrl).replace(/\/$/,'')}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:CFG.supabaseAnonKey,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token})});
    const body=await res.json().catch(()=>({}));
    if(!res.ok||!body?.access_token){clearAccountSession();throw new Error(body?.msg||body?.message||'Your sign-in expired — sign in again.');}
    const next={...s,access_token:body.access_token,refresh_token:body.refresh_token||s.refresh_token,expires_at:body.expires_at||Math.floor(Date.now()/1000)+Number(body.expires_in||3600)};
    saveAccountSession(next);
    return next;
  }
  // Same RPC shape as rpc() above, but as the signed-in swimmer (Authorization: Bearer <real access token>,
  // not the anon key) -- required by mclay_accept_swimmer_invite/mclay_swimmer_portal_snapshot, which both
  // read auth.uid(). One retry after a forced refresh on a 401, matching cloud-session.js's own pattern,
  // since a token can go stale between page-load and an action without this page ever being reloaded.
  async function accountRpc(name,body,{retried=false}={}){
    const s=await ensureFreshAccountSession(retried);
    const res=await fetch(`${String(CFG.supabaseUrl).replace(/\/$/,'')}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:CFG.supabaseAnonKey,Authorization:`Bearer ${s.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(body||{})});
    const raw=await res.text();let data=null;try{data=raw?JSON.parse(raw):null}catch{data=raw}
    if(res.status===401&&!retried)return accountRpc(name,body,{retried:true});
    if(!res.ok)throw new Error(data?.message||data?.hint||`Secure access failed (${res.status})`);
    return data;
  }
  let SNAP=null,TAB='today',DEVICE='',ACTIONS=[],SELECTED_SESSION_ID='';
  /* 9 Dec 2026 (Andy: parents see goals and progress). A parent link opens this same page read-only, with only what
     the cloud gives a parent (msos_parent_snapshot): goals and coach notes, reports, PBs and pathway, new results, the
     latest meet report and what the swimmer is working on. No session, no notes, no clips, nothing to write with. */
  let PARENT=false;const PARENT_KEY='msos_parent_token_v1';
  function parentSnap(r){const wo=r.workingOn?{...r.workingOn,lines:(r.workingOn.lines||[]).map(l=>({...l,clips:[]}))}:null;
    return{...r,payload:{athlete:{full_name:r.athlete?.name||'Swimmer',squad:r.athlete?.squad||''},performance:r.performance||{},races:{meetReport:r.meetReport||null,notes:[],results:[]},workingOn:wo,reports:r.reports||null,goalLinks:r.goalLinks||null,sessions:[]}};}
  const pld=()=>SNAP?.payload||{};
  // The calendar session picker: p.sessions is the full list of the swimmer's own sessions from Andy's
  // calendar (each already individually projected -- their own targets/send-offs and squad-vs-individual
  // modifications, exactly like the single session view always was). Older published snapshots (from before
  // this feature) only ever carried p.session -- fall back to that as a single-item list so nothing breaks
  // for an invite generated before this shipped.
  const sessionsList=()=>{const list=pld().sessions;if(Array.isArray(list)&&list.length)return list;const cur=pld().session;return cur?[cur]:[];};
  const session=()=>{const list=sessionsList();if(!list.length)return null;if(SELECTED_SESSION_ID){const found=list.find(s=>String(s.id)===String(SELECTED_SESSION_ID));if(found)return found;}/* 10 Dec 2026 (Christmas break, sessions written weeks ahead): open on today's session or the next one on this phone's own date, not whichever one the coach had open when it was sent */let today='';try{today=new Date().toLocaleDateString('en-CA')}catch{}const next=today?list.find(s=>String(s.date||'').slice(0,10)>=today):null;if(next)return next;const cur=pld().session;if(cur&&list.some(s=>String(s.id)===String(cur.id)))return cur;return list[0];};
  const kind=k=>({qualifying:'Qualifying time',finalist:'Final',medal:'Medal',winner:'Win',record:'Record',benchmark:'Benchmark'})[k]||'Step';
  const targetText=(t,item)=>{const v=targetTextCore(t,item);const st=t&&t.stroke&&t.stroke!=='Auto'?String(t.stroke):'';return v&&st&&!v.toLowerCase().startsWith(st.toLowerCase())?`${st} · ${v}`:v;};const targetTextCore=(t,item)=>{if(!t)return'';if(t.status==='ok')return[`Target ${t.seconds?clock(t.seconds):'—'}`,t.sendOff?`leave ${clock(t.sendOff)}`:''].filter(Boolean).join(' · ');if(t.status==='pattern'||t.status==='pattern_fallback')return(t.rows||[]).map(r=>r.seconds?`${r.zone||''} ${clock(r.seconds)}`:r.hr?`${r.zone||''} HR ${r.hr}${r.sr?` / SR ${r.sr}`:''}`:'').filter(Boolean).join(' · ');if(t.status==='rep_race')return(t.rows||[]).filter(r=>r.status==='ok'&&r.seconds).map(r=>`#${r.rep} ${clock(r.seconds)}`).join(' · ');if(t.status==='hr_sr'||t.kind==='hr_sr'){const z=t.zone||item?.how?.zone||item?.zone||'';return[`${z?`${z} `:''}HR ${t.hr||'—'}`,t.sr?`SR ${t.sr}`:''].filter(Boolean).join(' · ');}return text(t.message||'');};
  /* 9 Dec 2026 (Andy: the swimmer page "clear, crisp, basic", in plain language). Coaching shorthand is said in
     swimmer words here only -- the coach's own set lines are never reworded. */
  const PLAIN_ZONE={'Regeneration':'Easy aerobic','Development':'Aerobic base','Overload':'Strong aerobic','Threshold':'Threshold','Clearance':'Hard aerobic','Race pace':'Race pace','Lactate tolerance':'Lactate tolerance','Lactate production':'Lactate production','Speed / Max':'Top speed','Resisted speed':'Resisted speed','Assisted speed':'Assisted speed','Speed':'Top speed','Skill / Technical':'Skills','Aerobic Capacity':'Aerobic base','Aerobic Power':'Aerobic power','Anaerobic Power':'Race pace','Anaerobic Capacity':'Top speed'};
  const CUE_WORD={DEV:'aerobic base',OL:'strong',TH:'threshold',CL:'hard',MAX:'max',REG:'easy',RP:'race pace'};
  function plainWords(v){let x=String(v??'');
    if(/^[A-Z]{2,3}(?:\s*→\s*[A-Z]{2,3})+/.test(x)){const steps=x.replace(/\(est\.\)/,'').split('→').map(t=>CUE_WORD[t.trim()]||t.trim().toLowerCase());return`Build each one: ${steps.join(' → ')}`;}
    x=x.replace(/Aerobic \+ Anaerobic Capacity/g,'Aerobic base + top speed').replace(/\bAnaerobic Capacity\b/g,'Top speed').replace(/\bAnaerobic Power\b/g,'Race pace').replace(/\bAerobic Capacity\b/g,'Aerobic base').replace(/#1 stroke\b/g,'your best stroke');
    return PLAIN_ZONE[x.trim()]||x;}
  const COURSE_WORD={SCM:'short course',LCM:'long course'};
  const chips=(map,limit=8)=>{const merged=new Map();for(const[k,v]of Object.entries(map||{}))if(Number(v)>0){const n=plainWords(k);merged.set(n,(merged.get(n)||0)+Number(v));}return[...merged.entries()].sort((a,b)=>b[1]-a[1]).slice(0,limit).map(([k,v])=>`<span><b>${esc(k)}</b> ${Number(v).toLocaleString()}m</span>`).join('');};
  const itemActions=id=>ACTIONS.filter(a=>String(a.item_id||'')===String(id||''));
  const latestFinish=()=>ACTIONS.find(a=>a.action_type==='finish')||null;
  // "14 yrs national final" already says what it is; a meet's qualifying time still needs the word in front.
  const stepTitle=s=>{const l=String(s.label||'Benchmark').replace(/\s+planning$/i,'');return /national (final|medal|win)$/i.test(l)?l:`${kind(s.kind)} · ${l}`;};
  function pathwayDetail(e,c){const main=e.pathway?.[c]||[],otherC=c==='SCM'?'LCM':'SCM',other=e.pathway?.[otherC]||[],useful=[...main.filter(s=>s.achieved).slice(-1),...main.filter(s=>!s.achieved).slice(0,5)],race=e.race||{};const splits=race.splits&&typeof race.splits==='object'&&Object.keys(race.splits).length?race.splits:null;/* 8 Dec 2026: an empty split list left a big blank gap */const step=s=>`<div class="sp-step"><b>${esc(stepTitle(s))}</b><span>${rclock(s.seconds)}</span><em>${s.achieved?'✓ achieved':s.needsSwim?`needs a ${s.course==='LCM'?'long':'short'} course swim`:s.gapSeconds==null?'':`${Number(s.gapSeconds).toFixed(2)}s away`}</em></div>`;return `<div class="sp-detail">${race.date||race.meet?`<p class="muted">PB race · ${esc([race.date?(()=>{try{return new Date(`${String(race.date).slice(0,10)}T12:00:00Z`).toLocaleDateString('en-NZ',{day:'numeric',month:'short',year:'numeric'})}catch{return race.date}})():'',race.meet].filter(Boolean).join(' · '))}</p>`:''}${splits?`<div class="sp-splits">${Array.isArray(splits)?splits.map((x,i)=>`<span><b>${esc(x.distance?`${x.distance}m`:x.metres?`${x.metres}m`:`Split ${i+1}`)}</b> ${clock(x.seconds??x.time_seconds??x.time??x.cumulative??x)}</span>`).join(''):Object.entries(splits).map(([k,v])=>`<span><b>${esc(k)}</b> ${clock(typeof v==='object'?(v.seconds??v.time_seconds??v.time):v)}</span>`).join('')}</div>`:''}${useful.length?`<h4>${esc(c==='LCM'?'Long course':'Short course')} pathway</h4>${useful.map(step).join('')}`:''}${other.some(s=>!s.achieved)?`<details class="sp-outlook"><summary>${esc(otherC==='LCM'?'Long course':'Short course')} outlook</summary>${other.filter(s=>!s.achieved).slice(0,6).map(step).join('')}</details>`:''}</div>`;}
  // 18 Dec 2026 (Andy: both course times on each event, not jumbled): one line per course -- best time, next goal, how far.
  const stepShort=s=>{if(!s||(s.gapSeconds==null&&!s.needsSwim))return'';const at=s.course==='LCM'?'long':'short',from=at==='long'?'short':'long',l=String(s.label||'').replace(/ \(\d{4} times\)$/,'').replace(/\s+planning$/i,'').replace(/ 20\d\d$/,'').replace(/ (?:LC|SC) Champs$/,' champs').replace(/^Australian Age Champs$/,'Australian Age');return`<b>${esc(l)} ${rclock(s.seconds)}</b><br>${s.needsSwim?`needs a ${at} course swim`:`${Number(s.gapSeconds).toFixed(2)}s to go${s.via==='converted'||s.via==='guide'?` from ${from} course`:''}`}`;};
  function courseLines(e){const x=e.compare,diff=!x?'':!x.stronger?'Even on both courses':`${x.stronger==='LCM'?'Long':'Short'} course stronger by ${Number(x.by).toFixed(2)}s (worth ${rclock(x.worth)} ${x.stronger==='LCM'?'short':'long'})`;
    return`<span class="sp-courses">${['SCM','LCM'].filter(k=>e.bests[k]||!(k==='LCM'&&Number(e.distance)===100&&e.stroke==='IM')).map(k=>`<span class="sp-c"><i>${k==='SCM'?'Short':'Long'}</i><strong>${e.bests[k]?rclock(e.bests[k]):'–'}</strong><small>${stepShort(e.nextBy?.[k])}</small></span>`).join('')}${diff?`<small class="sp-diff">${esc(diff)}</small>`:''}</span>`;}
  function performance(p){const c=p.performance?.course||'SCM',events=p.performance?.events||[];return `<section class="portal-card"><div class="eyebrow">${events.some(e=>e.bests)?'':`${esc((COURSE_WORD[c]||c).toUpperCase())} · `}YOUR BEST TIMES</div><h2>${events.length} event${events.length===1?'':'s'}</h2><p class="muted">Strongest performance first. Tap an event for the full pathway, PB race and splits.</p><div class="sp-events">${events.map((e,i)=>`<details class="sp-event"><summary><span>#${i+1}</span><span class="sp-main"><b>${esc(`${e.distance} ${e.stroke}`)}</b>${e.bests?'':`<small>${e.next?`Next: ${esc(String(e.next.label||'').replace(/\s+planning$/i,''))} · ${Number(e.next.gapSeconds).toFixed(2)}s to go`:'Tap for pathway'}</small>`}</span><span class="sp-time">${e.bests?'':`<strong>${clock(e.seconds)}</strong>`}${Number.isFinite(Number(e.points))?`<em>${Math.floor(Number(e.points))} pts</em>`:''}</span>${e.bests?courseLines(e):''}</summary>${pathwayDetail(e,c)}</details>`).join('')}</div></section>`;}
  // Real coaching failure this fixes (from Andy's own field report): the swimmer portal never showed the
  // resolved "#1 stroke" a set was actually assigned, so a swimmer with a genuine reason to think it was wrong
  // (e.g. "can I do backstroke instead?") had no way to raise it except the generic, unstructured Challenge
  // button -- and Andy had no structured evidence to check it against. i.stroke (from
  // architecture/training-history-core.js's projection() -> swimmer-invite-bn.js's safeSession()) is only set
  // on lines that actually needed a #1-stroke resolution, so the pill only appears where it applies.
  // 3 Nov 2026 (Andy, Matthew's phone): the set's how and why, not just its distance -- the cues, the #1 Build /
  // rep pattern, zone and rest Andy wrote, and the squad's own line when this swimmer's version differs.
  const squash=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  function howHtml(i){const h=i.how;if(!h)return'';const lines=[];if(h.zone)lines.push(`<span class="sp-how-zone">${esc(plainWords(h.zone))}</span>`);for(const x of h.pattern||[])lines.push(`<span>${esc(x)}</span>`);for(const x of h.composition||[])lines.push(`<span>${esc(x)}</span>`);/* 17 Dec 2026: nothing said twice -- a cue already in the set's own line, or the rest when the line gives it, isn't repeated */const lab=squash(i.label);for(const x of h.cues||[])if(!lab.includes(squash(x)))lines.push(`<span class="sp-how-cue">${esc(plainWords(x))}</span>`);if(h.rest&&!/\d+\s*s(ec)?\s*r(est)?\b/i.test(String(i.label||'')))lines.push(`<span>${esc(h.rest)}s rest</span>`);const squad=h.raw&&squash(h.raw)!==squash(i.label)?`<small class="sp-how-squad">Squad set: ${esc(h.raw)}</small>`:'';return lines.length||squad?`<div class="sp-how">${lines.join('')}${squad}</div>`:'';}
  // 17 Dec 2026 (Andy: cues and work-ons "like the PDFs show ... clean and in plain language"): the coach's cue for this swimmer
  // on the set it fits, the last race on a race-pace set, and plain words for younger squads. Built by engines/swimmer-cues.js.
  function coachHtml(i){const c=i.coach;if(!c)return'';return`${c.plain?`<p class="sp-plain">${esc(c.plain)}</p>`:''}${c.race?`<p class="sp-last-race">${esc(c.race)}</p>`:''}${c.cue?`<div class="sp-cue"><small>Your cue</small><b>${esc(c.cue)}</b>${c.from?`<em>${esc(c.from)}</em>`:''}</div>`:''}`;}
  function purposeHtml(s){const p=s.purpose;if(!p)return'';const rows=[['Today',p.sessionFocus||p.system],['Technique',p.technical],['This week',p.weekFocus]].filter(([,v])=>v);return rows.length?`<div class="sp-purpose"><b>What we're working on</b>${rows.map(([k,v])=>`<p><small>${esc(k)}</small>${esc(plainWords(v))}</p>`).join('')}</div>`:'';}
  function wholeSessionHtml(s){return s.sourceText?`<details class="sp-whole"><summary>The whole session as your coach wrote it</summary><pre>${esc(s.sourceText)}</pre></details>`:'';}
  function itemHtml(b,i){const acts=itemActions(i.id),last=acts[0],lastIsStroke=last?.action_type==='challenge'&&last?.payload?.kind==='stroke',status=last?`<small class="sp-sent">${lastIsStroke?'Stroke challenge sent':last.action_type==='challenge'?'Challenge sent':'Edit sent'}${last.acknowledged_at?' · your coach has seen it':''}</small>`:'';const strokePill=i.stroke?`<button class="sp-stroke-pill" data-stroke-challenge="${esc(i.id)}" data-block="${esc(b.id)}" data-current-stroke="${esc(i.stroke)}">#1 stroke: ${esc(i.stroke)} · challenge</button>`:'';return `<article class="sp-session-item"><div class="sp-item-main"><b>${esc(i.coach?.label||i.label||'Set')}</b><small>${Number(i.metres||0).toLocaleString()}m${i.tags?.length?` · ${esc(i.tags.join(' · '))}`:''}</small>${howHtml(i)}${i.target?`<strong>${esc(targetText(i.target,i))}</strong>`:''}${coachHtml(i)}${strokePill}${status}</div><div class="sp-item-actions"><button data-challenge="${esc(i.id)}" data-block="${esc(b.id)}">Challenge</button><button data-edit="${esc(i.id)}" data-block="${esc(b.id)}">Edit</button></div></article>`;}
  const dayLabel=d=>{const dt=d?new Date(`${d}T12:00:00`):null;return dt&&!isNaN(dt)?dt.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'}):(d||'Session');};
  function sessionPicker(list,current){if(list.length<2)return'';return `<div class="sp-session-picker">${list.map(s=>`<button data-pick-session="${esc(s.id)}" class="${current&&String(s.id)===String(current.id)?'active':''}"><b>${esc(dayLabel(s.date))}</b>${s.slot?`<small>${esc(s.slot)}</small>`:''}</button>`).join('')}</div>`;}
  // Real coaching failure this fixes: the projection engine already knows exactly how an individual session
  // diverges from the plain squad session -- a squad-layer or fully individual start (with any join warm-up),
  // an early squad or individual finish, and what the full un-truncated squad metres were -- but the portal
  // just rendered the already-merged blocks/metres with no indication anything had been overridden at all. A
  // swimmer whose session genuinely differs from a squad-mate's (joined the Development layer late, or the
  // squad session was cut short by Andy) had no way to tell WHY their view looked different, or that it was
  // their own modified version rather than a plain copy of the squad session.
  function modificationNote(s){
    const m=s.modification;if(!m)return'';
    const bits=[];
    if(m.startSource==='squad_start')bits.push(`Starts with your squad's own layer${m.startLabel?` · ${esc(m.startLabel)}`:''}${m.joinWorkMetres?` · ${m.joinWorkMetres}m warm-up before joining`:''}`);
    else if(m.startSource==='athlete_start')bits.push(`You start individually${m.startLabel?` · at ${esc(m.startLabel)}`:''}${m.joinWorkMetres?` · ${m.joinWorkMetres}m warm-up before joining`:''}`);
    if(m.finishSource==='squad_finish')bits.push(`The squad session finished early${m.finishLabel?` · after ${esc(m.finishLabel)}`:''}`);
    else if(m.finishSource==='athlete_end')bits.push(`Your session ends early${m.finishLabel?` · after ${esc(m.finishLabel)}`:''}`);
    if(!bits.length)return'';
    const diff=m.fullSquadMetres&&m.fullSquadMetres!==Number(s.metres)?` <small>Full squad session is ${m.fullSquadMetres.toLocaleString()}m.</small>`:'';
    return `<div class="sp-modification"><b>This is your own version of the squad session</b><p>${bits.join(' · ')}</p>${diff}</div>`;
  }
  function sessionView(p){const list=sessionsList(),s=session();if(!s)return `<section class="portal-card"><div class="eyebrow">SESSION</div><h2>No session published yet</h2><p class="muted">Your coach has not published your individual session to this device yet.</p></section>`;const fin=latestFinish();return `<section class="portal-card sp-session">${sessionPicker(list,s)}<div class="eyebrow">YOUR SESSION · ${esc([(()=>{try{return s.date?new Date(`${s.date}T12:00:00`).toLocaleDateString('en-NZ',{weekday:'short',day:'numeric',month:'short'}):''}catch{return s.date}})(),s.slot==='AM'?'morning':s.slot==='PM'?'afternoon':s.slot,COURSE_WORD[s.course]||s.course].filter(Boolean).join(' · '))}</div><div class="sp-session-title"><div><h2>${esc(s.title||'Session')}</h2><p>${esc(s.squad||'')}</p></div><strong>${Number(s.metres||0).toLocaleString()}m</strong></div><div class="sp-chip-row">${chips(s.zones)}${chips(s.strokes)}${chips(s.tags)}</div>${purposeHtml(s)}${modificationNote(s)}${awakeButton(s)}<p class="sp-help">This is your version of the squad session. If something does not make sense, challenge it. If you want a change, edit it and tell your coach why.</p>${(s.blocks||[]).map(b=>`<section class="sp-session-block"><header><div><small>${esc(b.label||'Block')}</small><b>${Number(b.metres||0).toLocaleString()}m</b></div></header>${(b.notes||[]).length?`<div class="sp-block-notes">${b.notes.map(n=>`<p>${esc(n)}</p>`).join('')}</div>`:''}${(b.items||[]).map(i=>itemHtml(b,i)).join('')}</section>`).join('')}${wholeSessionHtml(s)}${fin?finishLogged(fin):`<button class="sp-finish" data-finish-session>Finish session with your coach</button>`}</section>`;}
  function finishLogged(a){const x=a.payload||{};return `<section class="sp-finish-done"><b>Session logged with your coach ✓</b><span>${esc([x.completion,x.feeling,x.rpe?`RPE ${x.rpe}`:''].filter(Boolean).join(' · '))}</span>${x.best?`<small>Best: ${esc(x.best)}</small>`:''}${x.hardest?`<small>Hardest: ${esc(x.hardest)}</small>`:''}${a.acknowledged_at?'<em>Your coach has seen this.</em>':'<em>Waiting for your coach to review.</em>'}</section>`;}
  function training(p){const t=p.training||{},w=t.week||{},m=t.month||{},notes=p.sharedEvidence||[];return `<section class="portal-card"><div class="eyebrow">TRAINING RECORD</div><h2>Your accumulated work</h2><div class="sp-kpis"><div><small>7 days</small><b>${Number(w.confirmedDeliveredMetres||0).toLocaleString()}m</b><span>${Number(w.sessions||0)} sessions</span></div><div><small>30 days</small><b>${Number(m.confirmedDeliveredMetres||0).toLocaleString()}m</b><span>${Number(m.sessions||0)} sessions</span></div></div>${notes.length?`<h3>From your coaches</h3>${notes.slice(0,6).map(x=>{const media=x.url?(x.type==='video'?`<video muted controls playsinline preload="metadata" src="${esc(x.url)}" style="width:100%;border-radius:10px;margin-top:6px"></video>`:x.type==='photo'?`<img src="${esc(x.url)}" alt="" style="width:100%;border-radius:10px;margin-top:6px">`:''):(['video','photo'].includes(x.type)?'<small>Video on its way — check back shortly.</small>':'');return`<div class="sp-note"><b>${esc(x.title||(x.type==='video'?'Video':x.type==='photo'?'Photo':'Coach note'))}</b>${x.text?`<span>${esc(x.text)}</span>`:''}${media}</div>`;}).join('')}`:''}</section>`;}
  // 16 Nov 2026 (Andy): "he needs to be able to see that on his own, what I'm working on when I'm training by myself...
  // Then they can actually give notes around what they were working on, what their feeling of it was, and then that can
  // come back to me." The coach app publishes the same plain card the coaches see (built only from clips the coach shared
  // with this swimmer); each focus has its clips and a "How's it going?" reply that goes back to the coach as a focus_note.
  const FOCUS_SENT_KEY='msos-swimmer-focus-sent';
  const focusSent=()=>{try{return JSON.parse(localStorage.getItem(FOCUS_SENT_KEY)||'{}')||{}}catch{return{}}};
  function workingOn(p,opt={}){const w=p.workingOn;if(!w||!Array.isArray(w.lines))return'';const all=w.lines,shown=opt.latestOnly?all.slice(0,1):all;const clips=new Map((p.sharedEvidence||[]).map(x=>[String(x.id),x]));const sent=focusSent();
    const media=x=>x?.url?(x.type==='video'?`<video muted controls playsinline preload="metadata" src="${esc(x.url)}"></video>`:x.type==='photo'?`<img src="${esc(x.url)}" alt="">`:''):'';
    // 23 Nov 2026 (Andy: "every time he opens his phone he should be able to see the last thing we've been working on
    // blatantly"): the newest focus is marked Latest and its clip is already open.
    const item=(l,i)=>{const cl=(l.clips||[]).map(c=>({...c,ev:clips.get(String(c.id))})).filter(c=>c.ev?.url);const mine=sent[l.key];
      return`<li class="${i===0?'sp-wo-latest':''}">${i===0&&l.latest!==false?'<span class="sp-wo-tag">LATEST</span>':''}<b>${esc(l.head)}</b>${l.body?`<span>${esc(l.body)}</span>`:''}${l.good?`<span class="sp-wo-good">Going well: ${esc(l.good[0].toLowerCase()+l.good.slice(1))}</span>`:''}${l.from||l.stroke?`<small>${esc([l.stroke,l.from].filter((x,k,all)=>x&&!(k===0&&all[1]&&new RegExp(`\\b${x.slice(0,3)}`,'i').test(all[1]))).join(' · '))}</small>`:''}${l.helps?`<small>${esc(l.helps)}</small>`:''}
        ${cl.length?`<div class="sp-wo-clips">${cl.map((c,k)=>`<details ${i===0&&k===cl.length-1?'open':''}><summary>▶ ${esc(c.label)}</summary>${media(c.ev)}</details>`).join('')}</div>`:''}
        ${mine?`<p class="sp-wo-mine">You said: ${esc([mine.feeling,mine.note&&`“${mine.note}”`].filter(Boolean).join(' — '))}</p>`:''}
        ${DEVICE?`<button type="button" class="sp-wo-reply" data-focus-reply="${i}">${mine?'Update how it’s going':'How’s it going? Tell your coach'}</button>`:''}</li>`;};
    return`<section class="portal-card sp-wo"><div class="eyebrow">WHAT I’M WORKING ON</div>${shown.length?`<ol>${shown.map(item).join('')}</ol>`:'<p class="muted">Nothing noted yet — your coach’s notes on you will show here.</p>'}
      ${opt.latestOnly?(all.length>1?`<button type="button" class="sp-wo-more" data-tab="coach">See all ${all.length} things you’re working on</button>`:''):`${w.lately?`<p><b>Training lately:</b> ${esc(w.lately)}</p>`:''}${w.developing?`<p><b>Developing:</b> ${esc(w.developing)}</p>`:''}`}</section>`;}
  function focusReply(i){const l=pld().workingOn?.lines?.[i];if(!l)return;const firstClip=(l.clips||[]).slice(-1)[0]?.id||'';
    modal('How’s it going?',`<p class="muted"><b>${esc(l.head)}</b></p><label>How does it feel?<select name="feeling"><option>Getting it</option><option>Getting better</option><option>Still working on it</option><option>Not sure what to feel for</option><option>Need help with this</option></select></label><label>What did you notice? (optional)<textarea name="note" rows="3" placeholder="e.g. Kicking from the hips felt easier with fins, lost it when I got tired"></textarea></label>`,
      async m=>{const feeling=m.querySelector('[name=feeling]').value,note=m.querySelector('[name=note]').value.trim();const sid=l.session||session()?.id;if(!sid)throw new Error('No session to attach this to yet.');
        await rpc('msos_swimmer_submit_session_action',{p_device_token:DEVICE,p_session_id:String(sid),p_action_type:'focus_note',p_block_id:null,p_item_id:null,p_payload:{key:l.key,focus:l.head,feeling,note,captureId:firstClip}});
        try{const all=focusSent();all[l.key]={feeling,note,at:new Date().toISOString()};localStorage.setItem(FOCUS_SENT_KEY,JSON.stringify(all));}catch{}return null;});}
  function tests(p){const rows=p.tests||[];return `<section class="portal-card"><div class="eyebrow">TESTS</div><h2>Your test history</h2>${rows.length?rows.map(x=>`<div class="sp-row"><b>${esc(x.label||'Test')}</b><strong>${clock(x.seconds)}</strong><small>${esc([x.date,x.course].filter(Boolean).join(' · '))}</small></div>`).join(''):'<p class="muted">No test history loaded yet.</p>'}</section>`;}
  // 7 Dec 2026 -- the Racing tab: the last race the coach talked through (time, 50 splits, stroke rate, what was seen,
  // what to work on), earlier races, then official results with PBs, then meet entries. Times and splits are measured;
  // the coach's words appear only on notes shared with the swimmer.
  const rclock=v=>{v=Number(v);if(!(v>0))return'';const m=Math.floor(v/60),r=(v-m*60).toFixed(2);return m?`${m}:${r.padStart(5,'0')}`:r;};
  const rdate=d=>{try{return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-NZ',{day:'numeric',month:'short'})}catch{return d}};
  function splitBars(splits){if(!splits||splits.length<2)return'';const vals=splits.map(x=>x.split),lo=Math.min(...vals),hi=Math.max(...vals),span=hi-lo||1;
    return`<div class="sp-race-splits" role="img" aria-label="Splits ${esc(vals.map(rclock).join(', '))}">${splits.map((x,i)=>`<div><b>${esc(rclock(x.split))}</b><i style="height:${Math.round(36+52*(x.split-lo)/span)}px" class="${i===splits.length-1?'last':i===0?'first':''}"></i><small>${x.at?`${x.at}m`:`#${i+1}`}${x.calc?' · calc':''}</small></div>`).join('')}</div>`;}
  function raceNote(n,hero){const words=n.shared&&(n.summary||n.seen.length||n.focus.length);
    return`<div class="sp-race-head"><div><b>${esc(n.event)}</b><small>${esc([n.meet,rdate(n.date),n.heat?`Heat ${n.heat}`:'',n.lane?`Lane ${n.lane}`:''].filter(Boolean).join(' · '))}</small></div><strong>${esc(rclock(n.seconds))}</strong></div>
      ${splitBars(n.splits)}${n.rate?`<p class="sp-race-quiet">Stroke rate ${esc(n.rate)}</p>`:''}
      ${words?`${n.summary?`<p class="sp-race-sum">${esc(n.summary)}</p>`:''}${n.pacing?`<p class="sp-race-quiet">${esc(n.pacing)}</p>`:''}
        ${n.seen.length?`<div class="sp-race-box"><b>WHAT YOUR COACH SAW</b><ul>${n.seen.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
        ${n.focus.length?`<div class="sp-race-box job"><b>WORK ON NEXT</b><ul>${n.focus.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}`:''}`;}
  /* 7 Dec 2026: the meet report -- every swim from the latest meet, PBs and first swims, the coach's shared race notes */
  function meetReportCard(m){if(!m||!(m.events||[]).length)return'';const ch=e=>e.first?'<em class="sp-mr-first">first time</em>':e.pb?`<em>PB −${Math.abs(e.change).toFixed(2)}</em>`:e.change!=null?`<small>+${Math.abs(e.change).toFixed(2)}</small>`:'';
    return `<section class="portal-card sp-meet-report"><div class="eyebrow">MEET REPORT</div><h2>${esc(m.meet?.name||'Your meet')}</h2><p class="muted">${esc([rdate(m.meet?.start),m.meet?.course].filter(Boolean).join(' · '))}</p><p>${esc(m.story||'')}</p>
      ${m.events.map(e=>`<div class="sp-race-result"><span>${esc(e.event)} <small>${esc([e.course,e.place?`Place ${e.place}`:''].filter(Boolean).join(' · '))}</small></span><b>${esc(rclock(e.seconds))}</b>${ch(e)}</div>`).join('')}
      ${(m.notes||[]).filter(n=>n.summary||(n.seen||[]).length).map(n=>`<div class="sp-mr-note"><b>${esc(n.event||'Race')}</b><p>${esc([n.summary,...(n.seen||[])].filter(Boolean).join(' · '))}</p></div>`).join('')}
      ${(m.focus||[]).length?`<div class="sp-mr-focus"><b>Taking back to training</b><ul>${m.focus.map(f=>`<li>${esc(f)}</li>`).join('')}</ul></div>`:''}</section>`;}
  /* 8 Dec 2026: the page keeps itself current without the coach's phone -- official results that reached the cloud
     after this page was last put together come back with the snapshot (scoped to this swimmer on the server) and
     show here straight away. A PB is a swim faster than the best on this page and any earlier new swim of the same
     event and course; a first swim in an event is not called a PB. */
  function freshResults(p){const snap=typeof SNAP==='undefined'?null:SNAP,list=(snap?.fresh_results||[]).filter(x=>x&&Number(x.seconds)>0);if(!list.length)return[];
    const best=new Map();for(const e of (p.performance?.events||[]))if(e?.key&&Number(e.seconds)>0)best.set(e.key,Number(e.seconds));
    const asc=[...list].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||Number(b.seconds)-Number(a.seconds));
    for(const x of asc){const k=`${x.course}|${x.distance}|${x.stroke}`,b=best.get(k);x.event=`${x.distance} ${x.stroke}`;
      if(b==null){x.first=true;best.set(k,Number(x.seconds));}else{x.change=Number(x.seconds)-b;x.pb=x.change<0;if(x.pb)best.set(k,Number(x.seconds));}}
    return list;}
  function freshResultsCard(p){const list=freshResults(p);if(!list.length)return'';const groups=[];
    for(const x of list){let g=groups.find(m=>m.meet===x.meet);if(!g){g={meet:x.meet,dates:[],rows:[]};groups.push(g);}g.rows.push(x);if(x.date)g.dates.push(x.date);}
    const ch=e=>e.first?'<em class="sp-mr-first">first time</em>':e.pb?`<em>PB −${Math.abs(e.change).toFixed(2)}</em>`:e.change!=null?`<small>+${Math.abs(e.change).toFixed(2)}</small>`:'';
    return groups.map(g=>{const pbs=g.rows.filter(x=>x.pb).length,d=[...g.dates].sort();return `<section class="portal-card sp-meet-report sp-fresh"><div class="eyebrow">NEW RESULTS</div><h2>${esc(g.meet||'Your latest swims')}</h2><p class="muted">${esc([d.length?rdate(d[0]):'',g.rows[0]?.course].filter(Boolean).join(' · '))}</p>${pbs?`<p>${pbs} PB${pbs>1?'s':''}.</p>`:''}
      ${g.rows.map(e=>`<div class="sp-race-result"><span>${esc(e.event)} <small>${esc([e.round,e.place?`Place ${e.place}`:''].filter(Boolean).join(' · '))}</small></span><b>${esc(rclock(e.seconds))}</b>${ch(e)}</div>`).join('')}</section>`;}).join('');}
  /* 8 Dec 2026 (Andy: swimmers set and evolve their own goals, liaise with the coach, and process wins count --
     "out in 57.3 vs 58.2"). Goals live in the cloud with the swimmer (msos_swimmer_goal_save, own goals only) and
     come back with the snapshot; the coach's comment shows under each one. A time goal shows the best time on this
     page against the target. */
  let GOAL_FORM=null;
  const goalsData=()=>{const snap=typeof SNAP==='undefined'?null:SNAP;return snap?.goals||{goals:[],comments:{}};};
  function parseClock(v){const m=String(v||'').trim().match(/^(?:(\d{1,2}):)?(\d{1,2}(?:\.\d{1,2})?)$/);if(!m)return null;const sec=(m[1]?Number(m[1])*60:0)+Number(m[2]);return sec>=10&&sec<=3600?Math.round(sec*100)/100:null;}
  function bestFor(p,g){const k=`${g.course}|${g.distance}|${g.stroke}`;let best=null;for(const e of (p.performance?.events||[]))if(e?.key===k&&Number(e.seconds)>0)best=Number(e.seconds);
    for(const x of (typeof freshResults==='function'?freshResults(p):[]))if(`${x.course}|${x.distance}|${x.stroke}`===k&&(best==null||Number(x.seconds)<best))best=Number(x.seconds);
    {const snap=typeof SNAP==='undefined'?null:SNAP;for(const x of (snap?.recent_races||[]))if(`${x.course}|${x.distance}|${x.stroke}`===k&&Number(x.seconds)>0&&(best==null||Number(x.seconds)<best))best=Number(x.seconds);}return best;}
  /* 9 Dec 2026 (Andy: process wins count -- "out in 57.3 vs 58.2"): a process goal that names a split and an event is
     checked against this swimmer's real race splits (their own official races, last 120 days, from the cloud). */
  const GSTROKE={Butterfly:/\b(?:fly|butterfly)\b/i,Backstroke:/\b(?:back|backstroke)\b/i,Breaststroke:/\b(?:breast|breaststroke)\b/i,Freestyle:/\b(?:free|freestyle)\b/i,IM:/\bIM\b/};
  function processCheck(g){const x=String(g.text||'');const d=x.match(/\b(50|100|200|400|800|1500)\b/);let st='';for(const[k,re]of Object.entries(GSTROKE))if(re.test(x)){st=k;break;}if(!d||!st)return null;const D=Number(d[1]);
    let m=x.match(/\bout\s+(?:in|at|under)\s+((?:\d{1,2}:)?\d{1,2}(?:\.\d{1,2})?)/i),at=D/2;if(!m){const f=x.match(/\bfirst\s+(25|50|100|200)\s+(?:in|at|under)\s+((?:\d{1,2}:)?\d{1,2}(?:\.\d{1,2})?)/i);if(f){at=Number(f[1]);m=[f[0],f[2]];}}
    if(!m)return null;const pp=m[1].split(':'),want=pp.length===2?Number(pp[0])*60+Number(pp[1]):Number(pp[0]);
    const snap=typeof SNAP==='undefined'?null:SNAP,races=[...(snap?.recent_races||[]),...(snap?.fresh_results||[])].filter(r=>Number(r.distance)===D&&r.stroke===st&&Array.isArray(r.splits));
    let best=null;for(const r of races){const sp=r.splits.find(s=>Number(s.metres)===at);const v=Number(sp?.cumulative);if(v>0&&(!best||v<best.v))best={v,r};}
    return best?{at,want,best:best.v,meet:best.r.meet,date:best.r.date,hit:best.v<=want}:{at,want,best:null};}
  function goalEvents(p){const seen=new Set(),out=[];for(const e of (p.performance?.events||[])){if(!e?.key||seen.has(e.key))continue;seen.add(e.key);out.push({key:e.key,course:e.course,distance:Number(e.distance),stroke:e.stroke,label:`${e.distance} ${e.stroke} ${e.course}`});}return out.sort((a,b)=>a.course.localeCompare(b.course)||a.stroke.localeCompare(b.stroke)||a.distance-b.distance);}
  function goalsCard(p){const d=goalsData(),list=d.goals||[],cm=d.comments||{},active=list.filter(g=>g.status!=='achieved'),done=list.filter(g=>g.status==='achieved');
    const coach=d.coach_goal&&Number(d.coach_goal.seconds)>0?`<div class="sp-goal coach"><b>${esc(`${d.coach_goal.distance} ${d.coach_goal.stroke} ${d.coach_goal.course||''}`)} · ${esc(rclock(d.coach_goal.seconds))}</b><small>${esc(d.coach_goal.label||'Goal')}${d.coach_goal_by?` · set by ${esc(d.coach_goal_by)}`:''}</small>${(p.goalLinks||p.races?.goalLinks||{}).coach?.count?`<small class="sp-goal-link">Trained for it: ${(p.goalLinks||p.races?.goalLinks||{}).coach.count} session${(p.goalLinks||p.races?.goalLinks||{}).coach.count===1?'':'s'} in 4 weeks · ${esc((p.goalLinks||p.races?.goalLinks||{}).coach.latest?.[0]?.when||'')}: ${esc((p.goalLinks||p.races?.goalLinks||{}).coach.latest?.[0]?.line||'')}</small>`:''}</div>`:'';
    const one=g=>{const c=cm[g.id],best=g.kind==='time'?bestFor(p,g):null,gap=best!=null&&g.target_seconds?best-Number(g.target_seconds):null;
      const head=g.kind==='time'?`${g.distance} ${g.stroke} ${g.course||''} · ${rclock(g.target_seconds)}`:g.text;
      const prog=g.kind==='time'?(best==null?'No swim in this event yet':gap<=0?`Reached — best ${rclock(best)}`:`Best ${rclock(best)} · ${gap.toFixed(2)} to go`):'';
      const lk=(p.goalLinks||p.races?.goalLinks||{})[g.id],pc=g.kind==='process'?processCheck(g):null;
      const linkLine=lk?.count?`<small class="sp-goal-link">Trained for it: ${lk.count} session${lk.count===1?'':'s'} in 4 weeks · ${esc(lk.latest?.[0]?.when||'')}: ${esc(lk.latest?.[0]?.line||'')}</small>`:'';
      const pcLine=pc?.best!=null?`<small class="sp-goal-prog${pc.hit?' hit':''}">${pc.hit?'Done in a race':'Best so far'}: out in ${esc(rclock(pc.best))}${pc.meet?` at ${esc(pc.meet)}`:''}${pc.hit?'':` · ${(pc.best-pc.want).toFixed(2)} to go`}</small>`:'';
      return `<div class="sp-goal${g.status==='achieved'?' done':''}"><b>${g.status==='achieved'?'✓ ':''}${esc(head)}</b>${pcLine}${linkLine}${g.kind==='time'&&g.text?`<small>${esc(g.text)}</small>`:''}${prog?`<small class="sp-goal-prog${gap!=null&&gap<=0?' hit':''}">${esc(prog)}</small>`:''}${g.by_date?`<small>By ${esc(rdate(g.by_date))}</small>`:''}${g.note?`<small>${esc(g.note)}</small>`:''}
        ${c?.text?`<p class="sp-goal-coach"><b>${esc(c.by||'Coach')}:</b> ${esc(c.text)}</p>`:''}
        ${PARENT?'':`<div class="sp-goal-acts">${g.status!=='achieved'?`<button type="button" data-goal-done="${esc(g.id)}">Done ✓</button>`:`<button type="button" data-goal-undo="${esc(g.id)}">Not yet</button>`}<button type="button" data-goal-edit="${esc(g.id)}">Edit</button><button type="button" data-goal-remove="${esc(g.id)}">Remove</button></div>`}</div>`;};
    const evs=goalEvents(p),f=PARENT?null:GOAL_FORM;
    const form=f?`<form class="sp-goal-form" data-goal-form><div class="sp-goal-kind"><button type="button" data-goal-kind="time" class="${f.kind==='time'?'on':''}">A time</button><button type="button" data-goal-kind="process" class="${f.kind!=='time'?'on':''}">Something to do</button></div>
      ${f.kind==='time'?`<label>Event<select name="event">${evs.map(e=>`<option value="${esc(e.key)}" ${f.key===e.key?'selected':''}>${esc(e.label)}</option>`).join('')}</select></label><label>Target time<input name="time" inputmode="decimal" placeholder="1:05.40" value="${esc(f.time||'')}"></label>`:''}
      <label>${f.kind==='time'?'Why / where (optional)':'Your goal'}<input name="text" maxlength="200" placeholder="${f.kind==='time'?'e.g. at Champs':'e.g. Out in 57.3 on my 100 Free'}" value="${esc(f.text||'')}"></label>
      <label>By (optional)<input name="by" type="date" value="${esc(f.by_date||'')}"></label>${f.error?`<p class="sp-goal-err">${esc(f.error)}</p>`:''}
      <div class="sp-goal-acts"><button type="submit" class="primary">Save goal</button><button type="button" data-goal-cancel>Cancel</button></div></form>`:(PARENT?'':`<button type="button" class="sp-goal-add" data-goal-add>+ Add a goal</button>`);
    return `<section class="portal-card sp-goals"><div class="eyebrow">${PARENT?'GOALS':'MY GOALS'}</div><h2>${PARENT?`What ${esc(String(p.athlete?.full_name||'they').split(/\s+/)[0])} is going after`:"What I'm going after"}</h2>${coach}${active.map(one).join('')}${!list.length&&!coach?(PARENT?'<p class="muted">No goals set yet.</p>':'<p class="muted">Set a time to chase, or something to do — like going out faster or holding your stroke count. Your coach sees them and can add a note.</p>'):''}${form}${done.length?`<details class="sp-goal-done"><summary>Done (${done.length})</summary>${done.map(one).join('')}</details>`:''}</section>`;}
  async function saveGoal(goal){if(PREVIEW)throw new Error('Coach preview: nothing is saved.');const body=DEVICE?{p_device_token:DEVICE,p_goal:goal}:{p_device_token:null,p_goal:goal};
    const out=DEVICE?await rpc('msos_swimmer_goal_save',body):await accountRpc('msos_swimmer_goal_save',body);if(out&&typeof out==='object')SNAP.goals=out;return out;}
  function wireGoals(p){const find=id=>(goalsData().goals||[]).find(g=>g.id===id);
    const act=async(id,patch)=>{const g=find(id);if(!g)return;try{await saveGoal({...g,...patch});}catch(e){alert(e?.message||String(e));}draw();};
    ROOT.querySelector('[data-goal-add]')?.addEventListener('click',()=>{const ev=goalEvents(p)[0];GOAL_FORM={kind:ev?'time':'process',key:ev?.key||''};draw();});
    ROOT.querySelector('[data-goal-cancel]')?.addEventListener('click',()=>{GOAL_FORM=null;draw();});
    ROOT.querySelectorAll('[data-goal-kind]').forEach(b=>b.onclick=()=>{GOAL_FORM={...GOAL_FORM,kind:b.dataset.goalKind,error:''};draw();});
    ROOT.querySelectorAll('[data-goal-done]').forEach(b=>b.onclick=()=>act(b.dataset.goalDone,{status:'achieved'}));
    ROOT.querySelectorAll('[data-goal-undo]').forEach(b=>b.onclick=()=>act(b.dataset.goalUndo,{status:'active'}));
    ROOT.querySelectorAll('[data-goal-remove]').forEach(b=>b.onclick=()=>{if(confirm('Remove this goal?'))act(b.dataset.goalRemove,{status:'retired'});});
    ROOT.querySelectorAll('[data-goal-edit]').forEach(b=>b.onclick=()=>{const g=find(b.dataset.goalEdit);if(!g)return;GOAL_FORM={id:g.id,kind:g.kind,key:g.kind==='time'?`${g.course}|${g.distance}|${g.stroke}`:'',time:g.target_seconds?rclock(g.target_seconds):'',text:g.text||'',by_date:g.by_date||'',status:g.status};draw();});
    const form=ROOT.querySelector('[data-goal-form]');if(form)form.onsubmit=async ev=>{ev.preventDefault();const fd=new FormData(form),f=GOAL_FORM||{};const goal={id:f.id||undefined,kind:f.kind,text:String(fd.get('text')||'').trim(),by_date:String(fd.get('by')||'')||null,status:f.status||'active'};
      if(f.kind==='time'){const e=goalEvents(p).find(x=>x.key===fd.get('event')),sec=parseClock(fd.get('time'));if(!e||!sec){GOAL_FORM={...f,text:goal.text,time:String(fd.get('time')||''),error:'Pick an event and type a time like 1:05.40'};return draw();}Object.assign(goal,{course:e.course,distance:e.distance,stroke:e.stroke,target_seconds:sec});}
      else if(goal.text.length<3){GOAL_FORM={...f,error:'Write what your goal is'};return draw();}
      try{await saveGoal(goal);GOAL_FORM=null;}catch(e){GOAL_FORM={...f,...goal,time:String(fd.get('time')||''),error:e?.message||String(e)};}draw();};}
  function racing(p){const r=p.races||{},notes=r.notes||[],results=r.results||[];let h=freshResultsCard(p)+meetReportCard(r.meetReport);
    if(notes.length){h+=`<section class="portal-card sp-race-hero"><div class="eyebrow">LAST RACE</div>${raceNote(notes[0],true)}</section>`;
      if(notes.length>1)h+=`<section class="portal-card"><div class="eyebrow">MORE RACES</div>${notes.slice(1).map(n=>`<details class="sp-race-more"><summary><span>${esc(n.event)}<small>${esc([n.meet,rdate(n.date)].filter(Boolean).join(' · '))}</small></span><b>${esc(rclock(n.seconds))}</b></summary>${raceNote(n,false)}</details>`).join('')}</section>`;}
    if(results.length)h+=`<section class="portal-card"><div class="eyebrow">RESULTS</div><h2>Recent results</h2>${results.map(x=>`<div class="sp-race-result"><span>${esc(x.event)} <small>${esc([x.course,x.meet,rdate(x.date)].filter(Boolean).join(' · '))}</small></span><b>${esc(rclock(x.seconds))}</b>${x.best?'<em>PB</em>':''}</div>`).join('')}</section>`;
    if(!h)h=`<section class="portal-card"><div class="eyebrow">RACING</div><h2>No races yet</h2><p class="muted">When your coach talks through one of your races, or results come in, they show here.</p></section>`;
    return h+meet(p);}
  function meet(p){const rows=p.meet||[];return `<section class="portal-card"><div class="eyebrow">MEET</div><h2>Your racing</h2>${rows.length?rows.map(x=>`<div class="sp-row"><b>${esc(x.event||'Event')}</b><span>${esc(x.meet||'')}</span><small>${esc([x.date,x.status].filter(Boolean).join(' · '))}</small></div>`).join(''):'<p class="muted">No meet entries currently loaded.</p>'}</section>`;}
  function modal(title,html,onSave){const old=document.querySelector('.sp-modal');old?.remove();const m=document.createElement('div');m.className='sp-modal';m.innerHTML=`<div class="sp-modal-card"><h2>${esc(title)}</h2>${html}<div class="sp-modal-actions"><button data-cancel>Cancel</button><button class="primary" data-save>Send to your coach</button></div><p data-status class="muted"></p></div>`;document.body.append(m);m.querySelector('[data-cancel]').onclick=()=>m.remove();m.querySelector('[data-save]').onclick=async()=>{const b=m.querySelector('[data-save]'),st=m.querySelector('[data-status]');b.disabled=true;st.textContent='Saving…';try{const result=await onSave(m);m.remove();await reloadActions();draw();if(result?.verdictHtml)verdictModal(result.verdictHtml);}catch(e){b.disabled=false;st.textContent=e?.message||String(e);}};}
  // A lightweight, read-only follow-up modal -- used to show a swimmer the instant evidence verdict on a stroke
  // challenge right after they submit it, rather than leaving them guessing whether anything happened until
  // Andy next opens his feedback inbox. Deliberately not the browser's blocking confirm/alert (that would lock
  // up the page); just another .sp-modal, dismissed with a single Close button.
  function verdictModal(html){const old=document.querySelector('.sp-modal');old?.remove();const m=document.createElement('div');m.className='sp-modal';m.innerHTML=`<div class="sp-modal-card">${html}<div class="sp-modal-actions" style="grid-template-columns:1fr"><button class="primary" data-close>Close</button></div></div>`;document.body.append(m);m.querySelector('[data-close]').onclick=()=>m.remove();}
  async function submitAction(type,itemId='',blockId='',payload={}){if(PREVIEW)throw new Error('Coach preview: nothing is saved.');const s=session();if(!s?.id)throw new Error('No current session is available.');return rpc('msos_swimmer_submit_session_action',{p_device_token:DEVICE,p_session_id:String(s.id),p_action_type:type,p_block_id:blockId||null,p_item_id:itemId||null,p_payload:payload});}
  function challenge(itemId,blockId){modal('Challenge this set',`<p class="muted">Tell your coach what you are questioning or what challenge you want.</p><label>What is it?<select name="reason"><option>Push me harder</option><option>This looks too much today</option><option>I want a different target</option><option>I do not understand this set</option><option>I have another idea</option></select></label><label>Message<textarea name="message" rows="4" placeholder="What are you thinking?"></textarea></label>`,m=>submitAction('challenge',itemId,blockId,{reason:m.querySelector('[name=reason]').value,message:text(m.querySelector('[name=message]').value)}));}
  function editItem(itemId,blockId){modal('Edit your version',`<p class="muted">Propose the change you want. Your coach's original session stays intact until your coach reviews it.</p><label>My change<textarea name="change" rows="3" placeholder="e.g. 6 × 100 instead of 8 × 100, or change stroke"></textarea></label><label>Why?<textarea name="reason" rows="3" placeholder="Tell your coach why this works better for you today"></textarea></label>`,m=>{const change=text(m.querySelector('[name=change]').value);if(!change)throw new Error('Enter the change you want.');return submitAction('edit_request',itemId,blockId,{change,reason:text(m.querySelector('[name=reason]').value)});});}
  // Real coaching failure this fixes (Andy's own words): "the swim of you portal, they need to be able to
  // challenge their stroke selection... they could say yes, no, and MSOS would either say that logic makes
  // sense and let them do it, or say check with Andy because that doesn't match up." This is a structured,
  // evidence-checkable challenge (kind:'stroke') distinct from the generic free-text Challenge button.
  //
  // Follow-up fix (Andy's voice memo, same build item): a swimmer training alone -- "Matthew will be doing his
  // sessions when I'm not thinking about swimming" -- can't wait for Andy to next open his feedback inbox, so
  // this now calls msos_swimmer_submit_stroke_challenge, which checks the *same* evidence
  // engines/stroke-balance.js's challengeEvidence() computed and published with the session (item.strokeEvidence)
  // -- not a second, competing copy of the logic -- and, if it agrees, writes the override straight into
  // session_adaptations so it reaches Andy's board (app.js's pullSessionAdaptations reconciles it in). The
  // swimmer sees the verdict immediately either way. If the instant-check RPC itself fails outright (e.g. not
  // deployed yet, or a genuine network error) this falls back to the old generic challenge path, so the
  // swimmer's request still reaches Andy rather than silently vanishing.
  function challengeStroke(itemId,blockId,currentStroke){
    const options=['Freestyle','Backstroke','Breaststroke','Butterfly'].filter(s=>s!==currentStroke);
    modal('Challenge your #1 stroke',`<p class="muted">Your #1 stroke here is currently <b>${esc(currentStroke||'not set')}</b>. Tell your coach which stroke you think it should be — MSOS checks this against your real evidence before it goes through.</p><label>I think it should be<select name="proposedStroke">${options.map(s=>`<option>${esc(s)}</option>`).join('')}</select></label><label>Why?<textarea name="reason" rows="3" placeholder="Tell your coach why"></textarea></label>`,
      async m=>{
        const proposedStroke=m.querySelector('[name=proposedStroke]').value,reason=text(m.querySelector('[name=reason]').value);
        const s=session();if(!s?.id)throw new Error('No current session is available.');
        let verdict=null;
        try{verdict=await rpc('msos_swimmer_submit_stroke_challenge',{p_device_token:DEVICE,p_session_id:String(s.id),p_block_id:blockId||null,p_item_id:itemId||null,p_current_stroke:currentStroke||'',p_proposed_stroke:proposedStroke,p_reason:reason});}
        catch{
          await submitAction('challenge',itemId,blockId,{kind:'stroke',currentStroke,proposedStroke,reason});
          return{verdictHtml:'<h2>Sent to your coach</h2><p class="muted">Could not get an instant check just now, so this has been sent to your coach to review.</p>'};
        }
        const approved=!!verdict?.approved,reasonText=esc(verdict?.reason||'');
        return{verdictHtml:approved
          ?`<h2 class="sp-verdict-yes">✓ You can do it</h2><p>${reasonText}</p><p class="muted">This has been applied — it will show up on your coach's board too.</p>`
          :`<h2 class="sp-verdict-check">Check with your coach</h2><p>${reasonText}</p><p class="muted">This has been sent to your coach to review.</p>`};
      });
  }
  // Real coaching failure this fixes: "Finish session" used to submit a completely generic feedback form
  // (submitAction('finish','','',...) -- empty itemId/blockId) with no connection to the actual session
  // structure at all. Andy's own board already has real boundary semantics for exactly this -- "End swimmer's
  // session here" (engines/athlete-session-bd.js's endAtItem) truncates a swimmer's training record at one
  // exact line, keyed by the session's real item_id/block_id. Those same columns already exist end to end on
  // the swimmer side too (submitAction's p_item_id/p_block_id, stored by msos_swimmer_submit_session_action) --
  // challenge/edit already use them, but finish never populated them, so Andy had no way to know WHICH line a
  // swimmer actually stopped at, only a vague "Stopped early" label. Now the swimmer picks the real line from
  // their own published session, submitted with its real ids so it lines up with the exact boundary Andy would
  // otherwise set by hand on the board.
  function finishSession(){
    const s=session(),lines=(s?.blocks||[]).flatMap(b=>(b.items||[]).map(i=>({value:`${b.id}::${i.id}`,label:`${b.label?`${b.label} · `:''}${i.label||'Set'}`})));
    modal('Finish your session',`<p class="muted">Log the session so your coach gets the whole picture, not just the metres.</p><label>What did you complete?<select name="completion"><option>Completed as planned</option><option>Completed with changes</option><option>Completed most of it</option><option>Stopped early</option></select></label>${lines.length?`<label>Which line did you actually get to?<select name="stoppedAt"><option value="">Everything · full session</option>${lines.map(o=>`<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select></label>`:''}<label>How did it feel?<select name="feeling"><option>Great</option><option>Good</option><option>Okay</option><option>Tough</option><option>Flat</option></select></label><label>How hard was it? 1 easy → 10 all out<select name="rpe">${Array.from({length:10},(_,i)=>`<option value="${i+1}" ${i===6?'selected':''}>${i+1}</option>`).join('')}</select></label><label>Best part<textarea name="best" rows="2" placeholder="What worked well?"></textarea></label><label>Hardest / needs work<textarea name="hardest" rows="2" placeholder="What should your coach know?"></textarea></label><label>Anything else<textarea name="note" rows="2"></textarea></label>`,m=>{
      const stoppedAt=m.querySelector('[name=stoppedAt]')?.value||'',[blockId,itemId]=stoppedAt?stoppedAt.split('::'):['',''],line=lines.find(o=>o.value===stoppedAt);
      return submitAction('finish',itemId,blockId,{completion:m.querySelector('[name=completion]').value,stoppedAtLabel:line?.label||'',feeling:m.querySelector('[name=feeling]').value,rpe:Number(m.querySelector('[name=rpe]').value),best:text(m.querySelector('[name=best]').value),hardest:text(m.querySelector('[name=hardest]').value),note:text(m.querySelector('[name=note]').value)});
    });
  }
  async function reloadActions(){const s=session();if(!s?.id||!DEVICE){ACTIONS=[];return;}try{ACTIONS=await rpc('msos_swimmer_session_actions_snapshot',{p_device_token:DEVICE,p_session_id:String(s.id)});if(!Array.isArray(ACTIONS))ACTIONS=[];}catch{ACTIONS=[];}}
  // 6 Dec 2026 -- swimmer app revamp (Andy approved the mock-up: "It looks bloody good I love it"). Four tabs on a
  // bottom bar: Today (the latest thing being worked on -- still the first thing seen on opening, per 23 Nov -- then the
  // session), Progress (PBs and pathway, training, tests), Racing (meet entries) and Coach (everything being worked on).
  // Same content and actions as before; only where it sits and how it looks changed (swimmer-portal-deep.css).
  const TABS=[['today','Today','<path d="M2 15c3 0 3-2 5-2s2 2 5 2 3-2 5-2 2 2 5 2"/><path d="M2 19c3 0 3-2 5-2s2 2 5 2 3-2 5-2 2 2 5 2"/><circle cx="15" cy="6" r="2"/>'],['progress','Progress','<path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6"/>'],['racing','Racing','<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4"/>'],['coach','Coach','<path d="M4 5h16v11H9l-5 4z"/>']];
  const initials=n=>String(n||'').trim().split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join('')||'•';
  // 7 Dec 2026 -- the swimmer's own weekly and monthly development report (built in the coach app by
  // engines/swimmer-report.js and published with the payload). Measured numbers are marked as measured; the coach's notes
  // appear only where the coach shared them. A week with nothing recorded says so; it is never shown as "low".
  let REPORT_KIND='week';
  const GROUP_NAME={'Aerobic Capacity':'Aerobic base','Aerobic Power':'Aerobic power','Anaerobic Power':'Race pace','Anaerobic Capacity':'Top-end speed','Skills':'Skills','Technique':'Skills'};
  const GROUP_WHY={'Aerobic Capacity':'builds the engine that lets you train and recover','Aerobic Power':'lets you hold a strong pace for longer','Anaerobic Power':'teaches your body race speed and how to hold it','Anaerobic Capacity':'raises your top speed','Skills':'makes every stroke count','Technique':'makes every stroke count'};
  function reportsCard(p){const r=p.reports;if(!r||(!r.week&&!r.month))return'';const rep=REPORT_KIND==='month'?(r.month||r.week):(r.week||r.month);const t=rep.training||{},prev=rep.previous||{};
    const tabs=`<div class="sp-rep-tabs" role="tablist" aria-label="Report period">${[['week','Last week'],['month','Last month']].map(([k,l])=>`<button type="button" role="tab" data-report-kind="${k}" aria-selected="${REPORT_KIND===k}" class="${REPORT_KIND===k?'active':''}">${l}</button>`).join('')}</div>`;
    const diff=prev.sessions?t.metres-prev.metres:null;
    const kpis=t.sessions?`<div class="sp-rep-kpis"><div><b>${t.sessions}</b><span>sessions</span></div><div><b>${(t.metres/1000).toFixed(1)}</b><span>km swum</span></div>${diff!=null?`<div><b>${diff>=0?'+':'−'}${(Math.abs(diff)/1000).toFixed(1)}</b><span>km vs ${rep.kind==='month'?'month':'week'} before</span></div>`:''}</div>`:'';
    const sys=(t.rushton||[]).length?`<h3>What your training built <small>measured</small></h3>${t.rushton.map(x=>`<div class="sp-rep-sys"><div><b>${esc(GROUP_NAME[x.group]||x.group)}</b><span>${esc(GROUP_WHY[x.group]||'')}</span></div><em>${x.pct}%</em><i style="width:${Math.max(3,x.pct)}%"></i></div>${(x.parts||[]).length?`<details class="sp-rep-parts"><summary>In detail</summary>${x.parts.map(q=>`<small>${esc(`${q.label} ${Number(q.metres).toLocaleString()}m · ${q.pct}% of all your work${x.parts.length>1?` · ${q.pctGroup}% of ${GROUP_NAME[x.group]||x.group}`:''}${(q.racePace||[]).length?` (${q.racePace.map(r=>`${/^\d/.test(r.distance)?'@':''}${r.distance} ${r.metres}m`).join(' · ')})`:''}`)}</small>`).join('')}</details>`:''}`).join('')}`:'';/* 20 Dec 2026 (Andy): each zone's parts too */
    const strokes=((t.strokes||[]).length?`<p class="sp-rep-quiet">Strokes: ${t.strokes.map(x=>`${esc(x.stroke)} ${x.pct}%`).join(' · ')}</p>`:'')+(t.dryland?`<p class="sp-rep-quiet">Dryland in sessions: ${esc(t.dryland)}</p>`:'')+(t.drylandLogged?`<p class="sp-rep-quiet">Dryland &amp; gym you logged: ${esc(t.drylandLogged)}</p>`:'');/* 20 Dec 2026: dryland too */
    const rc=rep.racing||{};const races=(rc.races||[]).length?`<h3>Racing <small>measured</small></h3>${rc.races.map(x=>`<div class="sp-rep-race"><span>${esc(x.event)}<small>${esc([x.round,x.course,x.meet].filter(Boolean).join(' · '))}</small></span><b>${esc(x.time)}</b>${x.best?'<em>PB</em>':''}</div>`).join('')}`:'';
    const notes=(rc.notes||[]).length?`<h3>From the meet</h3>${rc.notes.map(x=>`<div class="sp-rep-note"><b>${esc(x.title)}</b><span>${esc(x.note)}</span></div>`).join('')}`:'';
    const tests=(rep.tests||[]).length?`<h3>Test sets <small>measured</small></h3>${rep.tests.map(x=>`<div class="sp-rep-race"><span>${esc(x.name)}<small>${esc(x.date)}</small></span><b>${esc(x.time)}</b>${x.change!=null&&x.change<0?`<em>−${Math.abs(x.change).toFixed(1)}s</em>`:''}</div>`).join('')}`:'';
    const focus=(rep.focus||[]).length?`<h3>Working on <small>coach's view</small></h3><ul class="sp-rep-focus">${rep.focus.map(f=>`<li><b>${esc(f.head)}</b>${f.body?`<span>${esc(f.body)}</span>`:''}</li>`).join('')}</ul>`:'';
    return`<section class="portal-card sp-rep"><div class="eyebrow">YOUR ${rep.kind==='month'?'MONTH':'WEEK'}</div>${tabs}<h2>${esc(rep.label||'')}</h2>${(rep.story||[]).map(l=>`<p class="sp-rep-story">${esc(l)}</p>`).join('')}${kpis}${races}${focus}${notes}${tests}${sys}${strokes}</section>`;}
  // 28 Dec 2026 (Andy: "interpretation of that feedback to tell a story that ties to the swimmer ... what we have been
  // working on, what we are working on now"): written from the coach's shared notes, checked line by line against them.
  function storyCard(p){const s=p.story;if(!s||(!(s.themes||[]).length&&!(s.next||[]).length))return'';const day=d=>{try{return new Date(d+'T12:00:00').toLocaleDateString('en-NZ',{day:'numeric',month:'short'})}catch{return d}};
    const th=t=>`<div class="sp-st-theme"><b>${esc(t.title)}</b> <small>since ${esc(day(t.since))}</small><p>${(t.text||[]).map(esc).join(' ')}</p></div>`;const now=(s.themes||[]).filter(t=>t.status==='now'),earlier=(s.themes||[]).filter(t=>t.status!=='now');
    return`<section class="portal-card sp-story"><div class="eyebrow">YOUR STORY</div>${now.length?`<h3>Working on now</h3>${now.map(th).join('')}`:''}${(s.next||[]).length?`<div class="sp-st-next"><b>Next</b><p>${s.next.map(esc).join(' ')}</p></div>`:''}${earlier.length?`<h3>What we've worked on</h3>${earlier.map(th).join('')}`:''}</section>`;}
  function coachTab(p){const story=storyCard(p);return (story+(workingOn(p)||''))||`<section class="portal-card"><div class="eyebrow">FROM YOUR COACH</div><h2>Nothing shared yet</h2><p class="muted">When your coach shares a focus or a clip, it shows here with what it’s for and what to do.</p></section>`;}
  /* 17 Dec 2026 -- LIVE FEEDBACK. Andy: "swimmers see live feedback straight away so if they have their phone poolside they see
     it during or at the end of the set to work on straight away and or discuss it. Transcription of any spoken notes from voice
     or video, and the video with no sound". While the page is open it asks for today's shared notes (theirs, and their group's);
     a new one comes up over whatever they are looking at, in the same plain words as everywhere else (engines/swimmer-cues.js).
     Read, never heard: clips play silent and a voice note shows as text. */
  let LIVE=[],liveTimer=null,liveBusy=false,liveShown='',wakeLock=null;const LIVE_SEEN='msos-live-seen';
  const liveSeen=()=>{try{return JSON.parse(localStorage.getItem(LIVE_SEEN)||'{}')||{}}catch{return{}}};
  const markSeen=x=>{try{const all=liveSeen();all[x.id]=liveKey(x);const ks=Object.keys(all);for(const k of ks.slice(0,Math.max(0,ks.length-80)))delete all[k];localStorage.setItem(LIVE_SEEN,JSON.stringify(all))}catch{}};
  const liveKey=x=>x.lines.join('|')||'clip';
  const ago=v=>{const m=Math.max(0,Math.round((Date.now()-Date.parse(v))/60000));return m<1?'just now':m<60?`${m} min ago`:`${Math.floor(m/60)} hr ago`;};
  // every first name they answer to (their page carries the list; an older page has only the full name)
  const myNames=()=>{const a=pld().athlete||{},f=String(a.full_name||'').split(/\s+/)[0];return a.call_names?.length?a.call_names:[f,f.split('-')[0]].filter((n,i,l)=>n&&l.indexOf(n)===i);};
  function liveRow(x){const C=window.MSOS4?.swimmerCues,own=myNames();if(!x?.id||!C?.cleanLine)return null;let stroke='';
    const got=String(x.text||'').split(/\n|•/).map(t=>t.trim()).filter(Boolean).map(t=>{if(/^(freestyle|backstroke|breaststroke|butterfly|im)$/i.test(t)){stroke=t;return null;}const c=C.cleanLine(t,{called:own});if(c?.stroke)stroke=stroke||c.stroke;return c;}).filter(c=>c&&(!x.group||x.tagged||c.kind!=='see'));
    const dos=got.filter(c=>c.kind==='do'),rest=got.filter(c=>c.kind==='see'&&!dos.length),good=got.filter(c=>c.kind==='good');const lines=[...dos,...rest].map(c=>c.text),video=x.has_media&&x.type==='video',photo=x.has_media&&x.type==='photo';
    /* 18 Dec 2026 (Andy: the group clip "didn't land on his phone"): a clip tagged to this swimmer, alone or with others, says so straight away and fills in as the words and the video arrive */const coming=!!x.tagged&&!x.has_media&&/^(video|photo)$/.test(x.type)&&Date.now()-Date.parse(x.at)<5*60e3;const t0=String(x.text||'').trim(),title=t0&&!/[\n•]/.test(t0)&&t0.split(/\s+/).length<=5&&!stroke&&!got.length?t0:'';
    return lines.length||good.length||video||photo||coming?{...x,lines,good:good.map(c=>c.text),stroke,video,photo,coming,title}:null;}
  const liveMeta=x=>[x.group?'For your group':'For you',x.block,x.stroke,ago(x.at)].filter(Boolean).join(' · ');
  const liveMedia=x=>x.url?(x.video?`<video muted loop autoplay playsinline controls src="${esc(x.url)}"></video>`:`<img src="${esc(x.url)}" alt="Photo from your coach">`):x.video||x.photo||x.coming?`<p class="sp-live-wait">Your ${x.photo||x.type==='photo'?'photo':'clip'} is on its way…</p>`:'';
  const liveWords=x=>`${x.lines.length?`<h2>${esc(x.lines[0])}</h2>${x.lines.slice(1).map(l=>`<p>${esc(l)}</p>`).join('')}`:x.good.length?'':`<h2>New ${x.type==='photo'?'photo':'clip'} from your coach${x.title?`: ${esc(x.title)}`:''}</h2>`}${x.good.map((l,i)=>x.lines.length||i?`<p class="sp-live-good">Going well: ${esc(l[0].toLowerCase()+l.slice(1))}</p>`:`<h2>${esc(l)}</h2>`).join('')}`;
  // a clip is always silent, whatever the phone's volume button does
  document.addEventListener('volumechange',e=>{const v=e.target;if(v?.tagName==='VIDEO'&&!v.muted)v.muted=true;},true);
  function liveCard(){const seen=liveSeen(),fresh=LIVE.filter(x=>seen[x.id]!==liveKey(x)&&Date.now()-Date.parse(x.at)<3*3600e3);let el=document.querySelector('#sp-live');const x=fresh[0];
    if(!x){el?.remove();liveShown='';return;}const key=`${x.id}|${liveKey(x)}|${x.good.length}|${x.url?1:0}|${x.coming?1:0}|${fresh.length}`;if(el&&liveShown===key)return;const isNew=!liveShown.startsWith(`${x.id}|`);liveShown=key;
    if(!el){el=document.createElement('section');el.id='sp-live';el.setAttribute('role','alert');document.body.append(el);}
    el.innerHTML=`<div class="sp-live-card"><div class="sp-live-top"><span>From your coach</span><small>${esc(liveMeta(x))}</small></div>${liveWords(x)}${liveMedia(x)}<div class="sp-live-act"><button type="button" class="primary" data-live-ok>${fresh.length>1?`Got it · ${fresh.length-1} more`:'Got it'}</button>${DEVICE&&x.session_id?'<button type="button" data-live-talk>I want to talk about it</button>':''}</div></div>`;
    if(isNew)try{navigator.vibrate?.([120,60,120])}catch{}
    el.querySelector('[data-live-ok]').onclick=()=>{markSeen(x);liveShown='';liveCard();draw();};
    const talk=el.querySelector('[data-live-talk]');if(talk)talk.onclick=async()=>{talk.disabled=true;talk.textContent='Telling your coach…';try{await rpc('msos_swimmer_submit_session_action',{p_device_token:DEVICE,p_session_id:String(x.session_id),p_action_type:'focus_note',p_block_id:null,p_item_id:null,p_payload:{key:`live:${x.id}`,focus:x.lines[0]||x.good[0]||'Clip from today',feeling:'Wants to talk about it',note:'',captureId:x.id}});markSeen(x);liveShown='';liveCard();draw();}catch{talk.disabled=false;talk.textContent='Didn’t send — try again';}};}
  function todayFeedback(){if(PARENT||!LIVE.length)return'';const seen=liveSeen(),rows=LIVE.filter(x=>seen[x.id]);if(!rows.length)return'';
    return`<section class="portal-card sp-today-fb"><div class="eyebrow">TODAY’S FEEDBACK</div>${rows.map(x=>`<div class="sp-fb">${liveWords(x)}<small>${esc(liveMeta(x))}</small>${x.url?`<details><summary>▶ Watch the ${x.photo?'photo':'clip'}</summary>${liveMedia(x).replace(' autoplay','')}</details>`:''}</div>`).join('')}</section>`;}
  async function liveUrl(x){try{const key=CFG.supabaseAnonKey||'',bearer=DEVICE?key:(loadAccountSession()?.access_token||key);const r=await fetch(`${String(CFG.supabaseUrl||'').replace(/\/$/,'')}/functions/v1/msos-swimmer-media`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${bearer}`,'Content-Type':'application/json'},body:JSON.stringify({device_token:DEVICE||null,capture_id:x.id})});const d=await r.json();return d?.url||'';}catch{return'';}}
  async function liveTick(){clearTimeout(liveTimer);if(PARENT||PREVIEW||!SNAP)return;if(!document.hidden&&!liveBusy&&navigator.onLine!==false){liveBusy=true;
      try{const rows=await(DEVICE?rpc('msos_swimmer_live_feedback',{p_device_token:DEVICE}):accountRpc('msos_swimmer_live_feedback',{}));
        if(Array.isArray(rows)){const old=new Map(LIVE.map(x=>[x.id,x]));const before=LIVE.map(x=>`${x.id}${liveKey(x)}${x.url?1:0}`).join();LIVE=rows.map(liveRow).filter(Boolean).map(x=>({...x,url:old.get(x.id)?.url||''}));liveCard();
          for(const x of LIVE.filter(x=>(x.video||x.photo)&&!x.url).slice(0,3))x.url=await liveUrl(x);liveCard();
          const playing=[...ROOT.querySelectorAll('video')].some(v=>!v.paused);if(before!==LIVE.map(x=>`${x.id}${liveKey(x)}${x.url?1:0}`).join()&&!document.querySelector('.sp-modal')&&!playing)draw();}
      }catch{}liveBusy=false;}
    let today='';try{today=new Date().toLocaleDateString('en-CA')}catch{}liveTimer=setTimeout(liveTick,sessionsList().some(s=>String(s.date||'').slice(0,10)===today)?8000:60000);liveTimer?.unref?.();}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){liveTick();if(wakeWanted())keepAwake(true);}});
  // poolside: the phone can be left on the bench with the page showing
  const wakeWanted=()=>{try{return localStorage.getItem('msos-live-awake')===new Date().toLocaleDateString('en-CA')}catch{return false}};
  async function keepAwake(on){try{localStorage.setItem('msos-live-awake',on?new Date().toLocaleDateString('en-CA'):'')}catch{}try{if(on){if(!wakeLock||wakeLock.released)wakeLock=await navigator.wakeLock.request('screen');}else{await wakeLock?.release?.();wakeLock=null;}}catch{}}
  function awakeButton(s){let today='';try{today=new Date().toLocaleDateString('en-CA')}catch{}return navigator.wakeLock&&s&&String(s.date||'').slice(0,10)===today?`<button type="button" class="sp-awake" data-awake aria-pressed="${wakeWanted()}">${wakeWanted()?'Screen staying on · tap to turn off':'Keep my screen on for this session'}</button>`:'';}
  /* 19 Dec 2026 (Andy: terms agreed inside MSOS). Before the page opens the first time -- and again whenever the
     terms' version goes up -- the swimmer (13 and over) or a parent/guardian taps I agree. The cloud records who agreed
     to which version (msos_agreement_accept); a swimmer under 13 can only be agreed for by a parent, checked there too.
     The wording lives in engines/agreements-text.js, shared with the coach app. */
  const AGREE_KEY='msos_agreed_v1';let AGREE=null,AGREE_BUSY=false,AGREE_ERR='',AGREE_AS='',PARENT_TOKEN='';
  const agreeIdent=()=>PARENT?`parent:${PARENT_TOKEN.slice(0,8)}`:DEVICE?`device:${DEVICE.slice(0,8)}`:`account:${loadAccountSession()?.email||''}`;
  function agreeLocal(){try{return JSON.parse(localStorage.getItem(AGREE_KEY)||'{}')||{}}catch{return{}}}
  function agreeRemember(v){try{const l=agreeLocal();l[agreeIdent()]=v;localStorage.setItem(AGREE_KEY,JSON.stringify(l))}catch{}}
  function agreeCall(name,body){return PARENT?rpc(name,{...body,p_parent_token:PARENT_TOKEN}):DEVICE?rpc(name,{...body,p_device_token:DEVICE}):accountRpc(name,body);}
  async function checkAgreement(){const A=window.MSOS_AGREEMENTS;if(!A){AGREE={need:false,under13:false};return;}const v=A.versions.swimmer_terms;
    try{const st=await agreeCall('msos_agreement_status',{});const have=Number(st?.agreed?.swimmer_terms)||0;AGREE={need:have<v,under13:!!st?.under_13};if(!AGREE.need)agreeRemember(have);}
    catch{AGREE={need:(Number(agreeLocal()[agreeIdent()])||0)<v,under13:false};}}
  function drawAgreement(){const A=window.MSOS_AGREEMENTS,a=pld().athlete||{},name=a.preferred_name||a.full_name||'the swimmer';
    const parentOnly=PARENT||AGREE?.under13,as=parentOnly?'parent':AGREE_AS;
    const who=parentOnly?`<p class="muted">${PARENT?'Before the parent page opens':`${esc(name)} is under ${A.parentAge}, so a parent or guardian needs to agree first`}.</p>`:
      `<div class="sp-agree-who"><button class="sp-agree-pick ${as==='swimmer'?'on':''}" data-agree-as="swimmer">I'm ${esc(String(name).split(/\s+/)[0])}</button><button class="sp-agree-pick ${as==='parent'?'on':''}" data-agree-as="parent">I'm a parent or guardian</button></div>`;
    const form=as==='parent'?`<label>Parent or guardian's full name<input type="text" data-agree-name autocomplete="name" placeholder="Your name"></label>`:'';
    ROOT.innerHTML=`<section class="portal-card sp-agree"><p class="eyebrow">MCLAY SWIMMING OS · BEFORE YOU START</p><h1>Our terms</h1>${who}
      <div class="sp-agree-doc">${A.html.swimmer_terms}</div>
      <details class="sp-agree-privacy"><summary>Read our privacy statement</summary><div class="sp-agree-doc">${A.html.privacy}</div></details>
      ${AGREE_ERR?`<p class="sp-account-error">${esc(AGREE_ERR)}</p>`:''}${form}
      ${as?`<button class="sp-finish" data-agree-yes ${AGREE_BUSY?'disabled':''}>${AGREE_BUSY?'Saving…':'I agree'}</button>`:''}</section>`;
    ROOT.querySelectorAll('[data-agree-as]').forEach(b=>b.onclick=()=>{AGREE_AS=b.dataset.agreeAs;AGREE_ERR='';drawAgreement();});
    ROOT.querySelector('[data-agree-yes]')?.addEventListener('click',async()=>{const nm=text(ROOT.querySelector('[data-agree-name]')?.value||'');
      if(as==='parent'&&nm.length<2){AGREE_ERR="Type the parent or guardian's name.";return drawAgreement();}
      AGREE_BUSY=true;AGREE_ERR='';drawAgreement();
      try{const v=A.versions.swimmer_terms;await agreeCall('msos_agreement_accept',{p_doc:'swimmer_terms',p_version:v,p_role:as,p_name:nm,p_device_label:String(navigator.userAgent||'').slice(0,120)});agreeRemember(v);AGREE={need:false,under13:!!AGREE?.under13};AGREE_BUSY=false;draw();}
      catch(err){AGREE_BUSY=false;AGREE_ERR=err?.message||String(err);drawAgreement();}});}
  /* 20 Dec 2026 (Andy: "I want swimmers to be able to log their own dry land pre swim dry land workout, and gym sessions ...
     measure of time spent but otherwise just keep it separate for now"). The swimmer logs what they did on land -- pre-swim,
     gym or other -- and for how long; it goes to the cloud with the swimmer (msos_swimmer_dryland_save, own logs only) and
     the coach sees it beside, not inside, the pool work. The card stays hidden until the list loads, so it never shows half
     working. */
  let DRY=null,DRY_FORM=null,DRY_ERR='';
  const DRY_KINDS=[['pre-swim','Pre-swim'],['gym','Gym'],['other','Other']];
  const dryRpc=(name,body)=>DEVICE?rpc(name,{p_device_token:DEVICE,...body}):accountRpc(name,{p_device_token:null,...body});
  async function loadDryland(){if(PARENT)return;try{const out=await dryRpc('msos_swimmer_dryland_list',{});DRY=Array.isArray(out)?out:[];}catch{DRY=null;}}
  function drylandCard(){if(PARENT||!Array.isArray(DRY))return'';const today=new Date().toLocaleDateString('en-CA');
    const since=d=>{const t=new Date();t.setDate(t.getDate()-d);return t.toLocaleDateString('en-CA');};
    const sum=from=>DRY.filter(x=>String(x.logged_on)>=from).reduce((a,x)=>a+(Number(x.minutes)||0),0);
    const label=k=>(DRY_KINDS.find(x=>x[0]===k)||[k,k])[1];
    const form=DRY_FORM?`<div class="sp-dry-form"><label>Date <input type="date" data-dry-date value="${esc(DRY_FORM.logged_on||today)}" max="${esc(today)}"></label><div class="sp-dry-kinds">${DRY_KINDS.map(([k,l])=>`<button type="button" data-dry-kind="${k}" class="${(DRY_FORM.kind||'pre-swim')===k?'active':''}">${l}</button>`).join('')}</div><label>Minutes <input type="number" inputmode="numeric" min="1" max="600" data-dry-min value="${esc(DRY_FORM.minutes||'')}"></label><label>Note <input type="text" maxlength="400" data-dry-note placeholder="What you did (optional)" value="${esc(DRY_FORM.note||'')}"></label>${DRY_ERR?`<p class="sp-dry-err">${esc(DRY_ERR)}</p>`:''}<div class="sp-dry-actions"><button type="button" data-dry-save>Save</button><button type="button" data-dry-cancel>Cancel</button></div></div>`:`<button type="button" class="sp-dry-add" data-dry-add>+ Log dryland or gym</button>`;
    const list=DRY.slice(0,8).map(x=>`<div class="sp-dry-row"><span><b>${esc(label(x.kind))}</b> · ${esc(x.minutes)} min<small>${esc(x.logged_on)}${x.note?` · ${esc(x.note)}`:''}</small></span><button type="button" data-dry-del="${esc(x.id)}" aria-label="Remove">✕</button></div>`).join('');
    return`<section class="portal-card sp-dry"><div class="eyebrow">DRYLAND &amp; GYM</div><h2>On land</h2><p class="sp-rep-quiet">Last 7 days ${sum(since(6))} min · last 4 weeks ${sum(since(27))} min</p>${form}${list||'<p class="muted">Nothing logged yet.</p>'}</section>`;}
  function wireDryland(){const f=()=>({...DRY_FORM,logged_on:ROOT.querySelector('[data-dry-date]')?.value,minutes:ROOT.querySelector('[data-dry-min]')?.value,note:ROOT.querySelector('[data-dry-note]')?.value});
    ROOT.querySelector('[data-dry-add]')?.addEventListener('click',()=>{DRY_FORM={kind:'pre-swim'};DRY_ERR='';draw();});
    ROOT.querySelector('[data-dry-cancel]')?.addEventListener('click',()=>{DRY_FORM=null;DRY_ERR='';draw();});
    ROOT.querySelectorAll('[data-dry-kind]').forEach(b=>b.onclick=()=>{DRY_FORM={...f(),kind:b.dataset.dryKind};draw();});
    ROOT.querySelector('[data-dry-save]')?.addEventListener('click',async()=>{const log=f();if(!(Number(log.minutes)>=1&&Number(log.minutes)<=600)){DRY_FORM=log;DRY_ERR='How many minutes? (1 to 600)';draw();return;}
      try{const out=await dryRpc('msos_swimmer_dryland_save',{p_log:{kind:log.kind||'pre-swim',logged_on:log.logged_on,minutes:Number(log.minutes),note:log.note||''}});if(Array.isArray(out))DRY=out;DRY_FORM=null;DRY_ERR='';}catch(e){DRY_FORM=log;DRY_ERR=e?.message||String(e);}draw();});
    ROOT.querySelectorAll('[data-dry-del]').forEach(b=>b.onclick=async()=>{if(!confirm('Remove this log?'))return;try{const out=await dryRpc('msos_swimmer_dryland_delete',{p_id:b.dataset.dryDel});if(Array.isArray(out))DRY=out;}catch(e){alert(e?.message||String(e));}draw();});}
  function draw(){if(AGREE===null){checkAgreement().then(draw);return;}if(AGREE.need)return drawAgreement();const p=pld(),a=p.athlete||{};const name=a.preferred_name||a.full_name||'Swimmer',first=String(name).split(/\s+/)[0];
    let today='';try{today=new Date().toLocaleDateString('en-NZ',{weekday:'long',day:'numeric',month:'short'});}catch{}
    if(PARENT&&!['progress','racing','coach'].includes(TAB))TAB='progress';
    if(DRY===null&&!PARENT&&!draw.dryAsked){draw.dryAsked=true;loadDryland().then(()=>{if(Array.isArray(DRY))draw();});}
    const body=TAB==='progress'?goalsCard(p)+reportsCard(p)+performance(p)+(PARENT?'':drylandCard()+training(p)+tests(p)):TAB==='racing'?racing(p):TAB==='coach'?todayFeedback()+coachTab(p):todayFeedback()+workingOn(p,{latestOnly:true})+sessionView(p);
    const tabs=PARENT?TABS.filter(([k])=>k!=='today').map(([k,l,ic])=>[k,k==='coach'?'Focus':l,ic]):TABS;
    ROOT.innerHTML=`${PREVIEW?'<p class="sp-preview-bar">Coach preview · what this swimmer sees · read only</p>':''}<header class="sp-top"><div class="sp-avatar" aria-hidden="true">${esc(initials(name))}</div><div><p class="sp-date">${esc(today)}</p><h1>${PARENT?`${esc(first)}’s progress`:`Hi ${esc(first)}`}</h1>${a.squad?`<p class="sp-squad">${esc(a.squad)}</p>`:''}</div></header>${body}<p class="portal-foot">${PARENT?'Parent view · read only · shared by the coach':`Private swimmer view · ${esc(a.full_name||'')}`}</p><nav class="sp-bottom" aria-label="Main">${tabs.map(([k,l,ic])=>`<button type="button" data-tab="${k}" class="${TAB===k?'active':''}" ${TAB===k?'aria-current="page"':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${ic}</svg>${l}</button>`).join('')}</nav>`;
    ROOT.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{TAB=b.dataset.tab;draw();try{window.scrollTo(0,0)}catch{}});if(TAB==='progress'&&!PARENT){wireGoals(p);wireDryland();}ROOT.querySelector('[data-awake]')?.addEventListener('click',async()=>{await keepAwake(!wakeWanted());draw();});ROOT.querySelectorAll('[data-report-kind]').forEach(b=>b.onclick=()=>{REPORT_KIND=b.dataset.reportKind;draw();});ROOT.querySelectorAll('[data-focus-reply]').forEach(b=>b.onclick=()=>focusReply(Number(b.dataset.focusReply)));{const pk=ROOT.querySelector('.sp-session-picker'),act=pk?.querySelector('button.active');if(pk&&act)try{pk.scrollLeft=Math.max(0,act.offsetLeft-pk.clientWidth/2+act.offsetWidth/2)}catch{}}ROOT.querySelectorAll('[data-pick-session]').forEach(b=>b.onclick=async()=>{SELECTED_SESSION_ID=b.dataset.pickSession;await reloadActions();draw();});ROOT.querySelectorAll('[data-challenge]').forEach(b=>b.onclick=()=>challenge(b.dataset.challenge,b.dataset.block));ROOT.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editItem(b.dataset.edit,b.dataset.block));ROOT.querySelectorAll('[data-stroke-challenge]').forEach(b=>b.onclick=()=>challengeStroke(b.dataset.strokeChallenge,b.dataset.block,b.dataset.currentStroke));ROOT.querySelector('[data-finish-session]')?.addEventListener('click',finishSession);}
  function injectStyle(){if(document.querySelector('#sp-style'))return;const s=document.createElement('style');s.id='sp-style';s.textContent=`.sp-story h3{margin:12px 0 4px;font-size:16px}.sp-st-theme{margin:6px 0 12px}.sp-st-theme p,.sp-st-next p{margin:4px 0 0;line-height:1.5}.sp-st-theme small{color:#5a6f7a}.sp-st-next{background:#eef6f9;border-radius:12px;padding:10px 12px;margin:8px 0}.sp-preview-bar{position:sticky;top:0;z-index:30;margin:0;padding:8px 12px;background:#f5b335;color:#2a1a00;font:700 13px/1.3 system-ui,sans-serif;text-align:center}.sp-wo ol{margin:6px 0 4px;padding-left:20px;display:grid;gap:12px}.sp-wo li{display:grid;gap:3px}.sp-wo li span{font-size:14px}.sp-wo li small{font-size:12px;color:#5a7380}.sp-wo-clips{display:flex;flex-wrap:wrap;gap:6px}.sp-wo-clips details{flex:1 1 100%}.sp-wo-clips summary{display:inline-block;padding:5px 10px;border-radius:999px;border:1px solid #cbdde5;font-weight:800;font-size:12px;cursor:pointer}.sp-wo-clips video,.sp-wo-clips img{width:100%;border-radius:10px;margin-top:6px}.sp-wo-latest{padding:10px;border-radius:12px;background:#fff7e0;border:2px solid #f2b705}.sp-wo-latest>b{font-size:17px}.sp-wo-tag{justify-self:start;font-size:11px;font-weight:900;letter-spacing:.06em;padding:2px 8px;border-radius:999px;background:#f2b705;color:#3a2a00}.sp-wo-mine{margin:2px 0;padding:6px 9px;border-radius:9px;background:#eef6f0;color:#1b5b40;font-size:13px}.sp-wo-reply{justify-self:start;padding:7px 12px;border-radius:10px;border:1px solid #0d4566;background:#fff;color:#0d4566;font-weight:800;font-size:13px}.sp-tabs{position:sticky;top:0;z-index:5;display:grid;grid-template-columns:repeat(5,1fr);gap:3px;padding:6px;background:#eef6f8}.sp-tabs button{padding:9px 2px;border-radius:9px;border:1px solid #cbdde5;background:#fff;font-weight:800;font-size:11px}.sp-tabs button.active{background:#0d4566;color:#fff}.sp-events{display:grid;gap:6px}.sp-event,.sp-session-block{border:1px solid #d8e4ea;border-radius:12px;overflow:hidden;background:#fff}.sp-event>summary{display:grid;grid-template-columns:26px minmax(0,1fr) 72px 58px;gap:6px;align-items:center;padding:10px 8px;list-style:none}.sp-event>summary::-webkit-details-marker{display:none}.sp-main{min-width:0;display:grid}.sp-main b{font-size:14px;white-space:nowrap}.sp-main small{font-size:10px;color:#617783;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sp-event summary strong,.sp-event summary em{text-align:right}.sp-event summary em{font-size:11px;font-style:normal}.sp-detail{border-top:1px solid #e6eef2;padding:10px;display:grid;gap:6px}.sp-detail h4{margin:4px 0}.sp-step{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 8px;border-top:1px solid #edf2f4;padding:6px 0;font-size:12px}.sp-step em{grid-column:2;font-style:normal}.sp-splits,.sp-chip-row{display:flex;flex-wrap:wrap;gap:5px}.sp-splits span,.sp-chip-row span{font-size:11px;background:#f3f7f9;padding:5px 7px;border-radius:8px}.sp-outlook summary{font-weight:800;padding:6px 0}.sp-kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}.sp-kpis>div{border:1px solid #dce7eb;border-radius:10px;padding:8px;display:grid}.sp-kpis b{font-size:18px}.sp-kpis small,.sp-kpis span{font-size:11px}.sp-row,.sp-note{display:grid;grid-template-columns:1fr auto;gap:2px 8px;border-top:1px solid #e5edf1;padding:8px 0}.sp-row small,.sp-note span{grid-column:1/-1}.sp-session-picker{display:flex;gap:6px;overflow-x:auto;padding-bottom:8px;margin-bottom:6px}.sp-session-picker button{flex:0 0 auto;display:grid;gap:1px;text-align:center;padding:7px 11px;border-radius:10px;border:1px solid #cbdde5;background:#fff}.sp-session-picker button b{font-size:11px;white-space:nowrap}.sp-session-picker button small{font-size:9px;color:#617783}.sp-session-picker button.active{background:#0d4566;border-color:#0d4566}.sp-session-picker button.active b,.sp-session-picker button.active small{color:#fff}.sp-session-title{display:flex;justify-content:space-between;gap:10px;align-items:start}.sp-session-title h2{margin:0}.sp-session-title strong{font-size:21px}.sp-help{font-size:12px;background:#f4f8fa;border-radius:10px;padding:9px}.sp-session-block{margin-top:9px}.sp-session-block header{padding:8px 10px;background:#eef5f8}.sp-session-block header>div{display:flex;justify-content:space-between;gap:8px}.sp-session-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px;padding:9px;border-top:1px solid #e5edf1;align-items:center}.sp-item-main{display:grid;gap:2px;min-width:0}.sp-item-main>b{font-size:14px}.sp-item-main small{font-size:10px;color:#617783}.sp-item-main strong{font-size:11px;color:#0d4566}.sp-stroke-pill{justify-self:start;font-size:10px;font-weight:800;padding:4px 8px;border-radius:999px;border:1px solid #cbdde5;background:#f4f8fa;color:#0d4566}.sp-sent{color:#1b6b50!important}.sp-item-actions{display:flex;gap:4px}.sp-item-actions button{font-size:10px;padding:6px}.sp-finish{width:100%;margin-top:14px;padding:13px;font-size:15px;font-weight:900;background:#0d4566;color:white;border-radius:12px}.sp-finish-done{margin-top:14px;border:1px solid #a8d5c2;background:#effaf5;border-radius:12px;padding:11px;display:grid;gap:4px}.sp-finish-done em{font-size:11px}.sp-modal{position:fixed;inset:0;background:#0008;z-index:9999;display:grid;align-items:end;padding:10px}.sp-modal-card{background:white;border-radius:16px;padding:14px;max-height:88vh;overflow:auto}.sp-modal-card label{display:grid;gap:4px;margin:9px 0;font-weight:700;font-size:12px}.sp-modal-card textarea,.sp-modal-card select{width:100%;box-sizing:border-box;font:inherit;padding:9px}.sp-modal-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.sp-modal-actions button{padding:11px}.sp-modal-actions .primary{background:#0d4566;color:white}.sp-verdict-yes{color:#1b6b50}.sp-verdict-check{color:#a15a0a}.sp-account label{display:grid;gap:4px;margin:12px 0;font-weight:700;font-size:12px}.sp-account input{width:100%;box-sizing:border-box;font:inherit;padding:11px;border:1px solid #cbdde5;border-radius:10px}.sp-account-error{color:#b3261e;background:#fdecea;border-radius:10px;padding:9px;font-size:12px;margin-top:8px}.sp-account-link{width:100%;margin-top:10px;padding:10px;background:none;border:none;color:#0d4566;font-weight:700;text-decoration:underline;font-size:12px}.sp-join-roster{display:grid;gap:7px;margin-top:10px}.sp-join-pick{width:100%;text-align:left;padding:12px;border:1px solid #cbdde5;border-radius:10px;background:#fff;font-weight:700;font-size:14px}@media(max-width:430px){.sp-event>summary{grid-template-columns:22px minmax(0,1fr) 66px 52px;gap:4px}.sp-session-item{grid-template-columns:1fr}.sp-item-actions{justify-content:flex-end}}`;document.head.appendChild(s);}
  function fail(err){ROOT.innerHTML=`<section class="portal-card error"><p class="eyebrow">SECURE ACCESS</p><h1>We couldn't open your swimmer view.</h1><p>${esc(err?.message||err)}</p><p class="muted">Ask your coach for a fresh QR code.</p><button class="sp-finish" data-account-signin>Have a real swimmer account? Sign in instead</button></section>`;ROOT.querySelector('[data-account-signin]')?.addEventListener('click',()=>showAccountScreen({step:'email',inviteToken:'',email:'',error:''}));}
  // Real-account sign-in/accept screen (see the big comment above ACCOUNT_KEY for the full context). A
  // small hand-rolled state object + one render function, matching the rest of this file's style (no
  // framework) -- draw() above is untouched and still owns the actual portal view once a snapshot loads,
  // whichever path (device token or real account) produced it.
  let ACCOUNT_UI=null;
  function showAccountScreen(patch){ACCOUNT_UI={step:'email',inviteToken:'',joinCode:'',joinOrgName:'',joinRoster:[],email:'',error:'',busy:false,...ACCOUNT_UI,...patch};drawAccountScreen();}
  // 5 Oct 2026 -- "Sort the swimmer access reverse" (Andy). Everything above this comment (ACCOUNT_KEY
  // through startAccountInviteFlow) is the 4 Oct coach-INITIATED real-account flow, untouched. This adds
  // the reverse direction: a swimmer opens a coach-shared join link/QR (?join=<code>, short-term scope
  // per Andy's own words -- "we should still use QR or link to set up while trialing"), signs in with
  // their own email exactly as above, then picks themselves from that squad's roster (never types a new
  // name, so no duplicate athlete record is ever created) and submits a request. Nothing is granted
  // immediately -- supabase/20261005_swimmer_initiated_link_requests.sql's mclay_request_swimmer_link
  // only ever creates a PENDING row; a coach has to approve it (see engines/swimmer-invite-bn.js's new
  // review UI) before athletes.linked_user_id is ever set. Reuses sendAccountSignInCode/
  // verifyAccountSignInCode/accountRpc unchanged -- this is the same passwordless identity, just a
  // different thing done with it once signed in.
  async function loadJoinRoster(joinCode){
    showAccountScreen({step:'join-roster',joinCode,busy:true,error:''});
    try{
      const rows=await accountRpc('mclay_join_code_roster',{join_code:joinCode});
      const list=Array.isArray(rows)?rows:[];
      showAccountScreen({step:'join-roster',joinCode,busy:false,error:'',joinOrgName:list[0]?.organisation_name||'',joinRoster:list});
    }catch(err){showAccountScreen({step:'email',joinCode,busy:false,error:err?.message||String(err)});}
  }
  function drawAccountScreen(){
    const u=ACCOUNT_UI,busy=!!u.busy;
    const errHtml=u.error?`<p class="sp-account-error">${esc(u.error)}</p>`:'';
    let body='';
    if(u.step==='accepting'){
      body=`<p class="muted">Linking your account…</p>`;
    }else if(u.step==='code'){
      body=`<p class="muted">We sent a sign-in code to <b>${esc(u.email)}</b>.</p><label>Sign-in code<input type="text" inputmode="numeric" data-account-code placeholder="6-digit code"></label><button class="sp-finish" data-account-verify ${busy?'disabled':''}>${busy?'Verifying…':'Verify and continue'}</button><button class="sp-account-link" data-account-change-email>Use a different email</button>`;
    }else if(u.step==='manual-code'){
      body=`<p class="muted">Signed in as <b>${esc(u.email)}</b>. Enter the invite code your coach gave you to link your account.</p><label>Invite code<input type="text" data-account-token placeholder="Paste the code or link your coach sent"></label><button class="sp-finish" data-account-link-code ${busy?'disabled':''}>${busy?'Linking…':'Link my account'}</button><button class="sp-account-link" data-account-signout>Sign out</button>`;
    }else if(u.step==='join-roster'){
      const rows=u.joinRoster||[];
      body=`<p class="muted">Signed in as <b>${esc(u.email)}</b>. Pick yourself from ${esc(u.joinOrgName||'the squad')}'s roster to request access.</p>${rows.length?`<div class="sp-join-roster">${rows.map(r=>`<button class="sp-join-pick" data-join-pick="${esc(r.athlete_id)}">${esc(r.athlete_full_name)}</button>`).join('')}</div>`:'<p class="sp-account-error">No swimmers found on this roster yet — ask your coach.</p>'}<button class="sp-account-link" data-account-signout>Sign out</button>`;
    }else if(u.step==='join-pending'){
      body=`<p class="muted">Request sent. Your coach needs to approve it before your account is linked — open this same link again once they have.</p><button class="sp-account-link" data-account-signout>Sign out</button>`;
    }else{
      body=`<p class="muted">${u.inviteToken?'A coach has set up your real swimmer account access. Sign in with the email your coach invited.':u.joinCode?'Sign in with your email to request access to this squad — no password needed, we’ll email you a one-time code.':'Sign in with your email — no password needed, we’ll text/email you a one-time code.'}</p><label>Email address<input type="email" data-account-email value="${esc(u.email)}" placeholder="you@example.com"></label><button class="sp-finish" data-account-send ${busy?'disabled':''}>${busy?'Sending…':'Send sign-in code'}</button>`;
    }
    ROOT.innerHTML=`<section class="portal-card sp-account"><p class="eyebrow">MCLAY SWIMMING OS · SIGN IN</p><h1>Your swimmer account</h1>${errHtml}${body}</section>`;
    ROOT.querySelector('[data-account-send]')?.addEventListener('click',async()=>{
      const email=text(ROOT.querySelector('[data-account-email]')?.value||'');
      showAccountScreen({busy:true,error:''});
      try{await sendAccountSignInCode(email);showAccountScreen({step:'code',email,busy:false});}
      catch(err){showAccountScreen({busy:false,error:err?.message||String(err)});}
    });
    ROOT.querySelector('[data-account-verify]')?.addEventListener('click',async()=>{
      const code=text(ROOT.querySelector('[data-account-code]')?.value||'');
      showAccountScreen({busy:true,error:''});
      try{
        await verifyAccountSignInCode(u.email,code);
        if(u.inviteToken){
          showAccountScreen({step:'accepting',busy:true});
          await accountRpc('mclay_accept_swimmer_invite',{invite_token:u.inviteToken});
          SNAP=await accountRpc('mclay_swimmer_portal_snapshot',{});
          await mergeNewShared();await reloadActions();draw();liveTick();return;
        }
        if(u.joinCode){return loadJoinRoster(u.joinCode);}
        SNAP=await accountRpc('mclay_swimmer_portal_snapshot',{});
        await mergeNewShared();await reloadActions();draw();liveTick();
      }catch(err){showAccountScreen({step:'code',busy:false,error:err?.message||String(err)});}
    });
    ROOT.querySelector('[data-account-change-email]')?.addEventListener('click',()=>showAccountScreen({step:'email',error:''}));
    ROOT.querySelector('[data-account-link-code]')?.addEventListener('click',async()=>{
      const token=text(ROOT.querySelector('[data-account-token]')?.value||'');
      if(!token){showAccountScreen({error:'Enter the invite code your coach gave you.'});return;}
      showAccountScreen({busy:true,error:''});
      try{
        await accountRpc('mclay_accept_swimmer_invite',{invite_token:token});
        SNAP=await accountRpc('mclay_swimmer_portal_snapshot',{});
        await mergeNewShared();await reloadActions();draw();liveTick();
      }catch(err){showAccountScreen({busy:false,error:err?.message||String(err)});}
    });
    ROOT.querySelectorAll('[data-join-pick]').forEach(b=>b.onclick=async()=>{
      showAccountScreen({busy:true,error:''});
      try{
        await accountRpc('mclay_request_swimmer_link',{join_code:u.joinCode,target_athlete_id:b.dataset.joinPick});
        showAccountScreen({step:'join-pending',busy:false,error:''});
      }catch(err){showAccountScreen({step:'join-roster',busy:false,error:err?.message||String(err)});}
    });
    ROOT.querySelector('[data-account-signout]')?.addEventListener('click',()=>{clearAccountSession();showAccountScreen({step:'email',email:'',joinCode:'',inviteToken:'',error:''});});
  }
  // Entry point for a ?join=<code> link/QR (see the big comment above loadJoinRoster for the full
  // context). A device already signed in to a real account skips straight to the roster picker; a fresh
  // device is asked to sign in first, same as the coach-initiated flow above.
  async function startJoinRequestFlow(joinCode){
    const existing=loadAccountSession();
    if(existing?.access_token)return loadJoinRoster(joinCode);
    showAccountScreen({step:'email',joinCode,email:'',busy:false,error:''});
  }
  // Entry point for a ?swimmer_invite=<token> link (see the big comment above ACCOUNT_KEY). If this device
  // already holds a valid real-account session (e.g. the swimmer is already signed in and a coach sends a
  // SECOND invite -- a squad move, a re-link after a mistake), accept it immediately without making them
  // sign in again; a mismatched email (the invite is for a different address) fails cleanly and asks for the
  // right one instead of silently linking the wrong account.
  async function startAccountInviteFlow(inviteToken){
    const existing=loadAccountSession();
    if(existing?.access_token){
      showAccountScreen({step:'accepting',inviteToken,busy:true});
      try{
        await accountRpc('mclay_accept_swimmer_invite',{invite_token:inviteToken});
        SNAP=await accountRpc('mclay_swimmer_portal_snapshot',{});
        await mergeNewShared();await reloadActions();draw();liveTick();return;
      }catch(err){
        clearAccountSession();
        showAccountScreen({step:'email',inviteToken,email:'',busy:false,error:err?.message||String(err)});
        return;
      }
    }
    showAccountScreen({step:'email',inviteToken,email:'',busy:false,error:''});
  }
  /* 9 Dec 2026 (Andy: the swimmer page keeps itself current without his phone). Coach notes and clips shared with this
     swimmer since the page was last put together come straight from the cloud (whoever's phone made them), go to the
     top of "From your coaches", and each clip gets its own short-lived link (msos-swimmer-media checks it is theirs). */
  // 17 Dec 2026: plain words only -- race data, a transcript or a line to another swimmer never shows as a note
  function plainShared(x){const own=myNames().map(n=>n.toLowerCase()),raw=`${x.title||''} ${x.text||''}`;
    if(/^meetobs-/.test(String(x.id))||/[{}]|🎙|·\s*E\d+\s*·/u.test(raw))return null;
    const line=v=>String(v||'').split(/\n|•/).map(t=>t.trim()).filter(t=>{const m=t.match(/^([A-Z][A-Za-z-]+),\s/);return t&&!(m&&!own.includes(m[1].toLowerCase())&&!/^(Freestyle|Backstroke|Breaststroke|Butterfly|Today|Good|Great|Nice|Also)$/.test(m[1]));}).map(t=>/[.!?]$/.test(t)?t:`${t}.`).join(' ');
    const txt=line(x.text),media=!!x.has_media;return txt||media?{...x,title:line(x.title).replace(/\.$/,''),text:txt}:null;}
  async function mergeNewShared(){const p=SNAP?.payload;const fresh=(SNAP?.new_shared||[]).filter(x=>x&&x.id).map(plainShared).filter(Boolean);if(!p||!fresh.length)return;
    const have=new Map((p.sharedEvidence||[]).map(x=>[String(x.id),x]));const add=[];
    for(const x of fresh){const old=have.get(String(x.id));if(old){if(!old.text&&x.text)old.text=x.text;continue;}add.push({id:x.id,title:x.title||'',type:x.type==='text'?'note':x.type,text:x.text||'',created_at:x.created_at,url:null,_media:!!x.has_media});}
    if(!add.length)return;p.sharedEvidence=[...add,...(p.sharedEvidence||[])];
    const url=`${String(CFG.supabaseUrl||'').replace(/\/$/,'')}/functions/v1/msos-swimmer-media`,key=CFG.supabaseAnonKey||'';
    const bearer=DEVICE?key:(loadAccountSession()?.access_token||key);
    await Promise.all(add.filter(x=>x._media&&['video','photo','voice'].includes(x.type)).slice(0,6).map(async x=>{try{const r=await fetch(url,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${bearer}`,'Content-Type':'application/json'},body:JSON.stringify({device_token:DEVICE||null,capture_id:x.id})});const d=await r.json();if(d?.url)x.url=d.url;}catch{}}));}
  // 23 Dec 2026 (Andy: "I want to see their phone view on my phone ... a button on each swimmer show swimmer view"):
  // ?preview=1 draws this page from a payload the coach app built on the same device and left in sessionStorage.
  // Read only -- no sign-in, no server calls, nothing a tap here can save.
  let PREVIEW=false;
  function previewStart(){let x=null;try{x=JSON.parse(sessionStorage.getItem('msos_portal_preview')||'null')}catch{}
    if(!x?.payload){ROOT.innerHTML='<section class="portal-card error"><p class="eyebrow">SWIMMER VIEW</p><h1>Nothing to preview</h1><p>Open it again from the swimmer in MSOS.</p></section>';return;}
    PREVIEW=true;SNAP={payload:x.payload};AGREE={need:false,under13:false};DRY=[];draw.dryAsked=true;ACTIONS=[];draw();}
  async function start(){
    try{
      injectStyle();
      if(new URLSearchParams(location.search).get('preview')==='1')return previewStart();
      const params=new URLSearchParams(location.search),invite=params.get('invite'),swimmerInvite=params.get('swimmer_invite'),joinCode=params.get('join');
      DEVICE=localStorage.getItem(DEVICE_KEY)||'';
      {const pt=params.get('parent');if(pt){try{localStorage.setItem(PARENT_KEY,pt)}catch{}history.replaceState({},'',location.pathname);}
        const parentToken=pt||(!DEVICE&&!params.get('invite')?(()=>{try{return localStorage.getItem(PARENT_KEY)||''}catch{return''}})():'');
        if(parentToken){PARENT=true;PARENT_TOKEN=parentToken;TAB='progress';try{SNAP=parentSnap(await rpc('msos_parent_snapshot',{p_token:parentToken}));draw();}catch(err){if(/expired|turned off/i.test(String(err?.message||''))){try{localStorage.removeItem(PARENT_KEY)}catch{}}ROOT.innerHTML=`<section class="portal-card error"><p class="eyebrow">PARENT VIEW</p><h1>We couldn't open this page.</h1><p>${esc(err?.message||err)}</p><p class="muted">Ask the coach for a new parent link.</p></section>`;}return;}}
      if(swimmerInvite){history.replaceState({},'',location.pathname);return startAccountInviteFlow(swimmerInvite);}
      if(joinCode){history.replaceState({},'',location.pathname);return startJoinRequestFlow(joinCode);}
      if(invite){const claimed=await rpc('msos_claim_swimmer_invite',{p_invite_token:invite,p_device_label:[navigator.platform,navigator.userAgent].filter(Boolean).join(' · ').slice(0,120)});DEVICE=claimed?.device_token||'';if(!DEVICE)throw new Error('The QR code could not be claimed.');localStorage.setItem(DEVICE_KEY,DEVICE);if(claimed?.athlete_id)localStorage.setItem(ATHLETE_KEY,claimed.athlete_id);history.replaceState({},'',location.pathname);}
      if(!DEVICE&&loadAccountSession()?.access_token){
        try{SNAP=await accountRpc('mclay_swimmer_portal_snapshot',{});await mergeNewShared();await reloadActions();draw();liveTick();return;}
        catch(err){return showAccountScreen({step:'manual-code',email:loadAccountSession()?.email||'',error:err?.message||String(err)});}
      }
      if(!DEVICE)throw new Error('No swimmer access is set up on this phone yet.');
      SNAP=await rpc('msos_swimmer_portal_snapshot',{p_device_token:DEVICE});
      await mergeNewShared();await reloadActions();draw();liveTick();
    }catch(err){
      if(/invalid|revoked/i.test(String(err?.message||''))){localStorage.removeItem(DEVICE_KEY);localStorage.removeItem(ATHLETE_KEY);}
      fail(err);
    }
  }
  start();
})();
