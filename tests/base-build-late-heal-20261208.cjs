'use strict';
// 8 Dec 2026 (Andy's phone at 5am on 4G: "VERSION 4 BASE MISMATCH -- DO NOT COACH FROM THIS BUILD · Loaded
// v4-mon-20261207p · expected 4.0.1-shadow-tv-individual-foundation-20260816"). v4-correct.js missed its first download;
// the self-repair (M.healScripts) loaded it after release-authority had set M.BUILD to the release label, and the base
// check read that label. app.js now records the base once (M.BASE_BUILD) and v4-correct reads that.
const assert=require('node:assert/strict');const fs=require('node:fs');
const app=fs.readFileSync('app.js','utf8'),v4=fs.readFileSync('v4-correct.js','utf8');
assert.match(app,/MSOS4\.BUILD='4\.0\.1-shadow-tv-individual-foundation-20260816';[\s\S]{0,400}if\(!MSOS4\.BASE_BUILD\)MSOS4\.BASE_BUILD=MSOS4\.BUILD;/);
assert.match(v4,/const BASE_BUILD=M\.BASE_BUILD\|\|M\.BUILD;/);
assert.match(v4,/const EXPECTED_BASE_BUILD='4\.0\.1-shadow-tv-individual-foundation-20260816';/,'the base check itself is unchanged');
// the late-load order: app.js, then the release build label, then v4-correct healed
const M={};M.BUILD='4.0.1-shadow-tv-individual-foundation-20260816';if(!M.BASE_BUILD)M.BASE_BUILD=M.BUILD;M.BUILD='v4-mon-20261207p';
assert.equal(M.BASE_BUILD||M.BUILD,'4.0.1-shadow-tv-individual-foundation-20260816');
// a genuinely different base still fails the check
const W={BUILD:'3.9-old'};if(!W.BASE_BUILD)W.BASE_BUILD=W.BUILD;assert.notEqual(W.BASE_BUILD,'4.0.1-shadow-tv-individual-foundation-20260816');
console.log('base build survives a late self-repair load: ok');
