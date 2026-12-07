'use strict';
// Meet reports (7 Dec 2026). Andy: "meet reports need to be generated as soon as results are loaded or retrieved from
// swiminfo" and "Reports should be robust enough not to need approval".
//
// Owner of one thing: the report for a meet, built from what MSOS already holds -- official results (SwimInfo daily sync
// or an uploaded results file, approved on arrival) and the coach's own race notes from that meet. Nothing is stored and
// nothing needs approving: the report is worked out whenever it is opened, so it exists the moment results land and
// changes if a corrected results file comes in. It never invents a time, a place or a PB:
//   - a PB is a swim faster than every earlier official result in the same event and course before the meet started;
//   - a first swim of an event is "first time", never a PB;
//   - a swimmer or event with no result says nothing rather than guessing.
// Coach copy: everything. Swimmer copy: their own swims, and only race notes the coach shared, in the swimmer wording.
(function(g){
  const M=g.MSOS4;if(!M)return;
  const R=M.meetReport={build:'v4-meet-report-20261207'};
  const esc=v=>M.util?.escape?M.util.escape(String(v??'')):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const norm=v=>text(v).toLowerCase().replace(/^\d{4}\s+/,'').replace(/[^a-z0-9]+/g,' ').trim();
  const STROKE={free:'Freestyle',freestyle:'Freestyle',back:'Backstroke',backstroke:'Backstroke',breast:'Breaststroke',breaststroke:'Breaststroke',fly:'Butterfly',butterfly:'Butterfly',im:'IM','individual medley':'IM',medley:'IM'};
  const SHORT={Freestyle:'Free',Backstroke:'Back',Breaststroke:'Breast',Butterfly:'Fly',IM:'IM'};
  const strokeOf=v=>STROKE[text(v).toLowerCase()]||text(v);
  const courseOf=v=>{const c=String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return /^(SC|SCM|25M|SHORTCOURSE)$/.test(c)?'SCM':/^(LC|LCM|50M|LONGCOURSE)$/.test(c)?'LCM':c;};
  const clock=s=>{s=Number(s);if(!(s>0))return'—';const m=Math.floor(s/60),r=s-m*60,t=r.toFixed(2);return m?`${m}:${t.padStart(5,'0')}`:t;};
  const day=d=>{if(!d)return'';const t=new Date(`${String(d).slice(0,10)}T12:00:00Z`);return t.toLocaleDateString('en-NZ',{day:'numeric',month:'short',timeZone:'Pacific/Auckland'});};
  const addDays=(d,n)=>{const t=new Date(`${String(d).slice(0,10)}T12:00:00Z`);t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);};
  const nzToday=()=>new Date(Date.now()+13*36e5).toISOString().slice(0,10);
  const athleteOf=(id,state)=>(state?.athletes||[]).find(a=>String(a.id)===String(id))||null;
  const firstName=a=>text(a?.preferred_name||a?.full_name||'').split(' ')[0]||'Swimmer';

  // ---- every official result MSOS holds, one row per swim ----
  R.rows=(state=M.state)=>{const pools=[...(state?.resultsEventHistory||state?.results_event_history||[]),...(state?.coachResults||state?.coach_results||[]),...((state?._refs||{}).results_event_history||[])];const seen=new Set(),out=[];
    for(const r of pools){const sec=Number(r?.result_time_seconds??r?.result_seconds);const date=String(r?.result_date||'').slice(0,10);const stroke=strokeOf(r?.stroke||r?.event_stroke),dist=Number(r?.distance||r?.event_distance),course=courseOf(r?.course||r?.pool_course);
      if(!r?.athlete_id||!(sec>0)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!stroke||!dist)continue;
      const k=`${r.athlete_id}|${date}|${dist}|${stroke}|${course}|${sec.toFixed(2)}|${text(r.round).toLowerCase()}`;if(seen.has(k))continue;seen.add(k);
      const place=Number(String(r.official_place??'').match(/\d+/)?.[0])||null;
      out.push({athlete_id:String(r.athlete_id),meet:text(r.meet_name),date,distance:dist,stroke,course,seconds:sec,round:text(r.round),place});}
    return out.sort((a,b)=>a.date.localeCompare(b.date)||a.seconds-b.seconds);};

  // ---- meets: results with the same meet name, a few days apart at most ----
  R.meets=(state=M.state,{days=120}={})=>{const from=addDays(nzToday(),-days),groups=[];
    for(const r of R.rows(state)){if(!r.meet)continue;const n=norm(r.meet);let m=groups.find(x=>x.n===n&&r.date>=addDays(x.start,-1)&&r.date<=addDays(x.end,4));
      if(!m){m={n,name:r.meet,start:r.date,end:r.date,rows:[]};groups.push(m);}m.rows.push(r);if(r.date<m.start)m.start=r.date;if(r.date>m.end)m.end=r.date;}
    return groups.filter(m=>m.end>=from).map(m=>({key:`${m.n}|${m.start}`,name:m.name,start:m.start,end:m.end,swims:m.rows.length,swimmers:new Set(m.rows.map(r=>r.athlete_id)).size,course:[...new Set(m.rows.map(r=>r.course))].join('/')})).sort((a,b)=>b.end.localeCompare(a.end));};

  // ---- the coach's race notes from this meet for one swimmer ----
  function notesFor(aid,meet,state,{swimmer=false}={}){const RE=M.raceElements,out=[];
    for(const c of state?.captures||[]){const who=[...(c?.athlete_ids||[]),c?.athlete_id].filter(Boolean).map(String);if(!who.includes(String(aid)))continue;
      let m=null;try{m=RE?.meetMeta?.(c)}catch{}if(!m)continue;const d=String(c.created_at||'').slice(0,10);
      const sameMeet=(m.meet&&(norm(m.meet).includes(norm(meet.name))||norm(meet.name).includes(norm(m.meet))))||(d>=addDays(meet.start,-1)&&d<=addDays(meet.end,1));if(!sameMeet)continue;
      const shared=['shared','swimmer'].includes(String(c.audience||''));if(swimmer&&!shared)continue;
      const s0=m.race_summary||{},s=swimmer&&s0.swimmer?{...s0,...s0.swimmer}:s0;const list=v=>(Array.isArray(v)?v:[]).map(text).filter(Boolean);
      out.push({distance:Number(m.distance)||null,stroke:strokeOf(m.stroke),summary:text(s.summary),seen:list(s.technique),focus:list(s.focus)});}
    return out;}

  // ---- the report for one meet ----
  R.forMeet=(key,state=M.state,{athleteId=null,swimmer=false}={})=>{const all=R.rows(state),meet=R.meets(state,{days:3650}).find(m=>m.key===key);if(!meet)return null;
    const inMeet=r=>norm(r.meet)===key.split('|')[0]&&r.date>=meet.start&&r.date<=meet.end;
    const ids=[...new Set(all.filter(inMeet).map(r=>r.athlete_id))].filter(id=>!athleteId||id===String(athleteId));
    const swimmers=ids.map(id=>{const a=athleteOf(id,state)||{id,full_name:'Swimmer'};const mine=all.filter(r=>r.athlete_id===id);const before=mine.filter(r=>r.date<meet.start);
      const events=new Map();
      for(const r of mine.filter(inMeet)){const k=`${r.distance}|${r.stroke}|${r.course}`;const e=events.get(k)||{key:k,distance:r.distance,stroke:r.stroke,course:r.course,swims:[]};e.swims.push(r);events.set(k,e);}
      const ev=[...events.values()].map(e=>{const prev=before.filter(r=>`${r.distance}|${r.stroke}|${r.course}`===e.key).reduce((m,r)=>m==null||r.seconds<m?r.seconds:m,null);
        const best=e.swims.reduce((m,r)=>!m||r.seconds<m.seconds?r:m,null);const change=prev!=null?best.seconds-prev:null;
        return{event:`${e.distance} ${SHORT[e.stroke]||e.stroke}`,distance:e.distance,stroke:e.stroke,course:e.course,best:best.seconds,place:best.place,round:best.round,rounds:e.swims.length,
          swims:e.swims.map(r=>({seconds:r.seconds,round:r.round,place:r.place,date:r.date})),prevBest:prev,change,pb:prev!=null&&change<0,first:prev==null,pct:prev?change/prev*100:null};}).sort((x,y)=>x.distance-y.distance||x.stroke.localeCompare(y.stroke));
      const notes=notesFor(id,meet,state,{swimmer});
      return{athlete:{id,name:text(a.full_name),first:firstName(a)},events:ev,pbs:ev.filter(e=>e.pb).length,firsts:ev.filter(e=>e.first).length,notes,focus:[...new Set(notes.flatMap(n=>n.focus))].slice(0,3)};}).sort((x,y)=>y.pbs-x.pbs||x.athlete.name.localeCompare(y.athlete.name));
    const evs=swimmers.flatMap(s=>s.events.map(e=>({...e,who:s.athlete})));const compared=evs.filter(e=>e.prevBest!=null);
    const team={swimmers:swimmers.length,swims:evs.reduce((n,e)=>n+e.rounds,0),events:evs.length,pbs:evs.filter(e=>e.pb).length,compared:compared.length,firsts:evs.filter(e=>e.first).length,
      topDrops:compared.filter(e=>e.pb).sort((x,y)=>x.pct-y.pct).slice(0,5)};
    team.story=storyOf(meet,team,swimmers);
    return{meet,team,swimmers};};

  // Rule-written: counts and named PBs only, so it can never claim something the results don't show.
  function storyOf(meet,team,swimmers){if(!team.events)return'No results for our swimmers at this meet yet.';
    const bits=[`${team.swimmers} swimmer${team.swimmers===1?'':'s'} swam ${team.events} event${team.events===1?'':'s'} at ${meet.name}.`];
    if(team.compared)bits.push(`${team.pbs} of ${team.compared} events with an earlier time were PBs${team.compared?` (${Math.round(team.pbs/team.compared*100)}%)`:''}.`);
    if(team.firsts)bits.push(`${team.firsts} event${team.firsts===1?' was a':'s were'} first-time swim${team.firsts===1?'':'s'}.`);
    const top=team.topDrops[0];if(top)bits.push(`Biggest drop: ${top.who.first} in the ${top.event}, ${Math.abs(top.change).toFixed(2)}s faster.`);
    return bits.join(' ');}

  // ---- for a swimmer: their latest meet (results in the last 45 days) ----
  R.forSwimmer=(a,state=M.state,{days=45}={})=>{if(!a?.id)return null;const id=String(a.id);
    const m=R.meets(state,{days}).find(x=>R.rows(state).some(r=>r.athlete_id===id&&norm(r.meet)===x.key.split('|')[0]&&r.date>=x.start&&r.date<=x.end));if(!m)return null;
    const rep=R.forMeet(m.key,state,{athleteId:id,swimmer:true});const s=rep?.swimmers?.[0];if(!s)return null;
    return{meet:{name:m.name,start:m.start,end:m.end,course:m.course},events:s.events.map(e=>({event:e.event,course:e.course,seconds:e.best,place:e.place,rounds:e.rounds,pb:e.pb,first:e.first,change:e.change,prevBest:e.prevBest})),pbs:s.pbs,firsts:s.firsts,
      notes:s.notes.map(n=>({event:n.distance?`${n.distance} ${SHORT[n.stroke]||n.stroke}`:'',summary:n.summary,seen:n.seen.slice(0,4),focus:n.focus.slice(0,3)})),focus:s.focus,story:swimmerStory(s,m)};};
  function swimmerStory(s,m){const b=[`You swam ${s.events.length} event${s.events.length===1?'':'s'} at ${m.name}.`];
    if(s.pbs)b.push(`${s.pbs} PB${s.pbs===1?'':'s'}${s.events.filter(e=>e.pb).length?` — ${s.events.filter(e=>e.pb).map(e=>e.event).join(', ')}`:''}.`);
    if(s.firsts)b.push(`${s.firsts} first-time swim${s.firsts===1?'':'s'}, so you have a time to beat next time.`);
    if(s.focus.length)b.push(`Taking back to training: ${s.focus.join('; ')}.`);return b.join(' ');}

  // ---- coach view (Hub > Reports > Meets) ----
  const chg=e=>e.first?'<em class="mr-first">first time</em>':e.change==null?'':`<em class="${e.pb?'mr-pb':'mr-slow'}">${e.change<0?'−':'+'}${Math.abs(e.change).toFixed(2)}</em>`;
  R.coachHtml=(state=M.state,key='')=>{const list=R.meets(state);if(!list.length)return'<p class="muted">No meet results in the last four months yet. They arrive each morning from SwimInfo, or from a results file added under Input data.</p>';
    const pick=list.find(m=>m.key===key)||list[0];const rep=R.forMeet(pick.key,state);
    return`<label class="hp-pick">Meet<select data-hp-meet>${list.map(m=>`<option value="${esc(m.key)}"${m.key===pick.key?' selected':''}>${esc(m.name)} · ${esc(day(m.start))}</option>`).join('')}</select></label>
      <h3>${esc(pick.name)}</h3><p class="muted">${esc([day(pick.start)+(pick.end!==pick.start?` – ${day(pick.end)}`:''),pick.course].filter(Boolean).join(' · '))}</p>
      <p>${esc(rep.team.story)}</p>
      <div class="mr-team"><div><b>${rep.team.swimmers}</b><span>swimmers</span></div><div><b>${rep.team.events}</b><span>events</span></div><div><b>${rep.team.pbs}</b><span>PBs</span></div><div><b>${rep.team.firsts}</b><span>first swims</span></div></div>
      ${rep.swimmers.map(s=>`<details class="mr-swimmer"><summary><b>${esc(s.athlete.name)}</b><span>${s.events.length} event${s.events.length===1?'':'s'}${s.pbs?` · ${s.pbs} PB${s.pbs===1?'':'s'}`:''}</span></summary>
        ${s.events.map(e=>`<div class="mr-row"><span>${esc(e.event)} <small>${esc([e.course,e.round,e.place?`${e.place}${ord(e.place)}`:''].filter(Boolean).join(' · '))}</small></span><b>${esc(clock(e.best))}</b>${chg(e)}</div>`).join('')}
        ${s.notes.length?`<div class="mr-notes">${s.notes.map(n=>`<p><b>${esc(n.distance?`${n.distance} ${SHORT[n.stroke]||n.stroke}`:'Race')}</b> ${esc([n.summary,...n.seen].filter(Boolean).join(' · '))}${n.focus.length?`<br><small>Work on: ${esc(n.focus.join('; '))}</small>`:''}</p>`).join('')}</div>`:''}</details>`).join('')}`;};
  const ord=n=>{const v=n%100;return v>=11&&v<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th';};
  R.clock=clock;R.ord=ord;
  try{const css=`.mr-team{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0}.mr-team div{background:var(--card-2,#f3f5f8);border-radius:10px;padding:8px;text-align:center}.mr-team b{display:block;font-size:20px}.mr-team span{font-size:12px;opacity:.75}
.mr-swimmer{border-top:1px solid rgba(0,0,0,.08);padding:6px 0}.mr-swimmer summary{display:flex;justify-content:space-between;gap:8px;cursor:pointer}.mr-swimmer summary span{opacity:.75;font-size:13px}
.mr-row{display:grid;grid-template-columns:1fr auto auto;gap:8px;align-items:baseline;padding:4px 0}.mr-row small{opacity:.7}.mr-row em{font-style:normal;font-size:12px;border-radius:6px;padding:1px 6px}
.mr-pb{background:#d9f5e3;color:#11683a}.mr-slow{opacity:.6}.mr-first{background:#e6eefb;color:#1f4fa3}.mr-notes p{margin:6px 0;font-size:14px}`;
    if(typeof document!=='undefined'&&document.head){const s=document.createElement('style');s.textContent=css;document.head.appendChild(s);}}catch{}
})(globalThis);
