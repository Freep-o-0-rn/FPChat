'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {run}=require('./browser-harness174.cjs');
run(async({newClient,origin,temp,root,errors})=>{
 const page=await newClient();await page.setViewportSize({width:390,height:844});
 const fixture=await page.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret='push-open1931',key=await deriveKey(secret),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName:state.nick,deviceId,roomSecret:secret,...recovery})});
   if(!response.ok)throw Error('fixture create');
   const data=await response.json();STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId});upsertChat(data.publicId,{});
   return {roomId:data.publicId,deviceId,count:450,incoming:true,encrypted:[await encryptText('Push message fixture',key)]};
 });
 const seed=JSON.parse(execFileSync(process.execPath,[path.join(root,'scripts/seed-history174.cjs')],{input:JSON.stringify({database:path.join(temp,'test.sqlite'),fixtures:[fixture]}),encoding:'utf8'}))[0];
 const storeOld=()=>page.evaluate(({fixture,seed})=>{
   localStorage.setItem('fpchat:scroll190:'+encodeURIComponent(fixture.roomId)+':'+encodeURIComponent(fixture.deviceId),JSON.stringify({atBottom:false,anchorMessageId:seed.first+5,anchorOffsetPx:8,positionVersion:Date.now()*1000,positionWriter:'test'}));
 },{fixture,seed});
 await storeOld();
 await page.evaluate(room=>openChat(room),fixture.roomId);
 await page.waitForFunction(room=>chatViewReadyRoomId===room,fixture.roomId);
 assert.equal(await page.locator('#messages [data-message-id="'+seed.last+'"]').count(),0,'fixture must have old window');
 async function push(id){
   await page.evaluate(({roomId,id})=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'open-chat',roomId,messageId:id}})),{roomId:fixture.roomId,id});
 }
 const visible=id=>page.waitForFunction(id=>{
   if(typeof chatViewReadyRoomId==='undefined'||chatViewReadyRoomId!==state.roomId)return false;
   const el=findMessageElement(id),box=document.getElementById('messages');if(!el||!box)return false;
   const a=el.getBoundingClientRect(),b=box.getBoundingClientRect();return a.bottom>b.top&&a.top<b.bottom;
 },id,{timeout:15000});
 await push(seed.last);await visible(seed.last);
 assert.equal(await page.locator('#messages [data-message-id="'+seed.last+'"]').count(),1);
 // Click an older notification outside the latest page, not just newest.
 const middle=seed.first+270;await push(middle);await visible(middle);
 // An unavailable history request must not be mistaken for a deleted target.
 let interrupted=false;
 await page.route('**/api/rooms/'+fixture.roomId+'/messages?*',async route=>{
   if(!interrupted&&new URL(route.request().url()).searchParams.has('before')){interrupted=true;await route.fulfill({status:503,body:'temporary'});}
   else await route.continue();
 });
 await push(seed.last);await visible(seed.last);
 await push(seed.first+75);await visible(seed.first+75);
 assert(interrupted);
 await page.unroute('**/api/rooms/'+fixture.roomId+'/messages?*');
 // Legacy SW notifications do not carry the message id. Open the current tail.
 await push(null);await visible(seed.last);
 // Deleted / unavailable notification target falls back to tail.
 await push(seed.last+100000);await visible(seed.last);
 // Cold launch with push URL, same stored room and stale saved anchor.
 await storeOld();await page.goto(origin+'/chat/'+fixture.roomId+'?push=1&messageId='+seed.last);
 await visible(seed.last);
 assert.equal(await page.evaluate(()=>new URL(location.href).searchParams.has('push')),false);
 assert.deepEqual(errors,[]);
 console.log('PASS push notification: old saved anchor, exact recent/older target, legacy no id, unavailable target, cold URL');
}).catch(error=>{console.error(error);process.exitCode=1;});
