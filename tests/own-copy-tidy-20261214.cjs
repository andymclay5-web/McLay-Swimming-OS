'use strict';
// 14 Dec 2026 (Andy: "On 60 shouldn't need a question mark, why's that there"). Drafts copy sets from his own sessions; his
// 16 Nov session had been dictated as '4 x 25 Choice 2 x 15m max; 2 x underwater on 60 60sR ?' and '100 100 sculling'. Proves a
// copied line drops a trailing '?', a rest that repeats the send-off, and a doubled distance -- and leaves real rests alone.
const assert=require('node:assert/strict');const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','engines','session-methodology.js'),'utf8');
const i=src.indexOf('function tidyOwn'),j=src.indexOf('function splitSections');assert.ok(i>0&&j>i,'tidyOwn sits before splitSections');
const tidyOwn=new Function(`${src.slice(i,j)};return tidyOwn;`)();
assert.equal(tidyOwn('  4 x 25 Choice 2 x 15m max; 2 x underwater on 60 60sR ?'),'  4 x 25 Choice 2 x 15m max; 2 x underwater on 60');
assert.equal(tidyOwn('  100 100 sculling'),'  100 sculling');
assert.equal(tidyOwn('8 x 50 @ 1:00 60sR'),'8 x 50 @ 1:00');
assert.equal(tidyOwn('8 x 50 @ 1:00 20sR'),'8 x 50 @ 1:00 20sR','a real rest stays');
assert.equal(tidyOwn('400 Free'),'400 Free');
assert.equal(tidyOwn("  450 (200 I'm, 100 #1, 150 fr"),'  450 (200 IM, 100 #1, 150 fr)','I\'m is IM; the open bracket is closed');
assert.match(src,/cur\.lines\.push\(tidyOwn\(l\)\)/,'copied lines go through tidyOwn');
console.log('OWN_COPY_TIDY_PASS');
