'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Database=require('better-sqlite3');
const {run}=require('./browser-harness174.cjs');
const {isGIFMedia,isNativeGIF,summary}=require('../public/message-preview225.js');
const mp4={media_kind:'video',mime_type:'video/mp4'},gif={media_kind:'image',mime_type:'image/gif'},webp={media_kind:'image',mime_type:'image/webp'};
const marker=(kind,id)=>'[FPChat221:'+JSON.stringify({kind,id,pack:''})+']';
assert(isGIFMedia(gif));assert(isNativeGIF(gif));assert(isGIFMedia(mp4,marker('gif','mp4')));assert(isGIFMedia(webp,marker('gif','webp')));
assert(!isGIFMedia(mp4,'Обычное видео'));assert(!isGIFMedia(webp,'Обычное фото'));
assert.equal(summary('[cannot decrypt]'),'Сообщение недоступно');
run(async({newClient,temp,errors})=>{
 const video=fs.readFileSync(path.join(__dirname,'fixtures/mp4-gif226.mp4')).toString('base64');
 const page=await newClient(async p=>{
   await p.setViewportSize({width:390,height:844});
   await p.route('**/api/stickers221/klipy-config',r=>r.fulfill({json:{enabled:true,key:'test-public'}}));
   await p.route('https://api.klipy.com/**',r=>r.fulfill({json:{result:true,data:[{slug:'vertical',title:'Vertical GIF',file:{hd:{gif:{url:'https://static.klipy.com/vertical.gif',width:72,height:144}}}}]},headers:{'access-control-allow-origin':'*'}}));
 });
 const fixture=await page.evaluate(async({video,markerGIF,external})=>{
   const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID();
   const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:'Owner2262',...await buildRecoveryPayload(generateRecoveryCode(),secret)})});
   const room=await res.json();if(!res.ok)throw Error(JSON.stringify(room));
   STORAGE.set(STORAGE.roomState(room.publicId),{deviceId,secret});upsertChat(room.publicId,{});await openChat(room.publicId);
   FPExpressions221.setAutoloadGIF(false);
   const canvas=document.createElement('canvas');canvas.width=72;canvas.height=144;const ctx=canvas.getContext('2d');
   ctx.fillStyle='#468';ctx.fillRect(0,0,72,144);const first=ctx.getImageData(0,0,72,144).data;
   ctx.fillStyle='#d83';ctx.fillRect(0,0,72,144);const second=ctx.getImageData(0,0,72,144).data;
   const native=FPStickerEditor221.encodeGIF([first,second],72,144);
   const photo=await new Promise(r=>canvas.toBlob(r,'image/webp'));
   const mp4=new Blob([Uint8Array.from(atob(video),c=>c.charCodeAt(0))],{type:'video/mp4'});
   const encrypt=async blob=>Array.from(new Uint8Array(await (await encryptBlobWithIvPrefix(blob)).arrayBuffer()));
   return {room:room.publicId,deviceId,mp4:await encrypt(mp4),gif:await encrypt(native),photo:await encrypt(photo),
      rawGIF:Array.from(new Uint8Array(await native.arrayBuffer())),caption:await encryptText(''),gifCaption:await encryptText(markerGIF),
      external:await encryptText(external)};
 },{video,markerGIF:marker('gif','local'),external:marker('klipy','vertical')});
 await page.route('https://static.klipy.com/**',r=>r.fulfill({contentType:'image/gif',body:Buffer.from(fixture.rawGIF)}));
 const db=new Database(path.join(temp,'test.sqlite'));
 const room=db.prepare('SELECT id FROM rooms WHERE public_id=?').get(fixture.room).id;
 const sender=db.prepare('SELECT id FROM participants WHERE room_id=? AND device_id=?').get(room,fixture.deviceId).id;
 for(const name of ['photo','mp4','gif'])fs.writeFileSync(path.join(temp,'uploads','inline-'+name+'.enc'),Buffer.from(fixture[name]));
 const add=db.prepare("INSERT INTO messages(room_id,sender_id,ciphertext,iv,type,status,created_at) VALUES(?,?,?,?,?,'read',?)");
 const addMedia=db.prepare("INSERT INTO media(public_id,room_id,message_id,status,file_order,server_filename,thumbnail_filename,mime_type,media_kind,size_bytes,encrypted_size_bytes,width,height,duration_seconds) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
 let time=Date.now()-200000,latest,normalVideoId,photoId,lastNative,lastMP4;
 function insert(name,kind,format,caption,source,w,h){
   const created_at=new Date(time+=1000).toISOString(),type=source?'media':'text';
   const id=Number(add.run(room,sender,caption.ciphertext,caption.iv,type,created_at).lastInsertRowid);
   if(source)addMedia.run(name,room,id,'attached',0,'inline-'+source+'.enc','inline-photo.enc',format,kind,fixture[source].length,fixture[source].length,w,h,kind==='video'?1:null);
   return {id,created_at,type,...caption};
 }
 db.transaction(()=>{
   photoId=insert('normal-photo','image','image/webp',fixture.caption,'photo',72,144);
   normalVideoId=insert('normal-video','video','video/mp4',fixture.caption,'mp4',96,64);
   // More than an entire raw 60-item page of exclusively GIFs.
   for(let i=0;i<64;i++)insert('old-gif-'+i,'video','video/mp4',fixture.gifCaption,'mp4',96,64);
   lastNative=insert('native-gif','image','image/gif',fixture.caption,'gif',72,144);
   lastMP4=insert('mp4-gif','video','video/mp4',fixture.gifCaption,'mp4',96,64);
   latest=insert('external','text','',fixture.external,null,0,0);
 })();db.close();
 // Re-open with a previously persisted failed preview at the exact message timestamp.
 await page.evaluate(({room,latest})=>{
   showChatsList();upsertChat(room,{lastMessage:'[cannot decrypt]',lastActivity:latest.created_at,lastSender:'Owner2262'});
 },{room:fixture.room,latest});
 await page.evaluate(id=>openChat(id),fixture.room);
 await page.waitForFunction(id=>chatViewReadyRoomId===id,fixture.room);
 await page.waitForFunction(id=>state.chats.find(c=>c.roomId===id)?.lastMessage==='GIF',fixture.room);
 const incoming=await page.evaluate(async({room,latest})=>{
   const raw={...latest,sender_name:'Owner2262'};
   FPMessageStore172.upsert(room,raw,{text:'[cannot decrypt]',preview:'Сообщение недоступно',kind:'text',source:'ws'});
   upsertChat(room,{lastMessage:'[cannot decrypt]',lastActivity:latest.created_at});
   await refreshChatPreviewFromSync(room,{messages:[raw]});
   const same=FPMessageStore172.get(room,latest.id);
   return {summary:state.chats.find(c=>c.roomId===room).lastMessage,text:FPMessagePreview225.summary(same.text)};
 },{room:fixture.room,latest});
 assert.deepEqual(incoming,{summary:'GIF',text:'GIF'});
 console.log('PASS 226.2: persisted equal-timestamp failed preview and canonical failed WS plaintext repaired from encrypted message');
 const repaired=await page.evaluate(async({room,latest})=>{
   upsertChat(room,{lastMessage:'Видео',lastActivity:latest.created_at});
   await refreshChatPreviewFromSync(room,{messages:[latest]});
   const corrected=state.chats.find(c=>c.roomId===room).lastMessage;
   const old=await refreshChatPreviewFromSync(room,{messages:[{...latest,id:latest.id-1,created_at:'2000-01-01T00:00:00.000Z'}]});
   return {corrected,old};
 },{room:fixture.room,latest});
 assert.deepEqual(repaired,{corrected:'GIF',old:false});
 console.log('PASS 227: stale nonempty preview at equal timestamp repaired; older history cannot overwrite latest');
 const row=id=>page.locator('.msg[data-message-id="'+id+'"]');
 const native=row(lastNative.id),local=row(lastMP4.id),external=row(latest.id);
 await external.locator('.fp223-gif-action').click();
 await page.waitForFunction(id=>{const img=document.querySelector('.msg[data-message-id="'+id+'"] .fp221-external-gif');return img&&img.naturalWidth===72&&!img.hidden;},latest.id);
 await local.locator('.media-tile').click();
 await page.waitForFunction(id=>{const v=document.querySelector('.msg[data-message-id="'+id+'"] .fp226-chat-gif');return v&&v.readyState>=2&&!v.hidden&&!v.paused;},lastMP4.id);
 await local.locator('.media-tile').click();
 assert.equal(await page.locator('#mediaViewerRoot .media-viewer-overlay').count(),0);
 await native.locator('.media-tile').click();
 await page.waitForFunction(id=>{const img=document.querySelector('.msg[data-message-id="'+id+'"] .media-thumb');return img&&img.dataset.full221&&img.naturalWidth===72;},lastNative.id);
 await native.locator('.media-tile').click();
 assert.equal(await page.locator('#mediaViewerRoot .media-viewer-overlay').count(),0);
 // Repeat the actual exit / entry route, with auto-loading enabled and no manual tap.
 await page.evaluate(()=>FPExpressions221.setAutoloadGIF(true));
 const timeOrigin=await page.evaluate(()=>performance.timeOrigin);
 for(let attempt=0;attempt<2;attempt++){
   await page.locator('#backMob').click();
   await page.waitForFunction(()=>!state.roomId);
   await page.evaluate(id=>openChat(id),fixture.room);
   await page.waitForFunction(id=>chatViewReadyRoomId===id,fixture.room);
   for(const [id,selector] of [[latest.id,'.fp221-external-gif'],[lastNative.id,'.media-thumb'],[lastMP4.id,'.fp226-chat-gif']]){
     await row(id).scrollIntoViewIfNeeded();
     await page.waitForFunction(({id,selector})=>{
       const node=document.querySelector('.msg[data-message-id="'+id+'"] '+selector);
       return node&&!node.hidden&&(node.tagName==='VIDEO'?node.readyState>=2&&!node.paused:node.naturalWidth>0&&(selector!=='.media-thumb'||node.dataset.full221));
     },{id,selector},{timeout:12000});
   }
 }
 assert.equal(await page.evaluate(()=>performance.timeOrigin),timeOrigin);
 console.log('PASS 227.1: auto-load after two same-session exits and reentries, native GIF, MP4 and KLIPY');
 for(const width of [320,390,1100]){
   await page.setViewportSize({width,height:844});
   const sizes=await page.evaluate(({ids})=>ids.map(id=>{
     const row=document.querySelector('.msg[data-message-id="'+id+'"]'),f=row.querySelector('.fp223-external-frame,.media-tile'),b=row.querySelector('.bubble'),m=row.querySelector('.meta'),r=f.getBoundingClientRect(),br=b.getBoundingClientRect(),mr=m.getBoundingClientRect();
     return {w:r.width,h:r.height,right:r.right,left:r.left,box:br.width,meta:mr.width,metaLeft:mr.left,metaRight:mr.right,boxLeft:br.left,boxRight:br.right};
   }),{ids:[lastNative.id,lastMP4.id,latest.id]});
   for(const [i,s] of sizes.entries()){
     const ratio=i===1?1.5:.5;
     assert(Math.abs(s.w/s.h-ratio)<.04,JSON.stringify({width,i,s}));
     assert(s.w>50&&s.h>50&&s.h<=241&&s.left>=0&&s.right<=width&&s.box<=s.w+55&&s.metaLeft>=s.boxLeft-1&&s.metaRight<=s.boxRight+1,JSON.stringify({width,i,s}));
   }
 }
 // KLIPY has the text wire type, which used to trigger the direct-chat
 // inline text + time layout. Exercise the actual rendered rows in both
 // room-layout modes and assert vertical geometry, not just containment.
 const originalRoomMode=await page.locator('#messages').getAttribute('data-fp-room-mode2021');
 try{
   for(const mode of [originalRoomMode||'', 'direct']){
     await page.locator('#messages').evaluate((el,mode)=>el.dataset.fpRoomMode2021=mode,mode);
     for(const width of [320,390,1100]){
       await page.setViewportSize({width,height:844});
       for(const node of [native,local,external]){
         const g=await node.evaluate(row=>{
           const f=row.querySelector('.fp223-external-frame,.media-tile').getBoundingClientRect(),m=row.querySelector('.meta').getBoundingClientRect();
           return {frameBottom:f.bottom,frameRight:f.right,metaTop:m.top,metaRight:m.right};
         });
         assert(g.metaTop>=g.frameBottom+2&&Math.abs(g.frameRight-g.metaRight)<=2,JSON.stringify({mode,width,...g}));
       }
     }
   }
   // A long-press/right-click preview uses the same direct-chat layout.
   await page.setViewportSize({width:390,height:844});
   await external.locator('.fp223-external-frame').click({button:'right'});
   const copy=page.locator('.message-context-copy.fp2262-gif-message');await copy.waitFor();
   const g=await copy.evaluate(row=>({frameBottom:row.querySelector('.fp223-external-frame').getBoundingClientRect().bottom,metaTop:row.querySelector('.meta').getBoundingClientRect().top}));
   assert(g.metaTop>=g.frameBottom+2,JSON.stringify(g));
   await page.evaluate(()=>FPMessageContext216.back());
 }finally{
   await page.locator('#messages').evaluate((el,mode)=>el.dataset.fpRoomMode2021=mode||'',originalRoomMode);
   await page.setViewportSize({width:1100,height:844});
 }
 console.log('PASS 228.1: GIF timestamps below the animation in direct/room layout and context preview');
 assert.equal(await external.locator('.meta .fp223-gif-credit').textContent(),'KLIPY');
 console.log('PASS 226.2: native GIF, MP4 and KLIPY inline geometries at 320/390/1100 px, no fullscreen by tap');
 const pages=await page.evaluate(async room=>{
   const a=await FPMediaManager177.libraryPage(room,{kind:'media',limit:60});
   const v=await FPMediaManager177.libraryPage(room,{kind:'video',limit:60});
   const i=await FPMediaManager177.libraryPage(room,{kind:'image',limit:60});
   return [a.items,v.items,i.items].map(items=>items.map(x=>x.public_id));
 },fixture.room);
 assert.deepEqual(pages,[['normal-video','normal-photo'],['normal-video'],['normal-photo']]);
 await local.locator('.media-tile').click({button:'right'});
 await page.locator('.message-context-root').waitFor();
 await page.waitForTimeout(450);
 await page.locator('.message-context-copy .media-tile').click();
 assert.equal(await page.locator('#mediaViewerRoot .media-viewer-overlay').count(),0);
 assert.equal(await page.locator('.message-context-viewer-hidden').count(),0);
 await page.evaluate(()=>FPMessageContext216.back());
 await page.locator('#roomInfo191').click();await page.locator('.fp-media191-tile').first().waitFor();
 assert.deepEqual(await page.locator('[data-media-kind191]').evaluateAll(nodes=>nodes.map(n=>n.dataset.mediaKind191)),['media','image','video','file','audio','checklist']);
 assert.equal(await page.locator('.fp-media191-tile').count(),2);
 await page.locator('.fp-media191-tile').first().click();
 await page.waitForFunction(()=>{const v=document.querySelector('#mediaViewerRoot [data-slot=current] video');return v&&v.controls&&!v.loop&&v.readyState>=2;});
 await page.waitForFunction(()=>mediaViewerState?.messageMedia?.length===2);
 assert.deepEqual(await page.evaluate(()=>mediaViewerState.messageMedia.map(i=>i.public_id)),['normal-photo','normal-video']);
 assert.equal(await page.locator('.fp-gallery216-thumb').count(),2);
 // The raw window also has many newer GIFs. Going next must consume the
 // remaining raw cursors without ever selecting a GIF or resetting the video.
 if(await page.locator('.media-viewer-nav.next').isEnabled()){
   await page.locator('.media-viewer-nav.next').click();
   await page.waitForFunction(()=>!mediaViewerState.fpNewer&&!mediaViewerState.fpLoading);
 }
 assert.equal(await page.evaluate(()=>mediaViewerState.messageMedia[mediaViewerState.index].public_id),'normal-video');
 assert.equal(await page.locator('.media-viewer-nav.next').isDisabled(),true);
 assert(!(await page.locator('.fp-gallery191-info').innerText()).includes('[FPChat221:'));
 assert.deepEqual(errors,[]);
 console.log('PASS 226.2: raw GIF-only page skipped, photo/video tabs and filmstrip exclude GIFs, ordinary MP4 keeps full viewer');
}).catch(e=>{console.error(e);process.exitCode=1;});
