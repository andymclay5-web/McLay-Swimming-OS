'use strict';
// TV link (15 Oct 2026). Andy: "build the full tv link ... TV board version of what I have on my phone board. Captures
// don't show unless specifically asked to ... Move from whole session to ind sets from phone, be able to put swimmer
// info in corner screen with board still showing. Like captures, modify and show straight away, all target times
// should show every time the set is shown but hidden on whole session showing."
//
// Owner of one thing: the frame a paired pool TV shows (tv.html). A TV pairs once with a 6-letter code
// (supabase/20261015_tv_screens.sql); after that the phone that controls it publishes a display-only frame built from
// the phone's own Board state, and the TV just draws it:
//  - the phone Board on WHOLE  -> the TV shows the whole session, no target times;
//  - the phone Board on a SET  -> the TV shows that set, with every present swimmer's target on every timed line
//                                 (group swimmers and modified swimmers, each beside their own work);
//  - live edits, Roll and modifications go out on the next check (about 1.5s); nothing else is sent;
//  - captures, links and swimmer cards only appear when the coach sends them (engines/tv-display.js owns that
//    overlay; this file only resolves it for the remote TV: a signed media link, or the swimmer's card facts).
// It never writes session, Roll, modifications or evidence. It reads the Board's own helpers (engines/board.js) and
// the Coordinator's prescriptions, so the TV shows exactly the same work and targets as the phone.
(function(g){
  const M=g.MSOS4,E=g.MSOSEngines;if(!M?.state)return;
  const L=M.tvLink={build:'v4-tv-link-20261019-shared-slot'};
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clock=s=>M.util?.clock?M.util.clock(Number(s)):String(s??'');
  const BUCKET='swimming-media',CHECK_MS=1500,HEARTBEAT_MS=10*60*1000;
  const B=()=>M.boardEngine;
  const signedIn=()=>!!M.store?.auth?.()?.access_token;
  const role=()=>{try{return M.access?.role?.()||'owner'}catch{return'owner'}};
  const isCoach=()=>role()!=='swimmer';
  const org=()=>M.state?.settings?.organisationId||'';
  const settings=()=>(M.state.settings=M.state.settings||{});
  const saveUi=()=>{try{M.storageEngine?.saveUi?.(M.state)}catch{try{M.store?.save?.(M.state)}catch{}}};

  // ---------- identity of this phone (which phone is driving the TV) ----------
  let memDevice='';
  function deviceId(){try{let v=localStorage.getItem('msos-tv-device');if(!v){v=`dev-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;localStorage.setItem('msos-tv-device',v);}return v;}catch{return memDevice||(memDevice=`dev-${Math.random().toString(36).slice(2)}`);}}
  function coachName(){if(role()==='owner')return'Head coach';const email=String(M.store?.auth?.()?.user?.email||'');const n=email.split('@')[0].replace(/[^a-z]/gi,'');return n?n[0].toUpperCase()+n.slice(1).toLowerCase():'Assistant coach';}
  L.deviceId=deviceId;

  // ---------- cloud calls ----------
  // 19 Nov 2026 (Andy, 5:22am: the TV kept last night's PM session while his Board was on this morning's AM): a request
  // that never answers (pool wifi / token refresh) held the publish loop forever, so no later change reached the TV.
  // Every TV call now gives up after RPC_MS; the loop carries on and the next tick sends the Board as it is now.
  const RPC_MS=Number(globalThis.MSOS_TV_RPC_MS)||12000;
  async function rpc(name,body){const f=M.cloud?.fetch||M.cloudSessionEngine?.fetch;if(!f)throw new Error('Cloud is not available on this phone.');
    const ctl=typeof AbortController==='function'?new AbortController():null;let t=0;
    try{return await Promise.race([f(`/rest/v1/rpc/${name}`,{method:'POST',body:JSON.stringify(body||{}),...(ctl?{signal:ctl.signal}:{})}),new Promise((_,no)=>{t=setTimeout(()=>{try{ctl?.abort();}catch{}no(new Error('The TV service did not answer — trying again'));},RPC_MS);})]);}
    finally{clearTimeout(t);}}
  L.rpc=rpc;

  // ---------- which TV this phone drives ----------
  // Which TV this phone drives is a fact about THIS phone, kept in this phone's own storage (like deviceId above).
  // 15 Oct 2026, first real use: it was kept in settings, which the app does not keep across a close/reopen, so after
  // Andy reopened MSOS his phone silently stopped driving the TV and the TV sat on the last thing it was sent.
  let memControl;
  function control(){if(memControl)return memControl;let v=null;try{v=JSON.parse(localStorage.getItem('msos-tv-control')||'null');}catch{}
    if(!v&&settings().tvControl?.screenId){v=settings().tvControl;try{localStorage.setItem('msos-tv-control',JSON.stringify(v));}catch{}}
    return v&&v.screenId?v:null;}
  function setControl(v){memControl=v&&v.screenId?{screenId:v.screenId,label:v.label||'Pool TV'}:null;try{if(memControl)localStorage.setItem('msos-tv-control',JSON.stringify(memControl));else localStorage.removeItem('msos-tv-control');}catch{}
    if(settings().tvControl){delete settings().tvControl;saveUi();}}
  let status={state:'idle',controller:'',error:''};
  L.status=()=>({...status,control:control()});
  function setStatus(next){status={...status,...next};try{M.tvDisplay?.paintControl?.()}catch{}}

  // ---------- frame building (projection of the phone Board) ----------
  function activeBlock(session){const id=M.state.settings?.boardBlockBySession?.[session.id];return(session.blocks||[]).find(b=>b.id===id)||(session.blocks||[]).find(b=>b.type==='main_set')||(session.blocks||[])[0]||null;}
  function boardMode(){return M.state.settings?.boardFocusMode===false?'whole':'set';}
  function present(){return B()?.present?.()||M.ui?.presentAthletes?.()||[];}
  function modified(){return B()?.modified?.()||[];}
  function targetText(r){const s=B()?.targetSummary?.(r)||'';const modeled=!!(r?.modeled||(r?.rows||[]).some(x=>x?.modeled));return modeled&&s?`≈ ${s}`:s;}
  function prescription(session,item,a){try{return E.Coordinator.prescription(session,item,a,M.state)||null}catch{return null}}
  // 23 Nov 2026 (Andy, photo of the pool TV: every swimmer under "100 IM @ 2:00" read "@ 2:00" -- "these times that are
  // repeating the send off ... there's no need"): a swimmer with no target and the set's own send-off gets nothing; a
  // send-off of their own still shows. A set where nobody has anything shows no swimmer row at all.
  function athleteTarget(session,item,a,actual){const p=prescription(session,item,a);const t=targetText(p?.target);if(t)return t;const it=actual||p?.item||item;const own=Number(it?.cycleSeconds),set=Number(item?.cycleSeconds);return own>0&&own!==set?`@ ${clock(own)}`:'';}
  const tick=()=>new Promise(r=>setTimeout(r,0));
  const SHORT={Freestyle:'Free',Backstroke:'Back',Breaststroke:'Breast',Butterfly:'Fly',IM:'IM'};
  async function setRow(session,item,ctx,withTargets){
    const b=B(),row={k:'set',id:item.id,work:text(b.workLabel(item)),cue:text(b.cueText(item))};
    const timed=!!b.timingIntent?.(item);
    const hashOne=/#\s*1\b/.test(String(item?.raw||item?.text||''));
    // 23 Nov 2026 (Andy at the pool: "it's not picking up their strokes for the number one ... we should be picking up
    // their strokes if we've got them for number one and showing that"): on a #1 set each swimmer shows their own stroke
    // (the Board's own choice: coach pick, recent, PB), with their target beside it when there is one.
    const strokeOf=a=>{if(!hashOne)return'';try{const st=b.displayStroke?.(session,item,a)||'';return st&&st!=='Auto'?SHORT[st]||st:''}catch{return''}};
    if(withTargets&&(timed||hashOne)&&ctx.group.length){const list=[];for(const a of ctx.group){const st=strokeOf(a),t=timed?athleteTarget(session,item,a):'',both=[st,t].filter(Boolean).join(' ');if(both)list.push({n:b.name(a,ctx.pool),t:both});}if(list.length)row.targets=list;await tick();}
    const groups=new Map();
    for(const a of ctx.mods){let actual=null;try{actual=(withTargets?prescription(session,item,a)?.item:null)||E.Modification.adaptItem(item,a,M.state,session);}catch{actual=item;}if(b.shownItem)actual=b.shownItem(item,actual);
      const changed=!E.Modification.samePrescription?.(item,actual),showTiming=!!b.timingIntent?.(actual);if(!changed&&!showTiming)continue;
      const key=b.modGroupKey?b.modGroupKey(actual):JSON.stringify([b.workLabel(actual),b.cueText(actual)]);
      if(!groups.has(key))groups.set(key,{work:text(b.workLabel(actual)),cue:text(b.cueText(actual)),people:[]});
      groups.get(key).people.push({n:b.name(a,ctx.mods),t:withTargets?[strokeOf(a),showTiming?athleteTarget(session,item,a,actual):''].filter(Boolean).join(' '):''});}
    if(groups.size)row.mods=[...groups.values()];
    return row;}
  async function nodeRows(session,node,ctx,withTargets){
    if(node?.kind==='set')return[await setRow(session,node,ctx,withTargets)];
    if(node?.kind==='group'){const rows=[];for(const x of node.items||[])rows.push(...await nodeRows(session,x,ctx,withTargets));const modR=[];for(const a of ctx.mods){try{const g=E.Modification.adaptGroup?.(node,a,M.state,session);if(g&&g.rounds!==Math.max(1,Number(node.rounds)||1))modR.push(`${B().name(a,ctx.mods)} ${g.rounds}`);}catch{}}
    return[{k:'rounds',label:`${Math.max(1,Number(node.rounds)||1)} ROUNDS${node.label?` · ${text(node.label)}`:''}${modR.length?` · ${modR.join(' · ')} rounds`:''}`,rows}];}
    const t=text(node?.text||node?.raw||(Number(node?.distance)>0?`${node.distance}m`:''));return t?[{k:'cue',text:t}]:[];}
  async function blockFrame(session,blk,ctx,withTargets,active){const rows=[];for(const n of blk.items||[])rows.push(...await nodeRows(session,n,ctx,withTargets));
    return{id:blk.id,code:B().blockCode(blk),title:text(blk.title||'Set'),distance:B().blockDistance(blk),active:!!active,rows};}
  function liveRows(session){try{return(B()?.liveTimesRows?.(session)||[]).map(r=>{const a=(M.state.athletes||[]).find(x=>x.id===r.athlete_id);const who=a?B().name(a,present()):'Swimmer';
    if(r.msosLiveKind==='t400')return{who,label:`400 ${text(r.pool_course||'')}`,time:clock(r.result_seconds)};return{who,label:[r.distance?`${r.distance}${r.stroke?' '+text(E.Evidence.stroke(r.stroke)):''}`:'',text(r.set_label||'')].filter(Boolean).join(' · '),time:`${clock(r.best)} best`};});}catch{return[]}}
  const signed=new Map();
  async function signedUrl(path){const hit=signed.get(path);if(hit&&hit.until>Date.now())return hit.url;const cfg=M.store?.config?.()||{};
    const r=await rpcFetch(`/storage/v1/object/sign/${BUCKET}/${String(path).split('/').map(encodeURIComponent).join('/')}`,{expiresIn:7200});const p=r?.signedURL||r?.signedUrl||'';if(!p)return'';
    const url=`${String(cfg.supabaseUrl||'').replace(/\/$/,'')}/storage/v1${p.startsWith('/')?p:`/${p}`}`;signed.set(path,{url,until:Date.now()+100*60*1000});return url;}
  async function rpcFetch(path,body){const f=M.cloud?.fetch||M.cloudSessionEngine?.fetch;let t=0;try{return await Promise.race([f(path,{method:'POST',body:JSON.stringify(body)}),new Promise((_,no)=>{t=setTimeout(()=>no(new Error('The TV service did not answer')),RPC_MS);})]);}finally{clearTimeout(t);}}
  async function overlayFrame(session,ctx){const o=M.tvDisplay?.current?.();if(!o)return null;const base={id:o.id,mode:o.mode==='full'?'full':'corner',label:text(o.label),ctl:o.ctl&&o.ctl.n?{n:o.ctl.n,cmd:String(o.ctl.cmd||'')}:null};
    if(o.url)return{...base,kind:M.tvDisplay.linkKind(o.url),url:o.url,youtube:M.tvDisplay.youtubeId(o.url)};
    if(o.swimmer){const SB=M.swimmerBrief,page=o.swimmer.page||'profile';return{...base,kind:'swimmer',page,html:SB?SB.html(SB.page(o.swimmer.id,page)):''};}
    const c=o.capture||{};const out={...base,kind:c.type==='note'||(!c.media_id&&!c.media_path)?'note':c.type,who:text(c.who),text:text(c.text)};
    if(out.kind!=='note'){const live=(M.state.captures||[]).find(x=>x.id===c.id);/* 12 Dec 2026: while the clip's upright TV copy is on its way, the TV waits for it instead of playing the big original (sideways on the TV) */const tvComing=out.kind==='video'&&!live?.tv_media_path&&(M.state.pending||[]).some(x=>x.table==='media'&&x.record?.capture_id===c.id&&x.record?.tv&&!x.record?.tv_failed);const path=tvComing?'':(live?.tv_media_path||live?.media_path||c.media_path);/* 8 Dec 2026: the TV plays the small upright copy; coaches and swimmers get the full-quality clip */if(path){try{out.url=await signedUrl(path);if(out.url&&live?.media_shrunk_from&&live?.media_uploaded_at)out.url+=`${out.url.includes('?')?'&':'?'}tv=${encodeURIComponent(live.media_uploaded_at)}`;/* 23 Nov 2026: the smaller copy replaces the full-size one at the same place; a new link makes the TV fetch it */}catch{}}if(!out.url)out.waiting=true;}
    return out;}
  // 14 Dec 2026 (Andy: "Can we add a tv setting to just display times for each set"). Times only: every set that has
  // a target keeps its work line and each swimmer's time (modified swimmers beside their own work); cue lines, coaching
  // words and sets with no times are left off -- on WHOLE as well as on a set. Set on the phone (Pool TV controls); the
  // session itself is untouched.
  const timesOnly=()=>!!M.state.settings?.tvTimesOnly;
  function timesOnlyRows(rows){const out=[];for(const r of rows||[]){if(r.k==='cue')continue;
      if(r.k==='rounds'){const inner=timesOnlyRows(r.rows);if(inner.length)out.push({...r,rows:inner});continue;}
      const mods=(r.mods||[]).map(m=>({work:m.work,people:(m.people||[]).filter(p=>p.t)})).filter(m=>m.people.length);
      if(!(r.targets||[]).length&&!mods.length)continue;out.push({k:r.k,id:r.id,work:r.work,...(r.targets?.length?{targets:r.targets}:{}),...(mods.length?{mods}:{})});}
    return out;}
  function timesOnlyFrame(frame){frame.timesOnly=true;frame.blocks=(frame.blocks||[]).map(b=>({...b,rows:timesOnlyRows(b.rows)})).filter(b=>b.rows.length||b.active&&frame.mode==='set');
    if(!frame.blocks.length||frame.mode==='set'&&!frame.blocks[0].rows.length){frame.empty=frame.mode==='set'?'No target times for this set':'No target times in this session yet';}}
  L.timesOnlyRows=timesOnlyRows;
  L.setTimesOnly=on=>{M.state.settings=M.state.settings||{};M.state.settings.tvTimesOnly=!!on;M.store?.save?.(M.state);try{publish({force:true});}catch{}return!!on;};
  async function buildFrame(){const session=M.currentSession?.();const frame={v:1,at:new Date().toISOString(),mode:boardMode()};
    if(!session){frame.tvv=TV_PAGE;frame.empty='No session selected on the coach\'s phone.';if(!slotSupported)frame.overlay=await overlayFrame(null,null);return frame;}
    frame.tvv=TV_PAGE;
    const pool=present(),mods=modified(),modIds=new Set(mods.map(a=>a.id)),ctx={pool,mods,group:pool.filter(a=>!modIds.has(a.id))};
    const id=session.identity||{},finished=session.finish,active=activeBlock(session);
    frame.session={title:text(id.title||`${id.dayPart||''} · ${(id.squads||[]).join(' + ')}`)||'Session',date:id.date||'',distance:Number(finished?.actualDistance)||B().sessionDistance(session),finished:!!finished,swimmers:pool.length};
    if(frame.mode==='set'&&active){frame.blocks=[await blockFrame(session,active,ctx,true,true)];frame.nav=(B().workBlocks?B().workBlocks(session):(session.blocks||[])).map(b=>({code:B().blockCode(b),active:b.id===active.id}));frame.live=liveRows(session);}
    else{frame.mode='whole';frame.blocks=[];for(const b of (B().workBlocks?B().workBlocks(session):(session.blocks||[])))frame.blocks.push(await blockFrame(session,b,ctx,timesOnly(),b.id===active?.id));}
    if(timesOnly())timesOnlyFrame(frame);
    if(!slotSupported)frame.overlay=await overlayFrame(session,ctx);
    return frame;}
  L.buildFrame=buildFrame;

  // Cheap fingerprint of everything the TV shows; rebuilt only when it changes.
  function evidenceRev(){const s=M.state||{},e=s._evidenceBridge||{};return[Number(e.contentRevision)||0,(s.resultsPbBoard||s.results_pb_board||[]).length,(s.trainingTestResults||[]).length,(s.coachResults||[]).length].join('|');}
  function signature(){const session=M.currentSession?.(),o=M.tvDisplay?.current?.()||null;let blocks='';try{blocks=session?JSON.stringify(session.blocks||[]):'';}catch{}
    const cap=o?.capture?.id?(M.state.captures||[]).find(c=>c.id===o.capture.id)?.tv_media_path||(M.state.captures||[]).find(c=>c.id===o.capture.id)?.media_path||'':'';
    return JSON.stringify([session?.id||'',session?.currentSource?.hash||'',blocks.length,hash(blocks),boardMode(),session?activeBlock(session)?.id:'',present().map(a=>a.id).sort(),modified().map(a=>a.id).sort(),
      (M.state.adaptationOverrides||[]).filter(r=>r?.sessionId===session?.id).map(r=>[r.id,r.active,r.updatedAt||'',JSON.stringify(r.patch||{})]),
      (M.state.adaptationProfiles||M.state.adaptations||[]).length,slotSupported?'':o?.id||'',slotSupported?'':o?.mode||'',slotSupported?'':o?.swimmer?.page||'',(M.state.captures||[]).length,cap,evidenceRev(),(M.state.timedSets||[]).filter(x=>x.session_id===session?.id).length,!!session?.finish,timesOnly()]);}
  function hash(s){let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return h;}
  L.signature=signature;

  // ---------- publishing ----------
  let lastSig='',lastSent=0,busy=false,timer=0,take=false,lastFrame=null;
  // The TV page checks this and reloads itself when the phone expects a newer TV page (TVs cache pages hard).
  const TV_PAGE='20261214t';
  async function publish({force=false}={}){const c=control();if(!c?.screenId||!isCoach()||!signedIn()||busy)return null;if(status.state==='taken'&&!take)return null;
    const sig=signature();if(!force&&sig===lastSig&&Date.now()-lastSent<HEARTBEAT_MS)return null;
    busy=true;try{const frame=await buildFrame();
      const r=await rpc('msos_tv_publish',{p_screen:c.screenId,p_device:deviceId(),p_name:coachName(),p_frame:frame,p_take:take});
      if(r?.ok===false){setStatus({state:'taken',controller:r.controller||'another phone',error:''});return r;}
      take=false;lastSig=sig;lastSent=Date.now();lastFrame=frame;nudge(c.screenId);setStatus({state:'live',controller:'',error:'',rev:r?.rev});return r;}
    catch(e){setStatus({state:'error',error:String(e?.message||e)});return null;}
    finally{busy=false;}}
  L.publish=publish;
  // 19 Oct 2026: tell the TV to look now (engines/live-sync.js; no data in it) -- the TV fetches the new frame at once.
  function nudge(id){try{M.liveSync?.nudgeTv?.(id)?.catch?.(()=>{});}catch{}}
  // Every 20s the driving phone checks it still has the TV (another coach may have taken over), so its TV button is honest.
  let lastCheck=0;
  L.check=async()=>{const c=control();if(!c?.screenId||!signedIn()||status.state==='taken')return status;lastCheck=Date.now();
    try{if(!org())return status;const list=await L.list(),s=list.find(x=>x.id===c.screenId);if(!s){setStatus({state:'error',error:'This TV is no longer connected'});return status;}if(s.controller_device&&s.controller_device!==deviceId())setStatus({state:'taken',controller:s.controller_name||'another phone'});}catch{}
    return status;};
  // The loop also keeps the Board's 📺 button drawn (cheap, idempotent) so it can't go missing after a reopen.
  function loop(){clearTimeout(timer);timer=setTimeout(async()=>{try{M.tvDisplay?.paintControl?.();}catch{}try{await publish();if(Date.now()-lastCheck>20000)await L.check();}catch{}try{if(!slotChecked)await probeSlot();await slotTick();}catch{}loop();},CHECK_MS);}
  L.takeControl=async(screen)=>{setControl({screenId:screen.id,label:text(screen.label)||'Pool TV'});take=true;lastSig='';setStatus({state:'connecting',controller:'',error:''});return publish({force:true});};
  L.stopControl=()=>{setControl(null);lastSig='';setStatus({state:'idle',controller:'',error:''});};

  // ---------- pairing & list ----------
  // 19 Oct 2026 (Andy: "add a bigger screen as the second screen ... not that clear on how that works"): a TV added while
  // another is already connected shows the SAME as that one (it follows it); this phone keeps driving the first. Each TV
  // keeps its own look (light/dark, text size). "Own Board" in the list makes it independent again.
  L.pair=async(code,label)=>{if(!signedIn())throw new Error('Sign in on this phone first.');if(!org())throw new Error('This phone is not joined to the club yet.');
    let before=[];try{before=await L.list();}catch{}
    const r=await rpc('msos_tv_pair',{p_org:org(),p_code:text(code),p_label:text(label)||(before.length?`TV ${before.length+1}`:'Pool TV')});
    const lead=control()?.screenId&&before.some(s=>s.id===control().screenId)?control().screenId:(before.find(s=>!s.follows)||before[0])?.id;
    if(lead){try{await L.setScreen(r.id,{follows:lead});}catch{}r.follows=lead;return r;}
    await L.takeControl({id:r.id,label:r.label});return r;};
  // name / follow / look of one TV (supabase/20261019_tv_screens_display_hold.sql msos_tv_set); the TV picks it up at once
  L.setScreen=async(id,patch)=>{const r=await rpc('msos_tv_set',{p_screen:id,p_patch:patch||{}});screensAt=0;nudge(r?.follows||id);nudge(id);return r;};
  L.list=async()=>{if(!signedIn()||!org())return[];const r=await rpc('msos_tv_list',{p_org:org()});return Array.isArray(r)?r:[];};
  L.revoke=async(id)=>{await rpc('msos_tv_revoke',{p_screen:id});if(control()?.screenId===id)L.stopControl();};
  L.tvUrl=()=>{try{return new URL('tv.html',location.href.split('#')[0].split('?')[0]).href;}catch{return'tv.html';}};

  // ---------- the "Pool TV" part of the TV controls (engines/tv-display.js opens the modal) ----------
  function ago(iso){const ms=Date.now()-Date.parse(iso||'');if(!Number.isFinite(ms))return'never';if(ms<60000)return'on now';const m=Math.round(ms/60000);return m<60?`${m} min ago`:`${Math.round(m/60)} h ago`;}
  L.fillPanel=async(el,reopen)=>{if(!el)return;const url=L.tvUrl();
    const pairForm=`<div class="tv-pair"><p class="muted">On the TV, open <b>${esc(url.replace(/^https?:\/\//,''))}</b>. It shows a 6-letter code — type it here.</p><div class="tv-pair-row"><input data-tv-code maxlength="8" autocapitalize="characters" placeholder="CODE"><input data-tv-label placeholder="Name (e.g. Pool TV)"><button type="button" data-tv-pair>Connect</button></div><small data-tv-pair-status></small></div>`;
    if(!signedIn()){el.innerHTML=`<section class="tv-link-panel"><h3>Pool TV</h3><p class="muted">Sign in on this phone to connect a TV.</p></section>`;return;}
    el.innerHTML=`<section class="tv-link-panel"><h3>Pool TV</h3><p class="muted">Loading TVs…</p></section>`;
    let list=[];try{list=await L.list();}catch(e){el.innerHTML=`<section class="tv-link-panel"><h3>Pool TV</h3><p class="muted">Couldn't reach the TV service: ${esc(e.message)}</p>${pairForm}</section>`;bindPair(el,reopen);return;}
    const mine=control()?.screenId,st=status,byId=new Map(list.map(s=>[s.id,s]));
    const rows=list.map(s=>{const isMine=s.id===mine,lead=s.follows&&byId.get(s.follows),other=!isMine&&!lead&&s.controller_device&&s.controller_device!==deviceId()?s.controller_name:'',d=s.display||{},dark=d.theme==='deep'||d.theme==='dark',size=Number(d.size)||0;/* 7 Dec 2026: white with black writing by default; Deep Water is the dark choice */
      const drive=lead?'':isMine&&st.state!=='taken'?`<button type="button" data-tv-stop>Stop</button>`:`<button type="button" data-tv-take="${esc(s.id)}" data-tv-take-label="${esc(s.label||'')}">${other||st.state==='taken'?'Take over the TV':'Drive from this phone'}</button>`;
      const shows=list.length>1?`<label class="tv-shows">Shows <select data-tv-follow="${esc(s.id)}"><option value="">its own Board</option>${list.filter(x=>x.id!==s.id&&!x.follows).map(x=>`<option value="${esc(x.id)}" ${s.follows===x.id?'selected':''}>same as ${esc(x.label||'Pool TV')}</option>`).join('')}</select></label>`:'';
      return`<div class="tv-screen-row ${isMine?'mine':''}"><span><b>${esc(s.label||'Pool TV')}</b><small>${esc(ago(s.last_seen_at))}${lead?` · shows the same as ${esc(lead.label||'Pool TV')}`:isMine?(st.state==='taken'?` · ${esc(st.controller)} has it`:st.state==='error'?` · ${esc(st.error)}`:' · this phone drives it'):other?` · ${esc(other)} drives it`:''}</small></span><span class="tv-cap-acts">${drive}<button type="button" class="danger" data-tv-revoke="${esc(s.id)}">Disconnect</button></span>
        <div class="tv-look"><button type="button" data-tv-theme="${esc(s.id)}" data-v="${dark?'light':'deep'}" title="Change the TV's look">${dark?'◑ Dark (Deep Water)':'◐ White, black writing'}</button><span class="tv-size"><button type="button" data-tv-size="${esc(s.id)}" data-v="${size-1}" ${size<=-2?'disabled':''} aria-label="Smaller text">A−</button><small>Text ${size>0?'+'+size:size}</small><button type="button" data-tv-size="${esc(s.id)}" data-v="${size+1}" ${size>=3?'disabled':''} aria-label="Bigger text">A+</button></span>${shows}</div></div>`;}).join('');
    const takenLine=st.state==='taken'&&mine?`<div class="check-card warn"><b>${esc(st.controller||'Another coach')}</b> is driving the TV. <button type="button" data-tv-take="${esc(mine)}" data-tv-take-label="">Take over the whole screen</button></div>`:'';
    const timesRow=list.length?`<label class="tv-times-only"><input type="checkbox" data-tv-times-only ${timesOnly()?'checked':''}> <b>Times only</b> <small>each set with every swimmer's time — no cues, no sets without times</small></label>`:'';
    el.innerHTML=`<section class="tv-link-panel"><h3>Pool TV</h3>${takenLine}${rows||''}${timesRow}<p class="muted">The TV follows your Board: <b>WHOLE</b> turns through the blocks one at a time; a <b>set</b> shows that block with every swimmer's target, modified swimmers on the right. The writing is as big as each screen allows — use <b>A−/A+</b> if it's too big or small from the far end.</p>${list.length?`<details><summary>Add another TV (a second screen)</summary><p class="muted">On the second TV open the same address. It shows a code — type it here. It will show the same as ${esc((list.find(x=>!x.follows)||list[0]).label||'Pool TV')}; change that with <b>Shows</b> above.</p>${pairForm}</details>`:pairForm}</section>`;
    bindPair(el,reopen);
    el.querySelectorAll('[data-tv-take]').forEach(b=>b.onclick=async()=>{b.disabled=true;await L.takeControl({id:b.dataset.tvTake,label:b.dataset.tvTakeLabel});M.toast?.('This phone is driving the TV');reopen?.();});
    el.querySelector('[data-tv-stop]')?.addEventListener('click',()=>{L.stopControl();M.toast?.('This phone stopped driving the TV');reopen?.();});
    const look=async(id,patch,btn)=>{if(btn)btn.disabled=true;try{await L.setScreen(id,patch);}catch(e){M.toast?.(e.message);}L.fillPanel(el,reopen);};
    el.querySelectorAll('[data-tv-theme]').forEach(b=>b.onclick=()=>look(b.dataset.tvTheme,{theme:b.dataset.v},b));
    el.querySelectorAll('[data-tv-size]').forEach(b=>b.onclick=()=>look(b.dataset.tvSize,{size:Number(b.dataset.v)},b));
    el.querySelector('[data-tv-times-only]')?.addEventListener('change',e=>{L.setTimesOnly(e.currentTarget.checked);M.toast?.(e.currentTarget.checked?'TV: times only':'TV: full sets');});
    el.querySelectorAll('[data-tv-follow]').forEach(x=>x.onchange=()=>look(x.dataset.tvFollow,{follows:x.value}));
    el.querySelectorAll('[data-tv-revoke]').forEach(b=>b.onclick=async()=>{if(!confirm('Disconnect this TV? It will show a new code until it is connected again.'))return;try{await L.revoke(b.dataset.tvRevoke);M.toast?.('TV disconnected');}catch(e){M.toast?.(e.message);}reopen?.();});};
  function bindPair(el,reopen){const btn=el.querySelector('[data-tv-pair]');if(!btn)return;btn.onclick=async()=>{const out=el.querySelector('[data-tv-pair-status]');btn.disabled=true;out.textContent='Connecting…';
    try{btn._r=await L.pair(el.querySelector('[data-tv-code]').value,el.querySelector('[data-tv-label]').value);const r=btn._r;out.textContent=r?.follows?'Connected — it shows the same as your other TV.':'Connected — the TV now shows your Board.';M.toast?.('TV connected');reopen?.();}catch(e){out.textContent=e.message;btn.disabled=false;}};}

  // Andy, 15 Oct 2026: "If I need to use my phone the video or display I'm showing should close and the tv board should
  // stay where it was". Leaving MSOS (another app, lock screen) takes whatever is on top of the Board off the TV; the
  // Board itself stays exactly as it was. The phone may be suspended a moment later, so this send is a keepalive one
  // built from the last frame (no new target work) and it does not wait for anything.
  // 19 Oct 2026 (Andy: it must "stay up to 15 minutes" when he leaves the app; after 3 minutes untouched another coach's
  // capture can go up): with the shared slot, leaving the app no longer takes anything down -- the TV holds it.
  function leaving(){if(slotSupported)return;const c=control();if(!c?.screenId||!lastFrame?.overlay||!signedIn()||status.state==='taken')return;
    try{M.tvDisplay?.clear?.();}catch{}
    const frame={...lastFrame,overlay:null,at:new Date().toISOString()};lastFrame=frame;
    const raw=M.cloud?.rawFetch||M.cloud?.fetch;if(!raw)return;
    try{const p=raw('/rest/v1/rpc/msos_tv_publish',{method:'POST',keepalive:true,body:JSON.stringify({p_screen:c.screenId,p_device:deviceId(),p_name:coachName(),p_frame:frame,p_take:false})});
      Promise.resolve(p).then(()=>{lastSig=signature();lastSent=Date.now();}).catch(()=>{});}catch{}}
  L.leaving=leaving;
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')leaving();});
  addEventListener('pagehide',leaving);
  // ---------- the shared "on top of the Board" slot (19 Oct 2026) ----------
  // Andy: "other coaches need to be able to ... display that capture ... some sort of priority or rank ... someone else
  // is on, so you have to wait for them to go off ... any coach has a capture of any swimmer, they get a chance to talk
  // about it." Decided: the next coach waiting goes up AUTOMATICALLY; anything left 3 MINUTES untouched comes off.
  // Every coach's phone (not only the one driving the Board) sends what IT wants on top -- a clip, a swimmer page, a
  // video -- to the TV's shared slot (supabase/20261019_tv_shared_slot.sql). Slot free: up straight away. Someone else
  // showing: this phone waits in line and goes up automatically. The owner (head coach) always goes straight up.
  // Each change of page/clip/size counts as the coach still using it. Until the database has the slot, the old way
  // (the overlay inside the Board frame from the driving phone) keeps working.
  let slotSupported=false,slotChecked=false,screens=[],screensAt=0,slotSig='',slotState={state:'idle'},slotBusy=false,slotPolledAt=0;
  L.slot=()=>({...slotState,supported:slotSupported});
  function chosenScreen(){const c=control();if(c?.screenId)return c.screenId;try{const v=localStorage.getItem('msos-tv-screen');if(v&&screens.some(s=>s.id===v))return v;}catch{}return screens[0]?.id||'';}
  L.chooseScreen=id=>{try{localStorage.setItem('msos-tv-screen',id);}catch{}};
  async function refreshScreens(force=false){if(!signedIn()||!org())return screens;if(!force&&Date.now()-screensAt<60000)return screens;screensAt=Date.now();try{screens=await L.list();}catch{}return screens;}
  async function probeSlot(){if(slotChecked||!signedIn()||!org())return slotSupported;await refreshScreens();const id=chosenScreen();if(!id)return slotSupported;slotChecked=true;
    try{await rpc('msos_tv_slot_state',{p_screen:id});slotSupported=true;}catch(e){slotSupported=false;if(!/function|schema cache|not find|404/i.test(String(e?.message||'')))slotChecked=false;}return slotSupported;}
  function mySig(){const o=M.tvDisplay?.current?.();if(!o)return'';const live=o.capture?.id?(M.state.captures||[]).find(c=>c.id===o.capture.id):null,cap=live?`${live.tv_media_path||live.media_path||''}|${live.media_uploaded_at||''}`:'';return JSON.stringify([o.id,o.mode,o.swimmer?.page||'',o.url||'',cap,o.ctl?.n||0]);}
  function setSlot(next,toast){slotState={...slotState,...next};if(toast)M.toast?.(toast);try{M.tvDisplay?.paintControl?.();M.tvDisplay?.refreshScreens?.();}catch{}}
  async function slotTick(){if(!slotSupported||slotBusy||!isCoach()||!signedIn())return;const id=chosenScreen();if(!id)return;const sig=mySig();
    slotBusy=true;try{
      if(sig&&sig!==slotSig){const o=await overlayFrame(M.currentSession?.(),null);const r=await rpc('msos_tv_slot_put',{p_screen:id,p_name:coachName(),p_overlay:o});slotSig=sig;nudge(id);
        if(r?.status==='queued')setSlot({state:'queued',position:r.position,by:r.showing_by||''},`${r.showing_by||'Another coach'} is showing something — yours goes up ${Number(r.open_in)>0?`within ${Math.ceil(r.open_in/60)} min`:'next'}${r.position>1?` (#${r.position} in line)`:''}.`);
        else setSlot({state:'showing',by:''},r?.replaced?`On the TV (replaced ${r.replaced}'s)`:'');}
      else if(!sig&&slotSig){slotSig='';await rpc('msos_tv_slot_clear',{p_screen:id});nudge(id);setSlot({state:'idle',position:0});}
      if((slotState.state!=='idle'||Date.now()-slotPolledAt>15000)&&Date.now()-slotPolledAt>2500){slotPolledAt=Date.now();const st=await rpc('msos_tv_slot_state',{p_screen:id});
        const queue=(st?.queue||[]).map(q=>q.name).filter(Boolean),meQueued=(st?.queue||[]).some(q=>q.id===M.tvDisplay?.current?.()?.id);
        setSlot({onTv:st?.showing?{mine:!!st.mine,by:st.by_name||'',id:st.overlay_id||'',canTake:!!(st.mine||st.owner)}:null,showingBy:st?.showing?(st.mine?'':st.by_name||'another coach'):'',waiting:queue,left:st?.touched_at?Math.max(0,(Number(st.hold_s)||180)-Math.round((Date.now()-Date.parse(st.touched_at))/1000)):null,open:st?.touched_at?Math.max(0,(Number(st.open_s)||180)-Math.round((Date.now()-Date.parse(st.touched_at))/1000)):null});
        if(slotState.state==='showing'&&!st?.mine&&sig){slotSig='';try{M.tvDisplay?.clear?.();}catch{}setSlot({state:'idle'},st?.showing?`${st.by_name||'Another coach'} is on the TV now`:'Taken off the TV (not used for 15 minutes)');}
        else if(slotState.state==='queued'&&st?.mine){setSlot({state:'showing',position:0},"You're on the TV now");}
        else if(slotState.state==='queued'&&!meQueued&&!st?.mine&&sig){slotSig='';try{M.tvDisplay?.clear?.();}catch{}setSlot({state:'idle'});}}
    }catch(e){setSlot({error:String(e?.message||e)});}finally{slotBusy=false;}}
  L.slotTick=slotTick;
  // 7 Nov 2026 (Andy: "Now I've left the page it has reset on phone ... the videos playing over and over still but I can't
  // control anything"): the phone had lost what it put up, so it had nothing to take down while the TV held it for 15 min.
  // Whatever the TV is showing can now always be taken off from the TV panel -- yours, or anyone's if you're the owner.
  async function takeOff(){const id=chosenScreen();if(!id)throw new Error('No TV connected');try{M.tvDisplay?.clear?.();}catch{}
    if(slotSupported){await rpc('msos_tv_slot_clear',{p_screen:id});slotSig='';nudge(id);slotPolledAt=0;}
    setSlot({state:'idle',position:0,onTv:null});}
  L.takeOff=takeOff;
  L.screens=()=>screens;L.refreshScreens=refreshScreens;
  function boot(){if(control()?.screenId)setStatus({state:'connecting'});loop();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(globalThis);
