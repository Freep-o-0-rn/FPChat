'use strict';
const assert=require('node:assert/strict'),{run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
const api=(p,path,body)=>p.evaluate(({path,body})=>FPAccount200.api(path,body),{path,body});
const list=p=>api(p,'contacts201',{action:'list'});
const mobile=p=>p.setViewportSize({width:390,height:844});
const menu=p=>p.locator('dialog.contacts220-menu[open]');
const modal=p=>p.locator('dialog.contacts220-dialog[open]');
const action=(p,name)=>modal(p).locator('[data-contact-action="'+name+'"]');
const row=(p,name)=>p.locator('.contacts201-row').filter({hasText:name});
const contacts=async p=>{await p.click('[data-tab201=contacts]');await p.waitForSelector('.contacts201-screen');};
const names=p=>p.locator('.contacts201-row strong').allTextContents();
async function register(p,origin,name,login){
  await p.goto(origin+'/account?mode=register');
  await wizard.fill(p,name,login,'demo456','Какая была первая игра?','отдельная тестовая фраза');
  await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
  await p.waitForFunction(()=>window.FPContacts201&&!document.getElementById('bootHold152'));
}
async function login(p,origin,username){
  await p.goto(origin+'/account?mode=login');await p.fill('#login',username);await p.fill('#password','demo456');
  await p.getByRole('button',{name:'Войти',exact:true}).click();await p.fill('#answer','отдельная тестовая фраза');
  await p.getByRole('button',{name:'Открыть чаты',exact:true}).click();await p.waitForURL(origin+'/',{timeout:30000});
  await p.waitForFunction(()=>window.FPContacts201&&!document.getElementById('bootHold152'));
}
async function openMenu(p,name){await row(p,name).locator('.contacts201-options').click();await menu(p).waitFor();}
async function closeProfile(p){await p.evaluate(()=>FPUsernameSearch143.closeProfile());await p.waitForFunction(()=>!document.querySelector('.fp-profile144-overlay'));}
async function waitName(p,name){await row(p,name).waitFor();}
async function addThroughUI(p,username){
  await p.getByRole('button',{name:'Добавить контакт',exact:true}).click();
  await p.getByRole('searchbox',{name:'Username пользователя'}).fill('@'+username);
  await p.locator('.contacts220-result-row').click();
  await p.locator('.contacts201-profile-action').click();
  await p.waitForFunction(()=>document.querySelector('.contacts201-profile-action')?.getAttribute('aria-pressed')==='true');
  await closeProfile(p);
}
run(async({newClient,origin,errors})=>{
  const a=await newClient(mobile),b=await newClient(mobile),c=await newClient(mobile),second=await newClient(mobile);
  await register(a,origin,'Яна','yana220');await register(b,origin,'Александр','alex220');await register(c,origin,'Борис','boris220');
  await contacts(a);const nav=await a.evaluate(()=>performance.timeOrigin);
  await addThroughUI(a,'boris220');await addThroughUI(a,'alex220');
  await a.waitForFunction(()=>document.querySelectorAll('.contacts201-row').length===2);
  assert.deepEqual(await names(a),['Александр','Борис']);
  assert.deepEqual(await a.locator('.contacts220-handle').allTextContents(),['@alex220','@boris220']);
  assert.deepEqual(await a.locator('.contacts220-presence').allTextContents(),['Статус недоступен','Статус недоступен']);
  const records=(await list(a)).contacts,alex=records.find(x=>x.username==='alex220'),boris=records.find(x=>x.username==='boris220');
  assert(records.every(r=>r.favorite===false));assert.equal((await list(b)).contacts.length,0);
  await row(a,'Александр').locator('.contacts201-open').click();await a.locator('.fp-profile144-overlay').waitFor();await closeProfile(a);
  await row(a,'Александр').locator('.contacts201-face').click();await a.locator('.fp-profile144-overlay').waitFor();await closeProfile(a);
  assert.equal(await a.evaluate(()=>state.view),'contacts');
  console.log('PASS 220: existing contact search, three lines, no auto-add, row fallback and distinct avatar profile');

  await login(second,origin,'yana220');await contacts(second);await waitName(second,'Борис');
  await openMenu(a,'Борис');await action(a,'favorite').click();await a.waitForFunction(()=>document.querySelector('.contacts220-group')?.textContent==='Избранное');
  assert.deepEqual(await names(a),['Борис','Александр']);
  await second.bringToFront();await second.waitForFunction(()=>document.querySelector('.contacts220-group')?.textContent==='Избранное');assert.deepEqual(await names(second),['Борис','Александр']);
  assert.equal((await list(a)).contacts.find(r=>r.id===boris.id).favorite,true);
  await assert.rejects(api(b,'contacts201',{action:'favorite',id:boris.id,favorite:false}));await assert.rejects(api(b,'contacts201',{action:'block',id:boris.id}));
  await openMenu(a,'Александр');await action(a,'rename').click();await a.getByRole('textbox',{name:'Имя контакта'}).fill('Саша');
  await a.getByRole('button',{name:'Сохранить',exact:true}).click();
  await waitName(a,'Саша');
  // Accounts with no chat room do not need an extra socket. They refresh the
  // phone book on returning to the foreground, otherwise on the existing TTL.
  await second.bringToFront();await second.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await waitName(second,'Саша');
  assert.equal((await list(a)).contacts.find(r=>r.id===alex.id).displayName,'Александр');
  await row(a,'Саша').locator('.contacts201-face').click();await a.locator('.fp-profile144-overlay').waitFor();
  assert.match(await a.locator('.fp-profile144-overlay').innerText(),/Александр/);await closeProfile(a);
  await a.getByRole('button',{name:'Сортировка контактов'}).click();await action(a,'sort-activity').click();
  assert.equal(await a.evaluate(()=>localStorage.getItem('fpchat:contacts-sort220')),'activity');
  await a.click('[data-tab201=chats]');await contacts(a);await a.getByRole('button',{name:'Сортировка контактов'}).click();assert.equal(await action(a,'sort-activity').getAttribute('aria-pressed'),'true');
  await a.keyboard.press('Escape');await modal(a).waitFor({state:'hidden'});
  console.log('PASS 220: favorites on second device, account-scoped mutations, alias stays local to Contacts, sort persists');

  // Three dots and secondary click use the same six-action menu. Check actual
  // bounds in both themes, including the narrow phone width.
  for(const theme of ['light','dark']){
    await a.setViewportSize({width:320,height:568});await a.evaluate(theme=>applyTheme(theme),theme);
    await row(a,'Саша').locator('.contacts201-open').click({button:'right'});await menu(a).waitFor();
    assert.deepEqual(await menu(a).locator('[data-contact-action]').evaluateAll(nodes=>nodes.map(n=>n.dataset.contactAction)),['write','profile','favorite','rename','block','remove']);
    const rect=await menu(a).boundingBox();assert(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=320.1&&rect.y+rect.height<=568.1);
    await a.keyboard.press('Escape');await menu(a).waitFor({state:'hidden'});
  }
  await a.setViewportSize({width:390,height:844});
  // Send a real touch sequence through Chromium's input dispatcher.
  const cdp=await a.context().newCDPSession(a);const r=await row(a,'Саша').locator('.contacts201-open').boundingBox();
  // Probe the opening guard immediately, even when the browser test is under CPU load.
  await a.evaluate(()=>{const obs=new MutationObserver(()=>{const b=document.querySelector('dialog.contacts220-menu[open] [data-contact-action=favorite]');if(!b)return;obs.disconnect();b.click();window.__guard220Probed=true;});obs.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
  await menu(a).waitFor();await a.waitForFunction(()=>window.__guard220Probed===true);assert.equal((await list(a)).contacts.find(x=>x.id===alex.id).favorite,false);
  // The opening finger may stay down well beyond the original guard.
  await a.waitForTimeout(600);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await a.waitForTimeout(450);assert.equal(await menu(a).count(),1,'release of a long hold must not dismiss the menu');await action(a,'favorite').click();await a.waitForFunction(()=>Array.from(document.querySelectorAll('.contacts220-star')).every(n=>n.style.display!=='none'));
  await openMenu(a,'Саша');await a.evaluate(()=>history.back());await menu(a).waitFor({state:'hidden'});assert.equal(await a.evaluate(()=>state.view),'contacts');assert.equal(await a.evaluate(()=>performance.timeOrigin),nav);
  console.log('PASS 220: light/dark bounds, shared right click/long press menu, 400ms guard and browser Back without reload');

  await openMenu(a,'Борис');await action(a,'block').click();await action(a,'block-confirm').click();
  await a.waitForFunction(()=>Array.from(document.querySelectorAll('.contacts201-row')).some(r=>r.textContent.includes('Борис')&&r.textContent.includes('Профиль недоступен')));
  const blocked=(await list(a)).contacts.find(r=>r.id===boris.id);assert.equal(blocked.blocked,true);assert.equal(blocked.username,null);assert.equal(blocked.presence,null);
  await openMenu(a,'Борис');assert.equal(await action(a,'write').isDisabled(),true);assert.equal(await action(a,'profile').isDisabled(),true);await action(a,'remove').click();await action(a,'remove-confirm').click();
  await row(a,'Борис').waitFor({state:'hidden'});await second.bringToFront();await second.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await second.waitForFunction(()=>!Array.from(document.querySelectorAll('.contacts201-row')).some(r=>r.textContent.includes('Борис')));
  assert.equal(await a.evaluate(()=>performance.timeOrigin),nav);assert.deepEqual(errors,[]);
  console.log('PASS 220: existing account block and privacy, remove on second device, no document reload');
}).catch(e=>{console.error(e);process.exitCode=1;});
