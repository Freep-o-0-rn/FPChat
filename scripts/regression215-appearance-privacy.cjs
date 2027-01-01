'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
run(async({newClient,errors})=>{
  const a=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const b=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const main='.fp-settings131[data-page=main]',appearance='.fp-settings131[data-page=appearance]',privacy='.fp-settings131[data-page=privacy]',messages='.fp-settings131[data-page=messages215]';
  async function settings(page){await page.evaluate(()=>setView('settings'));await page.locator(main).waitFor();}
  async function open(page,parent,name){await page.locator(parent+' [data-open="'+name+'"]').click();await page.locator('.fp-settings131[data-page="'+name+'"]').waitFor();}
  async function back(page,parent){await page.locator('.fp-settings131-back').click();await page.locator(parent).waitFor();}
  await settings(a);await open(a,main,'appearance');
  const nav=await a.evaluate(()=>performance.timeOrigin);
  const actual=()=>a.evaluate(()=>({theme:document.documentElement.dataset.theme,meta:document.querySelector('meta[name=theme-color]').content,bg:getComputedStyle(document.documentElement).backgroundColor,app:getComputedStyle(document.getElementById('appRoot')).backgroundColor}));
  await a.locator('[data-theme-choice215=dark]').click();assert.deepEqual(await actual(),{theme:'dark',meta:'#162337',bg:'rgb(22, 35, 55)',app:'rgb(22, 35, 55)'});
  await a.locator('[data-theme-choice215=light]').click();assert.deepEqual(await actual(),{theme:'light',meta:'#f6f9fd',bg:'rgb(246, 249, 253)',app:'rgb(246, 249, 253)'});
  await a.emulateMedia({colorScheme:'light'});await a.locator('[data-theme-choice215=auto]').click();await a.emulateMedia({colorScheme:'dark'});await a.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  const range=(selector,val)=>a.locator(selector).evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));},val);
  await range('#fpFont215',23);await range('#fpRadius215',5);await range('#fpTail215',50);
  assert.equal(await a.locator('.fp-appearance215-sample div').first().evaluate(e=>getComputedStyle(e).fontSize),'23px');
  assert.equal(await a.locator('.fp-appearance215-sample div').first().evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'3px');
  const shape=()=>a.locator('.fp-appearance215-sample div').evaluateAll(nodes=>nodes.map(e=>{const t=getComputedStyle(e,'::after');return [t.content,t.left,t.right,t.pointerEvents];}));
  const preview=await shape();assert.equal(preview[0][1],'-3.5px');assert.equal(preview[1][2],'-3.5px');assert(preview.every(v=>v[0]==='""'&&v[3]==='none'));
  await range('#fpTail215',0);assert((await shape()).every(v=>v[0]==='none'));
  await range('#fpTail215',50);
  for(const p of ['gradient','geometry','horizon']){await a.locator('[data-paper-choice215='+p+']').click();assert.equal(await a.evaluate(()=>document.documentElement.dataset.fpWallpaper215),p);}
  const png=await a.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=50;const ctx=c.getContext('2d');ctx.fillStyle='#47a';ctx.fillRect(0,0,50,50);return c.toDataURL().split(',')[1];});
  await a.locator('#fpWallpaperFile215').setInputFiles({name:'wallpaper.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await a.waitForFunction(()=>FPAppearance215.prefs().wallpaper==='custom');
  assert.equal(await a.evaluate(()=>performance.timeOrigin),nav);
  await a.reload();await a.waitForFunction(()=>window.FPAppearance215&&window.FPVoice&&!document.getElementById('bootHold152'));
  assert.deepEqual(await a.evaluate(()=>FPAppearance215.prefs()),{font:23,radius:5,tail:50,wallpaper:'custom',alwaysRead:false});
  await settings(a);await open(a,main,'appearance');
  await a.setViewportSize({width:320,height:568});assert(await a.locator('.fp-appearance215').evaluate(e=>e.scrollWidth<=e.clientWidth));
  await a.locator('#fpDeleteWallpaper215').click();await a.locator('#fpResetShape215').click();
  assert.deepEqual(await a.evaluate(()=>FPAppearance215.prefs()),{font:16,radius:18,tail:0,wallpaper:'default',alwaysRead:false});
  await back(a,main);
  console.log('PASS 215 theme/meta/app background, system theme change, live sliders, 3 wallpapers, custom offline image, reload, reset, mobile width');
  const create=label=>a.evaluate(async label=>{
    const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const d=await(await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Owner215',roomSecret:secret,...recovery})})).json();if(!d.publicId)throw Error(JSON.stringify(d));
    STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink});state.roomNames[d.publicId]=label;STORAGE.set(STORAGE.roomNames,state.roomNames);upsertChat(d.publicId,{});
    return {roomId:d.publicId,deviceId,invite:d.inviteLink};
  },label);
  const join=f=>b.evaluate(async invite=>{
    const deviceId=getOrCreateDeviceId(),d=await(await fetch('/api/invites/'+invite.split('/i/')[1].split(/[?#]/)[0]+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Receiver215'})})).json();
    if(!d.roomSecret)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});return deviceId;
  },f.invite);
  const from=await create('Source215'),to=await create('Target215'),receiver=await join(from);await join(to);
  async function chat(page,f){await page.evaluate(async id=>{showChatsList();await openChat(id);},f.roomId);await page.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&state.ws?.readyState===1,f.roomId);}
  await chat(a,from);await chat(b,from);await a.locator('#msgInput').fill('Protected215');await a.locator('#sendBtn').click();
  const row=b.locator('#messages .msg').filter({hasText:'Protected215'});await row.waitFor();const id=Number(await row.getAttribute('data-message-id'));assert(id>0);
  await b.evaluate(()=>{FPAppearance215.set({font:24,radius:28,tail:100,wallpaper:'geometry'});});
  assert.equal(await row.locator('.message-text').evaluate(e=>getComputedStyle(e).fontSize),'24px');
  assert.equal(await row.locator('.bubble').evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'26px');
  assert.equal(await row.locator('.bubble').evaluate(e=>getComputedStyle(e,'::after').left),'-7px');
  await a.evaluate(()=>FPAppearance215.set({tail:100}));
  const own=a.locator('#messages .msg.mine').filter({hasText:'Protected215'});await own.waitFor();
  assert.equal(await own.locator('.bubble').evaluate(e=>getComputedStyle(e,'::after').right),'-7px');
  await a.evaluate(()=>FPAppearance215.set({tail:0}));
  assert.match(await b.locator('.content.chat-content').evaluate(e=>getComputedStyle(e).backgroundImage),/repeating-linear-gradient/);
  await b.evaluate(()=>FPAppearance215.set({font:16,radius:18,tail:0,wallpaper:'default',alwaysRead:false}));

  const check=page=>page.evaluate(({r,id})=>FPForward214.eligible(r,[id]),{r:from.roomId,id});
  assert.equal(await check(b),true);
  // Construct a forward before the toggle, then publish after it: server must reject.
  const prepared=await b.evaluate(async({from,to,id,receiver})=>{
    const enc=await encryptText('Protected215',await getRoomKey(to));const forward=await encryptText(JSON.stringify({v:1,hidden:true}),await getRoomKey(to));
    return {deviceId:receiver,clientMessageId:crypto.randomUUID(),messageType:'text',...enc,forward,forwardSource215:{roomId:from,messageId:id,deviceId:receiver}};
  },{from:from.roomId,to:to.roomId,id,receiver});
  await settings(a);await open(a,main,'privacy');await open(a,privacy,'messages215');
  await a.locator('#fpBlockForward215').waitFor();await a.waitForFunction(()=>!document.querySelector('#fpBlockForward215').disabled);assert.equal(await a.locator('#fpBlockForward215').isChecked(),false);
  await a.locator('label[for=fpBlockForward215]').click();await a.waitForFunction(()=>document.querySelector('#fpForwardStatus215').textContent==='Сохранено');
  assert.equal(await check(b),false);assert.equal(await check(a),true);
  const tamper=await b.evaluate(async deviceId=>(await fetch('/api/profile/messages215',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,blockForwarding:false})})).status,from.deviceId);
  assert.equal(tamper,403);assert.equal(await check(b),false);

  const send=body=>b.evaluate(async({r,body})=>{const res=await fetch('/api/rooms/'+r+'/forward214/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:res.status,data:await res.json()};},{r:to.roomId,body});
  const rejected=await send(prepared);
  assert.equal(rejected.data.code,'FORWARD_FORBIDDEN');
  const spoof=await send({...prepared,forwardSource215:{...prepared.forwardSource215,deviceId:from.deviceId}});assert.equal(spoof.data.code,'FORWARD_SOURCE_ACTOR_MISMATCH');
  await row.locator('.bubble').click({button:'right'});await b.waitForTimeout(400);assert.equal(await b.getByRole('button',{name:'Переслать',exact:true}).count(),0);await b.evaluate(()=>FPBack192.back());
  const time=await a.evaluate(()=>performance.timeOrigin);await a.evaluate(()=>history.back());await a.locator(privacy).waitFor();assert.equal(await a.evaluate(()=>performance.timeOrigin),time);
  await open(a,privacy,'messages215');await a.waitForFunction(()=>!document.querySelector('#fpBlockForward215').disabled);assert.equal(await a.locator('#fpBlockForward215').isChecked(),true);
  await a.locator('label[for=fpBlockForward215]').click();await a.waitForFunction(()=>document.querySelector('#fpForwardStatus215').textContent==='Сохранено');assert.equal(await check(b),true);
  const accepted=await send(prepared);assert.equal(accepted.data.ok,true);
  await chat(b,to);await b.locator('#messages .msg').filter({hasText:'Protected215'}).waitFor();
  await b.locator('#msgInput').fill('Normal215');await b.locator('#sendBtn').click();await b.locator('#messages .msg').filter({hasText:'Normal215'}).waitFor();
  console.log('PASS 215 persistent privacy, old original, other denied/own allowed, server rejects prepared and spoofed forwarding, menu hides action, browser back, re-enable and normal sends');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
