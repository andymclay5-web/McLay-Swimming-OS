'use strict';
/* McLay Swimming OS — swimmer development reports (weekly and monthly).
   7 Dec 2026. Andy: "I want us to build in those report features into the swimmer facing portal. I guess I need the
   reports for individuals in my end as well" -- the reporting brief of the same day: a weekly and a monthly report for
   every swimmer, built automatically from what is already captured, measured evidence kept apart from coaching
   interpretation, missing data never read as poor performance, planned never confused with delivered.

   One owner, read-only. Every number comes from the existing owners; nothing here decides training truth:
     - what the swimmer actually completed:  MSOSArchitecture.TrainingHistory via M.swimmerTrainingBG.viewFor
       (a session with the swimmer marked here on the Roll counts as delivered -- training-history-core.js, 7 Dec)
     - energy systems:                        Rushton groups as the dosage engine names them (M.dosageEngine.groupOf)
     - races:                                 M.raceElements.results / recentRaces (official + coach results)
     - race notes from meets:                 M.raceElements.meetRace (the coach's meet race record)
     - test sets:                             M.state.trainingTestResults
     - current focus:                         M.raceElementsUI.workingOnText (coach) / portalWorkingOn (swimmer: shared only)
   The text is written by rules from those numbers (no AI), so every figure in it can be traced.
   Periods: the last COMPLETED Monday–Sunday week and the last COMPLETED calendar month, New Zealand time, each compared
   with the period before it. A part-week is never assessed. */
