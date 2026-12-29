'use strict';
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const path=require('node:path');
const crypto=require('node:crypto');
const {installAvatarRoomProofs213}=require('../src/avatar-room-proofs213');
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
  await wizard.fill(owner,'Александр','avatar213','demo456','Какая фраза?','проверка аватара');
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
    // The original identity is anchored to a room no longer saved locally.
    const anchorRoom='OLDANCHOR0000001',anchorCode='R-TEST-ANCHOR',anchorSalt='anchor-salt';
    const anchorProof=crypto.createHash('sha256').update(anchorCode+':'+anchorSalt).digest('base64');
    const anchorId=db.prepare('INSERT INTO rooms(public_id) VALUES(?)').run(anchorRoom).lastInsertRowid;
    db.prepare('INSERT INTO participants(room_id,device_id,display_name) VALUES(?,?,?)').run(anchorId,legacy,'Guest');
    db.prepare('INSERT INTO recovery(room_id,device_id,recovery_salt,recovery_verifier) VALUES(?,?,?,?)').run(anchorId,legacy,anchorSalt,anchorProof);
    db.prepare('INSERT OR REPLACE INTO enrollment200(principal,proof,room,salt) VALUES(?,?,?,?)').run(legacy,anchorProof,anchorRoom,anchorSalt);
    assert.equal(await guest.evaluate(id=>STORAGE.get(STORAGE.roomState(id))||null,anchorRoom),null);
    const before=await api(guest,'room-faces201',{rooms:[{roomId:room.id,deviceId:legacy}]});
    assert.equal(before.faces.length,0);
    assert(!before.challenges[0].keys.some(k=>k.room===room.id));
    // Populate the real one-time migration from the pre-213 fixture.
    db.prepare("DELETE FROM account_meta200 WHERE key='avatar-room-snapshot213'").run();
    installAvatarRoomProofs213(db);
    const after=await api(guest,'room-faces201',{rooms:[{roomId:room.id,deviceId:legacy}]});
    assert(after.challenges[0].keys.some(k=>k.room===room.id));
    const code=await guest.evaluate(id=>STORAGE.get(STORAGE.roomState(id)).recoveryCode,room.id);
    const seen=[];
    guest.on('request',r=>{if(r.url().includes('room-faces201'))try{seen.push(JSON.parse(r.postData()));}catch{}});
    await guest.evaluate(id=>FPChatAvatars206.invalidateRoom(id),room.id);
    await rowPhoto(guest,room.id,src);
    await guest.evaluate(id=>openChat(id),room.id);
    await guest.waitForFunction(src=>document.querySelector('.p-header206 img')?.getAttribute('src')===src,src);
    assert(seen.some(b=>b.rooms.some(r=>r.proofRoom===room.id&&/^[a-f0-9]{64}$/.test(r.proof))));
    assert(!JSON.stringify(seen).includes(code));assert(!JSON.stringify(seen).includes(recovery.recovery_verifier));
    console.log('PASS 213 old guest restores list/header photo with only the current room code');
    // Both clients see the real participant photo in reaction previews and details.
    await owner.evaluate(id=>openChat(id),room.id);
    await owner.waitForFunction(id=>state.roomId===id&&state.ws?.readyState===1&&window.FPReactionManager188,room.id);
    await owner.locator('#msgInput').fill('Reaction avatar 215');await owner.locator('#sendBtn').click();
    const msg=guest.locator('#messages .msg').filter({hasText:'Reaction avatar 215'});await msg.waitFor();
    const mid=Number(await msg.getAttribute('data-message-id'));assert(mid>0);
    await owner.evaluate(({roomId,messageId})=>FPReactionManager188.toggleReaction({roomId,messageId,reactionId:'heart'}),{roomId:room.id,messageId:mid});
    const ownerMsg=owner.locator('#messages .msg').filter({hasText:'Reaction avatar 215'});
    await ownerMsg.locator('.fp-reaction-avatar188 img').waitFor();
    await msg.locator('.fp-reaction-avatar188 img').waitFor();
    assert.equal(await msg.locator('.fp-reaction-avatar188 img').getAttribute('src'),src);
    await guest.evaluate(({roomId,messageId})=>FPReactionDetails188.open({roomId,messageId}),{roomId:room.id,messageId:mid});
    await guest.locator('.fp-reaction-details188-avatar img').waitFor();
    assert.equal(await guest.locator('.fp-reaction-details188-avatar img').getAttribute('src'),src);
    await guest.evaluate(()=>FPBack192.back());
    console.log('PASS 215 self and restored guest peer reaction previews/details show actual avatar');

    // The exact room code may be stale while a saved anchor remains valid;
    // both proofs travel in the same bounded follow-up request.
    await guest.evaluate(({room,anchorRoom,anchorCode,legacy})=>{
      const info=STORAGE.get(STORAGE.roomState(room));
      STORAGE.set(STORAGE.roomState(room),{...info,recoveryCode:'stale'});
      STORAGE.set(STORAGE.roomState(anchorRoom),{deviceId:legacy,recoveryCode:anchorCode,secret:'anchor'});
      FPChatAvatars206.invalidateRoom(room);
    },{room:room.id,anchorRoom,anchorCode,legacy});
    await guest.waitForFunction(src=>document.querySelector('.p-header206 img')?.getAttribute('src')===src,src);
    assert(seen.some(b=>b.rooms.some(r=>r.proofs213?.some(k=>k.proofRoom===anchorRoom))));
    console.log('PASS 213 stale exact code does not suppress available valid anchor');
    // Registered account and old guest both use their existing verified
    // identity rather than letting another device id mutate the policy.
    const setPolicy=async (page,value)=>{
      await page.evaluate(()=>setView('settings'));
      await page.locator('[data-open=privacy]').click();await page.locator('[data-open=messages215]').click();
      await page.waitForFunction(()=>!document.querySelector('#fpBlockForward215')?.disabled);
      if(await page.locator('#fpBlockForward215').isChecked()!==value){
        await page.locator('label[for=fpBlockForward215]').click();
        await page.waitForFunction(()=>document.querySelector('[data-page=messages215] [role=status]')?.textContent==='Сохранено');
      }
      assert.equal(await page.locator('#fpBlockForward215').isChecked(),value);
      await page.evaluate(id=>{showChatsList();return openChat(id);},room.id);
      await page.waitForFunction(id=>state.roomId===id&&state.ws?.readyState===1,room.id);
    };
    await setPolicy(owner,true);
    assert.equal(await guest.evaluate(({r,mid})=>FPForward214.eligible(r,[mid]),{r:room.id,mid}),false);
    await setPolicy(owner,false);
    await setPolicy(guest,true);await setPolicy(guest,false);
    console.log('PASS 215 registered profile policy and verified legacy guest proof; no raw recovery code');

    const next=await owner.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=40;const ctx=c.getContext('2d');ctx.fillStyle='#2979dd';ctx.fillRect(0,0,40,40);return c.toDataURL('image/jpeg');});
    await guest.waitForFunction(()=>state.ws?.readyState===1);
    await api(owner,'avatar-photo201',{photo:next});
    await guest.waitForFunction(src=>document.querySelector('.p-header206 img')?.getAttribute('src')===src,next);
    await guest.waitForFunction(src=>document.querySelector('.fp-reaction-avatar188 img')?.getAttribute('src')===src,next);
    await guest.evaluate(()=>showChatsList());
    await rowPhoto(guest,room.id,next);
    await api(owner,'avatar-photo201',{photo:''});
    await guest.waitForFunction(id=>!!document.querySelector('[data-room-id="'+id+'"] .p-row206')&&!document.querySelector('[data-room-id="'+id+'"] .p-row206 img'),room.id);
    console.log('PASS 213 replacement and deletion invalidate restored guest avatar without reload');
    assert.deepEqual(errors,[]);
  }finally{db.close();}
},{engine:process.env.FPCHAT_ACCOUNT_ENGINE||'chromium'}).catch(e=>{console.error(e);process.exitCode=1;});
