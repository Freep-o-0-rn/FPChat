'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Database=require('better-sqlite3');
const {run}=require('./browser-harness174.cjs');
const count=Number(process.env.FP191_MEDIA||1000);
run(async({newClient,errors,temp})=>{
 const page=await newClient();
 const fixture=await page.evaluate(async()=>{
  const deviceId=getOrCreateDeviceId(),secret='media-191-isolated',recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
  const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
  if(!r.ok)throw Error('room '+r.status);const room=await r.json();
  STORAGE.set(STORAGE.roomState(room.publicId),{deviceId,secret});upsertChat(room.publicId,{});await openChat(room.publicId);
  const c=document.createElement('canvas');c.width=32;c.height=32;const ctx=c.getContext('2d');ctx.fillStyle='#369';ctx.fillRect(0,0,32,32);
  const blob=await new Promise(resolve=>c.toBlob(resolve,'image/webp'));
  const encrypted=await encryptBlobWithIvPrefix(blob);
  return {roomId:room.publicId,deviceId,bytes:Array.from(new Uint8Array(await encrypted.arrayBuffer())),title:await encryptText('Test encrypted caption'),link:await encryptText('https://example.test/room-catalog')};
 });
 const db=new Database(path.join(temp,'test.sqlite'));
 const room=db.prepare('SELECT id FROM rooms WHERE public_id=?').get(fixture.roomId).id;
 const sender=db.prepare('SELECT id FROM participants WHERE room_id=? AND device_id=?').get(room,fixture.deviceId).id;
 const filename='fixture-191.webp.enc';
 fs.mkdirSync(path.join(temp,'uploads'),{recursive:true});fs.writeFileSync(path.join(temp,'uploads',filename),Buffer.from(fixture.bytes));
 const add=db.prepare("INSERT INTO messages(room_id,sender_id,ciphertext,iv,type,status,created_at) VALUES(?,?,?,?,?,'read',?)");
 const addMedia=db.prepare("INSERT INTO media(public_id,room_id,message_id,status,file_order,server_filename,thumbnail_filename,mime_type,media_kind,size_bytes,encrypted_size_bytes,width,height,duration_seconds) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
 const all=[];let hidden,deleted,checklist,linkMessage;
 db.transaction(()=>{
  for(let i=0;i<count;i++){
   const id=Number(add.run(room,sender,fixture.title.ciphertext,fixture.title.iv,'media',new Date(Date.UTC(2026,10,1)+i*60000).toISOString()).lastInsertRowid);
   const kind=i%20===3?'video':i%20===4?'audio':'image';
   const publicId='audit191-'+i;addMedia.run(publicId,room,id,'attached',0,filename,kind==='audio'?null:filename,kind==='video'?'video/mp4':kind==='audio'?'audio/webm':'image/webp',kind,128,fixture.bytes.length,32,32,kind==='image'?null:5);
   all.push({id,publicId,kind});
  }
  hidden=all[2];deleted=all[5];
  db.prepare('INSERT INTO message_hidden(room_id,device_id,message_id) VALUES(?,?,?)').run(room,fixture.deviceId,hidden.id);
  db.prepare('UPDATE messages SET deleted_for_all=1 WHERE id=?').run(deleted.id);
  addMedia.run('audit191-pending',room,null,'pending',0,filename,filename,'image/webp','image',128,fixture.bytes.length,32,32,null);
  checklist=Number(add.run(room,sender,fixture.title.ciphertext,fixture.title.iv,'checklist','2026-12-11T00:00:00Z').lastInsertRowid);
  db.prepare('INSERT INTO message_checklists(message_id,room_id,mode,items_json) VALUES(?,?,?,?)').run(checklist,room,'shared',JSON.stringify([{id:'x',checked:true,iv:fixture.title.iv,ciphertext:fixture.title.ciphertext}]));
  linkMessage=Number(add.run(room,sender,fixture.link.ciphertext,fixture.link.iv,'text','2026-12-11T00:01:00Z').lastInsertRowid);
 })();db.close();
 const expected=all.filter(x=>x!==hidden&&x!==deleted);
 const query=opts=>page.evaluate(async({fixture,opts})=>{const p=new URLSearchParams({deviceId:fixture.deviceId,...opts});const r=await fetch('/api/rooms/'+fixture.roomId+'/media-library?'+p);return {status:r.status,data:await r.json()};},{fixture,opts});
 const start=Date.now();let cursor=null,pages=0;const seen=[];
 do{const {status,data}=await query({kind:'media',...(cursor?{cursor}:{})});assert.equal(status,200);assert(data.items.length<=60);seen.push(...data.items.map(x=>x.public_id));pages++;cursor=data.hasMore?data.nextCursor:null;}while(cursor);
 const wanted=expected.filter(x=>x.kind!=='audio').reverse().map(x=>x.publicId);
 assert.deepEqual(seen,wanted);assert.equal(new Set(seen).size,seen.length);
 console.log('PASS catalog complete ordered pagination',JSON.stringify({count,items:seen.length,pages,elapsedMs:Date.now()-start}));
 assert.equal((await query({deviceId:'not-member'})).status,403);assert.equal((await query({cursor:'x'})).status,400);
 for(const item of [hidden,deleted])assert.equal((await query({around:item.publicId})).status,404);
 const center=expected.find(x=>x.publicId==='audit191-'+Math.floor(count/2));
 const around=(await query({around:center.publicId})).data;assert(around.items.some(x=>x.public_id===center.publicId));assert(around.items.length<=60);
 const audio=(await query({kind:'audio'})).data;assert(audio.items.length&&audio.items.every(x=>x.media_kind==='audio'&&!x.thumbnail_url));
 const lists=(await query({kind:'checklist'})).data;assert.equal(lists.items[0].message_id,checklist);assert.equal(lists.items[0].checked,1);
 const linkPage=(await query({kind:'links'})).data;assert.equal(linkPage.items[0].message_id,linkMessage);assert.equal(linkPage.items[0].ciphertext,fixture.link.ciphertext);assert(!JSON.stringify(linkPage).includes('example.test'));
 console.log('PASS membership, filters, around, audio, checklist and encrypted link catalog');
 await page.evaluate(id=>openChat(id),fixture.roomId);await page.waitForFunction(id=>chatViewReadyRoomId===id,fixture.roomId);
 const pos=await page.evaluate(()=>document.getElementById('messages').scrollTop);
 const requests=[];page.on('request',r=>requests.push(r.url()));
 await page.locator('#roomInfo191').click();
 await page.locator('.fp-media191-tile').first().waitFor();assert.equal(await page.locator('.fp-media191-tile').count(),60);
 for(const viewport of [{width:1100,height:760},{width:390,height:844},{width:320,height:640}]){
   await page.setViewportSize(viewport);
   const layout=await page.locator('.fp-media191-grid').first().evaluate(grid=>({columns:getComputedStyle(grid).gridTemplateColumns.split(/\s+/).length,width:grid.clientWidth,scrollWidth:grid.scrollWidth}));
   assert.equal(layout.columns,5,JSON.stringify({viewport,layout}));
   assert(layout.scrollWidth<=layout.width+1,JSON.stringify({viewport,layout}));
 }
 await page.setViewportSize({width:1100,height:760});
 console.log('PASS five media columns on desktop and mobile viewports');
 await page.waitForFunction(()=>[...document.querySelectorAll('.fp-media191-tile img')].some(img=>img.complete&&img.naturalWidth>0));
 assert.equal(requests.filter(x=>x.includes('/blob')).length,0,'grid must not fetch original media');
 assert.equal(requests.filter(x=>x.includes('/messages?')).length,0,'catalog should not scan message history');
 await page.locator('.fp-media191-footer button').last().click();await page.waitForFunction(()=>document.querySelector('.fp-media191-footer span')?.textContent==='Страница 2');
 assert.equal(await page.locator('.fp-media191-tile').count(),60);
 await page.locator('.fp-media191-footer button').first().click();await page.waitForFunction(()=>document.querySelector('.fp-media191-footer span')?.textContent==='Страница 1');
 await page.getByRole('tab',{name:'Фото',exact:true}).click();await page.locator('.fp-media191-tile').first().waitFor();
 await page.locator('.fp-media191-tile').first().click();await page.waitForFunction(()=>document.querySelector('[data-slot="current"] img')?.naturalWidth>0&&mediaViewerState.messageMedia.length>1);
 // Build 216 extends the same viewer: a compact rail, bounded thumb fetch,
 // and tap-to-hide panels without replacing the original/overlay.
 const strip=page.locator('.fp-gallery216-thumbs');await strip.waitFor();
 await page.waitForFunction(()=>!!document.querySelector('.fp-gallery216-thumb.has-thumb216 img')?.naturalWidth);
 assert.equal(await strip.locator('.fp-gallery216-thumb[aria-current=true]').count(),1);
 assert.equal(await strip.locator('.fp-gallery216-thumb').first().evaluate(e=>e.getBoundingClientRect().width),36);
 const visibleThumbs=await page.evaluate(()=>[...document.querySelectorAll('.fp-gallery216-thumb.has-thumb216')].length);
 assert(visibleThumbs<60,'only visible thumbnails should retain a decoded image');
 await page.locator('[data-slot=current] img').click();assert(await page.locator('.fp-gallery134').evaluate(e=>e.classList.contains('fp-gallery191-hide')));
 await page.locator('[data-slot=current] img').click();assert.equal(await page.locator('.fp-gallery134').evaluate(e=>e.classList.contains('fp-gallery191-hide')),false);
 // Select an earlier item directly, then restore the last item for the original navigation test.
 const oldIndex=await page.evaluate(()=>mediaViewerState.index);
 const jumpIndex=Math.max(0,oldIndex-3);
 if(jumpIndex!==oldIndex){await strip.locator('.fp-gallery216-thumb').nth(jumpIndex).click();await page.waitForFunction(i=>mediaViewerState.index===i&&document.querySelector('[data-slot=current] img')?.naturalWidth>0,jumpIndex);await strip.locator('.fp-gallery216-thumb').nth(oldIndex).click();await page.waitForFunction(i=>mediaViewerState.index===i&&document.querySelector('[data-slot=current] img')?.naturalWidth>0,oldIndex);}
 console.log('PASS 216 compact lazy filmstrip, direct selection, single-tap Glass controls');
 const initial=await page.evaluate(()=>{window.auditOverlay191=document.querySelector('.fp-gallery134');return mediaViewerState.messageMedia[mediaViewerState.index].public_id;});
 await page.locator('.media-viewer-nav.prev').click();await page.waitForFunction(id=>mediaViewerState.messageMedia[mediaViewerState.index].public_id!==id,initial);
 assert(await page.evaluate(()=>window.auditOverlay191===document.querySelector('.fp-gallery134')),'viewer overlay was recreated on navigation');
 await page.waitForFunction(()=>document.querySelector('[data-slot="current"] img')?.naturalWidth>0);
 await page.locator('[data-slot="current"] img').dblclick();await page.waitForFunction(()=>document.querySelector('[data-slot="current"] img')?.style.transform.includes('scale(2)'));
 console.log('PASS header, lazy thumbnails, pagination, shared viewer, stable overlay and double-click');
 await page.locator('.media-viewer-close').click();assert.equal(await page.locator('.fp-room-media191').count(),1);
 await page.getByRole('tab',{name:'Ссылки',exact:true}).click();await page.getByRole('link',{name:'Открыть ссылку'}).waitFor();assert.equal(await page.getByRole('link',{name:'Открыть ссылку'}).getAttribute('href'),'https://example.test/room-catalog');
 await page.getByRole('tab',{name:'Списки'}).click();await page.locator('.fp-media191-row').first().waitFor();assert.match(await page.locator('.fp-media191-row').first().innerText(),/Test encrypted caption/);
 await page.locator('.fp-media191-head button').click();assert.equal(await page.locator('.fp-room-media191').count(),0);
 assert(Math.abs(await page.evaluate(()=>document.getElementById('messages').scrollTop)-pos)<=2);
 assert.deepEqual(errors,[]);console.log('PASS viewer close, encrypted checklist title, preserved chat position and no browser errors');
 // 219: opening an album starts with two items. A delayed catalog then inserts
 // a long window ahead of the same selected ID. The rail must reveal it without a swipe.
 const middle=around.items.findIndex(x=>x.public_id===center.publicId);
 assert(middle>=10&&middle<around.items.length-1,'catalog fixture must put the selected photo in the middle');
 const selected=around.items[middle],neighbor=around.items.slice(middle+1).find(x=>x.media_kind==='image');
 assert(selected.media_kind==='image'&&neighbor);
 let releaseCatalog,heldCatalog;
 const delayed=new Promise(ok=>releaseCatalog=ok),held=new Promise(ok=>heldCatalog=ok);
 const pattern='**/api/rooms/'+fixture.roomId+'/media-library?*';
 await page.route(pattern,async route=>{
   if(new URL(route.request().url()).searchParams.get('around')===selected.public_id){heldCatalog();await delayed;}
   await route.continue();
 });
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(items=>openMediaViewer(items,1),[neighbor,selected]);
 await held;
 await page.waitForFunction(id=>mediaViewerState.messageMedia.length===2&&document.querySelector('.fp-gallery216-thumb[aria-current=true]')?.dataset.publicId===id,selected.public_id);
 releaseCatalog();
 await page.waitForFunction(id=>{
   const rail=document.querySelector('.fp-gallery216-thumbs'),thumb=rail?.querySelector('[aria-current=true]');
   if(!rail||!thumb||mediaViewerState.messageMedia.length<30||thumb.dataset.publicId!==id)return false;
   const a=rail.getBoundingClientRect(),b=thumb.getBoundingClientRect();
   return b.left>=a.left-1&&b.right<=a.right+1&&Math.abs((b.left+b.right-a.left-a.right)/2)<=2;
 },selected.public_id);
 assert.equal(await page.locator('[data-slot=current] .media-viewer-content').getAttribute('data-public-id'),selected.public_id);
 await page.waitForFunction(()=>document.querySelector('.fp-gallery216-thumb[aria-current=true] img')?.naturalWidth>0);
 await page.unroute(pattern);
 await page.locator('.media-viewer-close').click();
 console.log('PASS 219 delayed album-to-catalog expansion keeps the selected photo and visible thumbnail centered on first open');

 await page.setViewportSize({width:390,height:844});
 await page.waitForTimeout(350);
 await page.evaluate(()=>{
   window.mediaBackFixture191={box:document.getElementById('messages'),room:state.roomId,top:document.getElementById('messages').scrollTop,nav:performance.timeOrigin};
   window.mediaTouch191=(target,type,x,y)=>{
     const touch={identifier:191,target,clientX:x,clientY:y};
     const e=new Event(type,{bubbles:true,cancelable:true});
     Object.defineProperties(e,{touches:{value:type==='touchend'||type==='touchcancel'?[]:[touch]},changedTouches:{value:[touch]}});
     target.dispatchEvent(e);return e.defaultPrevented;
   };
 });
 const openLibrary=async()=>{await page.evaluate(()=>FPRoomMedia191.open(state.roomId));await page.locator('.fp-media191-tile').first().waitFor();};
 await openLibrary();
 const partial=await page.evaluate(()=>{
   const tile=document.querySelector('.fp-media191-tile');
   return [mediaTouch191(tile,'touchstart',12,400),mediaTouch191(tile,'touchmove',36,402),mediaTouch191(tile,'touchend',36,402)];
 });
 assert.equal(partial[0],true,'edge touchstart must prevent native Back');assert.equal(await page.locator('.fp-room-media191').count(),1,'short swipe must not close panel');
 const vertical=await page.evaluate(()=>{
   const tile=document.querySelector('.fp-media191-tile');
   return [mediaTouch191(tile,'touchstart',180,500),mediaTouch191(tile,'touchmove',183,420),mediaTouch191(tile,'touchend',183,420)];
 });
 assert.deepEqual(vertical,[false,false,false],'normal vertical scroll must not be prevented');
 await page.evaluate(()=>{const tile=document.querySelector('.fp-media191-tile');mediaTouch191(tile,'touchstart',12,400);mediaTouch191(tile,'touchmove',110,402);mediaTouch191(tile,'touchcancel',110,402);});
 assert.equal(await page.locator('.fp-room-media191').count(),1,'cancelled swipe must not close panel');
 const full=await page.evaluate(()=>{const tile=document.querySelector('.fp-media191-tile');return [mediaTouch191(tile,'touchstart',12,400),mediaTouch191(tile,'touchmove',122,402),mediaTouch191(tile,'touchend',122,402)];});
 assert.deepEqual(full,[true,true,true]);
 await page.locator('.fp-room-media191').waitFor({state:'detached'});
 const unchanged=await page.evaluate(()=>({sameBox:mediaBackFixture191.box===document.getElementById('messages'),sameRoom:mediaBackFixture191.room===state.roomId,drift:Math.abs(mediaBackFixture191.top-document.getElementById('messages').scrollTop),sameDocument:mediaBackFixture191.nav===performance.timeOrigin}));
 assert(unchanged.sameBox&&unchanged.sameRoom&&unchanged.sameDocument&&unchanged.drift<=2,JSON.stringify(unchanged));
 await openLibrary();
 await page.evaluate(()=>history.back());
 await page.locator('.fp-room-media191').waitFor({state:'detached'});
 assert(await page.evaluate(()=>mediaBackFixture191.box===document.getElementById('messages')&&mediaBackFixture191.nav===performance.timeOrigin));
 assert.deepEqual(errors,[]);
 console.log('PASS room media edge-back, short and cancelled gestures, vertical scrolling and browser Back preserve original chat',JSON.stringify(unchanged));
 // Create a real shared pin, then open it using the existing chat pin bar.
 const pinResult=await page.evaluate(async({fixture,id})=>{
   const response=await fetch('/api/rooms/'+fixture.roomId+'/messages/'+id+'/pins',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:fixture.deviceId,scope:'shared'})});
   return {status:response.status,data:await response.json()};
 },{fixture,id:center.id});
 assert.equal(pinResult.status,200,JSON.stringify(pinResult));assert(pinResult.data.ok);
 await page.locator('.chat-pin-all').waitFor();
 await page.waitForTimeout(350);
 await page.evaluate(()=>{window.pinBackFixture191={box:document.getElementById('messages'),room:state.roomId,top:document.getElementById('messages').scrollTop,nav:performance.timeOrigin};});
 const openPins=async()=>{await page.locator('.chat-pin-all').click();await page.locator('.fp-pins114-card').first().waitFor();};
 const pinSwipe=async(selector,x1,y1,x2,y2,end='touchend')=>page.evaluate(({selector,x1,y1,x2,y2,end})=>{const el=document.querySelector(selector);return [mediaTouch191(el,'touchstart',x1,y1),mediaTouch191(el,'touchmove',x2,y2),mediaTouch191(el,end,x2,y2)];},{selector,x1,y1,x2,y2,end});
 await openPins();
 const card='.fp-pins114-card';
 assert.deepEqual(await pinSwipe(card,12,400,36,402),[true,true,true]);
 assert.equal(await page.locator('.fp-pins114-screen').count(),1);
 assert.deepEqual(await pinSwipe(card,180,500,183,420),[false,false,false]);
 await pinSwipe(card,12,400,120,402,'touchcancel');
 await page.waitForTimeout(520);
 assert.equal(await page.locator('.fp-pins114-action-overlay').count(),0,'reserved edge must not open long-press action menu');
 assert.equal(await page.locator('.fp-pins114-screen').count(),1);
 await page.locator(card).first().dispatchEvent('contextmenu');
 await page.locator('.fp-pins114-action-overlay').waitFor();
 await page.locator('.fp-pins114-action-overlay [data-action="delete-self"]').click();
 await page.locator('.fp-pins114-delete-overlay').waitFor();
 assert.deepEqual(await pinSwipe('.fp-pins114-delete-overlay',12,400,120,402),[true,true,true]);
 await page.locator('.fp-pins114-delete-overlay').waitFor({state:'detached'});
 assert.equal(await page.locator('.fp-pins114-screen').count(),1);
 await page.locator(card).first().dispatchEvent('contextmenu');
 await page.locator('.fp-pins114-action-overlay').waitFor();
 await page.evaluate(()=>history.back());await page.locator('.fp-pins114-action-overlay').waitFor({state:'detached'});
 assert.equal(await page.locator('.fp-pins114-screen').count(),1);
 assert.deepEqual(await pinSwipe(card,12,400,122,402),[true,true,true]);
 await page.locator('.fp-pins114-screen').waitFor({state:'detached'});
 const pinUnchanged=await page.evaluate(()=>({sameBox:pinBackFixture191.box===document.getElementById('messages'),sameRoom:pinBackFixture191.room===state.roomId,drift:Math.abs(pinBackFixture191.top-document.getElementById('messages').scrollTop),sameDocument:pinBackFixture191.nav===performance.timeOrigin}));
 assert(pinUnchanged.sameBox&&pinUnchanged.sameRoom&&pinUnchanged.sameDocument&&pinUnchanged.drift<=2,JSON.stringify(pinUnchanged));
 await openPins();await page.evaluate(()=>history.back());await page.locator('.fp-pins114-screen').waitFor({state:'detached'});
 assert(await page.evaluate(()=>pinBackFixture191.box===document.getElementById('messages')&&pinBackFixture191.nav===performance.timeOrigin));
 assert.deepEqual(errors,[]);
 console.log('PASS pins edge-back, nested confirmations, system Back, cancelled swipe and same chat',JSON.stringify(pinUnchanged));
}).catch(e=>{console.error(e);process.exitCode=1;});
