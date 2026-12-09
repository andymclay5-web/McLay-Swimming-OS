'use strict';
// 9 Dec 2026 (Andy: data entry simple enough for any coach). A swimmer's Details: name, birth date, sex and para class
// through the same single writer as squads (checked, stamped, sent); "Add a T400 / a result" opens Input data with
// their name typed in.
const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('engines/hub-panels.js','utf8');
const staged=[];const M={state:{athletes:[{id:'a1',full_name:'Luke Thompson',squad:'Development',active:true}],settings:{teamMembership:{permissions:{}}}},access:{role:()=>'owner'},store:{save:()=>{}},cloud:{stageAthlete:a=>staged.push({...a}),sendSoon:()=>{}},util:{}};
const g={MSOS4:M,MSOSEngines:{},Date,Math,JSON,Set,Map,Number,String,Array,Object,CustomEvent:class{},dispatchEvent:()=>true};g.globalThis=g;vm.createContext(g);vm.runInContext(src,g);const P=M.hubPanels;
const a=P.updateSwimmer('a1',{date_of_birth:'2010-04-02',sex:'m',current_s_class:'9'});
assert.equal(a.date_of_birth,'2010-04-02');assert.equal(a.sex,'M');assert.equal(a.current_s_class,'S9','"9" becomes S9');assert.equal(staged.at(-1).current_s_class,'S9','sent to the cloud');
assert.throws(()=>P.updateSwimmer('a1',{date_of_birth:'2090-01-01'}),/real birth date/);
assert.throws(()=>P.updateSwimmer('a1',{current_s_class:'S20'}),/S1 to S14/);
assert.equal(P.updateSwimmer('a1',{current_s_class:''}).current_s_class,null,'empty clears it');
assert.match(src,/data-hp-details=/);assert.match(src,/data-hp-add-t400=/);assert.match(src,/data-hp-add-race=/);
const id=fs.readFileSync('engines/input-data.js','utf8');assert.match(id,/ID\.prefill=\(kind,txt\)=>/);
console.log('SIMPLE_SWIMMER_DETAILS_PASS');
