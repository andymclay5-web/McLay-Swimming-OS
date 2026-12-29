// 30 Dec 2026 (Andy, screenshot of "While you were away" on the dark Board: "Can't read this"): pop-ups keep dark text
// on their light cards while the Board is dark.
const assert=require('node:assert/strict');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage({viewport:{width:390,height:844}});
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.ui?.modal&&window.MSOS4?.navigationEngine,{timeout:40000});
  const r=await p.evaluate(async()=>{const M=window.MSOS4;M.navigationEngine.go('board',{restore:false});await new Promise(r=>setTimeout(r,500));
    M.ui.modal('While you were away','<section class="page-card"><b>Seth Knights · Keep connection</b><p>Getting better</p></section>','<button>Got it</button>');await new Promise(r=>setTimeout(r,200));
    const lum=c=>{const m=c.match(/\d+/g).map(Number);return 0.2126*m[0]+0.7152*m[1]+0.0722*m[2];};const bgOf=el=>{let bg='rgba(0, 0, 0, 0)';while(el&&/rgba\(0, 0, 0, 0\)|transparent/.test(bg)){bg=getComputedStyle(el).backgroundColor;el=el.parentElement;}return bg;};
    return{dark:document.body.dataset.msosView==='board'&&document.body.dataset.boardTheme!=='classic',gaps:['#modalHost h2','#modalHost b','#modalHost p'].map(s=>{const el=document.querySelector(s);return Math.abs(lum(getComputedStyle(el).color)-lum(bgOf(el)));})};});
  assert.ok(r.dark,'the Board is dark');for(const g of r.gaps)assert.ok(g>120,`pop-up text readable (contrast gap ${Math.round(g)})`);
  console.log('BOARD_DARK_POPUPS_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
