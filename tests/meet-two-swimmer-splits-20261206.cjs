'use strict';
// 6 Dec 2026 (E59 H3, Zakhar + Matthew Kofoed): a line naming both swimmers with both times gave each swimmer both
// times. Each time now goes with the name it sits beside; lines without times stay with both.
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const s=fs.readFileSync(path.join(__dirname,'../engines/meet-program-ba.js'),'utf8');
const txt=v=>String(v??'').replace(/\s+/g,' ').trim(),norm=v=>txt(v).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),raceKey=r=>r.k,swimmerKeys=r=>r.keys;
const a=s.indexOf('  const squash='),b=s.indexOf('    return out;}',s.indexOf('function splitBySwimmer('))+'    return out;}'.length;eval(s.slice(a,b)+';globalThis.SP=splitBySwimmer');
require('../engines/meet-race-report.js');const R=globalThis.MSOS4.raceReport;
const races=[{k:'Z',keys:['zakhar','voinov']},{k:'M',keys:['matthew','kofoed']}];
const o=globalThis.SP(races,'Zakhar and Matthew off the blocks. Zakhar 37.20, Matthew 41.50. Matthew looking strong. At the 100 Zakhar 1:18.40 and Matthew 1:26.10.');
assert.deepEqual(o.get('Z'),['Zakhar and Matthew off the blocks.','Zakhar 37.20.','At the 100 Zakhar 1:18.40.']);
assert.deepEqual(o.get('M'),['Zakhar and Matthew off the blocks.','Matthew 41.50.','Matthew looking strong.','At the 100 Matthew 1:26.10.']);
const z=R.make(o.get('Z').join(' '),{distance:200}),m=R.make(o.get('M').join(' '),{distance:200});
assert.deepEqual(z.rows.map(r=>R.clock(r.split)),['37.20','41.20']);assert.deepEqual(m.rows.map(r=>R.clock(r.split)),['41.50','44.60']);
const o2=globalThis.SP(races,'37.20 for Zakhar, 41.50 for Matthew. Good turn from Zakhar.');
assert.deepEqual(o2.get('Z'),['37.20 for Zakhar.','Good turn from Zakhar.']);assert.deepEqual(o2.get('M'),['41.50 for Matthew.']);
console.log('MEET_TWO_SWIMMER_SPLITS_PASS');
