'use strict';
const wizard=require('./account-registration-steps.cjs');
const {run}=require('./browser-harness174.cjs');
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const path=require('node:path');
const crypto=require('node:crypto');
const engine=process.env.FPCHAT_ACCOUNT_ENGINE||'chromium';
const pw='pw '+crypto.randomUUID(),answer='phrase '+crypto.randomUUID();
const button=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPMediaSend170&&!document.getElementById('bootHold152'));
const id=p=>p.evaluate(()=>localStorage.getItem('fpchat:device-id'));
const sync=p=>p.evaluate(async()=>(await FPAccount200.sync()).localCount);
const has=(p,r)=>p.evaluate(r=>!!localStorage.getItem('fpchat:room:'+r),r);
const fit=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
  [...document.querySelectorAll('.hybrid206,form')].every(el=>el.scrollWidth<=el.clientWidth+1)));
const enter=async(p,user)=>{
  await wizard.fill(p,'Тест 206',user,pw,'Как вспомнить секретную фразу?',answer);
  await fit(p);
};
run(async({newClient,origin,errors,temp})=>{
  const db=new Database(path.join(temp,'test.sqlite'));
  const client=(width=360)=>newClient(async p=>{
    p.setDefaultTimeout(16000);
    await p.setViewportSize({width,height:740});
  });
  const finish=async p=>{await button(p,'Создать аккаунт');await p.waitForURL(origin+'/');await ready(p);};
  async function create(p,mode,hours=0){
    await p.evaluate(()=>setView('create'));
    if(mode!=='direct'){
      await p.click('#private206');
      assert.equal(await p.isChecked('#sync206'),false);
      if(mode==='private-sync')await p.check('#sync206');
      await p.selectOption('#ttl206',String(hours));
    }
    await fit(p);await p.click('#createBtn');await p.waitForSelector('#inv');
    const url=await p.inputValue('#inv');
    const row=db.prepare('SELECT r.* FROM rooms r JOIN invites i ON r.id=i.room_id WHERE i.invite_code=?').get(url.split('/i/')[1]);
    assert.equal(row.mode206,mode);assert.equal(!!row.expires206,!!hours);
    await fit(p);
    return {room:row.public_id,url,id:row.id};
  }
  async function join(p,room,expected=true){
    assert.equal(await p.evaluate(url=>joinByInviteText(url),room.url),expected);
    if(expected)assert(await has(p,room.room));
  }
  try{
    const a=await client(320),b=await client(390);
    const initial=await id(a);
    await a.evaluate(()=>localStorage.setItem('fpchat:theme','dark'));
    await a.goto(origin+'/account?mode=register');
    await enter(a,'hybrid_user');assert.equal(await a.locator('textarea').count(),0);
    await finish(a);assert.notEqual(await id(a),initial);
    assert.equal(await a.evaluate(()=>localStorage.getItem('fpchat:theme')),'dark');
    console.log('PASS empty guest registers in one form with an independent ID');
    const x=await create(a,'private',1);await join(b,x);
    const y=await create(a,'private-sync');await join(b,y);
    assert.equal(await b.evaluate(r=>FPAccount200.capture()['room/'+r]===undefined,x.room),true);
    assert.equal(await a.evaluate(r=>FPAccount200.capture()['room/'+r]===undefined,x.room),true);
    const status=()=>b.evaluate(async r=>(await (await fetch('/api/chat-requests/status?targetUsername=hybrid_user&deviceId='+getOrCreateDeviceId()+'&listedRooms='+r)).json()).existingChatRoomId,x.room);
    assert.equal(await status(),null);
    const d=await create(a,'direct');await join(b,d);
    assert.equal(await status(),d.room);
    const duplicate=await create(a,'direct');await join(b,duplicate,false);
    assert.equal(db.prepare('SELECT used_at FROM invites WHERE room_id=?').get(duplicate.id).used_at,null);
    assert.equal(await sync(a),1);
    await a.evaluate(()=>setView('chats'));
    await a.locator('#accountFilters200 [data-group=private]').click();
    await a.waitForFunction(()=>document.querySelectorAll('#chatRows [data-room-id]').length===2);
    assert.equal(await a.locator('.lock206').count(),2);
    await a.locator('#accountFilters200 [data-group=all]').click();
    console.log('PASS two private rooms coexist with one personal dialog, filtering and duplicate protection');
    const c=await client(1080);
    await c.goto(origin+'/account?mode=login');
    await c.fill('#login','hybrid_user');await c.fill('#password',pw);await button(c,'Войти');
    await c.fill('#answer','wrong secret phrase');await button(c,'Открыть чаты');
    await c.locator('#status').filter({hasText:'Ответ не подошёл'}).waitFor();
    assert.equal(await c.evaluate(()=>localStorage.getItem('fpchat:account200')),null);
    await c.fill('#answer',answer);await button(c,'Открыть чаты');
    await c.waitForURL(origin+'/');await ready(c);
    assert(await has(c,d.room));assert(await has(c,y.room));assert(!await has(c,x.room));
    const openRoom=async(p,room)=>{
      await p.evaluate(async room=>{showChatsList();await openChat(room);},room);
      await p.waitForFunction(room=>state.roomId===room&&state.ws?.readyState===1&&document.querySelector('#sendForm'),room);
    };
    await openRoom(c,d.room);await openRoom(a,x.room);await openRoom(b,x.room);
    await c.evaluate(()=>{
      window.incoming206=[];
      state.ws.addEventListener('message',e=>window.incoming206.push(JSON.parse(e.data).roomId));
    });
    await b.fill('#msgInput','Локальная комната 206');await b.click('#sendBtn');
    await a.locator('#messages .msg').filter({hasText:'Локальная комната 206'}).waitFor();
    await openRoom(b,d.room);
    await b.fill('#msgInput','Личный диалог 206');await b.click('#sendBtn');
    await c.locator('#messages .msg').filter({hasText:'Личный диалог 206'}).waitFor();
    const events=await c.evaluate(()=>window.incoming206);
    assert(events.includes(d.room)&&!events.includes(x.room));
    console.log('PASS local-only room messages stay on the original WebSocket, direct messages reach paired devices');
    const saved=db.prepare('SELECT * FROM accounts200 a JOIN account_questions206 q ON q.account=a.id').get();
    assert(!JSON.stringify(saved).includes(answer));
    const invalidReset=await b.evaluate(async({answer,salt,pw})=>{
      const recovery=await FPAccount200.proof(await FPAccount200.answerKey(answer,salt));
      try{await FPAccount200.api('reset',{login:'hybrid_user',password:pw,recovery});}catch(e){return e.message;}
    },{answer,salt:saved.salt,pw});
    assert.equal(invalidReset,'RECOVERY');
    await c.evaluate(async r=>{state.roomNames[r]='На втором устройстве';saveRoomNames();await FPAccount200.sync();},d.room);
    await sync(a);
    assert(await has(a,x.room));assert.equal(await a.evaluate(r=>state.roomNames[r],d.room),'На втором устройстве');
    assert(!await has(c,x.room));
    console.log('PASS answer requires authenticated login, never resets password, local room survives remote sync without leaking');
    const before=await id(b);
    await b.goto(origin+'/account?mode=register');
    await b.locator('#summary').filter({hasText:'Чатов — 3'}).waitFor();
    await button(b,'Создать чистый аккаунт');await button(b,'Отмена');
    assert.equal(await id(b),before);assert(await has(b,x.room));
    await button(b,'Создать чистый аккаунт');await button(b,'Удалить и продолжить');
    await wizard.identity(b,'Тест 206');await b.fill('#login','hybrid_user');await wizard.submit(b);
    await b.locator('#status').filter({hasText:'занят'}).waitFor();
    assert.equal(await id(b),before);assert(await has(b,d.room));
    await wizard.login(b,'clean_206');await wizard.password(b,pw);
    await wizard.question(b,'Как вспомнить секретную фразу?',answer);await finish(b);
    assert.notEqual(await id(b),before);
    for(const row of [x,y,d])assert(!await has(b,row.room));
    assert.equal(await b.evaluate(()=>state.chats.length),0);
    assert.equal(db.prepare('SELECT count(*) n FROM participants WHERE room_id=?').get(d.id).n,2);
    console.log('PASS cancel and failed registration preserve guest, clean registration detaches locally and keeps peer history');
    db.prepare('UPDATE rooms SET expires206=? WHERE id=?').run(Date.now()-1000,x.id);
    await a.evaluate(r=>{state.chats.find(c=>c.roomId===r).expires206=Date.now()-1000;},x.room);
    for(let i=0;i<65&&db.prepare('SELECT 1 FROM rooms WHERE id=?').get(x.id);i++)await a.waitForTimeout(200);
    assert(!db.prepare('SELECT 1 FROM rooms WHERE id=?').get(x.id));
    assert(!db.prepare('SELECT 1 FROM participants WHERE room_id=?').get(x.id));
    await a.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await a.waitForFunction(r=>!localStorage.getItem('fpchat:room:'+r),x.room);
    assert(await has(a,y.room));assert(await has(a,d.room));
    assert.deepEqual(errors,[]);
    console.log('PASS private expiry uses server cascade and removes only the expired room on the device');
  }finally{db.close();}
},{engine,hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
