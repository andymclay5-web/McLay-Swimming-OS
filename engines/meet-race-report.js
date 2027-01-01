/* McLay Swimming OS — post-race report from a talked-through race.
 *
 * 4 Dec 2026 (Andy, at a meet, after talking Seth's 800 through): "we need that to be able to be generated within the
 * app ... post-race feedback. All the shit I've talked about while they're swimming needs to be transcribed, black and
 * white, time splits and notes of feedback."
 *
 * One owner for turning a race commentary transcript into a structured report: 50 splits, running totals, stroke
 * rates and the coaching feedback, in the order it was said. Pure: text in, report out — no state, no DOM writes.
 *
 * Rules (CLAUDE.md 2.58/2.59, section 13):
 *  - only what was said. A split worked out from a spoken total is marked calc, never shown as spoken.
 *  - spoken times are kept as said; nothing is rounded, smoothed or invented. A gap that can't be worked out stays a gap.
 *  - the transcriber writes 1:16.12 as "116.12", 11:22.38 as "11.22.38" and "the third 50, 42.53" as "350.42.53";
 *    all three are read here.
 *  - a time under a minute is a 50 split, in the order said. A time over a minute is a running total: it checks the
 *    splits so far, or — when exactly one 50 was missed — gives that 50 (calc).
 */
