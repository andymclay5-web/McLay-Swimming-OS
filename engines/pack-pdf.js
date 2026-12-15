// 15 Dec 2026 (Andy: "can i have the sessions send as a pdf attachment not just the email body?").
// Turns the swimmer's own programme pages (the same pages the Swimmer PDF / print view shows -- engines/session-print.js
// owns their content) into a PDF file on the phone: each page is drawn to a picture (vendor/html-to-image.js, MIT,
// loaded only when a PDF is made) and placed on A4 pages, a long page broken between sets, never through one.
// Owns only the file-making; never changes a session, a swimmer or what the pages say.
(function(g){'use strict';
  const M=g.MSOS4=g.MSOS4||{};const X={};
  const LIB='vendor/html-to-image.js?v=1.11.13';
  let libP=null;
  function lib(){if(g.htmlToImage)return Promise.resolve(g.htmlToImage);
    return libP||(libP=new Promise((ok,no)=>{const s=document.createElement('script');s.src=LIB;s.onload=()=>g.htmlToImage?ok(g.htmlToImage):no(new Error('PDF maker did not load'));s.onerror=()=>{libP=null;no(new Error('PDF maker could not load (offline?)'));};document.head.append(s);}));}
  const A4W=595.28,A4H=841.89;
  // a JPEG-only PDF: one image per page, scaled to the page width, top-aligned
  function pdfBytes(pages){const enc=new TextEncoder(),parts=[],offs=[];let len=0;
    const push=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);len+=b.length;};
    const obj=(n,body,stream)=>{offs[n]=len;push(`${n} 0 obj\n${body}\n`);if(stream){push('stream\n');push(stream);push('\nendstream\n');}push('endobj\n');};
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'.replace(/[\u0080-ÿ]/g,'*'));
    const n=pages.length,kids=pages.map((_,i)=>`${3+i*3} 0 R`).join(' ');
    obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
    pages.forEach((p,i)=>{const pg=3+i*3,ct=pg+1,im=pg+2;const w=A4W,h=Math.min(A4H,A4W*p.h/p.w);
      const draw=`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} 0 ${(A4H-h).toFixed(2)} cm /Im${i} Do Q`;
      obj(pg,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4W} ${A4H}] /Resources << /XObject << /Im${i} ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
      obj(ct,`<< /Length ${enc.encode(draw).length} >>`,enc.encode(draw));
      obj(im,`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`,p.jpeg);});
    const total=3+n*3,xref=len;push(`xref\n0 ${total}\n0000000000 65535 f \n${offs.slice(1,total).map(o=>`${String(o).padStart(10,'0')} 00000 n \n`).join('')}`);
    push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out=new Uint8Array(len);let k=0;for(const b of parts){out.set(b,k);k+=b.length;}return out;}
  const jpegOf=c=>{const d=c.toDataURL('image/jpeg',0.78);const bin=atob(d.slice(d.indexOf(',')+1));const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u;};
  // where a long page may break: between blocks, rounds and sets -- never through one
  // (a break before a whole block is preferred; between sets inside a block only when no block break fits)
  function cuts(node){const top=node.getBoundingClientRect().top,at=el=>Math.max(1,Math.round(el.getBoundingClientRect().top-top)-4);
    const strong=[...new Set([...node.querySelectorAll('.sp-pg-block,section,h2,h3')].map(at))].filter(y=>y>0).sort((a,b)=>a-b);
    const any=[...new Set([...node.querySelectorAll('.sp-pg-block,.sp-rounds,.sp-pg-item,.sp-pg-head,section,h2,h3')].map(at))].filter(y=>y>0).sort((a,b)=>a-b);
    return{strong,any};}
  function slice(canvas,cssW,breaks,scale){const pageH=Math.floor(cssW*A4H/A4W),H=canvas.height/scale,out=[];let y=0;
    while(y<H-2){let end=Math.min(H,y+pageH);if(end<H){const fit=l=>l.filter(b=>b>y+pageH*0.4&&b<=y+pageH);const ok=fit(breaks.strong).length?fit(breaks.strong):fit(breaks.any);if(ok.length)end=ok[ok.length-1];}
      const c=document.createElement('canvas');c.width=canvas.width;c.height=Math.max(1,Math.round((end-y)*scale));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(canvas,0,Math.round(y*scale),canvas.width,c.height,0,0,c.width,c.height);
      out.push({jpeg:jpegOf(c),w:c.width,h:c.height});y=end;}
    return out;}
  // html: the pages html from MSOS4.sessionPrint.swimmerPackHtml (one swimmer); mount: a function that puts it on the
  // page with the print styles and returns {root, pages:[.sp-pg elements], close}
  X.fromPages=async(mount,{scale=1.5,onPage}={})=>{const H=await lib();const view=mount();
    try{try{await document.fonts?.ready;}catch{}
      let fontEmbedCSS='';try{fontEmbedCSS=await Promise.race([H.getFontEmbedCSS(view.root),new Promise(r=>setTimeout(()=>r(''),4000))]);}catch{}
      const out=[];let i=0;
      for(const node of view.pages){i++;const w=node.offsetWidth||760;const canvas=await H.toCanvas(node,{pixelRatio:scale,backgroundColor:'#ffffff',cacheBust:false,...(fontEmbedCSS?{fontEmbedCSS}:{skipFonts:true})});
        out.push(...slice(canvas,w,cuts(node),canvas.width/w));try{onPage?.(i,view.pages.length);}catch{}await new Promise(r=>setTimeout(r,0));}
      return pdfBytes(out);}
    finally{try{view.close();}catch{}}};
  X.base64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(s);};
  X.pdfBytes=pdfBytes;
  M.packPdf=X;
})(globalThis);
