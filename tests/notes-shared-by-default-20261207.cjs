'use strict';
// 7 Dec 2026 (Andy: "I haven't seen an option to share or not. I want it to share as default and have option to exclude").
const assert=require('node:assert/strict');const fs=require('node:fs');
const app=fs.readFileSync('app.js','utf8'),loop=fs.readFileSync('engines/coach-loop-ui.js','utf8'),meet=fs.readFileSync('engines/meet-program-ba.js','utf8');
assert.ok(app.includes("audience:ctx.audience||'shared',"),'a new capture is shared with the swimmer unless the caller says otherwise');
assert.ok(loop.includes('data-loop-cap-share')&&loop.includes('untick to keep coach-only'),'the capture keeps a visible way to exclude it');
assert.ok(meet.includes("capture_type:'text',created_at:now(),audience:'shared'"),'a meet race note is created shared');
assert.ok(meet.includes('data-ba-share')&&meet.includes("'Keep coach-only'"),'each race note has Keep coach-only');
assert.ok(/if\(c\.keptCoachOnly\|\|\['shared','swimmer'\]\.includes/.test(meet),'the one-time switch never re-shares a note the coach kept coach-only');
assert.ok(meet.includes("raceNotesSharedDefault==='20261207'||!isOwner()"),'the one-time switch runs once, on the owner phone only');
console.log('notes shared by default: ok');
