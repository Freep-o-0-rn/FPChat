'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const wizard=require('./account-registration-steps.cjs');
const sec210=require('./security210-steps.cjs');
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
const api=(p,name,body={})=>p.evaluate(({name,body})=>FPAccount200.api(name,body),{name,body});
const password='test password 218 browser',pin='5742';
run(async({newClient,origin,errors})=>{
 const p=await newClient();p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());await p.setViewportSize({width:320,height:760});
 await p.goto(origin+'/account?mode=register');await wizard.fill(p,'Тест','test218browser',password,'Какая фраза?','ответ 218');await wizard.submit(p);
 await p.waitForURL(origin+'/');await p.waitForFunction(()=>window.FPDevices218);
 await p.evaluate(()=>{window.marker218='same-document';setView('settings');});
 await p.locator('[data-open=devices200]').click();await click(p,'Подробнее');
 await p.locator('.fp-settings131[data-page=devices218-detail]').waitFor();
 const name=p.locator('.fp-devices200 label input');await name.fill('Мой телефон');await click(p,'Сохранить название');
 await p.getByText('Мой телефон',{exact:true}).waitFor();await p.locator('.fp-settings131-back').click();await p.locator('[data-page=devices200]').waitFor();
 await p.locator('.fp-devices200 select').selectOption('30');await click(p,'Применить');await p.locator('dialog.fp-device218-dialog input').fill(password);await click(p,'Подтвердить паролем');
 await p.waitForFunction(()=>!document.querySelector('dialog.fp-device218-dialog')&&document.querySelector('.fp-devices200 select')?.value==='30');
 assert.equal((await api(p,'me')).idleDays218,30);assert.equal(await p.evaluate(()=>window.marker218),'same-document');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 console.log('PASS 218 devices UI detail, rename, password proof, shared idle policy, navigation without reload, 320px');
 await p.goto(origin+'/account?mode=security');await sec210.setup(p,password,pin);
 await p.goto(origin+'/');await p.waitForFunction(()=>window.FPDevices218);
 const room=await p.evaluate(async()=>{
  const deviceId=getOrCreateDeviceId(),secret='push218-locked',recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
  const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
  if(!r.ok)throw Error('fixture');const data=await r.json();STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId});upsertChat(data.publicId,{});return {id:data.publicId,deviceId};
 });
 await p.evaluate(()=>sessionStorage.removeItem('fpchat:unlocked204'));
 await p.goto(origin+'/chat/'+room.id+'?push=1#fpPushRecipient='+encodeURIComponent(room.deviceId));
 await p.waitForURL(/account\?mode=unlock/);await p.locator('#pin204').waitFor();
 // Click while locked must be accepted but cannot expose any chat UI.
 const accepted=await p.evaluate(async room=>{
   const ch=new MessageChannel();const reply=new Promise(ok=>ch.port1.onmessage=e=>ok(e.data));
   navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'open-chat',roomId:room.id,recipient218:room.deviceId},ports:[ch.port2]}));return reply;
 },room);
 assert.equal(accepted.accepted,true);assert.equal(await p.locator('#messages').count(),0);
 for(const digit of pin)await p.locator('[data-pin-digit="'+digit+'"]').click();
 await p.waitForFunction(id=>typeof chatViewReadyRoomId!=='undefined'&&chatViewReadyRoomId===id,room.id);
 await p.waitForFunction(()=>!FPAccount200.readPush218());
 assert.deepEqual(errors,[]);
 console.log('PASS 218 cold push and warm notification while PIN screen locked; authorized chat opens after unlock');
}).catch(e=>{console.error(e);process.exitCode=1;});
