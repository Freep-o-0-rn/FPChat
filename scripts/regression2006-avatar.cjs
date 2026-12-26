'use strict';
/* Build 200.6: единая система аватарок — переключатели видимости фотографии,
   кэш с дедупликацией, живая синхронизация, взаимоисключение, конфликты
   revision, блокировки и права доступа. */
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const Database=require('better-sqlite3');
const path=require('node:path');
const engine=process.env.FPCHAT_ACCOUNT_ENGINE||'chromium';
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPUsernameSearch143&&window.FPChatAvatars206&&!document.getElementById('bootHold152'));
const radio=p=>p.evaluate(()=>[...document.querySelectorAll('input[name="fpPrivacyPhotoScope206"]')].filter(r=>r.checked).map(r=>r.value));
const clickRadio=p=>value=>p.evaluate(v=>document.getElementById('fpPrivacyPhotoScope206-'+v).click(),value);
const openPrivacy=async p=>{
  await p.evaluate(()=>setView('settings'));
  await p.waitForSelector('[data-open="privacy"]');
  await p.click('[data-open="privacy"]');
  await p.waitForSelector('#fpPrivacyPhotoScope206-none');
  await p.waitForFunction(()=>[...document.querySelectorAll('input[name="fpPrivacyPhotoScope206"]')].every(r=>!r.disabled),null,{timeout:16000});
};
const setScope=async(p,value)=>{
  const saved=p.waitForResponse(r=>{try{return r.url().includes('card-settings')&&JSON.parse(r.request().postData()||'{}').save===true;}catch{return false;}},{timeout:16000});
  await clickRadio(p)(value);
  await (await saved).finished();
  await p.waitForFunction(v=>document.getElementById('fpPrivacyPhotoScope206-'+v).checked,value,{timeout:16000});
};
const canvasAvatar=()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#435bc1';ctx.fillRect(0,0,64,64);
  ctx.font='bold 21px sans-serif';ctx.fillStyle='#fff';ctx.fillText('АН',15,40);
  return canvas.toDataURL('image/jpeg');
};

