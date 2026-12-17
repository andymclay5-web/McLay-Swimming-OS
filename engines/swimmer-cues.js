'use strict';
// Swimmer cues (17 Dec 2026). Andy: "Use feedback connected to the swimmer in any way to give cues and work ons like the PDFs
// show, tidy it up so it's clean and in plain language, remember this is our commercial product" and "if a note's for a whole
// group that includes the swimmer then it's relevant to them".
//
// Owner of one thing: the WORDS a swimmer reads from coach feedback, in the swimmer app. It gathers every shared note
// connected to a swimmer (tagged to them, naming them, or a group note from a session they were in), turns each into short
// plain cues, and leaves out anything that isn't one: raw race data, transcripts, coach-to-coach talk, lines about another
// swimmer. Placement on sets is the PDFs' own (session-print.js placeNotes), so the app and the PDFs agree.
// It reads only, except tidyBacklog, which fills an EMPTY swimmer_text with the server's clean wording; the coach's own words
// are never changed.
(function(g){
  const M=g.MSOS4;if(!M?.state)return;
  const C=M.swimmerCues={build:'v4-swimmer-cues-20261217'};
  const text=v=>String(v??'').replace(/\s+/g,' ').trim();
  const esc=v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const cap1=x=>x?x[0].toUpperCase()+x.slice(1):'';
  const DAY=864e5,NOTE_DAYS=90,RACE_DAYS=120;
  const VERBS=new Set(('keep make push pull reach stay hold drive kick finish breathe look connect engage extend rotate enter tuck bring use put get lift drop relax strengthen tighten squeeze press catch accelerate build find add control reduce avoid eliminate align flow aim work be let start lead lengthen shorten improve maintain set roll snap point turn touch swim glide explode react count slow speed soften smooth time move leave take carry wait stretch spread watch check match give focus increase fix remove reset clean continue remember roll ride sweep send land step stand jump dive scull recover open close clear').split(' '));
  const ING={being:'be',having:'have',making:'make',driving:'drive',reducing:'reduce',engaging:'engage',rotating:'rotate',improving:'improve',squeezing:'squeeze',breathing:'breathe',using:'use',timing:'time',moving:'move',leaving:'leave',taking:'take',accelerating:'accelerate',eliminating:'eliminate',removing:'remove',closing:'close',gliding:'glide',giving:'give',increasing:'increase',exploding:'explode',diving:'dive',riding:'ride',smoothing:'smooth'};
  const toVerb=w=>{const l=String(w).toLowerCase();if(ING[l])return ING[l];if(!/ing$/.test(l))return'';const b=l.slice(0,-3);const s=/([b-df-hj-np-tv-z])\1$/.test(b)&&!/(ll|ss)$/.test(b)?b.slice(0,-1):b;return VERBS.has(s)?s:VERBS.has(b)?b:'';};
  const STROKES={freestyle:'Freestyle',free:'Freestyle',backstroke:'Backstroke',back:'Backstroke',breaststroke:'Breaststroke',breast:'Breaststroke',butterfly:'Butterfly',fly:'Butterfly',im:'IM'};
  const strokeWord='freestyle|backstroke|breaststroke|butterfly|free|back|breast|fly|im';
  const GOOD=/\b(good|great|nice|strong|solid|smooth|beautiful|well|better|improved|excellent)\b/i,NEEDS=/\b(needs?|should|could|too|not|lack|no|but|late|flat|slow|short|pause|still)\b/i;
  const TALK=/\b(i|i'd|i'm|i've|we|we've|we're|let's|he|he's|him|his|she|she's|her|they|them|their|coach|record(?:er|ing|ed)|capture[ds]?|video|discussion)\b/i;
  const TERMS=[[/\bfront quadrant\b/gi,'front of your stroke'],[/\byour front of your stroke\b/gi,'the front of your stroke'],[/\bbody ?line\b/gi,'body line'],[/\bbreast stroke\b/gi,'breaststroke'],[/\bin ?-?sweep\b/gi,'in-sweep'],[/\bSR\b/g,'stroke rate'],[/#1 stroke\b|#1\b/g,'your best stroke'],[/\buwk?\b/gi,'underwater'],[/\bhbs\b/gi,'hands by your sides'],[/\bmsc\b/gi,'fewest strokes'],[/\bDPS\b/g,'distance per stroke'],[/\btech\b/gi,'technique'],[/\b(?:the )?front of (?:the )?stroke\b/gi,'the front of your stroke'],[/\bunder body\b/gi,'under your body'],[/\bfrom (the )?(legs|feet|hips)\b/gi,'from your $2'],[/^fix (?:your )?heavy hand entry/i,'make your hand entry lighter'],[/^work on your (head|hips|eyes|chin) (down|up)\b.*/i,'keep your $1 $2'],[/^(keep|drive|get|use|lift|tuck|squeeze|snap|drop|relax) (head|hips|legs|eyes|hands|elbows|knees|feet|forehead|shoulders)\b/i,'$1 your $2'],[/\brating\b/gi,'your stroke rate'],[/\byour your\b/gi,'your'],[/(\w)\/(\w)/g,'$1 and $2'],[/\s+[—–-]\s+currently\b.*$/i,''],[/\b(Freestyle|Backstroke|Breaststroke|Butterfly)\b/g,m=>m.toLowerCase()],[/\bwhen rate\b/gi,'when your rate']];
  const tidyWords=v=>{let x=v;for(const[a,b]of TERMS)x=x.replace(a,b);return x.replace(/\s+([,.;!?])/g,'$1').replace(/[\s;,.–—-]+$/,'').trim();};

  // One line of a note -> {text, kind:'do'|'good'|'see', stroke} or null when it isn't something to say to a swimmer.
  C.cleanLine=(raw,{own='',called=null,others=null}={})=>{/* called: every first name they answer to */const me=(called?.length?called:own?[own]:[]).map(esc).join('|');
    let t=text(raw).replace(/^[\s•*\-–—]+/,'').replace(/[“”"]/g,'');let stroke='';if(!t)return null;
    if(/[{}🎙]|https?:|\b\d+[:.]\d{2}\b|·\s*E\d+\s*·|\bsplits?\b/iu.test(t))return null;
    if(others&&others.test(t))return null;
    const lead=m=>{const s=STROKES[m.toLowerCase()];if(s)stroke=s;};
    for(let k=0;k<4;k++){const before=t;
      t=t.replace(new RegExp(`^(${strokeWord})\\s*(?::|[–—]|\\s-\\s)\\s*`,'i'),(_,m)=>{lead(m);return'';});
      t=t.replace(new RegExp(`^(?:in|on|during)\\s+(?:your\\s+)?(${strokeWord})\\s*,\\s*`,'i'),(_,m)=>{lead(m);return'';});
      if(me)t=t.replace(new RegExp(`^(?:${me})\\s*[,:]\\s*`,'i'),'');
      t=t.replace(/^[•\s]+/,'').replace(/^work on\s*:\s*/i,'');
      t=t.replace(/^(?:and|but|so|then|also|now)\s+/i,'').replace(/^(?:please\s+)?(?:you\s+)?(?:need|want|try|aim|remember|make sure)s?\s+to\s+/i,'').replace(/^(?:work on\s+)?(?:more|better) focus on\s+/i,'focus on ').replace(/^you\s+(?:can|could|should|must)\s+/i,'').replace(/^you\s+keep\s+your\b/i,'keep your');
      if(t===before)break;}
    if(!t||TALK.test(t)||me&&new RegExp(`\\b(?:${me})\\b`,'i').test(t)||/\b(it'll|it will|this will|that will|because|as a result)\b/i.test(t))return null;
    const nb=t.match(/^your (.+?) needs? to be (\w+)\b(.*)$/i);if(nb)t=`Make your ${nb[1]} ${nb[2]}${nb[3]}`;
    const f=t.match(/^(?:focus(?:ing)?|work(?:ing)?|concentrate) on\s+(.+)$/i)||t.match(/^(?:looking at|think(?:ing)? about)\s+(.+)$/i);
    if(f){let r=f[1];const w=r.split(' ')[0],v=toVerb(w);
      if(v)t=`${v}${r.slice(w.length)}`.replace(/\b(and|or)\s+(\w+ing)\b/gi,(m,a,b)=>{const vv=toVerb(b);return vv?`${a} ${vv}`:m;});
      else t=`Work on ${/^(your|a|an|more|not)\b|^\w+er\s/i.test(r)?r:`your ${r.replace(/^the\s+/i,'')}`}`;}
    else if(/^more\s+\w+/i.test(t)&&!/,/.test(t))t=`Work on ${t[0].toLowerCase()}${t.slice(1)}`;
    t=tidyWords(t);const words=t.split(/\s+/),first=words[0].toLowerCase();
    if(words.length<3&&!/^work on/i.test(t)||words.length>24||/[^\x00-\x7F’‘–—…é]/.test(t))return null;
    if(first==='continue'||/^keep \w+ing (?:well|great|good)\b/i.test(t))return null;/* praise for what is already right, not a cue */
    if(VERBS.has(first)&&!/\bbut\b/i.test(t)&&!(/^(watch|check)$/.test(first)&&/\b(some|showing)\b/i.test(t)))return{text:cap1(t),kind:'do',stroke};
    if(GOOD.test(t)&&!NEEDS.test(t)&&/\b(you|your|good|great|nice|excellent)\b/i.test(t))return{text:cap1(t),kind:'good',stroke};
    if(/\b(you|your)\b/i.test(t))return{text:cap1(t),kind:'see',stroke};
    return null;};

  // ---------- who a note is for ----------
  const ids=c=>[...new Set([c?.athlete_id,c?.athleteId,...(c?.athlete_ids||[]),...(c?.athleteIds||[])].filter(Boolean).map(String))];
  const shared=c=>['shared','swimmer'].includes(String(c?.audience||''));
  const meta=c=>{try{const m=M.raceElements?.meetMeta?.(c);if(m)return m;}catch{}return null;};
  const isRace=c=>/^meetobs-/i.test(String(c?.id||''))||!!meta(c)||/·\s*E\d+\s*·/.test(String(c?.text_content||''));
  const firstOf=a=>text(a?.preferred_name||a?.full_name).split(' ')[0]||'';
  const calls=a=>globalThis.MSOSEngines?.Evidence?.callNames?.(a,M.state)||[text(a.full_name).split(' ')[0]].filter(Boolean);
  function namesFor(a){const called=calls(a),mineLc=new Set(called.map(n=>n.toLowerCase())),all=(M.state.athletes||[]),own=text(a.full_name).split(' ')[0],lc=own.toLowerCase();const same=all.filter(x=>x.active!==false&&text(x.full_name).split(' ')[0].toLowerCase()===lc);
    const oth=[...new Set(all.filter(x=>String(x.id)!==String(a.id)).flatMap(calls).filter(n=>n.length>2&&!mineLc.has(n.toLowerCase())))];
    const otherFull=same.filter(x=>String(x.id)!==String(a.id)).map(x=>text(x.full_name));
    const list=[...oth,...otherFull].map(esc);
    return{own,called,unique:same.length<=1,full:text(a.full_name),others:list.length?new RegExp(`\\b(?:${list.join('|')})\\b`):null};}
  // was this swimmer in the group: on that session's Roll; when no Roll was taken, their squad was down for the session
  function inGroup(a,sessionId){if(!sessionId)return false;const rows=(M.state.attendance||[]).filter(r=>r.session_id===sessionId);const on=r=>/present|modified|late/i.test(String(r.status||''));
    if(rows.some(on))return rows.some(r=>String(r.athlete_id)===String(a.id)&&on(r));
    const s=M.state.canonicalSessions?.[sessionId],mine=text(a.squad).toLowerCase().split(/[,/]+/).map(x=>x.trim()).filter(Boolean);return(s?.identity?.squads||[]).some(q=>mine.includes(text(q).toLowerCase()));}
  const rawLines=v=>String(v||'').split(/\s*(?:\n|•|;)\s*|(?<=[a-z])\.\s+(?=[A-Z])/).flatMap(l=>{const m=l.match(/^(.+?)\s[—–]\s(\w+)(.*)$/);return m&&VERBS.has(m[2].toLowerCase())?[m[1],m[2]+m[3]]:[l];}).map(text).filter(Boolean);
  const typed=c=>{const n=String(c?.capture_note||c?.metadata?.capture_note||c?.note||'');return n.trim()[0]==='{'?'':n;};
  function titleOf(c){const t=text(c?.text_content||c?.title||'');return t&&!/[•\n]/.test(String(c?.text_content||''))&&t.split(' ').length<=5?t:'';}
  const strokeOfTitle=t=>{const m=String(t||'').match(new RegExp(`\\b(${strokeWord}|bk|br|fr)\\b`,'i'));return m?(STROKES[m[1].toLowerCase()]||{bk:'Backstroke',br:'Breaststroke',fr:'Freestyle'}[m[1].toLowerCase()]||''):'';};
  const sourceLines=c=>{if(text(c?.swimmer_text))return rawLines(c.swimmer_text);const out=[],n=typed(c);if(n)out.push(...rawLines(n));if(!titleOf(c))out.push(...rawLines(c?.text_content));return out;};

  const STOP=new Set(['more','the','a','an','and','or','your','you','to','of','in','on','through','with','for','be','get','keep','make','throughout','it','is','up','out','from','at','into','work','as','while','during','after','focus']);
  const stems=x=>new Set(x.toLowerCase().replace(/[^a-z ]+/g,' ').split(/\s+/).filter(w=>w&&!STOP.has(w)).map(w=>w.replace(/^strengthen\w*$|^stronger$/,'strong').replace(/(ing|ed|es|er|s)$/,'').replace(/e$/,'')));
  const sameAs=(x,y)=>{const A=stems(x),B=stems(y);if(!A.size||!B.size)return false;let n=0;for(const w of A)if(B.has(w))n++;return n/Math.min(A.size,B.size)>=0.7;};
  C.sameAs=sameAs;

  // Every clean line connected to this swimmer, newest note first:
  // [{id,at,session,lines:[{text,kind,stroke}],topic,group,race:null|{event,meet,stroke},clip:bool}]
  C.notesFor=a=>{if(!a?.id)return[];const N=namesFor(a),id=String(a.id),now=Date.now(),out=[];
    for(const c of M.state.captures||[]){if(!shared(c))continue;const at=Date.parse(c.created_at||c.createdAt||0)||0,who=ids(c),mine=who.includes(id),race=isRace(c);
      if(at<now-(race?RACE_DAYS:NOTE_DAYS)*DAY)continue;const base={id:String(c.id||''),at:String(c.created_at||c.createdAt||''),session:String(c.session_id||''),clip:mine&&/video|photo/i.test(String(c.capture_type||'')),group:false,race:null,topic:''};
      if(race){if(!mine)continue;const m=meta(c)||{},s0=m.race_summary||{},sw=s0.swimmer||{};let src=[...(sw.focus||s0.focus||[])],good=[...(sw.technique||[])];
        const L=M.sessionPrint?.raceLessons?.(c)||{work:[],good:[],event:'',meet:'',stroke:''};if(!src.length)src=L.work||[];if(!good.length)good=L.good||[];
        const ln=[...src.map(x=>C.cleanLine(x,N)).filter(x=>x?.kind==='do'),...good.map(x=>C.cleanLine(x,N)).filter(x=>x?.kind==='good')];if(!ln.length)continue;
        const stroke=STROKES[text(m.stroke).toLowerCase()]||L.stroke||'';out.push({...base,clip:false,lines:ln.map(x=>({...x,stroke:x.stroke||stroke})),race:{event:m.distance&&stroke?`${m.distance} ${stroke}`:L.event,meet:text(m.meet||L.meet).replace(/^\d{4}\s+/,''),stroke}});continue;}
      const title=titleOf(c),ts=strokeOfTitle(title);let src=sourceLines(c),group=false;
      if(!mine){const named=N.unique?N.called.map(esc).join('|'):esc(N.full);const re=new RegExp(`(?:^|[\\s•])(?:${named})\\b`);const about=src.filter(l=>re.test(l));
        if(about.length)src=about.map(l=>N.unique?l:l.replace(N.full,N.own));else if(!who.length&&inGroup(a,base.session))group=true;else continue;}
      let lead='';const lines=src.map(l=>{const only=STROKES[l.toLowerCase()];if(only){lead=only;return null;}const x=C.cleanLine(l,N);if(!x)return null;if(x.stroke)lead=x.stroke;return{...x,stroke:x.stroke||lead||ts};}).filter(x=>x&&(!group||x.kind==='do'));
      if(!lines.length&&!base.clip)continue;out.push({...base,lines,group,topic:title&&!(N.own&&title.toLowerCase().includes(N.own.toLowerCase()))?title:ts});}
    return out.sort((x,y)=>y.at.localeCompare(x.at));};

  const SHORT={Freestyle:'Free',Backstroke:'Back',Breaststroke:'Breast',Butterfly:'Fly',IM:'IM'};
  const nzDay=v=>{const t=Date.parse(v||'');if(!Number.isFinite(t))return'';try{return new Date(t).toLocaleDateString('en-NZ',{day:'numeric',month:'short',timeZone:'Pacific/Auckland'})}catch{return''}};
  const fromOf=n=>n.race?[n.race.event&&n.race.event.replace(/Freestyle|Backstroke|Breaststroke|Butterfly/,x=>SHORT[x]),n.race.meet].filter(Boolean).join(' · '):`${n.group?'Squad note':'Training'} · ${nzDay(n.at)}`;

  // ---------- "What I'm working on": up to 5 work-ons, each said once, newest first ----------
  C.cardLines=(a,{limit=5}={})=>{const all=C.notesFor(a),notes=[...all.filter(n=>!n.group),...all.filter(n=>n.group)],said=[],out=[];let groups=0;/* the swimmer's own notes lead; then up to two from their group */const fresh=t=>!said.some(y=>sameAs(t,y));
    for(const n of notes){if(out.length>=limit+(n.group?1:0)||n.group&&groups>=2)continue;const dos=n.lines.filter(x=>x.kind==='do'),see=n.lines.filter(x=>x.kind==='see'),good=n.lines.find(x=>x.kind==='good');const pick=[];
      for(const x of(dos.length?dos:see))if(pick.length<3&&fresh(x.text)){pick.push(x);said.push(x.text);}
      if(!pick.length){const old=out.find(l=>n.clip&&dos.some(d=>sameAs(d.text,l.head))&&l.clips.length<2);if(old)old.clips.push({label:`Clip · ${nzDay(n.at)}`,id:n.id});continue;}
      if(n.group)groups++;out.push({at:n.at,key:`${n.race?'race-note':'clip'}:${n.id}`,head:pick[0].text,body:pick.slice(1).map(x=>`${x.text}.`).join(' '),good:good&&!n.group?good.text:'',stroke:pick[0].stroke||'',from:fromOf(n),helps:'',session:n.session,clips:n.clip?[{label:'Watch the clip',id:n.id}]:[],group:n.group});}
    // a clip with no words yet goes with the work-on from the same session, so it is never shown as an empty line
    for(const n of notes)if(n.clip&&!n.lines.length){const l=out.find(x=>x.session&&x.session===n.session&&x.clips.length<2);if(l&&!l.clips.some(x=>x.id===n.id))l.clips.push({label:'Watch the clip',id:n.id});}
    if(out[0])out[0].latest=out.every(l=>l.at<=out[0].at);for(const l of out)delete l.at;
    return out;};

  // ---------- cues on the sets they fit (placement = the PDFs' placeNotes) ----------
  const plainRace=v=>text(v).replace(/ · coach(?: \([^)]*\))?:.*$/,'').replace(/^Last /,'Your last ').replace(/\bSR /g,'stroke rate ').replace(/back half \+(\d+(?:\.\d+)?)/g,'back half $1s slower').replace(/ \(worked out\)/g,'').replace(/:\s*$/,'');
  // a placer keeps count across one swimmer's sessions (least-shown cue first, never the same one two sessions running)
  C.placer=a=>{const P=M.sessionPrint;if(!P?.placeNotes||!a?.id)return()=>{};const key={id:`app|${a.id}`};P.resetPlacedFor?.(key.id);
    const list=[];const said=[];const all=C.notesFor(a);for(const n of [...all.filter(n=>!n.group),...all.filter(n=>n.group)]){let k=0;for(const x of n.lines){if(x.kind!=='do'||k>=2||said.some(y=>sameAs(x.text,y)))continue;const keys=P.keysOf(`${x.text} ${n.topic||''}`,x.stroke);if(!keys.strokes.size&&!keys.topics.size)continue;said.push(x.text);k++;list.push({text:x.text,k:keys,src:n.race?'race':'note',from:fromOf(n),/* "through the last 50" belongs on a fast set, never an easy one */only:/\b(last|final|first|second|third|quarter|fatigue|race|sprint|intensity|tempo|\d{2,4})\b/i.test(x.text)&&n.race?'fast':''});}if(list.length>=10)break;}
    const by=new Map(list.map(n=>[n.text,n])),young=P.youngSwimmer?.(a);
    return v=>{if(!v?.blocks)return v;let map=new Map();try{map=P.placeNotes(list,v,key,v.date);}catch{}const seen=new Set();
      for(const b of v.blocks)for(const i of b.items||[]){const c={};const note=map.get(i);if(note){c.cue=note;c.from=by.get(note)?.from||'';}
        try{const ev=P.raceEventOf?.(i),k=ev&&`${ev.distance}|${ev.stroke}`;if(ev&&!seen.has(k)){const r=plainRace(P.raceStat?.(a,ev));if(r&&/\d/.test(r.replace(/^Your last \d+/,''))){c.race=r;seen.add(k);}}}catch{}
        if(young){const p=P.plainZoneLine?.(i);if(p)c.plain=p;const l=P.plainLabel?.(i.label);if(l&&l!==text(i.label))c.label=l;}
        if(Object.keys(c).length)i.coach=c;}
      return v;};};

  // ---------- "From your coaches" rows: plain words, or left out ----------
  C.evidenceRow=(a,c,row)=>{if(isRace(c)){const n=C.notesFor(a).find(x=>x.id===String(c.id));const m=meta(c)||{},sum=text(m.race_summary?.swimmer?.summary);if(!sum&&!n?.lines.some(x=>x.kind==='do'))return null;
      return{...row,title:[n?.race?.event||[m.distance,m.stroke].filter(Boolean).join(' '),n?.race?.meet||text(m.meet).replace(/^\d{4}\s+/,'')].filter(Boolean).join(' · '),text:sum||n.lines.filter(x=>x.kind==='do').map(x=>`${x.text}.`).join(' ')};}
    const N=namesFor(a),lines=sourceLines(c).map(l=>C.cleanLine(l,N)).filter(Boolean),title=titleOf(c),media=!!row.media_path;if(!lines.length&&!media)return null;
    const st=lines.find(x=>x.stroke)?.stroke||strokeOfTitle(title);const ownTitle=title&&!(N.own&&title.toLowerCase().includes(N.own.toLowerCase()))&&!/session\s*·/i.test(title)?title:'';
    return{...row,title:(ownTitle&&strokeOfTitle(ownTitle)&&ownTitle.split(' ').length===1?st:ownTitle)||st||({video:'Video',photo:'Photo',voice:'Voice note'}[row.type]||'Coach note'),text:lines.length===1?lines[0].text:lines.map(x=>`${x.text}.`).join(' ')};};

  // is anything new for this swimmer since the last publish (tagged, naming them, or a group note)
  C.signature=a=>C.notesFor(a).map(n=>`${n.id}:${n.lines.map(l=>l.text).join('|')}`).join('~').split('').reduce((h,ch)=>(h*31+ch.charCodeAt(0))|0,7);

  // Typed notes from before notes were tidied on save: one at a time, in the background, the server's clean swimmer wording is
  // added beside the coach's own words (the same clean_note a typed note gets today). Each note is tried once.
  // the words to tidy: a typed note, or a clip whose written-up words were replaced by its title (they are still in original_text)
  const roughOf=c=>text(typed(c)).split(' ').length>=2?typed(c):titleOf(c)&&text(c.original_text).split(' ').length>=4&&text(c.original_text)!==text(c.text_content)?String(c.original_text):'';
  C.needsTidy=c=>shared(c)&&!isRace(c)&&!text(c.swimmer_text)&&!!roughOf(c)&&(Date.parse(c.created_at||0)||0)>Date.now()-NOTE_DAYS*DAY;
  C.tidyBacklog=async only=>{const st=M.state?.settings;if(!st||!M.intake?.cleanNote||!M.cloud?.ready?.())return null;const tried=st.cueTidyTried||(st.cueTidyTried={});
    const c=(M.state.captures||[]).filter(x=>(!only||x.id===only)&&C.needsTidy(x)&&!tried[x.id]).sort((x,y)=>String(y.created_at||'').localeCompare(String(x.created_at||'')))[0];if(!c)return null;
    try{const before=roughOf(c),title=titleOf(c),r=await M.intake.cleanNote(title?`${title}: ${before}`:before);tried[c.id]=1;const out=(r?.swimmerNotes||[]).map(text).filter(Boolean);
      const live=(M.state.captures||[]).find(x=>x.id===c.id);if(out.length&&live&&!text(live.swimmer_text)&&roughOf(live)===before){live.swimmer_text=out.length===1?out[0]:out.map(x=>`• ${x}`).join('\n');live.updated_at=new Date().toISOString();M.store?.save?.(M.state);try{M.cloud.stageCapture?.(live);}catch{}return live.id;}
      M.store?.save?.(M.state);return null;}catch{return null;}};/* offline or refused: tried again next time */
})(globalThis);
