'use strict';
// Test data only. Never connect this run to a deployed app or a persistent profile.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {run}=require('./browser-harness174.cjs');
const out=process.env.FP_VISUAL_OUT;
if(out)fs.mkdirSync(out,{recursive:true});
const reports=[];
run(async({newClient,errors})=>{
 for(const [width,height] of [[390,844],[320,680],[1366,880]]){
  const page=await newClient(p=>p.setViewportSize({width,height}));
  page.setDefaultTimeout(6500);
  await page.waitForFunction(()=>window.__fpSettings131Installed&&window.FPChecklist189&&window.FPLocation194&&window.FPRoomMedia191);
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  async function screen(name,theme,scope){
   await page.evaluate(t=>applyTheme(t),theme);
   await settle();
   const result=await page.evaluate(scope=>{
    const root=document.querySelector(scope);
    if(!root)throw Error('screen not mounted: '+scope);
    const rect=n=>{const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round);};
    const visible=n=>{const b=n.getBoundingClientRect();return b.width&&b.height&&b.bottom>0&&b.top<innerHeight;};
    const elements=[...root.querySelectorAll('button,input,textarea,select,.chat-row,.bubble,.fp-settings131-row,.fp-location194')].filter(visible);
    const outside=elements.filter(n=>{const r=n.getBoundingClientRect();return r.left< -1||r.right>innerWidth+1;}).map(n=>n.id||n.className).slice(0,6);
    const heights=sel=>[...root.querySelectorAll(sel)].filter(visible).map(n=>rect(n)[3]);
    const dims={};
    for(const sel of ['#mobileMenuBtn','#chatSearch','#backMob','#menuBtn','#roomInfo191','#msgInput','.composer-attach','.composer-emoji','#sendBtn','.fp-voice-record-btn','.chat-header','.composer','.messages']){
     const n=root.querySelector(sel);if(n&&visible(n))dims[sel]=rect(n);
    }
    const small=elements.filter(n=>n.tagName==='BUTTON'&&(rect(n)[2]<36||rect(n)[3]<36)).map(n=>n.id||n.className).slice(0,6);
    return {overflow:root.scrollWidth-root.clientWidth,outside,small,dims,rows:heights('.chat-row'),bubbles:heights('.bubble')};
   },scope);
   const data={width,height,theme,name,...result};
   reports.push(data);console.log('FP_VISUAL '+JSON.stringify(data));
   if(out)await page.screenshot({path:path.join(out,[width,theme,name].join('-')+'.png'),animations:'disabled'});
  }
  const both=async(name,scope)=>{for(const theme of ['dark','light'])await screen(name,theme,scope);};
  await page.evaluate(()=>{state.nick='Виктор';showChatsList();});
  if(width===390)await both('empty','.chat-list');
  const room=await page.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret='visual-fixture-'+crypto.randomUUID();
   const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
   if(!res.ok)throw Error('room: '+res.status);
   const {publicId}=await res.json();
   STORAGE.set(STORAGE.roomState(publicId),{secret,deviceId});
   upsertChat(publicId,{});
   const rows=[
    ['Аня Крылова','Да, буду через десять минут','Виктор',0],
    ['Максим','Заберу билеты по пути',null,3],
    ['Поездка на Алтай','Список покупок',null,12],
    ['Катя','До встречи!',null,0],
    ['Роман Сергеевич','Фото',null,0],
    ['Семья','Ужин в семь, всех ждём',null,2],
    ['Никита','Голосовое сообщение',null,0],
    ['Чат с очень длинным названием для проверки переноса','Хорошо, договорились',null,105],
    ['Юля','Хорошего дня!',null,0],
    ['Вика','Геопозиция',null,0],
    ['Лена','Напиши, когда доедешь',null,0],
    ['Дима','Скоро буду',null,0]
   ];
   const now=Date.now();
   state.chats=rows.map(([name,lastMessage,lastSender,unread],i)=>{
     const roomId=i?'example-'+i:publicId;
     state.roomNames[roomId]=name;
     if(i===3)state.drafts[roomId]={text:'Проверю расписание'};
     if(i===4)state.roomMute[roomId]=true;
     return {roomId,lastMessage,lastSender,unread,lastActivity:new Date(now-(i*i+1)*60000).toISOString()};
   });
   await renderChats();return publicId;
  });
  await both('chats','.chat-list');
  if(width===390){
   await page.locator('#mobileMenuBtn').click();await page.waitForTimeout(250);await screen('menu','dark','.sidebar');
   await page.evaluate(()=>closeMobileMenu());
   for(const view of ['create','join','restore','settings']){
    await page.evaluate(view=>setView(view),view);
    await screen(view,'dark','#contentPane');
   }
   await page.locator('[data-open="appearance"]').click();await screen('appearance','light','.fp-settings131');
   await page.evaluate(()=>showChatsList());
  }
  const timings=await page.evaluate(async room=>{
   const rows=state.chats.slice(),times=[];
   // Same full render path as a single preview update. Include scheduling & layout.
   for(let i=0;i<17;i++){
     const t=performance.now();
     rows[1].lastMessage='Сообщение '+i;await renderChats();void document.getElementById('chatRows').offsetHeight;
     if(i>=2)times.push(performance.now()-t);
   }
   rows[1].lastMessage='Заберу билеты по пути';
   const t=performance.now();await openChat(room);return {update:times.sort((a,b)=>a-b)[7],open:performance.now()-t};
  },room);
  await page.waitForFunction(room=>state.roomId===room&&chatViewReadyRoomId===room&&document.querySelector('#messages'),room);
  await page.locator('#msgInput').waitFor();
  const batch=await page.evaluate(()=>{
   const box=document.getElementById('messages');
   const texts=['Ты сегодня свободен?','Да, после шести. А что?','Давай прогуляемся по набережной','Можно встретиться у фонтана','Отлично! Тогда в семь?','Да, я уже в центре','Ты скоро?','Да, буду через десять минут'];
   const start=performance.now();
   texts.forEach((txt,i)=>{
    const mine=[1,4,7].includes(i);
    appendMessage(box,{id:400+i,type:'text',status:'read',sender_name:mine?'Виктор':'Аня Крылова',sender_id:mine?1:2,created_at:new Date(Date.now()-(8-i)*60000).toISOString(),reply_to_message_id:i===4?403:null},txt,mine,false);
   });
   void box.scrollHeight;return performance.now()-start;
  });
  console.log('FP_TIMING '+JSON.stringify({width,...timings,batch}));
  await both('conversation','.chat-view');
  if(width===390){
   await page.locator('#roomInfo191').click();await page.locator('.fp-media191-summary').waitFor();
   await screen('info','dark','.fp-room-media191');await page.keyboard.press('Escape');
   await page.locator('#menuBtn').click();await screen('room-menu','light','#contextMenu');await page.evaluate(()=>hideMenu());
   await page.locator('.composer-attach').click();
   const dialog=page.locator('dialog.fp-checklist-dialog189[open]');
   await dialog.waitFor();await screen('attachments','dark','dialog[open]');
   await dialog.getByRole('button',{name:'Геолокация',exact:true}).click();
   await page.locator('.fp-loc-dialog194[open]').waitFor();await screen('location','light','.fp-loc-dialog194');
   await page.locator('.fp-loc-dialog194').getByRole('button',{name:'Закрыть'}).click();
   await page.locator('.composer-attach').click();await dialog.getByRole('button',{name:'Список',exact:true}).click();
   await page.locator('input[aria-label="Название списка"]').waitFor();await screen('checklist','light','dialog[open]');
   await page.keyboard.press('Escape');
  }
  await page.evaluate(()=>{
    const box=document.getElementById('messages');
    appendMessage(box,{id:420,type:'text',status:'read',sender_name:'Аня Крылова',sender_id:2,created_at:new Date().toISOString()},'Первая строка\nСсылка https://example.org/'+('a'.repeat(105)),false,false);
    box.lastElementChild?.scrollIntoView({block:'end'});
  });
  await screen('long-text','light','.chat-view');
  await page.close();
 }
 if(out)fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(reports,null,2));
 assert.deepEqual(errors,[]);console.log('FP_VISUAL_DONE '+reports.length);
}).catch(e=>{console.error(e);process.exitCode=1;});
