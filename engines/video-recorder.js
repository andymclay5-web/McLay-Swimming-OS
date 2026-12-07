'use strict';
// 7 Dec 2026 (Andy, after poolside with Kaleb and Jordan on iPhones: "when they take videos, real grainy and fuzzy
// ... they're good enough to kind of see, but it's not the quality we want to be sharing"). The Video button used the
// phone's own file picker with capture="environment". On an iPhone that opens Safari's built-in camera, which saves the
// clip at a low "medium" quality before MSOS ever sees it -- nothing later can put the detail back.
// MSOS now records the clip itself: back camera, 1080p asked for, high bitrate, H.264/MP4 where the phone can make it.
// The recording is handed to the exact same save path as before (title, swimmer link, local-first save, upload), by
// placing it in the same file input, so nothing downstream changes. "Choose from library" still opens the phone's own
// picker. A phone that cannot record in the browser gets the old picker, unchanged.
(function(g){
  const M=g.MSOS4;if(!M||typeof document==='undefined')return;
  const R=M.videoRecorder={build:'v4-video-recorder-20261207'};
  const BPS=8000000;
  R.supported=()=>!!(g.navigator?.mediaDevices?.getUserMedia&&g.MediaRecorder&&typeof g.DataTransfer==='function'&&typeof g.File==='function');
  R.pickType=()=>{for(const t of['video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm']){try{if(MediaRecorder.isTypeSupported(t))return t;}catch{}}return'';};
  R.extFor=type=>/mp4/.test(type||'')?'mp4':'webm';
  // Hands a recorded clip to the capture input exactly as if the phone's picker had chosen it.
  R.handTo=(input,blob)=>{const type=(blob.type||'video/mp4').split(';')[0];const file=new File([blob],`clip-${Date.now()}.${R.extFor(type)}`,{type});const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;
    if(typeof input.onchange==='function')input.onchange({target:input,currentTarget:input});else input.dispatchEvent(new Event('change',{bubbles:true}));return file;};
  function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
  R.open=input=>{
    const wrap=el('div','mvr-backdrop'),video=el('video','mvr-preview'),bar=el('div','mvr-bar'),status=el('div','mvr-status','Starting camera…');
    const rec=el('button','mvr-rec','● Record'),use=el('button','mvr-use','Use clip'),retake=el('button','mvr-retake','Retake'),lib=el('button','mvr-lib','Choose from library'),close=el('button','mvr-close','Cancel');
    [rec,use,retake,lib,close].forEach(b=>b.type='button');use.hidden=true;retake.hidden=true;
    video.muted=true;video.playsInline=true;video.setAttribute('playsinline','');video.autoplay=true;
    bar.append(lib,rec,retake,use,close);wrap.append(video,status,bar);document.body.appendChild(wrap);
    let stream=null,recorder=null,chunks=[],clip=null,clipUrl='',t0=0,tick=0;const type=R.pickType();
    const stop=()=>{try{recorder&&recorder.state!=='inactive'&&recorder.stop();}catch{}try{stream?.getTracks().forEach(t=>t.stop());}catch{}clearInterval(tick);};
    const done=()=>{stop();if(clipUrl)URL.revokeObjectURL(clipUrl);wrap.remove();};
    const live=()=>{if(clipUrl){URL.revokeObjectURL(clipUrl);clipUrl='';}video.removeAttribute('src');video.srcObject=stream;video.muted=true;video.controls=false;video.play().catch(()=>{});};
    const fallback=why=>{done();input.dataset.mvrBypass='1';try{input.click();}finally{setTimeout(()=>{delete input.dataset.mvrBypass;},0);}if(why)M.toast?.(why);};
    lib.onclick=()=>fallback('');
    close.onclick=done;
    retake.onclick=()=>{clip=null;use.hidden=true;retake.hidden=true;rec.hidden=false;lib.hidden=false;status.textContent='Ready';live();};
    use.onclick=()=>{if(!clip)return;const blob=clip;done();R.handTo(input,blob);};
    rec.onclick=()=>{
      if(recorder&&recorder.state==='recording'){recorder.stop();return;}
      chunks=[];try{recorder=type?new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:BPS}):new MediaRecorder(stream,{videoBitsPerSecond:BPS});}catch{try{recorder=new MediaRecorder(stream);}catch(e){return fallback('This phone cannot record here -- opening the camera instead.');}}
      recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
      recorder.onstop=()=>{clearInterval(tick);rec.textContent='● Record';rec.classList.remove('on');const t=(recorder.mimeType||type||'video/mp4');clip=new Blob(chunks,{type:t.split(';')[0]});
        if(!clip.size){status.textContent='Nothing was recorded -- try again';return;}
        clipUrl=URL.createObjectURL(clip);video.srcObject=null;video.src=clipUrl;video.muted=false;video.controls=true;video.play().catch(()=>{});
        rec.hidden=true;lib.hidden=true;use.hidden=false;retake.hidden=false;status.textContent=`${Math.round((Date.now()-t0)/1000)}s clip · ${(clip.size/1048576).toFixed(1)} MB`;};
      recorder.start(1000);t0=Date.now();rec.textContent='■ Stop';rec.classList.add('on');lib.hidden=true;
      tick=setInterval(()=>{status.textContent=`Recording ${Math.round((Date.now()-t0)/1000)}s`;},500);status.textContent='Recording 0s';
    };
    navigator.mediaDevices.getUserMedia({audio:true,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}}})
      .then(s=>{stream=s;if(!wrap.isConnected){stop();return;}live();const st=s.getVideoTracks()[0]?.getSettings?.()||{};status.textContent=st.width?`Ready · ${Math.max(st.width,st.height)}×${Math.min(st.width,st.height)}`:'Ready';})
      .catch(()=>fallback('Camera was not available here -- opening the phone camera instead.'));
    return wrap;
  };
  // Every Video button (capture screen, sticky Video) ends in a click on #captureVideo -- catch it there.
  document.addEventListener('click',e=>{
    const input=e.target;if(!input||input.id!=='captureVideo'||input.dataset.mvrBypass==='1'||!R.supported())return;
    e.preventDefault();e.stopPropagation();R.open(input);
  },true);
  const css=`.mvr-backdrop{position:fixed;inset:0;z-index:99999;background:#000;display:flex;flex-direction:column}
.mvr-preview{flex:1;width:100%;min-height:0;object-fit:contain;background:#000}
.mvr-status{color:#fff;text-align:center;font:600 15px system-ui;padding:6px}
.mvr-bar{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:10px 10px calc(14px + env(safe-area-inset-bottom))}
.mvr-bar button{font:700 16px system-ui;border:0;border-radius:999px;padding:14px 18px;background:#2b2f36;color:#fff}
.mvr-bar .mvr-rec{background:#d62828;min-width:120px}.mvr-bar .mvr-rec.on{background:#fff;color:#d62828}
.mvr-bar .mvr-use{background:#1f9d55}.mvr-bar [hidden]{display:none}`;
  try{const s=document.createElement('style');s.textContent=css;document.head.appendChild(s);}catch{}
})(globalThis);
