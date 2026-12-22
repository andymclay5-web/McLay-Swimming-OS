'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const portal=read('swimmer-portal.js');
const portalCss=read('swimmer-portal.css');
const portalHtml=read('swimmer-portal.html');
const invite=read('engines/swimmer-invite-bn.js');
const morning=read('engines/morning-session-contract-cu.js');
const pathway=read('engines/performance-pathway-ck.js');
const instant=read('engines/swimmer-instant-open-cn.js');
const pwa=read('engines/pwa-update.js');
assert.match(portal,/YOUR SESSION/,'swimmer session must be a first-class surface');
assert.match(portal,/Challenge this set/);
assert.match(portal,/Edit your version/);
assert.match(portal,/Finish session with your coach/);/* 7 Dec 2026: no 'Andy' on swimmer screens */
assert.match(portal,/RPE/);
for(const cls of ['sp-tabs','sp-session','sp-session-title','sp-chip-row','sp-session-block','sp-session-item','sp-item-actions','sp-finish','sp-modal','sp-modal-card'])assert.match(portalCss,new RegExp('\\.'+cls+'(?:\\{|[,>.:#\\s])'),`swimmer portal CSS must style ${cls}`);
assert.match(portalHtml,/swimmer-portal\.css\?v=(20260824cw|20261103-session-detail|20261106-fri|20261217-cues|20261218-both)/,'portal must load the current session stylesheet instead of a stale cached version');
assert.match(invite,/current individual session/i);
assert.match(invite,/verifySessionInteractionLayer/);
assert.match(invite,/i\.id\|\|i\.canonicalItemId/);
assert.match(morning,/plain kick|isKick/i);
assert.match(morning,/#1 kick · stroke by swimmer/);
assert.match(morning,/Desc 1-/);
assert.match(pathway,/familyTrack/);
assert.match(pathway,/nativeRows/);
assert.match(instant,/projectionFor/,'training must use current individual projection rather than all-history scan');
assert.match(instant,/ENERGY SYSTEMS/);/* 23 Dec 2026: Training tab heading */
assert.match(instant,/STROKES/);
assert.match(instant,/This session/);/* 23 Dec 2026: today's session folded under the period breakdown */
const controller=(pwa.match(/addEventListener\('controllerchange',[^\n]+/)||[])[0]||'';
assert.match(controller,/P\.notify/,'service-worker controller change must notify rather than silently do nothing');
assert.doesNotMatch(controller,/location\.reload|P\.apply/,'background controller change must not reload/apply while the coach is working');
console.log('MATTHEW_READY_CV_PASS');
