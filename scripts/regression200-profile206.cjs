'use strict';
const wizard=require('./account-registration-steps.cjs');
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const Database=require('better-sqlite3');
const path=require('node:path');
const engine=process.env.FPCHAT_ACCOUNT_ENGINE||'chromium';
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPMediaSend170&&window.FPUsernameSearch143&&!document.getElementById('bootHold152'));
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
const sync=p=>p.evaluate(async()=>{const m=await FPAccount200.sync();return m.conflicts||[];});
const status=(p,name,room)=>p.evaluate(async({name,room})=>{
  const q=new URLSearchParams({deviceId:getOrCreateDeviceId(),targetUsername:name,listedRooms:room});
  return (await (await fetch('/api/chat-requests/status?'+q)).json()).existingChatRoomId;
},{name,room});
run(async({newClient,origin,errors,temp})=>{
 const db=new Database(path.join(temp,'test.sqlite'));
 const client=width=>newClient(async p=>{
   p.setDefaultTimeout(16000);await p.setViewportSize({width,height:750});
   p.on('pageerror',e=>console.error('Browser error on',width,new URL(p.url()).pathname,e.name));
   p.on('requestfailed',r=>console.error('Interrupted request',width,new URL(r.url()).pathname));
 });
 // A network-idle event can precede a scheduled account refresh by just
 // one tick. Wait for that refresh and its consumer before leaving the page.
 const settle=async(p,expected)=>{
   await p.waitForLoadState('networkidle');
   const refreshed=p.waitForResponse(r=>r.url()===origin+'/api/accounts200/me'&&r.ok());
   await p.evaluate(()=>window.dispatchEvent(new Event('fpchat:account-change')));
   await (await refreshed).finished();
   assert.deepEqual(await sync(p),expected);
   assert.deepEqual(errors,[]);
 };
 const register=async(p,name,login)=>{
   await p.waitForLoadState('networkidle');
   await p.goto(origin+'/account?mode=register');
   // The shared wizard handles the transfer choice and waits for its result.
   await wizard.fill(p,name,login,'demo456','Какая была первая игра?','отдельная тестовая фраза');
   await click(p,'Создать аккаунт');await p.waitForURL(origin+'/');await ready(p);
 };
 try{
  const a=await client(360),b=await client(390);
  await Promise.all([ready(a),ready(b)]);
  // A pre-200 room belonging to older guest IDs, without local recovery codes.
  const {room,invite}=await a.evaluate(async()=>{
    const deviceId=crypto.randomUUID(),secret=crypto.randomUUID();
    const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const res=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({deviceId,roomSecret:secret,displayName:'Первый',...recovery})});
    const {publicId:room,inviteLink:invite}=await res.json();
    STORAGE.set(STORAGE.roomState(room),{secret,deviceId});upsertChat(room,{});
    return {room,invite};
  });
  await b.evaluate(async({room,invite})=>{
    const deviceId=crypto.randomUUID();
    const res=await fetch('/api/invites/'+invite.split('/i/')[1]+'/join',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({deviceId,displayName:'Второй'})});
    const {roomSecret:secret}=await res.json();
    STORAGE.set(STORAGE.roomState(room),{secret,deviceId});upsertChat(room,{});
  },{room,invite});
  await register(a,'Анна','anna206');await register(b,'Иван','ivan206');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM account_room_imports206 WHERE room=?').get(room).n,2);
  const existing=await status(b,'anna206',room);
  console.log('Recognized imported dialogue:',existing===room);
  // Two independent writes based on the same version. Use the real vault
  // endpoint so the result does not depend on interception of PWA requests.
  await a.evaluate(async r=>{
    const A=FPAccount200;
    await A.sync();
    const d=await A.device(),ctx=A.vaultContext(d.principal);
    const remote=await A.open(d.raw,ctx,d.base);
    remote['room/'+r].mode206='direct';
    await A.api('vault',{version:d.version,vault:await A.seal(d.raw,ctx,remote)});
    const k=STORAGE.roomState(r);
    STORAGE.set(k,{...STORAGE.get(k),recoveryCode:generateRecoveryCode()});
  },room);
  const result=await sync(a).catch(e=>e.message);
  console.log('Sync after same-key metadata race:',JSON.stringify(result));
  assert.equal(existing,room);assert.deepEqual(result,[]);
  assert.equal(await status(a,'ivan206',room),room);
  const post=await b.evaluate(async room=>{
    const res=await fetch('/api/chat-requests',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({senderDeviceId:getOrCreateDeviceId(),targetUsername:'anna206',listedRoomIds:[room]})});
    const data=await res.json();return [res.status,data.code,data.roomPublicId];
  },room);
  assert.deepEqual(post,[409,'CHAT_REQUEST_EXISTING_CHAT',room]);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM rooms').get().n,1);
  console.log('PASS both imported endpoints reuse only their shared dialogue without creating a second chat');
  const original=await a.evaluate(r=>localStorage.getItem(STORAGE.roomState(r)),room);
  assert(JSON.parse(original).recoveryCode);
  assert.equal(JSON.parse(original).mode206,'direct');
  assert(await a.evaluate(async({r,original})=>{
    const A=FPAccount200,d=await A.device(),m=await A.api('me');
    const data=await A.open(d.raw,A.vaultContext(d.principal),m.vault);
    return data['room/'+r].recoveryCode===JSON.parse(original).recoveryCode&&data['room/'+r].mode206==='direct';
  },{r:room,original}));
  await a.evaluate(r=>{
    const k=STORAGE.roomState(r);STORAGE.set(k,{...STORAGE.get(k),secret:crypto.randomUUID()});
  },room);
  assert.deepEqual(await sync(a),[room]);
  await settle(a,[room]);await a.reload();await ready(a);
  await a.waitForSelector('#fp-sync-warning200');
  await settle(a,[room]);await a.click('#fp-sync-warning200');
  await a.getByText('Различаются данные чатов · 1',{exact:true}).waitFor();
  await click(a,'Открыть чаты');await a.waitForURL(origin+'/');await ready(a);
  await a.evaluate(()=>localStorage.setItem(FPAccount200.NICK,'Анна 2'));
  assert.deepEqual(await sync(a),[room]);
  assert(await a.evaluate(async({r,original})=>{
    const A=FPAccount200,d=await A.device(),m=await A.api('me');
    const server=await A.open(d.raw,A.vaultContext(d.principal),m.vault);
    const key=JSON.parse(original).secret;
    return server.nick==='Анна 2'&&server['room/'+r].secret===key&&STORAGE.get(STORAGE.roomState(r)).secret!==key;
  },{r:room,original}));
  await a.evaluate(({r,original})=>{
    localStorage.setItem(FPAccount200.NICK,'Анна');state.nick='Анна';
    localStorage.setItem(STORAGE.roomState(r),original);
  },{r:room,original});
  assert.deepEqual(await sync(a),[]);
  console.log('PASS mismatched room stays local, remote key and app access survive a reload');
  const snap=async(p,label)=>{
    if(process.env.FPCHAT_CAPTURE_DIR)await p.screenshot({path:path.join(process.env.FPCHAT_CAPTURE_DIR,label+'.png')});
  };
  await a.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#435bc1';ctx.fillRect(0,0,64,64);
    ctx.font='bold 21px sans-serif';ctx.fillStyle='#fff';ctx.fillText('АН',15,40);
    localStorage.setItem(FPAccount200.AVATAR,canvas.toDataURL('image/jpeg'));
    document.documentElement.classList.add('dark');setView('settings');
  });
  await a.click('[data-open="profile"]');
  await a.waitForSelector('#profileBio206');
  await a.waitForFunction(()=>document.querySelector('.fp-profile142-handle')?.textContent==='@anna206');
  await a.fill('#profileBio206','Собираю фильмы и фотографии');
  await a.selectOption('#bioScope206','peers');
  await a.click('.p-about206 .p-btn206');
  await a.getByText('Изменения сохранены',{exact:true}).waitFor();
  // Build 200.6: видимость фотографии управляется только в разделе
  // «Настройки → Конфиденциальность → Фотография профиля».
  await a.evaluate(()=>document.querySelector('.fp-settings131-back')?.click());
  await a.waitForSelector('[data-open="privacy"]');
  await a.click('[data-open="privacy"]');
  await a.click('[data-open="privacy-photo217"]');
  await a.waitForSelector('#fpPrivacyPhotoScope206-peers');
  await a.waitForFunction(()=>!document.getElementById('fpPrivacyPhotoScope206-peers').disabled,null,{timeout:16000});
  await a.evaluate(()=>document.getElementById('fpPrivacyPhotoScope206-peers').click());
  await a.waitForFunction(()=>document.getElementById('fpPrivacyStatus155')?.textContent==='Сохранено');
  assert.equal(db.prepare("SELECT photo_scope FROM profile_cards206 WHERE account=(SELECT id FROM accounts200 WHERE login='anna206')").get().photo_scope,'peers');
  await a.evaluate(()=>document.querySelector('.fp-settings131-back')?.click());
  await a.evaluate(()=>document.querySelector('.fp-settings131-back')?.click());
  await a.waitForSelector('[data-open="profile"]');
  await a.click('[data-open="profile"]');
  await a.waitForSelector('#profileBio206');
  await snap(a,'profile206-owner');
  await a.click('.p-quick206 [aria-label="Поделиться"]');
  await a.waitForSelector('.p-qr206 img');await snap(a,'profile206-qr');await a.click('.p-x206');
  const fields=page=>page.evaluate(async()=>{const {bio,photo}=await FPAccount200.api('card',{username:'anna206'});return [bio,!!photo];});
  assert.deepEqual(await fields(b),['',false]);
  await a.evaluate(()=>setView('create'));
  await a.click('#private206');
  assert.equal(await a.inputValue('#nickCreate'),'Анна');
  await a.click('#createBtn');await a.waitForSelector('#inv');
  const invite2=await a.inputValue('#inv');
  const rid=db.prepare('SELECT r.public_id FROM rooms r JOIN invites i ON i.room_id=r.id WHERE i.invite_code=?').get(invite2.split('/i/')[1]).public_id;
  assert(await b.evaluate(url=>joinByInviteText(url),invite2));
  await b.waitForSelector('#roomInfo191');
  await b.waitForFunction(()=>window.FPRoomBlocks165&&window.FPReactionDetails188);
  await snap(b,'profile206-chat');
  const sheet='.fp-profile144-sheet';
  const same=async p=>{
    await p.waitForSelector(sheet+'[data-username=anna206]');
    await p.locator(sheet+' .p-bio206').filter({hasText:'Собираю фильмы'}).waitFor();
    assert.equal(await p.innerText(sheet+' .fp-profile144-name'),'Анна');
    assert.equal(await p.locator(sheet).count(),1);
    await p.waitForSelector(sheet+' .p-face206 img');
    assert(await p.locator(sheet).evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.getBoundingClientRect().right<=innerWidth+1));
  };
  // With a visible peer, the title and avatar still have distinct destinations.
  await b.click('#roomInfo191 strong');
  await b.waitForSelector('.fp-media191-tabs');
  assert.equal(await b.locator(sheet).count(),0);
  await b.click('.fp-media191-head button');
  await b.click('.chat-header .p-header206');await same(b);
  assert.equal(await b.locator('.fp-media191-tabs').count(),0);
  assert.equal(await b.getAttribute(sheet,'data-room206'),rid);
  await b.getByText('Открыть личный чат',{exact:true}).waitFor();
  await snap(b,'profile206-sheet');
  await b.click(sheet+' .p-face206');await b.waitForSelector('.fp-avatar-viewer206 [data-slot=current] img');await b.click('.fp-avatar-viewer206 .media-viewer-close');
  await b.click(sheet+' [aria-label="Добавить в контакты"]');
  await b.waitForFunction(async()=> (await FPAccount200.api('contacts201')).contacts.some(c=>c.username==='anna206'));
  await b.click(sheet+' [aria-label="Звук"]');
  assert(await b.evaluate(r=>state.roomMute[r],rid));
  await b.click(sheet+' [aria-label="Медиа"]');
  await b.waitForSelector('.fp-media191-tabs');await snap(b,'profile206-media');await b.click('.fp-media191-head button');
  await b.fill('#msgInput','Проверка карточки');await b.click('#sendBtn');
  await b.waitForFunction(()=>document.querySelector('#messages .msg')?.textContent.includes('Проверка карточки')||[...document.querySelectorAll('#messages .msg')].some(n=>n.textContent.includes('Проверка карточки')));
  const message=db.prepare("SELECT m.id FROM messages m JOIN rooms r ON r.id=m.room_id WHERE r.public_id=? AND m.type='text' ORDER BY m.id DESC").get(rid);
  const who=await a.evaluate(()=>getOrCreateDeviceId());
  const participantId=db.prepare('SELECT p.id FROM participants p JOIN rooms r ON r.id=p.room_id WHERE r.public_id=? AND p.device_id=?').get(rid,who).id;
  const reacted=await a.evaluate(async({rid,id})=>(await fetch('/api/rooms/'+rid+'/messages/'+id+'/reactions/heart',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId:getOrCreateDeviceId()})})).ok,{rid,id:message.id});
  assert(reacted);
  const reaction={roomId:rid,messageId:message.id,reactionId:'heart',participantId};
  assert(await b.evaluate(args=>FPReactionDetails188.openParticipantProfile(args),reaction));
  await same(b);await b.click(sheet+' .fp-profile144-close');
  const searchAllowed=allowUsernameSearch=>a.evaluate(async allowUsernameSearch=>(await fetch('/api/profile/privacy',{
    method:'PATCH',headers:{'content-type':'application/json'},
    body:JSON.stringify({deviceId:getOrCreateDeviceId(),allowUsernameSearch})})).ok,allowUsernameSearch);
  assert(await searchAllowed(false));assert.deepEqual(await fields(b),['',true]); // existing peer keeps photo permission; public search and bio stay hidden
  assert.equal(await b.evaluate(args=>FPReactionDetails188.openParticipantProfile(args),reaction),false);
  await b.click('#roomInfo191');await b.waitForSelector('.fp-media191-tabs');
  assert.equal(await b.locator(sheet).count(),0);
  await b.click('.fp-media191-head button');assert(await searchAllowed(true));
  await b.evaluate(()=>showChatsList());await snap(b,'profile206-list');
  await b.fill('#chatSearch','@anna206');await b.click('[aria-label="Открыть профиль @anna206"]');
  await same(b);await snap(b,'profile206-search');await b.click(sheet+' .fp-profile144-close');
  await settle(b,[]);await b.goto(origin+'/?profile=anna206');await ready(b);await same(b);
  await b.click(sheet+' .fp-profile144-close');
  await b.setViewportSize({width:1100,height:760});await b.evaluate(()=>setView('settings'));
  await b.waitForSelector('[data-open=profile]');await snap(b,'profile206-settings');
  await b.click('[data-open=profile]');await b.waitForSelector('#profileBio206');await snap(b,'profile206-desktop');
  const outsider=await client(320);await ready(outsider);
  assert.deepEqual(await fields(outsider),['',false]);
  const prev=await a.evaluate(()=>FPAccount200.api('card-settings'));
  await a.evaluate(revision=>FPAccount200.api('card-settings',{save:true,revision,bio:'',photo:'',bioScope:'none',photoScope:'none'}),prev.card.revision);
  assert.deepEqual(await fields(b),['',false]);
  assert.equal(await a.evaluate(async revision=>{
    try{await FPAccount200.api('card-settings',{save:true,revision,bio:'x',bioScope:'all',photo:'',photoScope:'none'});}
    catch(e){return e.message;}
  },prev.card.revision),'CARD_CHANGED');
  console.log('PASS peer-only fields, publication revocation and stale updates');
  console.log('PASS one profile from private room, reaction, username search and link, QR, contact and media');
  assert.deepEqual(errors,[]);
 }finally{db.close();}
},{engine,hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
