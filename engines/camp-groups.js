/* McLay Swimming OS — training groups that cut across squads, e.g. a camp (28 Dec 2026).
 *
 * Andy: "We might have to look at having a camp group added so we can run off my phone, give him access etc." Camp with
 * the Timaru team, 10–16 Jan 2027: "Set up for my swimmers seth, Matthew c, Matthew k, William, Irina, Molly, thomas,
 * Archie, Ashley, alexandra, Charly, Luke thwaites, awatea ... And elsie".
 *
 * A group is kept on each member as source_profile.msos_groups = [{name, from, to}], which already syncs with the swimmer
 * (app.js), so every coach's phone has the same list. A session whose squad is the group's name ("Camp") has the
 * group's members on its Roll -- only between the group's dates, so after camp nobody carries "Camp" around. Their own
 * squad, history and reports are untouched.
 */
(function(){
  'use strict';
  const M=window.MSOS4=window.MSOS4||{};
  const G=M.groups=M.groups||{};
  if(G.installed)return;G.installed=true;
  const lc=s=>String(s||'').trim().toLowerCase();
  const list=a=>Array.isArray(a?.source_profile?.msos_groups)?a.source_profile.msos_groups:[];
  const inDates=(g,date)=>!date||((!g.from||date>=g.from)&&(!g.to||date<=g.to));
  G.of=(a,date)=>list(a).filter(g=>inDates(g,date)).map(g=>g.name);
  G.inGroup=(a,name,date)=>G.of(a,date).some(n=>lc(n)===lc(name));
  G.names=(state=M.state)=>[...new Set((state?.athletes||[]).flatMap(a=>list(a).map(g=>g.name)))];
  G.members=(name,date,state=M.state)=>(state?.athletes||[]).filter(a=>a.active!==false&&G.inGroup(a,name,date));
  // Put exactly these swimmers in the group (others in it come out); each change is staged for the cloud.
  G.set=(name,{from='',to=''}={},ids=[],state=M.state)=>{const want=new Set(ids.map(String));let changed=0;
    for(const a of state?.athletes||[]){const had=list(a),mine=had.find(g=>lc(g.name)===lc(name));const keep=had.filter(g=>lc(g.name)!==lc(name));
      const next=want.has(String(a.id))?[...keep,{name,from,to}]:keep;if(JSON.stringify(next)===JSON.stringify(had))continue;
      a.source_profile={...(a.source_profile&&typeof a.source_profile==='object'?a.source_profile:{}),msos_groups:next};a.updated_at=new Date().toISOString();changed++;
      try{M.cloud?.stageAthlete?.(a,{withProfile:true})}catch{}}
    if(changed)try{M.store?.save?.()}catch{}return changed;};
})();
