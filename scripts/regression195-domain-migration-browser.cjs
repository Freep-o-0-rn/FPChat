'use strict';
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
  const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,
    APP_HOST:'127.0.0.1',APP_PORT:String(port),DATABASE_PATH:path.join(tmp,'chat.sqlite'),
    FPCHAT_UPLOAD_DIR:path.join(tmp,'uploads'),VAPID_PUBLIC_KEY:'',VAPID_PRIVATE_KEY:'',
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
    const page=await context.newPage();
    const errors=[],requests=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',request=>{if(request.url().includes('domain-migration'))requests.push({url:request.url(),body:request.postData()});});
    await page.goto(from+'/domain-migration');
    await page.getByRole('button',{name:'Переехать',exact:true}).waitFor();
    const data=await page.evaluate(({id,device,secret,inviteLink})=>{
      localStorage.setItem('fpchat:device-id',device);
      localStorage.setItem('fpchat:room:'+id,JSON.stringify({deviceId:device,secret,recoveryCode:'R-LOCAL-TEST',inviteLink}));
      localStorage.setItem('fpchat:active-chats',JSON.stringify([{roomId:id,lastMessage:'test preview'}]));
      localStorage.setItem('fpchat:nick','Migration test');
      localStorage.setItem('fpchat:theme','dark');localStorage.setItem('fpchat:map-theme','light');
      localStorage.setItem('fpchat:notification-prompted','1');localStorage.setItem('fpchat:pwa-installed','1');
      return FPDomainMigrationContract195.capture(localStorage);
    },{id:publicId,device,secret,inviteLink});
    await page.getByRole('button',{name:'Переехать',exact:true}).click();
    await page.waitForURL(to+'/domain-migration',{timeout:25000});
    await page.getByRole('heading',{name:'Переезд завершён'}).waitFor({timeout:30000});
    assert.deepEqual(await page.evaluate(()=>FPDomainMigrationContract195.capture(localStorage)),data);
    assert.equal(await page.evaluate(()=>localStorage.getItem('fpchat:notification-prompted')),null);
    assert.equal(await page.evaluate(()=>localStorage.getItem('fpchat:pwa-installed')),null);
    for(const request of requests){
      assert(!request.url.includes(secret));
      assert(!request.body?.includes(secret));
      assert(!request.url.includes('R-LOCAL-TEST'));
      assert(!request.body?.includes('R-LOCAL-TEST'));
      assert(!request.url.includes('#'),'fragment ticket must not be part of HTTP requests');
    }
    await page.getByRole('button',{name:'Открыть FPChat'}).click();
    await page.waitForURL(to+'/',{timeout:30000});
    await page.waitForFunction(()=>window.FPMediaSend170&&window.FPVoice&&!document.getElementById('bootHold152'),{timeout:25000});
    assert.equal(await page.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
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
    console.log('PASS same-tab transfer across independent origins, ciphertext-only relay, target app opens original room, source retained and completed marker redirects');
    await context.close();
    const conflictContext=await browser.newContext();
    const conflict=await conflictContext.newPage();
    await conflict.goto(to+'/domain-migration');
    await conflict.evaluate(()=>localStorage.setItem('fpchat:device-id','different-existing-profile'));
    await conflict.goto(from+'/domain-migration');
    await conflict.getByRole('button',{name:'Переехать',exact:true}).waitFor();
    await conflict.evaluate(entries=>{for(const [key,value] of entries)localStorage.setItem(key,value);},data.entries);
    await conflict.getByRole('button',{name:'Переехать',exact:true}).click();
    await conflict.waitForURL(to+'/domain-migration',{timeout:30000});
    await conflict.getByRole('heading',{name:'Перенос приостановлен'}).waitFor({timeout:30000});
    assert.equal(await conflict.evaluate(()=>localStorage.getItem('fpchat:device-id')),'different-existing-profile');
    assert.equal(await conflict.evaluate(id=>localStorage.getItem('fpchat:room:'+id),publicId),null);
    const profiles=await conflictContext.storageState();
    assert(profiles.origins.find(o=>o.origin===from).localStorage.some(item=>item.name==='fpchat:room:'+publicId));
    await conflict.getByRole('link',{name:'Вернуться в FPChat'}).click();
    await conflict.waitForURL(from+'/',{timeout:20000});
    const paused=conflict.getByRole('dialog',{name:'FPChat переезжает!'});
    await paused.waitFor({timeout:30000});
    await paused.getByText('Предыдущий перенос не завершён.',{exact:false}).waitFor();
    await paused.getByRole('button',{name:'Позже'}).click();
    await conflict.waitForTimeout(1800);
    assert.equal(conflict.url(),from+'/');
    console.log('PASS conflict leaves both origins unchanged and returning after failure does not loop');
    await conflictContext.close();
    const noticeContext=await browser.newContext({viewport:{width:360,height:740}});
    await noticeContext.addInitScript(({from,entries})=>{
      if(location.origin===from&&!localStorage.getItem('fpchat:device-id'))for(const [key,value] of entries)localStorage.setItem(key,value);
    },{from,entries:data.entries});
    const noticePage=await noticeContext.newPage();
    const noticeErrors=[];noticePage.on('pageerror',e=>noticeErrors.push(e.message));
    await noticePage.goto(from+'/');
    if(process.env.FPCHAT_TEST_FORCE_195!=='1'){
      const popup=noticePage.getByRole('dialog',{name:'FPChat переезжает!'});
      await popup.waitFor({timeout:30000});
      assert(await popup.locator('[role=timer]').textContent());
      assert(await popup.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await popup.getByRole('button',{name:'Позже'}).click();
      await popup.waitFor({state:'hidden'});
      await noticePage.getByRole('button',{name:'FPChat переезжает — перейти'}).click();
      await popup.getByRole('button',{name:'Переехать сейчас'}).click();
    }
    await noticePage.waitForURL(to+'/',{timeout:45000});
    await noticePage.waitForFunction(()=>window.FPMediaSend170&&window.FPVoice&&!document.getElementById('bootHold152'),null,{timeout:30000});
    assert.equal(await noticePage.evaluate(()=>localStorage.getItem('fpchat:device-id')),device);
    assert.equal(await noticePage.getByRole('dialog',{name:'FPChat переезжает!'}).count(),0);
    assert.deepEqual(noticeErrors,[]);
    console.log(process.env.FPCHAT_TEST_FORCE_195==='1'?'PASS deadline starts transfer without a click, no destination reminder':'PASS old-domain countdown, Later, reopen, one-click migration and no destination reminder');
    await noticeContext.close();
  }finally{
    if(browser)await browser.close();
    if(server.exitCode===null){server.kill();await new Promise(resolve=>server.once('exit',resolve));}
    fs.rmSync(tmp,{recursive:true,force:true});
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
