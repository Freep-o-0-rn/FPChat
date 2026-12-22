'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const Database=require('better-sqlite3');
const path=require('node:path');
const {run}=require('./browser-harness174.cjs');
const engine=process.env.FPCHAT_ACCOUNT_ENGINE||'chromium';
const button=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPMediaSend170&&!document.getElementById('bootHold152'));
const sync=p=>p.evaluate(async()=>(await FPAccount200.sync()).localCount);
const snapshot=p=>p.evaluate(()=>({
  rooms:state.chats.map(x=>x.roomId).sort(),contacts:FPAccount200.json(FPAccount200.CONTACTS,[]).sort(),
  favorites:FPAccount200.json(FPAccount200.FAVORITES,[]).sort(),names:Object.keys(state.roomNames).sort(),
  muted:Object.keys(state.roomMute).sort()
}));
async function open(p,room){
  await p.evaluate(async id=>{showChatsList();await openChat(id);},room);
  await p.waitForFunction(id=>state.roomId===id&&state.ws?.readyState===1&&document.querySelector('#sendForm'),room);
}
run(async({newClient,origin,temp,errors})=>{
  const db=new Database(path.join(temp,'test.sqlite'));
  const client=()=>newClient(async p=>{
    p.setDefaultTimeout(16000);
    await p.setViewportSize({width:393,height:852});
    p.on('pageerror',e=>console.error('Browser error on',new URL(p.url()).pathname,e.name));
    p.on('requestfailed',req=>console.error('Interrupted request',new URL(req.url()).pathname.split('/').pop(),req.failure()?.errorText));
  });
  try{
    for(const skip of [0,2,1]){
      const reuse=skip===1;
      const user=reuse?'test':'nine_chats_'+skip,password=reuse?'pass_6':randomUUID(),answer=randomUUID();
      const first=await client();
      const {rooms,id}=await first.evaluate(async reuse=>{
        const id=getOrCreateDeviceId(),rooms=[];
        for(let i=0;i<9;i++){
          const secret=crypto.randomUUID(),code=generateRecoveryCode(),recovery=await buildRecoveryPayload(code,secret);
          const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({deviceId:id,displayName:'Тест',roomSecret:secret,...recovery})});
          if(!r.ok)throw Error('fixture failed');
          const {publicId:room}=await r.json();
          // No anchor code. One fixture still holds an older independent credential.
          STORAGE.set(STORAGE.roomState(room),{secret,deviceId:id,...(reuse&&i===0?{recoveryCode:code}:{})});
          state.roomNames[room]=['Анна','Иван','Семья','Олег','Александра','Друзья','Роман','Борис','Дарья'][i];
          state.roomMute[room]=true;upsertChat(room,{});rooms.push(room);
        }
        saveRoomNames();saveRoomMute();
        for(const key of [FPAccount200.FAVORITES,FPAccount200.CONTACTS])localStorage.setItem(key,JSON.stringify(rooms));
        localStorage.setItem('fpchat:theme','dark');
        return {rooms,id};
      },reuse);
      db.prepare('INSERT OR REPLACE INTO enrollment200(principal,proof,room,salt) '+
        'SELECT rec.device_id,rec.recovery_verifier,r.public_id,rec.recovery_salt FROM recovery rec '+
        'JOIN rooms r ON r.id=rec.room_id WHERE rec.device_id=? ORDER BY rec.id DESC LIMIT 1').run(id);
      const prior=reuse?user:'prior_'+skip;
      db.prepare("INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,?,?,'Тест')").run(id,prior,prior);
      if(reuse)db.prepare('INSERT INTO guest_login_proofs206(guest,login,room,salt,proof) '+
        'SELECT rec.device_id,?,r.public_id,rec.recovery_salt,rec.recovery_verifier FROM recovery rec '+
        'JOIN rooms r ON r.id=rec.room_id WHERE rec.device_id=? AND r.public_id=?').run(user,id,rooms[0]);
      const before=await snapshot(first);
      // Finish the background catalog/room reads before navigating away.
      // WebKit reports interrupted page loads as access-control errors.
      await first.waitForLoadState('networkidle');
      await first.goto(origin+'/account?mode=register');
      await button(first,'Перенести данные');await first.locator('#newPassword').waitFor();
      const all=first.locator('#transferAll'),checked=first.locator('[data-transfer-room]:checked');
      assert.equal(await checked.count(),9);assert(await all.isChecked());
      assert.equal(await first.locator('#roomCode,#keepLocal,[href="/profile-transfer"]').count(),0);
      assert.equal(await first.locator('input[type=file]').count(),1);
      assert.equal(await first.innerText('#summary'),'Выбрано чатов — 9 из 9');
      for(const width of [320,393]){
        await first.setViewportSize({width,height:852});
        assert(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
          [...document.querySelectorAll('fieldset,label')].every(x=>x.scrollWidth<=x.clientWidth+1)));
      }
      await all.uncheck();assert.equal(await checked.count(),0);
      await all.check();assert.equal(await checked.count(),9);
      for(const room of rooms.slice(0,skip))await first.locator('[data-transfer-room="'+room+'"]').uncheck();
      assert.equal(await all.isChecked(),!skip);
      assert.equal(await first.innerText('#summary'),'Выбрано чатов — '+(9-skip)+' из 9');
      if(reuse){
        assert.equal(await first.inputValue('#login'),user);
        const info=first.locator('#loginStatus');
        await info.filter({hasText:'ваш текущий логин'}).waitFor();
        await first.fill('#login','nine_chats_0');await info.filter({hasText:'занят'}).waitFor();
        await first.fill('#login','abc');await info.filter({hasText:'От 4'}).waitFor();
        await first.fill('#login','@TeSt');await info.filter({hasText:'ваш текущий логин'}).waitFor();
      }else await first.fill('#login',user);
      await first.fill('#name',reuse?'Vi':'Тест');
      await first.fill('#newPassword',password);await first.fill('#repeat',password);
      await first.fill('#question','Какая фраза?');await first.fill('#answer',answer);
      if(reuse){
        await first.fill('#newPassword','short');await first.fill('#repeat','short');
        await button(first,'Создать аккаунт');await first.locator('#status').filter({hasText:'от 6 до 256'}).waitFor();
        await first.fill('#newPassword',password);await first.fill('#repeat',password);
      }
      await button(first,'Создать аккаунт');await first.waitForURL(origin+'/');await ready(first);
      if(reuse){
        const row=db.prepare('SELECT device_id,display_name FROM user_profiles WHERE username_normalized=?').get(user);
        assert.equal(row.display_name,'Vi');assert.notEqual(row.device_id,id);
        assert.equal(row.device_id,await first.evaluate(()=>getOrCreateDeviceId()));
        const out=await first.evaluate(async()=>(await fetch('/api/users/by-username?username=TeSt')).json());
        assert.equal(out.user.username,user);
        console.log('PASS current login reused across guest ID change, short display name, 4-character search and 6-character password');
      }
      // A 500 ms network-idle window can end just as the debounced account
      // update starts. Observe that update and wait for the same sync to settle.
      await first.waitForLoadState('networkidle');
      const saved=first.waitForResponse(r=>r.url()===origin+'/api/accounts200/me'&&r.ok());
      await first.evaluate(()=>saveRoomNames());
      await (await saved).finished();
      assert.equal(await sync(first),skip);
      assert.deepEqual(errors,[],'browser errors before account reload');
      await first.reload();await ready(first);
      assert.deepEqual(errors,[],'browser errors after account reload');
      assert.equal(await sync(first),skip);
      assert.deepEqual(await snapshot(first),before);
      assert.equal(db.prepare('SELECT count(*) n FROM account_guests200 WHERE principal=?').get(id).n,0);
      assert.equal(db.prepare('SELECT count(*) n FROM account_room_imports206 WHERE device=?').get(id).n,9-skip);
      const second=await client();
      if(reuse){
        await second.waitForFunction(()=>window.FPUsernameSearch143);
        await second.fill('#chatSearch','@TeSt');
        await second.locator('[aria-label="Открыть профиль @test"]').waitFor();
        await second.fill('#chatSearch','');
      }
      await second.waitForLoadState('networkidle');
      await second.goto(origin+'/account?mode=login');
      await second.fill('#login',user);await second.fill('#password',password);await button(second,'Войти');
      await second.fill('#answer',answer);await button(second,'Открыть чаты');
      await second.waitForURL(origin+'/');await ready(second);
      assert.equal(await sync(second),0);
      const expected=rooms.slice(skip).sort();
      for(const arr of Object.values(await snapshot(second)))assert.deepEqual(arr,expected);
      await open(second,rooms[8]);
      await second.evaluate(async room=>{state.roomNames[room]='Новое имя';saveRoomNames();await FPAccount200.sync();},rooms[8]);
      assert.equal(await sync(first),skip);
      assert.deepEqual(await snapshot(first),before);
      assert.equal(await first.evaluate(room=>state.roomNames[room],rooms[8]),'Новое имя');
      if(skip){
        await second.evaluate(()=>{window.observedRooms=[];state.ws.addEventListener('message',e=>window.observedRooms.push(JSON.parse(e.data).roomId));});
        await open(first,rooms[0]);
        await first.fill('#msgInput','Только здесь');await first.click('#sendBtn');
        await first.waitForFunction(()=>[...document.querySelectorAll('#messages .msg')].some(n=>Number(n.dataset.messageId)>0));
        assert(!(await second.evaluate(()=>window.observedRooms)).includes(rooms[0]));
      }
      assert.deepEqual(errors,[],'browser errors after second-device login');
      console.log('PASS '+(9-skip)+'/9 guest chats, contacts, favorites, names, mute preferences and local exclusions survive login and remote sync');
    }
    assert.deepEqual(errors,[]);
  }finally{db.close();}
},{engine,hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
