'use strict';
const assert = require('node:assert/strict');
const {run} = require('./browser-harness174.cjs');

run(async ({newClient,origin,errors}) => {
  const page=await newClient();
  await page.waitForFunction(()=>[...document.styleSheets].some(s=>s.href?.includes('/glass202.css?v=202')));
  const room=await page.evaluate(async()=>{
    const deviceId=getOrCreateDeviceId(), secret=crypto.randomUUID();
    const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const res=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({displayName:state.nick,deviceId,roomSecret:secret,...recovery})});
    const data=await res.json();
    if(!data.publicId)throw Error(JSON.stringify(data));
    STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId});
    upsertChat(data.publicId,{});
    await openChat(data.publicId);
    const box=document.getElementById('messages');
    const now=new Date().toISOString();
    appendMessage(box,{id:202001,type:'text',status:'sent',created_at:now,sender_device_id:'remote202',sender_name:'Другой'},'Тестовое сообщение '+ 'длиннаяСтрока'.repeat(32),false,false);
    appendMessage(box,{id:202002,type:'text',status:'read',created_at:now,sender_device_id:deviceId,sender_name:'Я'},'Ответ',true,false);
    return data.publicId;
  });
  for(const width of [320,390,768,1280]){
    await page.setViewportSize({width,height:844});
    for(const theme of ['light','dark']){
      await page.evaluate(theme=>applyTheme(theme),theme);
      // Allow the existing theme/viewport transitions to settle before measuring.
      await page.waitForTimeout(350);
      const result=await page.evaluate(()=>{
        const $=s=>document.querySelector(s), css=s=>getComputedStyle($(s));
        const within=(e,p)=>{const a=e.getBoundingClientRect(),b=p.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1;};
        const box=$('#messages'),incoming=$('[data-message-id="202001"] > .bubble'),outgoing=$('[data-message-id="202002"] > .bubble');
        return {incoming:getComputedStyle(incoming).backgroundColor,outgoing:getComputedStyle(outgoing).backgroundColor,
          radius:getComputedStyle(incoming).borderTopLeftRadius,author:incoming.firstElementChild.textContent,
          inBounds:within(incoming,box)&&within(outgoing,box),textFits:incoming.scrollWidth<=incoming.clientWidth+1,
          inputFits:within($('#msgInput'),$('#sendForm')),formWithin:within($('#sendForm'),$('#appRoot')),
          noBubbleBlur:css('#messages .bubble').backdropFilter==='none',
          headerControl:css('#menuBtn').color,
          pageFits:document.documentElement.scrollWidth<=innerWidth+1};
      });
      assert.notEqual(result.incoming,result.outgoing);
      assert.equal(result.incoming,theme==='dark'?'rgb(36, 53, 75)':'rgb(248, 251, 255)');
      assert.equal(result.radius,'17px');
      assert.equal(result.author,'Другой');
      assert.equal(result.headerControl,theme==='dark'?'rgb(231, 238, 249)':'rgb(35, 51, 74)');
      for(const k of ['inBounds','textFits','inputFits','formWithin','noBubbleBlur','pageFits']) assert(result[k],JSON.stringify({width,theme,k,result}));
      if(process.env.FPCHAT_SCREENSHOT202 && width===390) await page.screenshot({path:process.env.FPCHAT_SCREENSHOT202+'-'+theme+'.png'});
      console.log('PASS chat layout and theme',width,theme);
    }
  }
  await page.locator('[data-message-id="202002"] > .bubble').click({button:'right'});
  await page.locator('.message-context-menu').waitFor();
  assert(await page.locator('.message-context-action').count()>0);
  await page.keyboard.press('Escape');
  await page.locator('.message-context-menu').waitFor({state:'hidden'});
  await page.locator('.composer-attach').click();
  const attachments=page.locator('.fp-checklist-dialog189[open]');
  await attachments.waitFor();
  for(const label of ['Фото и файлы','Список','Геолокация']) await attachments.getByRole('button',{name:label,exact:true}).waitFor();
  assert.equal(await attachments.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(30, 45, 67)');
  await page.keyboard.press('Escape');
  await attachments.waitFor({state:'hidden'});
  await page.evaluate(()=>showChatsList());
  await page.setViewportSize({width:390,height:844});
  await page.locator('#fpBottomNav201').waitFor();
  assert.deepEqual(await page.locator('#fpBottomNav201 button').evaluateAll(nodes=>nodes.map(n=>n.dataset.tab201)),['contacts','chats','settings']);
  await page.locator('[data-tab201=settings]').click();
  await page.locator('.fp-settings131').waitFor();
  assert(await page.locator('.fp-settings131-row').count()>0);
  await page.goto(origin+'/account?mode=register');
  await page.waitForFunction(()=>[...document.styleSheets].some(s=>s.href?.includes('/glass202.css?v=202')));
  await page.locator('#content').waitFor();
  assert.equal(await page.locator('body').getAttribute('class'),'fp-account-glass202');
  assert.deepEqual(errors,[]);
  console.log('PASS existing menu, navigation, account theme; room',room);
}).catch(error=>{console.error(error);process.exitCode=1;});
