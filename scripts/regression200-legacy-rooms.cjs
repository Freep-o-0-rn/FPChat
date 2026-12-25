'use strict';
const {run}=require('./browser-harness174.cjs');
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const path=require('node:path');
const engine=process.env.FPCHAT_ACCOUNT_ENGINE||'chromium';
const pw='fixture '+require('node:crypto').randomUUID();
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPMediaSend170&&!document.getElementById('bootHold152'));
async function open(p,room){
  await p.evaluate(async r=>{showChatsList();await openChat(r.room);},room);
  await p.waitForFunction(r=>state.roomId===r.room&&state.ws?.deviceId===r.id&&state.ws.readyState===1&&document.querySelector('#sendForm'),room);
}
run(async({newClient,origin,errors,temp})=>{
  const client=()=>newClient(async p=>{
    p.setDefaultTimeout(13000);
    await p.setViewportSize({width:360,height:760});
  });
  const fixtures=(p,count,oneGuest=false)=>p.evaluate(async({count,oneGuest})=>{
    const result=[];
    for(let i=0;i<count;i++){
      const id=i&&!oneGuest?crypto.randomUUID():getOrCreateDeviceId(),secret=crypto.randomUUID(),code=generateRecoveryCode();
      const recovery=await buildRecoveryPayload(code,secret);
      const res=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({deviceId:id,roomSecret:secret,displayName:'Тест',...recovery})});
      if(!res.ok)throw Error('fixture failed');
      const {publicId:room}=await res.json();
      STORAGE.set(STORAGE.roomState(room),{secret,deviceId:id,recoveryCode:code});
      state.roomNames[room]='Чат '+i;saveRoomNames();upsertChat(room,{});
      result.push({id,room});
    }
    return result;
  },{count,oneGuest});
  const p=await client();
  const [main,old,unverified]=await fixtures(p,3);
  const db=new Database(path.join(temp,'test.sqlite'));
  try{
    // Reproduce the snapshot taken when a pre-account DB is first opened.
    const enroll=item=>db.prepare(
      'INSERT OR REPLACE INTO enrollment200(principal,proof,room,salt) '+
      'SELECT rec.device_id,rec.recovery_verifier,r.public_id,rec.recovery_salt FROM recovery rec '+
      'JOIN rooms r ON r.id=rec.room_id WHERE rec.device_id=?').run(item.id);
    [main,old].forEach(enroll);
    db.prepare("UPDATE participants SET access_revoked=1 WHERE device_id=?").run(unverified.id);
    const setCode=(page,item,code)=>page.evaluate(({room,code})=>{
      const key='fpchat:room:'+room,info=JSON.parse(localStorage.getItem(key)),old=info.recoveryCode;
      if(code)info.recoveryCode=code;else delete info.recoveryCode;
      localStorage.setItem(key,JSON.stringify(info));return old;
    },{room:item.room,code});
    const previewDetached=async(page,localCount,transferCount,username='')=>{
      await click(page,'Перенести данные');
      await page.locator('#newPassword').waitFor();
      assert.equal(await page.locator('#roomCode').count(),0);
      assert.equal(await page.innerText('#title'),'Создать аккаунт');
      assert.equal(await page.innerText('#summary'),'Выбрано чатов — '+transferCount+' из '+transferCount);
      assert.equal(await page.locator('[data-transfer-room]:checked').count(),transferCount);
      if(localCount)assert.equal(await page.innerText('#keepLocal summary'),'Только на этом устройстве — '+localCount);
      else assert.equal(await page.locator('#keepLocal').count(),0);
      assert.equal(await page.inputValue('#login'),username);
      assert(await page.isEditable('#login'));
    };
    const keep=async page=>page.evaluate(r=>[
      localStorage.getItem('fpchat:room:'+r.room),localStorage.getItem('fpchat:room:INCOMPLETE000001'),
      JSON.parse(localStorage.getItem('fpchat:active-chats')).some(x=>x.roomId===r.room),
      JSON.parse(localStorage.getItem('fpchat:room-names'))[r.room]||null
    ],unverified);
    await p.evaluate(()=>localStorage.setItem('fpchat:room:INCOMPLETE000001','{ "secret": "local" }'));
    const before=await keep(p);
    assert(before[0]&&before[1]&&before[2]&&before[3]);
    await p.evaluate(()=>{
      const C=FPDomainMigrationContract195,key='fpchat:nick',old=localStorage.getItem(key),value='Interrupted';
      localStorage.setItem(C.JOURNAL,JSON.stringify({schema:C.SCHEMA,changes:[{key,old,value}]}));
      localStorage.setItem(key,value);
    });
    await p.goto(origin+'/account?mode=devices');
    await click(p,'Создать аккаунт');
    await click(p,'Перенести данные');await p.locator('#keepLocal').waitFor();
    assert(await p.evaluate(()=>!localStorage.getItem(FPDomainMigrationContract195.JOURNAL)&&localStorage.getItem('fpchat:nick')!=='Interrupted'));
    assert.match(await p.innerText('#summary'),/Выбрано чатов — 2 из 2/);
    assert.match(await p.innerText('#content'),/Только на этом устройстве — 2/);
    await p.click('details summary');
    assert.match(await p.innerText('details'),/Чат 2 · Чат недоступен для переноса/);
    assert.match(await p.innerText('details'),/Неполные данные/);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await click(p,'Назад');await click(p,'Отмена');assert.deepEqual(await keep(p),before);
    assert.equal(db.prepare('SELECT count(*) n FROM account_guests200').get().n,0);
    // Even with missing local proof the main identity cannot be claimed by ID.
    const code=await setCode(p,main,null);
    await click(p,'Создать аккаунт');
    for(const value of ['wrong',code]){
      await previewDetached(p,2,2);
      await click(p,'Назад');
      assert.equal(await p.evaluate(()=>localStorage.getItem('fpchat:device-id')),main.id);
      assert.deepEqual(await keep(p),before);
      assert.equal(db.prepare('SELECT count(*) n FROM account_guests200').get().n,0);
      await setCode(p,main,value);
      await click(p,'Отмена');await click(p,'Создать аккаунт');
    }
    await click(p,'Перенести данные');await p.locator('#newPassword').waitFor();
    assert.match(await p.innerText('#summary'),/Выбрано чатов — 2 из 2/);
    console.log('PASS missing and stale local proof open registration directly, cancellation preserves guest');
    await p.fill('#login','mixed_200');await p.fill('#name','Профиль');
    await p.fill('#newPassword',pw);await p.fill('#repeat',pw);
    assert(await p.locator('#keepLocal').isVisible());
    await click(p,'Использовать резервный ключ');await click(p,'Продолжить');
    const backup=await p.locator('textarea').inputValue();
    await p.check('input[type=checkbox]');await click(p,'Создать аккаунт');
    await p.waitForURL(origin+'/');await ready(p);
    assert.deepEqual(await keep(p),before);
    assert.deepEqual(db.prepare('SELECT principal FROM account_guests200').pluck().all(),[old.id]);
    assert.equal((await fetch(origin+'/api/rooms/'+old.room+'/join',{method:'POST',headers:{Origin:origin,
      'Content-Type':'application/json'},body:JSON.stringify({deviceId:old.id})})).status,401);
    await open(p,old);
    assert.equal(await p.evaluate(()=>{runAppSyncWatchdog();return getSessionDeviceId();}),old.id);
    await p.fill('#msgInput','Старый чат');await p.click('#sendBtn');
    await p.waitForFunction(()=>!!document.querySelector('#messages .msg[data-message-id]')&&
      [...document.querySelectorAll('#messages .msg')].some(n=>Number(n.dataset.messageId)>0));
    console.log('PASS legacy participant protected by session, original identity preserved on send');
    const second=await client();
    await second.goto(origin+'/account?mode=login');
    await second.fill('#login','mixed_200');await second.fill('#password',pw);await click(second,'Войти');
    await second.fill('#recovery',backup);await click(second,'Открыть чаты');
    await second.waitForURL(origin+'/');await ready(second);
    assert.deepEqual(await keep(second),[null,null,false,null]);
    await open(second,main);await open(second,old);
    await second.locator('#messages .msg').filter({hasText:'Старый чат'}).waitFor();
    await second.evaluate(async r=>{state.roomNames[r.room]='Обновлено';saveRoomNames();await FPAccount200.sync();},old);
    assert.equal(await p.evaluate(async()=> (await FPAccount200.sync()).localCount),2);
    assert.equal(await p.evaluate(r=>state.roomNames[r.room],old),'Обновлено');
    assert.deepEqual(await keep(p),before);
    assert.equal(db.prepare('SELECT count(*) n FROM participants').get().n,3);
    console.log('PASS linked room and history on second device, retained local data survives remote changes');

    const f=await client(),[local,linked]=await fixtures(f,2);
    [local,linked].forEach(enroll);
    db.prepare("INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,'old_206','old_206','Имя')").run(local.id);
    await setCode(f,local,null);
    const snapshot=page=>page.evaluate(r=>[localStorage.getItem('fpchat:device-id'),localStorage.getItem('fpchat:room:'+r)],local.room);
    await f.goto(origin+'/account?mode=register');
    const original=await snapshot(f);
    await previewDetached(f,0,2,'old_206');
    const answer='phrase '+require('node:crypto').randomUUID();
    await f.fill('#name','Тест');await f.fill('#login','old_206');
    await f.fill('#newPassword',pw);await f.fill('#repeat',pw);
    await f.fill('#question','Какая фраза?');await f.fill('#answer',answer);
    await click(f,'Создать аккаунт');await f.locator('#status').filter({hasText:'логин текущего гостя'}).waitFor();
    assert.deepEqual(await snapshot(f),original);
    await f.fill('#login','detached_206');await click(f,'Создать аккаунт');
    await f.waitForURL(origin+'/');await ready(f);
    const after=await snapshot(f);
    assert.notEqual(after[0],local.id);assert.equal(after[1],original[1]);
    const me=await f.evaluate(async()=>{
      const r=await FPAccount200.sync();
      return {id:r.principal,linked:r.linked,local:r.localCount};
    });
    assert.deepEqual(me,{id:after[0],linked:[linked.id],local:0});
    assert.equal(db.prepare('SELECT username FROM user_profiles WHERE device_id=?').get(local.id).username,'old_206');
    assert.equal(db.prepare('SELECT count(*) n FROM enrollment200 WHERE principal=?').get(local.id).n,1);
    await open(f,local);
    await f.fill('#msgInput','Сохранено на устройстве');await f.click('#sendBtn');
    await f.waitForFunction(()=>[...document.querySelectorAll('#messages .msg')].some(n=>Number(n.dataset.messageId)>0));
    await open(f,linked);
    const next=await client();
    await next.goto(origin+'/account?mode=login');
    await next.fill('#login','detached_206');await next.fill('#password',pw);await click(next,'Войти');
    await next.fill('#answer',answer);await click(next,'Открыть чаты');
    await next.waitForURL(origin+'/');await ready(next);
    assert.deepEqual(await snapshot(next),after);
    await open(next,local);
    await next.locator('#messages .msg').filter({hasText:'Сохранено на устройстве'}).waitFor();
    assert.deepEqual(await next.evaluate(async()=>(await FPAccount200.sync()).imports),[{room:local.room,deviceId:local.id}]);
    await open(next,linked);

    // A single local room with no saved proof should never block sign-up.
    const single=await client(),[only]=await fixtures(single,1);
    enroll(only);await setCode(single,only,null);
    await single.goto(origin+'/account?mode=register');
    await previewDetached(single,0,1);
    await click(single,'Назад');
    assert.equal(await single.evaluate(()=>localStorage.getItem('fpchat:device-id')),only.id);
    db.prepare('DELETE FROM enrollment200 WHERE principal=?').run(only.id);
    await single.reload();
    await previewDetached(single,0,1);
    await single.fill('#name','Тест');await single.fill('#login','single_206');
    await single.fill('#newPassword',pw);await single.fill('#repeat',pw);
    await single.fill('#question','Какая фраза?');await single.fill('#answer',answer);
    await click(single,'Создать аккаунт');await single.waitForURL(origin+'/');await ready(single);
    assert.equal(await single.evaluate(async()=>(await FPAccount200.sync()).localCount),0);
    await open(single,only);
    const selective=await client(),[skip,take]=await fixtures(selective,2,true);
    [skip,take].forEach(enroll);
    const localRoom=page=>page.evaluate(room=>localStorage.getItem('fpchat:room:'+room),skip.room);
    const originalRoom=await localRoom(selective);
    await selective.goto(origin+'/account?mode=register');
    await click(selective,'Перенести данные');
    const toggle=selective.locator('[data-transfer-room="'+skip.room+'"]');
    assert(await toggle.isChecked());
    await toggle.uncheck();
    assert(await selective.locator('[data-transfer-room="'+take.room+'"]').isChecked());
    assert.equal(await selective.locator('input[type=file]').count(),1); // Optional avatar only.
    assert.equal(await selective.locator('a[href="/profile-transfer"]').count(),0);
    assert.equal(await selective.locator('#roomCode').count(),0);
    await selective.fill('#name','Выбор');await selective.fill('#login','mixed_200');
    await selective.fill('#newPassword',pw);await selective.fill('#repeat',pw);
    await selective.fill('#question','Какая фраза?');await selective.fill('#answer',answer);
    await click(selective,'Создать аккаунт');await selective.locator('#status').filter({hasText:'занят'}).waitFor();
    assert.equal(await localRoom(selective),originalRoom);assert.equal(await toggle.isChecked(),false);
    await selective.fill('#login','selective_206');await click(selective,'Создать аккаунт');
    await selective.waitForURL(origin+'/');await ready(selective);
    await selective.reload();await ready(selective);
    assert.equal(await selective.evaluate(async()=>(await FPAccount200.sync()).localCount),1);
    assert.equal(await localRoom(selective),originalRoom);
    const selectiveOther=await client();
    await selectiveOther.goto(origin+'/account?mode=login');
    await selectiveOther.fill('#login','selective_206');await selectiveOther.fill('#password',pw);
    await click(selectiveOther,'Войти');await selectiveOther.fill('#answer',answer);await click(selectiveOther,'Открыть чаты');
    await selectiveOther.waitForURL(origin+'/');await ready(selectiveOther);
    assert.equal(await localRoom(selectiveOther),null);
    await open(selectiveOther,take);
    console.log('PASS selected guest chats sync, opted-out chats survive reload without reaching a second device');
    assert.deepEqual(errors,[]);
    console.log('PASS single local chat with no code or enrollment opens the form and remains usable');
    console.log('PASS legacy keys transfer without a code or ownership change, failed registration preserves guest data');
  }finally{db.close();}
},{engine,hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
