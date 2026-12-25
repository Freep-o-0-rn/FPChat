/* Build 189.1: server permission/state contract. Run with node. */
'use strict';
const assert=require('node:assert/strict');
const {initialState,applyOperation}=require('../src/message-checklists189');
const enc={iv:Buffer.alloc(12).toString('base64'),ciphertext:Buffer.alloc(24).toString('base64')};
const owner={id:1,display_name:'Owner'},peer={id:2,display_name:'Peer'};
const start=mode=>initialState({mode,items:[{id:'a',...enc},{id:'b',...enc}]});
const forbidden=fn=>assert.throws(fn,e=>e.status===403);
forbidden(()=>applyOperation(start('personal'),{op:'toggle',itemId:'a',checked:true},peer,1));
for(const mode of ['personal','shared','public']){
 const next=applyOperation(start(mode),{op:'add',item:{id:'c',...enc}},owner,1);
 assert.equal(next.items.length,3);
 assert.equal(applyOperation(next,{op:'edit',itemId:'c',...enc},owner,1).items.length,3);
}
forbidden(()=>applyOperation(start('shared'),{op:'add',item:{id:'c',...enc}},peer,1));
forbidden(()=>applyOperation(start('shared'),{op:'edit',itemId:'a',...enc},peer,1));
const marked=applyOperation(start('shared'),{op:'toggle',itemId:'a',checked:true,completedBy:{id:999}},peer,1,'now');
assert.deepEqual(marked.items[0].completedBy,{id:2,name:'Peer'});
assert.equal(marked.items[0].completedAt,'now');
assert.equal(applyOperation(marked,{op:'toggle',itemId:'a',checked:false},owner,1).items[0].completedBy,null);
let shared=applyOperation(start('public'),{op:'add',item:{id:'c',...enc}},peer,1);
shared=applyOperation(shared,{op:'move',itemId:'c',beforeId:'a'},peer,1);
assert.deepEqual(shared.items.map(x=>x.id),['c','a','b']);
shared=applyOperation(shared,{op:'remove',itemId:'a'},peer,1);
assert.deepEqual(shared.items.map(x=>x.id),['c','b']);
forbidden(()=>applyOperation(shared,{op:'mode',mode:'personal'},peer,1));
assert.equal(applyOperation(shared,{op:'mode',mode:'personal'},owner,1).mode,'personal');
assert.throws(()=>initialState({mode:'public',items:[{id:'a',text:'plaintext'}]}));
assert.throws(()=>initialState({mode:'public',items:[{id:'a',...enc},{id:'a',...enc}]}));
console.log('Checklist permission and state contract passed');
