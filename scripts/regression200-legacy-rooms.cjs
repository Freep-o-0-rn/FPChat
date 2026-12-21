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
  const p=await client();
  const [main,old,unverified]=await p.evaluate(async()=>{
    const result=[];
    for(let i=0;i<3;i++){
      const id=i?crypto.randomUUID():getOrCreateDeviceId(),secret=crypto.randomUUID(),code=generateRecoveryCode();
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
  });
  const db=new Database(path.join(temp,'test.sqlite'));
  try{
    // Reproduce the snapshot taken when a pre-account DB is first opened.
    for(const item of [main,old])db.prepare(
      'INSERT OR REPLACE INTO enrollment200(principal,proof,room,salt) '+
      'SELECT rec.device_id,rec.recovery_verifier,r.public_id,rec.recovery_salt FROM recovery rec '+
      'JOIN rooms r ON r.id=rec.room_id WHERE rec.device_id=?').run(item.id);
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
    assert.match(await p.innerText('#summary'),/переноса — 2/);
    assert.match(await p.innerText('#content'),/Только на этом устройстве — 2/);
    await p.click('details summary');
    assert.match(await p.innerText('details'),/Чат 2 · Доступ не подтверждён/);
    assert.match(await p.innerText('details'),/Неполные данные/);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await click(p,'Назад');await click(p,'Отмена');assert.deepEqual(await keep(p),before);
    assert.equal(db.prepare('SELECT count(*) n FROM account_guests200').get().n,0);
    // Even with missing local proof the main identity cannot be claimed by ID.
    const code=await p.evaluate(r=>{
      const key='fpchat:room:'+r.room,info=JSON.parse(localStorage.getItem(key));
      const code=info.recoveryCode;delete info.recoveryCode;localStorage.setItem(key,JSON.stringify(info));return code;
    },main);
    await click(p,'Создать аккаунт');
    await click(p,'Перенести данные');await p.fill('#roomCode','wrong');await click(p,'Продолжить');
    await p.locator('#status').filter({hasText:'Проверьте код'}).waitFor();
    await p.fill('#roomCode',code);await click(p,'Продолжить');
    await p.locator('#keepLocal').waitFor();
    console.log('PASS mixed guests preview, cancellation, missing recovery proof and wrong code');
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
    assert.deepEqual(errors,[]);
    console.log('PASS linked room and history on second device, retained local data survives remote changes');
  }finally{db.close();}
},{engine,hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
