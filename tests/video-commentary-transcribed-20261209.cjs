'use strict';
// 9 Dec 2026 (Andy: "This transcription from the video isn't working. Jordan's phone said did not transcribe ...
// Mine didn't even say anything about a transcription"). Training videos were never written up. The sound is taken
// from the original clip (the kept copy has none), turned into a small WAV, written up like a voice note, and the
// clean note goes under the video's title. No speech is said plainly.
const assert=require('node:assert/strict');const fs=require('node:fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});const errors=[];try{
  const p=await (await b.newContext({serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.correct?.transcribeVideoCapture,{timeout:30000});
  const r=await p.evaluate(async()=>{const M=window.MSOS4,C=M.correct;
    // a 1-second 44.1 kHz stereo tone as the "original clip"
    const sr=44100,n=sr,ch=2,view=new DataView(new ArrayBuffer(44+n*ch*2)),w=(o,t)=>{for(let i=0;i<t.length;i++)view.setUint8(o+i,t.charCodeAt(i));};
    w(0,'RIFF');view.setUint32(4,36+n*ch*2,true);w(8,'WAVE');w(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,ch,true);view.setUint32(24,sr,true);view.setUint32(28,sr*ch*2,true);view.setUint16(32,ch*2,true);view.setUint16(34,16,true);w(36,'data');view.setUint32(40,n*ch*2,true);
    for(let i=0;i<n;i++)for(let c=0;c<ch;c++)view.setInt16(44+(i*ch+c)*2,Math.round(Math.sin(i/10)*8000),true);
    const original=new Blob([view],{type:'video/quicktime'});
    const wav=await C.videoAudioWav(original);const head=new Uint8Array(await wav.arrayBuffer()).slice(0,44),dv=new DataView(head.buffer);
    let sent=null;M.intake.transcribe=async(blob,src,opts)=>{sent={type:blob.type,src,purpose:opts?.purpose};return{rawText:'Archie good streamline off the wall, work on the breakout',notes:['Good streamline off the wall','Work on: breakout'],swimmerNotes:['Great streamline off the wall','Next: a stronger breakout']};};
    const cap={id:'cap-v1',capture_type:'video',title:'Archie turns',text_content:'Archie turns',created_at:new Date().toISOString()};M.state.captures=[cap];
    const kept=await C.keepVideoAudio(cap,original);const res=await C.transcribeVideoCapture(cap,{wav:kept});
    M.intake.transcribe=async()=>({rawText:''});const cap2={id:'cap-v2',capture_type:'video',title:'',text_content:'',created_at:new Date().toISOString()};M.state.captures.push(cap2);
    const res2=await C.transcribeVideoCapture(cap2,{wav:kept});
    M.intake.transcribe=async()=>({rawText:'Archie nice turn',notes:['Nice turn'],swimmerNotes:['Great turn'],swimmers:[{name:'Archie',times_seconds:[]}]});
    M.state.athletes=[{id:'ar',full_name:'Archie Cave',active:true},{id:'lu',full_name:'Luke Thompson',active:true}];
    const cap3={id:'cap-v3',capture_type:'video',title:'',text_content:'',created_at:new Date().toISOString()};const cap4={id:'cap-v4',capture_type:'video',athlete_id:'lu',athlete_ids:['lu'],title:'',text_content:'',created_at:new Date().toISOString()};M.state.captures.push(cap3,cap4);
    await C.transcribeVideoCapture(cap3,{wav:kept});await C.transcribeVideoCapture(cap4,{wav:kept});
    return{named:[cap3.athlete_id,cap3.named_by_voice],kept4:cap4.athlete_ids,riff:String.fromCharCode(...head.slice(0,4)),rate:dv.getUint32(24,true),channels:dv.getUint16(22,true),bytes:wav.size,sent,res,text:cap.text_content,orig:cap.original_text,audioKept:!!cap.audio_media_id,res2,noSpeech:cap2.no_speech};});
  assert.equal(r.riff,'RIFF');assert.equal(r.rate,16000,'16 kHz');assert.equal(r.channels,1,'mono');assert.ok(r.bytes<40000,'small: '+r.bytes);
  assert.equal(r.sent.type,'audio/wav');assert.equal(r.sent.purpose,'coach_voice_note','written up like a voice note');
  assert.equal(r.res,'ok');assert.equal(r.text,'Archie turns\n• Great streamline off the wall\n• Next: a stronger breakout','title, then the clean note');
  assert.match(r.orig,/Work on: breakout/,"coach's own bullets kept");assert.ok(r.audioKept,'sound kept on the phone for a retry');
  assert.deepEqual(r.named,['ar',true],'a group clip is filed to the swimmer named on it');assert.deepEqual(r.kept4,['lu'],'a tagged clip keeps its swimmer');
  assert.equal(r.res2,'no-speech');assert.equal(r.noSpeech,true);
  const ui=fs.readFileSync('engines/capture-ui.js','utf8');assert.match(ui,/keepVideoAudio\(cap,file\)/,'sound taken from the original clip, not the smaller copy');assert.match(ui,/no speech heard on it/);
  assert.deepEqual(errors,[],errors.join('\n'));console.log('VIDEO_COMMENTARY_TRANSCRIBED_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
