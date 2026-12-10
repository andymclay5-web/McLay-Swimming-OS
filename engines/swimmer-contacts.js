'use strict';
// Swimmer contacts (10 Dec 2026). Andy: "If we input swimmer contact details emails etc can I email them directly via my
// Gmail? And have a button to call their parents ... if emergency ... just on their profile somewhere." Chosen: contacts
// come in from a spreadsheet; the head coach sees everything; assistant coaches get the emergency call details only.
//
// One owner for contact details, kept apart from coaching state on purpose (never in M.state, so never in the TV/live
// broadcast, cloud session sync or any swimmer/parent payload):
//  - cloud: public.athlete_contacts (head coach only by RLS) and mclay_emergency_contacts() (any coach: names and
//    phones only) -- supabase/20261210_swimmer_contacts.sql;
//  - phone: this device's own copy in localStorage 'msos_contacts_v1', so Call works poolside with no signal.
// Email opens the phone's mail app (Gmail when it is the default) with the address filled in -- MSOS sends nothing.
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const X=M.swimmerContacts={build:'v4-swimmer-contacts-20261210'};
  const KEY='msos_contacts_v1';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const cfg=()=>M.store?.config?.()||g.MCLAY_CONFIG||{},auth=()=>M.store?.auth?.()||{};
  const org=()=>M.cloud?.org?.()||M.state?.settings?.organisationId||'';
  const role=()=>{try{return M.access?.role?.()||'owner'}catch{return'owner'}};
  const isOwner=()=>role()==='owner';
  const FIELDS=['swimmer_email','swimmer_phone','parent1_name','parent1_phone','parent1_email','parent2_name','parent2_phone','parent2_email'];
  const CALL_FIELDS=['swimmer_phone','parent1_name','parent1_phone','parent2_name','parent2_phone'];

  // ---------- local copy ----------
  function readLocal(){try{const v=JSON.parse(localStorage.getItem(KEY)||'null');return v&&typeof v==='object'?v:{rows:{},pending:{}}}catch{return{rows:{},pending:{}}}}
  function writeLocal(v){try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}}
  let local=readLocal();local.rows=local.rows||{};local.pending=local.pending||{};
  // An assistant's phone keeps call details only, even if it once held more (e.g. signed in as the owner before).
  function visible(row){if(!row)return null;if(isOwner())return row;const out={};for(const k of CALL_FIELDS)if(row[k])out[k]=row[k];return out;}
  X.get=id=>visible(local.rows[String(id)]||null);
  X.count=()=>Object.values(local.rows).filter(r=>FIELDS.some(k=>text(r?.[k]))).length;

  // ---------- cloud ----------
  async function rest(path,{method='GET',body,prefer}={}){const c=cfg(),t=auth().access_token;if(!c.supabaseUrl||!c.supabaseAnonKey)throw new Error('Cloud is not set up on this phone.');if(!t)throw new Error('Sign in (Coaches & devices) to save contacts to the cloud.');
    const res=await fetch(`${String(c.supabaseUrl).replace(/\/$/,'')}/rest/v1/${path}`,{method,headers:{apikey:c.supabaseAnonKey,Authorization:`Bearer ${t}`,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},body:body?JSON.stringify(body):undefined});
    const raw=await res.text();let data=null;try{data=raw?JSON.parse(raw):null}catch{data=raw}if(!res.ok)throw new Error(data?.message||data?.hint||`Cloud said no (${res.status})`);return data;}
  async function pushPending(){const o=org(),ids=Object.keys(local.pending||{});if(!o||!ids.length||!isOwner())return 0;
    const rows=ids.map(id=>({athlete_id:id,organisation_id:o,...Object.fromEntries(FIELDS.map(k=>[k,text(local.rows[id]?.[k])||null])),source:local.rows[id]?.source||'import',updated_at:new Date().toISOString()}));
    await rest('athlete_contacts?on_conflict=athlete_id',{method:'POST',body:rows,prefer:'resolution=merge-duplicates,return=minimal'});
    for(const id of ids)delete local.pending[id];writeLocal(local);return rows.length;}
  let refreshing=null;
  X.refresh=()=>{if(refreshing)return refreshing;refreshing=(async()=>{const o=org();if(!o||!auth().access_token)return false;
    try{await pushPending();}catch{}
    const rows=isOwner()?await rest(`athlete_contacts?organisation_id=eq.${encodeURIComponent(o)}&select=*`):await rest('rpc/mclay_emergency_contacts',{method:'POST',body:{target_org:o}});
    const next={};for(const r of rows||[]){const id=String(r.athlete_id||'');if(!id)continue;next[id]=local.pending[id]?local.rows[id]:Object.fromEntries((isOwner()?FIELDS:CALL_FIELDS).map(k=>[k,text(r[k])]).filter(([,v])=>v));}
    for(const id of Object.keys(local.pending))if(!next[id])next[id]=local.rows[id];
    local.rows=next;local.at=new Date().toISOString();local.org=o;writeLocal(local);return true;})().catch(()=>false).finally(()=>{refreshing=null;});return refreshing;};

  // ---------- links ----------
  const telHref=p=>`tel:${String(p||'').replace(/[^\d+]/g,'')}`;
  const validEmail=e=>/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(text(e));
  const mailHref=(to,{bcc=[],subject=''}={})=>{const q=[];if(bcc.length)q.push(`bcc=${encodeURIComponent(bcc.join(','))}`);if(subject)q.push(`subject=${encodeURIComponent(subject)}`);return`mailto:${(to||[]).map(encodeURIComponent).join(',')}${q.length?`?${q.join('&')}`:''}`;};
  X.squadEmails=(squad,who='parents')=>{const want=text(squad).toLowerCase();const out=new Set();for(const a of M.state?.athletes||[]){if(a.active===false)continue;if(want&&!text(a.squad).toLowerCase().split(/[,/]+/).map(x=>x.trim()).includes(want))continue;const r=local.rows[String(a.id)];if(!r)continue;const list=who==='swimmers'?[r.swimmer_email]:who==='both'?[r.swimmer_email,r.parent1_email,r.parent2_email]:[r.parent1_email,r.parent2_email];for(const e of list)if(validEmail(e))out.add(text(e).toLowerCase());}return[...out];};
  X.squadEmailHref=(squad,who='parents',subject='')=>mailHref([],{bcc:X.squadEmails(squad,who),subject});

  // ---------- profile card ----------
  const firstName=n=>text(n).split(' ')[0]||'';
  X.profileHtml=a=>{if(!a||role()==='swimmer')return'';const r=X.get(a.id)||{},owner=isOwner(),calls=[],mails=[];
    if(r.parent1_phone)calls.push(`<a class="sc-call" href="${esc(telHref(r.parent1_phone))}">Call ${esc(r.parent1_name?firstName(r.parent1_name):'parent')}<small>${esc(r.parent1_phone)}</small></a>`);
    if(r.parent2_phone)calls.push(`<a class="sc-call" href="${esc(telHref(r.parent2_phone))}">Call ${esc(r.parent2_name?firstName(r.parent2_name):'parent 2')}<small>${esc(r.parent2_phone)}</small></a>`);
    if(r.swimmer_phone)calls.push(`<a class="sc-call sc-call-quiet" href="${esc(telHref(r.swimmer_phone))}">Call ${esc(firstName(a.full_name)||'swimmer')}<small>${esc(r.swimmer_phone)}</small></a>`);
    if(owner){const pe=[r.parent1_email,r.parent2_email].filter(validEmail);if(pe.length)mails.push(`<a class="sc-mail" href="${esc(mailHref(pe,{subject:`${firstName(a.full_name)}'s swimming`}))}">Email parents</a>`);if(validEmail(r.swimmer_email))mails.push(`<a class="sc-mail" href="${esc(mailHref([r.swimmer_email]))}">Email ${esc(firstName(a.full_name)||'swimmer')}</a>`);}
    const who=[r.parent1_name,r.parent2_name].filter(Boolean).map(text).join(' · ');
    if(!calls.length&&!mails.length)return`<section class="page-card sc-card"><div class="eyebrow">CONTACTS</div><p class="muted">${owner?'No contacts for this swimmer yet. Coach Hub › Contacts imports them from your club spreadsheet.':'No emergency contacts on this phone yet.'}</p></section>`;
    return`<section class="page-card sc-card"><div class="eyebrow">CONTACTS${who?` · ${esc(who)}`:''}</div>${calls.length?`<div class="sc-row">${calls.join('')}</div>`:''}${mails.length?`<div class="sc-row">${mails.join('')}</div>`:''}</section>`;};
  X.fillProfile=(slot,a)=>{if(!slot)return;slot.innerHTML=X.profileHtml(a);ensureStyle();const stale=!local.at||Date.now()-Date.parse(local.at)>10*60*1000;if(stale)X.refresh().then(ok=>{if(ok&&slot.isConnected)slot.innerHTML=X.profileHtml(a);});};
  function ensureStyle(){if(document.getElementById('sc-style'))return;const st=document.createElement('style');st.id='sc-style';st.textContent=`.sc-card{display:grid;gap:8px}.sc-row{display:flex;flex-wrap:wrap;gap:8px}
.sc-call,.sc-mail{display:inline-flex;flex-direction:column;justify-content:center;min-height:48px;padding:8px 14px;border-radius:14px;font-weight:800;text-decoration:none;line-height:1.15}
.sc-call{background:#B42318;color:#fff}.sc-call small{font-weight:600;font-size:12px;opacity:.9}.sc-call-quiet{background:#12304A}.sc-mail{background:#E8F8F7;color:#0F4F52;border:1px solid #9ADFDB}
.sc-map{display:grid;gap:6px;margin:8px 0}.sc-map label{display:grid;grid-template-columns:1fr 1.2fr;gap:8px;align-items:center;font-size:13px}.sc-map select{width:100%}
.sc-unmatched{font-size:13px;color:#7A3F0E;background:#FFF4EA;border-radius:12px;padding:8px 10px}`;document.head.append(st);}

  // ---------- spreadsheet reading (CSV, or .xlsx without any download: zip + XML) ----------
  function parseCsv(txt){const rows=[];let row=[],cell='',q=false;const s=String(txt||'').replace(/^﻿/,'');const delim=(s.split('\n')[0].match(/\t/g)||[]).length>(s.split('\n')[0].match(/,/g)||[]).length?'\t':(s.split('\n')[0].match(/;/g)||[]).length>(s.split('\n')[0].match(/,/g)||[]).length?';':',';
    for(let i=0;i<s.length;i++){const c=s[i];if(q){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=c;}else if(c==='"')q=true;else if(c===delim){row.push(cell);cell='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}else cell+=c;}
    if(cell||row.length){row.push(cell);rows.push(row);}return rows.filter(r=>r.some(x=>text(x)));}
  async function inflate(bytes){const ds=new DecompressionStream('deflate-raw');const out=new Response(new Blob([bytes]).stream().pipeThrough(ds));return new Uint8Array(await out.arrayBuffer());}
  async function unzip(buf){const b=new Uint8Array(buf),dv=new DataView(buf);let eocd=-1;for(let i=b.length-22;i>=Math.max(0,b.length-66000);i--)if(dv.getUint32(i,true)===0x06054b50){eocd=i;break;}if(eocd<0)throw new Error('Not a spreadsheet file.');
    const n=dv.getUint16(eocd+10,true);let p=dv.getUint32(eocd+16,true);const files={};const dec=new TextDecoder();
    for(let k=0;k<n;k++){const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nlen=dv.getUint16(p+28,true),xlen=dv.getUint16(p+30,true),clen=dv.getUint16(p+32,true),off=dv.getUint32(p+42,true);const name=dec.decode(b.subarray(p+46,p+46+nlen));
      const lnl=dv.getUint16(off+26,true),lxl=dv.getUint16(off+28,true),start=off+30+lnl+lxl,data=b.subarray(start,start+csize);files[name]={method,data};p+=46+nlen+xlen+clen;}
    return{read:async name=>{const f=files[name];if(!f)return null;const raw=f.method===8?await inflate(f.data):f.data;return dec.decode(raw);},names:Object.keys(files)};}
  async function parseXlsx(buf){const z=await unzip(buf);const xml=s=>new DOMParser().parseFromString(s,'application/xml');
    const shared=[];const ss=await z.read('xl/sharedStrings.xml');if(ss)for(const si of xml(ss).getElementsByTagName('si'))shared.push([...si.getElementsByTagName('t')].map(t=>t.textContent).join(''));
    let sheet='xl/worksheets/sheet1.xml';try{const wb=xml(await z.read('xl/workbook.xml'));const first=wb.getElementsByTagName('sheet')[0];const rid=first?.getAttribute('r:id')||first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');const rels=xml(await z.read('xl/_rels/workbook.xml.rels'));for(const r of rels.getElementsByTagName('Relationship'))if(r.getAttribute('Id')===rid){const t=r.getAttribute('Target').replace(/^\//,'');sheet=t.startsWith('xl/')?t:`xl/${t}`;}}catch{}
    const sx=await z.read(sheet);if(!sx)throw new Error('Could not find the first sheet.');const rows=[];
    const col=ref=>{const m=/^([A-Z]+)/.exec(ref||'');let n=0;for(const ch of m?m[1]:'A')n=n*26+(ch.charCodeAt(0)-64);return n-1;};
    for(const r of xml(sx).getElementsByTagName('row')){const out=[];for(const c of r.getElementsByTagName('c')){const t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0]?.textContent??'';let val=t==='s'?shared[Number(v)]??'':t==='inlineStr'?[...c.getElementsByTagName('t')].map(x=>x.textContent).join(''):v;out[col(c.getAttribute('r'))]=val;}rows.push([...out].map(x=>x??''));}
    return rows.filter(r=>r.some(x=>text(x)));}
  X.readFile=async file=>{const name=String(file?.name||'').toLowerCase();if(name.endsWith('.xlsx'))return parseXlsx(await file.arrayBuffer());if(name.endsWith('.xls'))throw new Error('Old .xls files: save as .xlsx or CSV first.');return parseCsv(await file.text());};
  X.parseCsv=parseCsv;

  // ---------- column guessing + matching ----------
  const TARGETS=[['','— ignore —'],['full_name','Swimmer full name'],['first_name','Swimmer first name'],['last_name','Swimmer last name'],['swimmer_email','Swimmer email'],['swimmer_phone','Swimmer phone'],['parent1_name','Parent 1 name'],['parent1_phone','Parent 1 phone'],['parent1_email','Parent 1 email'],['parent2_name','Parent 2 name'],['parent2_phone','Parent 2 phone'],['parent2_email','Parent 2 email']];
  function guess(headers){const used=new Set(),map=headers.map(()=>'');const norm=h=>text(h).toLowerCase();
    const isPhone=h=>/phone|mobile|cell|\btel\b|\bph\b|contact number/.test(h),isEmail=h=>/e-?mail/.test(h),isName=h=>/name/.test(h);
    const isParent=h=>/parent|guardian|mother|father|\bmum\b|\bmom\b|\bdad\b|caregiver|emergency|next of kin|caretaker|contact/.test(h);
    const second=h=>/\b2\b|second|secondary|other|alt/.test(h);
    headers.forEach((h0,i)=>{const h=norm(h0);let t='';
      if(isParent(h)){const n=second(h)?'parent2':'parent1';t=isEmail(h)?`${n}_email`:isPhone(h)?`${n}_phone`:isName(h)||/^(parent|guardian|mother|father|mum|dad)\s*\d?$/.test(h)?`${n}_name`:'';}
      else if(/first|given|forename|preferred/.test(h)&&isName(h)||/^first$/.test(h))t='first_name';
      else if(/last|surname|family/.test(h))t='last_name';
      else if(isEmail(h))t='swimmer_email';else if(isPhone(h))t='swimmer_phone';
      else if(/^(name|full name|swimmer|swimmer name|athlete|athlete name|member|member name)$/.test(h))t='full_name';
      if(t&&used.has(t)&&t.startsWith('parent1_'))t=t.replace('parent1_','parent2_');
      if(t&&!used.has(t)){used.add(t);map[i]=t;}});
    return map;}
  X.guess=guess;
  const key=n=>text(n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z ]+/g,' ').replace(/\s+/g,' ').trim();
  function athleteIndex(){const idx=new Map();for(const a of M.state?.athletes||[]){const names=[a.full_name,a.preferred_name&&`${a.preferred_name} ${text(a.full_name).split(' ').slice(-1)[0]}`,...(a.source_profile?.results_aliases||[])].filter(Boolean);for(const n of names){const k=key(n);if(k&&!idx.has(k))idx.set(k,a);const parts=k.split(' ');if(parts.length>2){const fl=`${parts[0]} ${parts[parts.length-1]}`;if(!idx.has(fl))idx.set(fl,a);}}}return idx;}
  function rowName(row,map){let full='',first='',last='';map.forEach((t,i)=>{const v=text(row[i]);if(t==='full_name')full=v;if(t==='first_name')first=v;if(t==='last_name')last=v;});if(!full&&(first||last))full=`${first} ${last}`.trim();if(/,/.test(full)){const [l,f]=full.split(',');full=`${text(f)} ${text(l)}`;}return full;}
  X.plan=(rows,map)=>{const idx=athleteIndex(),matched=[],unmatched=[];for(const row of rows){const name=rowName(row,map);if(!name)continue;const a=idx.get(key(name));const rec={};map.forEach((t,i)=>{if(FIELDS.includes(t)&&text(row[i]))rec[t]=text(row[i]);});if(a)matched.push({athlete:a,rec});else unmatched.push(name);}return{matched,unmatched};};
  // Blank cells never wipe what is already held; a later row for the same swimmer adds to the earlier one.
  X.commit=async plan=>{for(const{athlete,rec}of plan.matched){const id=String(athlete.id);local.rows[id]={...(local.rows[id]||{}),...rec,source:'import'};local.pending[id]=true;}writeLocal(local);let sent=0,err='';try{sent=await pushPending();}catch(e){err=e?.message||String(e);}return{saved:plan.matched.length,sent,err};};

  // ---------- Coach Hub > Contacts (head coach) ----------
  let draft=null;
  X.render=body=>{if(!body)return;ensureStyle();const owner=isOwner();
    if(!owner){body.innerHTML=`<section class="page-card"><p class="muted">Contacts are managed by the head coach. Emergency call buttons are on each swimmer's profile.</p></section>`;return;}
    const squads=[...new Set((M.state?.athletes||[]).filter(a=>a.active!==false).map(a=>text(a.squad)).filter(Boolean))].sort();
    const active=(M.state?.athletes||[]).filter(a=>a.active!==false),have=active.filter(a=>{const r=local.rows[String(a.id)];return r&&FIELDS.some(k=>text(r[k]));}).length,waiting=Object.keys(local.pending).length;
    body.innerHTML=`<section class="page-card"><div class="eyebrow">CONTACTS</div><p><b>${have}</b> of ${active.length} active swimmers have contacts on this phone.${waiting?` <span class="warn-text">${waiting} not sent to the cloud yet.</span>`:''}</p>
<p class="muted">Import your club's membership list or form export (.xlsx or .csv). Rows are matched to swimmers by name; blank cells never wipe what's already here. Only you see emails; assistant coaches get the call buttons.</p>
<label class="sc-file"><input type="file" accept=".csv,.xlsx,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-sc-file></label><div data-sc-draft></div><p class="bn-access-status" data-sc-status></p></section>
<section class="page-card"><div class="eyebrow">EMAIL A SQUAD</div><p class="muted">Opens your mail app (Gmail) with everyone in Bcc, so families don't see each other's addresses.</p>
<div class="sc-row" style="align-items:center"><select data-sc-squad><option value="">All squads</option>${squads.map(q=>`<option>${esc(q)}</option>`).join('')}</select><select data-sc-who><option value="parents">Parents</option><option value="swimmers">Swimmers</option><option value="both">Parents + swimmers</option></select></div>
<div class="sc-row" style="margin-top:8px"><a class="sc-mail" data-sc-squad-mail href="#">Email them</a></div><p class="muted" data-sc-squad-count></p></section>`;
    const fileIn=body.querySelector('[data-sc-file]'),out=body.querySelector('[data-sc-draft]'),status=body.querySelector('[data-sc-status]');
    const sq=body.querySelector('[data-sc-squad]'),who=body.querySelector('[data-sc-who]'),mail=body.querySelector('[data-sc-squad-mail]'),cnt=body.querySelector('[data-sc-squad-count]');
    const upd=()=>{const list=X.squadEmails(sq.value,who.value);mail.href=list.length?X.squadEmailHref(sq.value,who.value):'#';cnt.textContent=list.length?`${list.length} address${list.length===1?'':'es'}`:'No email addresses for that group yet.';};sq.onchange=upd;who.onchange=upd;upd();
    mail.onclick=e=>{if(mail.getAttribute('href')==='#')e.preventDefault();};
    const drawDraft=()=>{if(!draft){out.innerHTML='';return;}const p=X.plan(draft.rows,draft.map);
      out.innerHTML=`<div class="sc-map">${draft.headers.map((h,i)=>`<label><span>${esc(h||`Column ${i+1}`)}</span><select data-sc-col="${i}">${TARGETS.map(([v,l])=>`<option value="${v}" ${draft.map[i]===v?'selected':''}>${l}</option>`).join('')}</select></label>`).join('')}</div>
<p><b>${p.matched.length}</b> row${p.matched.length===1?'':'s'} matched to swimmers.</p>${p.unmatched.length?`<p class="sc-unmatched">Not matched (${p.unmatched.length}): ${esc(p.unmatched.slice(0,40).join(', '))}${p.unmatched.length>40?' …':''}</p>`:''}
<div class="sc-row"><button type="button" data-sc-save ${p.matched.length?'':'disabled'}>Save ${p.matched.length} contact${p.matched.length===1?'':'s'}</button><button type="button" data-sc-cancel>Cancel</button></div>`;
      out.querySelectorAll('[data-sc-col]').forEach(s=>s.onchange=()=>{draft.map[Number(s.dataset.scCol)]=s.value;drawDraft();});
      out.querySelector('[data-sc-cancel]').onclick=()=>{draft=null;fileIn.value='';drawDraft();};
      out.querySelector('[data-sc-save]').onclick=async e=>{e.currentTarget.disabled=true;status.textContent='Saving…';const r=await X.commit(X.plan(draft.rows,draft.map));draft=null;status.className=`bn-access-status ${r.err?'warn':'ok'}`;status.textContent=r.err?`Saved ${r.saved} on this phone. Not sent to the cloud yet: ${r.err}`:`Saved ${r.saved} contacts (cloud copy updated).`;X.render(body);body.querySelector('[data-sc-status]').textContent=status.textContent;body.querySelector('[data-sc-status]').className=status.className;};};
    fileIn.onchange=async()=>{const f=fileIn.files?.[0];if(!f)return;status.className='bn-access-status';status.textContent='Reading…';
      try{const rows=await X.readFile(f);if(rows.length<2)throw new Error('No rows found under the headings.');
        let hi=0;for(let i=0;i<Math.min(rows.length,6);i++){if(guess(rows[i]).filter(Boolean).length>=2){hi=i;break;}}
        const headers=rows[hi].map(text);draft={headers,map:guess(headers),rows:rows.slice(hi+1)};status.textContent=`${draft.rows.length} rows read. Check the columns, then Save.`;drawDraft();}
      catch(err){status.className='bn-access-status warn';status.textContent=err?.message||String(err);}};
    drawDraft();
    X.refresh().then(ok=>{if(ok&&body.isConnected&&!draft){const p=body.querySelector('p b');if(p){const n=active.filter(a=>{const r=local.rows[String(a.id)];return r&&FIELDS.some(k=>text(r[k]));}).length;p.textContent=String(n);}}});
  };
  // Keep this phone's copy current shortly after opening (Call must work later with no signal).
  setTimeout(()=>{X.refresh();},6000);
})(globalThis);
