'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const Database=require('better-sqlite3'),{run}=require('./browser-harness174.cjs');
run(async({newClient,origin,errors,temp})=>{
 const sender=await newClient(p=>p.setViewportSize({width:320,height:680}));
 const receiver=await newClient(p=>p.setViewportSize({width:390,height:844}));
 const a=await sender.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret='file211-'+crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Sender211',roomSecret:secret,...recovery})});
   if(!r.ok)throw Error('room '+r.status);const d=await r.json();
   STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink,inviteExpiresAt:d.inviteExpiresAt});upsertChat(d.publicId,{});
   return {roomId:d.publicId,deviceId,inviteLink:d.inviteLink};
 });
 const b=await receiver.evaluate(async invite=>{
   const code=String(invite).split('/i/')[1]?.split(/[?#]/)[0]||'',deviceId=getOrCreateDeviceId();
   const r=await fetch('/api/invites/'+encodeURIComponent(code)+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Receiver211'})});
   if(!r.ok)throw Error('join '+r.status);const d=await r.json();
   STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});return {roomId:d.publicId,deviceId};
 },a.inviteLink);
 assert.equal(a.roomId,b.roomId);
 for(const p of [sender,receiver]){
   await p.evaluate(async room=>{showChatsList();await openChat(room);},a.roomId);
   await p.waitForFunction(room=>state.roomId===room&&state.ws?.readyState===WebSocket.OPEN&&document.querySelector('#sendForm')&&window.FPFiles211&&window.FPMediaSend170,a.roomId);
 }
 const nav=await sender.evaluate(()=>performance.timeOrigin);
 const menu=sender.locator('dialog.fp-attachments211[open]'),open=()=>sender.locator('.composer-attach').click();
 const labels=['Фото или видео','Файл','Геопозиция','Список'];
 for(const [theme,width,height] of [['light',320,568],['dark',390,844],['dark',1100,760]]){
   await sender.setViewportSize({width,height});
   await sender.evaluate(theme=>document.documentElement.setAttribute('data-theme',theme),theme);
   await open();await menu.waitFor();
   await sender.waitForFunction(()=>Number(getComputedStyle(document.querySelector('dialog.fp-attachments211')).opacity)>=.99);
   assert.deepEqual(await menu.locator('button').allTextContents(),labels);
   const geo=await sender.evaluate(()=>{
     const d=document.querySelector('dialog.fp-attachments211'),r=d.getBoundingClientRect(),c=document.querySelector('.composer-attach').getBoundingClientRect();
     const f=document.querySelector('#sendForm'),mic=f.querySelector('.fp-voice-record-btn').getBoundingClientRect(),css=getComputedStyle(f);
     return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,anchor:c.top,backdrop:getComputedStyle(d,'::backdrop').backgroundColor,mic:mic.width,
       leftPad:parseFloat(css.paddingLeft),bottomPad:parseFloat(css.paddingBottom),formWidth:f.clientWidth,formScroll:f.scrollWidth};
   });
   assert(geo.top>=0&&geo.bottom<=geo.anchor+1&&geo.left>=0&&geo.right<=width+1,JSON.stringify(geo));
   assert.equal(geo.backdrop,'rgba(0, 0, 0, 0)');
   assert.equal(geo.mic,46);assert(geo.leftPad>=16&&geo.bottomPad>=(width<=900?26:14)&&geo.formScroll<=geo.formWidth+1,JSON.stringify(geo));
   if(process.env.FPCHAT211_SCREENSHOT_DIR)await sender.screenshot({path:path.join(process.env.FPCHAT211_SCREENSHOT_DIR,'attachments-'+theme+'-'+width+'.png')});
   await sender.keyboard.press('Escape');await menu.waitFor({state:'detached'});
   await sender.locator('#msgInput').fill('draft');
   assert.equal(Math.round((await sender.locator('#sendBtn').boundingBox()).width),46);
   await sender.locator('#msgInput').fill('');await sender.locator('#msgInput').blur();
 }
 await sender.setViewportSize({width:390,height:844});
 await open();await menu.waitFor();
 await sender.mouse.click(4,Math.round((await sender.locator('.composer-attach').boundingBox()).y+20));
 await menu.waitFor({state:'detached'});
 await open();await menu.waitFor();await sender.evaluate(()=>history.back());await menu.waitFor({state:'detached'});
 assert.equal(await sender.evaluate(()=>performance.timeOrigin),nav);
 console.log('PASS 211 attachment menu order, transparent anchored popover, escape/outside/system Back, no reload, mobile/desktop composer padding and 46px controls');
 const requests=[];receiver.on('request',r=>{if(/\/api\/media\/[^/]+\/(blob|thumb)/.test(r.url()))requests.push(r.url());});
 const bytes1=Buffer.concat([Buffer.from('%PDF-1.7\n'),crypto.randomBytes(24576)]);
 const bytes2=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ngX8AAAAASUVORK5CYII=','base64');
 const names=['Отчёт & тест.pdf','оригинал.png'];
 await open();
 const chooserEvent=sender.waitForEvent('filechooser');await menu.getByRole('button',{name:'Файл',exact:true}).click();
 const chooser=await chooserEvent;assert(chooser.isMultiple());assert.equal(await chooser.element().getAttribute('id'),'documentFileInput211');
 await chooser.setFiles([{name:names[0],mimeType:'application/pdf',buffer:bytes1},{name:names[1],mimeType:'image/png',buffer:bytes2}]);
 const preview=sender.locator('.media-preview-overlay');await preview.waitFor();
 assert.equal(await preview.locator('.fp-file211-preview-list .media-preview-item').count(),2);
 assert.equal(await preview.locator('img').count(),0);await preview.getByText(names[0],{exact:true}).waitFor();
 await preview.locator('.media-caption-input').fill('Проверка исходных файлов');
 if(process.env.FPCHAT211_SCREENSHOT_DIR)await sender.screenshot({path:path.join(process.env.FPCHAT211_SCREENSHOT_DIR,'file-preview.png')});
 await preview.locator('.media-send-btn').click();await preview.waitFor({state:'detached'});
 for(const p of [sender,receiver]){
   await p.getByRole('button',{name:'Скачать '+names[0],exact:true}).waitFor();
   await p.getByRole('button',{name:'Скачать '+names[1],exact:true}).waitFor();
   const row=p.locator('#messages .msg').filter({hasText:'Проверка исходных файлов'});
   assert.equal(await row.locator('.fp-file211-card').count(),2);assert.equal(await row.locator('.media-thumb').count(),0);
 }
 assert.deepEqual(requests,[],'no automatic original or thumb load for files');
 const db=new Database(path.join(temp,'test.sqlite'),{readonly:true});
 const rows=db.prepare("SELECT * FROM media WHERE media_kind='file' ORDER BY file_order").all();assert.equal(rows.length,2);
 for(let i=0;i<rows.length;i++){
   const row=rows[i],expected=[bytes1,bytes2][i];
   assert.equal(row.status,'attached');assert.equal(row.size_bytes,expected.length);assert.equal(row.mime_type,'application/octet-stream');assert.equal(row.thumbnail_filename,null);
   assert(row.original_name_ciphertext&&!row.original_name_ciphertext.includes(names[i]));
   const stored=fs.readFileSync(path.join(temp,'uploads',row.server_filename));assert.equal(stored.length,expected.length+28);assert.notDeepEqual(stored.subarray(0,expected.length),expected);
 }
 db.close();
 for(let i=0;i<names.length;i++){
   const downloadEvent=receiver.waitForEvent('download');await receiver.getByRole('button',{name:'Скачать '+names[i],exact:true}).click();
   const download=await downloadEvent;assert.equal(download.suggestedFilename(),names[i]);const dest=path.join(temp,'received-'+i);await download.saveAs(dest);
   assert.deepEqual(fs.readFileSync(dest),[bytes1,bytes2][i]);
 }
 if(process.env.FPCHAT211_SCREENSHOT_DIR)await receiver.screenshot({path:path.join(process.env.FPCHAT211_SCREENSHOT_DIR,'file-cards.png')});
 console.log('PASS 211 multi-file picker, original filename/size, encrypted content and names at rest, no thumbnails or preload, exact byte downloads');
 // History and existing media-library navigation use encrypted metadata.
 await receiver.reload();await receiver.waitForFunction(()=>window.FPMediaSend170&&!document.getElementById('bootHold152'));
 await receiver.evaluate(async room=>{if(state.roomId!==room){showChatsList();await openChat(room);}},a.roomId);
 await receiver.waitForFunction(room=>state.roomId===room&&chatViewReadyRoomId===room,a.roomId);
 await receiver.getByRole('button',{name:'Скачать '+names[0],exact:true}).waitFor();
 await receiver.locator('#roomInfo191').click();await receiver.getByRole('tab',{name:'Файлы',exact:true}).click();
 await receiver.locator('.fp-media191-row').filter({hasText:names[0]}).waitFor();assert.equal(await receiver.locator('.fp-media191-row').count(),2);
 await receiver.locator('.fp-media191-row').filter({hasText:names[0]}).click();await receiver.locator('.fp-room-media191').waitFor({state:'detached'});
 assert.equal(await receiver.getByRole('button',{name:'Скачать '+names[0],exact:true}).count(),1);
 const foreign=await receiver.request.get(origin+'/api/media/'+rows[0].public_id+'/blob?deviceId=not-a-participant');assert.equal(foreign.status(),403);
 const thumb=await receiver.request.get(origin+'/api/media/'+rows[0].public_id+'/thumb?deviceId='+b.deviceId);assert.equal(thumb.status(),404);
 console.log('PASS 211 history reload, paged Files catalog, jump to message, access checks, file has no thumbnail');
 // Direct multipart validation, stable retry, pending isolation and cancellation.
 const encoded=await sender.evaluate(async()=>{
   const encrypted=await encryptBlobWithIvPrefix(new Blob([new Uint8Array([1,2,3,4])])),name=await encryptText('pending.txt');
   return {bytes:Array.from(new Uint8Array(await encrypted.arrayBuffer())),name};
 });
 const uploadId=crypto.randomUUID().replaceAll('-',''),encrypted=Buffer.from(encoded.bytes);
 async function upload(overrides={}){
   const data={deviceId:a.deviceId,uploadId,mimeType:'application/octet-stream',mediaKind:'file',sizeBytes:4,encryptedSizeBytes:encrypted.length,originalNameCiphertext:encoded.name.ciphertext,originalNameIv:encoded.name.iv,fileOrder:0,...overrides};
   const multipart=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,String(v)]));
   multipart.encryptedFile={name:'file.bin',mimeType:'application/octet-stream',buffer:encrypted};
   const r=await sender.request.post(origin+'/api/rooms/'+a.roomId+'/media/upload',{multipart,timeout:10000});
   return {status:r.status(),body:await r.json()};
 }
 const tooLarge=await upload({sizeBytes:100*1024*1024+1}),forged=await upload({sizeBytes:3}),badMime=await upload({mimeType:'text/html'}),badName=await upload({originalNameIv:'no'});
 const good=await upload(),retry=await upload();
 const pending=await receiver.request.get(origin+'/api/media/'+uploadId+'/blob?deviceId='+b.deviceId,{timeout:10000});
 const cancelled=await sender.request.delete(origin+'/api/rooms/'+a.roomId+'/media/pending',{data:{deviceId:a.deviceId,uploadIds:[uploadId]},timeout:10000});
 const gone=await sender.request.get(origin+'/api/media/'+uploadId+'/blob?deviceId='+a.deviceId,{timeout:10000});
 const validation={tooLarge:tooLarge.status,forged:forged.status,badMime:badMime.status,badName:badName.status,good:good.status,retry:retry.status,ids:[good.body.media?.id,retry.body.media?.id],pending:pending.status(),cancelled:cancelled.status(),gone:gone.status()};
 assert.deepEqual([validation.tooLarge,validation.forged,validation.badMime,validation.badName],[400,400,400,400]);
 assert.equal(validation.good,200);assert.equal(validation.retry,200);assert.equal(validation.ids[0],validation.ids[1]);
 assert.equal(validation.pending,403);assert.equal(validation.cancelled,200);assert.equal(validation.gone,404);
 console.log('PASS 211 server rejects oversized/forged files and unsafe MIME/name metadata, preserves stable pending retry and deletes cancelled encrypted file');
 // Existing deferred-send flow can reserve an encrypted file and send it later.
 await open();const laterPicker=sender.waitForEvent('filechooser');await menu.getByRole('button',{name:'Файл',exact:true}).click();
 await (await laterPicker).setFiles({name:'позже.txt',mimeType:'text/plain',buffer:Buffer.from('Scheduled original file')});
 await preview.waitFor();const send=preview.locator('.media-send-btn');await send.hover();await sender.mouse.down();await sender.waitForTimeout(650);await sender.mouse.up();
 await sender.locator('.fp-scheduled193-panel').getByText('Отправить позже').click();
 await sender.getByRole('button',{name:'Запланировать',exact:true}).click();await preview.waitFor({state:'detached'});
 const calendar=sender.locator('.fp-scheduled193-calendar');await calendar.waitFor({state:'visible'});await calendar.click();
 await sender.getByText('Вложения: 1 · Файл',{exact:true}).waitFor();
 await sender.getByRole('button',{name:'Отправить сейчас',exact:true}).click();
 await sender.getByText('Нет отложенных сообщений',{exact:true}).waitFor();
 await sender.getByRole('button',{name:'Закрыть',exact:true}).click();
 const scheduledDownload=receiver.waitForEvent('download');await receiver.getByRole('button',{name:'Скачать позже.txt',exact:true}).click();
 const scheduledFile=await scheduledDownload;assert.equal(scheduledFile.suggestedFilename(),'позже.txt');
 const scheduledDest=path.join(temp,'scheduled-file');await scheduledFile.saveAs(scheduledDest);assert.equal(fs.readFileSync(scheduledDest,'utf8'),'Scheduled original file');
 console.log('PASS 211 scheduled original file uses existing scheduling, delivery and download');
 // Picker cancellation leaves the same chat/draft; no media upload.
 await open();const picker=sender.waitForEvent('filechooser');await menu.getByRole('button',{name:labels[0],exact:true}).click();const mediaChooser=await picker;
 assert.equal(await mediaChooser.element().getAttribute('id'),'mediaFileInput');assert.equal(await mediaChooser.element().getAttribute('accept'),'image/*,video/*');await mediaChooser.setFiles([]);
 assert.equal(await sender.evaluate(()=>state.roomId),a.roomId);assert.equal(await sender.evaluate(()=>performance.timeOrigin),nav);
 assert.deepEqual(errors,[]);
},{hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
