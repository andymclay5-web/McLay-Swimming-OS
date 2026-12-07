'use strict';
// Video capture (7-8 Dec 2026).
// 7 Dec: iPhone clips from Kaleb and Jordan were "real grainy and fuzzy", so MSOS recorded clips itself in the browser.
// 8 Dec, Andy at the pool, first use: "That camera is shit. Grainy, frame by frame. If you zoom ... it zooms the whole
// screen, so you lose your controls". A browser camera gets none of the phone camera's own processing (low-light
// clean-up, stabilisation, smooth frame rate, proper zoom), so it was worse, not better. Withdrawn: the Video button
// opens the phone's own camera again, exactly as before.
// What stays from the 7 Dec work: "Video from library". A clip filmed in the phone's own Camera app (full quality, with
// its own zoom and controls) can be attached afterwards -- on an iPhone this keeps the camera's quality, where the
// in-app camera picker saves a lower-quality copy. It goes into the same file input as the Video button, so the
// title, swimmer link and local-first save are exactly the same.
(function(g){
  const M=g.MSOS4;if(!M||typeof document==='undefined')return;
  const R=M.videoRecorder={build:'v4-video-library-20261208',recordsInApp:false};
  R.extFor=type=>/mp4|quicktime|mov/.test(type||'')?(/quicktime|mov/.test(type||'')?'mov':'mp4'):'webm';
  // Hands a chosen clip to the capture input exactly as if the Video button's picker had chosen it.
  R.handTo=(input,file)=>{const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;
    if(typeof input.onchange==='function')input.onchange({target:input,currentTarget:input});else input.dispatchEvent(new Event('change',{bubbles:true}));return file;};
  // Add "Video from library" beside the Video button whenever the capture screen is drawn.
  R.addLibraryButton=root=>{const video=(root||document).querySelector('#captureVideo');if(!video||typeof DataTransfer!=='function')return false;
    const label=video.closest('label');if(!label||label.parentElement?.querySelector('[data-video-library]'))return false;
    const lib=document.createElement('label');lib.className=label.className||'buttonlike';lib.setAttribute('data-video-library','');lib.textContent='Video from library';
    const pick=document.createElement('input');pick.type='file';pick.accept='video/*';pick.hidden=true;lib.appendChild(pick);
    pick.addEventListener('change',()=>{const f=pick.files?.[0];if(f)R.handTo(video,f);pick.value='';});
    label.insertAdjacentElement('afterend',lib);return true;};
  try{new MutationObserver(()=>{const h=document.querySelector('#modalHost');if(h&&h.querySelector('#captureVideo'))R.addLibraryButton(h);}).observe(document.querySelector('#modalHost')||document.body,{childList:true,subtree:true});}catch{}
})(globalThis);
