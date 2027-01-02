'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';process.env.FPCHAT_TEST_FAKE_MIC='1';
run(async({browser,newClient,origin,errors,temp})=>{
  async function registered(name,username){
    const p=await newClient(x=>x.setViewportSize({width:390,height:844}));
    await p.goto(origin+'/account?mode=register');await wizard.fill(p,name,username,'demo456','Какая была первая игра?','тестовая фраза');
    await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
    await p.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
    return p;
  }
  const a=await registered('Owner230','owner230'),b=await registered('Member230','member230');
  const call=(p,route,body={})=>p.evaluate(({route,body})=>FPGroupCrypto230.call(route,body),{route,body});
  const crypto=(p,expr,arg)=>p.evaluate(expr,arg);
  await a.getByRole('button',{name:'Новый чат',exact:true}).click();
  await a.getByRole('button',{name:'Групповой чат',exact:true}).click();
  await a.getByLabel('Поиск по @username').fill('member230');
  await a.getByRole('button',{name:'Найти',exact:true}).click();
  await a.locator('.fp-g230-choice-list').getByText('Member230',{exact:true}).click();
  await a.getByRole('button',{name:'Далее',exact:true}).click();
  await a.getByLabel('Название',{exact:true}).fill('Группа 230');
  await a.getByLabel('Тип группы').selectOption('open');
  await a.locator('.fp-g230-create-flow').getByRole('button',{name:'Создать',exact:true}).click();
  await a.locator('.fp-g230-identity').getByText('Группа 230',{exact:true}).waitFor({timeout:30000});
  await a.locator('.fp-g230-composer .fp-voice-record-btn').waitFor();
  await a.waitForFunction(()=>document.querySelector('.fp-g230-composer')?.dataset.groupReady230==='1');
  await a.getByRole('button',{name:'Вложения',exact:true}).click();
  await a.locator('dialog.fp-attachments211[open]').getByText('Фото или видео',{exact:true}).waitFor();
  await a.locator('dialog.fp-attachments211[open]').getByText('Файл',{exact:true}).waitFor();
  await a.locator('dialog.fp-attachments211[open]').getByText('Геопозиция',{exact:true}).waitFor();
  await a.locator('dialog.fp-attachments211[open]').getByText('Список',{exact:true}).waitFor();
  await a.evaluate(()=>FPChecklist189.backDialog(document.querySelector('dialog.fp-attachments211[open]')));
  await a.getByRole('button',{name:'Эмодзи, стикеры и GIF',exact:true}).click();
  await a.locator('.fp-expression221').waitFor();
  await a.locator('.fp-expression221-grid.emoji button').first().click();
  assert((await a.locator('#groupMsgInput230').inputValue()).length>0);
  await a.evaluate(()=>FPExpressions221.back());
  await a.locator('#groupMsgInput230').fill('');
  await a.locator('.fp-g230-composer .fp-voice-record-btn').waitFor();
  console.log('PASS 230 shared attachment menu, emoji keyboard and mic/send mode');
  // Use the same recorder on Chromium's fake media device. On real devices
  // grant permission normally; this test never uses the host microphone.
  if(browser.browserType().name()==='chromium'){
    const mic=a.locator('.fp-g230-composer .fp-voice-record-btn');const box=await mic.boundingBox();
    await a.mouse.move(box.x+box.width/2,box.y+box.height/2);await a.mouse.down();
    await a.locator('.fp-g230-composer.fp-voice-recording').waitFor();await a.waitForTimeout(1200);await a.mouse.up();
    await a.locator('.fp-g230-feed .fp-voice-player').waitFor({timeout:30000});
    await a.locator('.fp-g230-feed .fp-voice-speed').click();
    assert.notEqual(await a.locator('.fp-g230-feed .fp-voice-speed').textContent(),'1×');
    console.log('PASS 230 recorded encrypted voice using shared recorder, player and playback speed');
  }

  const id=await a.evaluate(()=>FPGroups230.activeId());
  const startTime=await a.evaluate(()=>performance.timeOrigin);
  async function touch(p,selector,points,end='touchend',hold=0){
    await p.evaluate(async({selector,points,end,hold})=>{const node=document.querySelector(selector);if(!node)throw Error('Missing touch target '+selector);
      const fire=(name,[x,y])=>{const t={identifier:1,target:node,clientX:x,clientY:y,pageX:x,pageY:y};const e=new Event(name,{bubbles:true,cancelable:true});Object.defineProperties(e,{touches:{value:/touch(end|cancel)/.test(name)?[]:[t]},changedTouches:{value:[t]}});node.dispatchEvent(e);};
      fire('touchstart',points[0]);if(hold)await new Promise(r=>setTimeout(r,hold));for(const point of points.slice(1))fire('touchmove',point);fire(end,points.at(-1));
    },{selector,points,end,hold});
  }
  await touch(a,'.fp-g230-feed',[[12,400],[42,401]],'touchcancel');
  assert.equal(await a.evaluate(()=>FPGroups230.activeId()),id);
  await a.locator('.fp-g230-identity').click();await a.getByRole('tab',{name:'Участники'}).waitFor();
  await touch(a,'.fp-g230-sheet-body',[[12,400],[152,402]]);
  await a.locator('.fp-g230-profile-modal').waitFor({state:'detached'});
  assert.equal(await a.evaluate(()=>FPGroups230.activeId()),id);
  await touch(a,'.fp-g230-feed',[[12,400],[152,402]]);
  await a.waitForFunction(()=>!FPGroups230.activeId());
  assert.equal(await a.evaluate(()=>performance.timeOrigin),startTime);
  await a.evaluate(id=>FPGroups230.open(id),id);
  await a.waitForFunction(()=>document.querySelector('.fp-g230-composer')?.dataset.groupReady230==='1');
  console.log('PASS 230 shared edge-back, gesture cancellation and no reload');

  assert((await call(b,'invitations')).invitations.some(x=>x.groupId===id));
  await a.locator('.fp-g230-identity').click();
  await a.getByRole('tab',{name:'Участники'}).waitFor();
  assert.equal(await a.getByRole('button',{name:'Роли и разрешения'}).count(),0);
  await a.getByRole('tab',{name:'Медиа'}).click();
  await a.getByText('Здесь пока ничего нет',{exact:true}).waitFor();
  await a.locator('.fp-g230-profile-modal').getByRole('button',{name:'Назад'}).click();
  const send=async(p,value)=>{await p.locator('.fp-g230-composer textarea').fill(value);await p.getByRole('button',{name:'Отправить',exact:true}).click();await p.locator('.fp-g230-feed').getByText(value,{exact:true}).waitFor({timeout:20000});};
  const open=async(p)=>{await p.evaluate(id=>FPGroups230.open(id),id);await p.locator('.fp-g230-identity').getByText('Группа 230',{exact:true}).waitFor();};
  await send(a,'secret-before-join-230');
  // The ordinary search field keeps the local filter; explicit catalog search
  // puts public group matches into the same list without opening a directory.
  await b.locator('#chatSearch').fill('Группа 230');
  await b.getByRole('button',{name:'Найти группы по названию',exact:true}).click();
  await b.locator('#fp-g230-global-results').getByText('Группа 230',{exact:true}).click();
  await b.getByRole('button',{name:'Вступить',exact:true}).click();
  await b.locator('.fp-g230-identity').getByText('Группа 230',{exact:true}).waitFor({timeout:30000});
  assert.equal(await b.getByText('secret-before-join-230',{exact:true}).count(),0);
  const info=(await call(b,'info',{id})).group;assert.equal(info.me.historyFloor,info.membershipRevision);
  // Exercise the actual role screens on mobile, then assert the server state.
  await a.getByRole('button',{name:'Меню группы',exact:true}).click();
  await a.getByRole('button',{name:'Роли и разрешения',exact:true}).click();
  await a.getByLabel('Стиль').selectOption('undead');
  await a.getByRole('button',{name:'Применить шаблон',exact:true}).click();
  await a.getByText('Король-лич',{exact:true}).waitFor();
  await a.getByRole('button',{name:'Создать роль',exact:true}).click();
  await a.getByLabel('Название роли').fill('Хранитель');
  for(const label of ['Сообщения','Фото и видео','Файлы','Ставить реакции','Пересылать сообщения']){
    await a.getByLabel(label,{exact:true}).check();
  }
  await a.getByRole('button',{name:'Сохранить',exact:true}).click();
  await a.getByText('Хранитель',{exact:true}).waitFor();
  const custom=(await call(a,'roles/list',{id})).roles.find(r=>r.name==='Хранитель');
  assert(custom?.rights.includes('photo_video'));
  const grip=a.getByRole('button',{name:'Перетащить Хранитель',exact:true});
  const target=a.getByRole('button',{name:'Перетащить Некромант',exact:true});
  await grip.scrollIntoViewIfNeeded();await target.scrollIntoViewIfNeeded();
  const from=await grip.boundingBox(),to=await target.boundingBox();
  await a.mouse.move(from.x+from.width/2,from.y+from.height/2);await a.mouse.down();
  await a.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:8});await a.mouse.up();
  await a.getByRole('button',{name:'Сохранить порядок',exact:true}).click();
  await a.waitForFunction(()=>{const lines=[...document.querySelectorAll('.fp-g230-role-line strong')].map(x=>x.textContent);return lines.indexOf('Некромант')<lines.indexOf('Хранитель')&&lines.includes('Хранитель');});
  await a.waitForFunction(()=>[...document.querySelectorAll('.fp-g230-sheet button')].some(x=>x.textContent==='Сохранить порядок'&&x.disabled));
  const reordered=(await call(a,'roles/list',{id})).roles;
  assert(reordered.find(r=>r.id==='admin').rank>reordered.find(r=>r.id===custom.id).rank);
  await a.getByRole('dialog',{name:'Роли и разрешения',exact:true}).getByRole('button',{name:'Назад',exact:true}).click();
  await a.getByRole('dialog',{name:'Меню группы',exact:true}).waitFor();
  await a.getByRole('button',{name:'Участники',exact:true}).click();
  await a.getByText('Member230',{exact:true}).click();
  await a.getByLabel('Роль').selectOption(custom.id);
  await a.getByRole('button',{name:'Назначить роль',exact:true}).click();
  await a.locator('.fp-g230-row').filter({has:a.getByText('Member230',{exact:true})}).getByText('@member230 · Хранитель',{exact:true}).waitFor();
  await a.getByRole('dialog',{name:'Участники',exact:true}).getByRole('button',{name:'Назад',exact:true}).click();
  await a.getByRole('dialog',{name:'Меню группы',exact:true}).getByRole('button',{name:'Назад',exact:true}).click();
  assert.equal((await call(b,'info',{id})).group.me.roleId,custom.id);
  console.log('PASS 230 mobile role editor, preset and custom assignment; global group search');
  const aInfo=(await call(a,'info',{id})).group;
  assert.equal(aInfo.membershipRevision,info.membershipRevision);
  await assert.rejects(call(b,'crypto/keys',{id,epochs:[1]}),/GROUP_HISTORY_FORBIDDEN/);
  // Explicit refresh in test for deterministic timing, WebSocket invalidations
  // also refresh the receiving group in normal use.
  await a.getByRole('button',{name:'Обновить',exact:true}).click();
  await a.waitForFunction(()=>document.querySelector('.fp-g230-composer')?.dataset.groupReady230==="1");
  await send(a,'secret-after-join-230');
  await b.locator('.fp-g230-feed').getByText('secret-after-join-230',{exact:true}).waitFor({timeout:20000});
  // Shared appearance controls apply while the group is already mounted.
  await b.evaluate(()=>{FPAppearance215.applyTheme('light');FPAppearance215.set({font:22,radius:8,wallpaper:'geometry',alwaysRead:true});});
  const visual=await b.evaluate(()=>{const bubble=document.querySelector('.fp-g230-bubble'),text=bubble.querySelector('.message-text'),overlay=document.querySelector('.fp-g230-embedded');return {font:getComputedStyle(text).fontSize,radius:getComputedStyle(bubble).borderTopLeftRadius,overlay:getComputedStyle(overlay).backgroundColor,wall:getComputedStyle(document.querySelector('#contentPane')).backgroundImage,viewport:document.querySelector('#appRoot').classList.contains('fpchat-mobile-chat-viewport')};});
  assert.equal(visual.font,'22px');assert.equal(visual.radius,'6px');assert.equal(visual.overlay,'rgba(0, 0, 0, 0)');assert(visual.wall.includes('repeating-linear-gradient'));assert(visual.viewport);
  await b.evaluate(()=>{FPAppearance215.applyTheme('dark');FPAppearance215.set({font:16,radius:18,wallpaper:'default',alwaysRead:false});});
  // Touch hold uses the existing context owner rather than a group-only sheet.
  await touch(b,'.fp-g230-message:not(.mine) .message-text',[[160,400]],'touchend',520);
  await b.locator('.message-context-root[data-fp-group230] .message-context-copy').waitFor();
  await b.evaluate(()=>FPMessageContext216.back());
  await b.waitForTimeout(450);
  await touch(b,'.fp-g230-message:not(.mine) .message-text',[[200,400],[125,402]]);
  await b.locator('.reply-composer-bar:not([hidden])').waitFor();
  await b.getByRole('button',{name:'Отменить ответ'}).click();
  console.log('PASS 230 shared appearance, viewport, touch Long Press and swipe reply');
  // Change the ordinary account settings after a group message already exists.
  const policy=async(p,endpoint,field,value)=>p.evaluate(async({endpoint,field,value})=>{
    const response=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:localStorage.getItem('fpchat:device-id'),[field]:value})});
    const data=await response.json();if(!response.ok||data[field]!==value)throw Error('Privacy update failed '+response.status);return data[field];
  },{endpoint,field,value});
  const secretA=a.locator('.fp-g230-message').filter({has:a.getByText('secret-after-join-230',{exact:true})});
  const secretB=b.locator('.fp-g230-message').filter({has:b.getByText('secret-after-join-230',{exact:true})});
  const secretId=Number(await secretA.getAttribute('data-message230'));
  await a.evaluate(()=>FPAppearance215.set({alwaysRead:true}));
  await secretA.locator('.fp-g230-read-time').filter({hasText:'Прочитано в'}).waitFor({timeout:20000});
  assert.equal(await policy(b,'/api/profile/read-privacy216','hideReadTime',true),true);
  await a.getByRole('button',{name:'Обновить',exact:true}).click();
  await secretA.locator('.fp-g230-read-time').filter({hasText:'Прочитали: 1'}).waitFor({timeout:20000});
  assert((await call(a,'thread/readers',{id,messageId:secretId})).readers.every(r=>r.at===null));
  await policy(b,'/api/profile/read-privacy216','hideReadTime',false);
  await a.getByRole('button',{name:'Обновить',exact:true}).click();
  await secretA.locator('.fp-g230-read-time').filter({hasText:'Прочитано в'}).waitFor({timeout:20000});
  await a.evaluate(()=>FPAppearance215.set({alwaysRead:false}));
  assert.equal((await call(b,'thread/message',{id,messageId:secretId})).message.canForward,true);
  await policy(a,'/api/profile/messages215','blockForwarding',true);
  assert.equal((await call(b,'thread/message',{id,messageId:secretId})).message.canForward,false);
  await secretB.click({button:'right'});
  const contextForward=b.locator('.message-context-root[data-fp-group230] button').filter({hasText:'Переслать'});
  await contextForward.waitFor({state:'attached'});
  await b.waitForTimeout(500);
  assert.equal(await contextForward.isVisible(),false);
  await b.evaluate(()=>FPMessageContext216.back());
  await policy(a,'/api/profile/messages215','blockForwarding',false);
  await secretB.click({button:'right'});
  await contextForward.waitFor({state:'visible'});
  await b.evaluate(()=>FPMessageContext216.back());
  console.log('PASS 230 existing account privacy toggles update group read time and forwarding');
  // Shared pin dialog/list, and private pin ownership in the same group.
  await a.waitForTimeout(450);
  await secretA.click({button:'right'});
  await a.getByRole('button',{name:'Закрепить',exact:true}).click();
  await a.getByRole('button',{name:'Закрепить у всех',exact:true}).click();
  await a.locator('.chat-pin-bar').filter({hasText:'secret-after-join-230'}).waitFor();
  await b.locator('.chat-pin-bar').filter({hasText:'secret-after-join-230'}).waitFor({timeout:20000});
  await a.locator('.chat-pin-all').click();
  await a.locator('.fp-pins114-card').filter({hasText:'secret-after-join-230'}).waitFor();
  await a.locator('.fp-pins114-back').click();
  await call(a,'thread/pin',{id,messageId:secretId,scope:'shared',action:'remove'});
  await a.getByRole('button',{name:'Обновить',exact:true}).click();
  await a.locator('.chat-pin-bar').waitFor({state:'detached'});
  await b.locator('.chat-pin-bar').waitFor({state:'detached',timeout:20000});
  await secretB.click({button:'right'});
  await b.getByRole('button',{name:'Закрепить',exact:true}).click();
  await b.getByRole('button',{name:'Закрепить у себя',exact:true}).click();
  await b.locator('.chat-pin-bar').waitFor();
  assert.equal((await call(a,'thread/pins',{id})).pins.length,0);
  assert.equal((await call(b,'thread/pins',{id})).pins.length,1);
  await call(b,'thread/pin',{id,messageId:secretId,scope:'personal',action:'remove'});
  console.log('PASS 230.0.15 shared pin UI, list and personal scope');
  // The ordinary send button opens the very same scheduled dialog.
  await a.locator('#groupMsgInput230').fill('scheduled-in-group-230');
  const sendButton=a.locator('#groupSendBtn230');
  await sendButton.hover();await a.mouse.down();await a.waitForTimeout(650);await a.mouse.up();
  await a.locator('.fp-scheduled193-overlay').waitFor();
  await a.locator('.fp-scheduled193-panel').getByText('Отправить позже').click();
  await a.getByRole('button',{name:'Запланировать',exact:true}).click();
  await a.locator('.fp-scheduled193-overlay').waitFor({state:'detached'});
  const queue=await call(a,'scheduled/list',{id});assert.equal(queue.items.length,1);
  assert(!JSON.stringify(queue).includes('scheduled-in-group-230'));
  assert.equal((await call(b,'scheduled/list',{id})).items.length,0);
  await a.locator('.fp-g230-composer .fp-scheduled193-calendar').click();
  await a.locator('.fp-scheduled193-row').filter({hasText:'scheduled-in-group-230'}).getByRole('button',{name:'Изменить',exact:true}).click();
  await a.getByLabel('Текст сообщения').fill('scheduled-edited-in-group-230');
  await a.getByRole('button',{name:'Сохранить',exact:true}).click();
  await a.locator('.fp-scheduled193-row').filter({hasText:'scheduled-edited-in-group-230'}).getByRole('button',{name:'Отправить сейчас',exact:true}).click();
  await a.getByText('Нет отложенных сообщений',{exact:true}).waitFor();
  await a.evaluate(()=>FPScheduled193.close());
  await b.locator('.fp-g230-feed').getByText('scheduled-edited-in-group-230',{exact:true}).waitFor({timeout:20000});
  console.log('PASS 230.0.15 shared scheduler UI, encrypted private queue, edit and send now');
  await a.locator('#groupMsgInput230').fill('@mem');
  await a.getByRole('option',{name:/@member230/}).click();
  assert.equal(await a.locator('#groupMsgInput230').inputValue(),'@member230 ');
  await a.locator('#groupMsgInput230').fill('@member230 проверка');
  await a.getByRole('button',{name:'Отправить',exact:true}).click();
  const mention=a.locator('.fp-g230-text').filter({hasText:'@member230 проверка'});
  await mention.waitFor({timeout:20000});
  await b.locator('.fp-g230-message').filter({hasText:'@member230 проверка'}).locator('.fp-g230-mention-badge').waitFor({timeout:20000});
  await mention.locator('.fp-mention230').click();
  await a.getByRole('dialog',{name:'Профиль @member230',exact:true}).getByRole('button',{name:'Закрыть',exact:true}).click();
  console.log('PASS 230.0.16 mention autocomplete, recipient marker and authorised profile');




  await send(b,'reply-from-member-230');
  await a.locator('.fp-g230-feed').getByText('reply-from-member-230',{exact:true}).waitFor({timeout:20000});
  await send(b,'consecutive-member-230');
  const grouped=a.locator('.fp-g230-message').filter({has:a.getByText('consecutive-member-230',{exact:true})});
  await grouped.waitFor({timeout:20000});await a.waitForFunction(()=>[...document.querySelectorAll('.fp-g230-message.continuation')].some(n=>n.textContent.includes('consecutive-member-230')));
  await a.locator('.fp-g230-identity small').filter({hasText:'онлайн'}).waitFor();
  const author=a.getByRole('button',{name:'Профиль Member230',exact:true}).first();await author.click();
  await a.getByRole('dialog',{name:'Профиль @member230',exact:true}).waitFor();
  await a.getByRole('dialog',{name:'Профиль @member230',exact:true}).getByRole('button',{name:'Закрыть',exact:true}).click();
  await b.locator('.fp-g230-message').filter({has:b.getByText('secret-after-join-230',{exact:true})}).click({button:'right'});
  await b.locator('.message-context-root[data-fp-group230] .message-context-copy').waitFor();
  await b.getByRole('button',{name:'Реакция 🔥',exact:true}).click();
  await a.locator('.fp-g230-reaction [data-reaction-member230][title="Member230"]:not([hidden])').waitFor({timeout:20000});
  console.log('PASS 230 same-author grouping, online count, shared profile and reaction avatars');
  const DB=require('better-sqlite3'),db=new DB(path.join(temp,'test.sqlite'),{readonly:true});
  try{
    const rows=db.prepare('SELECT sealed FROM group_messages230').all();
    assert(rows.length>=4);assert(rows.every(x=>!x.sealed.includes('secret')&&!x.sealed.includes('reply-from')));
    assert.equal(db.prepare('SELECT count(*) n FROM group_epochs230 WHERE group_id=?').get(id).n,2);
  }finally{db.close();}
  console.log('PASS 230 actual browser group creation, open admission, hidden history, rotating envelope keys, encrypted bidirectional messages');
  // Attach a real image, verify encrypted data reaches disk and recipient loads it.
  const png=await a.evaluate(()=>{const c=document.createElement('canvas');c.width=24;c.height=24;c.getContext('2d').fillRect(0,0,24,24);return c.toDataURL('image/png').split(',')[1];});
  await b.evaluate(()=>FPStorage167.setAutoload('image',false));
  await a.locator('#groupMediaInput230').setInputFiles({name:'test230.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await a.locator('#mediaPreviewRoot .media-send-btn').click();
  await b.locator('.fp-g230-media button').filter({hasText:'test230.png'}).waitFor({timeout:30000});
  assert.equal(await b.locator('.fp-g230-media img').count(),0);
  await b.evaluate(()=>FPStorage167.setAutoload('image',true));
  await b.locator('.fp-g230-media img').waitFor({timeout:30000});
  const attachmentId=await b.locator('.fp-g230-media').getAttribute('data-attachment230');
  const storage=await b.evaluate(async attachmentId=>{const cache=await caches.open(FPStorage167.cacheName),keys=await cache.keys(),key=keys.find(x=>x.url.includes('/__fpchat_cache230/'+attachmentId+'/'));const sealed=key?await (await cache.match(key)).text():'';return {key:!!key,cipher:sealed.includes('.'),stats:await FPStorage167.getStats()};},attachmentId);
  assert(storage.key&&storage.cipher&&storage.stats.categories.image.bytes>0);
  console.log('PASS 230 common photo autoload and encrypted cache accounting');

  await b.locator('.fp-g230-media img').click();
  const viewer=b.locator('#mediaViewerRoot .fp-gallery134');
  await viewer.locator('[data-slot=current] img').waitFor({timeout:30000});
  assert.equal(await b.evaluate(()=>FPMediaManager177.currentViewer().fpGroup230),true);
  await viewer.getByRole('button',{name:'Закрыть',exact:true}).click();
  assert.equal(await b.locator('.fp-g230-feed').count(),1);
  await b.locator('.fp-g230-identity').click();
  await b.getByRole('tab',{name:'Медиа'}).click();
  await b.locator('.fp-g230-profile-modal').getByRole('button',{name:'test230.png',exact:true}).click();
  await viewer.locator('[data-slot=current] img').waitFor({timeout:30000});
  await viewer.getByRole('button',{name:'Закрыть',exact:true}).click();
  assert.equal(await b.locator('.fp-g230-profile-modal').count(),1);
  await b.locator('.fp-g230-profile-modal').getByRole('button',{name:'Назад'}).click();
  const disk=fs.readdirSync(path.join(temp,'uploads','groups230'));
  assert(disk.length>0);assert.notEqual(fs.readFileSync(path.join(temp,'uploads','groups230',disk[0]),'utf8'),Buffer.from(png,'base64').toString('utf8'));
  console.log('PASS 230 protected image attachment upload, decrypt and display');
  const cacheClear=await b.evaluate(async()=>{const result=await FPStorage167.clearCache(['image']);return {result,stats:await FPStorage167.getStats()};});
  assert(cacheClear.result.deleted>0);assert.equal(cacheClear.stats.categories.image.count,0);
  // Cache deletion is local only; the group server still permits the attachment.
  assert((await call(b,'attachment/get',{id,attachmentId,authorizeOnly:true})).authorized);

  const member=(await call(a,'members',{id})).members.find(m=>m.name==='Member230');assert(member);
  await call(a,'remove',{id,memberId:member.id});
  await assert.rejects(call(b,'thread/sync',{id}),/GROUP_MEMBER_REQUIRED/);
  await assert.rejects(call(b,'attachment/get',{id,attachmentId,authorizeOnly:true}),/GROUP_MEMBER_REQUIRED/);
  await b.waitForFunction(()=>!FPGroups230.activeId(),{},{timeout:20000});
  await a.getByRole('button',{name:'Обновить',exact:true}).click();
  await a.waitForFunction(()=>document.querySelector('.fp-g230-composer')?.dataset.groupReady230==="1");
  await send(a,'after-removal-230');
  console.log('PASS 230 revocation removes group screen, rejects history and media, new epoch sends');
  // The registered identity is sealed by the existing account key rather than
  // a per-browser key: a second device should decrypt prior authorised history.
  const a2=await newClient(x=>x.setViewportSize({width:1000,height:850}));
  await a2.goto(origin+'/account?mode=login');
  await a2.fill('#login','owner230');await a2.fill('#password','demo456');await a2.getByRole('button',{name:'Войти',exact:true}).click();
  await a2.locator('#answer').fill('тестовая фраза');await a2.getByRole('button',{name:'Открыть чаты',exact:true}).click();
  await a2.waitForURL(origin+'/',{timeout:30000});
  await a2.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
  await open(a2);
  assert.equal(await a2.locator('#contentPane > .fp-g230-embedded').count(),1);
  assert(await a2.locator('#chatRows').isVisible());
  assert.equal(await a2.evaluate(()=>document.querySelector('#appRoot').inert),false);
  console.log('PASS 230 desktop group opens in shared content pane with chat list available');
  await a2.locator('.fp-g230-feed').getByText('after-removal-230',{exact:true}).waitFor({timeout:20000});
  await a2.locator('.fp-g230-feed').getByText('secret-before-join-230',{exact:true}).waitFor({timeout:20000});
  console.log('PASS 230 existing account login on a second browser decrypts old and current epochs');
  const input=a2.locator('.fp-g230-composer textarea');
  await input.fill('encrypted-draft-230');
  // Wait for this exact new durable ciphertext, not any old draft/tombstone
  // hydrated from the group list on a second device. The latter used to allow
  // F5 before the 200 ms draft writer had even begun.
  await a2.waitForFunction(async id=>{
    const key='fpchat:group-draft230:'+(localStorage.getItem('fpchat:account200')||'')+'|'+getOrCreateDeviceId()+':'+id;
    const raw=localStorage.getItem(key);if(!raw||raw.includes('encrypted-draft-230'))return false;
    try{const row=JSON.parse(raw);if(!row.sealed)return false;const decoded=await FPGroupCrypto230.openDraft(id,row.sealed);return (typeof decoded==='string'?decoded:decoded?.text)==='encrypted-draft-230';}catch{return false;}
  },id,{timeout:15000});
  await a2.reload();await a2.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
  await a2.locator('[data-group230="'+id+'"] .draft-label').filter({hasText:'Черновик'}).waitFor({timeout:15000});
  await a2.locator('[data-group230="'+id+'"] .draft-text').filter({hasText:'encrypted-draft-230'}).waitFor({timeout:15000});
  await open(a2);await a2.waitForFunction(()=>document.querySelector('.fp-g230-composer textarea')?.value==='encrypted-draft-230');
  console.log('PASS 230 encrypted group draft restored in list and composer after reload');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
