'use strict';
// 7 Dec 2026: MSOS recorded clips in the browser to get round grainy iPhone clips. 8 Dec 2026, Andy at the pool: "That
// camera is shit. Grainy, frame by frame. If you zoom ... it zooms the whole screen, so you lose your controls". Withdrawn:
// the Video button is the phone's own camera again; "Video from library" attaches a clip filmed in the Camera app at
// full quality through the same file input. The shared copy is drawn frame by frame from a player on screen so it is smooth.
const assert=require('node:assert/strict');const fs=require('node:fs');
const src=fs.readFileSync('engines/video-recorder.js','utf8'),app=fs.readFileSync('app.js','utf8');
assert.doesNotMatch(src,/getUserMedia/,'no browser camera');
assert.doesNotMatch(src,/addEventListener\('click'/,'the Video button is not intercepted');
assert.match(app,/<label class="buttonlike">Video<input id="captureVideo" type="file" accept="video\/\*" capture="environment" hidden><\/label>/,'Video opens the phone camera');
assert.match(src,/lib\.textContent='Video from library'/);assert.match(src,/pick\.accept='video\/\*'/);assert.doesNotMatch(src,/pick\.setAttribute\('capture'/,'library pick has no capture attribute');
assert.match(src,/if\(f\)R\.handTo\(video,f\)/,'library clip goes through the same input');
assert.match(src,/observe\(document\.querySelector\('#modalHost'\)/,'watches only the modal host');
assert.match(fs.readFileSync('index.html','utf8'),/id="modalHost"/);
// smooth shared copy
assert.match(app,/Media\.shrinkWith=\(blob,\{short=720,bps=3500000,/);
assert.match(app,/v\.style\.cssText='position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0\.01;/,'player on screen so the phone decodes every frame');
assert.match(app,/if\(perFrame\)v\.requestVideoFrameCallback\(draw\);else requestAnimationFrame\(draw\);/,'every decoded frame drawn');
console.log('video: phone camera, library pick, smooth copy: ok');
