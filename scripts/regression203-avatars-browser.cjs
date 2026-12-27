'use strict';
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const path=require('node:path');
const wizard=require('./account-registration-steps.cjs');
const {run}=require('./browser-harness174.cjs');
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPChatAvatars206&&!document.getElementById('bootHold152'));
const api=(p,name,body={})=>p.evaluate(({name,body})=>FPAccount200.api(name,body),{name,body});
const photo=p=>p.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=40;c.getContext('2d').fillRect(0,0,40,40);return c.toDataURL('image/jpeg');});
const rowPhoto=(p,room,src)=>p.waitForFunction(({room,src})=>document.querySelector('[data-room-id="'+room+'"] .p-row206 img')?.getAttribute('src')===src,{room,src});
run(async({newClient,origin,temp,errors})=>{
  const owner=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const guest=await newClient(p=>p.setViewportSize({width:390,height:844}));
  await owner.goto(origin+'/account?mode=register');
  await wizard.fill(owner,'Александр','avatar203','demo456','Какая фраза?','проверка аватара');
  await owner.click('button[type=submit]');await owner.waitForURL(origin+'/');await ready(owner);
  const src=await photo(owner);
  await owner.evaluate(async photo=>{await FPAccount200.api('avatar-photo201',{photo});localStorage.setItem(FPAccount200.AVATAR,photo);await FPAccount200.sync();},src);
  const room=await owner.evaluate(async()=>{
    const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const response=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,...recovery})});
    const d=await response.json();if(!d.publicId)throw Error(JSON.stringify(d));
    STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,recoveryCode:recovery.recoveryCode});
    upsertChat(d.publicId,{});return {id:d.publicId,invite:d.inviteLink};
  });
  const legacy=await guest.evaluate(async({id,invite})=>{
    const deviceId=getOrCreateDeviceId(),d=await(await fetch('/api/invites/'+invite.split('/i/')[1]+'/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick})})).json();
    if(!d.roomSecret)throw Error(JSON.stringify(d));
    const recoveryCode=await registerRecoveryForJoinedParticipant(id,deviceId,d.roomSecret);
    STORAGE.set(STORAGE.roomState(id),{secret:d.roomSecret,deviceId,recoveryCode});
    upsertChat(id,{});return deviceId;
  },room);
  const db=new Database(path.join(temp,'test.sqlite'));
  try{
    const r=db.prepare('SELECT id FROM rooms WHERE public_id=?').get(room.id);
    const recovery=db.prepare('SELECT recovery_salt,recovery_verifier FROM recovery WHERE room_id=? AND device_id=?').get(r.id,legacy);
    // Reproduce a pre-account-era guest: frozen recovery anchor, no valid cookie proof.
    db.prepare('INSERT OR REPLACE INTO enrollment200(principal,proof,room,salt) VALUES(?,?,?,?)').run(legacy,recovery.recovery_verifier,room.id,recovery.recovery_salt);
    await guest.evaluate(()=>FPChatAvatars206.revokeAccess());
    const direct=await api(guest,'room-faces201',{rooms:[{roomId:room.id,deviceId:legacy}]});
    assert.equal(direct.faces.length,0);assert.equal(direct.challenges[0].roomId,room.id);
    const seen=[];
    guest.on('request',r=>{if(r.url().includes('room-faces201'))try{seen.push(JSON.parse(r.postData()));}catch{}});
    await guest.evaluate(id=>FPChatAvatars206.invalidateRoom(id),room.id);
    await rowPhoto(guest,room.id,src);
    assert(seen.some(b=>b.rooms.some(r=>r.proofRoom===room.id&&/^[a-f0-9]{64}$/.test(r.proof))));
    const code=await guest.evaluate(id=>STORAGE.get(STORAGE.roomState(id)).recoveryCode,room.id);
    assert(!JSON.stringify(seen).includes(code));assert(!JSON.stringify(seen).includes(recovery.recovery_verifier));
    await guest.evaluate(id=>openChat(id),room.id);
    await guest.waitForFunction(src=>document.querySelector('.p-header206 img')?.getAttribute('src')===src,src);
    console.log('PASS legacy guest challenge automatically restores list and header avatar without sending code/verifier');
    const settings=await api(owner,'card-settings');
    await api(owner,'card-settings',{save:true,revision:settings.card.revision,bio:'',bioScope:'none',photoScope:'all',photo:src});
    await owner.evaluate(async()=>{await fetch('/api/profile/privacy',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId:getOrCreateDeviceId(),allowUsernameSearch:false})});});
    assert.equal((await api(guest,'card',{username:'avatar203',viewer:legacy})).photo,src);
    const account=await owner.evaluate(()=>localStorage.getItem(FPAccount200.MARK));
    db.prepare("UPDATE profile_cards206 SET photo='',photo_state203='legacy' WHERE account=?").run(account);
    await owner.reload();await ready(owner);
    await owner.waitForFunction(async src=>(await FPAccount200.api('card-settings')).card.photo===src,src);
    await api(owner,'avatar-photo201',{photo:''});
    // Simulate an interrupted upload of the encrypted snapshot on another device.
    await owner.reload();await ready(owner);
    await owner.waitForFunction(()=>!localStorage.getItem(FPAccount200.AVATAR));
    assert.equal((await api(owner,'card-settings')).card.photo,'');
    console.log('PASS synchronized legacy photo repaired on boot; explicit removal is not resurrected by stale vault');
    assert.deepEqual(errors,[]);
  }finally{db.close();}
},{engine:process.env.FPCHAT_ACCOUNT_ENGINE||'chromium'}).catch(e=>{console.error(e);process.exitCode=1;});
