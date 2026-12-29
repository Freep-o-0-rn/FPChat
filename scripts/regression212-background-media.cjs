'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Database=require('better-sqlite3'),{run}=require('./browser-harness174.cjs');
run(async({newClient,origin,errors,temp})=>{
 const sender=await newClient(p=>p.setViewportSize({width:390,height:844})),receiver=await newClient(p=>p.setViewportSize({width:390,height:844}));
 const create=label=>sender.evaluate(async label=>{
   const deviceId=getOrCreateDeviceId(),secret='background212-'+crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:label,roomSecret:secret,...recovery})});
   if(!r.ok)throw Error('create '+r.status);const d=await r.json();
   STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink,inviteExpiresAt:d.inviteExpiresAt});upsertChat(d.publicId,{});
   return {roomId:d.publicId,deviceId,inviteLink:d.inviteLink};
 },label);
 const join=fixture=>receiver.evaluate(async invite=>{
   const code=String(invite).split('/i/')[1]?.split(/[?#]/)[0]||'',deviceId=getOrCreateDeviceId();
   const r=await fetch('/api/invites/'+encodeURIComponent(code)+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Receiver212'})});
   if(!r.ok)throw Error('join '+r.status);const d=await r.json();
   STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});return {roomId:d.publicId,deviceId};
 },fixture.inviteLink);
 const a=await create('Room A'),b=await create('Room B');await join(a);await join(b);
 async function open(page,room){await page.evaluate(async id=>{showChatsList();await openChat(id);},room);await page.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&state.ws?.readyState===WebSocket.OPEN,room);}
 await open(sender,a.roomId);await open(receiver,a.roomId);
 const nav=await sender.evaluate(()=>performance.timeOrigin);
 const preview=sender.locator('.media-preview-overlay'),dock=sender.locator('#fp-media212-dock');
 const makePhoto=async names=>sender.evaluate(async names=>{
   const files=[];for(const name of names){const c=document.createElement('canvas');c.width=48;c.height=32;const ctx=c.getContext('2d');ctx.fillStyle='#358aca';ctx.fillRect(0,0,48,32);const blob=await new Promise(r=>c.toBlob(r,'image/png'));files.push(new File([blob],name,{type:'image/png'}));}
   const p=await openMediaPreviewFromFiles(files);window.lastPreview212=p;return p.items.length;
 },names);
 async function sendText(page,text){await page.locator('#msgInput').fill(text);await page.locator('#sendBtn').click();}
 await sender.evaluate(room=>{
   const original=FPNetwork171,originalWs=WebSocket.prototype.send,originalHandle=handleStableWsPayload;
   window.test212={room,hold:true,started:[],releases:[],frames:[],dropFirstAck:false,dropped:[],failNext:false,heldCount:0,aborts:0};
   const t=window.test212;
   window.FPNetwork171=Object.freeze({...original,async upload(opts){
     const id=opts.body?.get?.('uploadId');t.started.push({id,url:opts.url});
     if(t.hold&&opts.url.includes('/'+t.room+'/')){
       t.heldCount++;await new Promise((resolve,reject)=>{
         const abort=()=>{t.aborts++;reject(new DOMException('Aborted','AbortError'));};
         opts.signal?.addEventListener('abort',abort,{once:true});
         t.releases.push(()=>{opts.signal?.removeEventListener('abort',abort);resolve();});
       });
     }
     const r=await original.upload(opts);if(t.failNext){t.failNext=false;throw Error('Simulated lost upload response');}return r;
   }});
   WebSocket.prototype.send=function(raw){try{const p=JSON.parse(raw);if(p.type==='message:send'&&p.messageType==='media')t.frames.push(p);}catch{}return originalWs.call(this,raw);};
   handleStableWsPayload=function(payload,deviceId){
     const id=payload.clientMessageId||payload.message?.client_message_id;
     if(t.dropFirstAck&&payload.roomId===t.room&&payload.message?.type==='media'&&id){
       const attempts=t.frames.filter(x=>x.clientMessageId===id).length;
       if(attempts===1){t.dropped.push(payload.type);return Promise.resolve();}
     }
     return originalHandle(payload,deviceId);
   };
 },a.roomId);
 assert.equal(await makePhoto(['first.png']),1);
 await preview.locator('.media-caption-input').fill('Album A');
 const add=preview.getByRole('button',{name:'Добавить фото или видео'});
 const choose=sender.waitForEvent('filechooser');await add.click();
 const picker=await choose;assert(picker.isMultiple());assert.equal(await picker.element().getAttribute('accept'),'image/*,video/*');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ngX8AAAAASUVORK5CYII=','base64');
 await picker.setFiles({name:'second.png',mimeType:'image/png',buffer:png});
 await sender.waitForFunction(()=>mediaPreviewState?.items.length===2);
 assert.equal(await preview.locator('.media-preview-item').count(),2);assert.equal(await preview.locator('.media-caption-input').inputValue(),'Album A');
 assert.deepEqual(await sender.evaluate(()=>mediaPreviewState.items.map(i=>i.file.name)),['first.png','second.png']);
 for(const width of [320,390,1100]){
   await sender.setViewportSize({width,height:760});
   const sizes=await preview.locator('.media-preview-header').evaluate(el=>({h:el.clientHeight,w:el.clientWidth,scroll:el.scrollWidth,controls:[...el.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().width))}));
   assert(sizes.h>=50&&sizes.scroll<=sizes.w+1&&sizes.controls.every(n=>n===40),JSON.stringify(sizes));
 }
 await sender.setViewportSize({width:390,height:844});
 if(process.env.FPCHAT212_SCREENSHOT_DIR)await sender.screenshot({path:path.join(process.env.FPCHAT212_SCREENSHOT_DIR,'preview.png')});
 await preview.getByRole('button',{name:'Свернуть',exact:true}).click();await preview.waitFor({state:'detached'});
 await dock.getByText('Черновик медиа').waitFor();assert.equal(await sender.evaluate(()=>test212.started.length),0);
 await dock.getByRole('button',{name:'Развернуть'}).click();await preview.waitFor();assert.equal(await preview.locator('.media-caption-input').inputValue(),'Album A');
 assert.equal(await preview.locator('.media-preview-item').count(),2);
 console.log('PASS 212 compact header, actual add picker and order/caption, minimize and restore draft without uploading');
 await preview.getByRole('button',{name:'Отправить',exact:true}).click();await preview.waitFor({state:'detached'});
 await sender.waitForFunction(()=>test212.heldCount===1);
 assert.equal(await sender.evaluate(()=>[...pendingTextSends.values()].filter(x=>x.payload.messageType==='media').length),0);
 await dock.waitFor();await dock.getByText('Загрузка 0%').waitFor();
 if(process.env.FPCHAT212_SCREENSHOT_DIR)await sender.screenshot({path:path.join(process.env.FPCHAT212_SCREENSHOT_DIR,'minimized.png')});
 const pillBounds=await sender.evaluate(()=>{const pill=document.getElementById('newMessagesPill'),old=pill.classList.contains('hidden');pill.classList.remove('hidden');const bottom=pill.getBoundingClientRect().bottom,top=document.getElementById('fp-media212-dock').getBoundingClientRect().top;if(old)pill.classList.add('hidden');return {bottom,top};});
 assert(pillBounds.bottom<=pillBounds.top+2,JSON.stringify(pillBounds));

 await sendText(sender,'Text during upload A');
 await receiver.getByText('Text during upload A',{exact:true}).waitFor();
 assert.equal(await receiver.getByText('Album A',{exact:true}).count(),0);
 await open(sender,b.roomId);await open(receiver,b.roomId);
 await sendText(sender,'Text B while A uploads');await receiver.getByText('Text B while A uploads',{exact:true}).waitFor();
 assert.equal(await makePhoto(['other.png']),1);await preview.locator('.media-caption-input').fill('Album B');
 await preview.getByRole('button',{name:'Отправить',exact:true}).click();await preview.waitFor({state:'detached'});
 await receiver.getByText('Album B',{exact:true}).waitFor();
 assert.equal(await sender.evaluate(()=>test212.heldCount),1);
 await sender.waitForFunction(()=>FPMediaSend170.snapshot().length===1);
 // Restore the original uploading album from a different room, but do not edit it.
 await dock.getByRole('button',{name:'Развернуть'}).click();await preview.waitFor();
 assert.equal(await sender.evaluate(()=>state.roomId),a.roomId);
 assert(await preview.getByRole('button',{name:'Добавить фото или видео'}).isDisabled());
 assert.equal(await preview.locator('.media-caption-input').getAttribute('readonly'),'');
 await preview.getByRole('button',{name:'Свернуть'}).click();await preview.waitFor({state:'detached'});
 await sender.evaluate(()=>showChatsList());await dock.waitFor();
 assert.equal(await sender.evaluate(()=>isMainListRefreshSafe207()),false);
 await open(sender,b.roomId);
 await sender.evaluate(()=>{test212.dropFirstAck=true;test212.hold=false;test212.releases.splice(0).forEach(release=>release());});
 try{await sender.waitForFunction(room=>test212.frames.filter(x=>x.roomId===room).length>=2,a.roomId,{timeout:10000});}catch(e){console.error('212 diagnostic',await sender.evaluate(()=>({frames:test212.frames.map(f=>({roomId:f.roomId,id:f.clientMessageId})),dropped:test212.dropped,started:test212.started,previews:FPMediaSend170.snapshot(),queue:[...pendingTextSends.values()].map(p=>({id:p.clientMessageId,attempts:p.attempts})),current:state.roomId,ws:state.ws?.readyState})));throw e;}
 await sender.waitForFunction(()=>!FPMediaSend170.hasPending(),null,{timeout:15000});
 const sent=await sender.evaluate(room=>({frames:test212.frames.filter(x=>x.roomId===room),dropped:test212.dropped}),a.roomId);
 assert(sent.dropped.includes('message:ack'));assert(sent.dropped.includes('message:new'));
 assert(sent.frames.length>=2&&sent.frames.every(x=>x.clientMessageId===sent.frames[0].clientMessageId));
 await open(receiver,a.roomId);
 await receiver.getByText('Album A',{exact:true}).waitFor();assert.equal(await receiver.getByText('Album A',{exact:true}).count(),1);
 const row=receiver.locator('#messages .msg').filter({hasText:'Album A'});assert.equal(await row.locator('.media-tile').count(),2);
 const db=new Database(path.join(temp,'test.sqlite'),{readonly:true});
 const saved=db.prepare('SELECT id,type FROM messages WHERE client_message_id=?').all(sent.frames[0].clientMessageId);assert.equal(saved.length,1);assert.equal(saved[0].type,'media');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM media WHERE message_id=?').get(saved[0].id).n,2);
 console.log('PASS 212 text and another album bypass held upload, cross-room restore and publication, only ready media enters queue, lost ACK retries same id without duplicates');
 await open(sender,a.roomId);
 // Simulate a lost upload response AFTER the server has committed the pending file.
 await sender.evaluate(()=>{test212.dropFirstAck=false;test212.failNext=true;test212.started=[];});
 await makePhoto(['retry.png']);await preview.locator('.media-caption-input').fill('Retry album');
 await preview.getByRole('button',{name:'Отправить',exact:true}).click();await dock.getByText('Не удалось отправить').waitFor();
 const retryId=await sender.evaluate(()=>test212.started[0].id);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM media WHERE public_id=? AND status=\'pending\'').get(retryId).n,1);
 await dock.getByRole('button',{name:'Повторить'}).click();await receiver.getByText('Retry album',{exact:true}).waitFor();
 await sender.waitForFunction(()=>!FPMediaSend170.hasPending());
 const ids=await sender.evaluate(()=>test212.started.map(x=>x.id));assert.deepEqual(ids,[retryId,retryId]);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM media WHERE public_id=? AND status=\'attached\'').get(retryId).n,1);
 console.log('PASS 212 failed upload uses same encrypted pending ID, repeat without reselecting or duplicate');
 // Actual offline state pauses the same upload and resumes it on network return.
 await sender.evaluate(()=>{test212.hold=true;test212.heldCount=0;test212.started=[];});
 await makePhoto(['offline.png']);await preview.locator('.media-caption-input').fill('Offline album');
 await preview.getByRole('button',{name:'Отправить',exact:true}).click();
 await sender.waitForFunction(()=>test212.heldCount===1);
 await sender.context().setOffline(true);await sender.waitForFunction(()=>navigator.onLine===false);
 await sender.evaluate(()=>{test212.hold=false;test212.releases.splice(0).forEach(release=>release());});
 await dock.getByText('Ожидает подключения').waitFor();
 assert.equal(await sender.evaluate(()=>[...pendingTextSends.values()].filter(x=>x.payload.messageType==='media').length),0);
 await sender.context().setOffline(false);
 await receiver.getByText('Offline album',{exact:true}).waitFor({timeout:20000});
 await sender.waitForFunction(()=>!FPMediaSend170.hasPending());
 assert.equal(await sender.evaluate(()=>new Set(test212.started.map(x=>x.id)).size),1);
 console.log('PASS 212 offline upload waits and resumes with original upload ID, no premature queue entry');
 // Cancel during a held upload using actual visible confirmation control.
 await sender.evaluate(()=>{test212.hold=true;test212.started=[];test212.heldCount=0;window.confirm=()=>true;});
 await makePhoto(['cancel.png']);await preview.getByRole('button',{name:'Отправить',exact:true}).click();
 await sender.waitForFunction(()=>test212.heldCount===1);
 const cancelledId=await sender.evaluate(()=>test212.started[0].id);
 await dock.getByRole('button',{name:'Отменить'}).click();await dock.waitFor({state:'detached'});
 await sender.waitForFunction(()=>test212.aborts===1&&!FPRoomContext170.snapshot().operations.some(x=>x.kind==='media-send'));
 assert.equal(db.prepare('SELECT COUNT(*) n FROM media WHERE public_id=?').get(cancelledId).n,0);
 assert.equal(await sender.evaluate(()=>performance.timeOrigin),nav);
 db.close();assert.deepEqual(errors,[]);
 console.log('PASS 212 background cancel aborts operation, cleans pending uploads, no reload or browser errors');
},{hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