(function(g){'use strict';
  const M=g.MSOS4=g.MSOS4||{};
  const BUILD='v4-meet-race-report-20261204';
  const txt=v=>String(v??'').replace(/\s+/g,' ').trim();
  const r2=n=>Math.round(n*100)/100;
  function clock(s){if(!Number.isFinite(s))return'—';const m=Math.floor(s/60),r=r2(s-m*60);return m?`${m}:${r.toFixed(2).padStart(5,'0')}`:r.toFixed(2)}
  // a spoken time token -> seconds, or null
  function seconds(tok){const t=String(tok).replace(/,/g,'.');let m;
    if((m=t.match(/^(\d{1,2})[:.]([0-5]\d)[.:](\d{1,2})$/)))return Number(m[1])*60+Number(m[2])+Number(`0.${m[3]}`);
    if((m=t.match(/^(\d{1,2}):([0-5]\d)$/)))return Number(m[1])*60+Number(m[2]);
    if((m=t.match(/^(\d{1,2})([0-5]\d)\.(\d{1,2})$/)))return Number(m[1])*60+Number(m[2])+Number(`0.${m[3]}`); // 116.12 -> 1:16.12
    if((m=t.match(/^(\d{1,2})\.(\d{1,2})$/)))return Number(m[1])+Number(`0.${m[2]}`);
    return null}
  const RATE=/\b(?:stroke[\s-]?rates?|rates?|SR|tempo)\b(?:\s+(?:of|is|was|at|on|to|still|now|up\s+to|down\s+to|dropping\s+to|dropped\s+to|around|about|consistent))*\s*(\d{2}(?:\.\d)?)\b|\b(\d{2}(?:\.\d)?)\s+(?:stroke[\s-]?rate|SR)\b/gi;
  const TIME=/(?<![\d:.])(\d{1,2}[:.][0-5]\d[.:]\d{1,2}|\d{1,2}:[0-5]\d|\d{3,4}\.\d{1,2}|\d{1,2}\.\d{1,2})(?!\d|[:.]\d)/g; // a sentence's full stop may follow
  // "350.42.53" / "550 was 43.96" / "the third 50, 42.53" -> the label is dropped, the split kept
  function unlabel(t){return t.replace(/(?<![\d:.])([1-9])50[.\s,:]+(?:was\s+|is\s+|in\s+)?(\d{2}\.\d{1,2})(?!\d|[:.]\d)/g,' $2 ')}
  function events(text){const out=[];const t=` ${unlabel(String(text||'').replace(/[–—]/g,' '))} `;const taken=[];let m;
    RATE.lastIndex=0;while((m=RATE.exec(t))){const v=Number(m[1]||m[2]);if(v>=15&&v<=80){out.push({at:m.index,kind:'rate',v});taken.push([m.index,m.index+m[0].length])}}
    TIME.lastIndex=0;while((m=TIME.exec(t))){const at=m.index;if(taken.some(([a,b])=>at>=a&&at<b))continue;const s=seconds(m[1]);if(s==null||s<15)continue;out.push({at,kind:'time',v:s,said:m[1]})}
    return out.sort((a,b)=>a.at-b.at)}
  // the feedback: every sentence that says something about the swim, numbers taken out of it
  function feedback(text){const sentences=String(text||'').replace(/🎙/g,' ').split(/(?<=[.!?])\s+|\n+/).map(txt).filter(Boolean);const out=[];
    for(const s of sentences){const words=s.replace(RATE,' ').replace(TIME,' ').replace(/\b(?:split|splits|turns?|turning|at|in|was|is|the|and|our|that|on|it|time|first|second|last|length|50|100|200|400|600|800|1500|meters?|metres?)\b/gi,' ').replace(/[^A-Za-z' ]/g,' ').split(/\s+/).filter(w=>w.length>2);
      if(words.length>=3&&!out.includes(s))out.push(s)}
    return out}
  function build(text,{distance,stroke,sex}={}){const D=Number(distance)||0,n=D>=100&&D%50===0?D/50:0,ev=events(text);
    const laps=[];let pendingRates=[];const totals=[];const notes=[];
    const sum=()=>laps.reduce((a,l)=>a+(Number.isFinite(l.split)?l.split:0),0);
    const lapRange=s=>s>=18&&s<75;
    for(const e of ev){
      if(e.kind==='rate'){pendingRates.push(e.v);continue} // goes with the 50 being swum when it was said

      if(e.kind!=='time')continue;
      if(e.v<60&&lapRange(e.v)&&(!n||laps.length<n)){laps.push({split:r2(e.v),said:e.said,calc:false,rates:pendingRates});pendingRates=[];continue}
      // a running total
      const S=sum(),gap=e.v-S;
      if(Math.abs(gap)<=1.5&&laps.length){totals.push({at:laps.length*50,t:e.v,said:e.said,check:r2(gap)});continue}
      if(lapRange(gap)&&(!n||laps.length<n)){laps.push({split:r2(gap),said:'',calc:true,rates:pendingRates});pendingRates=[];totals.push({at:laps.length*50,t:e.v,said:e.said,check:0});continue}
      // a slow 50 over a minute ("1:00.40") that isn't a running total is a split, not a total
      if(lapRange(e.v)&&(!n||laps.length<n)){laps.push({split:r2(e.v),said:e.said,calc:false,rates:pendingRates});pendingRates=[];continue}
      notes.push(`Total ${e.said} said but it doesn't fit the splits before it — check it`)}
    if(pendingRates.length&&laps.length)laps[laps.length-1].rates=[...laps[laps.length-1].rates,...pendingRates];
    // running totals: from a spoken total where one was said, else from the splits
    let run=0;const rows=laps.map((l,i)=>{run=r2(run+l.split);const said=totals.find(x=>x.at===(i+1)*50);if(said)run=r2(said.t);return{at:(i+1)*50,split:l.split,calc:l.calc,total:run,totalSaid:!!said,rates:l.rates}});
    const final=n&&rows.length===n?rows[n-1].total:null;
    const half=n&&rows.length===n&&n%2===0?[rows.slice(0,n/2).reduce((a,r)=>a+r.split,0),rows.slice(n/2).reduce((a,r)=>a+r.split,0)].map(r2):null;
    if(n&&rows.length&&rows.length!==n)notes.push(`${rows.length} of ${n} 50s heard — the rest weren't said clearly enough to place`);
    for(const t of totals)if(Math.abs(t.check)>=0.02&&Math.abs(t.check)<=1.5)notes.push(`Splits add to ${clock(t.t-t.check)} at the ${t.at}; you said ${clock(t.t)}`);
    return withModel(settle({build:BUILD,distance:D,rows,final,halves:half,feedback:feedback(text),checks:notes}),{stroke,sex})}
  // 1 Jan 2027 (Seth's 400: "First 50 looked a bit quick at 1:14.35"): when the first time said is the 100 split, every 50
  // after it was labelled 50 m early and the race had no finish. One 50 short, with a first time of roughly two 50s, means the
  // first time is the first 100: the rows move to where they were swum. Nothing said is changed. Saved reports are settled
  // the same way when shown.
  function settle(rep){const D=Number(rep?.distance)||0,n=D/50,rows=rep?.rows||[];if(!(n>=3)||rows.length!==n-1||Number(rows[0]?.at)!==50)return rep;
    const rest=rows.slice(1).map(r=>Number(r.split)).sort((a,b)=>a-b),mid=rest[Math.floor(rest.length/2)];if(!(mid>0)||rows[0].split<1.5*mid||rows[0].split>2.1*mid)return rep;
    const moved=rows.map((r,i)=>({...r,at:Number(r.at)+50,...(i?{}:{covers:100})}));
    return{...rep,rows:moved,final:moved[moved.length-1].total,checks:(rep.checks||[]).filter(c=>!/50s heard/.test(c)),firstIs100:true}}
  // the transcriber also writes 1:09.73 as "109 73" and 32.57 as "32 57"; used on written race summaries only
  const tidyTimes=v=>String(v??'').replace(/\b(\d)([0-5]\d) (\d{2})\b(?!\s*(?:m\b|met))/g,'$1:$2.$3').replace(/\b([2-4]\d|5[1-9]) (\d{2})\b(?!\s*(?:m\b|met|free|back|breast|fly|im\b))/gi,'$1.$2');
  // 13 Dec 2026 (Andy: "It talks about back half fading in IM events but that's not relevant, we need to look at race modelling
  // which we have on board"): a complete race is read against the race model (race-pace.js modelRead, John Pike) -- an IM
  // leg by leg. Reports saved before this get it when shown, from the race's stroke.
  function withModel(rep,{stroke,sex}={}){if(!rep||rep.model||!stroke)return rep;const D=Number(rep.distance)||0,n=D/50;if(!(n>=2)||(rep.rows||[]).length!==n)return rep;
    let model=null;try{model=window.MSOSEngines?.RacePace?.modelRead?.(rep.rows.map(r=>r.split),{distance:D,stroke,sex})||null;}catch{}return model?{...rep,stroke,model}:rep;}
  const isIM=rep=>!!rep?.model?.im;
  function modelHtml(rep){const m=rep?.model;if(!m)return'';return`<p class="rr-half"><b>Race model</b> · ${esc(m.headline)}</p><p class="rr-model">${m.rows.map(r=>`${esc(r.label)} ${clock(r.split)} <small>(${clock(r.model)}, ${r.diff>=0?'+':'−'}${Math.abs(r.diff).toFixed(1)})</small>`).join(' · ')}</p>`;}
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function html(rep){if(!rep||(!rep.rows.length&&!rep.feedback.length))return'';
    const rows=rep.rows.map(r=>`<tr${r.calc?' class="calc"':''}><td>${r.at}</td><td>${r.calc?`<i>${clock(r.split)}</i>`:clock(r.split)}</td><td>${clock(r.total)}</td><td>${r.rates.length?r.rates.join(' · '):''}</td></tr>`).join('');
    return`<div class="rr"><div class="rr-head"><b>Race report</b>${rep.final!=null?`<strong>${clock(rep.final)}</strong>`:''}</div>
      ${rep.rows.length?`<table class="rr-t"><thead><tr><th>50</th><th>Split</th><th>Total</th><th>SR</th></tr></thead><tbody>${rows}</tbody></table>`:''}
      ${rep.rows.some(r=>r.calc)?'<small class="muted"><i>Italic</i> = worked out from a total you said, not spoken</small>':''}
      ${modelHtml(rep)}${rep.halves&&!isIM(rep)?`<p class="rr-half">First half ${clock(rep.halves[0])} · second half ${clock(rep.halves[1])} (${rep.halves[1]>=rep.halves[0]?'+':'−'}${Math.abs(r2(rep.halves[1]-rep.halves[0])).toFixed(2)})</p>`:''}
      ${rep.feedback.length?`<div class="rr-fb"><b>What you said</b><ul>${rep.feedback.map(f=>`<li>${esc(f)}</li>`).join('')}</ul></div>`:''}
      ${rep.checks.length?`<div class="rr-check">${rep.checks.map(c=>`<small>⚠ ${esc(c)}</small>`).join('')}</div>`:''}</div>`}
  // 5 Dec 2026: on a long recording the transcriber can get stuck and write the same line or two over and over ("Stroke
  // rate 38.5. Turns 41." ~100 times on Seth's 800). Any run of 1-4 sentences that repeats back to back 3+ times is kept
  // once. Nothing else is touched.
  function collapseLoops(text){const parts=String(text||'').split(/(?<=[.!?])\s+/).filter(Boolean),out=[];let removed=0;
    const norm=x=>x.toLowerCase().replace(/[^a-z0-9.]+/g,' ').trim();
    for(let i=0;i<parts.length;){let jumped=false;
      for(let k=1;k<=4&&!jumped;k++){const unit=parts.slice(i,i+k).map(norm).join('|');if(!unit)continue;let reps=1;
        while(i+(reps+1)*k<=parts.length&&parts.slice(i+reps*k,i+(reps+1)*k).map(norm).join('|')===unit)reps++;
        if(reps>=3){out.push(...parts.slice(i,i+k));i+=reps*k;removed+=(reps-1)*k;jumped=true}}
      if(!jumped){out.push(parts[i]);i++}}
    return{text:out.join(' '),removed}}
  // the plain summary, from the report alone -- always available, offline too
  function plain(rep,{name='',event=''}={}){if(!rep)return null;const rows=rep.rows||[],who=[name,event].filter(Boolean).join(' · ');
    const lines=[];lines.push(`${who||'Race'}${rep.final!=null?` — ${clock(rep.final)}`:''}.`);
    let pacing='';if(rows.length>1){const body=rows.length>2?rows.slice(1):rows,sp=body.map(r=>r.split),fast=Math.min(...sp),slow=Math.max(...sp),f=body.find(r=>r.split===fast),sl=body.find(r=>r.split===slow);
      pacing=isIM(rep)?`Against the race model: ${rep.model.headline}.`:`${rep.halves?`First half ${clock(rep.halves[0])}, second ${clock(rep.halves[1])}. `:''}${rows.length>2?'After the start, f':'F'}astest 50 ${clock(fast)} (${f.at}m), slowest ${clock(slow)} (${sl.at}m).${rep.model?` Against the race model: ${rep.model.headline}.`:''}`}
    const rates=rows.flatMap(r=>r.rates);const rateLine=rates.length?`Stroke rate ${Math.min(...rates)}–${Math.max(...rates)}.`:'';
    return{summary:lines.join(' '),pacing:[pacing,rateLine].filter(Boolean).join(' '),technique:(rep.feedback||[]).slice(0,4),focus:[],source:'plain'}}
  // every number in a written summary has to be one the race actually has
  function numbersOk(sum,input){const hay=JSON.stringify(input).replace(/\s+/g,' ');const nums=[sum.summary,sum.pacing,...(sum.technique||[]),...(sum.focus||[])].join(' ').match(/\d+(?::\d{2})?(?:\.\d+)?/g)||[];
    return nums.every(n=>hay.includes(n)||hay.includes(String(seconds(n)??'x'))||(/^\d{2,4}$/.test(n)&&Number(n)%25===0)||Number(n)<=10)}
  M.raceReport={build:BUILD,make:build,settle,tidyTimes,html,clock,seconds,events,collapseLoops,plain,numbersOk,withModel};
})(typeof window!=='undefined'?window:globalThis);
