'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const Database=require('better-sqlite3'),{run}=require('./browser-harness174.cjs');
run(async({newClient,errors,temp})=>{
  const a=await newClient(p=>p.setViewportSize({width:430,height:873})),b=await newClient(p=>p.setViewportSize({width:430,height:873}));
  const nav=await a.evaluate(()=>performance.timeOrigin);
  const settings=async(page,section='privacy')=>{
    await page.evaluate(()=>setView('settings'));
    await page.locator('.fp-settings131[data-page=main] [data-open='+section+']').click();
  };
  const back=page=>page.locator('.fp-settings131-back').click();
  const open=async(page,name)=>page.locator('.fp-settings131[data-page=privacy] [data-open='+name+']').click();
  await settings(a);assert.equal(await a.locator('.fp-settings131[data-page=privacy] [data-open]').count(),5);
  assert.equal(await a.locator('.fp-settings131[data-page=privacy] input').count(),0);
  await open(a,'privacy-discovery217');await a.waitForFunction(()=>!document.getElementById('fpPrivacySearch155').disabled);
  assert(await a.locator('#fpPrivacySearch155').isChecked());
  // Simulate slow PATCH: immediately leave and reopen. GET must see saved state.
  await a.route('**/api/profile/privacy',async route=>{if(route.request().method()==='PATCH')await new Promise(r=>setTimeout(r,250));await route.continue();});
  await a.locator('label[for=fpPrivacySearch155]').click();await back(a);await open(a,'privacy-discovery217');
  await a.waitForFunction(()=>!document.getElementById('fpPrivacySearch155').disabled);
  assert.equal(await a.locator('#fpPrivacySearch155').isChecked(),false);
  assert(await a.locator('#fpPrivacyRequests155').isChecked());
  await back(a);await open(a,'privacy-presence217');await a.waitForFunction(()=>!document.getElementById('fpPrivacyOnline187').disabled);
  await a.locator('label[for=fpPrivacyOnline187]').click();await a.waitForFunction(()=>document.getElementById('fpPrivacyStatus155').textContent==='Сохранено');
  await a.evaluate(()=>history.back());await a.locator('.fp-settings131[data-page=privacy]').waitFor();
  await open(a,'privacy-photo217');assert.equal(await a.locator('input[name=fpPrivacyPhotoScope206]').count(),4);assert(await a.locator('#fpPrivacyPhotoScope206-all').isDisabled());
  await back(a);await open(a,'blacklist');await a.locator('.fp-settings131[data-page=blacklist]').waitFor();await back(a);
  await open(a,'messages215');assert.equal(await a.locator('#fpAlwaysRead216').isChecked(),false);
  await a.locator('label[for=fpAlwaysRead216]').click();assert.equal(await a.evaluate(()=>FPAppearance215.prefs().alwaysRead),true);
  await settings(a,'appearance');assert.equal(await a.locator('#fpAlwaysRead216').count(),0);
  await settings(a);await open(a,'messages215');assert(await a.locator('#fpAlwaysRead216').isChecked());
  await a.locator('label[for=fpAlwaysRead216]').click();assert.equal(await a.evaluate(()=>FPAppearance215.prefs().alwaysRead),false);
  assert.equal(await a.evaluate(()=>performance.timeOrigin),nav);
  console.log('PASS 217 privacy index, five submenus, persistence across slow save/back, local preference relocated, browser Back');
  const fixture=await a.evaluate(async()=>{
    const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Author217',roomSecret:secret,...recovery})}),d=await r.json();
    if(!r.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink});upsertChat(d.publicId,{});return {roomId:d.publicId,deviceId,invite:d.inviteLink};
  });
  const reader=await b.evaluate(async invite=>{
    const deviceId=getOrCreateDeviceId(),r=await fetch('/api/invites/'+invite.split('/i/')[1].split(/[?#]/)[0]+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Reader217'})}),d=await r.json();
    if(!r.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});return deviceId;
  },fixture.invite);
  const chat=async page=>{await page.evaluate(async id=>{showChatsList();await openChat(id);},fixture.roomId);await page.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&state.ws?.readyState===1,fixture.roomId);};
  await chat(a);const payload=await a.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=40;c.height=30;c.getContext('2d').fillRect(0,0,40,30);
    const image=await new Promise(r=>c.toBlob(r,'image/png'));
    return {text:await encryptText('Delivered217'),long:await encryptText('Long217 '+('Длинный текст сообщения '.repeat(130))),photo:await encryptText('Photo217'),bytes:Array.from(new Uint8Array(await (await encryptBlobWithIvPrefix(image)).arrayBuffer()))};
  });
  const db=new Database(path.join(temp,'test.sqlite'));
  const room=db.prepare('SELECT id FROM rooms WHERE public_id=?').get(fixture.roomId).id;
  const sender=db.prepare('SELECT id FROM participants WHERE room_id=? AND device_id=?').get(room,fixture.deviceId).id;
  const receiver=db.prepare('SELECT id FROM participants WHERE room_id=? AND device_id=?').get(room,reader).id;
  const add=db.prepare('INSERT INTO messages(room_id,sender_id,ciphertext,iv,type,status,created_at,delivered_at) VALUES(?,?,?,?,?,?,?,?)');
  const stamp='2026-12-20 10:11:12',created='2026-12-20 10:10:00';
  const msg=(who,text,type,status,delivered=null)=>Number(add.run(room,who,text.ciphertext,text.iv,type,status,created,delivered).lastInsertRowid);
  const delivery=msg(sender,payload.text,'text','delivered',stamp);
  const old=msg(sender,payload.text,'text','delivered');
  const long=msg(sender,payload.long,'text','delivered',stamp);
  const photo=msg(sender,payload.photo,'media','delivered',stamp),incoming=msg(receiver,payload.photo,'media','read');
  const addMedia=db.prepare("INSERT INTO media(public_id,room_id,message_id,status,file_order,server_filename,thumbnail_filename,mime_type,media_kind,size_bytes,encrypted_size_bytes,width,height) VALUES(?,?,?,'attached',?,?,?,?, 'image',?,?,40,30)");
  fs.mkdirSync(path.join(temp,'uploads'),{recursive:true});
  for(const [id,pub,order] of [[photo,'fp217-own-a',0],[photo,'fp217-own-b',1],[incoming,'fp217-other',0]]){
    const f=pub+'.enc';fs.writeFileSync(path.join(temp,'uploads',f),Buffer.from(payload.bytes));addMedia.run(pub,room,id,order,f,f,'image/png',128,payload.bytes.length);
  }
  let requests=0;a.on('request',r=>{if(r.url().includes('/read216?'))requests++;});
  await a.reload();await a.waitForFunction(()=>window.FPRead216&&window.FPVoice&&!document.getElementById('bootHold152'));await chat(a);
  const row=id=>a.locator('#messages .msg[data-message-id="'+id+'"]');
  await row(delivery).getByRole('button',{name:'Время доставки'}).waitFor();
  assert.equal(requests,0);assert.equal(await row(delivery).locator('.fp-read216-line:visible').count(),0);
  await row(delivery).getByRole('button',{name:'Время доставки'}).click();
  await a.waitForFunction(id=>document.querySelector('#messages [data-message-id="'+id+'"] .fp-read216-line')?.textContent.startsWith('Доставлено'),delivery);
  const receipt=await a.evaluate(async({roomId,deviceId,delivery,old})=>(await(await fetch('/api/rooms/'+roomId+'/read216?'+new URLSearchParams({deviceId,ids:delivery+','+old}))).json()).messages,{...fixture,delivery,old});
  assert.equal(receipt[delivery].deliveredAt,'2026-12-20T10:11:12.000Z');assert.equal(receipt[old].deliveredAt,null);
  await row(old).getByRole('button',{name:'Время доставки'}).click();
  await a.waitForFunction(id=>document.querySelector('#messages [data-message-id="'+id+'"] .fp-read216-line')?.textContent==='Время доставки недоступно',old);
  const show=()=>a.evaluate(()=>FPAppearance215.set({alwaysRead:true}));
  await show();await row(long).locator('.fp-read216-line:visible').waitFor();
  // Check selected bubble + reactions + actual menu after layout, including short and landscape viewports.
  for(const viewport of [{width:430,height:873},{width:320,height:480},{width:844,height:390},{width:1100,height:760}]){
    await a.setViewportSize(viewport);await row(long).locator('.message-text').click({button:'right',position:{x:10,y:10}});
    await a.locator('.message-context-root').waitFor();await a.waitForTimeout(600);
    const rects=await a.evaluate(()=>{
      const r=document.querySelector('.message-context-scroll').getBoundingClientRect();
      const elements=[...document.querySelectorAll('.message-context-cluster > :is(.message-context-copy,.message-context-menu,.fp-reaction-quick188)')];
      return {bounds:[r.left,r.top,r.right,r.bottom],rects:elements.map(x=>{const q=x.getBoundingClientRect();return [x.className,q.left,q.top,q.right,q.bottom];}),ticks:[...document.querySelectorAll('.message-context-copy .fp-read216-trigger,.message-context-copy .fp-read216-line')].map(x=>[x.tagName,getComputedStyle(x).borderTopWidth,getComputedStyle(x).backgroundColor])};
    });
    for(const [cls,left,top,right,bottom] of rects.rects)assert(left>=rects.bounds[0]-1&&top>=rects.bounds[1]-1&&right<=rects.bounds[2]+1&&bottom<=rects.bounds[3]+1,JSON.stringify({viewport,cls,rects}));
    assert(rects.ticks.every(x=>x[0]==='SPAN'&&x[1]==='0px'&&x[2]==='rgba(0, 0, 0, 0)'),JSON.stringify(rects));
    assert.equal(await a.evaluate(()=>FPBack192.back()),true);
  }
  console.log('PASS 217 delivered timestamp, missing delivery evidence, compact measured context on mobile/landscape/desktop, static receipt styling');
  // Reader actually opens the chat; latest read replaces delivery, not a second line.
  let releaseDelivery,oldResponse;
  const readyOld=new Promise(resolve=>oldResponse=resolve);
  const holdOld=new Promise(resolve=>releaseDelivery=resolve);
  let intercepted=false;
  await a.route('**/read216?*',async route=>{
    if(!intercepted&&new URL(route.request().url()).searchParams.get('ids').split(',').includes(String(delivery))){
      intercepted=true;const response=await route.fetch();oldResponse();await holdOld;await route.fulfill({response}).catch(()=>{});
    }else await route.continue();
  });
  await a.evaluate(id=>FPRead216.invalidate({roomId:state.roomId,messageId:id}),delivery);await readyOld;
  await chat(b);await a.waitForFunction(id=>document.querySelector('#messages [data-message-id="'+id+'"]')?.dataset.status==='read',delivery);
  assert.equal(await row(delivery).locator('.fp-read216-line').textContent(),'Загрузка…');
  releaseDelivery();
  await a.waitForFunction(id=>document.querySelector('#messages [data-message-id="'+id+'"] .fp-read216-line')?.textContent.startsWith('Прочитано'),delivery);
  assert.equal(await row(delivery).locator('.fp-read216-line').count(),1);
  await settings(b);await open(b,'messages215');await b.waitForFunction(()=>!document.querySelector('#fpHideRead216').disabled);
  await b.locator('label[for=fpHideRead216]').click();await b.waitForFunction(()=>document.querySelector('#fpReadStatus216').textContent==='Сохранено');
  await a.waitForFunction(id=>document.querySelector('#messages [data-message-id="'+id+'"] .fp-read216-line')?.textContent==='Время прочтения скрыто',delivery);
  const hidden=await a.evaluate(async({roomId,deviceId,delivery})=>(await(await fetch('/api/rooms/'+roomId+'/read216?'+new URLSearchParams({deviceId,ids:delivery}))).json()).messages[delivery],{...fixture,delivery});
  assert.equal(hidden.deliveredAt,null);assert.equal(hidden.readers[0].readAt,null);
  await b.waitForFunction(()=>!document.querySelector('#fpBlockForward215').disabled);
  await b.locator('label[for=fpBlockForward215]').click();await b.waitForFunction(()=>document.querySelector('#fpForwardStatus215').textContent==='Сохранено');
  console.log('PASS 217 delivery → read and privacy invalidation without stale delivery');
  await a.setViewportSize({width:430,height:873});
  // Use the real decrypted gallery, test sender-only deletion and existing paths.
  const openPhoto=async id=>{
    await row(id).locator('.media-tile').first().click();
    await a.waitForFunction(()=>document.querySelector('[data-slot=current] img')?.naturalWidth>0&&window.FPMediaGallery217);
  };
  const rightMenu=async()=>{await a.locator('[data-slot=current] img').click({button:'right'});await a.locator('.fp-gallery217-menu').waitFor();await a.waitForTimeout(450);};
  const menu=a.locator('.fp-gallery217-menu');
  const action=name=>menu.locator('[data-photo-action217='+name+']');
  await openPhoto(incoming);await rightMenu();
  assert.equal(await action('delete').isVisible(),false);assert.equal(await action('forward').isVisible(),false);assert(await action('copy').isVisible());
  await a.keyboard.press('Escape');assert.equal(await menu.count(),0);assert.equal(await a.locator('.fp-gallery134').count(),1);
  await a.locator('.media-viewer-close').click();
  await openPhoto(photo);await rightMenu();await action('forward').waitFor();assert(await action('delete').isVisible());
  const bounds=await menu.evaluate(n=>{const r=n.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,innerWidth,innerHeight];});
  assert(bounds[0]>=0&&bounds[1]>=0&&bounds[2]<=bounds[4]&&bounds[3]<=bounds[5]);
  await a.context().grantPermissions(['clipboard-read','clipboard-write']);
  await action('copy').click();await a.waitForFunction(()=>!document.querySelector('.fp-gallery217-menu'));
  const clipboard=await a.evaluate(async()=>{const items=await navigator.clipboard.read();return items.some(item=>item.types.includes('image/png'));});assert(clipboard);
  await a.waitForTimeout(450);
  // Actual mouse hold (not right click).
  const pos=await a.locator('[data-slot=current] img').boundingBox();await a.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2);await a.mouse.down();await menu.waitFor();await a.waitForTimeout(500);await a.mouse.up();await a.waitForTimeout(160);assert(await menu.isVisible());
  await a.evaluate(()=>history.back());await menu.waitFor({state:'detached'});assert.equal(await a.locator('.fp-gallery134').count(),1);
  // Actual touch long hold while the existing viewer gesture owner is active.
  const cdp=await a.context().newCDPSession(a);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(pos.x+pos.width/2),y:Math.round(pos.y+pos.height/2)}]});
  await menu.waitFor();await a.waitForTimeout(500);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await a.waitForTimeout(180);assert(await menu.isVisible());
  await cdp.detach();await a.keyboard.press('Escape');
  await rightMenu();await action('forward').click();await a.locator('.fp-forward214-overlay').waitFor();assert.equal(await a.locator('.fp-gallery134').count(),0);
  await a.evaluate(()=>FPBack192.back());await a.locator('.fp-forward214-overlay').waitFor({state:'detached'});
  await openPhoto(photo);await rightMenu();const downloadPromise=a.waitForEvent('download');await action('save').click();const downloaded=await downloadPromise;assert.match(downloaded.suggestedFilename(),/FPChat-.*\.png/);
  await rightMenu();await action('photos').click();await a.locator('.fp-room-media191 [role=tab][aria-selected=true]').filter({hasText:'Фото'}).waitFor();await a.locator('.fp-media191-tile').first().waitFor({state:'visible'});
  await a.locator('.fp-media191-head button').click();
  await openPhoto(photo);await rightMenu();await action('jump').click();await row(photo).locator('.bubble').waitFor();assert.equal(await a.locator('.fp-gallery134').count(),0);
  await openPhoto(photo);await rightMenu();await action('delete').click();await a.locator('.message-delete-dialog').waitFor();assert.match(await a.locator('.message-delete-text').textContent(),/вложения альбома/);
  assert.equal(await a.locator('[data-delete-scope=self]').count(),0);await a.locator('[data-delete-scope=all]').click();await a.locator('.message-delete-dialog').waitFor({state:'detached'});
  assert.equal(db.prepare('SELECT deleted_for_all FROM messages WHERE id=?').get(photo).deleted_for_all,1);
  assert.equal(db.prepare('SELECT deleted_for_all FROM messages WHERE id=?').get(incoming).deleted_for_all||0,0);db.close();
  assert.deepEqual(errors,[]);
  console.log('PASS 217 photo actions: right click, mouse/touch hold, menu Back/Escape, PNG clipboard, file download, Photos tab, jump, owner-only album deletion');
}).catch(e=>{console.error(e);process.exitCode=1;});
