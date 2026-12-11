'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {run}=require('./browser-harness174.cjs');
const results=[];
run(async({newClient,errors,temp,root})=>{
 const page=await newClient();
 const check=async(name,fn)=>{try{const metrics=await fn();results.push({name,status:'PASS',metrics});console.log('PASS',name,JSON.stringify(metrics));}catch(e){results.push({name,status:'FAIL',error:e.stack});console.error('FAIL',name,e.stack);}};
 const fixture=await page.evaluate(async()=>{const deviceId=getOrCreateDeviceId(),secret='native190',key=await deriveKey(secret),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
 const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName:state.nick,deviceId,roomSecret:secret,...recovery})});if(!r.ok)throw Error('create');const data=await r.json();STORAGE.set(STORAGE.roomState(data.publicId),{deviceId,secret});upsertChat(data.publicId,{});
 const encrypted=[];for(let i=0;i<16;i++)encrypted.push(await encryptText('Native '+i+' '+('line text '.repeat(i*5)),key));return{roomId:data.publicId,deviceId,count:1000,incoming:false,encrypted};});
 const seed=JSON.parse(execFileSync(process.execPath,[path.join(root,'scripts/seed-history174.cjs')],{input:JSON.stringify({database:path.join(temp,'test.sqlite'),fixtures:[fixture]}),encoding:'utf8'}))[0];
 await page.evaluate(s=>window.audit190=s,seed);
 const settle=()=>page.waitForTimeout(800);
 const snap=()=>page.evaluate(()=>{const box=document.getElementById('messages');return{top:box.scrollTop,gap:box.scrollHeight-box.clientHeight-box.scrollTop,anchor:getFirstVisibleMessageAnchor(box),mode:FPScroll173.positionState.mode(),mounted:FPHistory174.snapshot().mounted,saved:JSON.parse(localStorage.getItem('fpchat:scroll190:'+encodeURIComponent(state.roomId)+':'+encodeURIComponent(activeChatDeviceId))||'null')};});
 const open=async()=>{await page.evaluate(()=>openChat(audit190.roomId));await page.waitForFunction(()=>chatViewReadyRoomId===audit190.roomId);};
 const tail=async()=>{await page.evaluate(()=>FPScroll173.navigateBottom(document.getElementById('messages')));await page.waitForFunction(()=>!activeChatHistory.loading&&!activeChatHistory.hasNewer&&isMessagesAtBottom());await settle();};
 const wheel=async delta=>{await page.locator('#messages').hover();await page.mouse.wheel(0,delta);};
 await open();
 await check('native wheel from tail through delayed older page',async()=>{
  await tail();let release,started;
  const gate=new Promise(r=>release=r),seen=new Promise(r=>started=r);
  const matcher=url=>url.pathname.endsWith('/rooms/'+seed.roomId+'/messages')&&url.searchParams.has('before');
  await page.route(matcher,async route=>{started();await gate;await route.continue();});
  try{
   await wheel(-100000);
   await Promise.race([seen,new Promise((_,reject)=>setTimeout(()=>reject(Error('older request missing')),5000))]);
   await page.waitForTimeout(400);const before=await snap();release();
   await page.waitForFunction(()=>!activeChatHistory.loading&&FPHistory174.snapshot().mounted>=200);await settle();
   const after=await snap();const drift=await page.evaluate(a=>{const n=findMessageElement(a.anchorMessageId);return n?Math.abs(n.getBoundingClientRect().top-document.getElementById('messages').getBoundingClientRect().top-a.anchorOffsetPx):null;},before.anchor);
   console.log('NATIVE_GEOMETRY',JSON.stringify({before,after,drift}));assert(drift!==null&&drift<=2,JSON.stringify({before,after,drift}));return{before,after,drift};
  }finally{release();await page.unroute(matcher);}
 });
 await check('actual checklist creation, edit-mode growth, item append and tail pin',async()=>{
  await tail();
  const data=await page.evaluate(async()=>{const deviceId=activeChatDeviceId,items=[];for(let i=0;i<8;i++)items.push({id:'item-'+i,...await encryptText('Checklist item '+i)});
   const r=await fetch('/api/rooms/'+state.roomId+'/checklists',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,clientMessageId:'audit-checklist-190',title:await encryptText('Audit checklist'),mode:'public',items})});if(!r.ok)throw Error('checklist create '+r.status+' '+await r.text());const data=await r.json();await processStableIncomingMessage(state.roomId,data.message,deviceId,{notify:false});return data;});
  const row=page.locator('#messages [data-message-id="'+data.message.id+'"]');
  await row.locator('.fp-checklist-item189').first().waitFor();await settle();const first=await snap();assert(first.gap<=2,JSON.stringify(first));
  // Use DOM click because a large checklist's header may be above the viewport;
  // Playwright click would scroll the element into view and change the fixture.
  await row.locator('.fp-checklist-edit-toggle189').evaluate(e=>e.click());await settle();const editing=await snap();assert(editing.gap<=2,JSON.stringify(editing));
  const patch=await page.evaluate(async id=>{const r=await fetch('/api/rooms/'+state.roomId+'/messages/'+id+'/checklist',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:activeChatDeviceId,revision:0,operation:{op:'add',item:{id:'audit-added',...await encryptText('Added while visible')}}})});return {status:r.status,data:await r.json()};},data.message.id);
  assert.equal(patch.status,200);await page.waitForFunction(id=>findMessageElement(id)?.querySelectorAll('.fp-checklist-item189').length===9,data.message.id);await settle();const after=await snap();assert(after.gap<=2,JSON.stringify(after));return{first,editing,after};
 });
 await check('offline save, reopen and retry',async()=>{
  await tail();
  const matcher=url=>url.pathname.endsWith('/view-state');
  await page.route(matcher,route=>route.request().method()==='PUT'?route.abort():route.continue());
  try{await wheel(-700);await settle();const before=await snap();assert(before.saved&&!before.saved.atBottom);await page.evaluate(()=>showChatsList());await open();const after=await snap();assert.equal(after.anchor.anchorMessageId,before.saved.anchorMessageId);assert(Math.abs(after.anchor.anchorOffsetPx-before.saved.anchorOffsetPx)<=2);return{before,after};}finally{await page.unroute(matcher);await page.evaluate(()=>FPScroll173.positionState.retry());}
 });
 await check('all 1000 messages traversed using trusted wheel input in both directions',async()=>{
  await tail();await page.evaluate(()=>openChat(audit190.roomId));await page.waitForFunction(()=>chatViewReadyRoomId===audit190.roomId);
  const visited=new Set();const stats=[];const collect=async()=>{for(const id of await page.locator('#messages .bubble-wrap.msg').evaluateAll(rows=>rows.map(n=>Number(n.dataset.messageId)).filter(Number.isSafeInteger)))if(id>=seed.first&&id<=seed.last)visited.add(id);};
  await collect();let maxMounted=0,maxDrift=0;
  for(const direction of ['older','newer']){
   for(let i=0;i<15;i++){
    const flag=await page.evaluate(direction=>direction==='older'?activeChatHistory.hasMore:activeChatHistory.hasNewer,direction);if(!flag)break;
    let release,started;const gate=new Promise(r=>release=r),seen=new Promise(r=>started=r);
    const matcher=url=>url.pathname.endsWith('/rooms/'+seed.roomId+'/messages')&&url.searchParams.has(direction==='older'?'before':'after');
    await page.route(matcher,async route=>{started();await gate;await route.continue();});
    try{
     await wheel(direction==='older'?-100000:100000);
     await Promise.race([seen,new Promise((_,reject)=>setTimeout(()=>reject(Error('history page not requested: '+direction)),5000))]);
     await page.waitForTimeout(300);const before=await snap();release();await page.waitForFunction(()=>!activeChatHistory.loading);await settle();
     const after=await snap();const drift=await page.evaluate(a=>{const n=findMessageElement(a.anchorMessageId);return n?Math.abs(n.getBoundingClientRect().top-document.getElementById('messages').getBoundingClientRect().top-a.anchorOffsetPx):null;},before.anchor);
     maxMounted=Math.max(maxMounted,after.mounted);if(drift!==null)maxDrift=Math.max(maxDrift,drift);
     stats.push({direction,page:i+1,mounted:after.mounted,drift,first:after.anchor.anchorMessageId});await collect();
     console.log('PAGE190',JSON.stringify(stats.at(-1)));assert(drift!==null&&drift<=2,JSON.stringify(stats.at(-1)));assert(after.mounted<=300);
    }finally{release();await page.unroute(matcher);}
   }
  }
  assert.equal(visited.size,1000);return{visited:visited.size,pages:stats.length,maxMounted,maxDrift,stats};
 });
 await check('card height mutation during native scroll quiet period must not change anchor',async()=>{
  await tail();await page.evaluate(()=>openChat(audit190.roomId));await settle();
  await wheel(-900);
  await page.waitForFunction(()=>FPScroll173.positionState.interacting()&&FPScroll173.positionState.mode()==='READ_HISTORY');
  const before=await page.evaluate(()=>{const b=document.getElementById('messages'),a=getFirstVisibleMessageAnchor(b),rows=[...b.querySelectorAll('.bubble-wrap.msg')],i=rows.findIndex(n=>Number(n.dataset.messageId)===a.anchorMessageId);if(i<1)throw Error('no preceding row');const row=rows[i-1];const original=row.getBoundingClientRect().height;row.style.minHeight=(original+300)+'px';return{anchor:a,top:b.scrollTop};});
  await settle();const after=await snap();const drift=await page.evaluate(a=>{const n=findMessageElement(a.anchorMessageId);return n?Math.abs(n.getBoundingClientRect().top-document.getElementById('messages').getBoundingClientRect().top-a.anchorOffsetPx):null;},before.anchor);
  console.log('ACTIVE_RESIZE',JSON.stringify({before,after,drift}));assert(drift!==null&&drift<=2,JSON.stringify({before,after,drift}));return{before,after,drift};
 });
 await check('uncaught browser errors',()=>{assert.deepEqual(errors,[]);return errors;});
}).catch(e=>{results.push({name:'harness',status:'FAIL',error:e.stack});console.error(e);}).finally(()=>{const report={results,passed:results.filter(x=>x.status==='PASS').length,failed:results.filter(x=>x.status==='FAIL').length};fs.mkdirSync('audit-results',{recursive:true});fs.writeFileSync('audit-results/native.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(report.failed)process.exitCode=1;});
