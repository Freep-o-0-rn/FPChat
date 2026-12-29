'use strict';
const wizard=require('./account-registration-steps.cjs');
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const Database=require('better-sqlite3');
const path=require('node:path');
const engine=process.env.FPCHAT_ACCOUNT_ENGINE||'chromium';
async function ready(p){await p.waitForFunction(()=>window.FPContacts201&&window.FPAccount200&&window.FPChatAvatars206&&!document.getElementById('bootHold152'));}
async function register(p,origin,name,login){
  await p.goto(origin+'/account?mode=register');
  await wizard.fill(p,name,login,'demo456','Какая была первая игра?','отдельная тестовая фраза');
  await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});await ready(p);
}
function photo(color){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,64,64);return c.toDataURL('image/jpeg');}
async function makeRoom(a,b,mode){
  const result=await a.evaluate(async mode206=>{
    const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID();
    const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const response=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,mode206,...recovery})});
    const data=await response.json();if(!data.ok)throw Error(data.code||'create');
    STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId,mode206});
    upsertChat(data.publicId,{mode206});return {room:data.publicId,invite:data.inviteLink};
  },mode);
  await b.evaluate(async({room,invite,mode})=>{
    const deviceId=getOrCreateDeviceId();
    const response=await fetch('/api/invites/'+invite.split('/i/')[1]+'/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick})});
    const data=await response.json();if(!data.ok)throw Error(data.code||'join');
    STORAGE.set(STORAGE.roomState(room),{secret:data.roomSecret,deviceId,mode206:mode});
    upsertChat(room,{mode206:mode});
  },{...result,mode});
  await Promise.all([a,b].map(p=>p.evaluate(()=>ensureWsConnected(getOrCreateDeviceId()))));
  return result.room;
}
const api=(p,path,body)=>p.evaluate(({path,body})=>FPAccount200.api(path,body),{path,body});
run(async({newClient,origin,temp,errors})=>{
  const a=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const b=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const outsider=await newClient(p=>p.setViewportSize({width:390,height:844}));
  await register(a,origin,'Александр','alex201');await register(b,origin,'Иван','ivan201');
  await b.click('[data-tab201=contacts]');
  await b.waitForSelector('.contacts201-screen');
  assert.deepEqual(await b.locator('#fpBottomNav201 button').allTextContents(),['Контакты','Чаты','Настройки']);
  await b.getByRole('button',{name:'Добавить контакт',exact:true}).click();
  await b.getByRole('searchbox',{name:'Username пользователя'}).fill('@alex201');
  await b.locator('.contacts220-result-row').click();
  await b.click('.contacts201-profile-action');
  await b.waitForFunction(()=>document.querySelector('.contacts201-profile-action')?.getAttribute('aria-pressed')==='true');
  await b.evaluate(()=>FPUsernameSearch143.closeProfile());
  await b.click('[data-tab201=contacts]');
  await b.waitForSelector('.contacts201-row');
  const first=(await api(b,'contacts201',{action:'list'})).contacts[0];
  assert.equal(first.username,'alex201');
  await api(b,'contacts201',{action:'add',username:'alex201'});
  assert.equal((await api(b,'contacts201',{})).contacts.length,1);
  await api(b,'contacts201',{action:'rename',id:first.id,alias:'Саша'});
  assert.equal((await api(b,'contacts201',{})).contacts[0].alias,'Саша');
  console.log('PASS mobile navigation, in-tab search, add, deduplication and rename');
  await b.click('[data-tab201=chats]');
  const direct=await makeRoom(a,b,'direct');
  const firstPhoto=await a.evaluate(photo,'#5163ac');
  await api(a,'avatar-photo201',{photo:firstPhoto});
  assert.equal((await api(a,'card-settings',{})).card.photoScope,'peers');
  assert.equal((await api(outsider,'card',{username:'alex201'})).photo,'');
  try{await b.waitForFunction(({id,p})=>document.querySelector('[data-room-id="'+id+'"] .p-row206 img')?.getAttribute('src')===p,{id:direct,p:firstPhoto});}
  catch(e){console.error('room face diagnostic',await b.evaluate(async id=>({search:document.getElementById('chatSearch').value,mode:state.view,row:!!document.querySelector('[data-room-id="'+id+'"]'),cached:!!FPChatAvatars206.roomFace(id)?.photo,server:(await FPAccount200.api('room-faces201',{rooms:[{roomId:id,deviceId:getOrCreateDeviceId()}]})).faces.map(f=>({username:f.username,photo:!!f.photo}))}),direct));throw e;}
  await b.click('[data-tab201=contacts]');
  await b.locator('.contacts201-row .contacts201-open').click();
  await b.waitForFunction(room=>state.roomId===room,direct);
  await b.waitForFunction(p=>document.querySelector('.p-header206 img')?.getAttribute('src')===p,firstPhoto);
  assert.equal(await b.locator('#fpBottomNav201').isVisible(),false);
  const nextPhoto=await a.evaluate(photo,'#44ae87');
  await api(a,'avatar-photo201',{photo:nextPhoto});
  await b.waitForFunction(p=>document.querySelector('.p-header206 img')?.getAttribute('src')===p,nextPhoto);
  await api(a,'avatar-photo201',{photo:''});
  await b.waitForFunction(()=>!document.querySelector('.p-header206 img'));
  await b.click('#backMob');
  await b.waitForSelector('#fpBottomNav201');
  assert.equal(await b.locator('[data-room-id="'+direct+'"] .p-row206 img').count(),0);
  console.log('PASS direct preview/header, default peers, live replacement and deletion, outsider denied');

  await api(a,'contacts201',{action:'add',username:'ivan201'});
  const settings=(await api(a,'card-settings',{})).card;
  await api(a,'card-settings',{save:true,revision:settings.revision,bio:'',bioScope:'none',photoScope:'contacts',photo:firstPhoto});
  assert.equal((await api(b,'card',{username:'alex201'})).photo,firstPhoto);
  const own=(await api(a,'contacts201',{})).contacts[0];
  await api(a,'contacts201',{action:'remove',id:own.id});
  assert.equal((await api(b,'card',{username:'alex201'})).photo,'');
  console.log('PASS contacts audience is owner-directed and revocable');

  const priv=await makeRoom(a,b,'private-sync');
  await a.evaluate(async({id,data})=>{
    const blob=await (await fetch(data)).blob();await FPChatAvatars206.setRoomPhoto(id,new File([blob],'room.jpg',{type:'image/jpeg'}));
  },{id:priv,data:firstPhoto});
  await b.waitForFunction(id=>!!document.querySelector('[data-room-id="'+id+'"] .p-row206 img')&&!!document.querySelector('[data-room-id="'+id+'"] .fp-room-lock201'),priv);
  const db=new Database(path.join(temp,'test.sqlite'));const room=db.prepare('SELECT avatar201_iv,avatar201_ciphertext FROM rooms WHERE public_id=?').get(priv);
  assert(room.avatar201_iv&&room.avatar201_ciphertext&&!room.avatar201_ciphertext.includes('data:image'));
  db.close();
  const forbidden=await b.evaluate(async id=>{try{await FPAccount200.api('room-avatar201',{roomId:id,deviceId:getOrCreateDeviceId(),revision:1,iv:'',ciphertext:''});return false;}catch(e){return e.message==='FORBIDDEN';}},priv);
  assert(forbidden);
  const denied=(await api(outsider,'room-faces201',{rooms:[{roomId:priv,deviceId:await b.evaluate(()=>getOrCreateDeviceId())}]})).faces;
  assert.equal(denied.length,0);
  console.log('PASS private room encrypted picture, lock indicator, creator restriction and membership');
  // A separate authenticated browser receives the same account phone book.
  await outsider.goto(origin+'/account?mode=login');
  await outsider.fill('#login','ivan201');await outsider.fill('#password','demo456');
  await outsider.getByRole('button',{name:'Войти',exact:true}).click();
  await outsider.fill('#answer','отдельная тестовая фраза');
  await outsider.getByRole('button',{name:'Открыть чаты',exact:true}).click();
  await outsider.waitForURL(origin+'/',{timeout:30000});await ready(outsider);
  const second=(await api(outsider,'contacts201',{})).contacts.find(x=>x.username==='alex201');
  assert.equal(second.alias,'Саша');
  await outsider.click('[data-tab201=contacts]');await outsider.waitForSelector('.contacts201-row');
  await api(b,'contacts201',{action:'favorite',id:first.id,favorite:true});
  await outsider.waitForFunction(()=>document.querySelector('.contacts220-group')?.textContent==='Избранное');
  console.log('PASS phone book, alias and favorites on a second authenticated device');
  const c=(await api(b,'contacts201',{})).contacts.find(x=>x.username==='alex201');
  await api(b,'contacts201',{action:'list',legacy:[{roomId:direct,deviceId:await b.evaluate(()=>getOrCreateDeviceId())}]});
  await api(b,'contacts201',{action:'remove',id:c.id});
  assert.equal((await api(b,'contacts201',{legacy:[{roomId:direct,deviceId:await b.evaluate(()=>getOrCreateDeviceId())}]})).contacts.length,0);
  await outsider.waitForFunction(()=>!document.querySelector('.contacts201-row'));
  assert(await b.evaluate(id=>state.chats.some(chat=>chat.roomId===id)&&hasLocalRoomState(id),direct),'contact deletion must not delete the chat');
  assert.deepEqual(errors,[]);
  console.log('PASS legacy migration idempotence and no resurrection after deletion');
},{engine}).catch(error=>{console.error(error);process.exitCode=1;});
