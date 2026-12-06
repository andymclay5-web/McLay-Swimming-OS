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
// 7 Dec 2026 (Andy: "include them all"): earlier captures shared once, owner phone only, never owner_only or kept coach-only.
{const vm=require('node:vm');const src=fs.readFileSync('engines/coach-loop-ui.js','utf8');const fn=src.slice(src.indexOf('  function shareAllCapturesOnce(){'),src.indexOf('  M.shareAllCapturesOnce='));
 const queued=[];const M={access:{role:()=>'owner'},cloud:{queue:(t,r)=>queued.push(r.id),projectCapture:c=>({id:c.id})},state:{settings:{},captures:[
  {id:'a',athlete_id:'x',audience:'coach'},{id:'b',athlete_ids:['x'],audience:''},{id:'c',athlete_id:'x',audience:'owner_only'},{id:'d',athlete_id:'x',audience:'coach',keptCoachOnly:true},{id:'e',audience:'coach'},{id:'f',athlete_id:'x',audience:'shared'}]}};
 const ctx={M,saveUi(){},Date,String};vm.createContext(ctx);vm.runInContext(fn+';this.go=shareAllCapturesOnce;',ctx);
 assert.equal(ctx.go(),2);const by=Object.fromEntries(M.state.captures.map(c=>[c.id,c.audience]));
 assert.equal(JSON.stringify(by),JSON.stringify({a:'shared',b:'shared',c:'owner_only',d:'coach',e:'coach',f:'shared'}));
 assert.equal(JSON.stringify(queued),JSON.stringify(['a','b']));assert.equal(ctx.go(),0,'runs once');
 M.state.settings={};M.access.role=()=>'assistant';M.state.captures.push({id:'g',athlete_id:'x',audience:'coach'});assert.equal(ctx.go(),0,'never from an assistant phone');}
console.log('earlier captures shared once: ok');
