'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const wizard=require('./account-registration-steps.cjs');
const password='test password 208',pin='5742';
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
const ready=p=>p.waitForFunction(()=>window.FPAccount200&&window.FPMediaSend170&&!document.getElementById('bootHold152'));
const api=(p,name,body={})=>p.evaluate(({name,body})=>FPAccount200.api(name,body),{name,body});
run(async({newClient,origin,errors})=>{
 const p=await newClient(async p=>{
  await p.setViewportSize({width:390,height:844});
  await p.addInitScript(()=>{
   // The real Chromium authenticator is used for successful ceremonies;
   // only the cancelled/pending operating-system dialog is controlled here.
   Object.defineProperty(navigator,'userAgent',{value:navigator.userAgent+' iPhone',configurable:true});
   if(new URLSearchParams(location.search).get('mode')!=='unlock')return;
   const original=navigator.credentials.get.bind(navigator.credentials);
   navigator.credentials.get=async options=>{
    if(!options?.publicKey)return original(options);
    sessionStorage.setItem('testBio208Count',String(1+Number(sessionStorage.getItem('testBio208Count')||0)));
    const outcome=sessionStorage.getItem('testBio208Outcome');
    if(outcome==='cancel')throw new DOMException('Test cancellation','NotAllowedError');
    if(outcome==='pending')return new Promise((resolve,reject)=>{window.cancel208=()=>reject(new DOMException('Test cancellation','NotAllowedError'));});
    return original(options);
   };
  });
 });
 await p.goto(origin+'/account?mode=register');
 await wizard.fill(p,'Проверка','face208',password,'Какая фраза?','ответ 208');
 await wizard.submit(p);await p.waitForURL(origin+'/');await ready(p);
 await p.goto(origin+'/account?mode=security');
 await click(p,'Настроить PIN-код');await p.fill('#password',password);await p.fill('#nextPin204',pin);await p.fill('#repeatPin204',pin);await click(p,'Сохранить');
 await p.getByText('Настроен',{exact:true}).waitFor();
 assert.equal(await p.getByText('Face ID',{exact:true}).count(),1);
 assert.equal(await p.getByText('Биометрия',{exact:true}).count(),0);
 const cdp=await p.context().newCDPSession(p);
 await cdp.send('WebAuthn.enable');
 await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 await click(p,'Включить Face ID');await p.fill('#password',password);await p.fill('#currentPin204',pin);await click(p,'Подключить');
 await p.getByText('Face ID подключён',{exact:true}).waitFor();
 await click(p,'Включить блокировку');await p.fill('#currentPin204',pin);await click(p,'Сохранить');
 await p.getByText('Настройки сохранены',{exact:true}).waitFor();
 assert.equal((await api(p,'me')).security204.biometric,true);
 async function lock(outcome){
  await p.evaluate(outcome=>{sessionStorage.removeItem('fpchat:unlocked204');sessionStorage.setItem('testBio208Outcome',outcome);sessionStorage.setItem('testBio208Count','0');},outcome);
  await p.goto(origin+'/account?mode=unlock');
 }
 const calls=()=>p.evaluate(()=>Number(sessionStorage.getItem('testBio208Count')||0));
 const retry=p.locator('#bioRetry208');
 async function pad(){
  await p.locator('#pin204').waitFor();
  assert.equal(await p.locator('input,textarea,[contenteditable=true]').count(),0);
  assert.equal(await p.locator('#pin204').evaluate(n=>n.tagName),'DIV');
  assert.equal(await p.locator('#pin204 .pin208-dot').count(),4);
  assert.equal(await p.locator('.pin204-pad [data-pin-digit]').count(),10);
  assert.equal(await p.evaluate(()=>document.activeElement?.matches('input,textarea,[contenteditable]')),false);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 await lock('success');await p.waitForURL(origin+'/');await ready(p);
 assert.equal(await calls(),1);
 console.log('PASS 208 Face ID label on iPhone and genuine WebAuthn auto-unlock, no button press');
 await lock('pending');await pad();
 await p.waitForFunction(()=>typeof window.cancel208==='function');
 assert.equal(await retry.isVisible(),false);assert.equal(await calls(),1);
 await p.evaluate(()=>cancel208());await retry.waitFor();
 await p.getByText('Face ID не подтверждён. Повторите попытку или введите PIN-код.',{exact:true}).waitFor();
 assert.equal(await retry.innerText(),'Повторить Face ID');
 await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await p.waitForTimeout(350);assert.equal(await calls(),1);
 // On failed/cancelled prompt keypad works, no focused password field.
 await p.locator('[data-pin-digit="5"]').click();await p.locator('[data-pin-digit="7"]').click();
 assert.equal(await p.locator('#pin204 .filled').count(),2);
 assert.equal(await p.locator('#pin204').innerText().then(x=>x.includes('57')),false);
 await click(p,'Удалить цифру');assert.equal(await p.locator('#pin204 .filled').count(),1);
 await p.keyboard.press('Backspace');assert.equal(await p.locator('#pin204 .filled').count(),0);
 for(const digit of '6789')await p.locator('[data-pin-digit="'+digit+'"]').click();
 await p.getByText('Неверный PIN-код. Попробуйте ещё раз.',{exact:true}).waitFor();
 assert.equal(await p.locator('#pin204 .filled').count(),0);await pad();
 assert.equal(await calls(),1);
 await p.evaluate(()=>sessionStorage.setItem('testBio208Outcome','success'));
 await retry.click();await p.waitForURL(origin+'/');await ready(p);
 assert.equal(await calls(),2);
 console.log('PASS 208 pending/cancelled biometric hides retry until failure; no auto-loop; masked keypad, delete, invalid PIN, real manual retry');
 await lock('cancel');await retry.waitFor();await pad();assert.equal(await calls(),1);
 const sameDoc=await p.evaluate(()=>performance.timeOrigin);
 await click(p,'Отмена');await retry.waitFor();await pad();
 await p.waitForTimeout(300);assert.equal(await calls(),1);
 assert.equal(await p.evaluate(()=>performance.timeOrigin),sameDoc);
 for(const digit of pin)await p.keyboard.press(digit);
 await p.waitForURL(origin+'/');await ready(p);assert.equal(await calls(),1);
 console.log('PASS 208 physical keyboard PIN fallback after biometric cancellation');
 await p.goto(origin+'/account?mode=security');await click(p,'Отключить Face ID');
 await p.fill('#currentPin204',pin);await click(p,'Сохранить');await p.getByText('Настройки сохранены',{exact:true}).waitFor();
 await lock('cancel');await pad();assert.equal(await retry.count(),0);await p.waitForTimeout(350);assert.equal(await calls(),0);
 for(const digit of pin)await p.locator('[data-pin-digit="'+digit+'"]').click();
 await p.waitForURL(origin+'/');await ready(p);
 console.log('PASS 208 PIN-only lock no biometric request; digit buttons unlock');
 assert.deepEqual(errors,[]);
},{hostname:'localhost'}).catch(e=>{console.error(e);process.exitCode=1;});
