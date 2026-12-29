'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const wizard=require('./account-registration-steps.cjs'),sec=require('./security210-steps.cjs');
const {click,toggle,enterPin}=sec;
const password='test password 210',newPassword='new password 210',pin='5742',newPin='6391';
const api=(p,name,body={})=>p.evaluate(({name,body})=>FPAccount200.api(name,body),{name,body});
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPMediaSend170&&window.__fpSettings131Installed&&!document.getElementById('bootHold152'));
run(async({newClient,origin,errors,temp})=>{
 const p=await newClient(async p=>{
  await p.setViewportSize({width:320,height:730});
  await p.addInitScript(()=>Object.defineProperty(navigator,'userAgent',{value:navigator.userAgent+' iPhone',configurable:true}));
 });
 await p.goto(origin+'/account?mode=register');
 await wizard.fill(p,'Никита','nikita210',password,'Какая фраза?','ответ 210');await wizard.submit(p);await p.waitForURL(origin+'/');await ready(p);
 const nav=await p.evaluate(()=>performance.timeOrigin);
 const main='.fp-settings131[data-page=main]',header=p.locator('.fp-settings131-header h2'),back=p.locator('.fp-settings131-back');
 const settings=async()=>{await p.evaluate(()=>setView('settings'));await p.locator(main+' [data-open="security204"]').click();await toggle(p).waitFor();};
 const title=async name=>p.waitForFunction(name=>document.querySelector('.fp-settings131-header h2')?.textContent===name,name);
 const fit=async()=>{assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.equal(await p.evaluate(()=>performance.timeOrigin),nav);};
 const swipe=()=>p.evaluate(()=>{
   const n=document.querySelector('.fp-account209'),touch=(type,x)=>{
    const t={identifier:210,target:n,clientX:x,clientY:300},e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperties(e,{touches:{value:type==='touchend'?[]:[t]},changedTouches:{value:[t]}});n.dispatchEvent(e);return e.defaultPrevented;
   };touch('touchstart',12);touch('touchmove',150);return touch('touchend',150);
 });
 await settings();await fit();
 assert.equal(await p.locator('#content input').count(),0);
 assert.equal(await p.locator('.security210-group').count(),3);
 assert.equal(await toggle(p).getAttribute('aria-checked'),'false');
 await toggle(p).click();await title('Настроить PIN-код');await back.click();await title('Безопасность');
 assert.equal(await toggle(p).getAttribute('aria-checked'),'false');await sec.setup(p,password,pin);
 // A first-time setup enables protection in the same server write.
 let me=await api(p,'me');assert(me.security204.hasPin&&me.security204.appLock);assert.equal(me.security204.timeout,0);
 await toggle(p).click();await enterPin(p,'9876');await p.getByText('Неверный PIN-код. Попробуйте ещё раз.',{exact:true}).waitFor();
 assert.equal((await api(p,'me')).security204.appLock,true);
 await enterPin(p,pin);await title('Безопасность');assert.equal(await toggle(p).getAttribute('aria-checked'),'false');
 assert.equal((await api(p,'me')).security204.hasPin,true);
 assert.equal(await p.getByRole('button',{name:/^Автоблокировка/}).isDisabled(),true);
 await click(p,'Сменить PIN-код');await enterPin(p,newPin);await title('Повторите PIN-код');
 await enterPin(p,pin);await title('Новый PIN-код');
 await enterPin(p,newPin);await title('Повторите PIN-код');await enterPin(p,newPin);await title('Сменить PIN-код');
 await enterPin(p,pin);await title('Безопасность');
 await toggle(p).click();await enterPin(p,newPin);await title('Безопасность');
 await p.getByRole('button',{name:/^Автоблокировка/}).click();await title('Автоблокировка');assert.equal(await p.getByRole('radio',{name:'Безлимит'}).getAttribute('aria-checked'),'true');
 assert(await swipe());await title('Безопасность');await fit();
 console.log('PASS 210 compact menu, toggle cancel/wrong PIN, first setup, change with mismatch, PIN retained on disable, nested time menu and swipe');
 const cdp=await p.context().newCDPSession(p);await cdp.send('WebAuthn.enable');
 const authenticator=()=>cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 const one=await authenticator();await sec.enableBiometric(p,password,newPin,'Face ID');
 await p.getByRole('button',{name:/^Данные Face ID/}).click();await title('Данные Face ID');
 await p.getByRole('button',{name:'Действия: Пользователь 1'}).click();await click(p,'Изменить название');await title('Изменить название');await p.fill('#keyName210','Никита');await click(p,'Сохранить');
 await p.getByText('Название изменено',{exact:true}).waitFor();assert.equal((await api(p,'me')).passkeys[0].name,'Никита');
 // Enroll a distinct credential using another authenticator, preserving the first server key.
 await cdp.send('WebAuthn.removeVirtualAuthenticator',{authenticatorId:one.authenticatorId});await authenticator();
 await click(p,'Добавить ключ доступа');await p.fill('#password',password);await click(p,'Подключить');await p.getByText('Ключ добавлен',{exact:true}).waitFor();
 assert.deepEqual((await api(p,'me')).passkeys.map(k=>k.name),['Никита','Пользователь 2']);
 await fit();
 await p.getByRole('button',{name:'Действия: Никита'}).click();await click(p,'Удалить');await title('Удалить ключ доступа?');
 await back.click();await title('Данные Face ID');assert.equal((await api(p,'me')).passkeys.length,2);
 await p.getByRole('button',{name:'Удалить: Никита'}).click();await p.fill('#password',password);await click(p,'Удалить');await p.getByText('Ключ удалён',{exact:true}).waitFor();
 assert.equal((await api(p,'me')).security204.biometric,true);
 await back.click();await title('Безопасность');
 // Switch off keeps saved credentials; on uses the existing key.
 await toggle(p,'Face ID').click();await enterPin(p,newPin);await title('Безопасность');
 assert.equal((await api(p,'me')).passkeys.length,1);
 await toggle(p,'Face ID').click();await enterPin(p,newPin);await title('Безопасность');
 assert.equal((await api(p,'me')).security204.biometric,true);
 console.log('PASS 210 two real WebAuthn keys, rename, menu delete cancellation, cross delete and toggle preserves existing credentials');
 // Password change: reject current password, use actual biometric step,
 // cancel once then confirm a new password. The app remains on the same document.
 await click(p,'Сменить пароль');await p.fill('#password','wrong password');await click(p,'Продолжить');await p.getByText('Проверьте логин и пароль.',{exact:true}).waitFor();
 await p.fill('#password',password);await click(p,'Продолжить');await title('Подтвердите личность');
 await p.getByRole('button',{name:'Подтвердить через Face ID'}).click();await title('Новый пароль');
 await p.fill('#newPassword',newPassword);await p.fill('#repeat','not the same');await click(p,'Сменить пароль');await p.getByText('Пароли не совпадают.',{exact:true}).waitFor();
 await back.click();await title('Смена пароля');
 await p.fill('#password',password);await click(p,'Продолжить');await title('Подтвердите личность');
 await enterPin(p,newPin);await title('Новый пароль');await p.fill('#newPassword',newPassword);await p.fill('#repeat',newPassword);await click(p,'Сменить пароль');
 await p.getByText('Пароль изменён',{exact:true}).waitFor();assert.equal((await api(p,'me')).account,me.account);
 await p.getByRole('button',{name:/^Данные Face ID/}).click();await p.getByRole('button',{name:'Удалить: Пользователь 2'}).click();
 await p.fill('#password',newPassword);await click(p,'Удалить');await p.getByText('Ключ удалён',{exact:true}).waitFor();
 assert.equal((await api(p,'me')).security204.biometric,false);
 assert.equal((await api(p,'me')).security204.hasPin,true);
 await back.click();await title('Безопасность');await fit();
 assert.equal(await toggle(p,'Face ID').getAttribute('aria-checked'),'false');
 // Theme switch is existing app theme state; check compact controls and clipping in both themes.
 for(const theme of ['light','dark']){
  await p.evaluate(theme=>document.documentElement.setAttribute('data-theme',theme),theme);
  await p.setViewportSize({width:theme==='dark'?390:320,height:844});await fit();
  const geometry=await p.locator('.security210-row').evaluateAll(rows=>rows.every(r=>r.scrollWidth<=r.clientWidth+1&&r.getBoundingClientRect().height>=44));
  assert(geometry,'security rows clipped in '+theme);
  await p.screenshot({path:require('node:path').join(process.env.FPCHAT210_SCREENSHOT_DIR||temp,'security210-'+theme+'.png')});
 }
 await back.click();await p.locator(main).waitFor();await fit();
 console.log('PASS 210 current password, genuine WebAuthn and PIN step-up, cancellation, confirmation mismatch, password change and last-key fallback; light/dark at 320/390 px, same document');
 assert.deepEqual(errors,[]);
},{hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
