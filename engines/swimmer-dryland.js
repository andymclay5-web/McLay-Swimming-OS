'use strict';
// Swimmer dryland & gym logs (20 Dec 2026). Andy: "At this stage I want swimmers to be able to log their own dry land pre
// swim dry land workout, and gym sessions. This way we can see the impact on training." / "Swimmers log at this stage,
// measure of time spent but otherwise just keep it separate for now. With the ability to finetune the amount of detail we
// bring in."
//
// Owner of one thing on the coach side: reading what swimmers logged on land (supabase/20261220_swimmer_dryland_logs.sql,
// written only by the swimmer from their app). Kept apart from swim load -- it never becomes metres or a Rushton zone --
// and shown beside the pool work in the swimmer's reports. `detail` is carried untouched for later.
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const X=M.drylandLogs={build:'v4-swimmer-dryland-20261220'};
  const C=()=>M.cloud;
  const store=()=>M.state.drylandLogs||(M.state.drylandLogs={rows:[],pulledAt:0});
  const KIND={'pre-swim':'pre-swim','gym':'gym','other':'other'};
  X.pull=async()=>{const c=C();if(!c?.ready?.()||!c.org?.())return 0;let rows=[];
    try{rows=await c.fetch(`/rest/v1/msos_dryland_logs?select=id,athlete_id,logged_on,kind,minutes,note,detail,updated_at&organisation_id=eq.${encodeURIComponent(c.org())}&deleted_at=is.null&order=logged_on.desc&limit=5000`)||[];}catch{return 0;}
    if(!Array.isArray(rows))return 0;const s=store(),before=JSON.stringify(s.rows);s.rows=rows.map(r=>({id:r.id,athlete_id:r.athlete_id,logged_on:String(r.logged_on||'').slice(0,10),kind:KIND[r.kind]||'other',minutes:Number(r.minutes)||0,note:r.note||'',detail:r.detail||{}}));s.pulledAt=Date.now();X.pulledAt=s.pulledAt;
    const changed=JSON.stringify(s.rows)!==before;if(changed)M.store?.save?.(M.state);return changed?s.rows.length:0;};
  X.pullSoon=(ms=10*60e3)=>{if(Date.now()-(store().pulledAt||0)>ms)return X.pull().catch(()=>0);return Promise.resolve(0);};
  X.forAthlete=(athleteId,{from='',to=''}={})=>store().rows.filter(r=>String(r.athlete_id)===String(athleteId)&&(!from||r.logged_on>=from)&&(!to||r.logged_on<=to));
  // "Logged: pre-swim 3× · 45 min · gym 1× · 60 min · 105 min on land"
  X.summary=(athleteId,range={})=>{const rows=X.forAthlete(athleteId,range);if(!rows.length)return null;const by={};let total=0;for(const r of rows){const b=by[r.kind]||(by[r.kind]={times:0,minutes:0});b.times++;b.minutes+=r.minutes;total+=r.minutes;}
    return{total,sessions:rows.length,by,text:`${['pre-swim','gym','other'].filter(k=>by[k]).map(k=>`${k} ${by[k].times}× · ${by[k].minutes} min`).join(' · ')} · ${total} min on land`};};
})(globalThis);
