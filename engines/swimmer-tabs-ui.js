'use strict';
(function(g){
  const M=g.MSOS4;if(!M?.ui||!M?.state)return;
  const U=M.util||{},S=M.swimmerTabsUI={build:'v4-swimmer-deck-only-20260824cp'};
  const text=v=>U.text?U.text(v):String(v??'').replace(/\s+/g,' ').trim();
  const esc=v=>U.escape?U.escape(String(v??'')):String(v??'');
  const norm=v=>text(v).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const currentSession=()=>M.currentSession?.()||null;
  function openAthlete(ath){
    if(!ath)return;
    M.state.settings.selectedAthleteId=ath.id;
    M.state.settings.loopAthleteTab='performance';
    try{M.storageEngine?.saveUi?.(M.state);}catch{}
    if(M.state.settings.view==='athletes')M.ui.renderAthletes?.();
    else if(M.navigationEngine?.go)M.navigationEngine.go('athletes',{restore:false});
    else M.nav?.show?.('athletes',{restoreScroll:false});
  }
  // 14 Dec 2026 (Andy: "Why is there a here and here now in the board here now is relevant don't know where here comes from"):
  // the header's "Here" strip duplicated the Board's own "Here now" list (engines/coach-loop-ui.js) and only redrew on a
  // Roll/session event, so it went stale (4 names while 18 were on Roll). Retired: "Here now" is the one list.
  function install(){document.querySelector('[data-msos-deck-athletes]')?.remove();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
  S.openAthlete=openAthlete;
})(globalThis);
