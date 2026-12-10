'use strict';
// 10 Dec 2026 (Andy: email swimmers/parents via Gmail, and a button to call parents in an emergency, from the profile;
// contacts imported from a spreadsheet; assistants get the call buttons only). Proves:
//  1. A club .xlsx (real zip + deflate, as Excel writes it) and a CSV are read; columns are guessed (swimmer name,
//     parent 1/2 name/phone/email); rows match swimmers by name (incl. "Last, First"); unmatched names are listed.
//  2. Save keeps a copy on this phone and sends the head coach's copy to public.athlete_contacts (club id + fields);
//     blank cells never wipe what is held.
//  3. The profile shows Call buttons (tel:) and, for the head coach only, Email parents / Email swimmer (mailto:).
//     An assistant coach's phone shows the call buttons and no emails.
//  4. Coach Hub > Contacts: Email a squad opens mail with everyone in Bcc.
//  5. Contacts never enter M.state (so never the TV/live broadcast, cloud session sync or swimmer payloads).
const assert=require('node:assert/strict');const zlib=require('node:zlib');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
function zip(files){const parts=[],central=[];let off=0;for(const[name,str]of Object.entries(files)){const nb=Buffer.from(name),raw=Buffer.from(str),data=zlib.deflateRawSync(raw);
  const lh=Buffer.alloc(30);lh.writeUInt32LE(0x04034b50,0);lh.writeUInt16LE(20,4);lh.writeUInt16LE(8,8);lh.writeUInt32LE(data.length,18);lh.writeUInt32LE(raw.length,22);lh.writeUInt16LE(nb.length,26);
  const ch=Buffer.alloc(46);ch.writeUInt32LE(0x02014b50,0);ch.writeUInt16LE(20,4);ch.writeUInt16LE(20,6);ch.writeUInt16LE(8,10);ch.writeUInt32LE(data.length,20);ch.writeUInt32LE(raw.length,24);ch.writeUInt16LE(nb.length,28);ch.writeUInt32LE(off,42);
  parts.push(lh,nb,data);central.push(ch,nb);off+=30+nb.length+data.length;}
  const cd=Buffer.concat(central),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50,0);e.writeUInt16LE(central.length/2,8);e.writeUInt16LE(central.length/2,10);e.writeUInt32LE(cd.length,12);e.writeUInt32LE(off,16);return Buffer.concat([...parts,cd,e]);}
