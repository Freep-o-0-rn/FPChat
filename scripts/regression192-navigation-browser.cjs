'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
run(async({newClient,errors})=>{
 const page=await newClient();
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>window.FPBack192&&window.FPReactionPicker188&&window.FPReactionDetails188&&window.FPUsernameSearch143&&window.FPChecklist189);
 await page.evaluate(async()=>{
  const deviceId=getOrCreateDeviceId(),secret='navigation192-fixture',recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
  const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
  if(!r.ok)throw Error('room '+r.status);
  const room=await r.json();STORAGE.set(STORAGE.roomState(room.publicId),{deviceId,secret});upsertChat(room.publicId,{});
  await openChat(room.publicId);
  window.fixture192={room:room.publicId,deviceId,nav:performance.timeOrigin};
  window.touch192=(node,type,x,y,count=1)=>{
   const touch={identifier:192,target:node,clientX:x,clientY:y},event=new Event(type,{bubbles:true,cancelable:true});
   Object.defineProperties(event,{touches:{value:type==='touchend'||type==='touchcancel'?[]:Array.from({length:count},()=>touch)},changedTouches:{value:[touch]}});
   node.dispatchEvent(event);return event.defaultPrevented;
  };
 });
 await page.locator('#msgInput').fill('navigation192 real message');
 await page.locator('#sendBtn').click();
 const row=page.locator('#messages .bubble-wrap.msg').filter({hasText:'navigation192 real message'}).last();
 await row.waitFor();
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('#messages .bubble-wrap.msg')).some(r=>r.textContent.includes('navigation192 real message')&&/^\d+$/.test(r.dataset.messageId)));
 const id=Number(await row.getAttribute('data-message-id'));
 const context='.message-context-root';
 const openContext=async()=>{
  await row.locator('.bubble').first().dispatchEvent('contextmenu');
  await page.locator(context).waitFor();
  await page.locator('.fp-reaction-picker-toggle188').waitFor();
 };
 const route=async(expected)=>{await page.waitForFunction(id=>FPBack192.current()===id,expected);};
 const snap=()=>page.evaluate(()=>({room:state.roomId,nav:performance.timeOrigin,box:window.savedBox192===document.getElementById('messages'),top:document.getElementById('messages')?.scrollTop}));
 const save=()=>page.evaluate(()=>{window.savedBox192=document.getElementById('messages');return {room:state.roomId,nav:performance.timeOrigin,box:true,top:savedBox192.scrollTop};});
 const verify=async before=>{const after=await snap();assert(after.box&&after.room===before.room&&after.nav===before.nav,JSON.stringify({before,after}));assert(Math.abs(after.top-before.top)<=2,JSON.stringify({before,after}));};
 const gesture=async(selector,dx=120,dy=2,end='touchend')=>page.evaluate(({selector,dx,dy,end})=>{
   const el=document.querySelector(selector);if(!el)throw Error('missing '+selector);
   const start=touch192(el,'touchstart',12,400),move=touch192(el,'touchmove',12+dx,400+dy);
   const animated=[...document.querySelectorAll('*')].some(n=>n.style.translate&&n.style.translate!=='none'&&n.style.translate!=='0px 0');
   return {start,move,end:touch192(el,end,12+dx,400+dy),animated};
 },{selector,dx,dy,end});
 async function back(id,selector,after=null,{system=process.env.FP192_BACK_MODE==='system',visual=true}={}){
  await route(id);const before=await save();
  if(system)await page.evaluate(()=>history.back());
  else{const result=await gesture(selector);assert(result.start&&result.move&&result.end,JSON.stringify({id,result}));if(visual)assert(result.animated,id+' missing drag animation');}
  await route(after);await verify(before);console.log('PASS 192 '+id+' -> '+(after||'chat/list')+(system?' (system Back)':' (edge swipe)'));
 }
 await openContext();
 await route('message-context');
 const short=await gesture(context,25);assert(short.start&&short.move&&short.end);
 await page.waitForTimeout(240);await route('message-context');
 assert.equal(await page.locator(context).evaluate(n=>n.style.translate),'','short swipe failed to reset');
 await gesture(context,120,2,'touchcancel');await page.waitForTimeout(240);await route('message-context');
 assert.equal(await page.locator(context).evaluate(n=>n.style.translate),'','cancelled swipe failed to reset');
 const vertical=await page.evaluate(()=>{const el=document.querySelector('.message-context-scroll');return [touch192(el,'touchstart',180,500),touch192(el,'touchmove',183,420),touch192(el,'touchend',183,420)];});assert.deepEqual(vertical,[false,false,false]);
 console.log('PASS 192 short/cancelled gestures and normal non-edge scrolling');
 await back('message-context',context);
 await openContext();
 await page.locator('.fp-reaction-picker-toggle188').click();await route('reaction-picker');
 await back('reaction-picker','.fp-reaction-picker188','message-context');
 assert.equal(await page.locator(context).count(),1);
 await back('message-context',context,null,{system:true});
 // Real reaction, real details API and rendered details sheet.
 await openContext();await page.locator('.fp-reaction-quick-button188[data-reaction-id="heart"]').click();
 await page.waitForSelector(context,{state:'detached'});
 await row.locator('.fp-reaction-pill188[data-reaction-id="heart"]').waitFor();
 await page.evaluate(id=>FPReactionDetails188.open({roomId:state.roomId,messageId:id,reactionId:'all'}),id);
 await page.locator('.fp-reaction-details188-overlay').waitFor();
 await back('reaction-details','.fp-reaction-details188-overlay');
 // Selection uses real context action, then bulk confirmation returns to selection.
 await openContext();await page.locator('[data-fp-message-action="select"]').click();
 await route('selection');
 await page.locator('.message-selection-delete').click();
 await back('selection-delete','.message-selection-delete-overlay','selection');
 await back('selection','.chat-view');
 // Actual preview creation uses existing encrypted media/thumbnail worker.
 await page.evaluate(async()=>{
  const canvas=document.createElement('canvas');canvas.width=40;canvas.height=40;
  canvas.getContext('2d').fillRect(0,0,40,40);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  await openMediaPreviewFromFiles([new File([blob],'test192.png',{type:'image/png'})]);
 });
 await page.locator('.media-preview-overlay').waitFor();
 await back('media-preview','.media-preview-overlay');
 assert.equal(await page.evaluate(()=>mediaPreviewState===null),true);
 await page.locator('#fp-media212-dock').getByText('Черновик медиа').waitFor();
 await page.locator('#fp-media212-dock').getByRole('button',{name:'Развернуть',exact:true}).click();
 await page.locator('.media-preview-overlay').waitFor();
 await page.locator('.media-preview-header .media-preview-remove').click();
 await page.locator('#fp-media212-dock').waitFor({state:'detached'});
 // Attachment and draft creation use the actual dialog owner.
 const attach=async()=>{await page.locator('.composer-attach').click();await page.locator('dialog.fp-checklist-dialog189[open]').waitFor();};
 await attach();await back('checklist','dialog.fp-checklist-dialog189');
 await attach();await page.getByRole('button',{name:'Список',exact:true}).click();
 const d=page.locator('dialog.fp-checklist-dialog189[open]');
 await d.getByRole('textbox',{name:'Название списка',exact:true}).fill('Draft retained 192');
 await d.getByRole('textbox',{name:'Пункт списка'}).first().fill('Keep this item');
 await back('checklist','dialog.fp-checklist-dialog189');
 await page.locator('.fp-checklist-dock189').waitFor();
 await page.locator('.fp-checklist-dock189').getByRole('button',{name:'Развернуть',exact:true}).click();
 await d.waitFor();assert.equal(await d.getByRole('textbox',{name:'Название списка',exact:true}).inputValue(),'Draft retained 192');
 assert.equal(await d.getByRole('textbox',{name:'Пункт списка'}).first().inputValue(),'Keep this item');
 await back('checklist','dialog.fp-checklist-dialog189',null,{system:true});
 console.log('PASS 192 checklist draft preserved across swipe and system Back');
 // Actual published checklist and edit dialog.
 const checkId=await page.evaluate(async()=>{
  const deviceId=activeChatDeviceId,items=[{id:'nav-item',...await encryptText('Existing item')}];
  const r=await fetch('/api/rooms/'+state.roomId+'/checklists',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,clientMessageId:'audit-checklist-192',title:await encryptText('Existing checklist'),mode:'public',items})});
  if(!r.ok)throw Error('checklist create '+r.status+' '+await r.text());
  const data=await r.json();await processStableIncomingMessage(state.roomId,data.message,deviceId);return data.message.id;
 });
 const checkRow=page.locator('#messages .bubble-wrap.msg[data-message-id="'+checkId+'"]');
 await checkRow.locator('.fp-checklist-item189').first().waitFor();
 await checkRow.locator('.fp-checklist-edit-toggle189').evaluate(n=>n.click());
 await checkRow.locator('button[title="Редактировать"]').first().evaluate(n=>n.click());
 await d.waitFor();await d.locator('input[placeholder="Текст пункта"]').fill('Unsaved change');
 await back('checklist','dialog.fp-checklist-dialog189');
 assert.match(await checkRow.innerText(),/Existing item/);assert(!((await checkRow.innerText()).includes('Unsaved change')));
 // Profile through its real UI owner, with a synthetic profile DTO (no external user).
 await page.evaluate(()=>{if(!FPUsernameSearch143.openProfile({username:'navtest192',displayName:'Navigation Test',isSelf:false}))throw Error('profile fixture rejected');});
 await page.locator('.fp-profile144-overlay').waitFor();
 await back('profile','.fp-profile144-overlay');
 await openContext();await page.locator('[data-fp-message-action="delete"]').click();await back('delete','.message-delete-overlay');assert.equal(await row.count(),1);
 await openContext();await page.locator('.fp-message-pin-action').click();await back('pin-choice','.message-pin-overlay');assert.equal(await row.count(),1);
 assert.deepEqual(errors,[]);console.log('PASS 192 all 11 reported surfaces, nested delete and system Back; no page errors');
}).catch(e=>{console.error(e);process.exitCode=1;});
