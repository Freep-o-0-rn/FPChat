'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const Database=require('better-sqlite3');
const path=require('node:path');
const ready=p=>p.waitForFunction(()=>window.FPContacts201&&window.FPAccount200&&window.FPChatAvatars206&&!document.getElementById('bootHold152'));
const api=(p,method,body)=>p.evaluate(({method,body})=>FPAccount200.api(method,body),{method,body});
async function register(p,origin,name,login,transfer=false){
  await p.goto(origin+'/account?mode=register');
  if(transfer)await p.getByRole('button',{name:'Перенести данные',exact:true}).click();
  await p.fill('#name',name);await p.fill('#login',login);await p.fill('#newPassword','demo456');await p.fill('#repeat','demo456');
  await p.fill('#question','Какая была первая игра?');await p.fill('#answer','отдельная тестовая фраза');
  await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});await ready(p);
}
function photo(color){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,64,64);return c.toDataURL('image/jpeg');}
async function makeRoom(a,b,mode,legacy=false){
  const r=await a.evaluate(async({mode,legacy})=>{
    const deviceId=legacy?crypto.randomUUID():getOrCreateDeviceId(),secret=crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const response=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,...(mode?{mode206:mode}:{}),...recovery})});
    const data=await response.json();if(!data.publicId)throw Error(JSON.stringify(data));
    STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId,mode206:mode});upsertChat(data.publicId,{mode206:mode});return {id:data.publicId,invite:data.inviteLink};
  },{mode,legacy});
  await b.evaluate(async({r,mode,legacy})=>{
    const deviceId=legacy?crypto.randomUUID():getOrCreateDeviceId();
    const data=await(await fetch('/api/invites/'+r.invite.split('/i/')[1]+'/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick})})).json();
    if(!data.roomSecret)throw Error(JSON.stringify(data));
    STORAGE.set(STORAGE.roomState(r.id),{secret:data.roomSecret,deviceId,mode206:mode});upsertChat(r.id,{mode206:mode});
  },{r,mode,legacy});
  return r.id;
}
const open=async(p,id)=>{await p.evaluate(id=>openChat(id),id);await p.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id,id);};
const goBack=p=>p.evaluate(()=>showChatsList());
const face=(p,id,photo)=>p.waitForFunction(({id,photo})=>document.querySelector('[data-room-id="'+id+'"] .p-row206 img')?.getAttribute('src')===photo,{id,photo});
run(async({newClient,origin,temp,errors})=>{
  const a=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const b=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const c=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const legacy=await makeRoom(c,b,undefined,true);
  await register(b,origin,'Иван','ivan201one',true);
  await register(a,origin,'Александр','alex201one');
  const direct=await makeRoom(a,b,'direct');
  const priv=await makeRoom(a,b,'private-sync');
  await Promise.all([a,b].map(p=>p.evaluate(()=>ensureWsConnected(getOrCreateDeviceId()))));
  const first=await a.evaluate(photo,'#5163ac'),next=await a.evaluate(photo,'#44ae87');
  await api(a,'avatar-photo201',{photo:first});
  await a.evaluate(async({id,photo})=>{await FPChatAvatars206.setRoomPhoto(id,new File([await(await fetch(photo)).blob()],'room.jpg',{type:'image/jpeg'}));},{id:priv,photo:first});
  await face(b,direct,first);
  await b.waitForFunction(id=>!!document.querySelector('[data-room-id="'+id+'"] .p-row206 img'),priv);
  await b.evaluate(({direct,priv})=>{
    window.savedSocket2011=state.ws;window.savedRow2011=document.querySelector('[data-room-id="'+direct+'"] .p-row206');
    window.savedPrivate2011=document.querySelector('[data-room-id="'+priv+'"] .p-row206 img');
  },{direct,priv});
  let sockets=0,navigations=0,faces=0;
  b.on('websocket',()=>sockets++);b.on('framenavigated',f=>{if(f===b.mainFrame())navigations++;});
  b.on('request',r=>{if(r.url().endsWith('/room-faces201'))faces++;});
  await b.evaluate(async id=>{const [a,b]=await Promise.all([getRoomKey(id),getRoomKey(id)]);if(a!==b)throw Error('key derivation duplicated');window.key2011=a;},direct);
  // Same ciphertext may reuse the existing MessageStore's verified text,
  // but a different key or ciphertext never qualifies.
  await open(a,direct);
  await a.evaluate(async id=>{
    const key=await getRoomKey(id),enc=await encryptText('cached text',key);
    state.ws.send(JSON.stringify({type:'message:send',roomId:id,clientMessageId:crypto.randomUUID(),...enc}));
  },direct);
  await b.waitForFunction(id=>state.chats.some(c=>c.roomId===id&&c.lastMessage==='cached text'),direct);
  await open(b,direct);
  assert(await b.evaluate(async id=>{
    const msg=[...document.querySelectorAll('#messages .msg[data-message-id]')].map(n=>FPMessageStore172.get(id,Number(n.dataset.messageId))).find(r=>r?.text==='cached text')?.raw;
    const key=await getRoomKey(id);
    return !!msg&&FPMessageStore172.cachedPlaintext(id,msg,key)==='cached text'&&
      FPMessageStore172.cachedPlaintext(id,{...msg,iv:'different'},key)===null&&
      FPMessageStore172.cachedPlaintext(id,msg,await deriveKey('different'))===null;
  },direct));
  await goBack(b);
  console.log('PASS authorised history reuses verified plaintext only for exact key and ciphertext');
  const before=faces;
  for(let i=0;i<3;i++){
    await open(b,direct);
    assert(await b.evaluate(({id,photo})=>document.querySelector('.p-header206 img')?.getAttribute('src')===photo&&state.ws===window.savedSocket2011&&window.key2011===roomKeyCache.get(id).key,{id:direct,photo:first}));
    await goBack(b);await face(b,direct,first);
    assert(await b.evaluate(id=>document.querySelector('[data-room-id="'+id+'"] .p-row206')===window.savedRow2011,direct));
  }
  assert.equal(sockets,0);assert.equal(navigations,0);assert(faces-before<=1,'warm navigation repeatedly fetches faces');
  console.log('PASS warm navigation: same WebSocket, same row/avatar, cached key, no page reload and no repeated face requests');

  // Incoming old-room message must be acknowledged without taking the active
  // direct chat's socket. A real legacy participant sends to the imported ID.
  await open(b,direct);await open(c,legacy);
  const db=new Database(path.join(temp,'test.sqlite'));
  try{
    await c.evaluate(async id=>{
      const info=STORAGE.get(STORAGE.roomState(id)),key=await getRoomKey(id),enc=await encryptText('legacy queued',key);
      state.ws.send(JSON.stringify({type:'message:send',roomId:id,clientMessageId:crypto.randomUUID(),...enc}));
    },legacy);
    let sent=null;for(let i=0;i<60&&!sent;i++){
      sent=db.prepare('SELECT m.id,m.delivered_at FROM messages m JOIN rooms r ON r.id=m.room_id WHERE r.public_id=? ORDER BY m.id DESC LIMIT 1').get(legacy);
      if(!sent)await new Promise(r=>setTimeout(r,50));
    }
    assert(sent,'legacy test message was not stored');
    const receipt=b.waitForResponse(r=>r.url().endsWith('/received')&&r.ok());
    await b.evaluate(()=>syncAllRoomsAfterReconnect(getOrCreateDeviceId()));
    await receipt;
    assert(db.prepare('SELECT delivered_at FROM messages WHERE id=?').get(sent.id).delivered_at);
    assert(await b.evaluate(()=>state.ws===window.savedSocket2011&&state.ws.readyState===WebSocket.OPEN));
    assert.equal(sockets,0);
    const forbidden=await a.evaluate(async id=>(await fetch('/api/rooms/'+id+'/received',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:getOrCreateDeviceId(),messageIds:[1]})})).status,legacy);
    assert.equal(forbidden,403);
    console.log('PASS mixed legacy/current identities: background receipt delivered, no active socket replacement, nonmember denied');
  }finally{db.close();}

  // Network failure must not become a cached empty face; reconnect may refresh
  // but must leave the last authorised row + header avatar intact.
  await b.route('**/api/accounts200/room-faces201',r=>r.fulfill({status:503,contentType:'application/json',body:'{"ok":false}'}));
  await b.waitForTimeout(1100);
  const failed=b.waitForResponse(r=>r.url().endsWith('/room-faces201')&&r.status()===503);
  await b.evaluate(()=>FPChatAvatars206.resync());await failed;
  assert(await b.evaluate(p=>document.querySelector('.p-header206 img')?.getAttribute('src')===p,first));
  await b.context().setOffline(true);await b.evaluate(()=>state.ws.close());
  await b.waitForFunction(()=>!state.ws||state.ws.readyState!==WebSocket.OPEN);
  assert(await b.evaluate(p=>document.querySelector('.p-header206 img')?.getAttribute('src')===p,first));
  await b.unroute('**/api/accounts200/room-faces201');await b.context().setOffline(false);
  await b.waitForFunction(()=>state.ws?.readyState===WebSocket.OPEN&&state.ws!==window.savedSocket2011);
  assert(await b.evaluate(p=>document.querySelector('.p-header206 img')?.getAttribute('src')===p,first));
  assert.equal(navigations,0);
  console.log('PASS HTTP 503, real socket loss and reconnect retain authorised avatar without navigation');

  // Hold the authoritative refresh to prove that replacement does not blank the UI.
  let release;const gate=new Promise(r=>release=r);
  await b.route('**/api/accounts200/room-faces201',async r=>{await gate;await r.continue();});
  const request=b.waitForRequest(r=>r.url().endsWith('/room-faces201'));
  await api(a,'avatar-photo201',{photo:next});await request;
  assert(await b.evaluate(p=>document.querySelector('.p-header206 img')?.getAttribute('src')===p,first));
  release();await b.waitForFunction(p=>document.querySelector('.p-header206 img')?.getAttribute('src')===p,next);
  await b.unroute('**/api/accounts200/room-faces201');
  await api(a,'avatar-photo201',{photo:''});await b.waitForFunction(()=>!document.querySelector('.p-header206 img'));
  await goBack(b);
  assert(await b.evaluate(id=>document.querySelector('[data-room-id="'+id+'"] .p-row206 img')===window.savedPrivate2011,priv));
  console.log('PASS delayed replacement is atomic; deletion removes photo; unrelated private photo remains mounted');

  await api(a,'avatar-photo201',{photo:first});
  const contact=(await api(b,'contacts201',{action:'add',username:'alex201one'})).contacts[0];
  await b.click('[data-tab201=contacts]');await b.waitForSelector('.contacts201-row img');
  await b.evaluate(()=>{window.savedContact2011=document.querySelector('.contacts201-row');window.savedContactImg2011=window.savedContact2011.querySelector('img');});
  await api(b,'contacts201',{action:'rename',id:contact.id,alias:'Саша'});
  await b.waitForFunction(()=>document.querySelector('.contacts201-row strong')?.textContent==='Саша');
  assert(await b.evaluate(()=>document.querySelector('.contacts201-row')===window.savedContact2011&&document.querySelector('.contacts201-row img')===window.savedContactImg2011));
  assert.deepEqual(errors,[]);
  console.log('PASS contact alias update reuses DOM and avatar; no browser exceptions');
},{engine:process.env.FPCHAT_ACCOUNT_ENGINE||'chromium'}).catch(error=>{console.error(error);process.exitCode=1;});
