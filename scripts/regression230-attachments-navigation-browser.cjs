'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
const {prepareLocationMap194}=require('./location-map-fixture194.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';
run(async({newClient,origin,errors,temp})=>{
  async function registered(name,username){
    const p=await newClient(async x=>{await x.setViewportSize({width:390,height:844});await prepareLocationMap194(x);});
    await p.goto(origin+'/account?mode=register');
    await wizard.fill(p,name,username,'demo456','Какая была первая игра?','тестовая фраза');
    await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
    await p.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
    return p;
  }
  const a=await registered('AttachOwner','attachowner230'),b=await registered('AttachMember','attachmember230');
  const call=(p,route,body={})=>p.evaluate(({route,body})=>FPGroupCrypto230.call(route,body),{route,body});
  // Register both ECDH identities, then join/open through the real group view.
  await a.evaluate(()=>FPGroupCrypto230.identity().then(()=>true));
  await b.evaluate(()=>FPGroupCrypto230.identity().then(()=>true));
  const group=(await call(a,'create',{title:'Вложения 230',type:'open',history:'hidden'})).group,id=group.id;
  const member=(await call(b,'join',{id})).group;
  for(const p of [a,b]){
    await p.evaluate(id=>FPGroups230.open(id),id);
    await p.waitForFunction(()=>document.querySelector('.fp-g230-composer')?.dataset.groupReady230==='1');
  }
  const initialTime=await a.evaluate(()=>performance.timeOrigin);
  const activeSheet=p=>p.locator('.fp-g230-modal:not([inert])');
  const nativeDialog=p=>p.locator('dialog[open]').last();
  const attach=async(p,label)=>{
    await p.getByRole('button',{name:'Вложения',exact:true}).click();
    const menu=p.locator('dialog.fp-attachments211[open]');
    for(const name of ['Фото или видео','Файл','Геопозиция','Список'])await menu.getByRole('button',{name,exact:true}).waitFor();
    await menu.getByRole('button',{name:label,exact:true}).click();
  };
  async function swipe(p,selector,commit=true){
    await p.evaluate(({selector,commit})=>{
      const target=[...document.querySelectorAll(selector)].filter(n=>n.getClientRects().length).at(-1);
      if(!target)throw Error('Missing navigation target: '+selector);
      const fire=(type,x,y)=>{const t={identifier:1,target,clientX:x,clientY:y,pageX:x,pageY:y},event=new Event(type,{bubbles:true,cancelable:true});
        Object.defineProperties(event,{touches:{value:/touch(end|cancel)/.test(type)?[]:[t]},changedTouches:{value:[t]}});target.dispatchEvent(event);};
      fire('touchstart',12,380);fire('touchmove',145,382);fire(commit?'touchend':'touchcancel',145,382);
    },{selector,commit});
    await p.waitForTimeout(250);
  }
  async function sameGroup(p){assert.equal(await p.evaluate(()=>FPGroups230.activeId()),id);}
  await attach(a,'Список');
  let dialog=nativeDialog(a);
  await dialog.getByRole('textbox',{name:'Название списка'}).fill('Encrypted checklist 230');
  await dialog.getByRole('textbox',{name:'Пункт списка'}).fill('First encrypted item');
  await dialog.getByRole('button',{name:'+ Добавить пункт',exact:true}).click();
  await dialog.getByRole('textbox',{name:'Пункт списка'}).last().fill('Second encrypted item');
  await dialog.getByRole('combobox',{name:'Права доступа'}).selectOption('public');
  // Back minimizes the existing draft, not the group. Reopen it from the dock.
  await swipe(a,'.fp-checklist-dialog189[open] .fp-checklist-panel189');
  await a.locator('.fp-checklist-dock189').waitFor();
  await sameGroup(a);
  await a.getByRole('button',{name:'Развернуть',exact:true}).click();
  dialog=nativeDialog(a);assert.equal(await dialog.getByRole('textbox',{name:'Название списка'}).inputValue(),'Encrypted checklist 230');
  await dialog.getByRole('button',{name:'Отправить',exact:true}).click();
  const listA=a.locator('.fp-g230-message[data-group-structured230="checklist"]'),listB=b.locator('.fp-g230-message[data-group-structured230="checklist"]');
  await listB.getByText('First encrypted item',{exact:true}).waitFor({timeout:30000});
  await listA.getByText('Second encrypted item',{exact:true}).waitFor();
  await a.evaluate(()=>FPAppearance215.set({tail:100}));await b.evaluate(()=>FPAppearance215.set({tail:100}));
  assert.equal(await listA.locator('.bubble').evaluate(e=>getComputedStyle(e,'::after').right),'-7px');
  assert.equal(await listB.locator('.bubble').evaluate(e=>getComputedStyle(e,'::after').left),'-7px');
  await a.evaluate(()=>FPAppearance215.set({tail:0}));await b.evaluate(()=>FPAppearance215.set({tail:0}));
  assert.equal(await listA.locator('.bubble').evaluate(e=>getComputedStyle(e,'::after').content),'none');

  await listB.getByRole('checkbox').first().click();
  await listA.getByText('1 из 2 · Общий',{exact:true}).waitFor({timeout:20000});
  await listB.getByRole('button',{name:'Редактировать список',exact:true}).click();
  await listB.locator('.fp-checklist-tools189 button[title="Редактировать"]').last().click();
  dialog=nativeDialog(b);await dialog.getByPlaceholder('Текст пункта').fill('Edited encrypted item');
  await dialog.getByRole('button',{name:'Сохранить',exact:true}).click();
  await listA.getByText('Edited encrypted item',{exact:true}).waitFor({timeout:20000});
  // Reordering is the existing handle-only component, including keyboard fallback.
  await listB.getByRole('button',{name:'Переместить пункт',exact:true}).last().focus();
  await b.keyboard.press('ArrowUp');
  await a.waitForFunction(()=>document.querySelector('.fp-g230-message[data-group-structured230="checklist"] .fp-checklist-item189')?.textContent.includes('Edited encrypted item'));
  console.log('PASS 230 attachment checklist create, minimized draft, toggle, edit and reorder on two clients');
  await a.context().grantPermissions(['geolocation'],{origin});
  await a.context().setGeolocation({latitude:55.03,longitude:82.92,accuracy:10});
  await attach(a,'Геопозиция');
  dialog=nativeDialog(a);
  await dialog.getByRole('button',{name:'Моё местоположение',exact:true}).click();
  await dialog.getByText('Точка: 55.03000, 82.92000',{exact:false}).waitFor();
  await dialog.getByRole('button',{name:'Отправить точку',exact:true}).click();
  const point=b.locator('.fp-g230-message[data-group-structured230="location"]');
  await point.getByText('55.03000, 82.92000',{exact:true}).waitFor({timeout:30000});
  const bTime=await b.evaluate(()=>performance.timeOrigin);
  await point.getByRole('button',{name:'Развернуть карту на весь экран'}).click();
  const full=b.locator('.fp-loc-fullscreen194[open]');await full.waitFor();
  await full.getByRole('button',{name:'Тема карты'}).click();
  await b.getByRole('dialog',{name:'Тема карты',exact:true}).waitFor();
  await swipe(b,'.fp-loc-dialog194[open] .fp-loc-panel194',false);
  await b.getByRole('dialog',{name:'Тема карты',exact:true}).waitFor();
  await swipe(b,'.fp-loc-dialog194[open] .fp-loc-panel194');
  await b.getByRole('dialog',{name:'Тема карты',exact:true}).waitFor({state:'detached'});
  await full.waitFor();await sameGroup(b);
  // Actual browser history guard (not only a mocked callback).
  await b.evaluate(()=>history.back());
  await full.waitFor({state:'detached'});await sameGroup(b);
  assert.equal(await b.evaluate(()=>performance.timeOrigin),bTime);
  console.log('PASS 230 group point, map/theme hierarchy, cancelled swipe, browser Back without reload');
  await attach(a,'Геопозиция');
  dialog=nativeDialog(a);await dialog.getByRole('radio',{name:'Транслировать геопозицию'}).check();
  await dialog.getByRole('button',{name:'Начать трансляцию',exact:true}).click();
  const liveA=a.locator('.fp-g230-message[data-group-structured230="live_location"]'),liveB=b.locator('.fp-g230-message[data-group-structured230="live_location"]');
  await liveB.getByText('55.03000, 82.92000',{exact:true}).waitFor({timeout:30000});
  await a.context().setGeolocation({latitude:55.04,longitude:82.93,accuracy:10});
  await liveB.getByText('55.04000, 82.93000',{exact:true}).waitFor({timeout:30000});
  await a.getByRole('button',{name:'Назад',exact:true}).click();
  await a.waitForFunction(()=>!FPGroups230.activeId());
  await a.context().setGeolocation({latitude:55.05,longitude:82.94,accuracy:10});
  await liveB.getByText('55.05000, 82.94000',{exact:true}).waitFor({timeout:30000});
  await a.locator('#fp-location-menu194').click();await a.waitForFunction(id=>FPGroups230.activeId()===id,id);await sameGroup(a);
  await liveA.getByRole('button',{name:'Остановить',exact:true}).click();
  await liveB.getByText('Трансляция завершена',{exact:true}).waitFor({timeout:30000});
  console.log('PASS 230 live group location updates across navigation and stop');
  // Owner profile -> media tab -> menu -> invitation links -> QR.
  await a.locator('.fp-g230-identity').click();
  await a.getByRole('tab',{name:'Медиа',exact:true}).click();
  await activeSheet(a).getByRole('button',{name:'Меню',exact:true}).click();
  await activeSheet(a).getByRole('button',{name:'Пригласительные ссылки',exact:true}).click();
  await activeSheet(a).getByRole('button',{name:'QR-код',exact:true}).first().click();
  await activeSheet(a).getByRole('img',{name:'QR-код приглашения'}).waitFor();
  await swipe(a,'.fp-g230-modal:not([inert]) .fp-g230-sheet-body',false);
  await activeSheet(a).getByRole('img',{name:'QR-код приглашения'}).waitFor();
  await swipe(a,'.fp-g230-modal:not([inert]) .fp-g230-sheet-body');
  await activeSheet(a).getByRole('button',{name:'QR-код',exact:true}).first().waitFor();
  await a.evaluate(()=>history.back());
  await activeSheet(a).getByRole('button',{name:'Роли и разрешения',exact:true}).waitFor();
  await activeSheet(a).getByRole('button',{name:'Назад',exact:true}).click();
  await activeSheet(a).getByRole('tab',{name:'Медиа',exact:true,selected:true}).waitFor();
  await sameGroup(a);
  // All sibling group menu screens must return to the menu and then to
  // the original media tab, rather than the chat or main screen.
  await activeSheet(a).getByRole('button',{name:'Меню',exact:true}).click();
  const menuScreens=[
    ['Участники','Участники'],['Изменить информацию','Информация'],
    ['Тип, история и медленный режим','Настройки группы'],
    ['Роли и разрешения','Роли и разрешения'],['Журнал действий · 48 часов','Журнал действий'],
    ['Пригласить участников','Пригласить'],['Заявки на вступление','Заявки'],
    ['Заблокированные участники','Заблокированные'],
    ['Передать владение','Передать владение'],['Удалить группу','Удаление группы'],
    ['Уведомления','Уведомления'],['Поиск по сообщениям','Поиск по сообщениям']
  ];
  for(let i=0;i<menuScreens.length;i++){
    const [button,title]=menuScreens[i];
    await activeSheet(a).getByRole('button',{name:button,exact:true}).click();
    await a.getByRole('dialog',{name:title,exact:true}).waitFor();
    if(i%3===0)await swipe(a,'.fp-g230-modal:not([inert]) .fp-g230-sheet-body');
    else if(i%3===1)await a.evaluate(()=>history.back());
    else await a.getByRole('dialog',{name:title,exact:true}).getByRole('button',{name:'Назад',exact:true}).click();
    await a.getByRole('dialog',{name:'Меню группы',exact:true}).waitFor();
    await sameGroup(a);
  }
  await activeSheet(a).getByRole('button',{name:'Назад',exact:true}).click();
  await activeSheet(a).getByRole('tab',{name:'Медиа',exact:true,selected:true}).waitFor();
  await swipe(a,'.fp-g230-modal:not([inert]) .fp-g230-sheet-body');
  await a.waitForFunction(()=>!document.querySelector('.fp-g230-modal'));
  await sameGroup(a);
  assert.equal(await a.evaluate(()=>performance.timeOrigin),initialTime);
  console.log('PASS 230 profile/media/menu/invitation/QR one-level swipe, browser and button Back preserve chat');
  // Restrict only the added capabilities: ordinary attachment buttons remain,
  // existing lists stay readable, but mutation is disabled and rejected.
  await call(a,'restrict',{id,memberId:member.me.id,denied:['location','checklist'],until:null});
  await b.getByRole('button',{name:'Обновить',exact:true}).click();
  await b.waitForFunction(()=>!FPGroups230.structuredContext().allowed('location')&&!FPGroups230.structuredContext().allowed('checklist'));
  await b.getByRole('button',{name:'Вложения',exact:true}).click();
  const menu=b.locator('dialog.fp-attachments211[open]');await menu.getByRole('button',{name:'Фото или видео',exact:true}).waitFor();
  assert.equal(await menu.getByRole('button',{name:'Геопозиция',exact:true}).count(),0);
  assert.equal(await menu.getByRole('button',{name:'Список',exact:true}).count(),0);
  await b.evaluate(()=>FPBack192.back());
  await listB.getByRole('checkbox').first().waitFor();
  assert(await listB.getByRole('checkbox').first().isDisabled());
  const DB=require('better-sqlite3'),db=new DB(path.join(temp,'test.sqlite'),{readonly:true});
  try{
    const stored=db.prepare('SELECT state_json FROM group_structured230 WHERE group_id=?').all(id);
    assert.equal(stored.length,3);
    assert(stored.every(r=>!r.state_json.includes('encrypted item')&&!r.state_json.includes('55.03')&&!r.state_json.includes('55.05')&&!r.state_json.includes('82.94')));
    assert(db.prepare('SELECT sealed FROM group_messages230 WHERE group_id=?').all(id).every(r=>!r.sealed.includes('Encrypted checklist')));
  }finally{db.close();}
  console.log('PASS 230 role-restricted attachment actions, readable previous content and ciphertext-only storage');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
