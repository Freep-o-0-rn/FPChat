'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const wizard=require('./account-registration-steps.cjs');
const password='test password 209',pin='5742';
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPMediaSend170&&window.__fpSettings131Installed&&!document.getElementById('bootHold152'));
const api=(p,name,body={})=>p.evaluate(({name,body})=>FPAccount200.api(name,body),{name,body});
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
run(async({newClient,origin,errors})=>{
 const p=await newClient(page=>page.setViewportSize({width:390,height:844}));
 await p.goto(origin+'/account?mode=register');
 await wizard.fill(p,'Проверка','idle209',password,'Какая фраза?','ответ 209');
 await wizard.submit(p);await p.waitForURL(origin+'/');await ready(p);
 const initial=await api(p,'me');assert.equal(initial.security204.timeout,0);
 const nav=await p.evaluate(()=>performance.timeOrigin);
 const same=async()=>assert.equal(await p.evaluate(()=>performance.timeOrigin),nav);
 const main='.fp-settings131[data-page=main]',profile='.fp-settings131[data-page=profile]',security='.fp-settings131[data-page=security204]';
 const settings=async()=>{await p.evaluate(()=>setView('settings'));await p.locator(main).waitFor();};
 const enter=async(page,parent=main)=>{await p.locator(parent+' [data-open="'+page+'"]').click();};
 const header=()=>p.locator('.fp-settings131-header h2');
 const swipe=async(selector='.fp-settings131-body',dx=140,end='touchend')=>p.evaluate(({selector,dx,end})=>{
   const n=document.querySelector(selector);if(!n)throw Error('missing '+selector);
   const evt=(type,x,y)=>{const t={identifier:209,target:n,clientX:x,clientY:y},e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperties(e,{touches:{value:/end|cancel/.test(type)?[]:[t]},changedTouches:{value:[t]}});n.dispatchEvent(e);return e.defaultPrevented;};
   const start=evt('touchstart',12,300),move=evt('touchmove',12+dx,302);
   const animated=!!n.closest('.fp-settings131')?.style.transform||!!n.style.transform;
   return {start,move,animated,end:evt(end,12+dx,302)};
 },{selector,dx,end});
 const waitTitle=title=>p.waitForFunction(title=>document.querySelector('.fp-settings131-header h2')?.textContent===title,title);
 await settings();await enter('security204');await p.locator(security).waitFor();await click(p,'Настроить PIN-код');
 await waitTitle('PIN-код');
 await swipe('.fp-account209');await p.evaluate(()=>document.querySelector('.fp-settings131-back').click());
 await p.getByRole('button',{name:'Настроить PIN-код',exact:true}).waitFor();await p.waitForTimeout(350);
 await waitTitle('Безопасность');assert.equal(await p.locator(security).count(),1);
 await click(p,'Настроить PIN-код');await waitTitle('PIN-код');
 const short=await swipe('.fp-account209',35);assert(short.move&&short.animated);await p.waitForTimeout(250);await waitTitle('PIN-код');
 const cancel=await swipe('.fp-account209',140,'touchcancel');assert(cancel.animated);await p.waitForTimeout(250);await waitTitle('PIN-код');
 const full=await swipe('.fp-account209');assert(full.move&&full.animated&&full.end);await click(p,'Настроить PIN-код');await waitTitle('PIN-код');
 await p.fill('#password',password);await p.fill('#nextPin204',pin);await p.fill('#repeatPin204',pin);await click(p,'Сохранить');
 await p.getByText('Настроен',{exact:true}).waitFor();assert.equal(await p.getByLabel('Автоблокировка').inputValue(),'0');await same();
 await p.locator('.fp-settings131-back').click();await p.locator(main).waitFor();await same();
 await enter('profile');await enter('security',profile);await p.getByText('Настроен',{exact:true}).waitFor();
 await p.evaluate(()=>history.back());await p.locator(profile).waitFor();await same();
 await enter('avatar',profile);await p.locator('#avatar').waitFor();await swipe('.fp-account209');await p.locator(profile).waitFor();await same();
 await enter('manage',profile);await p.getByText('ID аккаунта',{exact:true}).waitFor();await p.locator('.fp-settings131-back').click();await p.locator(profile).waitFor();await same();
 await p.locator('.fp-settings131-back').click();await p.locator(main).waitFor();
 await enter('devices200');await click(p,'Подключить новое устройство');await p.locator('#qrFile204').waitFor();await swipe('.fp-account209');await waitTitle('Устройства');await same();
 await p.locator('.fp-settings131-back').click();await p.locator('.fp-settings131[data-page=devices200]').waitFor();await same();
 console.log('PASS 209 signed settings: security nested swipe/cancel, PIN setup, profile, avatar, manage, QR device entry, button and system Back in same document');
 for(const view of ['contacts','create','join','restore']){
   await p.evaluate(v=>setView(v),view);
   const result=await swipe('#contentPane > :first-child');assert(result.move&&result.animated&&result.end,JSON.stringify({view,result}));
   await p.waitForFunction(()=>state.view==='chats'&&!state.roomId);await same();
   await p.evaluate(v=>setView(v),view);await p.locator('#backBtn').click();await p.waitForFunction(()=>state.view==='chats');await same();
   await p.evaluate(v=>setView(v),view);await p.evaluate(()=>history.back());await p.waitForFunction(()=>state.view==='chats');await same();
 }
 console.log('PASS 209 contacts/create/join/restore button, system Back and edge-back return to chats without reload');
 // Real settings save and real clock-driven timers. FastForward advances the
 // browser clock only, leaving the server and all account proofs intact.
 await p.clock.install({time:new Date()});
 await settings();await enter('security204');await p.getByLabel('Автоблокировка').selectOption('60');await click(p,'Сохранить время');
 await p.fill('#currentPin204',pin);await click(p,'Сохранить');await p.getByText('Настройки сохранены',{exact:true}).waitFor();
 assert.equal((await api(p,'me')).security204.timeout,60);
 assert.equal((await api(p,'me')).security204.appLock,true);
 await p.locator('.fp-settings131-back').click();await p.locator(main).waitFor();await p.locator('.fp-settings131-back').click();await p.waitForFunction(()=>state.view==='chats');
 const room=await p.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret='idle209-fixture',recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
   if(!res.ok)throw Error('room '+res.status);
   const data=await res.json();STORAGE.set(STORAGE.roomState(data.publicId),{deviceId,secret});upsertChat(data.publicId,{});renderChats();return data.publicId;
 });
 await p.locator('#chatRows .chat-row').first().click();await p.waitForFunction(id=>state.roomId===id&&document.querySelector('#msgInput'),room);
 await p.fill('#msgInput','черновик 209');await p.clock.fastForward(40000);
 assert.equal(await p.evaluate(()=>state.roomId),room);
 await p.locator('#msgInput').click();const last=await p.evaluate(()=>sessionStorage.getItem('fpchat:last-activity209'));
 await p.clock.fastForward(40000);assert.equal(await p.evaluate(()=>state.roomId),room);
 await p.evaluate(()=>document.dispatchEvent(new Event('input',{bubbles:true})));
 assert.equal(await p.evaluate(()=>sessionStorage.getItem('fpchat:last-activity209')),last);
 await p.clock.fastForward(21000);await p.waitForURL(/account\?mode=unlock/);await p.locator('#pin204').waitFor();
 assert.equal(await p.evaluate(()=>sessionStorage.getItem('fpchat:unlocked204')),null);
 for(const digit of pin)await p.locator('[data-pin-digit="'+digit+'"]').click();
 await p.waitForURL(origin+'/chat/'+room);await ready(p);await p.waitForFunction(id=>state.roomId===id&&document.querySelector('#msgInput'),room);
 assert.equal(await p.inputValue('#msgInput'),'черновик 209');
 console.log('PASS 209 one minute foreground inactivity locks, real interaction resets deadline, programmatic input does not, authenticated unlock restores chat and draft');
 // Simulate time elapsing while the browser suspends all JavaScript timers:
 // setSystemTime changes the wall clock without firing scheduled callbacks.
 const activity=Number(await p.evaluate(()=>sessionStorage.getItem('fpchat:last-activity209')));
 await p.clock.setSystemTime(activity+61000);
 await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await p.waitForURL(/account\?mode=unlock/);await p.locator('#pin204').waitFor();
 for(const digit of pin)await p.locator('[data-pin-digit="'+digit+'"]').click();
 await p.waitForURL(origin+'/chat/'+room);await ready(p);
 console.log('PASS 209 elapsed wall clock is checked on visibility resume even without timer callbacks');
 await p.evaluate(()=>showChatsList());await settings();await enter('security204');await p.getByLabel('Автоблокировка').selectOption('0');await click(p,'Сохранить время');
 await p.fill('#currentPin204',pin);await click(p,'Сохранить');await p.getByText('Настройки сохранены',{exact:true}).waitFor();
 const unlimited=(await api(p,'me')).security204;assert.equal(unlimited.timeout,0);assert.equal(unlimited.appLock,true);
 await p.clock.fastForward(180000);assert.equal(await p.locator(security).count(),1);
 console.log('PASS 209 unlimited persisted as 0, no automatic locking');
 await p.goto(origin+'/account?mode=security');
 await click(p,'Изменить PIN-код');await p.getByText('Подтвердите изменение',{exact:true}).or(p.locator('#title').filter({hasText:'PIN-код'})).first().waitFor();
 const standalone=await p.evaluate(()=>performance.timeOrigin);
 await swipe('#content');await p.locator('#title').filter({hasText:'Безопасность'}).waitFor();
 assert.equal(await p.evaluate(()=>performance.timeOrigin),standalone);
 // Backup is a deliberate exclusive document; even there Back targets the
 // previous settings menu, not a random home screen.
 await p.goto(origin+'/?settings=main');await ready(p);await p.locator(main).waitFor();
 await enter('profile-backup');await p.waitForURL(origin+'/profile-transfer?from=settings');
 await p.locator('#backupControls').waitFor();assert.equal(await p.locator('#backupBack').getAttribute('href'),'/?settings=main');
 await swipe('.fp-migration-card195');await p.waitForURL(url=>url.pathname==='/'&&!url.searchParams.has('from'));await ready(p);await p.locator(main).waitFor();
 console.log('PASS 209 standalone nested security swipe and exclusive backup returns to correct settings parent');
 assert.deepEqual(errors,[]);
},{hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
