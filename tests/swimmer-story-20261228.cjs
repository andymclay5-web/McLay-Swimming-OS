// 28 Dec 2026 (Andy: "interpretation of that feedback to tell a story that ties to the swimmer ... what we have been
// working on, what we are working on now" / "ai write ups ... that I don't have to double check").
// The swimmer page sends only that swimmer's shareable notes (never coach-only ones), shows the story with each line's
// note dates for the coach, rewrites only when the notes change, and the swimmer app gets the story without note ids.
const assert=require('node:assert/strict'),fs=require('fs');const{chromium}=require('playwright');
const BASE=process.env.MSOS4_TEST_URL||'http://127.0.0.1:8765/';
const fn=fs.readFileSync(__dirname+'/../supabase/functions/msos-swimmer-story/index.ts','utf8');
for(const rule of ['no source:','not in notes:','other swimmer:','word:','"now" : "earlier"'])assert.ok(fn.includes(rule),`edge function check: ${rule}`);
(async()=>{const b=await chromium.launch({args:['--no-sandbox']});try{const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE);await p.waitForFunction(()=>window.MSOS4?.storageEngine?.ready&&window.MSOS4?.swimmerStory&&window.MSOS4?.swimmerInstantOpenCN?.installed,{timeout:40000});
  const r=await p.evaluate(async()=>{const M=window.MSOS4,S=M.swimmerStory;const sent=[];
    M.state.athletes=[{id:'st1',full_name:'Seth Knights',squad:'National',active:true},{id:'st2',full_name:'Luke Thompson',squad:'National',active:true}];
    M.state.captures=[{id:'c1',athlete_id:'st1',audience:'shared',capture_type:'voice',text_content:'A lot of movement to his body still',created_at:'2026-09-07T05:00:00Z'},
      {id:'c2',athlete_ids:['st1','st2'],audience:'shared',capture_type:'video',swimmer_text:'Keep your hips steady, reduce side movement',created_at:'2026-12-17T05:00:00Z'},
      {id:'c3',athlete_id:'st1',audience:'coach',capture_type:'text',text_content:'Coach only: talk to parents',created_at:'2026-12-18T05:00:00Z'},
      {id:'c4',athlete_id:'st2',audience:'shared',capture_type:'text',text_content:'Luke only note',created_at:'2026-12-18T05:00:00Z'}];
    M.store.config=()=>({supabaseUrl:'https://x.supabase.co'});M.store.auth=()=>({access_token:'t'});
    M.cloudSessionEngine=M.cloudSessionEngine||{};M.cloudSessionEngine.fetch=async(url,opt)=>{sent.push({url,body:JSON.parse(opt.body)});return{themes:[{title:'Keeping your body still',status:'now',since:'2026-09-07',latest:'2026-12-17',sentences:[{text:'In September there was a lot of movement through your body.',sources:['c1']},{text:'Now keep your hips steady.',sources:['c2']}]}],next:[{text:'Reduce side movement.',sources:['c2']}],dropped:[]};};
    const a=M.state.athletes[0];const notes=S.notesFor(a).map(n=>n.id);const before=S.stale(a);await S.refresh(a);const after=S.stale(a);await S.refresh(a);
    const html=S.html(a),pay=S.forPayload(a);return{notes,before,after,calls:sent.length,url:sent[0]?.url,others:sent[0]?.body.others,first:sent[0]?.body.first_name,html,pay};});
  assert.deepEqual(r.notes,['c1','c2'],'only this swimmer\'s shareable notes, never coach-only or another swimmer\'s');
  assert.equal(r.before,true);assert.equal(r.after,false);assert.equal(r.calls,1,'not rewritten when the notes have not changed');
  assert.match(r.url,/msos-swimmer-story/);assert.equal(r.first,'Seth');assert.deepEqual(r.others,['Luke']);
  assert.match(r.html,/SETH'S STORY/);assert.match(r.html,/Working on now/);assert.match(r.html,/7 Sept/);assert.match(r.html,/17 Dec/);
  assert.equal(JSON.stringify(r.pay).includes('c1'),false,'the swimmer app gets the words, not note ids');assert.equal(r.pay.themes[0].status,'now');
  assert.deepEqual(errs,[]);console.log('SWIMMER_STORY_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
