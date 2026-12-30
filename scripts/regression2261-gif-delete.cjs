'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Database=require('better-sqlite3');
const {installStickers221}=require('../src/stickers221'),{run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
const data=fs.readFileSync(path.join(__dirname,'fixtures/mp4-gif226.mp4')).toString('base64');
const api=(p,name,body={})=>p.evaluate(({name,body})=>FPExpressions221.api(name,body),{name,body});
function legacyCleanup(){
 const db=new Database(':memory:'),options={db,app:{get(){}},post(){},authorized(){},current(){},check(){},staffGate(){},roles:{},audit:{}};
 installStickers221(options);
 const put=db.prepare("INSERT INTO sticker_assets221(id,owner,pack,kind,name,emoji,mime,width,height,animated,bytes,active,created) VALUES(?,'owner',?,?,?,'','image/gif',1,1,1,X'00',?,1)");
 put.run('old',null,'gif','old',0);put.run('active',null,'gif','active',1);put.run('oldSticker','pack','sticker','oldSticker',0);
 db.prepare("INSERT INTO sticker_marks221 VALUES('owner','old','recent',1)").run();
 installStickers221(options);
 assert.deepEqual(db.prepare('SELECT id FROM sticker_assets221 ORDER BY id').all().map(x=>x.id),['active','oldSticker']);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM sticker_marks221').get().n,0);db.close();
 console.log('PASS 226.1: legacy deleted GIF quota reclaimed, active GIFs and retained stickers untouched');
}
legacyCleanup();
run(async({newClient,origin,errors,temp})=>{
 const prep=async p=>{await p.setViewportSize({width:390,height:844});await p.route('**/api/stickers221/klipy-config',r=>r.fulfill({json:{enabled:false}}));};
 const a=await newClient(prep),b=await newClient(prep),guest=await newClient(prep);
 await a.goto(origin+'/account?mode=register');await wizard.fill(a,'Owner2261','owner2261','demo456','Какая была первая игра?','отдельная тестовая фраза');await wizard.submit(a);await a.waitForURL(origin+'/');
 const ready=p=>p.waitForFunction(()=>window.FPExpressions221&&window.FPMediaSend170&&!document.getElementById('bootHold152'));
 await ready(a);
 const animated=await a.evaluate(async()=>{const frames=[new Uint8ClampedArray(8*6*4).fill(255),new Uint8ClampedArray(8*6*4).fill(120)];const blob=FPStickerEditor221.encodeGIF(frames,8,6);return await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(blob);});});
 const {item:mp4}=await api(a,'upload',{kind:'gif',name:'MP4 2261',data});
 const {item:gif}=await api(a,'upload',{kind:'gif',name:'GIF 2261',data:animated});
 const {item:managerItem}=await api(a,'upload',{kind:'gif',name:'Manager 2261',data:animated});
 for(const i of [mp4,gif])for(const kind of ['favorite','recent'])await api(a,'mark',{id:i.id,kind});
 // Authenticate on an independent device via the actual account login.
 await b.goto(origin+'/account?mode=login');await b.fill('#login','owner2261');await b.fill('#password','demo456');await b.getByRole('button',{name:'Войти',exact:true}).click();
 await b.locator('#answer').waitFor();await b.fill('#answer','отдельная тестовая фраза');await b.getByRole('button',{name:'Открыть чаты',exact:true}).click();await b.waitForURL(origin+'/');await ready(b);
 const me=p=>p.evaluate(()=>FPAccount200.api('me'));
 const [ma,mb]=await Promise.all([me(a),me(b)]);assert.equal(ma.account,mb.account);assert.notEqual(ma.session,mb.session);
 const catalog=await api(b,'list');assert.deepEqual(new Set(catalog.gifs.map(i=>i.id)),new Set([mp4.id,gif.id,managerItem.id]));
 assert.equal(catalog.marks.filter(m=>m.item.id===mp4.id).length,2);
 const read=await b.evaluate(async url=>Array.from(new Uint8Array(await(await fetch(url)).arrayBuffer())),mp4.url);
 assert.deepEqual(Buffer.from(read),Buffer.from(data,'base64'));
 assert.equal((await api(guest,'list')).gifs.length,0);await assert.rejects(api(guest,'remove-item',{id:mp4.id}),/SESSION_REQUIRED/);
 assert.equal(await guest.evaluate(async url=>(await fetch(url)).status,mp4.url),404);
 // Also exercise an actual authenticated foreign account, not just a guest.
 const other=await newClient(prep);
 await other.goto(origin+'/account?mode=register');await wizard.fill(other,'Other2261','other2261','another456','Какая была первая игра?','другой тестовый ответ');await wizard.submit(other);await other.waitForURL(origin+'/');await ready(other);
 await assert.rejects(api(other,'remove-item',{id:mp4.id}),/NOT_FOUND/);assert.equal((await api(other,'list')).gifs.length,0);
 console.log('PASS 226.1: real second-device login, server collection and marks sync, same file bytes, guest and foreign account ACL');
 const fixture=await a.evaluate(async()=>{const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);const response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,...recovery})});const d=await response.json();if(!response.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink});upsertChat(d.publicId,{});await openChat(d.publicId);return {room:d.publicId,invite:d.inviteLink};});
 await guest.evaluate(async invite=>{const deviceId=getOrCreateDeviceId(),code=invite.split('/i/')[1].split(/[?#]/)[0];const r=await fetch('/api/invites/'+code+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Receiver2261'})});const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});await openChat(d.publicId);},fixture.invite);
 for(const p of [a,guest])await p.waitForFunction(id=>chatViewReadyRoomId===id,fixture.room);
 await a.locator('.composer-emoji').click();await a.locator('.fp-expression221-switch').getByRole('button',{name:'GIF',exact:true}).click();await a.getByRole('button',{name:'Мои GIF',exact:true}).click();
 const mp4Tile=a.getByRole('button',{name:'MP4 2261',exact:true});await mp4Tile.waitFor();await mp4Tile.click();
 await guest.waitForFunction(()=>{const v=document.querySelector('.msg[data-expression221=gif] video');return v&&v.readyState>=2&&!v.paused;},null,{timeout:30000});
 const modal=a.locator('.fp221-dialog');
 await mp4Tile.click({button:'right'});await modal.getByRole('button',{name:'Удалить',exact:true}).click();await modal.getByText('Удалить GIF?',{exact:true}).waitFor();
 await modal.getByRole('button',{name:'Отмена',exact:true}).click();assert((await api(a,'list')).gifs.some(i=>i.id===mp4.id));await modal.getByRole('button',{name:'Удалить',exact:true}).click();
 await modal.getByRole('button',{name:'Удалить',exact:true}).click();await mp4Tile.waitFor({state:'detached'});
 const listAfter=await api(b,'list');assert(!listAfter.gifs.some(i=>i.id===mp4.id));assert(!listAfter.marks.some(m=>m.item.id===mp4.id));
 assert.equal(await b.evaluate(async url=>(await fetch(url)).status,mp4.url),404);
 const db=new Database(path.join(temp,'test.sqlite'),{readonly:true});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM sticker_assets221 WHERE id=?').get(mp4.id).n,0);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM sticker_marks221 WHERE asset=?').get(mp4.id).n,0);
 // The recipient can reopen and decrypt the sent copy after its source asset is deleted.
 await guest.reload();await ready(guest);await guest.evaluate(id=>openChat(id),fixture.room);
 await guest.waitForFunction(()=>{const v=document.querySelector('.msg[data-expression221=gif] video');return v&&v.readyState>=2&&!v.paused;},null,{timeout:30000});
 const saved=await guest.evaluate(async()=>{const row=document.querySelector('.msg[data-expression221=gif]'),record=FPMessageStore172.get(state.roomId,Number(row.dataset.messageId)),item=record.raw.media[0],st=STORAGE.get(STORAGE.roomState(state.roomId));return Array.from(new Uint8Array(await(await readEncryptedMedia174('/api/media/'+item.public_id+'/blob?deviceId='+encodeURIComponent(st.deviceId),item.mime_type,state.key)).arrayBuffer()));});
 assert.deepEqual(Buffer.from(saved),Buffer.from(data,'base64'));
 console.log('PASS 226.1: right-click deletion, cancellation, cross-device deletion, quota/marks removed, encrypted chat copy survives reload');
 const gifTile=a.getByRole('button',{name:'GIF 2261',exact:true});await gifTile.waitFor();
 // Touch-style long press must not fire if the pointer is moving to scroll.
 await gifTile.dispatchEvent('pointerdown',{isPrimary:true,button:0,pointerType:'touch',clientX:20,clientY:20});
 await gifTile.dispatchEvent('pointermove',{isPrimary:true,pointerType:'touch',clientX:20,clientY:60});await a.waitForTimeout(600);assert.equal(await modal.count(),0);
 await gifTile.dispatchEvent('pointerdown',{isPrimary:true,button:0,pointerType:'touch',clientX:20,clientY:20});await modal.getByRole('button',{name:'Удалить',exact:true}).waitFor();
 await modal.getByRole('button',{name:'Удалить',exact:true}).click();await modal.getByRole('button',{name:'Удалить',exact:true}).click();await gifTile.waitFor({state:'detached'});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM sticker_assets221 WHERE id=?').get(gif.id).n,0);
 // Existing settings manager now uses the same Glass confirmation.
 await b.evaluate(()=>FPExpressions221.openManager('gifs'));const row=b.locator('.fp221-pack-row').filter({hasText:'Manager 2261'});await row.getByRole('button',{name:'Удалить',exact:true}).click();
 await b.locator('.fp221-dialog').getByRole('button',{name:'Удалить',exact:true}).click();
 await b.waitForFunction(()=>document.querySelector('.fp221-dialog header strong')?.textContent==='Стикеры и GIF');
 assert.equal((await api(a,'list')).gifs.length,0);
 db.close();assert.deepEqual(errors,[]);
 console.log('PASS 226.1: simulated touch hold, scroll cancellation, native GIF removal and settings manager deletion');
}).catch(e=>{console.error(e);process.exitCode=1;});
