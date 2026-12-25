'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
run(async({newClient,errors})=>{
 const page=await newClient();await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>window.FPChecklist189&&window.FPBack192);
 await page.evaluate(async()=>{
  const deviceId=getOrCreateDeviceId(),secret='reorder1922',recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
  const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
  if(!r.ok)throw Error('room '+r.status);const room=await r.json();STORAGE.set(STORAGE.roomState(room.publicId),{deviceId,secret});upsertChat(room.publicId,{});await openChat(room.publicId);
 });
 const d=page.locator('dialog.fp-checklist-dialog189[open]');await page.locator('.composer-attach').click();await d.getByRole('button',{name:'Список',exact:true}).click();
 await d.locator('input[aria-label="Название списка"]').fill('Порядок');
 const input=d.locator('input[aria-label="Пункт списка"]');
 for(const [i,name] of ['A','B','C','D'].entries()){if(i)await d.getByRole('button',{name:'+ Добавить пункт',exact:true}).click();await input.nth(i).fill(name);}
 const draftOrder=()=>input.evaluateAll(nodes=>nodes.map(n=>n.value));
 const handles=d.locator('.fp-checklist-handle192');
 const center=async loc=>{const r=await loc.boundingBox();assert(r,'no geometry');return{x:r.x+r.width/2,y:r.y+r.height/2};};
 const mouseDrag=async(from,to,cancel=false)=>{const a=await center(from),b=await center(to);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y+8,{steps:12});await page.waitForTimeout(100);if(cancel)await page.keyboard.press('Escape');await page.mouse.up();};
 assert.equal(await handles.count(),4);
 assert(await d.locator('.fp-checklist-row189').first().evaluate(n=>n.children[1].matches('.fp-checklist-handle192')&&n.children[2].matches('.fp-checklist-danger189')));
 const assertAligned=async (group,size)=>{
   const geometry=await group.evaluate(n=>{
     const buttons=[...n.querySelectorAll(':scope > .fp-checklist-button189')];
     const handle=buttons.find(b=>b.matches('.fp-checklist-handle192'));
     const p=getComputedStyle(handle,'::before');
     return {buttons:buttons.map(b=>{const r=b.getBoundingClientRect();return {w:r.width,h:r.height,cy:r.y+r.height/2};}),icon:{position:p.position,top:p.top,right:p.right,bottom:p.bottom,left:p.left,mt:parseFloat(p.marginTop),mb:parseFloat(p.marginBottom),ml:parseFloat(p.marginLeft),mr:parseFloat(p.marginRight)}};
   });
   assert(geometry.buttons.length>=2);
   for(const b of geometry.buttons){assert(Math.abs(b.w-size)<0.5);assert(Math.abs(b.h-size)<0.5);assert(Math.abs(b.cy-geometry.buttons[0].cy)<0.5);}
   assert.equal(geometry.icon.position,'absolute');
   for(const edge of ['top','right','bottom','left'])assert.equal(geometry.icon[edge],'0px');
   assert(Math.abs(geometry.icon.mt-geometry.icon.mb)<0.5);
   assert(Math.abs(geometry.icon.ml-geometry.icon.mr)<0.5);
 };
 await assertAligned(d.locator('.fp-checklist-row189').first(),36);
 await mouseDrag(handles.first(),handles.last());
 assert.deepEqual(await draftOrder(),['B','C','D','A']);
 await mouseDrag(handles.first(),handles.last(),true);
 assert.deepEqual(await draftOrder(),['B','C','D','A']);
 await handles.last().focus();await page.keyboard.press('ArrowUp');
 assert.deepEqual(await draftOrder(),['B','C','A','D']);
 await d.getByRole('button',{name:'Свернуть создание списка'}).click();await page.locator('.fp-checklist-dock189').getByRole('button',{name:'Развернуть'}).click();
 assert.deepEqual(await draftOrder(),['B','C','A','D']);
 console.log('PASS draft mouse reorder, Escape rollback, keyboard and minimized draft');
 await d.getByRole('button',{name:'Отправить',exact:true}).click();await d.waitFor({state:'detached'});
 const row=page.locator('#messages .bubble-wrap[data-message-type="checklist"]').last();await row.locator('.fp-checklist-item189').first().waitFor();
 assert.equal(await row.locator('.fp-checklist-handle192').count(),0);
 await row.locator('.fp-checklist-edit-toggle189').evaluate(n=>n.click());
 const published=row.locator('.fp-checklist-handle192');
 await assertAligned(row.locator('.fp-checklist-tools189').first(),30);
 const controls=await row.locator('.fp-checklist-tools189').first().evaluate(n=>({order:[...n.children].map(b=>b.title),touch:getComputedStyle(n.children[1]).touchAction,deleteColor:getComputedStyle(n.children[2]).color,danger:getComputedStyle(n.children[2]).getPropertyValue('--fp-list-danger').trim(),bubbleTouch:getComputedStyle(n.closest('.fp-checklist-item189').querySelector('label')).touchAction}));
 assert.deepEqual(controls.order,['Редактировать','Перетащить пункт','Удалить']);assert.equal(controls.touch,'none');assert.equal(controls.bubbleTouch,'pan-y');console.log('PASS control order and scoped touch-action',JSON.stringify(controls));
 const order=()=>row.locator('.fp-checklist-item-text189>span').evaluateAll(nodes=>nodes.map(n=>n.textContent));
 assert.deepEqual(await order(),['B','C','A','D']);
 let moves=[];page.on('request',r=>{if(r.method()==='PATCH'&&r.url().includes('/checklist')){const body=r.postDataJSON();if(body.operation?.op==='move')moves.push(body.operation);}});
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 await page.evaluate(()=>{window.dragTrace=[];for(const type of ['pointerdown','gotpointercapture','lostpointercapture','pointercancel','pointerup','touchstart','touchcancel','touchend'])window.addEventListener(type,e=>dragTrace.push({type,target:e.target?.className,pointer:e.pointerId,x:e.clientX,y:e.clientY,button:e.button,drag:!!document.querySelector('.fp-checklist-dragging192'),session:FPGesture135.snapshot().pointer}),true);});
 async function touchDrag(from,to,cancel=false){
   await from.scrollIntoViewIfNeeded();
   const a=await center(from),b=await center(to);
   console.log('touch geometry',JSON.stringify({a,b,hit:await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.outerHTML.slice(0,260),a)}));
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a.x,y:a.y}]});
   for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x+(b.x-a.x)*i/12,y:a.y+(b.y-a.y+8)*i/12}]});await page.waitForTimeout(18);}
   await page.waitForTimeout(100);
   await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
 }
 await touchDrag(published.first(),published.last(),true);
 assert.deepEqual(await order(),['B','C','A','D']);assert.equal(moves.length,0);
 await touchDrag(published.first(),published.last());
 console.log('touch result',JSON.stringify({order:await order(),moves,trace:await page.evaluate(()=>dragTrace)}));
 await page.waitForFunction(()=>{const n=document.querySelector('#messages .fp-checklist189');return n&&!n.hasAttribute('aria-busy')&&[...n.querySelectorAll('.fp-checklist-item-text189>span')].map(x=>x.textContent).join(',')==='C,A,D,B';});
 assert.equal(moves.length,1);assert.equal(moves[0].beforeId,null);
 const id=await row.getAttribute('data-message-id');
 const persisted=await page.evaluate(async id=>{
 const r=await fetch('/api/rooms/'+state.roomId+'/messages/'+id+'/checklist?deviceId='+activeChatDeviceId);const data=await r.json();
 return Promise.all(data.checklist.items.map(i=>decryptRoomText(state.roomId,i)));
 },id);
 assert.deepEqual(persisted,['C','A','D','B']);
 await page.route('**/checklist',route=>route.request().method()==='PATCH'?route.fulfill({status:500,json:{ok:false,error:'test rollback'}}):route.continue());
 await mouseDrag(published.first(),published.last());
 await page.waitForFunction(()=>{const n=document.querySelector('#messages .fp-checklist189');return n&&!n.hasAttribute('aria-busy')&&[...n.querySelectorAll('.fp-checklist-item-text189>span')].map(x=>x.textContent).join(',')==='C,A,D,B';});
 assert.equal(moves.length,2);
 await page.unroute('**/checklist');
 await row.locator('.fp-checklist-edit-toggle189').evaluate(n=>n.click());
 assert.equal(await row.locator('.fp-checklist-handle192').count(),0);assert.deepEqual(errors,[]);
 console.log('PASS published real touch reorder, cancellation, single PATCH, persistence, failed-move rollback and read mode');
}).catch(e=>{console.error(e);process.exitCode=1;});