(function(g){
  const M=g.MSOS4;if(!M)return;
  const X=M.swimmerReport={version:'v4-swimmer-report-20270101-coach-read'};
  const TZ='Pacific/Auckland';
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nzToday=()=>new Date().toLocaleDateString('en-CA',{timeZone:TZ});
  const addDay=(d,n)=>{const t=new Date(`${d}T12:00:00Z`);t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);};
  const monday=d=>{const t=new Date(`${d}T12:00:00Z`),w=(t.getUTCDay()+6)%7;return addDay(d,-w);};
  const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const dayLabel=d=>{const t=new Date(`${d}T12:00:00Z`);return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()].slice(0,3)}`;};
  const km=m=>m>=1000?`${(m/1000).toFixed(1)} km`:`${Math.round(m)} m`;
  const num=m=>Math.round(m).toLocaleString('en-NZ');
  const clock=s=>{s=Number(s);if(!(s>0))return'';const m=Math.floor(s/60),r=(s-m*60).toFixed(2);return m?`${m}:${r.padStart(5,'0')}`:r;};
  const plural=(n,w,ws)=>`${n} ${n===1?w:(ws||w+'s')}`;

  // ---- periods ----
  X.period=(kind='week',{offset=1,today=nzToday()}={})=>{
    if(kind==='month'){const [y,m]=today.split('-').map(Number);const d=new Date(Date.UTC(y,m-1-offset,1));const start=d.toISOString().slice(0,10);const e=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0));
      return{kind,start,end:e.toISOString().slice(0,10),label:`${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`};}
    const start=addDay(monday(today),-7*offset),end=addDay(start,6);return{kind:'week',start,end,label:`Week of ${dayLabel(start)}`};};

  // ---- Rushton groups (the dosage engine's names; race pace = anaerobic power, speed = anaerobic capacity, per
  // Andy's own definitions quoted in engines/dosage.js) ----
  const GROUP_FALLBACK={'Race pace':'Anaerobic Power','Lactate tolerance':'Anaerobic Power','Lactate production':'Anaerobic Power','Speed / Max':'Anaerobic Capacity','Resisted speed':'Anaerobic Capacity','Assisted speed':'Anaerobic Capacity','Skill / Technical':'Technique'};
  const groupOf=zone=>{let gName='';try{gName=M.dosageEngine?.groupOf?.(zone)||'';}catch{}return gName||GROUP_FALLBACK[zone]||'';};
  const GROUP_ORDER=['Aerobic Capacity','Aerobic Power','Anaerobic Power','Anaerobic Capacity','Skills','Technique'];/* 1 Jan 2027: the dosage owner calls it Skills, so drill metres were counted in the total and never shown */
  const GROUP_PLAIN={'Aerobic Capacity':'aerobic base (easy and steady swimming)','Aerobic Power':'aerobic power (hard, sustained swimming)','Anaerobic Power':'race-pace work','Anaerobic Capacity':'top-end speed','Skills':'skills and technique','Technique':'skills and technique'};

  function records(a){try{return M.swimmerTrainingBG?.viewFor?.(a)?.records||[];}catch{return[];}}
  const inRange=(d,p)=>d&&d>=p.start&&d<=p.end;
  const delivered=r=>['delivered-prescription','ended-early'].includes(r.delivery);

  function trainingFor(a,p,recs){
    const mine=recs.filter(r=>inRange(String(r.date||'').slice(0,10),p));
    const done=mine.filter(delivered),missed=mine.filter(r=>r.delivery==='not-delivered');
    const metres=done.reduce((t,r)=>t+(Number(r.deliveredMetres)||0),0);
    const groups=new Map();let labelled=0;
    for(const r of done)for(const [z,m] of Object.entries(r.zones||{})){const gName=groupOf(z);const v=Number(m)||0;if(!gName||!v)continue;groups.set(gName,(groups.get(gName)||0)+v);labelled+=v;}
    // 20 Dec 2026 (Andy: detailed reporting everywhere): each zone carries its parts -- metres, share of all the work and of
    // the zone -- and race pace by race distance, from the dosage owner's one shape (dosageEngine.rushtonDetail).
    const zoneMap={},racePace={};for(const r of done){for(const [z,m] of Object.entries(r.zones||{}))zoneMap[z]=(zoneMap[z]||0)+(Number(m)||0);for(const [k,m] of Object.entries(r.racePace||{}))racePace[k]=(racePace[k]||0)+(Number(m)||0);}
    let detail=[];try{detail=M.dosageEngine?.rushtonDetail?.(zoneMap,racePace)||[];}catch{}
    // 20 Dec 2026 (Andy): dryland written in the sessions they did, beside the swimming
    let dryland='';try{const D=M.dosageEngine,dry={minutes:0,exercises:{}};for(const r of done){const s=M.state?.canonicalSessions?.[r.sessionId];const x=s&&D?.sessionDryland?D.sessionDryland(s):null;if(!x)continue;dry.minutes+=x.minutes;for(const[k,v]of Object.entries(x.exercises)){const c=dry.exercises[k]||(dry.exercises[k]={name:v.name,unit:v.unit,reps:0,times:0});c.reps+=v.reps;c.times+=v.times;}}dryland=D?.drylandText?.(dry)||'';}catch{}
    const partsFor=k=>(detail.find(d=>d.group===k||(k==='Technique'&&d.group==='Skills'))?.parts)||[];
    const strokes=new Map();for(const r of done)for(const [s,m] of Object.entries(r.strokes||{})){const v=Number(m)||0;if(v>0&&s&&s!=='Unclassified')strokes.set(s,(strokes.get(s)||0)+v);}
    const strokeTotal=[...strokes.values()].reduce((t,v)=>t+v,0);
    // 1 Jan 2027: how many sessions the swimmer's own squad ran (Roll taken), so a quiet week reads as a quiet week
    const mySquads=text(a.squad).toLowerCase().split(/[,/]+/).map(x=>x.trim()).filter(Boolean),rolled=new Set((M.state?.attendance||[]).map(r=>r.session_id||r.sessionId));
    const squadRan=Object.values(M.state?.canonicalSessions||{}).filter(s=>rolled.has(s?.id)&&inRange(String(s?.identity?.date||'').slice(0,10),p)&&(s.identity?.squads||[]).some(q=>mySquads.includes(text(q).toLowerCase()))).length;
    return{squadRan,sessions:done.length,missed:missed.length,unknown:mine.length-done.length-missed.length,metres,
      list:done.map(r=>({date:String(r.date||'').slice(0,10),title:text(r.title),metres:Number(r.deliveredMetres)||0,endedEarly:!!r.endedEarly})).sort((x,y)=>x.date.localeCompare(y.date)),
      rushton:GROUP_ORDER.filter(k=>groups.get(k)>0).map(k=>({group:k,metres:groups.get(k),pct:Math.round(100*groups.get(k)/(labelled||1)),parts:partsFor(k)})),
      labelledMetres:labelled,dryland,
      // 20 Dec 2026: what the swimmer logged on land themselves (pre-swim / gym / other, minutes) -- kept apart from swim load
      drylandLogged:(()=>{try{return M.drylandLogs?.summary?.(a.id,{from:p.start,to:p.end})?.text||'';}catch{return'';}})(),
      strokes:[...strokes.entries()].sort((x,y)=>y[1]-x[1]).slice(0,4).map(([stroke,m])=>({stroke,metres:m,pct:Math.round(100*m/(strokeTotal||1))}))};}

  const evName=r=>`${r.distance} ${r.stroke}`;
  function racesFor(a,p,state,{swimmer=false}={}){
    const R=M.raceElements;let rows=[];try{rows=R?.recentRaces?.(a,{weeks:70,state,every:true})||[];}catch{}
    const races=rows.filter(r=>inRange(r.date,p)).map(r=>({event:evName(r),course:r.course,time:clock(r.seconds),seconds:r.seconds,meet:text(r.meet),date:r.date,round:/heat|final/i.test(text(r.round))?text(r.round):'',best:r.change!=null&&r.change<0,change:r.change,first:r.change==null&&!r.lastSwum}));
    const notes=[];
    // 1 Jan 2027: one note per race (raceElements.raceRecords); the swimmer's copy uses the positive wording, and the coach's
    // "work on" only when the coach shared the note. A race with nothing recorded about it isn't listed.
    for(const r of R?.raceRecords?.(a,{from:p.start,to:p.end,state})||[]){const note=R.raceNote(r,{swimmer});if(note)notes.push({title:R.raceTitle(r),note,date:r.date,coachView:!swimmer||r.shared});}
    return{races:races.sort((x,y)=>x.date.localeCompare(y.date)||x.event.localeCompare(y.event)||y.round.localeCompare(x.round)),notes:notes.sort((x,y)=>x.date.localeCompare(y.date))};}

  function testsFor(a,p,state){
    const types=new Map((state?.trainingTestTypes||[]).map(t=>[t.id,t]));const all=(state?.trainingTestResults||[]).filter(r=>r.athlete_id===a.id&&Number(r.result_seconds)>0);
    return all.filter(r=>inRange(String(r.result_date||'').slice(0,10),p)).map(r=>{const t=types.get(r.test_type_id);const before=all.filter(x=>x.test_type_id===r.test_type_id&&String(x.result_date||'')<String(r.result_date||'')).map(x=>Number(x.result_seconds));
      const prevBest=before.length?Math.min(...before):null;return{name:text(t?.name||'Test set').replace(/^Timed /,'T'),time:clock(r.result_seconds),date:String(r.result_date||'').slice(0,10),change:prevBest!=null?Number(r.result_seconds)-prevBest:null};})
      .sort((x,y)=>x.date.localeCompare(y.date));}

  function focusFor(a,state,{swimmer=false}={}){try{
    if(swimmer){const w=M.raceElementsUI?.portalWorkingOn?.(a);return(w?.lines||[]).slice(0,3).map(l=>({head:text(l.head),body:text(l.body)}));}
    /* the coach reads the same clean cues the swimmer does (swimmer-cues.js); the older card only when there are none */const cues=M.swimmerCues?.cardLines?.(a,{limit:3})||[];if(cues.length)return cues.slice(0,3).map(l=>({head:text(l.head),body:text([l.body,l.from&&`(${l.from})`].filter(Boolean).join(' '))}));
    const w=M.raceElementsUI?.workingOnText?.(a,{state});return(w?.lines||[]).slice(0,3).map(l=>({head:text(l.head),body:text(l.body)}));}catch{return[];}}

  // ---- the plain-language summary: rules over the numbers above, nothing invented ----
  function story(a,rep){const first=text(a.preferred_name||a.full_name).split(' ')[0]||'This swimmer';const t=rep.training,lines=[];
    const when=rep.kind==='month'?'in '+rep.label:rep.kind==='range'?`between ${dayLabel(rep.start)} and ${dayLabel(rep.end)}`:'last week';
    if(!t.sessions)lines.push(`No sessions are recorded for ${first} ${when}.`);
    else{lines.push(`${first} trained ${plural(t.sessions,'time')} ${when} and swam ${km(t.metres)}.`);
      const top=t.rushton[0];if(top&&t.labelledMetres>=t.metres*0.5)lines.push(`Most of it was ${GROUP_PLAIN[top.group]||top.group.toLowerCase()} (${top.pct}% of the labelled work).`);
      const p=rep.previous;if(p&&p.sessions){const d=t.metres-p.metres;if(Math.abs(d)>=500)lines.push(`That's ${km(Math.abs(d))} ${d>0?'more':'less'} than the ${rep.kind==='month'?'month':rep.kind==='range'?'same length of time':'week'} before${d<0&&t.squadRan&&p.squadRan>t.squadRan?`; the squad ran ${plural(t.squadRan,'session')}, down from ${p.squadRan}`:''}.`);}}
    const r=rep.racing;let raced='';if(r.races.length){const meets=[...new Set(r.races.map(x=>x.meet).filter(Boolean))];const bests=r.races.filter(x=>x.best);
      raced=(`Raced ${plural(r.races.length,'time')}${meets.length?` at ${meets.join(' and ')}`:''}${bests.length?`, with ${plural(bests.length,'new best time')} (${bests.map(x=>`${x.event} ${x.time}`).join(', ')})`:''}.`);}
    const better=rep.tests.filter(x=>x.change!=null&&x.change<0);if(better.length){if(raced&&!r.races.some(x=>x.best)){lines.push(raced);raced='';}lines.push(`Test sets: ${better.map(x=>`${x.name} ${x.time}, ${Math.abs(x.change).toFixed(1)}s faster than before`).join('; ')}.`);}
    if(raced)lines.splice(r.races.some(x=>x.best)?0:lines.length,0,raced);/* best times lead */return lines;}

  // 11 Dec 2026 (Andy: "a monthly report or a season report ... all of his races and all of his trainings and what we've
  // been working on"): any date range (kind 'range', {start,end,label}), compared with the same length just before it.
  X.build=(a,{kind='week',offset=1,state=M.state,swimmer=false,today,recs,range=null}={})=>{
    let period,prevPeriod;if(range&&range.start&&range.end){kind='range';const len=Math.round((Date.parse(`${range.end}T12:00:00Z`)-Date.parse(`${range.start}T12:00:00Z`))/864e5)+1;period={kind,start:range.start,end:range.end,label:range.label||`${dayLabel(range.start)} – ${dayLabel(range.end)}`};prevPeriod={kind,start:addDay(range.start,-len),end:addDay(range.start,-1)};}
    else{period=X.period(kind,{offset,today});prevPeriod=X.period(kind,{offset:offset+1,today});}recs=recs||records(a);
    const training=trainingFor(a,period,recs),prev=trainingFor(a,prevPeriod,recs);
    const rep={kind,label:period.label,start:period.start,end:period.end,training,previous:{sessions:prev.sessions,metres:prev.metres,squadRan:prev.squadRan},
      racing:racesFor(a,period,state,{swimmer}),tests:testsFor(a,period,state),focus:focusFor(a,state,{swimmer}),builtAt:new Date().toISOString(),version:X.version};
    rep.story=story(a,rep);return rep;};

  // what the swimmer's phone gets (plain JSON; the portal has no engines)
  // one training-history pass for both periods (viewFor is the expensive step; see the 20 Sept freeze notes in swimmer-invite-bn.js)
  X.records=records;X.dayLabel=dayLabel;X.forSwimmer=(a,state=M.state,{today}={})=>{try{const recs=records(a);return{week:X.build(a,{kind:'week',state,swimmer:true,recs,today}),month:X.build(a,{kind:'month',state,swimmer:true,recs,today})};}catch{return null;}};/* 14 Dec 2026: today can be passed (its test had been reading the real date and broke when the week rolled over) */

  // ---- coach view (Coach Hub > Reports > Per swimmer) ----
  const bar=(pct)=>`<span class="srp-bar"><i style="width:${Math.max(2,Math.min(100,pct))}%"></i></span>`;
  const partsHtml=x=>(x.parts||[]).length?`<div class="srp-parts">${x.parts.map(p=>`<small>${esc(M.dosageEngine?.partText?M.dosageEngine.partText(p,x.group):`${p.label} ${p.metres}m`)}</small>`).join('')}</div>`:'';
  X.html=(a,rep,{coach=true}={})=>{if(!rep)return'';const t=rep.training;
    return`<section class="srp" data-srp="${esc(rep.kind)}"><div class="srp-head"><b>${esc(rep.kind==='month'?'Monthly report':'Weekly report')}</b><small>${esc(rep.label)} · ${esc(dayLabel(rep.start))}–${esc(dayLabel(rep.end))}</small></div>
      ${rep.story.map(l=>`<p>${esc(l)}</p>`).join('')}
      ${t.sessions?`<div class="srp-kpis"><span><b>${t.sessions}</b>sessions</span><span><b>${num(t.metres)}m</b>swum</span>${rep.previous.sessions?`<span><b>${num(rep.previous.metres)}m</b>${rep.kind==='month'?'month':'week'} before</span>`:''}</div>`:''}
      ${rep.racing.races.length?`<h5>Races <small>against the best before each swim</small></h5>${rep.racing.races.map(x=>`<div class="srp-row"><span>${esc(x.event)} <small>${esc([x.round,x.course].filter(Boolean).join(' · '))}</small></span><b>${esc(x.time)}</b>${x.best?'<em class="srp-pb">PB</em>':x.change>0?`<em>+${x.change.toFixed(2)}</em>`:x.first?`<em>first ${esc(x.course||'')}</em>`:'<em></em>'}</div>`).join('')}`:''}
      ${rep.racing.notes.length?`<h5>${coach?'Your race notes':'Race notes'}</h5>${rep.racing.notes.map(x=>`<p><b>${esc(x.title)}</b><br><span class="srp-quiet">${esc(x.note)}</span></p>`).join('')}`:''}
      ${t.rushton.length?`<h5>Energy systems <small>Rushton · share of the metres swum</small></h5>${t.rushton.map(x=>`<div class="srp-row"><span>${esc(x.group)}</span>${bar(x.pct)}<em>${x.pct}%</em></div>`).join('')}<details class="srp-more"><summary>Zones in detail</summary>${t.rushton.map(x=>`<b>${esc(x.group)}</b>${partsHtml(x)}`).join('')}</details>`:''}
      ${t.dryland||t.drylandLogged?`<h5>Dryland</h5>${t.dryland?`<p class="srp-quiet">In sessions: ${esc(t.dryland)}</p>`:''}${t.drylandLogged?`<p class="srp-quiet">Logged by the swimmer: ${esc(t.drylandLogged)}</p>`:''}`:''}
      ${t.strokes.length?`<h5>Strokes</h5><p class="srp-quiet">${t.strokes.map(x=>`${esc(x.stroke)} ${x.pct}%`).join(' · ')}</p>`:''}
      ${rep.tests.length?`<h5>Test sets <small>measured</small></h5>${rep.tests.map(x=>`<div class="srp-row"><span>${esc(x.name)}</span><b>${esc(x.time)}</b>${x.change!=null?`<em>${x.change<0?'−':'+'}${Math.abs(x.change).toFixed(1)}s</em>`:''}</div>`).join('')}`:''}
      ${rep.focus.length?`<h5>Working on now</h5><ul>${rep.focus.map(f=>`<li><b>${esc(f.head)}</b>${f.body?` — ${esc(f.body)}`:''}</li>`).join('')}</ul>`:''}
    </section>`;};
  // 1 Jan 2027: what a coach should look at, from the numbers on the page -- prompts, never a verdict.
  const ageOf=d=>{const t=Date.parse(`${String(d||'').slice(0,10)}T12:00:00Z`);return Number.isFinite(t)?(Date.now()-t)/(30.44*864e5):0;};
  const t400Day=r=>{const d=String(r?.result_date||'').slice(0,10),t=new Date(`${d}T12:00:00Z`);return!d?'':r.date_precision==='month'?`${MONTHS[t.getUTCMonth()].slice(0,3)} ${t.getUTCFullYear()}`:`${dayLabel(d)} ${t.getUTCFullYear()}`;};X.t400Day=t400Day;
  X.lookAt=(a,{state=M.state,recs,t400=null}={})=>{const out=[],today=nzToday(),from=addDay(today,-28),rp={};for(const r of recs||records(a))if(delivered(r)&&String(r.date||'')>=from)for(const[k,v]of Object.entries(r.racePace||{}))if(v>0)rp[k]=(rp[k]||0)+v;
    let races=[];try{races=M.raceElements?.recentRaces?.(a,{weeks:10,state,every:true})||[];}catch{}
    const key=d=>d>=800?'800+':String(d),swum=[...new Set(races.map(r=>r.distance))].filter(d=>d>=100).sort((x,y)=>x-y),missing=swum.filter(d=>!rp[key(d)]),done=Object.keys(rp).filter(k=>/^\d/.test(k));
    if(missing.length)out.push(`Raced the ${missing.join(', ').replace(/, ([^,]+)$/,' and $1')} in the last 10 weeks with no race-pace work at ${missing.length>1?'those distances':'that distance'} in the last 4${done.length?` (it was all ${done.map(k=>`@${k}`).join(' and ')})`:''}.`);
    if(t400&&ageOf(t400.result_date)>=6)out.push(`The T400 setting training targets (${clock(t400.result_seconds)}, push start) is from ${t400Day(t400)}. Worth a retest.`);
    return out;};
  X.coachHtml=(a,state=M.state,{recs:given=null,t400=null}={})=>{try{if(!a?.id)return'';const recs=given||records(a),look=X.lookAt(a,{state,recs,t400}),w=X.build(a,{kind:'week',state,recs}),m=X.build(a,{kind:'month',state,recs});X.ensureStyle();
    return`<div class="srp-pair"><h4>Reports</h4>${look.length?`<section class="srp srp-look"><h5>Worth a look</h5><ul>${look.map(l=>`<li>${esc(l)}</li>`).join('')}</ul></section>`:''}${w.focus.length?`<section class="srp"><h5>Working on now</h5><ul>${w.focus.map(f=>`<li><b>${esc(f.head)}</b>${f.body?` — ${esc(f.body)}`:''}</li>`).join('')}</ul></section>`:''}${X.html(a,{...w,focus:[]})}${X.html(a,{...m,focus:[]})}<p class="srp-quiet">Built automatically from Roll, sessions, results, tests and your notes. A session counts once the Roll is taken.</p></div>`;}catch(err){return`<p class="muted">Reports unavailable: ${esc(err.message||err)}</p>`;}};
  X.ensureStyle=()=>{if(typeof document==='undefined'||document.getElementById('srp-style'))return;const s=document.createElement('style');s.id='srp-style';
    s.textContent='.srp-more{margin:6px 0}.srp-more summary{cursor:pointer;color:#0d6f8a;padding:6px 0}.srp-more b{font-size:13px}.srp-look{border-color:#e3b341}.srp ul{margin:4px 0;padding-left:18px}.srp-parts{display:flex;flex-direction:column;gap:1px;margin:0 0 6px 10px;color:#5b6b78;font-size:12px}.srp{border:1px solid #d7e2ea;border-radius:14px;padding:12px 14px;margin:10px 0;background:#fff}.srp-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px}.srp-head small,.srp h5 small,.srp-quiet{color:#5b6b78;font-weight:400}.srp p{margin:4px 0}.srp h5{margin:12px 0 4px;font-size:.92rem}.srp-kpis{display:flex;gap:14px;margin:8px 0}.srp-kpis span{display:flex;flex-direction:column;font-size:.8rem;color:#5b6b78}.srp-kpis b{font-size:1.15rem;color:#10263a}.srp-row{display:grid;grid-template-columns:minmax(0,1fr) 110px auto;gap:8px;align-items:center;padding:3px 0}.srp-row b{text-align:right}.srp-bar{height:8px;border-radius:4px;background:#e6eef3;overflow:hidden;display:block}.srp-bar i{display:block;height:100%;background:#0d7d8c}.srp-pb{font-style:normal;font-size:.75rem;font-weight:700;color:#8a4b00;background:#ffe8c7;border-radius:6px;padding:1px 6px}.srp ul{margin:4px 0;padding-left:18px}';
    document.head.appendChild(s);};
})(globalThis);
