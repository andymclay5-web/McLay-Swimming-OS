'use strict';
// 5 Dec 2026: photographed programme pages -> one programme. Pages merge in order, a page starting mid-event continues
// it, problems are listed (never fixed), and the result reads through the app's one programme parser.
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
require('../engines/meet-programme-photo.js');const P=globalThis.MSOS4.meetProgrammePhoto;
const lane=(lane,name,age,club,seed,unclear=false)=>({lane,name,age,club,seed,unclear});
const pages=[
 {session_title:'',page_problems:[],events:[{event_number:32,event_name:'Women 12 & Under 100 LC Meter Breaststroke',continues_from_previous_page:false,heats:[{heat:1,label:'Finals',start_time:'04:10 PM',lanes:[lane(3,'Yana Smith',12,'Aquagym','1:38.20'),lane(4,'Jo Bloggs',14,'Jasi','1:35.00')],alternates:[lane(1,'Alt Person',12,'Jasi','1:50.00')]}]}]},
 {session_title:'',page_problems:['bottom edge cut off'],events:[{event_number:null,event_name:'',continues_from_previous_page:true,heats:[{heat:1,label:'',start_time:'',lanes:[lane(5,'Amy Lee',11,'Triton','1:40.10'),lane(5,'Double Up',12,'Kiwi','1:41.00'),lane(6,'Fast Kid',12,'Jasi','12.00')]}]},
   {event_number:35,event_name:'Men 13 & Over 100 LC Meter Breaststroke',continues_from_previous_page:false,heats:[{heat:3,label:'',start_time:'04:20 PM',lanes:[lane(1,'Conor Fischer',17,'Aquagym','2:00.30'),lane(2,'',null,'','',true)]}]}]},
];
const out=P.make(pages);
assert.equal(out.summary.events,2);assert.equal(out.summary.ours,2);assert.equal(out.summary.first,32);assert.equal(out.summary.last,35);
assert.ok(out.checks.some(c=>/Events 33–34 are not on any page/.test(c)),'gap between pages reported');
assert.ok(out.checks.some(c=>/Page 2: bottom edge cut off/.test(c)));
assert.ok(out.checks.some(c=>/Jo Bloggs age 14 doesn't fit/.test(c)),'age outside the event');
assert.ok(out.checks.some(c=>/two swimmers in one lane/.test(c)));
assert.ok(out.checks.some(c=>/Fast Kid seed 12.00 can't be right/.test(c)));
assert.ok(out.checks.some(c=>/E35 H3 lane 2: row not readable/.test(c)),'blank row reported and left out');
assert.ok(!/Alt Person/.test(out.text),'alternates are not lanes');
// and the app's own parser reads the result, including the page-2 continuation into event 32
const src=fs.readFileSync(path.join(__dirname,'../engines/meet-program-ba.js'),'utf8');const txt=v=>String(v??'').replace(/\s+/g,' ').trim();const M={};
const a=src.indexOf('  function eventInfo('),b=src.indexOf('    return{id,title:',a);eval(src.slice(a,src.indexOf('\n  }',b)+4)+';globalThis.PP=parseProgramme');
const p=globalThis.PP(out.text,'s1');const e32=p.heats.find(h=>h.event_number===32);
assert.deepEqual(e32.rows.map(r=>r.name),['Yana Smith','Jo Bloggs','Amy Lee','Double Up','Fast Kid']);
assert.equal(e32.rows[0].is_aquagym,true);assert.equal(e32.start_time,'04:10 PM');
const e35=p.heats.find(h=>h.event_number===35);assert.equal(e35.rows.length,1);assert.equal(e35.rows[0].name,'Conor Fischer');
console.log('MEET_PROGRAMME_PHOTO_PASS');
