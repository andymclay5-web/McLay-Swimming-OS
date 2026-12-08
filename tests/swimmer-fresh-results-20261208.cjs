'use strict';
// 8 Dec 2026 (Andy: the swimmer page should refresh itself in the cloud, not only when his phone opens MSOS).
// The snapshot now carries official results that reached the cloud after the page was published; the Racing tab
// shows them straight away, with PBs judged against the page's own bests and earlier new swims.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const portal=fs.readFileSync('swimmer-portal.js','utf8');
const rsrc=portal.slice(portal.indexOf('  const rclock='),portal.indexOf('  function meet(p){'));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SNAP={fresh_results:[
  {date:'2026-12-14',meet:'Jasi Christmas Cracker',course:'LCM',distance:100,stroke:'Freestyle',round:'Final',time:'1:04.10',seconds:64.1,place:3},
  {date:'2026-12-13',meet:'Jasi Christmas Cracker',course:'LCM',distance:100,stroke:'Freestyle',round:'Heat',time:'1:04.50',seconds:64.5,place:5},
  {date:'2026-12-13',meet:'Jasi Christmas Cracker',course:'LCM',distance:50,stroke:'Butterfly',round:'Heat',time:'32.00',seconds:32,place:4},
  {date:'2026-12-13',meet:'Jasi Christmas Cracker',course:'LCM',distance:200,stroke:'IM',round:'Heat',time:'2:40.00',seconds:160,place:6}]};
const pc={esc,Date,Math,Number,String,SNAP,Map,meet:()=>''};vm.createContext(pc);vm.runInContext(rsrc+';this.racing=racing;this.freshResults=freshResults;',pc);
const p={performance:{events:[{key:'LCM|100|Freestyle',seconds:65},{key:'LCM|50|Butterfly',seconds:31.5}]},races:{notes:[],results:[]}};
const rows=JSON.parse(JSON.stringify(pc.freshResults(JSON.parse(JSON.stringify(p)))));
const by=(d,s,r)=>rows.find(x=>x.distance===d&&x.stroke===s&&(!r||x.round===r));
assert.equal(by(100,'Freestyle','Heat').pb,true,'heat beats the published best');
assert.equal(by(100,'Freestyle','Final').pb,true,'final beats the heat');
assert.equal(by(50,'Butterfly').pb,false,'slower than best is not a PB');
assert.equal(by(200,'IM').first,true,'no earlier swim: first time, not a PB');
const html=pc.racing(p);
assert.match(html,/NEW RESULTS/);assert.match(html,/Jasi Christmas Cracker/);assert.match(html,/2 PBs/);assert.match(html,/first time/);
assert.ok(html.indexOf('NEW RESULTS')<html.indexOf('No races yet')||!/No races yet/.test(html),'new results come first');
assert.doesNotMatch(html,/No races yet/,'new results count as racing');
pc.SNAP={fresh_results:[]};assert.doesNotMatch(pc.racing(p),/NEW RESULTS/);
console.log('swimmer fresh results: ok');
