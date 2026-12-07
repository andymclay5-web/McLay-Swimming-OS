'use strict';
// 8 Dec 2026 (Andy: swimmers in the wrong squads and swimmers who have left still showing; edits "never actually took";
// "it's got to be a much simpler process to edit swimmers groups and remove swimmers and add swimmers", robust enough for
// another coach). Proves: one writer, each change saves on its own and is stamped now and sent to the cloud; leaving is
// never a delete and can be undone; only the head coach, or a coach given manage_athletes, can change the list.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('engines/hub-panels.js','utf8');
function load(role='owner',perms={}){
  const staged=[];let saves=0,sent=0;
  const M={state:{athletes:[{id:'a1',full_name:'Luke Thompson',squad:'Development',active:true,updated_at:'2026-11-15T00:00:00Z'},{id:'a2',full_name:'Old Swimmer',squad:'Fitness',active:true},{id:'v1',full_name:'Visitor Kid',squad:'Fitness',active:false,is_visitor:true}],settings:{teamMembership:{permissions:perms}}},
    access:{role:()=>role},store:{save:()=>saves++},cloud:{stageAthlete:a=>staged.push(JSON.parse(JSON.stringify(a))),sendSoon:()=>sent++},util:{}};
  const g={MSOS4:M,MSOSEngines:{},Date,Math,JSON,Set,Map,Number,String,Array,Object,CustomEvent:class{constructor(t,o){this.type=t;this.detail=o?.detail}},dispatchEvent:()=>true};g.globalThis=g;
  vm.createContext(g);vm.runInContext(src,g);return{P:M.hubPanels,M,staged,counts:()=>({saves,sent})};
}
{const {P,M,staged,counts}=load('owner');
  const a=P.updateSwimmer('a1',{squad:'National'});
  assert.equal(a.squad,'National');assert.ok(Date.parse(a.updated_at)>Date.parse('2026-12-01'),'stamped as changed now');
  assert.equal(staged.at(-1).squad,'National','sent to the cloud');assert.ok(counts().saves>=1&&counts().sent>=1,'saved on the phone and sent');
  P.updateSwimmer('a2',{active:false});
  assert.equal(M.state.athletes.find(x=>x.id==='a2').active,false);assert.ok(M.state.athletes.some(x=>x.id==='a2'),'never deleted');
  assert.deepEqual(P.leftSwimmers().map(x=>x.id),['a2'],'visitors are not listed as having left the club');
  P.updateSwimmer('a2',{active:true});assert.equal(M.state.athletes.find(x=>x.id==='a2').active,true,'Bring back undoes it');
  assert.throws(()=>P.updateSwimmer('a1',{squad:''}),/Choose a squad/);
  P.updateSwimmer('a2',{active:false});
  assert.throws(()=>P.createSwimmer({full_name:'Old Swimmer',squad:'Fitness'}),/Left the club — tap Bring back/,'re-adding a swimmer who left points to Bring back');
  const n=P.createSwimmer({full_name:'new kid',squad:'Junior'});assert.equal(n.full_name,'New Kid');assert.equal(staged.at(-1).id,n.id);}
{const {P}=load('assistant',{});assert.equal(P.canManageSwimmers(),false);
  assert.throws(()=>P.updateSwimmer('a1',{squad:'National'}),/Only the head coach/);
  assert.throws(()=>P.createSwimmer({full_name:'Some One',squad:'Junior'}),/Only the head coach/);}
{const {P}=load('assistant',{manage_athletes:true});assert.equal(P.canManageSwimmers(),true,'an assistant given manage swimmers can');
  assert.equal(P.updateSwimmer('a1',{squad:'Fitness'}).squad,'Fitness');}
// the Manage swimmers screen in Data & References stamps its edits too
assert.match(fs.readFileSync('engines/data-admin-ui.js','utf8'),/a\.active=row\.querySelector\('\[data-roster-active\]'\)\.checked;\s*a\.updated_at=new Date\(\)\.toISOString\(\);/);
// the Swimmers screen offers it: Edit squads, a squad picker and Left per swimmer, Left the club with Bring back
assert.match(src,/data-hp-edit-toggle/);assert.match(src,/data-hp-move=/);assert.match(src,/data-hp-left=/);assert.match(src,/data-hp-back=/);
console.log('simple squads: ok');
