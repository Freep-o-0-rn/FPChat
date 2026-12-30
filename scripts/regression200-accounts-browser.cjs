'use strict';
const wizard=require('./account-registration-steps.cjs');
const {run}=require('./browser-harness174.cjs');
const assert=require('node:assert/strict');
const sec210=require('./security210-steps.cjs');
const Database=require('better-sqlite3');
const path=require('node:path');
const engine=process.env.FPCHAT_ACCOUNT_ENGINE||'chromium';
const pw='test '+require('node:crypto').randomUUID();
const b=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
const ready=p=>p.waitForFunction(()=>window.FPLocation194&&window.FPAccount200&&window.FPMediaSend170&&!document.getElementById('bootHold152'));
const account=async(p,origin)=>{await p.goto(origin+'/account');await p.locator('#title').filter({hasText:'@'}).waitFor();};
const fit=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
run(async({newClient,origin,errors,temp})=>{
  const client=async(width=360)=>newClient(async p=>{
    p.setDefaultTimeout(14000);
    p.removeAllListeners('dialog');
    p.on('dialog',d=>d.accept());
    await p.setViewportSize({width,height:760});
  });
  const sender=await client(320),peer=await client(390);
  const main='.fp-settings131[data-page=main]';
  const profile='.fp-settings131[data-page=profile]';
  async function settings(p){
    await p.evaluate(()=>setView('settings'));
    await p.locator(main).waitFor();
    assert.deepEqual(await p.locator(main+' .fp-settings131-row .fp-settings131-copy b').allTextContents(),
      ['Профиль','Уведомления','Конфиденциальность',...(await p.evaluate(()=>!!localStorage.getItem('fpchat:account200'))?['Безопасность']:[]),'Оформление','Стикеры и GIF','Устройства','Данные и кэш','Резервная копия профиля','О приложении']);
    const icon=p.locator(main+' [data-open=devices200] .fp-settings131-icon');
    assert(await icon.locator('svg rect').isVisible());
    assert.notEqual(await icon.evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)');
    const overlap=await p.locator(main+' .fp-settings131-row').evaluateAll(rows=>rows.some(row=>{
      const title=row.querySelector('b'),value=row.querySelector('.fp-settings131-value');
      const bounds=title.getBoundingClientRect(),arrow=row.querySelector('.fp-settings131-next').getBoundingClientRect();
      const label=value.getBoundingClientRect();
      return title.scrollWidth>title.clientWidth+1||bounds.right>arrow.left+1||
        (value.textContent&&bounds.bottom>label.top+1&&bounds.right>label.left+1);
    }));
    assert(!overlap,'Settings text must not overlap the status or arrow');
    await fit(p);
  }
  await settings(sender);
  await sender.locator(main+' [data-open=devices200]').click();
  await sender.getByText('Текущее устройство',{exact:true}).waitFor();
  await sender.getByText('Гостевой профиль',{exact:true}).waitFor();
  assert.equal(await sender.getByRole('button',{name:'Подключить новое устройство'}).count(),0);
  await fit(sender);await sender.locator('.fp-settings131-back').click();await sender.locator(main).waitFor();
  await sender.locator('[data-open=profile]').click();
  await sender.locator('#fpUsername140').waitFor();
  assert(!await sender.locator('#fpUsernameDelete140').isVisible());
  await b(sender,'Войти в аккаунт');await sender.locator('#login').waitFor();
  await sender.click('#back');await sender.locator(profile).waitFor();
  await sender.locator(profile+' .fp-settings131-back').click();
  await sender.locator(main+' .fp-settings131-back').click();
  console.log('PASS guest profile and devices menu, computer icon, entry and return navigation');
  const room=await sender.evaluate(async()=>{
    const id=getOrCreateDeviceId(),secret=crypto.randomUUID(),code=generateRecoveryCode();
    const recovery=await buildRecoveryPayload(code,secret);
    const r=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({deviceId:id,roomSecret:secret,displayName:'Тест',...recovery})});
    const data=await r.json();
    STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId:id,recoveryCode:code});
    state.roomNames[data.publicId]='Контроль 200';saveRoomNames();
    upsertChat(data.publicId,{});return {id,room:data.publicId,invite:data.inviteLink};
  });
  await peer.evaluate(async({invite,room})=>{
    const deviceId=getOrCreateDeviceId(),code=invite.split('/i/')[1];
    const res=await fetch('/api/invites/'+code+'/join',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({deviceId,displayName:'Друг'})});
    const d=await res.json();
    STORAGE.set(STORAGE.roomState(room),{secret:d.roomSecret,deviceId});upsertChat(room,{});
    await openChat(room);
  },room);
  async function open(p){
    await p.evaluate(async id=>{showChatsList();await openChat(id);},room.room);
    await p.waitForFunction(id=>state.roomId===id&&state.ws?.readyState===1&&document.querySelector('#sendForm'),room.room);
  }
  await open(sender);
  await sender.fill('#msgInput','До регистрации');await sender.click('#sendBtn');
  await peer.locator('#messages .msg').filter({hasText:'До регистрации'}).waitFor();
  await settings(sender);
  await sender.locator(main+' [data-open=profile]').click();
  await sender.locator('#fpNick131').waitFor();
  await b(sender,'Создать аккаунт');await fit(sender);
  // The wizard owns the transfer choice; do not click the disappearing button twice.
  await wizard.identity(sender,'Тестовый профиль');await wizard.login(sender,'private_test200');
  await wizard.password(sender,pw);await wizard.key(sender);
  const backup=await sender.locator('textarea').inputValue();
  await sender.locator('input[type=checkbox]').check();
  await b(sender,'Создать аккаунт');
  await sender.waitForURL(origin+'/');await ready(sender);
  assert.equal(await sender.evaluate(()=>localStorage.getItem('fpchat:device-id')),room.id);
  await open(sender);
  await sender.locator('#messages .msg').filter({hasText:'До регистрации'}).waitFor();
  console.log('PASS guest conversion preserves encrypted history and participant identity');
  for(const route of ['media/upload','voice/upload','join']){
    const form=new FormData();
    form.append('deviceId',room.id);form.append('encryptedFile',new Blob(['fixture']),'sample.bin');
    const res=await fetch(origin+'/api/rooms/'+room.room+'/'+route,{method:'POST',headers:route==='join'?
      {Origin:origin,'Content-Type':'application/json'}:{Origin:origin},body:route==='join'?JSON.stringify({deviceId:room.id}):form});
    assert.equal(res.status,401,route);assert.equal((await res.json()).code,'SESSION_REQUIRED');
  }
  const check=async(p,url,data={})=>p.evaluate(async([url,data])=>{
    try{return await FPAccount200.api(url,data);}catch(e){return e.message;}
  },[url,data]);
  assert.equal(await check(sender,'roles/read',{login:'nobody'}),'FORBIDDEN');
  console.log('PASS registered participant requires authentication for room joins and both multipart uploads');
  const second=await client(1040);
  await second.goto(origin+'/account?mode=login');
  await second.fill('#login','private_test200');await second.fill('#password',pw);await b(second,'Войти');
  await second.locator('.qr').waitFor();
  assert(await second.evaluate(()=>document.querySelector('.qr').naturalWidth>0));
  await second.fill('#recovery',backup);await b(second,'Открыть чаты');
  await second.waitForURL(origin+'/');await ready(second);await open(second);
  await second.locator('#messages .msg').filter({hasText:'До регистрации'}).waitFor();
  await second.fill('#msgInput','Проверка двух устройств');await second.click('#sendBtn');
  for(const page of [sender,peer,second])await page.locator('#messages .msg').filter({hasText:'Проверка двух устройств'}).waitFor();
  await sender.evaluate(async id=>{
    state.roomNames[id]='Семья 200';saveRoomNames();
    const favorite=FPAccount200.roomActions(id).find(([label])=>label==='Добавить в избранное');
    if(!favorite)throw Error('Favorite action absent');
    favorite[1]();
    await FPAccount200.sync();
  },room.room);
  await second.evaluate(()=>FPAccount200.sync().then(()=>true));
  assert.deepEqual(await second.evaluate(id=>[state.roomNames[id],FPAccount200.json(FPAccount200.FAVORITES,[]).includes(id)],room.room),['Семья 200',true]);
  await second.evaluate(()=>{showChatsList();renderChats();});
  await second.locator('#accountFilters200 [data-group=favorites]').click();
  await second.locator('#accountFilters200 [data-group=favorites][aria-pressed=true]').waitFor();
  await second.locator('#chatRows [data-room-id="'+room.room+'"]').waitFor();
  assert.equal(await second.locator('#chatRows [data-room-id="'+room.room+'"]').count(),1);
  await second.locator('#accountFilters200 [data-group=all]').click();
  await open(second);
  const db=new Database(path.join(temp,'test.sqlite'),{readonly:true});
  assert.equal(db.prepare('SELECT count(*) n FROM participants').get().n,2);
  assert.equal(db.prepare('SELECT count(*) n FROM accounts200').get().n,1);
  const a=db.prepare('SELECT * FROM accounts200').get();
  for(const value of [pw,backup,'Семья 200','До регистрации'])assert(!JSON.stringify(a).includes(value));
  db.close();
  console.log('PASS password, independent recovery key, simultaneous guest and account chats, encrypted sync and favorites');
  // Build 201 replaced room-contact flags with the account phone book.
  // Keep the guest peer above and test a real registered contact independently.
  const contact=await client(390);
  await contact.goto(origin+'/account?mode=register');
  await wizard.fill(contact,'Контакт 200','contact_test200',pw,'Контрольный вопрос','контрольный ответ');
  await b(contact,'Создать аккаунт');await contact.waitForURL(origin+'/');await ready(contact);
  const phonebook=await sender.evaluate(()=>FPAccount200.api('contacts201',{action:'add',username:'contact_test200'}));
  assert.equal(phonebook.contacts.length,1);
  const contactId=phonebook.contacts[0].id;
  const renamed=await sender.evaluate(id=>FPAccount200.api('contacts201',{action:'rename',id,alias:'Друг 200'}),contactId);
  assert.equal(renamed.contacts[0].alias,'Друг 200');
  await second.evaluate(()=>setView('contacts'));
  await second.locator('.contacts201-row').filter({hasText:'Друг 200'}).waitFor();
  await sender.evaluate(id=>FPAccount200.api('contacts201',{action:'remove',id}),contactId);
  await second.waitForFunction(()=>!document.querySelector('.contacts201-row'));
  assert.equal((await second.evaluate(()=>FPAccount200.api('contacts201',{action:'list'}))).contacts.length,0);
  await contact.close();
  console.log('PASS 201 account phone book: add, rename, sync to second device and remove');
  await settings(sender);
  await sender.locator(main+' [data-open=profile]').click();
  await sender.locator('#fpUsername140[readonly]').waitFor();await fit(sender);
  assert.equal(await sender.getByRole('button',{name:'Создать аккаунт'}).count(),0);
  await b(sender,'Изменить аватар');await sender.locator('#avatar').waitFor();
  await b(sender,'Назад');await sender.locator(profile).waitFor();
  await b(sender,'Безопасность');await sec210.setup(sender,pw,'5742');
  await sender.locator('.fp-settings131-back').click();await sender.locator(profile).waitFor();
  await b(sender,'Управление аккаунтом');
  await sender.getByText('ID аккаунта',{exact:true}).waitFor();
  assert.equal(await sender.getByRole('button',{name:/Устройства/}).count(),0);
  await sender.locator('.fp-settings131-back').click();await sender.locator(profile).waitFor();
  await sender.locator(profile+' .fp-settings131-back').click();
  const settingsDocument=await sender.evaluate(()=>performance.timeOrigin);
  await sender.locator(main+' [data-open=devices200]').click();await fit(sender);
  await sender.getByRole('button',{name:'Подключить новое устройство'}).waitFor();
  await sender.locator('.fp-settings131-back').click();await sender.locator(main).waitFor();
  assert.equal(await sender.evaluate(()=>performance.timeOrigin),settingsDocument);
  await sender.locator(main+' [data-open=devices200]').click();
  await sender.getByRole('button',{name:'Подключить новое устройство'}).waitFor();
  assert.equal(await sender.locator('.fp-devices200 button').first().textContent(),'Подключить новое устройство');
  await b(sender,'Подключить новое устройство');
  const linked=await client(390);await linked.goto(origin+'/account?mode=login');
  await b(linked,'Войти по QR-коду');
  const qr=await linked.locator('img.qr').screenshot();
  await sender.locator('#qrFile204').setInputFiles({name:'qr.png',mimeType:'image/png',buffer:qr});
  await b(sender,'Подтвердить вход');await sender.locator('#pin204').waitFor();for(const digit of '5742')await sender.locator('[data-pin-digit="'+digit+'"]').click();
  await linked.waitForURL(origin+'/');await ready(linked);await open(linked);
  await linked.locator('#messages .msg').filter({hasText:'Проверка двух устройств'}).waitFor();
  await sender.locator('.fp-settings131-header h2').filter({hasText:'Устройства'}).waitFor();
  await sender.locator('.fp-settings131-back').click();
  await sender.locator('.fp-settings131[data-page=devices200]').waitFor();
  await sender.getByRole('button',{name:'Завершить все остальные сеансы'}).waitFor();
  const revokeDocument=await sender.evaluate(()=>performance.timeOrigin);
  await b(sender,'Завершить все остальные сеансы');
  await sender.locator('.fp-device218-dialog input[type=password]').fill(pw);
  await sender.locator('.fp-device218-dialog').getByRole('button',{name:'Подтвердить паролем',exact:true}).click();
  await sender.getByRole('button',{name:'Завершить все остальные сеансы'}).waitFor({state:'detached'});
  await sender.getByText('Это устройство',{exact:true}).waitFor();
  assert.equal(await sender.evaluate(()=>performance.timeOrigin),revokeDocument);
  await Promise.all([linked,second].map(async p=>{
    // Let the live session check finish redirecting before testing a cold re-entry.
    await p.waitForFunction(()=>location.pathname==='/account'||(typeof state!=='undefined'&&(!state.ws||state.ws.readyState!==1)));
    await p.waitForURL(/account\?mode=locked/,{timeout:30000});
    await p.locator('#login').waitFor();
    assert.equal(await check(p,'me'),'SESSION_REQUIRED');
    await p.goto(origin+'/',{waitUntil:'commit'});
    await p.waitForURL(/account\?mode=locked/);
    await p.locator('#login').waitFor();
    assert.equal(await check(p,'me'),'SESSION_REQUIRED');
  }));
  console.log('PASS single-use QR handoff, connected device menu, revocation and locked re-entry');
  await sender.goto(origin+'/');await ready(sender);
  await sender.evaluate(()=>FPAccount200.sync().then(()=>true));
  const reset=await client();
  await reset.goto(origin+'/account?mode=login');await b(reset,'Забыли пароль?');
  const newPw=pw+' updated';
  await reset.fill('#login','private_test200');await reset.fill('#recovery',backup);
  await reset.fill('#newPassword',newPw);await reset.fill('#repeat',newPw);await b(reset,'Восстановить аккаунт');
  await reset.waitForURL(origin+'/');await ready(reset);await open(reset);
  await reset.locator('#messages .msg').filter({hasText:'До регистрации'}).waitFor();
  // The revoked client's locked account document is loaded asynchronously.
  await sender.waitForURL(/account\?mode=locked/,{timeout:30000});
  await sender.waitForFunction(()=>window.FPAccount200);
  assert.equal(await check(sender,'me'),'SESSION_REQUIRED');
  assert.equal(await check(linked,'login',{login:'private_test200',password:pw}),'CREDENTIALS');
  console.log('PASS recovery preserves history and revokes old password and sessions');
  if(engine==='chromium'){
    const cdp=await reset.context().newCDPSession(reset);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,
      hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
    require('node:child_process').execFileSync(process.execPath,['scripts/account-role200.cjs','private_test200','owner'],{
      env:{...process.env,DATABASE_PATH:path.join(temp,'test.sqlite'),FPCHAT_AUDIT_KEY_FILE:path.join(temp,'audit.key')}});
    await account(reset,origin);await b(reset,'Безопасность');await reset.getByRole('button',{name:/^Данные биометрии/}).click();
    await b(reset,'Добавить ключ доступа');await reset.fill('#password',newPw);await b(reset,'Подключить');
    await reset.waitForFunction(()=>document.getElementById('status').textContent.length>0);
    assert.equal(await reset.innerText('#status'),'Ключ добавлен');
    assert.equal(await check(reset,'roles/read',{login:'private_test200'}),'STEP_UP');
    await b(reset,'Назад');await b(reset,'Назад');await b(reset,'Открыть управление');await reset.fill('#password',newPw);
    await b(reset,'Подтвердить ключом доступа');await reset.getByRole('button',{name:'Роли аккаунтов'}).waitFor();
    assert.equal(await check(reset,'roles/read',{login:'private_test200'}),'SELF_ROLE');
    assert.equal((await check(reset,'me')).staffUnlocked,true);
    await b(reset,'Выйти на этом устройстве');await b(reset,'Выйти');
    await reset.waitForURL(/account\?mode=login/);
    await reset.fill('#login','private_test200');await b(reset,'Войти с ключом доступа');
    await reset.fill('#recovery',backup);await b(reset,'Открыть чаты');
    await reset.waitForURL(origin+'/');await ready(reset);
    assert.equal((await check(reset,'me')).staffUnlocked,false);
    console.log('PASS passkey enrollment, password + passkey staff check, passkey sign-in with recovery proof');
  }
  assert.deepEqual(errors,[]);
},{engine,hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