run(async({newClient,origin,errors,temp})=>{
  const db=new Database(path.join(temp,'test.sqlite'));
  const client=width=>newClient(async p=>{
    p.setDefaultTimeout(16000);await p.setViewportSize({width,height:750});
    p.on('pageerror',e=>console.error('Browser error on',width,new URL(p.url()).pathname,e.name));
  });
  const register=async(p,name,login)=>{
    await p.waitForLoadState('networkidle');
    await p.goto(origin+'/account?mode=register');
    // Новый гость сразу получает форму; гость с данными — экран переноса.
    const transfer=p.getByRole('button',{name:'Перенести данные',exact:true});
    if(await transfer.count())await transfer.first().click();
    await p.fill('#name',name);await p.fill('#login',login);
    await p.fill('#newPassword','demo456');await p.fill('#repeat','demo456');
    await p.fill('#question','Какая была первая игра?');await p.fill('#answer','отдельная тестовая фраза');
    await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});await ready(p);
  };
  const cardOf=async(p,username)=>p.evaluate(async u=>{
    const c=await FPAccount200.api('card',{username:u});
    return {photo:Boolean(c.photo),bio:Boolean(c.bio)};
  },username);
  const scopeInDb=login=>db.prepare("SELECT photo_scope FROM profile_cards206 WHERE account=(SELECT id FROM accounts200 WHERE login=?)").get(login)?.photo_scope;

  try{
   const a=await client(360),b=await client(390),outsider=await client(320);
   await Promise.all([ready(a),ready(b),ready(outsider)]);
   await register(a,'Анна','anna_av');
   await register(b,'Иван','ivan_av');

   // Общий открытый чат между зарегистрированными аккаунтами.
   const {room,invite}=await a.evaluate(async()=>{
     const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID();
     const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
     const res=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({deviceId,roomSecret:secret,displayName:'Анна',...recovery})});
     const {publicId:room,inviteLink:invite}=await res.json();
     const key=STORAGE.roomState(room);
     STORAGE.set(key,{secret,deviceId});upsertChat(room,{});
     return {room,invite};
   });
   await b.evaluate(async({invite,room})=>{
     const deviceId=getOrCreateDeviceId();
     const res=await fetch('/api/invites/'+invite.split('/i/')[1]+'/join',{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({deviceId,displayName:'Иван'})});
     const data=await res.json();
     if(data.ok===false)throw new Error('join failed: '+(data.code||''));
     const key=STORAGE.roomState(room);
     STORAGE.set(key,{secret:data.roomSecret,deviceId});upsertChat(room,{});
   },{invite,room});
   await a.evaluate(()=>window.dispatchEvent(new Event('fpchat:account-change')));
   await b.evaluate(()=>window.dispatchEvent(new Event('fpchat:account-change')));
   // WS-соединение устанавливается при работе с чатами; в тесте подключаем его
   // явно, как это происходит в реальном использовании.
   await a.evaluate(()=>ensureWsConnected(getOrCreateDeviceId()));
   await b.evaluate(()=>ensureWsConnected(getOrCreateDeviceId()));
   await b.evaluate(()=>window.sendClientState&&window.sendClientState());

   // Локальная фотография владельца.
   const photo=await a.evaluate(canvasAvatar);
   await a.evaluate(p=>localStorage.setItem(FPAccount200.AVATAR,p),photo);

   // 1. По умолчанию видимость «Никто»; ровно один переключатель активен.
   await openPrivacy(a);
   assert.deepEqual(await radio(a),['none']);

   // 2. «Все» — авто-сохранение; сервер хранит одно значение.
   await setScope(a,'all');
   assert.equal(scopeInDb('anna_av'),'all');
   assert.deepEqual(await radio(a),['all']);
   assert.deepEqual(await cardOf(b,'anna_av'),{photo:true,bio:false});
   assert.deepEqual(await cardOf(outsider,'anna_av'),{photo:true,bio:false});
   console.log('PASS scope all: photo visible to peer and outsider, one toggle active');

   // 3. Открытая карточка собеседника и дедупликация кэша.
   await b.fill('#chatSearch','@anna_av');
   await b.waitForSelector('.fp-username-search143-card');
   await b.click('.fp-username-search143-card');
   await b.waitForSelector('.fp-profile144-sheet .fp-profile144-avatar img');
   let cardRequests=0;
   const counter=r=>{if(r.url().includes('/api/accounts200/card'))cardRequests++;};
   b.on('request',counter);
   const dedup=await b.evaluate(async()=>{
     FPChatAvatars206.clear();
     await Promise.all([1,2,3,4,5].map(()=>FPChatAvatars206.getCard('anna_av')));
     const entry=FPChatAvatars206.peek('anna_av');
     return entry?entry.photo.length:0;
   });
   b.off('request',counter);
   assert.equal(cardRequests,1);
   assert(dedup>0);
   console.log('PASS unified cache: five concurrent lookups produce one request');

   // 4. «Никто» — фото исчезает в открытой карточке и в кэше без перезагрузки.
   await setScope(a,'none');
   assert.equal(scopeInDb('anna_av'),'none');
   await b.waitForFunction(()=>!document.querySelector('.fp-profile144-sheet .fp-profile144-avatar img'),null,{timeout:16000});
   assert.deepEqual(await cardOf(b,'anna_av'),{photo:false,bio:false});
   assert.deepEqual(await radio(a),['none']);
   assert.equal(await b.evaluate(()=>{const e=FPChatAvatars206.peek('anna_av');return e?e.photo.length:0;}),0);
   console.log('PASS scope none: open sheet and cache fall back to initials without reload');

   // 5. «Собеседники» — видно собеседнику с общим чатом, не видно постороннему.
   await setScope(a,'peers');
   assert.equal(scopeInDb('anna_av'),'peers');
   assert.deepEqual(await cardOf(b,'anna_av'),{photo:true,bio:false});
   assert.deepEqual(await cardOf(outsider,'anna_av'),{photo:false,bio:false});
   console.log('PASS scope peers: only room peers receive the photo');

   // 6. Блокировка скрывает фотографию; разблокировка возвращает доступ.
   await b.evaluate(async()=>{
     await fetch('/api/user-blocks',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({deviceId:getOrCreateDeviceId(),targetUsername:'anna_av'})});
   });
   assert.deepEqual(await cardOf(b,'anna_av'),{photo:false,bio:false});
   await new Promise(resolve=>setTimeout(resolve,1300));
   await b.evaluate(async()=>{
     const list=await (await fetch('/api/chat-requests/blocks?'+new URLSearchParams({deviceId:getOrCreateDeviceId()}))).json();
     const block=list.blocks&&list.blocks[0];
     if(!block)throw new Error('block list empty');
     await fetch('/api/chat-requests/blocks/'+encodeURIComponent(block.blockId),{method:'DELETE',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({deviceId:getOrCreateDeviceId()})});
   });
   // Явная актуализация статуса комнаты — так делает интерфейс приложения.
   await b.evaluate(r=>window.FPRoomBlocks165.status(r,true),room);
   assert.deepEqual(await cardOf(b,'anna_av'),{photo:true,bio:false});
   console.log('PASS block hides the photo server-side; unblock restores it');

   // 7. Взаимоисключающие переключатели: быстрый SERIES переключений даёт
   //    согласованное финальное состояние; отключить все невозможно.
   await b.evaluate(()=>window.FPUsernameSearch143.closeProfile());
   let saves=0,confirmed=0;
   const countSaved=async r=>{try{const body=JSON.parse(r.request().postData()||'{}');if(body.save===true&&r.url().includes('card-settings')&&r.ok()){await r.finished();confirmed++;}}catch{}};
   a.on('response',countSaved);
   const countSave=r=>{try{const body=JSON.parse(r.postData()||'{}');if(body.save===true&&r.url().includes('card-settings'))saves++;}catch{}};
   a.on('request',countSave);
   for(const value of ['all','peers','none','all'])await clickRadio(a)(value);
   const deadline=Date.now()+16000;
   while(confirmed<4&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,50));
   a.off('request',countSave);a.off('response',countSaved);
   assert.equal(saves,4);assert.equal(confirmed,4);
   await a.waitForFunction(()=>document.getElementById('fpPrivacyPhotoScope206-all')?.checked);
   assert.deepEqual(await radio(a),['all']);
   assert.equal(scopeInDb('anna_av'),'all');
   console.log('PASS toggles stay mutually exclusive under rapid switching');

   // 8. Конфликт revision: устаревшая ревизия отклоняется сервером.
   const stale=await a.evaluate(async()=>(await FPAccount200.api('card-settings')).card.revision);
   await a.evaluate(async()=>{
     const {card}=await FPAccount200.api('card-settings');
     await FPAccount200.api('card-settings',{save:true,revision:card.revision,bio:'',bioScope:'none',photoScope:'none',photo:''});
   });
   const conflict=await a.evaluate(async revision=>{
     try{await FPAccount200.api('card-settings',{save:true,revision,bio:'',bioScope:'none',photoScope:'all',photo:''});return 'ACCEPTED';}
     catch(e){return e.message;}
   },stale);
   assert.equal(conflict,'CARD_CHANGED');
   console.log('PASS stale revision is rejected with CARD_CHANGED');

   // 9. Без фотографии режим «Все» недоступен: переключатель откатывается
   //    к последнему подтверждённому значению.
   await a.evaluate(()=>localStorage.removeItem(FPAccount200.AVATAR));
   await openPrivacy(a);
   const before=await radio(a);
   assert.equal(before.length,1);
   if(before[0]!=='none')await setScope(a,'none');
   assert.deepEqual(await radio(a),['none']);
   await clickRadio(a)('all');
   await a.waitForFunction(()=>document.getElementById('fpPrivacyStatus155')?.textContent.includes('фотографию'),null,{timeout:16000});
   assert.deepEqual(await radio(a),['none']);
   assert.equal(scopeInDb('anna_av'),'none');
   await a.evaluate(p=>localStorage.setItem(FPAccount200.AVATAR,p),photo);
   console.log('PASS scope change without a photo reverts to the confirmed value');

   // 10. Сохранение настроек после перезапуска приложения.
   await setScope(a,'all');
   await a.reload();await ready(a);
   await openPrivacy(a);
   assert.deepEqual(await radio(a),['all']);
   assert.deepEqual(await cardOf(b,'anna_av'),{photo:true,bio:false});
   console.log('PASS visibility survives an application restart');

   // 11. Реакции: серверная ветка деталей отдаёт avatarUrl по правам доступа.
   await b.evaluate(r=>openChat(r),room);
   await b.waitForSelector('#msgInput');
   // Актуальный статус блокировок перед отправкой (как в интерактивном потоке).
   await b.evaluate(r=>window.FPRoomBlocks165.status(r,true),room);
   await new Promise(resolve=>setTimeout(resolve,300));
   await b.fill('#msgInput','реакция аватарок');
   await b.evaluate(()=>document.getElementById('sendForm').requestSubmit());
   await b.waitForFunction(()=>document.querySelector('#messages .msg')?.textContent.includes('реакция аватарок')||[...document.querySelectorAll('#messages .msg')].some(n=>n.textContent.includes('реакция аватарок')),null,{timeout:16000});
   const mid=await b.evaluate(r=>{
     const row=[...document.querySelectorAll('.bubble-wrap.msg,.msg')].reverse().find(n=>n.textContent.includes('реакция аватарок'));
     return row?Number(row.dataset.messageId||row.dataset.id||0):0;
   },room);
   assert(mid>0);
   const aDevice=await a.evaluate(()=>getOrCreateDeviceId());
   const reacted=await a.evaluate(async({rid,id,dev})=>(await fetch('/api/rooms/'+rid+'/messages/'+id+'/reactions/heart',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId:dev})})).ok,{rid:room,id:mid,dev:aDevice});
   assert(reacted);
   const bDevice=await b.evaluate(()=>getOrCreateDeviceId());
   const details=await b.evaluate(async({rid,id,dev})=>{
     const r=await fetch('/api/rooms/'+rid+'/messages/'+id+'/reactions/details?'+new URLSearchParams({deviceId:dev,reactionId:'heart'}));
     return r.json();
   },{rid:room,id:mid,dev:bDevice});
   assert(details.ok);
   const rows=Array.isArray(details.rows)?details.rows:[];
   const annaRow=rows.find(row=>row?.profile?.username==='anna_av'||row?.username==='anna_av');
   assert(annaRow,'reaction details contain anna_av row');
   assert(Boolean(annaRow.profile&&annaRow.profile.avatarUrl),'reaction details carry the accessible avatarUrl');
   console.log('PASS reaction details resolve avatarUrl with access rules');

   assert.deepEqual(errors,[]);
   console.log('PASS avatar system regression suite');
  }finally{db.close();}
 },{engine,hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
