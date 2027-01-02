'use strict';
// Exercise the real scroll coordinator + existing position worker with a
// controlled feed. No real browser/CSS/touch environment is assumed.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..','public',f),'utf8');
const {create}=require('../public/scroll-state190.js');
class EventRoot{
  constructor(){this.listeners={};}
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  removeEventListener(type,fn){this.listeners[type]=(this.listeners[type]||[]).filter(f=>f!==fn);}
  fire(type,e={}){for(const fn of this.listeners[type]||[])fn({target:this,touches:[],...e});}
}
function feed(count=40){
  const box=new EventRoot();box.clientHeight=200;box.top=0;box.dataset={};box.matches=s=>s==='.fp-g230-feed';box.contains=()=>false;
  box.getBoundingClientRect=()=>({top:0,bottom:box.clientHeight});
  box.children=Array.from({length:count},(_,i)=>({dataset:{message230:String(i+1)},offsetHeight:40,getBoundingClientRect:()=>({top:i*40-box.top,bottom:(i+1)*40-box.top})}));
  box.querySelectorAll=()=>box.children;
  Object.defineProperties(box,{scrollHeight:{get:()=>box.children.length*40},scrollTop:{get:()=>box.top,set:v=>box.top=Math.max(0,Math.min(box.scrollHeight-box.clientHeight,v))}});
  box.scrollTo=o=>{box.scrollTop=o.top;};return box;
}
const source=read('app.js'),start=source.indexOf('function isCurrentGroupScrollBox('),end=source.indexOf('window.FPScroll173=scrollCoordinator;',start);
assert(start>=0&&end>start);
const root=new EventRoot(),storage=new Map(),window={FPGroups230:{scrollContext:()=>current}};
let current=null,requests=0;
const ctx=vm.createContext({window,isCurrentMessagesBox:()=>false,activeChatHistory:null});
vm.runInContext(source.slice(start,end)+';window.FPScroll173=scrollCoordinator;',ctx);
const owner=window.FPScroll173;
owner.positionState=create(owner,{
  storage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},writer:'test',
  eventRoot:root,documentBody:{},rows:b=>b.children,idOf:n=>Number(n.dataset.message230),
  isCurrent:(b,r)=>current?.feed===b&&r==='group230:'+current.id,
  isBottom:b=>b.scrollHeight-b.clientHeight-b.scrollTop<=40,hasNewer:()=>false,
  shouldSync:r=>!r.startsWith('group230:'),request:async()=>{requests++;throw Error('wrong transport');}
});
const a=feed();current={id:'g',feed:a};
owner.beginGroup(a,'group230:g');assert.equal(owner.groupCheckpoint(a,'member'),null);
assert(owner.applyGroupInitial(a,'member',{atBottom:false,anchorMessageId:6,anchorOffsetPx:10}));
assert.equal(a.scrollTop,190);
a.fire('wheel');a.scrollTop=515;a.fire('scroll');
owner.stopGroup(a);assert.equal(requests,0);
const b=feed();current={id:'g',feed:b};owner.beginGroup(b,'group230:g');
const checkpoint=owner.groupCheckpoint(b,'member');
assert.equal(checkpoint.anchorMessageId,13);assert.equal(checkpoint.anchorOffsetPx,-35);
assert.equal(owner.groupCheckpoint(b,'other-member'),null);
assert(owner.applyGroupInitial(b,'member',checkpoint));assert.equal(b.scrollTop,515);
assert.equal(owner.write(a,0),false);assert.equal(a.scrollTop,515);
ctx.activeChatHistory={hasNewer:true};window.FPHistory174={jump:()=>{throw Error('wrong history transport');}};
owner.navigateBottom(b);assert.equal(b.scrollTop,1400);
ctx.activeChatHistory=null;
owner.stopGroup(b);
const c=feed();current={id:'other',feed:c};owner.beginGroup(c,'group230:other');
assert.equal(owner.groupCheckpoint(c,'member'),null);
assert(owner.applyGroupInitial(c,'member',null,10));assert.equal(c.scrollTop,208);
owner.stopGroup(c);assert.equal(requests,0);
console.log('PASS 230.0.12 real shared scroll owner: exact group offset, user checkpoint, local-only storage, membership scope, stale feed denial, bottom/unread fallback');

const group=read('groups230.js'),history=read('history174.js');
const draftFrom=group.indexOf('  function decodeGroupDraft('),draftTo=group.indexOf('  function cacheGroupDraft(',draftFrom);
const groupCtx=vm.createContext({});
vm.runInContext(group.slice(draftFrom,draftTo),groupCtx);
const hctx=vm.createContext({window:{},DOMException,AbortController,scrollCoordinator:{positionState:{ticket:()=>1}}});
vm.runInContext(history,hctx);
(async()=>{
  const H=hctx.window.FPHistory174,rows=Array.from({length:800},(_,i)=>i+1);
  const range=H.boundIds(rows,'newer',12);assert.equal(range.ids.length,300);assert(range.ids.includes(12));assert.equal(range.newer,true);
  let calls=0,live=true;const controller=new AbortController(),adapter={kind:'group',history:{},context:{signal:controller.signal},current:()=>live,page:async(params)=>{calls++;assert.equal(params.anchor,1);return {messages:[{id:1}],hasOlder:false,hasNewer:true};}};
  assert.equal(await H.groupLoad(adapter,{anchor:1},(data,current)=>current()&&data.messages[0].id===1,{replace:true}),true);assert.equal(calls,1);
  live=false;await assert.rejects(H.groupPage(adapter,{anchor:1}),/Stale group/);assert.equal(calls,1);
  assert.equal(vm.runInContext("decodeGroupDraft('old text').text",groupCtx),'old text');
  assert.equal(vm.runInContext("decodeGroupDraft({v:2,text:'draft',replyId:33}).replyId",groupCtx),33);
  assert.equal(vm.runInContext("decodeGroupDraft({text:'draft',replyId:'invalid'}).replyId",groupCtx),null);
  assert(!/\.scrollTop\s*[+]?=|\.scrollIntoView\s*\(/.test(group),'group feed gained a second geometry writer');
  assert(group.includes("K().sealDraft(id,replyId?{v:2,text:value,replyId}:value,c)"));
  assert(read('message-selection.js').includes('FPGroups230.deleteSelected(group,id)'));
  console.log('PASS 230.0.12 authorised addressable history, bounded range, cancellation, legacy/encrypted draft contract and shared selection delegation');
})().catch(error=>{console.error(error);process.exitCode=1;});
