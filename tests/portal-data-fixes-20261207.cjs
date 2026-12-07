'use strict';
// 7 Dec 2026 (Andy: "need to fix those issues you picked up", from Matthew Robertson's live portal):
//  1. one row per event (400 Free showed twice, 400 IM three times) -- fastest swim kept;
//  2. a test set shown once, whatever file it came from (each T400 showed twice);
//  3. "today" is only today's session (it followed whichever session the coach had open: 9 Nov);
//  4. opportunities are event keys, not full copies of every event (his portal was 1.1 MB).
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const pw=fs.readFileSync('engines/performance-pathway-ck.js','utf8');
const fn=pw.slice(pw.indexOf('  function bestPerEvent('),pw.indexOf('  P.bestPerEvent=bestPerEvent;'));
const ctx={text:v=>String(v??'').trim(),strokeKey:v=>String(v??'').trim(),Map,Number};vm.createContext(ctx);vm.runInContext(fn+';this.best=bestPerEvent;',ctx);
const rows=[{course:'SCM',distance:400,stroke:'Freestyle',seconds:275.99,src:'pb'},{course:'SCM',distance:400,stroke:'Freestyle',seconds:275.99,src:'history'},
  {course:'SCM',distance:400,stroke:'IM',seconds:314.03},{course:'SCM',distance:400,stroke:'IM',seconds:313.58,src:'best'},{course:'SCM',distance:400,stroke:'IM',seconds:313.58},
  {course:'SCM',distance:800,stroke:'Freestyle',seconds:589.2},{course:'LCM',distance:400,stroke:'Freestyle',seconds:280}];
const out=ctx.best(rows,'SCM');
assert.equal(JSON.stringify(out.map(r=>[r.course,r.distance,r.stroke,r.seconds])),JSON.stringify([['SCM',400,'Freestyle',275.99],['SCM',400,'IM',313.58],['SCM',800,'Freestyle',589.2],['LCM',400,'Freestyle',280]]),'one per course + event, fastest kept, order kept');
assert.equal(out[1].src,'best');
assert.match(pw,/ranked=bestPerEvent\(P\.rankedEvents\?\.\(ath,M\.state,c\)\|\|\[\],c\),/,'the pathway builder uses it');
const sw=fs.readFileSync('engines/swimmer-invite-bn.js','utf8');
assert.match(sw,/k=`\$\{sec\.toFixed\(2\)\}\|\$\{String\(r\.result_date\|\|r\.date\|\|''\)\.slice\(0,10\)\}`/,'tests keyed by time and date, not by label');
assert.match(sw,/const r=v\.today&&String\(v\.today\.date\|\|''\)\.slice\(0,10\)===nzToday\?v\.today:null;/,"today is only today's session");
assert.match(sw,/\.map\(e=>e\.key\);return\{course:c,events,opportunities,hasDualCoursePathway:true\};/,'opportunities are keys');
console.log('portal data fixes: ok');
