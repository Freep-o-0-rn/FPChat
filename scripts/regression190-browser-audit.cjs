'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {run}=require('./browser-harness174.cjs');
const count=Number(process.env.FP190_MESSAGES||1000);
const results=[];
run(async({newClient,errors,temp,root})=>{
 const page=await newClient();
 await page.setViewportSize({width:1100,height:760});
 const check=async(name,fn)=>{let start=Date.now();try{const metrics=await fn();results.push({name,status:'PASS',ms:Date.now()-start,metrics});console.log('PASS',name,JSON.stringify(metrics));}catch(e){results.push({name,status:'FAIL',ms:Date.now()-start,error:e.stack});console.error('FAIL',name,e.stack);}};
 const fixtures=await page.evaluate(async count=>{
  const deviceId=getOrCreateDeviceId(),out=[];
  for(const [name,n] of [['long',count],['short',5]]){
   const secret='190-audit-'+name,key=await deriveKey(secret);
   const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName:state.nick,deviceId,roomSecret:secret,...recovery})});
   if(!response.ok)throw Error('fixture create '+response.status);
   const data=await response.json();STORAGE.set(STORAGE.roomState(data.publicId),{deviceId,secret});upsertChat(data.publicId,{});
   const encrypted=[];for(let i=0;i<16;i++)encrypted.push(await encryptText('History '+i+' '+('variable line '.repeat(i*5)),key));
   out.push({roomId:data.publicId,deviceId,count:n,incoming:false,encrypted});
  }
  return out;
 },count);
 const [long,short]=JSON.parse(execFileSync(process.execPath,[path.join(root,'scripts/seed-history174.cjs')],{input:JSON.stringify({database:path.join(temp,'test.sqlite'),fixtures}),encoding:'utf8'}));
 await page.evaluate(({long,short})=>{window.a190=long;window.b190=short;},{long,short});
 const wait=()=>page.waitForFunction(()=>state.roomId===a190.roomId&&chatViewReadyRoomId===a190.roomId&&!activeChatHistory.loading);
 const open=async()=>{await page.evaluate(()=>openChat(a190.roomId));await wait();};
 const settled=()=>page.waitForTimeout(750);
 const wheel=async delta=>{await page.locator('#messages').hover();await page.mouse.wheel(0,delta);await settled();};
 const snapshot=()=>page.evaluate(()=>{const b=document.getElementById('messages');return {mode:FPScroll173.positionState.mode(),top:b.scrollTop,gap:b.scrollHeight-b.clientHeight-b.scrollTop,anchor:getFirstVisibleMessageAnchor(b),mounted:FPHistory174.snapshot().mounted,hasNewer:activeChatHistory.hasNewer,saved:JSON.parse(localStorage.getItem('fpchat:scroll190:'+encodeURIComponent(state.roomId)+':'+encodeURIComponent(activeChatDeviceId))||'null')};});
 await check('open real history at tail',async()=>{await open();const s=await snapshot();assert(s.gap<=2,JSON.stringify(s));assert(s.mounted<=300);return s;});
 await check('trusted wheel saves visible anchor',async()=>{await wheel(-600);const s=await snapshot();assert.equal(s.mode,'READ_HISTORY');assert(s.saved&&!s.saved.atBottom,JSON.stringify(s));assert.equal(s.saved.anchorMessageId,s.anchor.anchorMessageId);return s;});
 await check('automatic card growth above viewport preserves anchor and revision',async()=>{const before=await snapshot();await page.evaluate(()=>{const b=document.getElementById('messages'),rows=[...b.querySelectorAll('.bubble-wrap.msg')],a=getFirstVisibleMessageAnchor(b),i=rows.findIndex(n=>Number(n.dataset.messageId)===a.anchorMessageId);if(i<1)throw Error('fixture requires preceding row');const row=rows[i-1];row.style.minHeight=(row.getBoundingClientRect().height+220)+'px';});await settled();const after=await snapshot();assert.equal(after.anchor.anchorMessageId,before.anchor.anchorMessageId);assert(Math.abs(after.anchor.anchorOffsetPx-before.anchor.anchorOffsetPx)<=2,JSON.stringify({before,after}));assert.equal(after.saved.positionVersion,before.saved.positionVersion);return {before,after};});
 await check('room switch and return restores local anchor',async()=>{const before=await snapshot();await page.evaluate(()=>openChat(b190.roomId));await open();const after=await snapshot();assert.equal(after.anchor.anchorMessageId,before.saved.anchorMessageId);assert(Math.abs(after.anchor.anchorOffsetPx-before.saved.anchorOffsetPx)<=2,JSON.stringify({before,after}));return {before,after};});
 await check('out-of-order real server writes retain newest revision',async()=>{const value=await page.evaluate(async()=>{const room=b190.roomId,deviceId=getOrCreateDeviceId(),v=Date.now()*1000;const write=async p=>{const r=await fetch('/api/rooms/'+room+'/view-state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,...p})});if(!r.ok)throw Error('save '+r.status);return r.json();};await write({atBottom:true,anchorMessageId:null,anchorOffsetPx:0,positionVersion:v+1,positionWriter:'audit'});const stale=await write({atBottom:false,anchorMessageId:b190.first,anchorOffsetPx:7,positionVersion:v,positionWriter:'audit'});return stale;});assert.equal(value.applied,false);assert.equal(value.viewState.atBottom,true);return value;});
 await check('tail navigation and late growth hold true bottom',async()=>{await page.evaluate(()=>FPScroll173.navigateBottom(document.getElementById('messages')));await page.waitForFunction(()=>!activeChatHistory.loading&&!activeChatHistory.hasNewer&&isMessagesAtBottom());await settled();await page.evaluate(()=>{const r=[...document.querySelectorAll('#messages .bubble-wrap.msg')].at(-1);r.style.minHeight=(r.getBoundingClientRect().height+300)+'px';});await settled();const s=await snapshot();assert(s.gap<=2,JSON.stringify(s));assert.equal(s.mode,'FOLLOW_BOTTOM');return s;});
 await check('mobile-sized viewport, keyboard analogue and orientation',async()=>{await page.setViewportSize({width:390,height:844});await settled();await page.locator('#msgInput').focus();await page.setViewportSize({width:390,height:520});await settled();let s=await snapshot();assert(s.gap<=2,JSON.stringify(s));await page.locator('#msgInput').blur();await page.setViewportSize({width:844,height:390});await settled();s=await snapshot();assert(s.gap<=2,JSON.stringify(s));await page.setViewportSize({width:1100,height:760});await settled();return s;});
 await check('full bidirectional history traversal bounded DOM and stable anchor',async()=>{await page.evaluate(()=>FPScroll173.navigateBottom(document.getElementById('messages')));await page.waitForFunction(()=>!activeChatHistory.loading&&!activeChatHistory.hasNewer);let max=0,maxDrift=0,pages=0;const started=Date.now();for(const direction of ['older','newer']){for(let i=0;i<Math.ceil(count/100)+4;i++){const s=await page.evaluate(async direction=>{const box=document.getElementById('messages');if(direction==='older'?!activeChatHistory.hasMore:!activeChatHistory.hasNewer)return {done:true};while(activeChatHistory.loading)await new Promise(r=>setTimeout(r,20));FPScroll173.write(box,direction==='older'?0:box.scrollHeight,'auto');const anchor=getFirstVisibleMessageAnchor(box);await FPHistory174.load(direction);const node=findMessageElement(anchor.anchorMessageId);return{done:false,drift:node?Math.abs(node.getBoundingClientRect().top-box.getBoundingClientRect().top-anchor.anchorOffsetPx):Infinity,mounted:FPHistory174.snapshot().mounted};},direction);if(s.done)break;pages++;max=Math.max(max,s.mounted);maxDrift=Math.max(maxDrift,s.drift);assert(s.mounted<=300,JSON.stringify(s));assert(s.drift<=2,JSON.stringify(s));}}return{count,pages,max,maxDrift,elapsedMs:Date.now()-started};});
 await check('no uncaught browser errors',()=>{assert.deepEqual(errors,[]);return {errors};});
}).catch(e=>{results.push({name:'harness',status:'FAIL',error:e.stack});console.error(e);}).finally(()=>{const report={count,results,passed:results.filter(x=>x.status==='PASS').length,failed:results.filter(x=>x.status==='FAIL').length};fs.mkdirSync('audit-results',{recursive:true});fs.writeFileSync('audit-results/scroll-'+count+'.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(report.failed)process.exitCode=1;});
