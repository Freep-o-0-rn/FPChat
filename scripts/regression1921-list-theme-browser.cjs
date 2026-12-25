'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
run(async({newClient,errors})=>{
 const page=await newClient();
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>window.FPChecklist189&&window.FPBack192);
 await page.evaluate(async()=>{
  const deviceId=getOrCreateDeviceId(),secret='list-theme1921',recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
  const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
  if(!r.ok)throw Error('room '+r.status);const room=await r.json();
  STORAGE.set(STORAGE.roomState(room.publicId),{deviceId,secret});upsertChat(room.publicId,{});await openChat(room.publicId);
 });
 const d=page.locator('dialog.fp-checklist-dialog189[open]');
 await page.locator('.composer-attach').click();await d.waitFor();
 await d.getByRole('button',{name:'Список',exact:true}).click();
 await d.locator('input[aria-label="Название списка"]').fill('Покупки');
 await d.locator('input[aria-label="Пункт списка"]').first().fill('Хлеб');
 await d.getByRole('button',{name:'+ Добавить пункт',exact:true}).click();
 await d.locator('input[aria-label="Пункт списка"]').last().fill('Молоко');
 const rgb=(s)=>s.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number);
 const luminance=s=>rgb(s).map(n=>{const c=n/255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4)}).reduce((v,n,i)=>v+n*[.2126,.7152,.0722][i],0);
 const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
 for(const [theme,background,text] of [['light','rgb(255, 255, 255)','rgb(29, 39, 51)'],['dark','rgb(21, 32, 43)','rgb(231, 237, 244)']]){
  await page.evaluate(theme=>document.documentElement.setAttribute('data-theme',theme),theme);
  const c=await d.evaluate(root=>{
   const style=n=>{const s=getComputedStyle(n);return {background:s.backgroundColor,color:s.color,scheme:s.colorScheme};};
   return {dialog:style(root),field:style(root.querySelector('input')),primary:style(root.querySelector('.fp-checklist-primary189')),danger:style(root.querySelector('.fp-checklist-danger189')),width:root.getBoundingClientRect().width,scroll:root.scrollWidth,client:root.clientWidth};
  });
  assert.equal(c.dialog.background,background);assert.equal(c.dialog.color,text);assert.equal(c.dialog.scheme,theme);
  assert(contrast(c.dialog.background,c.dialog.color)>=4.5);assert(contrast(c.field.background,c.field.color)>=4.5);assert(contrast(c.primary.background,c.primary.color)>=4.5);assert(contrast(c.danger.color,c.dialog.background)>=4.5);
  assert(c.width<=390&&c.scroll<=c.client+1,JSON.stringify(c));console.log('PASS list dialog colors '+theme,JSON.stringify(c));
 }
 await d.getByRole('button',{name:'Свернуть создание списка'}).click();
 const dock=page.locator('.fp-checklist-dock189');await dock.waitFor();assert.match(await dock.innerText(),/Черновик списка/);
 await dock.getByRole('button',{name:'Развернуть'}).click();await d.waitFor();assert.equal(await d.locator('input[aria-label="Название списка"]').inputValue(),'Покупки');
 await d.getByRole('button',{name:'Отправить',exact:true}).click();
 await d.waitFor({state:'detached'});
 const row=page.locator('#messages .bubble-wrap[data-message-type="checklist"]').last();await row.locator('.fp-checklist-item189').first().waitFor();
 await row.locator('input[type=checkbox]').first().evaluate(n=>n.click());
 await row.locator('.fp-checklist-done189').waitFor();
 for(const theme of ['light','dark']){
  await page.evaluate(theme=>document.documentElement.setAttribute('data-theme',theme),theme);
  const c=await row.evaluate(root=>({bubble:getComputedStyle(root.querySelector('.bubble')).backgroundColor,done:getComputedStyle(root.querySelector('.fp-checklist-done189')).color,progress:getComputedStyle(root.querySelector('progress'),'::-webkit-progress-value').backgroundColor,check:getComputedStyle(root.querySelector('input[type=checkbox]')).accentColor,edit:getComputedStyle(root.querySelector('.fp-checklist-edit-toggle189')).color}));
  assert(contrast(c.bubble,c.done)>=4.5,JSON.stringify(c));assert.equal(c.done,c.check);assert(contrast(c.bubble,c.edit)>=3,JSON.stringify(c));console.log('PASS published list colors '+theme,JSON.stringify(c));
 }
 assert.equal(await row.locator('.fp-checklist-edit-toggle189').getAttribute('aria-label'),'Редактировать список');
 await row.locator('.fp-checklist-edit-toggle189').evaluate(n=>n.click());
 assert.equal(await row.locator('button[title="Удалить"]').count(),2);
 assert.deepEqual(errors,[]);console.log('PASS list labels, draft, creation, toggle, edit and no browser errors');
}).catch(e=>{console.error(e);process.exitCode=1;});
