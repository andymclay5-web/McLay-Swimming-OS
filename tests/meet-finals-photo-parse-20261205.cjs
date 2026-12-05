'use strict';
// 5 Dec 2026: Andy photographed the Jasi Christmas Cracker finals pages into Add session. The events came through but
// every lane was dropped -- finals sheets print "1  Lily Miller  11  Wharenui  36.02" with no M/W letter -- and the
// session was named by its internal id. Text below is an excerpt of what the photo reader actually returned.
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../engines/meet-program-ba.js'),'utf8');
const txt=v=>String(v??'').replace(/\s+/g,' ').trim();const M={};
const a=src.indexOf('  function eventInfo('),b=src.indexOf('    return{id,title:',a);
eval(src.slice(a,src.indexOf('\n  }',b)+4)+';globalThis.P=parseProgramme');
const p=globalThis.P(fs.readFileSync(path.join(__dirname,'fixtures-meet-finals-photo-20261205.txt'),'utf8'),'meet-session-1');
assert.equal(p.session,'Events 24–31 · 02:45 PM','named by its events, not the internal id');
const h=e=>p.heats.find(x=>x.event_number===e);
assert.deepEqual(h(24).rows.map(r=>r.lane),[1,2,3,8],'lanes read; the alternate is left out');
assert.equal(h(24).rows[0].sex,'W');assert.equal(h(24).rows[0].club,'Wharenui');assert.equal(h(24).start_time,'02:45 PM');
assert.equal(h(26).rows[0].name,'Karina van der Heijden');
assert.equal(h(28).rows[1].seed_time,'6:08.76');
assert.equal(h(31).rows[0].lane,10);assert.equal(h(31).rows[0].sex,'M');
console.log('MEET_FINALS_PHOTO_PARSE_PASS');
