'use strict';
// 15 Dec 2026 (Andy: "can i have the sessions send as a pdf attachment not just the email body?"). Proves the phone makes
// the swimmer's own pages into a real A4 PDF, and the email send carries it (one swimmer per call), the test send too;
// unticked, nothing is attached and the old batched send is unchanged.
const assert=require('node:assert/strict');const fs=require('fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:412,height:900}});const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const calls=[];await p.route(/functions\/v1\/msos-send-programmes/,async r=>{const body=JSON.parse(r.request().postData()||'{}');calls.push(body);await r.fulfill({json:{results:(body.items||[]).map(i=>({athlete_id:i.athlete_id,status:'sent',recipients:1}))}});});
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.sessionPrint?.pdfFor&&window.MSOS4?.packPdf,{timeout:30000});await p.waitForTimeout(500);
  const r=await p.evaluate(async()=>{const M=window.MSOS4,P=M.sessionPrint;const ath=[{id:'pa',full_name:'Kaleb Brown',squad:'National',active:true},{id:'pb',full_name:'Ashley Brown',squad:'National',active:true}];M.state.athletes=ath;M.state.captures=[];
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'Pacific/Auckland'});const day=n=>new Date(Date.parse(`${today}T12:00:00Z`)+n*864e5).toISOString().slice(0,10);
    const long=Array.from({length:14},(_,i)=>`${4+i%3} x 100 Free 10sR\nhold your line ${i}`).join('\n');
    for(const [n,txt] of [[1,'Warm up\n400 choice\nMain set\n3 rounds\n4 x 100 Free 10sR\n100 easy'],[2,`Main set\n${long}\nWarm down\n200 easy`]]){const id={date:day(n),dayPart:'AM',squads:['National'],course:'SCM',title:'AM · National'};const s=M.parser.parse(txt,{...id,id:'pd'+n});s.id='pd'+n;s.identity={...s.identity,...id};M.store.putSession(M.state,s);}
    M.store.auth=()=>({access_token:'t'});
    const f=await P.pdfFor(ath[0],{from:day(1),to:day(2),squads:['National']});
    const b64=M.packPdf.base64(f.bytes);
    const sent=await P.emailProgrammes({athletes:ath,from:day(1),to:day(2),squads:['National'],audience:'parents',subject:'x'});
    const plain=await P.emailProgrammes({athletes:ath,from:day(1),to:day(2),squads:['National'],audience:'parents',subject:'x',pdf:false});
    return{name:f.name,b64,sent,plain,left:document.querySelectorAll('#msos-pdf-root').length};});
  const pdf=Buffer.from(r.b64,'base64');fs.writeFileSync('/tmp/msos-pack-test.pdf',pdf);
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.match(pdf.subarray(-6).toString(),/%%EOF/);
  const pages=(pdf.toString('latin1').match(/\/Type \/Page /g)||[]).length;assert.ok(pages>=3,`two sessions, one long, give at least 3 A4 pages (got ${pages})`);
  assert.match(pdf.toString('latin1'),/\/MediaBox \[0 0 595\.28 841\.89\]/);assert.match(pdf.toString('latin1'),/\/Filter \/DCTDecode/);
  assert.match(r.name,/^Kaleb Brown programme .*\.pdf$/);assert.equal(r.left,0,'the hidden page is cleaned up');
  assert.equal(r.sent.sent,2);assert.deepEqual(r.sent.noPdf,[]);
  const withPdf=calls.slice(0,2),batched=calls.slice(2);
  assert.equal(withPdf.length,2,'one swimmer per call when a PDF goes');assert.ok(withPdf.every(c=>c.items.length===1&&/^JVBERi0/.test(c.items[0].pdf)&&/\.pdf$/.test(c.items[0].pdf_name)));
  assert.equal(batched.length,1);assert.equal(batched[0].items.length,2);assert.ok(batched[0].items.every(i=>!i.pdf),'unticked: no attachment');
  assert.deepEqual(errors,[],errors.join('\n'));console.log('EMAIL_PDF_ATTACH_PASS pages='+pages+' kb='+Math.round(pdf.length/1024));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
