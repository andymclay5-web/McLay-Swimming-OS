'use strict';
// 7 Dec 2026 (Andy, poolside): "Raphael's ... there was no link to the racing in the weekend" and "the voice notes are
// not transcribing ... needs to actually just be bullet point notes rather than the whole transcription".
// 1. Meet programme names find the roster swimmer: "Raphael Adams" -> roster "Raphael", "Zakhar Voinov" -> "Zakhar
//    Voynov", "Mykhail Mercer-Clark" -> "Mykhail Mercer-Clark (T)", "Conor Fischer S7/Sb7/Sm7" -> "Conor Fischer".
//    A first name alone never takes a name that another swimmer also has.
// 2. Voice uploads are named from their real type (iPhone audio/mp4 was sent as .webm and refused), and poolside
//    voice notes ask for short bullet notes, keeping the full transcript as evidence.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('engines/meet-program-ba.js','utf8');
const pick=(start,end)=>{const a=src.indexOf(start),b=src.indexOf(end,a);assert.ok(a>=0&&b>a,start);return src.slice(a,b);};
const helpers=[
  "const txt=v=>String(v??'').replace(/\\s+/g,' ').trim();",
  "const norm=v=>txt(v).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();",
  pick('const firstLast=','function matchAthleteName'),
  pick('function matchAthleteName','  function deckRaceFor'),
  pick('const squash=','  // 6 Dec 2026'),
].join('\n');
const roster=[
  {id:'athlete-raphael',full_name:'Raphael'},
  {id:'athlete-zakhar-voynov',full_name:'Zakhar Voynov'},
  {id:'athlete-mykhail-mercer-clark-t',full_name:'Mykhail Mercer-Clark (T)'},
  {id:'athlete-conor-fischer',full_name:'Conor Fischer'},
  {id:'athlete-matthew-kofoed',full_name:'Matthew Kofoed'},
  {id:'athlete-matthew-robertson',full_name:'Matthew Robertson'},
  {id:'athlete-luke-thompson',full_name:'Luke Thompson'},
];
const ctx={M:{state:{athletes:roster}},String,Number,Array,Math};vm.createContext(ctx);vm.runInContext(helpers+';this.match=matchAthleteName;',ctx);
const id=n=>ctx.match(n)?.id||null;
assert.equal(id('Raphael Adams'),'athlete-raphael');
assert.equal(id('Zakhar Voinov'),'athlete-zakhar-voynov');
assert.equal(id('Mykhail Mercer-Clark'),'athlete-mykhail-mercer-clark-t');
assert.equal(id('Mercer-Clark, Mykhail'),'athlete-mykhail-mercer-clark-t');
assert.equal(id('Conor Fischer S7/Sb7/Sm7'),'athlete-conor-fischer');
assert.equal(id('Matthew Kofoed S18/Sb18/Sm18'),'athlete-matthew-kofoed');
assert.equal(id('Luke Thompson'),'athlete-luke-thompson');
assert.equal(id('Matthew Smith'),null,'two Matthews -- a first name alone never picks one');
assert.equal(id('Luke Brown'),null,'a different surname is a different swimmer');
assert.equal(id('Raphael'),'athlete-raphael');
// a race note that found nobody is linked once the name matches; checked once per open on the owner's phone
assert.match(src,/if\(cap&&aid&&!cap\.athlete_id\)\{cap\.athlete_id=aid;cap\.athlete_ids=\[aid\];\}/);
assert.match(src,/const tick=\(\)=>\{try\{relinkRaceNotes\(\)\}catch\{\}/);

// voice: the upload name follows the real recording type
const app=fs.readFileSync('app.js','utf8');
const nameSrc=app.slice(app.indexOf('I.audioName='),app.indexOf(';I.bulletText='));
const audioName=vm.runInNewContext(`(${nameSrc.replace('I.audioName=','')})`,{String});
assert.equal(audioName({type:'audio/mp4; codecs=mp4a.40.2'},'voice-capture'),'voice-capture.m4a');
assert.equal(audioName({type:'audio/webm;codecs=opus'},'voice-capture'),'voice-capture.webm');
assert.match(app,/form\.append\('purpose',opts\.purpose\|\|'planned_session'\);form\.append\('file',blob,sourceType==='voice'\?I\.audioName\(blob,'dictated-session'\)/);
assert.match(app,/notes:Array\.isArray\(data\.notes\)\?data\.notes:\[\]/);
const v4=fs.readFileSync('v4-correct.js','utf8');
assert.match(v4,/M\.intake\.transcribe\(blob,'voice',\{purpose:'coach_voice_note'\}\)/,'capture voice notes ask for bullets');
assert.match(v4,/cap\.text_content=tr\.swimmerText\|\|tr\.noteText\|\|tr\.transcript;\s*cap\.original_text=tr\.swimmerText\?\(tr\.noteText\|\|tr\.transcript\):'';\s*cap\.transcript_text=tr\.transcript;/,'clean positive version shown; coach bullets and full transcript kept');
assert.match(v4,/C\.retryUntranscribedVoice=async/,'voice notes that failed are written up on the phone that recorded them');
assert.match(v4,/\(c\.transcript_tries\|\|0\)<3/,'never retried forever');
const router=fs.readFileSync('engines/voice-router-av.js','utf8');
assert.match(router,/form\.append\('purpose','coach_voice_note'\);form\.append\('file',blob,M\.intake\?\.audioName\?\.\(blob,'voice-capture'\)/);
assert.match(router,/text_content:\(parsed\.swimmerNotes\?\.length&&M\.intake\?\.bulletText\?\.\(parsed\.swimmerNotes\)\)\|\|/);
assert.match(src,/M\.intake\?\.audioName\?\.\(blob,'meet-commentary'\)/,'meet talk-through upload named from its type too');
// the cloud function does the same, so phones on an older build are fixed too
const fn=fs.readFileSync('supabase/functions/transcribe-capture/index.ts','utf8');
assert.match(fn,/const name = audioFilename\(blob, filename\);/);
assert.match(fn,/if \(purpose === "coach_voice_note" && sourceType !== "photo"\)/);
assert.match(fn,/Never invent or correct a name, time or number\./);assert.match(fn,/up to 2 points starting "Work on: "/);
console.log('meet names and voice notes: ok');
// coaches speak frankly; swimmers and the TV see the positive version of the same points
{const app=fs.readFileSync('app.js','utf8'),v4=fs.readFileSync('v4-correct.js','utf8'),fn=fs.readFileSync('supabase/functions/transcribe-capture/index.ts','utf8');
 const fsrc=app.slice(app.indexOf('M.forSwimmer='),app.indexOf(';/* 7 Dec 2026: an iPhone records'));const M={};vm.runInNewContext(fsrc,{M,String});
 const frank={id:'c',text_content:'• Luke poor turn, no push off wall',title:'x',swimmer_text:'• Push hard off every wall'};
 assert.equal(M.forSwimmer(frank).text_content,'• Push hard off every wall');assert.equal(M.forSwimmer(frank).title,'• Push hard off every wall');
 assert.equal(frank.text_content,'• Luke poor turn, no push off wall','coach wording untouched');
 assert.equal(M.forSwimmer({text_content:'typed',swimmer_text:''}).text_content,'typed');
 assert.match(app,/'audience','note','swimmer_text','original_text','tv_media_path'\]/,'synced to the cloud');assert.match(app,/swimmer_text:r\.swimmer_text\|\|''/,'pulled back down');
 assert.match(v4,/C\.cleanNotesSweep=async/,'typed notes tidied too');assert.match(v4,/cap\.original_text=cap\.text_content;cap\.text_content=M\.intake\.bulletText\(sw\)/,'coach words kept as original_text');assert.match(v4,/!c\.from_cloud&&!c\.capture_note&&!c\.meet_race/,'only own training notes');assert.match(app,/'swimmer_text','original_text','tv_media_path'\]/);
 for(const f of['engines/swimmer-invite-bn.js','engines/race-elements-ui.js','engines/tv-display.js'])assert.match(fs.readFileSync(f,'utf8'),/M\.forSwimmer\?M\.forSwimmer\(/,f+' uses the swimmer wording');
 assert.match(fn,/swimmer\.length !== notes\.length \|\| nums\(swimmer\) !== nums\(notes\)/,'swimmer version thrown away unless it is the same points and numbers');
 assert.match(fn,/never use "bad", "poor", "wrong", "shit"/);assert.match(fn,/if \(body\.action === "clean_note"\)/);}
console.log('frank coach notes, positive swimmer wording: ok');
