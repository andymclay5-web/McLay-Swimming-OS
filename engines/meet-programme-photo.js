/* McLay Swimming OS — photographed meet programme pages -> programme text + checks.
 *
 * 5 Dec 2026 (Andy, Jasi Christmas Cracker): six pages photographed, two pages' worth arrived, names jumbled, boys in a
 * girls' event, 100 breast / 200 back / 100 free / 200 IM / 100 fly missing. "If it can't work, don't tell me it does ...
 * give me a long term fix."
 *
 * One owner for turning the pages the reader (Supabase function msos-meet-photo) returns into one programme:
 *  - pages are merged in the order they were taken; a page that starts mid-event continues the previous page's event;
 *    the same event + heat on two pages becomes one heat.
 *  - output is plain programme text in the layout meet-program-ba.js's parseProgramme already reads (one parser).
 *  - checks are reported, never "corrected": ages outside the event's age group, two swimmers in one lane, lanes past 10,
 *    seed times that can't be right for the distance, rows the reader marked unclear, events missing between pages,
 *    and anything the reader said stopped it reading a page.
 * Pure: pages in, {text, checks, summary} out.
 */
(function(g){'use strict';
  const M=g.MSOS4=g.MSOS4||{};
  const BUILD='v4-meet-programme-photo-20261205';
  const t=v=>String(v??'').replace(/\s+/g,' ').trim();
  function secs(v){const s=t(v);if(!s||/^(NT|NS|SCR|DNS)$/i.test(s))return null;const p=s.split(':').map(Number);if(p.some(n=>!Number.isFinite(n)))return null;return p.length===2?p[0]*60+p[1]:p[0]}
  function ageRange(name){const s=t(name);let m;if((m=s.match(/(\d{1,2})\s*&\s*(?:Under|U)\b/i)))return[0,Number(m[1])];if((m=s.match(/(\d{1,2})\s*&\s*(?:Over|O)\b/i)))return[Number(m[1]),99];if((m=s.match(/\b(\d{1,2})\s*-\s*(\d{1,2})\b/)))return[Number(m[1]),Number(m[2])];return null}
  function distance(name){return Number(t(name).match(/\b(25|50|100|200|400|800|1500)\b/)?.[1]||0)}
  // generous: a seed outside this is almost certainly misread (world record pace .. very slow junior)
  function seedOk(d,s){if(s==null||!d)return true;const per50=s/(d/50);return per50>=21&&per50<=95}
  function merge(pages){const events=[];const find=n=>events.find(e=>e.event_number===n);
    for(const [pi,p] of pages.entries()){let last=events[events.length-1]||null;
      for(const ev of p?.events||[]){let target=null;
        if(ev.event_number!=null)target=find(ev.event_number);else if(ev.continues_from_previous_page&&last)target=last;
        if(!target){target={event_number:ev.event_number,event_name:t(ev.event_name),heats:[],pages:new Set()};events.push(target)}
        if(!target.event_name&&ev.event_name)target.event_name=t(ev.event_name);target.pages.add(pi+1);
        for(const h of ev.heats||[]){const hn=h.heat??(target.heats[target.heats.length-1]?.heat??1);let th=target.heats.find(x=>x.heat===hn);
          if(!th){th={heat:hn,label:t(h.label),start_time:t(h.start_time),lanes:[],alternates:[]};target.heats.push(th)}
          if(!th.start_time&&h.start_time)th.start_time=t(h.start_time);if(!th.label&&h.label)th.label=t(h.label);
          for(const l of h.lanes||[])th.lanes.push({...l,page:pi+1});for(const a of h.alternates||[])th.alternates.push({...a,page:pi+1})}
        last=target}}
    return events}
  function build(pages){const events=merge(pages),checks=[];const lines=[];
    pages.forEach((p,i)=>{for(const pr of p?.page_problems||[])checks.push(`Page ${i+1}: ${t(pr)}`);if(!(p?.events||[]).length)checks.push(`Page ${i+1}: no events read from this page`)});
    const nums=events.map(e=>e.event_number).filter(n=>n!=null).sort((a,b)=>a-b);
    for(let i=1;i<nums.length;i++)if(nums[i]-nums[i-1]>1){const a=nums[i-1]+1,b=nums[i]-1;checks.push(a===b?`Event ${a} is not on any page`:`Events ${a}–${b} are not on any page`)}
    const title=t(pages.find(p=>t(p?.session_title))?.session_title||'');if(title)lines.push(`Meet Program - ${title}`);
    let rows=0,ours=0;
    for(const e of events){if(e.event_number==null){checks.push(`A heat with no event number on page ${[...e.pages].join(', ')} was left out — photograph the event heading`);continue}
      lines.push('',`Event ${e.event_number}  ${e.event_name}`);const range=ageRange(e.event_name),d=distance(e.event_name);
      for(const h of e.heats.sort((a,b)=>a.heat-b.heat)){lines.push(`Heat ${h.heat}${h.label?`  ${h.label}`:''}${h.start_time?`  Starts at ${h.start_time}`:''}`);
        const seen=new Map();
        for(const l of h.lanes.sort((a,b)=>(a.lane??99)-(b.lane??99))){const where=`E${e.event_number} H${h.heat} lane ${l.lane??'?'}`;
          if(l.lane==null||!t(l.name)){checks.push(`${where}: row not readable${t(l.name)?` (${t(l.name)})`:''} — left out`);continue}
          if(seen.has(l.lane))checks.push(`${where}: two swimmers in one lane (${seen.get(l.lane)} / ${t(l.name)})`);seen.set(l.lane,t(l.name));
          if(l.lane>10)checks.push(`${where}: lane number over 10`);
          if(l.unclear)checks.push(`${where}: ${t(l.name)} — part of this row wasn't clear, check it`);
          if(range&&l.age!=null&&(l.age<range[0]||l.age>range[1]))checks.push(`${where}: ${t(l.name)} age ${l.age} doesn't fit ${e.event_name.match(/\d{1,2}\s*&\s*\w+|\d{1,2}\s*-\s*\d{1,2}/)?.[0]||'this age group'}`);
          const s=secs(l.seed);if(!seedOk(d,s))checks.push(`${where}: ${t(l.name)} seed ${t(l.seed)} can't be right for ${d}m`);
          if(/aqua\s?gym/i.test(l.club||''))ours++;rows++;
          lines.push(`${l.lane}  ${t(l.name)}  ${l.age??'?'}  ${t(l.club)||'?'}  ${t(l.seed)||'NT'}`)}}}
    const summary={pages:pages.length,events:events.filter(e=>e.event_number!=null).length,lanes:rows,ours,first:nums[0]??null,last:nums[nums.length-1]??null};
    return{text:lines.join('\n').trim(),checks,summary}}
  M.meetProgrammePhoto={build:BUILD,make:build,merge,ageRange};
})(typeof window!=='undefined'?window:globalThis);
