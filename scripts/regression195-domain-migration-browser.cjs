'use strict';
const {chooseGuestIfWelcome}=require('./browser-harness174.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const device='9f54d874-048f-4c91-bc99-48c73b42b059',secret='browser-test-room-key';
(async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-195-'));
  const probe=net.createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const from='http://127.0.0.1:'+port,to='http://localhost:'+port;
  const vapid=require('web-push').generateVAPIDKeys();
  const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,
    APP_HOST:'127.0.0.1',APP_PORT:String(port),DATABASE_PATH:path.join(tmp,'chat.sqlite'),
    FPCHAT_UPLOAD_DIR:path.join(tmp,'uploads'),VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey,
    FPCHAT_MIGRATION_ENABLED:'1',FPCHAT_MIGRATION_ID:'browser-test',FPCHAT_MIGRATION_FROM:from,
    FPCHAT_MIGRATION_TO:to,FPCHAT_MIGRATION_AUTO:'1',FPCHAT_MIGRATION_AT:new Date(Date.now()+(process.env.FPCHAT_TEST_FORCE_195==='1'?-3600000:3600000)).toISOString().replace(/\.\d{3}Z$/,'Z'),
    FPCHAT_MIGRATION_END:new Date(Date.now()+7200000).toISOString().replace(/\.\d{3}Z$/,'Z')
  },stdio:['ignore','pipe','pipe']});
  let browser;
  try{
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('server timeout')),15000);
      server.stdout.on('data',data=>{if(data.toString().includes('FPChat listening')){clearTimeout(timer);resolve();}});
      server.stderr.on('data',data=>process.stderr.write(data));
      server.once('error',reject);server.once('exit',code=>{clearTimeout(timer);reject(Error('server exited '+code));});
    });
    for(const origin of [from,to]){
      const response=await fetch(origin+'/manifest.webmanifest');assert(response.ok);
      const manifest=await response.json();
      assert.equal(manifest.name,'FPChat');
      if(origin===from)assert.deepEqual(manifest.scope_extensions,[{type:'origin',origin:to}]);
      else assert.equal(manifest.scope_extensions,undefined);
      const association=await fetch(origin+'/.well-known/web-app-origin-association');
      if(origin===to)assert.deepEqual(await association.json(),{[from+'/']:{scope:'/'}});
      else assert.equal(association.status,404);
      assert.equal(new URL(manifest.id,origin).href,origin+'/');
      assert.equal(new URL(manifest.start_url,origin).href,origin+'/');
      assert.equal(new URL(manifest.scope,origin).href,origin+'/');
    }
    console.log('PASS separate origin-bound manifest identity, start URL and scope');
    const roomResponse=await fetch(from+'/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({displayName:'Migration test',deviceId:device,roomSecret:secret,recoverySalt:'salt',recoveryVerifier:'verifier',recoverySecretIv:'iv',recoverySecretCiphertext:'ciphertext'})});
    assert(roomResponse.ok);
    const {publicId,inviteLink}=await roomResponse.json();
    assert(inviteLink.startsWith(to+'/i/'),'new invitations use destination during the campaign');
    // A real encrypted message created before migration must be readable afterwards.
    const crypto=require('node:crypto').webcrypto,encoder=new TextEncoder();
    const material=await crypto.subtle.importKey('raw',encoder.encode(secret),'PBKDF2',false,['deriveKey']);
    const roomKey=await crypto.subtle.deriveKey({name:'PBKDF2',salt:encoder.encode('fpchat-room-salt-v1'),iterations:150000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const messageText='Сообщение до переезда';
    const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},roomKey,encoder.encode(messageText));
    const ws=new (require('ws'))('ws://127.0.0.1:'+port+'/?device='+encodeURIComponent(device));
    try{
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('message ack timeout')),10000);
        ws.on('open',()=>ws.send(JSON.stringify({type:'message:send',roomId:publicId,clientMessageId:'migration-test-message',iv:Buffer.from(iv).toString('base64'),ciphertext:Buffer.from(ciphertext).toString('base64')})));
        ws.on('message',raw=>{const event=JSON.parse(raw);if(event.type==='message:ack'){clearTimeout(timer);event.accepted?resolve():reject(Error('message rejected'));}});
        ws.on('error',reject);
      });
    }finally{ws.close();}

    browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
    const context=await browser.newContext({viewport:{width:360,height:740}});
    await context.addInitScript(({to})=>{
      if(location.origin!==to)return;
      if(location.pathname==='/')window.__atArrival195=Object.entries(localStorage);
      window.__permissionCalls195={notification:0,mic:0,stop:0,geo:0,subscribe:0};
      // A controlled install event can arrive before app.js finishes booting.
      // Browser Chrome headless will not actually install an OS application.
      window.__installCalls195={prompt:0,captured:false};
      const timer=setInterval(()=>{
        if(!window.FPPwa195)return;
        clearInterval(timer);
        const event=new Event('beforeinstallprompt',{cancelable:true});
        Object.defineProperties(event,{
          prompt:{value:async()=>{window.__installCalls195.prompt++;}},
          userChoice:{value:Promise.resolve({outcome:'accepted'})}
        });
        window.dispatchEvent(event);
        window.__installCalls195.captured=event.defaultPrevented;
      },5);
      let notif='default';
      Object.defineProperty(Notification,'permission',{configurable:true,get:()=>notif});
      Notification.requestPermission=async()=>{window.__permissionCalls195.notification++;return notif='granted';};
      const oldQuery=navigator.permissions.query.bind(navigator.permissions);
      const grants=window.__grants195={microphone:'prompt',geolocation:'prompt'};
      navigator.permissions.query=descriptor=>Object.hasOwn(grants,descriptor.name)?Promise.resolve({state:grants[descriptor.name]}):oldQuery(descriptor);
      navigator.mediaDevices.getUserMedia=async()=>{
        window.__permissionCalls195.mic++;grants.microphone='granted';
        return {getTracks:()=>[{stop:()=>window.__permissionCalls195.stop++}]};
      };
      navigator.geolocation.getCurrentPosition=success=>{
        window.__permissionCalls195.geo++;grants.geolocation='granted';success({coords:{latitude:0,longitude:0}});
      };
      const subscription={endpoint:'https://push.example.invalid/195-target',keys:{p256dh:'test-key',auth:'test-auth'}};
      let current=null;
      Object.defineProperty(ServiceWorkerRegistration.prototype,'pushManager',{configurable:true,get:()=>({
        getSubscription:async()=>current,
        subscribe:async()=>{window.__permissionCalls195.subscribe++;return current=subscription;}
      })});
    },{to});
    const page=await context.newPage();
    const errors=[],requests=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',request=>{if(request.url().includes('domain-migration'))requests.push({url:request.url(),body:request.postData()});});
    await page.goto(from+'/domain-migration');
    await page.getByRole('button',{name:'Переезжаем',exact:true}).waitFor();
    const data=await page.evaluate(({id,device,secret,inviteLink})=>{
      localStorage.setItem('fpchat:device-id',device);
      localStorage.setItem('fpchat:room:'+id,JSON.stringify({deviceId:device,secret,recoveryCode:'R-LOCAL-TEST',inviteLink}));
      localStorage.setItem('fpchat:active-chats',JSON.stringify([{roomId:id,lastMessage:'test preview'}]));
      localStorage.setItem('fpchat:nick','Migration test');
      localStorage.setItem('fpchat:theme','dark');localStorage.setItem('fpchat:map-theme','light');
      localStorage.setItem('fpchat:notification-prompted','1');localStorage.setItem('fpchat:pwa-installed','1');
      return FPDomainMigrationContract195.capture(localStorage);
    },{id:publicId,device,secret,inviteLink});
    await page.getByRole('button',{name:'Переезжаем',exact:true}).click();
    await page.waitForURL(to+'/',{timeout:30000});
    const arrival=new Map(await page.evaluate(()=>window.__atArrival195));
    const contract=require('../public/domain-migration-contract195');
    assert.deepEqual(contract.capture({get length(){return arrival.size;},key:i=>[...arrival.keys()][i],getItem:k=>arrival.get(k)??null}),data);
    assert.equal(await page.evaluate(()=>localStorage.getItem('fpchat:notification-prompted')),'1'); // fresh choice, never re-prompt on unrelated clicks
    assert.equal(await page.evaluate(()=>localStorage.getItem('fpchat:pwa-installed')),null);
    for(const request of requests){
      assert(!request.url.includes(secret));
      assert(!request.body?.includes(secret));
      assert(!request.url.includes('R-LOCAL-TEST'));
      assert(!request.body?.includes('R-LOCAL-TEST'));
      assert(!request.url.includes('#'),'fragment ticket must not be part of HTTP requests');
    }
    await page.waitForFunction(()=>window.FPMediaSend170&&window.FPVoice&&!document.getElementById('bootHold152'),{timeout:25000});
    assert.equal(await page.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    const setup=page.getByRole('dialog',{name:'Настройка FPChat'});
    await setup.waitFor({timeout:20000});
    assert.deepEqual(await page.evaluate(()=>window.__permissionCalls195),{notification:0,mic:0,stop:0,geo:0,subscribe:0});
    const toggle=name=>setup.getByRole('switch',{name,exact:true});
    const stage=setup.getByRole('heading',{name:'Установка FPChat'});
    await setup.getByText('0 из 3',{exact:true}).waitFor();
    assert.equal(await setup.getByRole('switch').count(),3);
    assert(await setup.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    // Browser permission alone isn't delivery. A failed device registration
    // must not enable the switch or force another browser permission request.
    await page.route(to+'/api/push/device/subscribe',route=>route.fulfill({status:503,body:'{}'}),{times:1});
    await toggle('Уведомления').click();
    await setup.getByText('Подписка подключена не полностью.',{exact:false}).waitFor();
    assert.equal(await toggle('Уведомления').getAttribute('aria-checked'),'false');
    await toggle('Микрофон').click();
    await setup.getByText('1 из 3',{exact:true}).waitFor();
    await toggle('Геолокация').click();
    await setup.getByText('2 из 3',{exact:true}).waitFor();
    assert(await stage.isHidden());
    await toggle('Уведомления').click();
    await stage.waitFor({timeout:15000});
    assert.deepEqual(await page.evaluate(()=>window.__permissionCalls195),{notification:1,mic:1,stop:1,geo:1,subscribe:1});
    const link=setup.getByRole('link',{name:'Открыть в браузере'});
    assert.equal(await link.getAttribute('href'),to+'/?install=1');
    assert.equal(await link.getAttribute('target'),'_blank');
    await page.evaluate(()=>{__grants195.microphone='denied';window.dispatchEvent(new Event('focus'));});
    await setup.getByText('2 из 3',{exact:true}).waitFor();
    assert.equal(await toggle('Микрофон').getAttribute('aria-checked'),'false');
    assert(await link.isHidden());
    await page.evaluate(()=>{__grants195.microphone='granted';document.dispatchEvent(new Event('visibilitychange'));});
    await stage.waitFor();
    assert.equal(await page.evaluate(()=>__permissionCalls195.mic),1);
    const oldPush=await fetch(from+'/api/push/subscribe',{method:'POST',headers:{'Content-Type':'application/json',Origin:from},body:JSON.stringify({roomId:publicId,deviceId:device,subscription:{endpoint:'https://push.example.invalid/195-old',keys:{p256dh:'old-key',auth:'old-auth'}}})});
    assert.equal(oldPush.status,409);
    const oldUnsubscribe=await fetch(from+'/api/push/device/unsubscribe',{method:'POST',headers:{'Content-Type':'application/json',Origin:from},body:JSON.stringify({deviceId:device})});
    assert.equal(oldUnsubscribe.status,409);
    console.log('PASS permissions only via explicit buttons, microphone stream released, target subscription protected from old origin');
    const install=setup.getByRole('button',{name:'Установить',exact:true});
    await install.waitFor({timeout:5000});
    assert.equal(await page.evaluate(()=>window.__installCalls195.captured),true);
    assert.equal(await page.evaluate(()=>window.__installCalls195.prompt),0,'never install without user gesture');
    assert.equal(await setup.locator('.fp-setup-address195').inputValue(),to+'/?install=1');
    await install.click();
    await setup.getByText('Запрос на установку принят.',{exact:false}).waitFor();
    assert.equal(await page.evaluate(()=>window.__installCalls195.prompt),1);
    assert.equal(await page.evaluate(()=>localStorage.getItem('fpchat:pwa-installed')),null,'acceptance is not installation confirmation');
    await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
    assert.equal(await page.evaluate(()=>localStorage.getItem('fpchat:pwa-installed')),'1');
    await setup.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>window.FPDomainMigrationSetup195.show()),true);
    await setup.locator('summary').click();
    await setup.getByRole('button',{name:'Сохранить копию для нового приложения'}).click();
    await page.waitForURL(to+'/profile-transfer');
    await page.getByRole('link',{name:'Вернуться в FPChat'}).click();
    await page.waitForURL(to+'/');await setup.waitFor({timeout:20000});
    console.log('PASS destination install button, early gesture capture, appinstalled, backup return to setup');
    await setup.getByRole('button',{name:'Позже'}).click();
    await setup.waitFor({state:'hidden'});
    // Existing room remains accessible with the original identity and secret.
    await page.evaluate(id=>openChat(id),publicId);
    await page.waitForFunction(id=>state.roomId===id&&state.ws?.readyState===WebSocket.OPEN,publicId,{timeout:20000});
    assert.equal(await page.evaluate(()=>state.secret),secret);
    await page.getByText(messageText,{exact:true}).last().waitFor({timeout:20000});
    const old=await context.newPage();
    await old.goto(from+'/domain-migration');
    await old.waitForURL(to+'/',{timeout:20000});
    await old.goto(from+'/chat/'+publicId);
    await old.waitForURL(to+'/chat/'+publicId,{timeout:25000});
    const original=await context.storageState();
    const oldState=original.origins.find(o=>o.origin===from);
    assert(oldState.localStorage.some(item=>item.name==='fpchat:migration:completed:browser-test'));
    assert(oldState.localStorage.some(item=>item.name==='fpchat:room:'+publicId&&item.value.includes(secret)));
    assert.deepEqual(errors,[]);
    // An active same-origin app blocks exclusive backup/import access.
    await old.goto(to+'/profile-transfer');
    await old.getByText('Закройте другие вкладки',{exact:false}).waitFor({timeout:10000});
    assert(await old.locator('#backupControls').isHidden());
    await old.close();
    await page.goto(to+'/profile-transfer');
    await page.getByText('Готово к сохранению или восстановлению.').waitFor({timeout:12000});
    const blocked=await context.newPage(),blockedErrors=[];
    blocked.on('pageerror',e=>blockedErrors.push(e.message));
    await blocked.goto(to+'/');
    await blocked.getByText('Выполняется перенос профиля.',{exact:false}).waitFor();
    await blocked.waitForTimeout(1400);
    assert.equal(await blocked.evaluate(()=>typeof state),'undefined','app cannot read partial profile while exclusive lock held');
    assert.deepEqual(blockedErrors,[]);
    await blocked.close();
    const pass='Browser backup password 195';
    await page.locator('#backupPassword').fill(pass);await page.locator('#backupConfirm').fill(pass);
    const dlPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:'Скачать зашифрованную копию'}).click();
    const dl=await dlPromise,backupFile=path.join(tmp,'profile.fpchat-profile');await dl.saveAs(backupFile);
    assert(!fs.readFileSync(backupFile,'utf8').includes(secret));
    const recoveryContext=await browser.newContext();
    await recoveryContext.addInitScript(()=>Object.defineProperty(navigator,'standalone',{configurable:true,value:true}));
    const restore=await recoveryContext.newPage();
    await restore.goto(to+'/');
    await restore.getByRole('heading',{name:'FPChat — первое открытие'}).waitFor({timeout:10000});
    assert.equal(await restore.evaluate(()=>typeof state),'undefined');
    assert.equal(await restore.evaluate(()=>localStorage.getItem('fpchat:device-id')),null);
    await restore.getByRole('button',{name:'Восстановить профиль'}).click();
    await restore.waitForURL(to+'/profile-transfer?mode=restore');
    assert(await restore.locator('#backupExportSection').isHidden());
    await restore.locator('#backupFile').setInputFiles(backupFile);
    await restore.locator('#backupPassword').fill('wrong backup password');
    await restore.getByRole('button',{name:'Восстановить профиль'}).click();
    await restore.getByText('Неверный пароль',{exact:false}).waitFor();
    assert.equal(await restore.evaluate(()=>localStorage.getItem('fpchat:device-id')),null);
    await restore.locator('#backupPassword').fill(pass);
    await restore.getByRole('button',{name:'Восстановить профиль'}).click();
    await restore.getByText('Профиль восстановлен.',{exact:false}).waitFor();
    assert.equal(await restore.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    assert.equal(await restore.evaluate(id=>JSON.parse(localStorage.getItem('fpchat:room:'+id)).secret,publicId),secret);
    await restore.getByRole('link',{name:'Открыть FPChat'}).click();
    await restore.waitForURL(to+'/');
    const restoredSetup=restore.getByRole('dialog',{name:'Настройка FPChat'});
    await restoredSetup.waitFor({timeout:25000});
    await restoredSetup.getByRole('button',{name:'Позже'}).click();
    await restore.evaluate(id=>openChat(id),publicId);
    await restore.getByText(messageText,{exact:true}).last().waitFor({timeout:20000});
    assert.equal(await restore.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    await restore.reload();
    await restore.waitForFunction(()=>window.__fpBootReady169At,{timeout:25000});
    assert.equal(await restore.getByRole('heading',{name:'FPChat — первое открытие'}).count(),0);
    await recoveryContext.close();
    const clashCtx=await browser.newContext({viewport:{width:360,height:740}});
    const clash=await clashCtx.newPage();
    await clash.goto(to+'/profile-transfer?mode=restore');
    await clash.evaluate(()=>{
      window.retiredPush=false;
      Object.defineProperty(navigator.serviceWorker,'getRegistration',{configurable:true,value:async()=>({
        pushManager:{getSubscription:async()=>({unsubscribe:async()=>{window.retiredPush=true;return true;}})}
      })});
      localStorage.setItem('fpchat:device-id','other-device');
      localStorage.setItem('fpchat:nick','Другой пользователь');
      localStorage.setItem('fpchat:room:OLDKEY1234567890',JSON.stringify({deviceId:'other-device',secret:'old secret'}));
    });
    await clash.locator('#backupFile').setInputFiles(backupFile);
    await clash.locator('#backupPassword').fill(pass);
    await clash.locator('#backupRestore').click();
    const panel=clash.locator('.fp-conflict195');
    await panel.waitFor();
    clash.once('dialog',dialog=>dialog.dismiss());
    await panel.locator('.danger').click();
    assert.equal(await clash.evaluate(()=>localStorage.getItem('fpchat:device-id')),'other-device');
    assert.equal(await clash.evaluate(()=>window.retiredPush),false);
    await panel.locator('summary').click();
    for(const input of await panel.locator('input').all())await input.fill(pass);
    const saved=clash.waitForEvent('download');
    await panel.getByText('Скачать копию').click();
    const savedPath=path.join(tmp,'before.fpchat-profile');
    await (await saved).saveAs(savedPath);
    const copy=await require('../public/profile-backup-crypto195').open(fs.readFileSync(savedPath,'utf8'),pass);
    assert.equal(new Map(copy.entries).get('fpchat:device-id'),'other-device');
    clash.once('dialog',dialog=>dialog.accept());
    await panel.locator('.danger').click();
    await clash.getByText('Профиль восстановлен.',{exact:false}).waitFor();
    assert.equal(await clash.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    assert.equal(await clash.evaluate(()=>localStorage.getItem('fpchat:room:OLDKEY1234567890')),null);
    assert.equal(await clash.evaluate(()=>window.retiredPush),true);
    await clashCtx.close();
    console.log('PASS file conflict, declined confirmation, optional encrypted backup and replacement');
    const guestRestoreContext=await browser.newContext();
    const guestRestore=await guestRestoreContext.newPage();
    await guestRestore.goto(to+'/');await chooseGuestIfWelcome(guestRestore);
    await guestRestore.waitForFunction(()=>window.__fpBootReady169At,null,{timeout:20000});
    assert.notEqual(await guestRestore.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    // Simulate the initial nickname auto-sync done by 195.5.
    assert(await guestRestore.evaluate(async()=> (await fetch('/api/profile/display-name',{
      method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        deviceId:localStorage.getItem('fpchat:device-id'),displayName:localStorage.getItem('fpchat:nick')})
    })).ok));
    await guestRestore.goto(to+'/profile-transfer');
    await guestRestore.locator('#backupFile').setInputFiles(backupFile);
    await guestRestore.locator('#backupPassword').fill(pass);
    await guestRestore.getByRole('button',{name:'Восстановить профиль'}).click();
    await guestRestore.waitForFunction(()=>!document.getElementById('backupRestore').disabled);
    assert.match(await guestRestore.locator('#backupStatus').textContent(),/^Профиль восстановлен/);
    await guestRestore.getByRole('link',{name:'Открыть FPChat'}).waitFor({timeout:5000});
    assert.equal(await guestRestore.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    await guestRestoreContext.close();
    console.log('PASS encrypted backup also restores over a verified empty guest after visiting the new address');
    const freshContext=await browser.newContext();
    await freshContext.addInitScript(()=>Object.defineProperty(navigator,'standalone',{configurable:true,value:true}));
    const fresh=await freshContext.newPage();await fresh.goto(to+'/');
    await fresh.getByRole('button',{name:'Начать с нового профиля'}).click();
    await fresh.waitForFunction(()=>window.__fpBootReady169At,{timeout:25000});
    assert.notEqual(await fresh.evaluate(()=>getOrCreateDeviceId()),device);
    await freshContext.close();
    const installContext=await browser.newContext();
    const installPage=await installContext.newPage();
    await installPage.goto(to+'/?install=1');
    await installPage.getByRole('heading',{name:'Установка FPChat'}).waitFor();
    assert.equal(await installPage.evaluate(()=>typeof state),'undefined');
    assert.equal(await installPage.evaluate(()=>localStorage.getItem('fpchat:device-id')),null);
    await installPage.getByRole('button',{name:'Восстановить профиль'}).click();
    await installPage.waitForURL(to+'/profile-transfer?mode=restore');
    await installPage.getByRole('link',{name:'Вернуться в FPChat'}).click();
    await installPage.waitForURL(to+'/?install=1');
    await installPage.getByRole('heading',{name:'Установка FPChat'}).waitFor();
    assert.equal(await installPage.evaluate(()=>localStorage.getItem('fpchat:device-id')),null,'canceling recovery must not create a new identity');
    await installPage.getByRole('button',{name:'Начать с нового профиля'}).click();
    await installPage.waitForFunction(()=>window.__fpBootReady169At,{timeout:25000});
    assert.equal(installPage.url(),to+'/');
    await installContext.close();
    console.log('PASS browser install-only URL and cancelled restore retain clean storage until intentional start');
    console.log('PASS separate PWA storage first-start gate, restore before identity initialization, original message and intentional new profile');
    console.log('PASS active-tab exclusion and encrypted backup export/import in isolated browser context');
    console.log('PASS same-tab transfer across independent origins, ciphertext-only relay, target app opens original room, source retained and completed marker redirects');
    await context.close();
    // Guest-looking ID with real server data is never replaceable.
    const checkGuest=(id,origin=to)=>fetch(to+'/api/profile/unused-guest',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({deviceId:id})});
    assert.equal((await checkGuest(device,from)).status,403);
    assert.equal((await checkGuest('invalid')).status,400);
    assert.deepEqual(await (await checkGuest(device)).json(),{unused:false});
    assert.deepEqual(await (await checkGuest(crypto.randomUUID())).json(),{unused:true});
    console.log('PASS guest confirmation requires same origin and refuses an occupied server ID');
    const conflictContext=await browser.newContext();
    const conflict=await conflictContext.newPage();
    await conflict.goto(to+'/domain-migration');
    await conflict.evaluate(()=>localStorage.setItem('fpchat:device-id','different-existing-profile'));
    await conflict.goto(from+'/domain-migration');
    await conflict.getByRole('button',{name:'Переезжаем',exact:true}).waitFor();
    await conflict.evaluate(entries=>{for(const [key,value] of entries)localStorage.setItem(key,value);},data.entries);
    await conflict.getByRole('button',{name:'Переезжаем',exact:true}).click();
    await conflict.waitForURL(to+'/domain-migration',{timeout:30000});
    await conflict.getByRole('heading',{name:'Перенос приостановлен'}).waitFor({timeout:30000});
    assert.equal(await conflict.evaluate(()=>localStorage.getItem('fpchat:device-id')),'different-existing-profile');
    assert.equal(await conflict.evaluate(id=>localStorage.getItem('fpchat:room:'+id),publicId),null);
    const profiles=await conflictContext.storageState();
    assert(profiles.origins.find(o=>o.origin===from).localStorage.some(item=>item.name==='fpchat:room:'+publicId));
    await conflict.getByRole('button',{name:'Отмена',exact:true}).click();
    await conflict.waitForURL(from+'/',{timeout:20000});
    const paused=conflict.getByRole('dialog',{name:'FPChat переезжает!'});
    await paused.waitFor({timeout:30000});
    await paused.getByText('Предыдущий перенос не завершён.',{exact:false}).waitFor();
    await paused.getByRole('button',{name:'Позже'}).click();
    await conflict.waitForTimeout(1800);
    assert.equal(conflict.url(),from+'/');
    console.log('PASS conflict leaves both origins unchanged and returning after failure does not loop');
    await conflict.goto(from+'/domain-migration#retry');
    await conflict.getByRole('button',{name:'Переезжаем',exact:true}).click();
    await conflict.locator('.fp-conflict195').waitFor({timeout:30000});
    conflict.once('dialog',dialog=>dialog.accept());
    await conflict.locator('.fp-conflict195 .danger').click();
    await conflict.waitForURL(to+'/',{timeout:30000});
    assert.equal(await conflict.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    assert.equal(await conflict.evaluate(id=>JSON.parse(localStorage.getItem('fpchat:room:'+id)).secret,publicId),secret);
    console.log('PASS retry conflict and explicitly replace without a backup');
    await conflictContext.close();
    const noticeContext=await browser.newContext({viewport:{width:360,height:740}});
    // Reproduce a prior ordinary browser visit to the new domain before using
    // the old PWA on the same phone. No manual seeding on the receiving side.
    const visited=await noticeContext.newPage();
    await visited.goto(to+'/');await chooseGuestIfWelcome(visited);
    await visited.waitForFunction(()=>window.__fpBootReady169At,null,{timeout:20000});
    const guest=await visited.evaluate(()=>localStorage.getItem('fpchat:device-id'));
    assert(guest&&guest!==device);
    await visited.close();
    let checked=0,failedConfig=false;
    await noticeContext.route(to+'/api/profile/unused-guest',route=>{
      const body=route.request().postDataJSON();
      assert.equal(body.deviceId,guest);assert.match(body.guest,/^Гость-[0-9]{5}$/);checked++;
      if(checked===1)return route.abort('connectionreset');
      return route.continue();
    });
    await noticeContext.route(from+'/api/domain-migration/config',route=>{failedConfig=true;return route.abort();},{times:1});
    await noticeContext.addInitScript(({from,to,entries})=>{
      if(location.origin===from&&!localStorage.getItem('fpchat:device-id'))for(const [key,value] of entries)localStorage.setItem(key,value);
      if(location.origin===to)Object.defineProperty(navigator,'install',{configurable:true,value:undefined});
      if([from,to].includes(location.origin))Object.defineProperty(navigator,'standalone',{configurable:true,value:true});
      if(location.origin===to&&typeof Notification!=='undefined'){
        Object.defineProperty(Notification,'permission',{configurable:true,get:()=>'denied'});
        Notification.requestPermission=()=>{throw Error('denied permission must not be requested again');};
      }
    },{from,to,entries:data.entries});
    const noticePage=await noticeContext.newPage();
    const noticeErrors=[];noticePage.on('pageerror',e=>noticeErrors.push(e.message));
    await noticePage.goto(from+'/');
    if(process.env.FPCHAT_TEST_FORCE_195!=='1'){
      const popup=noticePage.getByRole('dialog',{name:'FPChat переезжает!'});
      await popup.waitFor({timeout:30000});
      assert(await popup.locator('[role=timer]').textContent());
      assert.equal(await popup.getByRole('button').count(),2);
      assert.equal(await popup.locator('[role=timer] b').count(),4);
      const initial=await popup.locator('[role=timer]').textContent();
      await noticePage.waitForFunction(value=>document.querySelector('[role=timer]').textContent!==value,initial,{timeout:4000});
      assert(await popup.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await popup.getByRole('button',{name:'Позже'}).click();
      await popup.waitFor({state:'hidden'});
      await noticePage.getByRole('button',{name:'FPChat переезжает — перейти'}).click();
      await popup.getByRole('button',{name:'Переезжаем'}).click();
    }
    await noticePage.waitForURL(to+'/',{timeout:45000});
    await noticePage.waitForFunction(()=>window.FPMediaSend170&&window.FPVoice&&!document.getElementById('bootHold152'),null,{timeout:30000});
    assert.equal(await noticePage.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    assert(failedConfig);assert.equal(checked,2);
    assert.equal(await noticePage.evaluate(id=>JSON.parse(localStorage.getItem('fpchat:room:'+id)).secret,publicId),secret);
    console.log('PASS automatic config retry and migration after ordinary destination visit, same browser');
    assert.equal(await noticePage.getByRole('dialog',{name:'FPChat переезжает!'}).count(),0);
    const setup2=noticePage.getByRole('dialog',{name:'Настройка FPChat'});
    await setup2.waitFor({timeout:20000});
    await setup2.getByText('Запрещено в настройках',{exact:true}).first().waitFor();
    const blockedSwitch=setup2.getByRole('switch',{name:'Уведомления'});
    assert.equal(await blockedSwitch.getAttribute('aria-checked'),'false');
    await blockedSwitch.click();
    assert(await setup2.getByRole('link',{name:'Открыть в браузере'}).isHidden());
    await setup2.getByRole('button',{name:'Позже'}).click();
    await noticePage.reload();await noticePage.waitForFunction(()=>window.__fpBootReady169At,{timeout:30000});
    assert.equal(await setup2.count(),0,'setup is not repeated after reload');
    await noticePage.waitForFunction(()=>window.__fpSettings131Installed);
    await noticePage.evaluate(()=>setView('settings'));
    await noticePage.locator('[data-open="notifications"]').waitFor();
    assert.equal(await noticePage.locator('[data-open="migration-setup"]').count(),0);
    await noticePage.locator('[data-open="about"]').click();
    assert.equal(await noticePage.locator('#fpInstallHost131 a').getAttribute('href'),to+'/?install=1');
    assert.deepEqual(noticeErrors,[]);
    console.log(process.env.FPCHAT_TEST_FORCE_195==='1'?'PASS deadline starts transfer without a click, no destination reminder':'PASS old-domain countdown, Later, reopen, one-click migration and no destination reminder');
    await noticeContext.close();
    const busyContext=await browser.newContext();
    const busyApp=await busyContext.newPage();
    const busyTransfer=await busyContext.newPage();
    // An app on destination prevents the handoff even while source is migrating.
    await busyApp.goto(to+'/');await chooseGuestIfWelcome(busyApp);await busyApp.waitForFunction(()=>window.__fpBootReady169At,{timeout:30000});
    await busyTransfer.goto(from+'/domain-migration');
    await busyTransfer.getByRole('button',{name:'Переезжаем',exact:true}).waitFor();
    await busyTransfer.evaluate(entries=>{for(const [key,value] of entries)localStorage.setItem(key,value);},data.entries);
    await busyTransfer.getByRole('button',{name:'Переезжаем',exact:true}).click();
    await busyTransfer.getByText('Закройте другие вкладки FPChat',{exact:false}).waitFor({timeout:20000});
    await busyTransfer.getByRole('link',{name:'Вернуться в FPChat'}).click();
    await busyTransfer.waitForURL(from+'/',{timeout:20000});
    const held=busyTransfer.getByRole('dialog',{name:'FPChat переезжает!'});await held.waitFor({timeout:25000});
    await held.getByText('Предыдущий перенос не завершён.',{exact:false}).waitFor();
    await held.getByRole('button',{name:'Позже'}).click();
    await busyTransfer.waitForTimeout(1400);
    assert.equal(busyTransfer.url(),from+'/','lock conflict must not loop');
    console.log('PASS active destination app blocks import, cancel returns without automatic loop');
    await busyTransfer.getByRole('button',{name:'FPChat переезжает — перейти'}).click();
    await held.getByRole('button',{name:'Переезжаем'}).click();
    await busyTransfer.getByText('Закройте другие вкладки FPChat',{exact:false}).waitFor({timeout:20000});
    await busyApp.close();
    await busyTransfer.waitForURL(to+'/',{timeout:20000});
    await busyTransfer.getByRole('dialog',{name:'Настройка FPChat'}).waitFor({timeout:20000});
    assert.equal(await busyTransfer.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    await busyContext.close();
    console.log('PASS migration resumes without another click after the other tab closes');
    // Simulate committed server operations whose responses are lost. A single
    // user action must still complete, with no duplicated room/participant/message.
    const db=new (require('better-sqlite3'))(path.join(tmp,'chat.sqlite'),{readonly:true});
    const counts=()=>Object.fromEntries(['rooms','participants','messages','push_subscriptions','device_push_subscriptions'].map(table=>[table,db.prepare('SELECT count(*) AS n FROM '+table).get().n]));
    const before=counts();
    const retryContext=await browser.newContext({serviceWorkers:'block'});
    await retryContext.addInitScript(({to})=>{
      if(location.origin!==to||location.pathname!=='/')return;
      window.__native195=[];
      Object.defineProperty(navigator,'install',{configurable:true,value:async(...args)=>{
        window.__native195.push({args,activated:navigator.userActivation.isActive,origin:location.origin});
        if(window.__native195.length===1)throw new DOMException('cancelled','AbortError');
        return {};
      }});
    },{to});
    const retryPage=await retryContext.newPage();
    await retryPage.goto(from+'/domain-migration');
    await retryPage.getByRole('button',{name:'Переезжаем',exact:true}).waitFor();
    await retryPage.evaluate(entries=>{for(const [key,value] of entries)localStorage.setItem(key,value);},data.entries);
    const lost=new Set(),attempts=new Map();
    await retryContext.route('**/api/domain-migration/**',async route=>{
      const step=new URL(route.request().url()).pathname.split('/').pop();
      if(!['start','prepare','upload','complete'].includes(step))return route.continue();
      attempts.set(step,(attempts.get(step)||0)+1);
      if(lost.has(step))return route.continue();
      const response=await route.fetch();assert(response.ok());lost.add(step);
      await route.abort('connectionreset');
    });
    let reachedConfig,releaseConfig;
    const configReached=new Promise(resolve=>reachedConfig=resolve),configGate=new Promise(resolve=>releaseConfig=resolve);
    await retryContext.route(to+'/api/domain-migration/config',async route=>{
      reachedConfig();await configGate;await route.abort().catch(()=>{});
    },{times:1});
    await retryPage.getByRole('button',{name:'Переезжаем',exact:true}).click();
    await configReached;
    const reloaded=retryPage.reload({waitUntil:'domcontentloaded'});releaseConfig();await reloaded;
    await retryPage.waitForURL(to+'/',{timeout:25000});
    assert.deepEqual([...lost].sort(),['complete','prepare','start','upload']);
    assert([...attempts.values()].every(count=>count===2));
    await retryPage.waitForFunction(()=>window.__fpBootReady169At,{timeout:20000});
    const nativeSetup=retryPage.getByRole('dialog',{name:'Настройка FPChat'});
    await nativeSetup.waitFor();
    assert.deepEqual(await retryPage.evaluate(()=>window.__native195),[]);
    await nativeSetup.getByRole('button',{name:'Позже'}).click();
    await retryPage.goto(to+'/?install=1');
    const installNative=retryPage.getByRole('button',{name:'Установить FPChat',exact:true});
    await installNative.click();
    await retryPage.getByText('Установка отложена.',{exact:false}).waitFor();
    assert.equal(await retryPage.evaluate(()=>localStorage.getItem('fpchat:pwa-installed')),null);
    await installNative.click();
    await retryPage.getByText('FPChat установлен.',{exact:false}).waitFor();
    assert.equal(await retryPage.evaluate(()=>typeof state),'undefined');
    assert.deepEqual(await retryPage.evaluate(()=>window.__native195),Array(2).fill({args:[],activated:true,origin:to}));
    assert.equal(await retryPage.evaluate(()=>localStorage.getItem('fpchat:pwa-installed')),'1');
    console.log('PASS feature-detected navigator.install requires a user click, cancels safely and installs the current origin only');
    await retryPage.getByRole('button',{name:'Открыть FPChat'}).click();
    await retryPage.waitForFunction(()=>window.__fpBootReady169At,null,{timeout:20000});
    await retryPage.evaluate(id=>openChat(id),publicId);
    await retryPage.getByText(messageText,{exact:true}).last().waitFor({timeout:20000});
    assert.equal(await retryPage.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    assert.deepEqual(counts(),before,'retry must not create server data');
    await retryContext.close();
    console.log('PASS lost start/prepare/upload/complete responses recover automatically: same device, history and server row counts');
    // Close the tab after start, prepare, upload and commit. Neither origin may
    // initialise the main app until the original operation has resumed.
    const interrupted=await browser.newContext({serviceWorkers:'block'});
    await interrupted.addInitScript(({from,entries})=>{
      if(location.origin===from&&!localStorage.getItem('fpchat:device-id'))
        for(const [key,value] of entries)localStorage.setItem(key,value);
    },{from,entries:data.entries});
    const intercept=async step=>{
      let seen,release;const accepted=new Promise(resolve=>seen=resolve),gate=new Promise(resolve=>release=resolve);
      const pattern='**/api/domain-migration/'+step;
      await interrupted.route(pattern,async route=>{
        const response=await route.fetch();assert(response.ok());seen();await gate;
        await route.abort().catch(()=>{});
      },{times:1});
      return {accepted,release};
    };
    const start=await intercept('start'),prepare=await intercept('prepare'),upload=await intercept('upload'),commit=await intercept('complete');
    let interruptedPage=await interrupted.newPage();
    await interruptedPage.goto(from+'/');
    if(process.env.FPCHAT_TEST_FORCE_195!=='1'){
      await interruptedPage.getByRole('button',{name:'Переезжаем'}).click({timeout:25000});
    }
    const waitAccepted=task=>Promise.race([task.accepted,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('operation not accepted')),25000);timer.unref();})]);
    await waitAccepted(start);
    await interruptedPage.close();start.release();
    interruptedPage=await interrupted.newPage();await interruptedPage.goto(from+'/');
    await waitAccepted(prepare);
    await interruptedPage.close();prepare.release();
    interruptedPage=await interrupted.newPage();await interruptedPage.goto(to+'/');
    await waitAccepted(upload);
    await interruptedPage.close();upload.release();
    interruptedPage=await interrupted.newPage();await interruptedPage.goto(from+'/');
    await waitAccepted(commit);
    await interruptedPage.close();commit.release();
    interruptedPage=await interrupted.newPage();await interruptedPage.goto(to+'/');
    await interruptedPage.waitForFunction(()=>window.__fpBootReady169At,{timeout:30000});
    assert.equal(interruptedPage.url(),to+'/');
    assert.equal(await interruptedPage.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    assert.equal(await interruptedPage.evaluate(()=>localStorage.getItem('fpchat:migration:flow:v1')),null);
    await interruptedPage.getByRole('button',{name:'Позже'}).click();
    await interruptedPage.evaluate(id=>openChat(id),publicId);
    await interruptedPage.getByText(messageText,{exact:true}).last().waitFor({timeout:20000});
    const reopened=await interrupted.newPage();await reopened.goto(from+'/');await reopened.waitForURL(to+'/',{timeout:20000});
    assert.equal(await reopened.getByRole('dialog',{name:'FPChat переезжает!'}).count(),0);
    const states=await interrupted.storageState();
    assert(states.origins.find(o=>o.origin===from).localStorage.some(item=>item.name==='fpchat:migration:completed:browser-test'));
    assert(states.origins.every(o=>!o.localStorage.some(item=>item.name==='fpchat:migration:flow:v1')));
    assert.deepEqual(counts(),before,'closing and reopening must not duplicate server data');
    // Send via the actual destination composer and check exactly one new row.
    const afterText='Сообщение после переезда';
    await interruptedPage.locator('#msgInput').fill(afterText);
    await interruptedPage.locator('#sendBtn').click();
    await interruptedPage.getByText(afterText,{exact:true}).last().waitFor({timeout:20000});
    const until=Date.now()+10000;
    while(counts().messages===before.messages&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,100));
    assert.deepEqual(counts(),{...before,messages:before.messages+1},'one actual send creates exactly one message and no other rows');
    await interruptedPage.reload();await interruptedPage.waitForFunction(()=>window.__fpBootReady169At,{timeout:25000});
    await interruptedPage.evaluate(id=>openChat(id),publicId);
    await interruptedPage.getByText(afterText,{exact:true}).last().waitFor({timeout:20000});
    assert.equal(counts().messages,before.messages+1,'reload does not duplicate the sent message');
    console.log('PASS actual send on new origin, exactly one database message, history after reload');

    await interrupted.close();db.close();
    console.log('PASS tab closed after start, prepare, upload and commit: reopen resumes existing transfer automatically, source receipt confirmed and temporary state removed');


  }finally{
    if(browser)await browser.close();
    if(server.exitCode===null){server.kill();await new Promise(resolve=>server.once('exit',resolve));}
    fs.rmSync(tmp,{recursive:true,force:true});
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
