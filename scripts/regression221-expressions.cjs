'use strict';
const assert=require('node:assert/strict'),{run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
const api=(p,name,body={})=>p.evaluate(({name,body})=>FPExpressions221.api(name,body),{name,body});
const mobile=p=>p.setViewportSize({width:390,height:844});
async function register(p,origin,login){await p.goto(origin+'/account?mode=register');await wizard.fill(p,'Тест '+login,login,'demo456','Какая была первая игра?','отдельная тестовая фраза');await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});await p.waitForFunction(()=>window.FPExpressions221&&window.FPMediaSend170&&!document.getElementById('bootHold152'));}
async function room(p){return p.evaluate(async()=>{const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),r=await buildRecoveryPayload(generateRecoveryCode(),secret);const response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,mode206:'private-sync',...r})});const d=await response.json();if(!response.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,mode206:'private-sync'});upsertChat(d.publicId,{mode206:'private-sync'});await openChat(d.publicId);return d.publicId;});}
run(async({newClient,origin,errors})=>{
 const a=await newClient(mobile),guest=await newClient(mobile),b=await newClient(mobile);
 await assert.rejects(api(guest,'create',{title:'Guest forbidden'}));
 await register(a,origin,'stickers221a');await register(b,origin,'stickers221b');
 const {id}=await api(a,'create',{title:'Коты и эмоции'});
 const png=await a.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=48;const x=c.getContext('2d');x.fillStyle='orange';x.fillRect(0,0,64,48);return c.toDataURL('image/png').split(',')[1];});
 const {item}=await api(a,'upload',{pack:id,kind:'sticker',name:'рыжий кот',emoji:'😺',data:png});
 assert.equal(item.width,64);assert.equal(item.height,48);
 await assert.rejects(api(b,'edit',{id,title:'steal'}));await assert.rejects(api(b,'upload',{pack:id,kind:'sticker',name:'x',data:png}));
 assert.equal(await guest.evaluate(async url=>(await fetch(url)).status,item.url),404);assert.equal(await a.evaluate(async url=>(await fetch(url)).status,item.url),200);
 await api(a,'visibility',{id,visibility:'link'});assert.equal(await guest.evaluate(async url=>(await fetch(url)).status,item.url),200);
 await api(b,'subscribe',{id});assert.equal((await api(b,'list')).added[0].id,id);
 await api(a,'visibility',{id,visibility:'private'});assert.equal((await api(b,'list')).added.length,0);
 await api(a,'visibility',{id,visibility:'public'});assert.equal((await api(guest,'list')).public.length,0);await assert.rejects(api(a,'review',{id,revision:2,action:'approve'}));assert.equal((await api(a,'pack',{id})).pack.status,'pending');
 console.log('PASS 221: account/guest boundaries, actual upload, private/link access, subscription, pending publication');
 const gif=await a.evaluate(async()=>{const frames=[new Uint8ClampedArray(8*6*4).fill(255),new Uint8ClampedArray(8*6*4).fill(120)];const blob=FPStickerEditor221.encodeGIF(frames,8,6);return await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(blob);});});
 const {item:anim}=await api(a,'upload',{kind:'gif',name:'animation',emoji:'😂',data:gif});assert(anim.animated);
 await assert.rejects(api(a,'upload',{kind:'gif',name:'static',data:png}));await assert.rejects(api(a,'upload',{kind:'sticker',pack:id,data:'PHN2Zz4='}));
 assert.equal(await a.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=20;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,20,20);x.fillStyle='red';x.fillRect(5,5,10,10);FPStickerEditor221.removeBackground(c);return [x.getImageData(0,0,1,1).data[3],x.getImageData(10,10,1,1).data[3]].join(',');}),'0,255');
 console.log('PASS 221: GIF encoder, server media type/dimensions, local background removal');
 const rid=await room(a);await a.waitForSelector('#msgInput');await a.locator('#msgInput').fill('Черновик');
 await a.locator('.composer-emoji').click();await a.waitForSelector('.fp-expression221');
 await a.locator('.fp-expression221-emoji').first().click();assert.match(await a.locator('#msgInput').inputValue(),/^Черновик/);
 await a.getByRole('button',{name:'Развернуть на весь экран',exact:true}).click();assert.equal(await a.locator('.fp-expression221-full').count(),1);
 await a.evaluate(()=>handleAndroidBackNavigation());assert.equal(await a.locator('.fp-expression221-full').count(),0);
 await a.locator('.fp-expression221-switch').getByRole('button',{name:'Стикеры',exact:true}).click();
 await a.getByRole('button',{name:'рыжий кот',exact:true}).first().waitFor({timeout:10000});
 await a.getByRole('button',{name:'рыжий кот',exact:true}).first().click();
 await a.waitForFunction(()=>document.querySelector('.msg[data-expression221=sticker]')&&Number(document.querySelector('.msg[data-expression221=sticker]').dataset.messageId)>0,{timeout:15000});
 assert.match(await a.locator('#msgInput').inputValue(),/^Черновик/);
 await a.evaluate(()=>handleAndroidBackNavigation());assert.equal(await a.locator('.fp-expression221').count(),0);assert.equal(await a.evaluate(()=>state.roomId),rid);
 console.log('PASS 221: actual panel, emoji insertion, full/back, encrypted sticker send and retained draft');
 // Real provider transport is attempted separately from the deterministic contract test.
 await a.evaluate(()=>{window.confirm=()=>true;});
 const cfg=await a.evaluate(async()=>{const c=await fetch('/api/stickers221/klipy-config').then(r=>r.json());return {enabled:c.enabled,sandbox:c.sandbox};});
 if(cfg.enabled){const live=await a.evaluate(async()=>{try{const data=await FPExpressions221.requestGIF('trending',{page:1,per_page:1,locale:'ru_RU'},AbortSignal.timeout(6500));return {ok:!!data};}catch(e){return {ok:false,error:e.message};}});console.log('KLIPY live sandbox:',JSON.stringify(live));}else console.log('KLIPY live sandbox: not configured');
 // The mock mirrors KLIPY's documented response. Verify search, direct client URLs
 // and a sent reference, without storing a provider file or URL on FPChat.
 await a.route('https://api.klipy.com/**',async route=>{await route.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify({result:true,data:{data:[{slug:'test-mood-gif',title:'Test GIF',file:{sm:{gif:{url:'https://static.klipy.com/test.gif'}},hd:{gif:{url:'https://static.klipy.com/test.gif'}}}}]}})});});
 await a.route('https://static.klipy.com/**',route=>route.fulfill({status:200,contentType:'image/gif',body:Buffer.from(gif,'base64')}));
 if(cfg.enabled){
   await a.locator('.composer-emoji').click();
   await a.locator('.fp-expression221-switch').getByRole('button',{name:'GIF',exact:true}).click();
   await a.getByRole('button',{name:'Test GIF',exact:true}).waitFor();
   await a.locator('.fp-expression221-search input').fill('cat');
   await a.getByRole('button',{name:'Test GIF',exact:true}).waitFor();
   await a.getByRole('button',{name:'Test GIF',exact:true}).click();
   await a.waitForFunction(()=>!!document.querySelector('.msg[data-expression221=klipy]'));
   await a.getByRole('button',{name:'Открыть GIF · KLIPY',exact:true}).click();
   await a.waitForSelector('.fp221-external-gif');
   assert.match(await a.locator('#msgInput').inputValue(),/^Черновик/);
   console.log('PASS 221: KLIPY contract mock, direct client loading and encrypted GIF reference');
 }
 assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
