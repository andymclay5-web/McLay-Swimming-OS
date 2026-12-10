'use strict';
(function(g){
  const M=g.MSOS4,E=g.MSOSEngines;if(!M||!E?.Modification)return;
  const BUILD='v4-board-mod-volume-20261210-no-self-loop',text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const dist=n=>n?.kind==='set'?Math.max(1,Number(n.reps)||1)*(Number(n.distance)||0):n?.kind==='group'?Math.max(1,Number(n.rounds)||1)*(n.items||[]).reduce((s,x)=>s+dist(x),0):0;
  function adaptedNode(n,a,s){if(n?.kind==='set')return E.Modification.adaptItem(n,a,M.state,s);if(n?.kind==='group')return E.Modification.adaptGroup?E.Modification.adaptGroup(n,a,M.state,s):{...n,items:(n.items||[]).map(x=>adaptedNode(x,a,s))};return n;}
  function blockVolume(b,a,s){return(b?.items||[]).reduce((sum,n)=>sum+dist(adaptedNode(n,a,s)),0);}
  function modifiedAthletes(){const present=M.ui?.presentAthletes?.()||[],explicit=M.ui?.modifiedAthletes?.();return Array.isArray(explicit)&&explicit.length?explicit:present.filter(a=>Number(E.Modification.profile(a,M.state).ratio)<.98||text(a.modifications));}
  // 10 Dec 2026 (audit: 182 freezes in 7 days, most on the Board while it just sat open): paint() removed and re-added
  // its own tag on every run, the observer below saw that as a Board change and asked for another paint -- an endless
  // loop recomputing every modified swimmer's whole session every frame (measured: 720 re-inserts in 3s on an idle
  // Board). Now a block's tag only changes when its text changes, the observer ignores this file's own tags, at most
  // one paint is queued, and a block's volumes are kept per (block, swimmer, load) until the block itself changes.
  const cache=new WeakMap();
  function cachedVolume(b,a,s){let m=cache.get(b);if(!m){m=new Map();cache.set(b,m);}const k=`${a.id}|${E.Modification.profile(a,M.state).ratio}|${(M.state?.adaptationOverrides||[]).length}`;if(!m.has(k))m.set(k,blockVolume(b,a,s));return m.get(k);}
  function paint(){queued=false;if(typeof document==='undefined')return;const s=M.currentSession?.();if(!s)return;const mods=modifiedAthletes();for(const el of document.querySelectorAll('.msos-board-block[data-block]')){const old=el.querySelector('[data-msos-mod-volume]');const b=(s.blocks||[]).find(x=>String(x.id)===String(el.dataset.block));let want='';if(b&&mods.length){const full=dist({kind:'group',rounds:1,items:b.items||[]}),diff=mods.map(a=>[a,cachedVolume(b,a,s)]).filter(([,v])=>v!==full);want=diff.map(([a,v])=>`${M.boardEngine?.name?.(a,mods)||text(a.full_name).split(' ')[0]} ${v.toLocaleString()}m`).join(' · ');}
    if(!want){old?.remove();continue;}if(old&&old.textContent===want)continue;const tag=old||document.createElement('small');tag.dataset.msosModVolume='1';tag.className='msos-mod-volume';tag.textContent=want;if(!old)el.querySelector('header')?.appendChild(tag);}}
  let queued=false;const ownNode=n=>n?.nodeType===1?!!n.dataset?.msosModVolume:n?.parentElement?.dataset?.msosModVolume!=null;
  function schedule(records){if(records&&records.every(r=>ownNode(r.target)||[...r.addedNodes,...r.removedNodes].length&&[...r.addedNodes,...r.removedNodes].every(ownNode)))return;if(queued)return;queued=true;requestAnimationFrame(paint);}
  function observe(){if(typeof MutationObserver==='undefined'||typeof document==='undefined')return;const host=document.querySelector('#boardView');if(!host)return;new MutationObserver(schedule).observe(host,{childList:true,subtree:true});schedule();}
  M.boardModVolume={build:BUILD,paint,blockVolume};
  if(typeof document!=='undefined'){const style=document.createElement('style');style.textContent='.msos-mod-volume{font-size:10px;line-height:1.1;opacity:.72;white-space:nowrap;grid-column:1/-1;margin-top:-2px}';document.head.appendChild(style);document.addEventListener('DOMContentLoaded',observe);}
})(globalThis);
