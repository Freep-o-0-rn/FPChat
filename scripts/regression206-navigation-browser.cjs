'use strict';
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const path=require('node:path');
const wizard=require('./account-registration-steps.cjs');
const {run}=require('./browser-harness174.cjs');
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPChatAvatars206&&!document.getElementById('bootHold152'));
const api=(p,name,body={})=>p.evaluate(({name,body})=>FPAccount200.api(name,body),{name,body});
const gallery='#mediaViewerRoot .fp-gallery134';
const photo=async(p,w,h,noise=false)=>p.evaluate(({w,h,noise})=>{
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d');ctx.fillStyle='#123456';ctx.fillRect(0,0,w,h);ctx.fillStyle='#bce459';ctx.fillRect(0,0,w/3,h/2);
  if(noise){const img=ctx.getImageData(0,0,w,h);let n=123456789;for(let i=0;i<img.data.length;i+=4){n^=n<<13;n^=n>>>17;n^=n<<5;img.data[i]=n&255;img.data[i+1]=(n>>>8)&255;img.data[i+2]=(n>>>16)&255;img.data[i+3]=255;}ctx.putImageData(img,0,0);}
  return c.toDataURL('image/png');
},{w,h,noise});
const inputFile=data=>({name:'source.png',mimeType:'image/png',buffer:Buffer.from(data.split(',')[1],'base64')});
const checkSize=(p,w,h)=>p.waitForFunction(({w,h})=>{
  const img=document.querySelector('#mediaViewerRoot .fp-gallery134 [data-slot=current] img');
  return img?.complete&&img.naturalWidth===w&&img.naturalHeight===h;
},{w,h});
const close=async p=>{await p.locator(gallery+' .media-viewer-close').click();await p.locator(gallery).waitFor({state:'detached'});};
run(async({newClient,origin,errors,temp})=>{
  const owner=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const guest=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const original=await photo(owner,880,420);
  await owner.goto(origin+'/account?mode=register');
  await wizard.fill(owner,'Александр','avatar206','demo456','Какая фраза?','проверка 206');
  await owner.locator('input[type=file]').setInputFiles(inputFile(original));
  await owner.waitForFunction(()=>document.querySelector('.registration-avatar206 img')?.src.startsWith('data:image/jpeg'));
  await wizard.submit(owner);await owner.waitForURL(origin+'/');await ready(owner);
  const own=await api(owner,'card-settings');
  const thumb=own.card.photo;assert(thumb.startsWith('data:image/jpeg'));
  assert.equal((await api(owner,'avatar-original206',{photo:thumb})).original206,original);
  assert.equal(await owner.evaluate(()=>Object.values(localStorage).some(v=>v.includes('data:image/png;base64,'))),false);
  console.log('PASS registration publishes separate 192x192 thumbnail and exact original without vault/localStorage payload');
  await owner.waitForFunction(()=>window.__fpSettings131Installed&&window.__fpUsernameProfile140Installed);
  await owner.evaluate(()=>setView('settings'));await owner.locator('[data-open=profile]').click();
  await owner.locator('.fp-profile142-avatar img').waitFor();
  await owner.locator('.fp-profile142-avatar').click();await checkSize(owner,880,420);await close(owner);
  assert(await owner.locator('.fp-profile142-hero').isVisible());
  console.log('PASS own profile opens original and returns to profile');
  const db=new Database(path.join(temp,'test.sqlite'));
  try{
    async function create(mode){
      await owner.evaluate(()=>setView('create'));
      if(mode==='private-sync'){await owner.click('#private206');await owner.check('#sync206');}
      await owner.click('#createBtn');await owner.waitForSelector('#inv');
      const url=await owner.inputValue('#inv');
      const row=db.prepare('SELECT r.* FROM rooms r JOIN invites i ON r.id=i.room_id WHERE i.invite_code=?').get(url.split('/i/')[1]);
      assert.equal(await guest.evaluate(url=>joinByInviteText(url),url),true);
      return row.public_id;
    }
    const direct=await create('direct');
    await guest.waitForFunction(()=>window.FPUsernameSearch143);
    await guest.evaluate(()=>FPUsernameSearch143.openProfile({username:'avatar206',displayName:'Александр',role:'user'}));
    await guest.locator('.fp-profile144-avatar img').waitFor();
    await guest.locator('.fp-profile144-avatar').click();await checkSize(guest,880,420);await close(guest);
    assert(await guest.locator('.fp-profile144-overlay').isVisible());
    await guest.locator('.fp-profile144-avatar').click();await checkSize(guest,880,420);
    await guest.keyboard.press('Escape');await guest.locator(gallery).waitFor({state:'detached'});
    assert(await guest.locator('.fp-profile144-overlay').isVisible());
    await guest.evaluate(()=>FPUsernameSearch143.closeProfile());
    console.log('PASS public username profile opens original and returns to profile');
    await guest.evaluate(id=>openChat(id),direct);
    await guest.waitForFunction(id=>state.roomId===id&&document.querySelector('#msgInput'),direct);
    await guest.locator('#roomInfo191').click();
    await guest.locator('.fp-media191-avatar img').waitFor();
    assert.equal(await guest.locator('.fp-media191-head').evaluate(n=>getComputedStyle(n).boxShadow),'none');
    assert.equal(await guest.locator('.fp-media191-head').evaluate(n=>getComputedStyle(n).borderTopWidth),'0px');
    const requests=[];guest.on('request',r=>{if(r.url().includes('room-faces201'))try{requests.push(JSON.parse(r.postData()));}catch{}});
    await guest.locator('.fp-media191-avatar').click();
    await checkSize(guest,880,420);
    assert.equal(await guest.locator(gallery+' [data-action=jump]').isVisible(),false);
    assert.equal(await guest.locator(gallery+' [data-action=download]').isVisible(),false);
    assert(requests.some(r=>r.original206===true));
    await close(guest);
    assert(await guest.locator('.fp-room-media191').isVisible());
    await guest.locator('.fp-media191-avatar').click();await checkSize(guest,880,420);
    assert(requests.some(r=>r.original206===true&&typeof r.knownOriginal206==='string'));
    await close(guest);
    await guest.locator('.fp-media191-head button').click();
    console.log('PASS public room avatar original, no crop, shared viewer, cache revalidation and return to media library');
    // No full reload or chat/composer replacement; draft and rendered messages survive.
    await guest.fill('#msgInput','черновик 206');
    await guest.evaluate(()=>{window.__build206Chat=document.querySelector('.chat-view');window.__build206Composer=document.querySelector('#msgInput');window.__build206Box=document.querySelector('#messages');window.__build206Scroll=__build206Box.scrollTop;});
    const sync=guest.waitForRequest(r=>r.url().includes('/messages?')&&r.url().includes('limit='));
    await guest.click('#reloadBtn');await sync;
    await guest.waitForFunction(()=>!document.querySelector('#reloadBtn')?.disabled);
    assert.equal(await guest.evaluate(()=>document.querySelector('.chat-view')===__build206Chat&&document.querySelector('#msgInput')===__build206Composer&&document.querySelector('#messages')===__build206Box&&__build206Box.scrollTop===__build206Scroll),true);
    assert.equal(await guest.inputValue('#msgInput'),'черновик 206');
    assert.equal(await guest.evaluate(()=>document.querySelector('#reloadBtn').classList.contains('fp-refresh-error206')),false);
    console.log('PASS manual refresh uses HTTP sync, retains chat, composer draft and scroll without a reload');
    const row=db.prepare('SELECT id FROM rooms WHERE public_id=?').get(direct);
    const sender=db.prepare('SELECT id FROM participants WHERE room_id=? ORDER BY id LIMIT 1').get(row.id).id;
    const cipher=async text=>owner.evaluate(async({room,text})=>encryptText(text,await getRoomKey(room)),{room:direct,text});
    const insert=async text=>{const e=await cipher(text);return Number(db.prepare("INSERT INTO messages(room_id,sender_id,ciphertext,iv,type,status) VALUES(?,?,?,?,'text','sent')").run(row.id,sender,e.ciphertext,e.iv).lastInsertRowid);};
    const first=await insert('исходный текст 206'),second=await insert('удаляемый текст 206');
    await guest.click('#reloadBtn');await guest.waitForFunction(()=>!document.querySelector('#reloadBtn')?.disabled);
    await guest.locator('[data-message-id="'+first+'"]').waitFor();
    await guest.locator('[data-message-id="'+second+'"]').waitFor();
    const edit=await cipher('изменённый текст 206');
    db.transaction(()=>{
      db.prepare("UPDATE messages SET ciphertext=?,iv=?,edited_at=datetime('now') WHERE id=?").run(edit.ciphertext,edit.iv,first);
      db.prepare("INSERT INTO message_mutations(room_id,message_id,mutation_type) VALUES(?,?,'edited')").run(row.id,first);
      db.prepare("UPDATE messages SET deleted_for_all=1 WHERE id=?").run(second);
      db.prepare("INSERT INTO message_mutations(room_id,message_id,mutation_type) VALUES(?,?,'deleted_all')").run(row.id,second);
    })();
    const third=await insert('новое сообщение 206');
    await guest.click('#reloadBtn');await guest.waitForFunction(()=>!document.querySelector('#reloadBtn')?.disabled);
    await guest.waitForFunction(id=>document.querySelector('[data-message-id="'+id+'"]')?.textContent.includes('изменённый текст 206'),first);
    await guest.locator('[data-message-id="'+second+'"]').waitFor({state:'detached'});
    await guest.locator('[data-message-id="'+third+'"]').waitFor();
    assert.equal(await guest.inputValue('#msgInput'),'черновик 206');
    console.log('PASS refresh recovers missed messages, edits and deletions without WebSocket events');
    // Creator uploads the room photo through the normal room encryption path.
    const priv=await create('private-sync');
    const landscape=await photo(owner,1050,600,true);
    assert(Buffer.from(landscape.split(',')[1],'base64').length>1024*1024);
    await owner.evaluate(async({id,source})=>{
      const blob=await(await fetch(source)).blob();
      await FPChatAvatars206.setRoomPhoto(id,new File([blob],'room.png',{type:'image/png'}));
    },{id:priv,source:landscape});
    const raw=db.prepare('SELECT o.* FROM room_avatar_original206 o JOIN rooms r ON r.id=o.room_id WHERE r.public_id=?').get(priv);
    assert(raw&&raw.ciphertext.length>1024*1024&&!raw.ciphertext.includes('data:image'));
    await guest.evaluate(id=>openChat(id),priv);await guest.locator('#roomInfo191').click();
    await guest.locator('.fp-media191-avatar img').waitFor();
    await guest.locator('.fp-media191-avatar').click();await checkSize(guest,1050,600);
    await close(guest);
    // Legacy thumbnails still open instead of inventing a high-resolution image.
    await owner.evaluate(async id=>{const c=await FPChatAvatars206.roomCard(id),key=await getRoomKey(id);const canvas=document.createElement('canvas');canvas.width=canvas.height=192;const p=await encryptText(canvas.toDataURL('image/jpeg'),key);await FPAccount200.api('room-avatar201',{roomId:id,deviceId:STORAGE.get(STORAGE.roomState(id)).deviceId,revision:c.revision,...p});},priv);
    await guest.evaluate(id=>FPChatAvatars206.invalidateRoom(id),priv);
    await guest.locator('.fp-media191-avatar img').waitFor();
    await guest.locator('.fp-media191-avatar').click();await checkSize(guest,192,192);
    assert(await guest.locator(gallery+' .fp-gallery191-info').innerText().then(v=>v.includes('только миниатюра')));
    await close(guest);
    console.log('PASS private room original is encrypted, shared by room membership, and legacy thumbnail opens');
    assert.deepEqual(errors,[]);
  }finally{db.close();}
}).catch(e=>{console.error(e);process.exitCode=1;});
