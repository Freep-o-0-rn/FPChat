'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
run(async({newClient,origin,errors})=>{
 const sender=await newClient(),receiver=await newClient();
 for(const page of [sender,receiver])await page.setViewportSize({width:390,height:844});
 await sender.evaluate(()=>{state.nick='Sender193';localStorage.setItem(STORAGE.nick,state.nick);});
 await receiver.evaluate(()=>{state.nick='Receiver193';localStorage.setItem(STORAGE.nick,state.nick);});
 const a=await sender.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret='scheduled-receiver193-'+crypto.randomUUID();
   const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
   if(!r.ok)throw Error('room create '+r.status);
   const d=await r.json();
   STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink,inviteExpiresAt:d.inviteExpiresAt});
   upsertChat(d.publicId,{});return {roomId:d.publicId,deviceId,inviteLink:d.inviteLink};
 });
 assert(a.inviteLink);
 const b=await receiver.evaluate(async invite=>{
   const code=String(invite).split('/i/')[1]?.split(/[?#]/)[0]||'';
   const deviceId=getOrCreateDeviceId();
   const r=await fetch('/api/invites/'+encodeURIComponent(code)+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick})});
   if(!r.ok)throw Error('invite join '+r.status);
   const d=await r.json();STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});
   return {roomId:d.publicId,deviceId};
 },a.inviteLink);
 assert.equal(a.roomId,b.roomId);assert.notEqual(a.deviceId,b.deviceId);
 for(const page of [sender,receiver]){
   await page.evaluate(async room=>{showChatsList();await openChat(room);},a.roomId);
   await page.waitForFunction(room=>state.roomId===room&&state.ws?.readyState===WebSocket.OPEN&&document.querySelector('#sendForm'),a.roomId);
 }
 await receiver.evaluate(()=>{window.received193=[];state.ws.addEventListener('message',e=>{try{received193.push(JSON.parse(e.data));}catch{}});});
 const base=origin+'/api/rooms/'+a.roomId;
 const request=async(path,device,method='GET',body={})=>{
   const r=await fetch(base+path+(method==='GET'?'?deviceId='+encodeURIComponent(device):''),{method,...(method==='GET'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,deviceId:device})})});
   return {status:r.status,data:await r.json()};
 };
 const calendar=sender.locator('.fp-scheduled193-calendar');
 await calendar.waitFor({state:'attached'});
 assert.equal(await calendar.isVisible(),false);
 await sender.locator('#msgInput').fill('Keyboard focus test');
 await sender.locator('#msgInput').focus();
 const textSend=sender.locator('#sendBtn');
 await textSend.hover();await sender.mouse.down();await sender.waitForTimeout(650);await sender.mouse.up();
 await sender.locator('.fp-scheduled193-overlay').waitFor();
 assert.deepEqual(await sender.locator('.fp-scheduled193-panel > button').allTextContents(),['◷  Отправить позже','Посмотреть отложенные сообщения']);
 assert.equal(await sender.evaluate(()=>document.activeElement?.id==='msgInput'),false);
 const bounds=await sender.locator('.fp-scheduled193-panel').evaluate(el=>{const r=el.getBoundingClientRect(),v=visualViewport;return {top:r.top,bottom:r.bottom,min:v.offsetTop,max:v.offsetTop+v.height};});
 assert(bounds.top>=bounds.min-1&&bounds.bottom<=bounds.max+1,JSON.stringify(bounds));
 await sender.getByRole('button',{name:'Закрыть',exact:true}).click();
 await sender.locator('#msgInput').fill('');
 async function prepare(){
   return sender.evaluate(async()=>{
     const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;
     const cx=canvas.getContext('2d');cx.fillStyle='red';cx.fillRect(0,0,32,32);
     const png=await new Promise(r=>canvas.toBlob(r,'image/png'));
     const thumb=await new Promise(r=>canvas.toBlob(r,'image/webp'));
     // Video bytes deliberately small: transport and encryption, not codec playback.
     const video=new File([new Uint8Array([1,2,3,4,5,6,7,8])],'test.webm',{type:'video/webm'});
     const files=[new File([png],'test.png',{type:'image/png'}),video];
     const items=files.map((file,i)=>({id:crypto.randomUUID(),file,kind:i?'video':'image',objectUrl:URL.createObjectURL(file),thumbnailBlob:thumb,thumbnailObjectUrl:URL.createObjectURL(thumb),width:32,height:32,durationSeconds:i?1:0,uploadedMedia:null,uploadError:null}));
     items.forEach(item=>FPMediaManager177.ownPreviewThumbnailObjectUrl(item));
     const preview={roomId:state.roomId,items,caption:'',sending:false,failedIndex:null};
     FPMediaManager177.open(preview,next=>{mediaPreviewState=next;renderMediaPreviewModal();});
     return Promise.all(files.map(async file=>Array.from(new Uint8Array(await file.arrayBuffer()))));
   });
 }
 async function schedule(){
   const bytes=await prepare();
   await sender.locator('.media-caption-input').focus();
   const send=sender.locator('.media-send-btn');await send.hover();await sender.mouse.down();await sender.waitForTimeout(650);await sender.mouse.up();
   await sender.locator('.fp-scheduled193-overlay').waitFor();
   assert.equal(await sender.evaluate(()=>document.activeElement?.matches('.media-caption-input')),false);
   assert.deepEqual(await sender.locator('.fp-scheduled193-panel > button').allTextContents(),['◷  Отправить позже','Посмотреть отложенные сообщения']);
   await sender.locator('.fp-scheduled193-panel').getByText('Отправить позже').click();
   await sender.setViewportSize({width:320,height:650});
   const field=sender.locator('.fp-scheduled193-date input');
   const measure=await field.evaluate(el=>{const r=el.getBoundingClientRect(),p=el.closest('.fp-scheduled193-panel').getBoundingClientRect(),style=getComputedStyle(el.closest('.fp-scheduled193-panel'));return {left:r.left,right:r.right,min:p.left+parseFloat(style.paddingLeft),max:p.right-parseFloat(style.paddingRight)};});
   assert(measure.left>=measure.min-1&&measure.right<=measure.max+1,JSON.stringify(measure));
   const future=await field.inputValue();
   await field.fill('2020-01-01T00:00');
   await sender.getByRole('button',{name:'Запланировать',exact:true}).click();
   assert.equal(await sender.locator('.fp-scheduled193-error').textContent(),'Укажите будущую дату и время (не более года).');
   await field.fill(future);
   await sender.setViewportSize({width:390,height:844});
   await sender.getByRole('button',{name:'Запланировать',exact:true}).click();
   await sender.locator('.media-preview-overlay').waitFor({state:'detached',timeout:20000});
   await calendar.waitFor({state:'visible'});
   const items=(await request('/scheduled',a.deviceId)).data.items;
   assert.equal(items.length,1);assert.equal(items[0].type,'media');assert.equal(items[0].media.length,2);
   return {item:items[0],bytes};
 }
 const first=await schedule();
 assert.deepEqual((await request('/scheduled',b.deviceId)).data.items,[]);
 assert(!(await request('/messages',b.deviceId)).data.messages.some(m=>m.type==='media'));
 for(const media of first.item.media){
   for(const endpoint of ['blob','thumb']){
     const deny=await fetch(origin+'/api/media/'+media.public_id+'/'+endpoint+'?deviceId='+b.deviceId);assert.equal(deny.status,403);
     const own=await fetch(origin+'/api/media/'+media.public_id+'/'+endpoint+'?deviceId='+a.deviceId);assert(own.ok);
   }
 }
 const stale=await request('/media/pending',a.deviceId,'DELETE',{mediaIds:first.item.media.map(m=>m.id)});
 assert.equal(stale.status,200);assert.equal(stale.data.deleted,0);
 // An ordinary pending cleanup cannot destroy a reserved album.
 for(const media of first.item.media)assert((await fetch(origin+'/api/media/'+media.public_id+'/blob?deviceId='+a.deviceId)).ok);
 await calendar.click();
 await sender.getByRole('button',{name:'Изменить',exact:true}).click();
 await sender.getByRole('button',{name:'Сохранить',exact:true}).click();
 await sender.getByText('Вложения: 2 · Фото, Видео',{exact:true}).waitFor();
 await sender.getByRole('button',{name:'Отправить сейчас',exact:true}).click();
 await sender.getByText('Нет отложенных сообщений',{exact:true}).waitFor();
 await calendar.waitFor({state:'hidden'});
 await sender.getByRole('button',{name:'Закрыть',exact:true}).click();
 const row=receiver.locator('#messages .msg[data-message-type="media"]');
 await row.waitFor();
 const id=Number(await row.getAttribute('data-message-id'));
 const event=await receiver.evaluate(id=>received193.find(e=>e.type==='message:new'&&e.message.id===id),id);
 assert(event);assert.equal(event.message.client_message_id,null);
 assert.deepEqual(event.message.media.map(m=>m.media_kind),['image','video']);
 assert(!Object.keys(event.message).some(k=>/scheduled|due|planned/i.test(k)));
 const decoded=await receiver.evaluate(async message=>Promise.all(message.media.map(async m=>{
   const response=await fetch('/api/media/'+m.public_id+'/blob?deviceId='+activeChatDeviceId);
   if(!response.ok)throw Error('missing published media');
   const plain=await decryptBlobWithIvPrefix(await response.blob(),m.mime_type,state.key);
   return Array.from(new Uint8Array(await plain.arrayBuffer()));
 })),event.message);
 assert.deepEqual(decoded,first.bytes);
 // Deleting a queued album removes reserved blobs, not the published album.
 const second=await schedule();
 const remove=await request('/scheduled/'+second.item.clientId,a.deviceId,'DELETE',{revision:second.item.revision});
 assert.equal(remove.status,200);
 for(const media of second.item.media)assert.equal((await fetch(origin+'/api/media/'+media.public_id+'/blob?deviceId='+a.deviceId)).status,404);
 for(const media of first.item.media)assert((await fetch(origin+'/api/media/'+media.public_id+'/blob?deviceId='+b.deviceId)).ok);
 assert.deepEqual(errors,[]);
 console.log('PASS keyboard focus, empty calendar, scheduled encrypted photo/video, recipient denial before publication, pending cleanup protection, edit empty caption, standard album, byte-for-byte decryption and cancellation');
}).catch(error=>{console.error(error);process.exitCode=1;});
