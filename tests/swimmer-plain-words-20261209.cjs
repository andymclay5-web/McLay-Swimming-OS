'use strict';
// 9 Dec 2026 (Andy: the swimmer page "clear, crisp, basic", plain language). Coaching shorthand is said in swimmer
// words (zones, energy systems, descend cues, course, points, qualifying); the coach's own set lines are untouched.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('swimmer-portal.js','utf8');
const body=src.slice(src.indexOf('  const PLAIN_ZONE='),src.indexOf('  const chips=')+src.slice(src.indexOf('  const chips=')).indexOf('\n'));
const ctx={esc:x=>String(x),Map,Number,Object,String};vm.createContext(ctx);vm.runInContext(body+';this.plainWords=plainWords;this.chips=chips;',ctx);
assert.equal(ctx.plainWords('Development'),'Aerobic base');assert.equal(ctx.plainWords('Speed / Max'),'Top speed');
assert.equal(ctx.plainWords('Aerobic + Anaerobic Capacity · #1 stroke'),'Aerobic base + top speed · your best stroke');
assert.equal(ctx.plainWords('DEV → OL → CL → MAX (est.)'),'Build each one: aerobic base → strong → hard → max');
assert.equal(ctx.plainWords('3x100 pull neg split @ 1:45'),'3x100 pull neg split @ 1:45','set lines unchanged');
assert.match(ctx.chips({'Speed / Max':300,'Anaerobic Capacity':100}),/Top speed<\/b> 400m/,'same plain name adds up');
assert.match(src,/YOUR BEST TIMES/);assert.match(src,/ pts<\/em>/);assert.match(src,/qualifying:'Qualifying time'/);assert.match(src,/How hard was it\? 1 easy → 10 all out/);
console.log('SWIMMER_PLAIN_WORDS_PASS');
