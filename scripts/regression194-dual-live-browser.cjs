'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const {prepareLocationMap194}=require('./location-map-fixture194.cjs');
run(async({newClient,origin,errors})=>{
 const sender=await newClient(prepareLocationMap194),receiver=await newClient(prepareLocationMap194);
 for(const page of [sender,receiver])await page.setViewportSize({width:390,height:844});
 for(const page of [sender,receiver])await page.context().grantPermissions(['geolocation'],{origin});
 await sender.context().setGeolocation({latitude:55.03,longitude:82.92,accuracy:10});
 await receiver.context().setGeolocation({latitude:55.031,longitude:82.922,accuracy:10});
 const a=await sender.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret='location194-'+crypto.randomUUID();
   const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Sender194',roomSecret:secret,...recovery})});
   if(!r.ok)throw Error('room create '+r.status);
   const d=await r.json();
   STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink,inviteExpiresAt:d.inviteExpiresAt});
   upsertChat(d.publicId,{});return {roomId:d.publicId,deviceId,inviteLink:d.inviteLink};
 });
 const b=await receiver.evaluate(async invite=>{
   const code=String(invite).split('/i/')[1]?.split(/[?#]/)[0]||'';
   const deviceId=getOrCreateDeviceId();
   const r=await fetch('/api/invites/'+encodeURIComponent(code)+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Receiver194'})});
   if(!r.ok)throw Error('invite join '+r.status);
   const d=await r.json();STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});
   return {roomId:d.publicId,deviceId};
 },a.inviteLink);
 assert.equal(a.roomId,b.roomId);
 for(const page of [sender,receiver]){
   await page.evaluate(()=>applyTheme('light'));
   await page.evaluate(async room=>{showChatsList();await openChat(room);},a.roomId);
   await page.waitForFunction(room=>state.roomId===room&&state.ws?.readyState===WebSocket.OPEN&&document.querySelector('#sendForm')&&window.FPLocation194,a.roomId);
 }
 const open=async page=>{
   await page.locator('.composer-attach').click();
   await page.getByRole('button',{name:'Геолокация',exact:true}).click();
   const dialog=page.locator('.fp-loc-dialog194[open]');
   await dialog.getByRole('radio',{name:'Транслировать геопозицию'}).check();
   await dialog.getByRole('button',{name:'Начать трансляцию'}).click();
   await dialog.waitFor({state:'detached'});
 };
 await Promise.all([open(sender),open(receiver)]);
 const base=origin+'/api/rooms/'+a.roomId+'/locations';
 const feed=async device=>{const r=await fetch(base+'?deviceId='+encodeURIComponent(device));assert(r.ok);return (await r.json()).items;};
 for(const page of [sender,receiver]){
   await page.waitForFunction(()=>document.querySelectorAll('#messages .msg[data-message-type="live_location"]').length===2);
   await page.locator('#fp-location-active194').getByText('Геопозиция · 2',{exact:true}).waitFor();
 }
 const items=await feed(a.deviceId);
 assert.equal(items.length,2);assert.equal(items.filter(x=>x.own).length,1);
 assert(items.every(x=>!('latitude' in x.point)&&!('longitude' in x.point)));
 const own=items.find(x=>x.own),other=items.find(x=>!x.own);
 for(const page of [sender,receiver])await page.locator('#fp-location-active194').getByRole('button',{name:'На карте',exact:true}).click();
 for(const page of [sender,receiver]){
   const dialog=page.locator('.fp-loc-fullscreen194[open]');
   const bounds=await dialog.boundingBox(),vp=page.viewportSize();
   assert(bounds&&bounds.width>=vp.width-2&&bounds.height>=vp.height-2,'room map must fill viewport');
   const frameBounds=await dialog.locator('iframe').boundingBox();
   assert(frameBounds&&frameBounds.height>vp.height*0.65,'map must occupy most of viewport');
 }
 const maps=[sender,receiver].map(p=>p.frameLocator('.fp-loc-dialog194[open] iframe'));
 for(const frame of maps){
   try{await frame.locator('.fp-person-marker').first().waitFor({timeout:30000});}
   catch(error){console.error('Map frame notice:',await frame.locator('#notice').textContent().catch(()=>null));throw error;}
   await frame.locator('.fp-person-marker[data-person-id="'+own.authorId+'"]').waitFor();
   await frame.locator('.fp-person-marker[data-person-id="'+other.authorId+'"]').waitFor();
   assert.equal(await frame.locator('.fp-person-marker').count(),2);
   assert.equal(await frame.locator('.fp-person-marker.own').count(),1);
 }
 const positions=async frame=>Promise.all([own,other].map(x=>frame.locator('.fp-person-marker[data-person-id="'+x.authorId+'"]').evaluate(el=>{
   const {x,y}=el.getBoundingClientRect();return {x,y};
 })));
 for(const frame of maps)await frame.locator('#map[data-theme="light"]').waitFor({timeout:30000});
 const canvas=await maps[0].locator('canvas.maplibregl-canvas').elementHandle();
 const original=await positions(maps[0]);
 const darkStyle=sender.waitForResponse(r=>r.url().includes('tiles.openfreemap.org/styles/dark')&&r.ok());
 await sender.getByRole('button',{name:'Тема карты',exact:true}).click();
 await sender.getByRole('dialog',{name:'Тема карты'}).getByRole('radio',{name:'Тёмная'}).click();
 await darkStyle;
 await maps[0].locator('#map[data-theme="dark"]').waitFor();
 assert(await canvas.evaluate(node=>node.isConnected),'changing style must keep the same canvas');
 // MapLibre rounds to whole pixels at rest and uses fractional pixels when redrawing.
 const after=await positions(maps[0]);
 for(const [i,p] of original.entries()){
   assert(Math.hypot(after[i].x-p.x,after[i].y-p.y)<=1,'style change shifted a marker by more than a CSS pixel');
 }
 assert(await maps[1].locator('#map[data-theme="light"]').isVisible());
 assert.equal(await sender.evaluate(()=>document.documentElement.dataset.theme),'light');
 console.log('PASS switch actual MapLibre style during simultaneous sharing, keep camera, canvas, markers and peer theme');
 const before=await Promise.all(maps.map(positions));
 await Promise.all([sender.context().setGeolocation({latitude:55.0303,longitude:82.9203,accuracy:10}),receiver.context().setGeolocation({latitude:55.0313,longitude:82.9223,accuracy:10})]);
 for(const page of [sender,receiver]){
   await page.locator('#messages .msg[data-message-type="live_location"]').getByText('55.03030, 82.92030',{exact:true}).waitFor({timeout:20000,state:'attached'});
   await page.locator('#messages .msg[data-message-type="live_location"]').getByText('55.03130, 82.92230',{exact:true}).waitFor({timeout:20000,state:'attached'});
 }
 for(let i=0;i<maps.length;i++){
   const frame=maps[i];
   for(let k=0;k<2;k++){
     const marker=frame.locator('.fp-person-marker[data-person-id="'+[own,other][k].authorId+'"]');
     await marker.evaluate((node,old)=>new Promise((resolve,reject)=>{
       const start=performance.now();
       const t=setInterval(()=>{
         const {x,y}=node.getBoundingClientRect();
         if(Math.hypot(x-old.x,y-old.y)>2){clearInterval(t);resolve(true);}
         else if(performance.now()-start>15000){clearInterval(t);reject(Error('marker did not move'));}
       },100);
     }),before[i][k]);
   }
 }
 await sender.locator('.fp-loc-dialog194[open]').getByRole('button',{name:'Закрыть',exact:true}).click();
 await sender.locator('#fp-location-active194').getByRole('button',{name:'Остановить',exact:true}).click();
 await receiver.locator('.fp-loc-dialog194[open]').getByText('Участников на карте: 1',{exact:true}).waitFor({timeout:15000});
 await maps[1].locator('.fp-person-marker[data-person-id="'+own.authorId+'"]').waitFor({state:'detached'});
 assert.equal(await maps[1].locator('.fp-person-marker').count(),1);
 assert.equal((await feed(b.deviceId))[0].authorId,other.authorId);
 await receiver.locator('.fp-loc-dialog194[open]').getByRole('button',{name:'Закрыть',exact:true}).click();
 await receiver.locator('#fp-location-active194').getByRole('button',{name:'Остановить',exact:true}).click();
 await receiver.locator('#fp-location-active194').waitFor({state:'detached'});
 assert.equal((await feed(a.deviceId)).length,0);
 // A newly opened manual picker inherits the same preference. Changing the map
 // appearance must keep the pending point until the user confirms it.
 await sender.locator('.composer-attach').click();
 await sender.getByRole('button',{name:'Геолокация',exact:true}).click();
 await sender.getByRole('button',{name:'Выбрать на карте',exact:true}).click();
 const manual=sender.getByRole('dialog',{name:'Выбрать на карте',exact:true});
 const map=manual.frameLocator('iframe');
 await map.locator('#map[data-theme="dark"]').waitFor();
 await map.locator('canvas.maplibregl-canvas').click({position:{x:140,y:280}});
 await map.locator('.maplibregl-marker').waitFor();
 // The child creates the pin before postMessage delivers the selection to
 // the parent. Wait for both, then check the exact coordinates after restyling.
 await manual.locator('.fp-loc-summary194').filter({hasText:/^-?[0-9]+[.][0-9]{5}, -?[0-9]+[.][0-9]{5}$/}).waitFor({timeout:5000});
 const selected=await manual.locator('.fp-loc-summary194').innerText();
 assert.match(selected,/^-?[0-9]+[.][0-9]{5}, -?[0-9]+[.][0-9]{5}$/);
 await manual.getByRole('button',{name:'Тема карты'}).click();
 await sender.getByRole('dialog',{name:'Тема карты'}).getByRole('radio',{name:'Как в чате'}).click();
 await map.locator('#map[data-theme="light"]').waitFor();
 assert.equal(await manual.locator('.fp-loc-summary194').innerText(),selected);
 await manual.getByRole('button',{name:'Выбрать',exact:true}).click();
 await sender.getByText('Точка: '+selected,{exact:true}).waitFor();
 await sender.getByRole('dialog',{name:'Геолокация'}).getByRole('button',{name:'Закрыть'}).click();
 console.log('PASS manual point preserved across dark to auto style change');
 assert.deepEqual(errors,[]);
 console.log('PASS simultaneous independent live shares, two maps with two moving markers, independent stop, encrypted room feed');
}).catch(e=>{console.error(e);process.exitCode=1;});
