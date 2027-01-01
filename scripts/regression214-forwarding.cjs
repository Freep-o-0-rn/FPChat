'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const Database=require('better-sqlite3'),{run}=require('./browser-harness174.cjs');
run(async({newClient,errors,temp})=>{
 const a=await newClient(p=>p.setViewportSize({width:390,height:844})),b=await newClient(p=>p.setViewportSize({width:390,height:844}));
 const create=label=>a.evaluate(async label=>{
   const deviceId=getOrCreateDeviceId(),secret='forward214-'+crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Original214',roomSecret:secret,...recovery})});
   const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));
   STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink});state.roomNames[d.publicId]=label;STORAGE.set(STORAGE.roomNames,state.roomNames);upsertChat(d.publicId,{});
   return {roomId:d.publicId,deviceId,inviteLink:d.inviteLink};
 },label);
 const join=fixture=>b.evaluate(async invite=>{
   const deviceId=getOrCreateDeviceId(),code=invite.split('/i/')[1].split(/[?#]/)[0];
   const r=await fetch('/api/invites/'+code+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Receiver214'})});
   const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));
   STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});return deviceId;
 },fixture.inviteLink);
 const from=await create('Source214'),to=await create('Target214'),other=await create('Other214');const receiver=await join(to);await join(other);
 async function open(page,r){await page.evaluate(async id=>{showChatsList();await openChat(id);},r.roomId);await page.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&state.ws?.readyState===WebSocket.OPEN,r.roomId);}
 const send=async(page,t)=>{await page.locator('#msgInput').fill(t);await page.locator('#sendBtn').click();};
 const message=(page,t)=>page.locator('#messages .msg').filter({has:page.getByText(t,{exact:true})});
 await open(a,from);await open(b,to);
 await send(a,'First214');await message(a,'First214').waitFor();await a.waitForFunction(()=>!!document.querySelector('#messages .msg[data-message-id]:not([data-status=sending])'));
 const id=Number(await message(a,'First214').getAttribute('data-message-id'));
 assert(id>0);const originalName=await a.evaluate(async({room,id,deviceId})=>(await(await fetch('/api/rooms/'+room+'/forward214/'+id+'?deviceId='+deviceId)).json()).message.sender_name,{room:from.roomId,id,deviceId:from.deviceId});
 const denied=await b.evaluate(async({r,id,receiver})=>(await fetch('/api/rooms/'+r+'/forward214/'+id+'?deviceId='+receiver)).status,{r:from.roomId,id,receiver});assert.equal(denied,403);
 // Actual context menu and target chooser; retain prior normal draft.
 await open(a,to);await a.locator('#msgInput').fill('Normal draft214');await a.waitForTimeout(900);
 await open(a,from);await message(a,'First214').locator('.bubble').click({button:'right'});
 await a.getByRole('button',{name:'Переслать',exact:true}).click();
 await a.getByRole('button',{name:'Target214',exact:true}).click();await a.getByRole('button',{name:/Продолжить/}).click();
 await a.locator('.fp-fwd214-bar').waitFor();assert.equal(await a.locator('#msgInput').inputValue(),'');
 await a.locator('#msgInput').fill('Comment214');await a.waitForFunction(()=>{const raw=localStorage.getItem('fpchat:forward214');return raw&&!raw.includes('Comment214');});
 await a.waitForTimeout(250);await a.reload();await a.waitForFunction(()=>window.FPForward214&&window.FPVoice&&!document.getElementById('bootHold152'));await open(a,to);
 await a.locator('.fp-fwd214-bar').waitFor();assert.equal(await a.locator('#msgInput').inputValue(),'Comment214');
 await a.locator('#sendBtn').click();await message(b,'First214').waitFor();await message(b,'Comment214').waitFor();
 await a.waitForFunction(()=>!localStorage.getItem('fpchat:forward214'));assert.equal(await a.locator('#msgInput').inputValue(),'Normal draft214');
 assert.equal(await message(b,'First214').locator('.fp-fwd214-origin').innerText(),'Переслано от\n'+originalName);
 assert.equal(await message(b,'First214').locator('.fp-fwd214-jump').count(),0);
 const db=new Database(path.join(temp,'test.sqlite'),{readonly:true});
 const saved=db.prepare('SELECT * FROM messages WHERE forward_ciphertext214 IS NOT NULL').all();assert.equal(saved.length,1);assert(!saved[0].forward_ciphertext214.includes(originalName));
 console.log('PASS context, access, encrypted origin, separate comment, reload and normal draft');
 // Choose two recipients, hide origin, lose one HTTP acknowledgment and retry.
 await open(a,from);await send(a,'Second214');await message(a,'Second214').waitFor();
 const second=Number(await message(a,'Second214').getAttribute('data-message-id'));
 await message(a,'First214').locator('.bubble').click({button:'right'});
 await a.getByRole('button',{name:'Выбрать',exact:true}).click();
 await message(a,'Second214').click();
 await a.locator('.message-selection-forward214').click();
 await a.locator('.fp-forward214-overlay').waitFor();
 const timeOrigin=await a.evaluate(()=>performance.timeOrigin);
 assert.equal(await a.evaluate(()=>FPBack192.back()),true);
 await a.locator('.fp-forward214-overlay').waitFor({state:'detached'});
 assert.equal(await a.evaluate(()=>performance.timeOrigin),timeOrigin);
 await a.getByRole('button',{name:'Черновик пересылки'}).click();
 await a.getByRole('button',{name:'Target214',exact:true}).click();await a.getByRole('button',{name:'Other214',exact:true}).click();await a.getByRole('button',{name:/Продолжить/}).click();
 await a.getByRole('button',{name:'Скрыть имя отправителя'}).click();
 let lost=false;
 // If the network also drops the automatic receipt check, retain the draft.
 await a.route('**/forward214/receipt/**',route=>route.abort(),{times:1});
 await a.route('**/forward214/send',async route=>{if(!lost){lost=true;await route.fetch();await route.abort();}else await route.continue();});
 await a.getByRole('button',{name:/Переслать · 2/}).click();
 await a.getByRole('button',{name:/Пересылка приостановлена/}).waitFor();
 await a.getByRole('button',{name:/Пересылка приостановлена/}).click();await a.getByRole('button',{name:'Повторить оставшиеся'}).click();
 await a.waitForFunction(()=>!localStorage.getItem('fpchat:forward214'));
 assert.equal(db.prepare('SELECT COUNT(*) n FROM messages WHERE forward_ciphertext214 IS NOT NULL').get().n,5);
 await open(b,other);await message(b,'Second214').waitFor();assert.equal(await message(b,'Second214').locator('.fp-fwd214-origin').innerText(),'Пересланное сообщение');
 const meta=await b.evaluate(async()=>{const r=FPMessageStore172.get(state.roomId,Number([...document.querySelectorAll('#messages .msg')].find(n=>n.querySelector('.message-text')?.textContent==='Second214').dataset.messageId)).raw;return JSON.parse(await decryptText(r.forward_iv214,r.forward_ciphertext214,state.key));});
 assert.deepEqual(meta,{v:1,hidden:true});assert.equal(await message(b,'Second214').locator('.fp-fwd214-jump').count(),0);
 console.log('PASS mass forwarding, multiple recipients, lost ACK deduplication, hidden origin contains no identity');
 // Exercise original-size image, file, voice, independent checklist and live point.
 await a.unroute('**/forward214/send');await open(a,from);
 const fixtures=await a.evaluate(async()=>{
   const id=state.roomId,deviceId=STORAGE.get(STORAGE.roomState(id)).deviceId,k=state.key;
   const call=async(path,body)=>{const r=await fetch('/api/rooms/'+id+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,...body})});const d=await r.json();if(!r.ok||!d.ok)throw Error(JSON.stringify(d));return d;};
   const e=text=>encryptText(text,k);
   const checklist=await call('/checklists',{clientMessageId:crypto.randomUUID(),title:await e('List214'),mode:'shared',items:[{id:'first',...await e('Item214')}]});
   const location=await call('/locations',{clientMessageId:crypto.randomUUID(),title:await e('Location214'),type:'live_location',minutes:15,point:await e(JSON.stringify({latitude:55,longitude:83,accuracy:5}))});
   const canvas=document.createElement('canvas');canvas.width=canvas.height=32;canvas.getContext('2d').fillRect(0,0,32,32);
   const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   async function upload(kind,blob,name){
     const fd=new FormData(),encrypted=await encryptBlobWithIvPrefix(blob),fileName=await e(name),fields={deviceId,uploadId:crypto.randomUUID().replaceAll('-',''),mimeType:blob.type,mediaKind:kind,sizeBytes:blob.size,encryptedSizeBytes:encrypted.size,width:32,height:32,durationSeconds:1,fileOrder:0,originalNameCiphertext:fileName.ciphertext,originalNameIv:fileName.iv};
     fd.append('encryptedFile',encrypted,'file.bin');
     if(kind==='image'){const thumb=await encryptBlobWithIvPrefix(blob);fields.thumbSizeBytes=blob.size;fields.thumbEncryptedSizeBytes=thumb.size;fd.append('encryptedThumbnail',thumb,'thumb.bin');}
     if(kind==='audio'){const meta=await e(JSON.stringify([0.1,0.5,0.2]));fields.metaIv=meta.iv;fields.metaCiphertext=meta.ciphertext;}
     for(const [k,v] of Object.entries(fields))fd.append(k,String(v));
     const r=await fetch('/api/rooms/'+id+(kind==='audio'?'/voice/upload':'/media/upload'),{method:'POST',body:fd});const d=await r.json();if(!r.ok||!d.ok)throw Error(JSON.stringify(d));
     const sent=await call('/forward214/send',{clientMessageId:crypto.randomUUID(),messageType:'media',mediaIds:[d.media.id],...await e(name)});
     return {message:sent.message.id,media:d.media.public_id,size:blob.size};
   }
   return {list:checklist.message.id,location:location.message.id,image:await upload('image',image,'Image214'),file:await upload('file',new Blob(['file-source-214'],{type:'application/octet-stream'}),'File214.txt'),voice:await upload('audio',new Blob(['voice-source-214'],{type:'audio/webm'}),'Voice214')};
 });
 const fids=[fixtures.list,fixtures.location,fixtures.image.message,fixtures.file.message,fixtures.voice.message];
 await a.evaluate(({r,ids})=>void FPForward214.pick(r,ids),{r:from.roomId,ids:fids});
 await a.getByRole('button',{name:'Other214',exact:true}).click();await a.getByRole('button',{name:/Продолжить/}).click();await a.locator('.fp-fwd214-bar').waitFor();await a.locator('#sendBtn').click();
 await a.waitForFunction(()=>!localStorage.getItem('fpchat:forward214'),null,{timeout:45000});
 await open(b,other);
 const result=await b.evaluate(async()=>{
   const messages=[...document.querySelectorAll('#messages .msg')].map(n=>FPMessageStore172.get(state.roomId,Number(n.dataset.messageId))?.raw).filter(m=>m?.forward_iv214);
   const k=state.key,deviceId=STORAGE.get(STORAGE.roomState(state.roomId)).deviceId;
   const get=async path=>(await(await fetch(path+'?deviceId='+encodeURIComponent(deviceId))).json());
   const out={};
   for(const m of messages){
     if(m.type==='checklist'){const x=(await get('/api/rooms/'+state.roomId+'/messages/'+m.id+'/checklist')).checklist;out.list={item:await decryptText(x.items[0].iv,x.items[0].ciphertext,k),id:x.items[0].id};}
     if(m.type==='location'){const x=(await get('/api/rooms/'+state.roomId+'/messages/'+m.id+'/location')).location;out.location={type:x.type,point:JSON.parse(await decryptText(x.point.iv,x.point.ciphertext,k))};}
     if(m.type==='media'){for(const item of m.media){const blob=await readEncryptedMedia174('/api/media/'+item.public_id+'/blob?deviceId='+deviceId,item.mime_type,k);out[item.media_kind]={id:item.public_id,size:blob.size,text:item.media_kind==='image'?null:await blob.text()};if(item.media_kind==='image')out.image.thumb=(await readEncryptedMedia174('/api/media/'+item.public_id+'/thumb?deviceId='+deviceId,'image/png',k)).size;if(item.media_kind==='file')out.file.name=await decryptText(item.original_name_iv,item.original_name_ciphertext,k);}}
   }
   return out;
 });
 assert.equal(result.list.item,'Item214');assert.notEqual(result.list.id,'first');
 assert.deepEqual(result.location,{type:'location',point:{latitude:55,longitude:83,accuracy:5}});
 for(const [kind,expected] of [['image',fixtures.image],['file',fixtures.file],['audio',fixtures.voice]]){assert.notEqual(result[kind].id,expected.media);assert.equal(result[kind].size,expected.size);}
 assert.equal(result.image.thumb,fixtures.image.size);assert.equal(result.file.text,'file-source-214');assert.equal(result.file.name,'File214.txt');assert.equal(result.audio.text,'voice-source-214');
 console.log('PASS original media bytes reencrypted independently, thumbnails, document names, voice, new checklist items and static location');
 db.close();
 assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
