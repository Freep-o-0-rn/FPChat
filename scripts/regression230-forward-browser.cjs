'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';
run(async({newClient,origin,errors})=>{
  async function registered(name,username){
    const p=await newClient(async x=>{await x.setViewportSize({width:390,height:844});await x.route("**/api/stickers221/klipy-config",r=>r.fulfill({json:{enabled:false}}));});
    await p.goto(origin+'/account?mode=register');
    await wizard.fill(p,name,username,'demo456','Какая была первая игра?','тестовая фраза');
    await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
    await p.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
    return p;
  }
  const a=await registered('AttachOwner','attachowner230'),b=await registered('AttachMember','attachmember230');
  const call=(p,route,body={})=>p.evaluate(({route,body})=>FPGroupCrypto230.call(route,body),{route,body});
  // Register both ECDH identities, then join/open through the real group view.
  await a.evaluate(()=>FPGroupCrypto230.identity().then(()=>true));
  await b.evaluate(()=>FPGroupCrypto230.identity().then(()=>true));
  const group=(await call(a,'create',{title:'Вложения 230',type:'open',history:'hidden'})).group,id=group.id;
  await call(b,'join',{id});

  const other=(await call(a,'create',{title:'Другая группа',type:'open',history:'hidden'})).group;
  await call(b,'join',{id:other.id});
  await a.evaluate(()=>FPGroups230.refresh());
  for(const p of [a,b]){
    p.on('pageerror',e=>console.log('page error',e.message));
    p.on('response',async r=>{if(!r.ok()&&/forward21|thread.send|attachment.upload|media.upload/.test(r.url()))console.log('response',r.status(),(await r.json().catch(()=>({}))).code);});
    p.setDefaultTimeout(20000);
  }
  const create=label=>a.evaluate(async label=>{
   const deviceId=getOrCreateDeviceId(),secret='forward214-'+crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Original214',roomSecret:secret,mode206:label.startsWith('Direct')?'direct':'private',...recovery})});
   const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));
   STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink,mode206:d.mode206});state.roomNames[d.publicId]=label;STORAGE.set(STORAGE.roomNames,state.roomNames);upsertChat(d.publicId,{mode206:d.mode206});
   return {roomId:d.publicId,deviceId,inviteLink:d.inviteLink};
 },label);
 const join=fixture=>b.evaluate(async invite=>{
   const deviceId=getOrCreateDeviceId(),code=invite.split('/i/')[1].split(/[?#]/)[0];
   const r=await fetch('/api/invites/'+code+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Receiver214'})});
   const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));
   STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});return deviceId;
 },fixture.inviteLink);
  const direct=await create('Direct230'),priv=await create('Private230'),direct2=await create('DirectSecond230'),priv2=await create('PrivateSecond230');await join(priv);
  const open=async(page,room)=>{await page.evaluate(id=>openChat(id),room.roomId);await page.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&state.ws?.readyState===1,room.roomId);};
  const openGroup=async(page,g)=>{await page.evaluate(id=>FPGroups230.open(id),g.id);await page.waitForFunction(()=>document.querySelector('#groupSendForm230')?.dataset.groupReady230==='1');};
  const button=name=>a.getByRole('button',{name,exact:true});
  const message=(page,t)=>page.locator('#messages .msg,.fp-g230-feed .fp-g230-message').filter({has:page.getByText(t,{exact:true})});
  const pick=async text=>{
    const row=message(a,text).last();
    await (text==='ChecklistForward230'?row.locator('.message-text'):row.locator('.bubble')).click({button:'right'});
    await button('Переслать').click();await a.locator('.fp-forward214-overlay').waitFor();
  };
  const target=async label=>{
    await a.locator('.fp-fwd214-list').getByRole('button',{name:label,exact:true}).click();
    await a.locator('.fp-forward214-overlay .primary').click();
    await a.locator('.fp-fwd214-bar').waitFor();
  };
  const finish=async()=>{
    await a.locator('#groupSendBtn230,#sendBtn').click();
    await a.waitForFunction(()=>!localStorage.getItem('fpchat:forward214')||document.querySelector('#fp-fwd214-dock')?.textContent.includes('приостановлена'));
    if(await a.evaluate(()=>!!localStorage.getItem('fpchat:forward214'))){
      await a.locator('#fp-fwd214-dock button').click();
      throw Error(await a.locator('.fp-fwd214-job').innerText());
    }
  };
  // Simulate a legacy private room whose local list lost mode206.
  await open(a,direct);await open(b,priv);
  const stamp=await a.evaluate(()=>{
    window.listFlash=0;
    new MutationObserver(rs=>{for(const r of rs)if(r.oldValue==='list')window.listFlash++;}).observe(document.querySelector('#appRoot'),{attributes:true,attributeFilter:['data-pane'],attributeOldValue:true});
    return performance.timeOrigin;
  });
  await a.fill('#msgInput','ForwardText230');await a.click('#sendBtn');
  await message(a,'ForwardText230').waitFor();
  await pick('ForwardText230');await button('Отменить пересылку').click();await a.locator('.fp-forward214-overlay').waitFor({state:'detached'});
  await pick('ForwardText230');await target('Private230');
  await a.route('**/forward214/send',async route=>{const r=await route.fetch();assert.equal(r.ok(),true);await route.abort();},{times:1});
  await finish();
  assert(await b.evaluate(()=>STORAGE.get(STORAGE.roomState(state.roomId)).mode206==='private'&&JSON.parse(state.ws.lastClientState2011).local206.includes(state.roomId)));
  await message(b,'ForwardText230').waitFor();
  assert.equal(await message(b,'ForwardText230').count(),1);
  await message(a,'ForwardText230').waitFor();
  console.log('PASS 230 registered direct to private after cancel, both clients see text');
  const png=await a.evaluate(()=>{const c=document.createElement('canvas');c.width=46;c.height=32;c.getContext('2d').fillRect(0,0,46,32);return c.toDataURL().split(',')[1];});
  await a.locator('#mediaFileInput').setInputFiles({name:'original.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await a.locator('.media-caption-input').fill('Photo230');await a.locator('.media-send-btn').click();
  await message(a,'Photo230').waitFor();
  await pick('Photo230');await target('Direct230');
  // Simulate expiry of a pending attachment between upload and commit.
  await a.route('**/forward214/send',async route=>{
    const {mediaIds,deviceId}=route.request().postDataJSON();
    const resp=await a.request.delete(origin+'/api/rooms/'+direct.roomId+'/media/pending',{headers:{origin},data:{deviceId,mediaIds}});
    assert(resp.ok());assert.equal((await resp.json()).deleted,1);await route.continue();
  },{times:1});
  await finish();
  await message(a,'Photo230').locator('img.media-thumb').waitFor();
  console.log('PASS 230 private to direct photo with caption');
  await pick('Photo230');await target(group.title);await finish();
  await openGroup(b,group);
  await message(b,'Photo230').locator('img.fp-g230-image').waitFor();
  // The inline image is an intentionally compressed thumbnail; verify
  // the original through the same viewer/download path used by users.
  await message(b,'Photo230').locator('img.fp-g230-image').click();
  const viewer=b.locator('#mediaViewerRoot .fp-gallery134');
  await viewer.locator('[data-slot=current] img').waitFor();
  const [download]=await Promise.all([b.waitForEvent('download'),viewer.locator('[data-action=download]').click()]);
  const image=require('node:fs').readFileSync(await download.path());
  await viewer.getByRole('button',{name:'Закрыть',exact:true}).click();
  assert.deepEqual(Buffer.from(image),Buffer.from(png,'base64'));
  console.log('PASS 230 direct to group, authorized original image bytes');
  await a.fill('#groupMsgInput230','GroupText230');await a.click('#groupSendBtn230');
  await message(a,'GroupText230').waitFor();
  await pick('GroupText230');await target(other.title);await finish();
  await message(a,'GroupText230').waitFor();
  await a.evaluate(()=>{window.savedFeed=document.querySelector('.fp-g230-feed');});
  await openGroup(a,other);
  assert(await a.evaluate(()=>window.savedFeed===document.querySelector('.fp-g230-feed')));
  console.log('PASS 230 group to group and repeat open retains feed');
  await pick('GroupText230');await target('Private230');await finish();
  await message(a,'GroupText230').waitFor();
  await openGroup(a,group);await message(a,'Photo230').waitFor();
  await pick('Photo230');await target('Private230');await finish();
  await open(b,priv);await message(b,'Photo230').nth(1).locator('img.media-thumb').waitFor();
  assert.equal(await a.evaluate(()=>performance.timeOrigin),stamp);
  assert.equal(await a.evaluate(()=>window.listFlash),0);
  console.log('PASS 230 group to private text and media, no list transitions or reload');
  // The author can revoke permission after a forwarding draft was prepared.
  const sourceId=Number(await message(a,'GroupText230').getAttribute('data-message-id'));
  const policy=blocked=>a.evaluate(async blocked=>{
    const r=await fetch('/api/profile/messages215',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:getOrCreateDeviceId(),blockForwarding:blocked})});
    return r.ok;
  },blocked);
  assert(await policy(true));
  const groupRow=(await call(b,'thread/sync',{id})).messages.find(m=>m.kind==='text'&&m.author.name==='AttachOwner');
  assert(groupRow&&!groupRow.canForward);
  const denied=await b.evaluate(async ({groupId,messageId})=>{
    const body={deviceId:getOrCreateDeviceId(),clientMessageId:crypto.randomUUID(),messageType:'text',...await encryptText('Denied',state.key),
      forward:await encryptText(JSON.stringify({v:1,hidden:true}),state.key),forwardSource215:{groupId,messageId,principal:getOrCreateDeviceId()}};
    return (await (await fetch('/api/rooms/'+state.roomId+'/forward214/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).json()).code;
  },{groupId:id,messageId:groupRow.id});
  assert.equal(denied,'GROUP_FORWARD_FORBIDDEN');
  const deniedReverse=await b.evaluate(async ({id,sourceId,roomId})=>{
    const epoch=(await FPGroupCrypto230.call('info',{id})).group.membershipRevision;
    await FPGroupCrypto230.fetchKeys(id,[epoch]);const clientId=crypto.randomUUID();
    const sealed=await FPGroupCrypto230.sealMessage(id,epoch,clientId,'text',{text:'Denied'});
    try{await FPGroupCrypto230.call('thread/send',{id,clientId,epoch,sealed,kind:'text',forward:{roomId,messageId:sourceId,deviceId:getOrCreateDeviceId()}});}
    catch(e){return e.message;}
  },{id,sourceId,roomId:priv.roomId});
  assert.equal(deniedReverse,'GROUP_FORWARD_FORBIDDEN');
  console.log('PASS 230 privacy rechecked on both transports for existing messages');
  assert(await policy(false));
  // Complete the missing edges via the same context -> picker -> draft -> send flow.
  await open(a,direct);await a.fill('#msgInput','MatrixDirect230');await a.click('#sendBtn');
  await message(a,'MatrixDirect230').waitFor();
  await pick('MatrixDirect230');await target('DirectSecond230');await finish();
  await message(a,'MatrixDirect230').waitFor();console.log('PASS 230 direct to direct');
  await open(a,priv);await a.fill('#msgInput','MatrixPrivate230');await a.click('#sendBtn');
  await message(a,'MatrixPrivate230').waitFor();
  await pick('MatrixPrivate230');await target('PrivateSecond230');await finish();
  await message(a,'MatrixPrivate230').waitFor();console.log('PASS 230 private to private');
  await pick('MatrixPrivate230');await target(group.title);await finish();
  await message(a,'MatrixPrivate230').waitFor();console.log('PASS 230 private to group');
  await pick('MatrixPrivate230');await target('DirectSecond230');await finish();
  await message(a,'MatrixPrivate230').waitFor();console.log('PASS 230 group to direct');
  // Group multi-selection reuses the room selection bar and the same forwarding draft.
  await openGroup(a,group);
  await message(a,'MatrixPrivate230').waitFor();await message(a,'GroupText230').waitFor();
  await message(a,'MatrixPrivate230').locator('.bubble').click({button:'right'});
  await button('Выбрать').click();await a.locator('.message-selection-topbar').waitFor();
  await message(a,'GroupText230').locator('.bubble').click();
  assert.equal(await a.locator('.message-selection-count').innerText(),'Выбрано 2');
  await a.locator('.message-selection-forward214').click();await a.locator('.fp-forward214-overlay').waitFor();
  await target('PrivateSecond230');await finish();
  await message(a,'GroupText230').waitFor();
  assert.equal(await message(a,'MatrixPrivate230').count(),2);
  console.log('PASS 230 group multi-selection uses common forwarding bar and destination');
  await openGroup(a,group);
  await a.fill('#groupMsgInput230','GroupAck230');await a.click('#groupSendBtn230');
  await message(a,'GroupAck230').waitFor();
  await pick('GroupAck230');await target(other.title);
  await a.route('**/groups230/thread/send',async route=>{
    const response=await route.fetch();assert(response.ok());await route.abort();
  },{times:1});
  await a.click('#groupSendBtn230');
  await a.getByRole('button',{name:/Пересылка приостановлена/}).waitFor();
  await a.getByRole('button',{name:/Пересылка приостановлена/}).click();
  await a.getByRole('button',{name:'Повторить оставшиеся'}).click();
  await a.waitForFunction(()=>!localStorage.getItem('fpchat:forward214'));
  await message(a,'GroupAck230').waitFor();
  assert.equal(await message(a,'GroupAck230').count(),1);
  console.log('PASS 230 group lost ACK retry preserves the client ID and avoids duplicates');
  // Exercise encrypted original links from both destination types.
  await openGroup(a,group);
  await a.fill('#groupMsgInput230','OriginalJump230');await a.click('#groupSendBtn230');
  await message(a,'OriginalJump230').waitFor();
  await pick('OriginalJump230');await target('DirectSecond230');await finish();
  const copy=message(a,'OriginalJump230');
  await copy.getByRole('button',{name:'Перейти к исходному сообщению'}).click();
  await a.waitForFunction(id=>FPGroups230.activeId()===id,group.id);
  await message(a,'OriginalJump230').waitFor();
  console.log('PASS 230.0.17 group original jump from a room');
  // Create a real encrypted checklist in a room using its existing API, then
  // select the shared context action and copy it to a group and back.
  await open(a,direct);
  await a.evaluate(async()=>{
    const deviceId=STORAGE.get(STORAGE.roomState(state.roomId)).deviceId;
    const r=await fetch('/api/rooms/'+state.roomId+'/checklists',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      deviceId,clientMessageId:crypto.randomUUID(),title:await encryptText('ChecklistForward230',state.key),mode:'shared',
      items:[{id:crypto.randomUUID(),...await encryptText('Checklist item 230',state.key)}]})});
    if(!r.ok)throw Error(await r.text());
  });
  await message(a,'ChecklistForward230').waitFor();
  await pick('ChecklistForward230');await target(group.title);await finish();
  await message(a,'ChecklistForward230').getByText('Checklist item 230',{exact:true}).waitFor();
  await pick('ChecklistForward230');await target('PrivateSecond230');await finish();
  await message(a,'ChecklistForward230').getByText('Checklist item 230',{exact:true}).waitFor();
  console.log('PASS 230.0.17 checklist decrypted and copied through both transports');

  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