const headers=['First Name','Surname','Email','Parent/Guardian 1 Name','Parent/Guardian 1 Mobile','Parent/Guardian 1 Email','Parent/Guardian 2 Name','Parent/Guardian 2 Mobile'];
const data=[['Holly','Pack','holly@x.nz','Jane Pack','021 555 1234','jane@x.nz','Tom Pack','027 555 9876'],['Harry','Pack','','Jane Pack','021 555 1234','jane@x.nz','',''],['Nobody','Here','n@x.nz','A B','1','a@x.nz','','']];
const strings=[...new Set([...headers,...data.flat()].filter(Boolean))];const si=v=>strings.indexOf(v);
const colL=i=>String.fromCharCode(65+i);
const sheet=`<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${[headers,...data].map((r,ri)=>`<row r="${ri+1}">${r.map((v,ci)=>v?`<c r="${colL(ci)}${ri+1}" t="s"><v>${si(v)}</v></c>`:'').join('')}</row>`).join('')}</sheetData></worksheet>`;
const sst=`<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${strings.map(s=>`<si><t>${s.replace(/&/g,'&amp;')}</t></si>`).join('')}</sst>`;
const xlsx=zip({'[Content_Types].xml':'<Types/>','xl/workbook.xml':'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Members" sheetId="1" r:id="rId1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>','xl/worksheets/sheet1.xml':sheet,'xl/sharedStrings.xml':sst});
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});const errors=[];try{
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:412,height:880},hasTouch:true});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const posted=[];let rpcCalls=0;
  await p.route('**/rest/v1/athlete_contacts**',async r=>{if(r.request().method()==='POST'){posted.push(JSON.parse(r.request().postData()||'[]'));return r.fulfill({status:201,body:''});}const db={};for(const batch of posted)for(const row of batch)db[row.athlete_id]={...(db[row.athlete_id]||{}),...Object.fromEntries(Object.entries(row).filter(([,v])=>v!=null))};return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(Object.values(db))});});
  await p.route('**/rest/v1/rpc/mclay_emergency_contacts',async r=>{rpcCalls++;await r.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{athlete_id:'ct-holly',swimmer_phone:null,parent1_name:'Jane Pack',parent1_phone:'021 555 1234',parent2_name:null,parent2_phone:null,parent1_email:'should-not-show@x.nz'}])});});
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.swimmerContacts?.render,{timeout:30000});
  await p.evaluate(()=>{const M=window.MSOS4;localStorage.removeItem('msos_contacts_v1');M.state.settings.organisationId='11111111-2222-3333-4444-555555555555';M.store.auth=()=>({access_token:'t'});
    M.state.athletes=[{id:'ct-holly',full_name:'Holly Pack',squad:'Development',active:true},{id:'ct-harry',full_name:'Harry Pack',squad:'Development',active:true},{id:'ct-nat',full_name:'Nat Other',squad:'National',active:true}];M.store.save(M.state);});
  // 1+2. Coach Hub > Contacts, import the xlsx
  await p.tap('[data-nav="hub"]');await p.waitForSelector('[data-hub-panel="contacts"]');await p.tap('[data-hub-panel="contacts"]');await p.waitForSelector('[data-sc-file]');
  await p.setInputFiles('[data-sc-file]',{name:'members.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xlsx});
  await p.waitForSelector('[data-sc-save]');
  const map=await p.evaluate(()=>[...document.querySelectorAll('[data-sc-col]')].map(s=>s.value));
  assert.deepEqual(map,['first_name','last_name','swimmer_email','parent1_name','parent1_phone','parent1_email','parent2_name','parent2_phone'],`column guess: ${map}`);
  const draftText=await p.textContent('[data-sc-draft]');assert.match(draftText,/2 rows matched/);assert.match(draftText,/Nobody Here/);
  await p.tap('[data-sc-save]');await p.waitForFunction(()=>/Saved 2 contacts/.test(document.querySelector('[data-sc-status]')?.textContent||''));
  assert.ok(posted.length>=1);const sent=posted[0];assert.equal(sent.length,2);
  const holly=sent.find(r=>r.athlete_id==='ct-holly');assert.equal(holly.organisation_id,'11111111-2222-3333-4444-555555555555');assert.equal(holly.parent1_phone,'021 555 1234');assert.equal(holly.parent2_name,'Tom Pack');assert.equal(holly.swimmer_email,'holly@x.nz');
  // CSV top-up: blank cell does not wipe, "Last, First" matches
  const kept=await p.evaluate(async()=>{const X=window.MSOS4.swimmerContacts;const rows=X.parseCsv('Swimmer Name,Email,Parent 1 Mobile\n"Pack, Holly",,021 000 0000\n');const plan=X.plan(rows.slice(1),X.guess(rows[0]));await X.commit(plan);return X.get('ct-holly');});
  assert.equal(kept.swimmer_email,'holly@x.nz','blank cell kept the email');assert.equal(kept.parent1_phone,'021 000 0000','new phone taken');
  // 4. squad email
  const mail=await p.evaluate(()=>window.MSOS4.swimmerContacts.squadEmailHref('Development','parents','Holiday training'));
  assert.equal(mail,'mailto:?bcc=jane%40x.nz&subject=Holiday%20training','one Bcc per family, no duplicates');
  // 3. profile (head coach)
  const prof=await p.evaluate(()=>{const M=window.MSOS4;return M.swimmerContacts.profileHtml(M.state.athletes[0]);});
  assert.match(prof,/href="tel:0210000000">Call Jane/);assert.match(prof,/href="tel:0275559876">Call Tom/);assert.match(prof,/mailto:jane%40x\.nz,?/);assert.match(prof,/Email Holly/);
  await p.evaluate(()=>{const M=window.MSOS4;M.state.settings.selectedAthleteId='ct-holly';M.store.save(M.state);});
  // on the real profile screen
  await p.evaluate(()=>{const b=document.querySelector('[data-msos-swimmers]');if(b)b.click();else window.MSOS4.navigationEngine.go('athletes');});
  await p.waitForFunction(()=>document.querySelector('#athletesView [data-sc-contact-slot] .sc-call'),null,{timeout:15000});
  const card=await p.textContent('#athletesView [data-sc-contact-slot]');assert.match(card,/Call Jane/);assert.match(card,/Email parents/);
  // 3b. assistant coach: call buttons, no emails, and a refresh drops anything but call details
  const asst=await p.evaluate(async()=>{const M=window.MSOS4;const was=M.access.role;M.access.role=()=>'assistant';await new Promise(r=>setTimeout(r,0));
    const before=M.swimmerContacts.profileHtml(M.state.athletes[0]);await M.swimmerContacts.refresh();const after=M.swimmerContacts.get('ct-holly');const stored=JSON.parse(localStorage.getItem('msos_contacts_v1')).rows['ct-holly'];M.access.role=was;return{before,after,stored};});
  assert.match(asst.before,/Call Jane/);assert.doesNotMatch(asst.before,/mailto:|Email/,'assistant sees no email');
  assert.ok(rpcCalls>=1,'assistant reads through mclay_emergency_contacts');assert.equal(asst.stored.parent1_email,undefined,'assistant phone stores no email');assert.equal(asst.after.parent1_phone,'021 555 1234');
  // 5. never in coaching state
  const inState=await p.evaluate(()=>JSON.stringify(window.MSOS4.state).includes('jane@x.nz')||JSON.stringify(window.MSOS4.state).includes('555 9876'));
  assert.equal(inState,false,'contacts stay out of M.state');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('SWIMMER_CONTACTS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
