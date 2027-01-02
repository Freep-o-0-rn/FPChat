'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';
run(async({newClient,origin,errors})=>{
  const owner=await newClient(),guest=await newClient(p=>p.setViewportSize({width:390,height:844}));
  await owner.goto(origin+'/account?mode=register');await wizard.fill(owner,'Group Owner','safeowner230','demo456','Какая была первая игра?','owner answer');
  await owner.click('button[type=submit]');await owner.waitForURL(origin+'/');await owner.waitForFunction(()=>window.FPGroups230?.enabled());
  const id=await owner.evaluate(async()=>{await FPGroupCrypto230.identity();const {group}=await FPGroupCrypto230.call('create',{title:'Security test',type:'open',history:'hidden'});await FPGroupCrypto230.prepareEpoch(group.id,group.membershipRevision);return group.id;});
  // Real verified modern guest enrollment. No account session in this page.
  const before=await guest.evaluate(async id=>{
    const principal=getOrCreateDeviceId();await FPAccount200.api('guest',{principal});const key=await FPGroupCrypto230.identity();
    const {group}=await FPGroupCrypto230.call('join',{id});await FPGroups230.refresh();return {principal,key:key.publicKey,memberId:group.me.id,floor:group.me.historyFloor,revision:group.membershipRevision};
  },id);
  const old=await owner.evaluate(async({id,revision})=>{
    if(!await FPGroupCrypto230.prepareEpoch(id,revision))throw Error('prepare');
    const clientId=crypto.randomUUID(),sealed=await FPGroupCrypto230.sealMessage(id,revision,clientId,'text',{text:'История гостя до регистрации'});
    return (await FPGroupCrypto230.call('thread/send',{id,epoch:revision,clientId,kind:'text',sealed})).message.id;
  },{id,revision:before.revision});
  await guest.evaluate(async id=>{if(!await FPGroups230.open(id))throw Error('open');},id);
  await guest.locator('.fp-g230-feed').getByText('История гостя до регистрации',{exact:true}).waitFor();
  await guest.locator('#groupMsgInput230').fill('Сохранить черновик при регистрации');
  await guest.waitForFunction(async id=>{const {draft}=await FPGroupCrypto230.call('thread/draft',{id});return !!draft?.sealed;},id);
  await guest.evaluate(id=>FPGroupCrypto230.call('thread/mute',{id,muted:true}),id);
  await guest.locator('#groupBack230').click();await guest.waitForFunction(()=>!FPGroups230.activeId());
  await guest.goto(origin+'/account?mode=register');
  await guest.getByRole('button',{name:'Перенести данные',exact:true}).waitFor();
  assert.match(await guest.locator('#summary').textContent(),/Групп — 1/);
  await wizard.fill(guest,'Guest Converted','safeguest230','demo456','Какая была первая игра?','guest answer');
  // Simulate stale compare-and-swap on registration (without changing server
  // state). A wrong previous wrapper must not commit an account or corrupt key.
  await guest.route('**/api/accounts200/register',async route=>{
    const body=route.request().postDataJSON();assert(body.groupUpgrade230?.identity?.previous);assert.equal(body.groupUpgrade230.drafts.length,1);
    body.groupUpgrade230.identity.previous='wrong';await route.continue({postData:JSON.stringify(body)});
  },{times:1});
  await guest.click('button[type=submit]');
  await guest.waitForFunction(()=>document.getElementById('status')?.textContent.includes('Исходный профиль не изменён'));
  assert.equal(await guest.evaluate(()=>localStorage.getItem('fpchat:account200')),null);
  await guest.click('button[type=submit]');await guest.waitForURL(origin+'/',{timeout:30000});
  await guest.waitForFunction(()=>window.FPGroups230?.enabled());
  const after=await guest.evaluate(async id=>{
    const key=await FPGroupCrypto230.identity(),{group}=await FPGroupCrypto230.call('info',{id});
    return {principal:getOrCreateDeviceId(),key:key.publicKey,memberId:group.me.id,floor:group.me.historyFloor,revision:group.membershipRevision,role:group.me.roleId,guest:group.me.guest,permissions:group.me.permissions};
  },id);
  assert.equal(after.principal,before.principal);assert.equal(after.key,before.key);assert.equal(after.memberId,before.memberId);assert.equal(after.floor,before.floor);assert(after.revision>before.revision);assert.equal(after.guest,false);assert.equal(after.role,'guest');assert(!after.permissions.includes('roles'));
  await guest.evaluate(id=>FPGroups230.open(id),id);
  await guest.locator('.fp-g230-feed').getByText('История гостя до регистрации',{exact:true}).waitFor();
  await guest.waitForFunction(()=>document.querySelector('#groupMsgInput230')?.value==='Сохранить черновик при регистрации');
  assert.equal(await guest.evaluate(async id=>!!(await FPGroupCrypto230.call('thread/sync',{id})).preview.muted,id),true);
  // A new browser must open the original encrypted history using account recovery,
  // not the old guest browser's non-extractable IndexedDB key.
  const second=await newClient();await second.goto(origin+'/account?mode=login');await second.fill('#login','safeguest230');await second.fill('#password','demo456');await second.getByRole('button',{name:'Войти',exact:true}).click();
  await second.fill('#answer','guest answer');await second.getByRole('button',{name:'Открыть чаты'}).click();await second.waitForURL(origin+'/');await second.waitForFunction(()=>window.FPGroups230?.enabled());
  await second.evaluate(id=>FPGroups230.open(id),id);
  await second.locator('.fp-g230-feed').getByText('История гостя до регистрации',{exact:true}).waitFor();
  await second.waitForFunction(()=>document.querySelector('#groupMsgInput230')?.value==='Сохранить черновик при регистрации');
  assert.equal(await second.evaluate(async()=> (await FPGroupCrypto230.identity()).publicKey),before.key);
  await second.evaluate(id=>FPNotification181.setChatMuted({groupId:id,muted:false}),id);
  await guest.waitForFunction(async id=>!(await FPGroupCrypto230.call('thread/sync',{id})).preview.muted,id);
  console.log('PASS 230.0.21 real guest migration: rollback on stale wrapper, unchanged ECDH identity, original messages, draft, restrictions, key rotation and two device mute');
  // Simulated service-worker messages and notification URL, not real provider delivery.
  await guest.locator('#groupBack230').click();await guest.waitForFunction(()=>!FPGroups230.activeId());
  await guest.evaluate(({id,old})=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'open-group230',groupId:id,messageId:old,recipient218:crypto.randomUUID()}})),{id,old});
  assert.equal(await guest.evaluate(()=>FPGroups230.activeId()),null);
  await guest.evaluate(({id,old,recipient218})=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'open-group230',groupId:id,messageId:old,recipient218}})),{id,old,recipient218:before.principal});
  await guest.locator('.fp-g230-feed').getByText('История гостя до регистрации',{exact:true}).waitFor();
  await guest.locator('#groupBack230').click();await guest.waitForFunction(()=>!FPGroups230.activeId());
  await guest.goto(origin+'/?group230='+id+'&groupMessage230='+old+'#fpPushRecipient='+before.principal);
  await guest.locator('.fp-g230-feed').getByText('История гостя до регистрации',{exact:true}).waitFor();
  await guest.waitForFunction(()=>!FPAccount200.readPush218());
  console.log('PASS 230.0.21 group notification target: foreign recipient ignored, warm service-worker navigation, cold URL');
  await guest.locator('#groupBack230').click();await guest.waitForFunction(()=>!FPGroups230.activeId());
  for(const mode206 of ['direct','private']){
    const room=await guest.evaluate(async mode206=>{
      const deviceId=getOrCreateDeviceId(),secret='security230-'+crypto.randomUUID();
      const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret),response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Guest Converted',roomSecret:secret,mode206,...recovery})}),data=await response.json();
      if(!response.ok)throw Error(JSON.stringify(data));STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId,mode206:data.mode206,inviteLink:data.inviteLink});upsertChat(data.publicId,{mode206});
      return data.publicId;
    },mode206);
    assert(await guest.evaluate(roomId=>FPNotification181.setChatMuted({roomId,muted:true}),room));
    // Mute works even without a VAPID key or browser push permission.
    assert.equal(await guest.evaluate(async roomId=>(await (await fetch('/api/push/mute-room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId,deviceId:getOrCreateDeviceId()})})).json()).muted,room),true);
    assert(await guest.evaluate(roomId=>FPNotification181.setChatMuted({roomId,muted:false}),room));
    // Fail an actual network write, then replay the owner-scoped pending value.
    await guest.route('**/api/push/mute-room',route=>route.abort(),{times:1});
    assert.equal(await guest.evaluate(roomId=>FPNotification181.setChatMuted({roomId,muted:true}),room),false);
    await guest.evaluate(()=>FPNotification181.reconcileRoomMutes());
    assert.equal(await guest.evaluate(async roomId=>(await (await fetch('/api/push/mute-room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId,deviceId:getOrCreateDeviceId()})})).json()).muted,room),true);
  }
  console.log('PASS 230.0.21 direct/private mute without VAPID and retry after network failure');
  // Shared encrypted media cache: a late fetch cannot refill after clear, and
  // a cached group object never bypasses fresh authorization. Key DB unaffected.
  const cache=await second.evaluate(async()=>{
    const s=FPStorage167,id=crypto.randomUUID(),live=()=>true;
    await s.groupCipher230({attachmentId:id,kind:'image',authorize:async()=>{},download:async()=> 'encrypted-only',current:live});
    let rejected=false;try{await s.groupCipher230({attachmentId:id,kind:'image',authorize:async()=>{throw Error('revoked');},download:async()=>{throw Error('unexpected network');},current:live});}catch{rejected=true;}
    let release,started;const waiting=new Promise(r=>started=r);
    const late=s.groupCipher230({attachmentId:crypto.randomUUID(),kind:'image',authorize:async()=>{},download:()=>{started();return new Promise(r=>release=r);},current:live}).then(()=>false,()=>true);
    await waiting;const cleared=await s.clearCache(['image']);release('late encrypted bytes');const cancelled=await late;
    const keys=(await (await caches.open(s.cacheName)).keys()).filter(r=>r.url.includes('/__fpchat_cache230/'));
    return {rejected,cancelled,count:keys.length,deleted:cleared.deleted};
  });
  assert(cache.rejected&&cache.cancelled&&cache.count===0&&cache.deleted>=1);
  assert.equal(await second.evaluate(async()=> (await FPGroupCrypto230.identity()).publicKey),before.key);
  console.log('PASS 230.0.21 group ciphertext cache selective clear, late write cancellation, mandatory authorization and preserved identity');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
