'use strict';
// 8 Dec 2026 (Andy: "when Mike put his session in using slightly different language, we got really lost" -- the
// parser has to read any coach). Mike's three real sessions (Supabase sessions o9tios, ulddc, jcfpqk), as he wrote
// them. Fixed here: "ON 2" (a single digit after "on" = whole minutes), "D1-4" (descend 1-4), and a single smaller
// line after a swim ("200 choice" / "100 BR") is the next swim, not a breakdown of the 200. Still true: Andy's
// own "400 #1 / 75 Drill / 25 Swim" breakdown (two lines that repeat to the parent) adds nothing.
const assert=require('node:assert/strict');
global.window=global;global.scrollY=0;global.requestAnimationFrame=fn=>{if(typeof fn==='function')fn();return 1;};
global.localStorage={getItem(){return null;},setItem(){},removeItem(){}};
global.document={addEventListener(){},querySelector(){return null;},querySelectorAll(){return[];},body:{dataset:{}}};
global.location={hash:'',href:'https://mike.test/'};global.history={state:null,replaceState(){},pushState(){},back(){}};
global.addEventListener=()=>{};global.removeEventListener=()=>{};
require('../app.js');require('../v4-correct.js');require('../v4-poolside-core.js');try{require('../engines/parser-semantics.js');}catch{}
const M=global.MSOS4;
const parse=(t,id)=>M.parser.parse(t,{id,date:'2026-12-08',dayPart:'PM',course:'SCM',squads:['Intermediate']});
const blocks=s=>Object.fromEntries(s.blocks.map(b=>[b.label||b.title||b.type,M.session.blockDistance(b)]));
const items=s=>s.blocks.flatMap(b=>b.items||[]);
const find=(s,raw)=>items(s).find(i=>(i.raw||'').trim()===raw);

// 23 Nov, Intermediate (Mike wrote TOTAL 2375m; the lines add to 2475 -- the parser keeps what is written, it does not
// zero a swim to make his total work)
const a=parse(`WARM-UP\n200 choice\n100 BR\n\nPRE-SET\n12x25 choice 10m Max 15m MAX 20m Max\n\nMAIN SET\n3 Rounds:\n  4x100 Threshold\n  150 easy\n\nPOST-SET\n3x50 FR Kick @ 1:30\n\nWARM-DOWN\n75 DONE IN RELAY\nTOTAL 2375m`,'mike-23nov');
assert.equal(M.session.total(a),2475,'every swim counted');
assert.equal(find(a,'100 BR').kind,'set');assert.equal(find(a,'100 BR').stroke,'Breaststroke');
assert.equal(blocks(a)['Main set']??blocks(a)['MAIN SET']??Object.values(blocks(a))[2],1650);

// 25 Nov, National + Development + Fitness
const b=parse(`WARM-UP\n600 choice\n\nPRE-SET\n3x100 Build on 2\n2x50\n25 - max / 25 - Easy @ 1:10\nMakeup: 25 - max / 25 - Easy @ 1:10\n100 easy\n\nMAIN SET\n4x200 D1-4 @ 3:45\n2x100 @400P @ 1:45\n2x50 @200P\n200 Easy\n400 TT choice\n\nWARM-DOWN\n600 as Mixed choice\nTOTAL 3400m`,'mike-25nov');
assert.equal(M.session.total(b),3400);
assert.equal(find(b,'3x100 Build @ 2:00')?.cycleSeconds??find(b,'3x100 Build on 2')?.cycleSeconds,120,'"on 2" = 2:00');
const d=items(b).find(i=>/D1-4/.test(i.raw||''));assert.deepEqual(JSON.parse(JSON.stringify(d.descent)),{from:1,to:4,repeat:false},'"D1-4" = descend 1-4');
assert.equal(items(b).find(i=>/2x100 @400P/.test(i.raw||'')).cycleSeconds,105);

// 30 Nov, Intermediate
const c=parse(`WARM-UP\n400 ( 200 FR, 200 (50BK-50BR))\n6x50 FKOB WITH FINS @ 1:15\n3x100 IM ON 2\n\nMAIN SET\n100 BK\n6x25 HBS KICK\n6x25 SINGLE ARM\n4x25 DOUBLE ARM\n100 BK\n\nPOST-SET\n4x100 (50 DRILL 50 SWIM)\n\nWARM-DOWN\n200 LOOSEN\nTOTAL 2200m`,'mike-30nov');
assert.equal(M.session.total(c),2200);
const im=items(c).find(i=>/^3x100 IM/i.test(i.raw||''));assert.equal(im.cycleSeconds,120,'"IM ON 2" = @ 2:00');assert.equal(im.stroke,'IM');
assert.deepEqual(items(c).find(i=>/FKOB/.test(i.raw||'')).equipment,['Fins']);

// Andy's breakdown rule still holds: two lines that repeat to the parent add nothing
const e=parse(`MAIN SET\n400 #1\n75 Drill\n25 Swim`,'andy-breakdown');assert.equal(M.session.total(e),400);
console.log('COACH_SHORTHAND_MIKE_PASS');
