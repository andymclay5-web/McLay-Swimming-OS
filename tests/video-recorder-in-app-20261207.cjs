'use strict';
// 7 Dec 2026 (Andy: iPhone videos from Kaleb and Jordan "real grainy and fuzzy ... not the quality we want to be
// sharing"). The Video button no longer hands recording to Safari's built-in camera (which saves at low quality);
// MSOS records the clip itself at 1080p / 8 Mbit/s and passes it to the same save path through the same file input.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('engines/video-recorder.js','utf8');
assert.match(src,/width:\{ideal:1920\},height:\{ideal:1080\}/,'asks for 1080p');
assert.match(src,/const BPS=8000000;/,'high bitrate');
assert.match(src,/facingMode:\{ideal:'environment'\}/,'back camera');
assert.match(src,/input\.files=dt\.files;/,'the clip goes into the same file input, so title, swimmer link and local-first save are unchanged');
assert.match(src,/lib\.onclick=\(\)=>fallback\(''\)/,'library pick still available');
assert.match(src,/\.catch\(\(\)=>fallback\(/,'no camera here -> the phone picker as before');
assert.match(src,/input\.id!=='captureVideo'\|\|input\.dataset\.mvrBypass==='1'\|\|!R\.supported\(\)/,'only the Video input, only where recording works');
// loaded by the app and cached offline
const index=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');
assert.match(index,/<script src="engines\/video-recorder\.js\?v=[^"]+" defer><\/script>/);
assert.match(sw,/'\.\/engines\/video-recorder\.js\?v=[^']+'/);
// handTo puts the clip in the input and fires its change handler
const seen=[];
class DT{constructor(){this.items={add:f=>{this.files=[f]}}}}
class F{constructor(parts,name,o){this.name=name;this.type=o.type;this.size=parts[0].size}}
const doc={addEventListener(){},createElement:()=>({}),head:{appendChild(){}}};
const g={MSOS4:{},DataTransfer:DT,File:F,navigator:{},Event:class{}};
const ctx={globalThis:g,document:doc,DataTransfer:DT,File:F,Date,setTimeout,clearInterval,setInterval,URL:{}};
vm.createContext(ctx);vm.runInContext(src.replace('(globalThis);','(globalThis);'),ctx);
const R=g.MSOS4.videoRecorder;assert.ok(R);
const input={onchange:e=>seen.push(e.target.files[0])};
const f=R.handTo(input,{type:'video/mp4;codecs=avc1',size:9});
assert.equal(seen.length,1);assert.equal(seen[0],f);assert.match(f.name,/^clip-\d+\.mp4$/);assert.equal(f.type,'video/mp4');
assert.equal(R.extFor('video/webm;codecs=vp8'),'webm');
console.log('video recorder in app: ok');
