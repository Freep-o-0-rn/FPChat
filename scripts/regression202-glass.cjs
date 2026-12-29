'use strict';
const assert = require('node:assert/strict');
const {run} = require('./browser-harness174.cjs');
const build=require('../public/version.json').build;

run(async ({newClient,origin,errors}) => {
  const page=await newClient(async p=>{
    const now=new Date().toISOString();
    await p.route('**/api/system/state?*',r=>r.fulfill({json:{ok:true,hasEvents:true,total:1,unread:0,latestAt:now}}));
    await p.route('**/api/system/events?*',r=>r.fulfill({json:{ok:true,events:[{id:1,type:'notice',createdAt:now,readAt:now,payload:{}}]}}));
    await p.route('**/api/chat-requests/mine?*',r=>r.fulfill({json:{ok:true,requests:[]}}));
  });
  const cssLoaded=p=>p.waitForFunction(expected=>[...document.styleSheets].some((s)=>s.href&&new URL(s.href).pathname==='/glass202.css'&&new URL(s.href).searchParams.get('v')===expected),build);
  await cssLoaded(page);
  const rooms=await page.evaluate(async()=>{
    const deviceId=getOrCreateDeviceId(), ids={};
    for(const [mode,name] of [['direct','Александр'],['private','Приватная комната'],['legacy','Старый чат']]){
      const secret=crypto.randomUUID();
      const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
      const mode206=mode==='legacy'?null:mode;
      const res=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({displayName:state.nick,deviceId,roomSecret:secret,mode206,...recovery})});
      const data=await res.json();
      if(!data.publicId)throw Error(JSON.stringify(data));
      STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId,mode206});
      state.roomNames[data.publicId]=name;saveRoomNames();
      upsertChat(data.publicId,{mode206,lastMessage:'Последнее сообщение',lastSender:name,lastActivity:new Date().toISOString()});
      ids[mode]=data.publicId;
    }
    await openChat(ids.direct);
    const box=document.getElementById('messages');
    const now=new Date().toISOString();
    appendMessage(box,{id:202001,type:'text',status:'read',created_at:now,sender_device_id:'remote202',sender_name:'Другой'},'Длинная строка: '+ 'проверкаСлова'.repeat(12),false,false);
    appendMessage(box,{id:202002,type:'text',status:'read',created_at:now,sender_device_id:deviceId,sender_name:'Я'},'Привет! Как дела?',true,false);
    appendMessage(box,{id:202003,type:'text',status:'read',created_at:now,sender_device_id:'remote202',sender_name:'Другой'},'Хорошо, увидимся завтра.',false,false);
    appendMessage(box,{id:202004,type:'text',status:'read',created_at:now,sender_device_id:deviceId,sender_name:'Я',reply_to_message_id:202003},'Договорились!',true,false);
    return ids;
  });
  assert.equal(await page.locator('#messages').getAttribute('data-fp-room-mode2021'),'direct');
  for(const width of [320,390,768,1280]){
    await page.setViewportSize({width,height:844});
    for(const theme of ['light','dark']){
      await page.evaluate(theme=>applyTheme(theme),theme);
      await page.waitForFunction(theme=>getComputedStyle(document.getElementById('menuBtn')).color===(theme==='dark'?'rgb(231, 238, 249)':'rgb(35, 51, 74)'),theme);
      await page.waitForTimeout(350);
      const result=await page.evaluate(()=>{
        const $=s=>document.querySelector(s), css=s=>getComputedStyle($(s));
        const within=(e,p)=>{const a=e.getBoundingClientRect(),b=p.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1;};
        const box=$('#messages'),incoming=$('[data-message-id="202001"] > .bubble'),outgoing=$('[data-message-id="202002"] > .bubble');
        const author=incoming.querySelector('.message-author2021'),header=$('.chat-header'),pane=$('.chat-view');
        const a=header.getBoundingClientRect(),b=pane.getBoundingClientRect();
        return {incoming:getComputedStyle(incoming).backgroundColor,outgoing:getComputedStyle(outgoing).backgroundColor,
          radius:getComputedStyle(incoming).borderTopLeftRadius,author:author.textContent,authorWidth:author.getBoundingClientRect().width,
          inBounds:within(incoming,box)&&within(outgoing,box),textFits:incoming.scrollWidth<=incoming.clientWidth+1,
          inputFits:within($('#msgInput'),$('#sendForm')),formWithin:within($('#sendForm'),$('#appRoot')),
          noBubbleBlur:css('#messages .bubble').backdropFilter==='none',headerControl:css('#menuBtn').color,
          headerFullWidth:Math.abs(a.left-b.left)<=1&&Math.abs(a.right-b.right)<=1,
          headerAboveMessages:a.bottom<=box.getBoundingClientRect().top+1,
          pillHidden:!$('#newMessagesPill').classList.contains('hidden')||css('#newMessagesPill').display==='none',
          scheme:css('html').colorScheme,themeColor:$('meta[name="theme-color"]').content,
          pageFits:document.documentElement.scrollWidth<=innerWidth+1};
      });
      assert.notEqual(result.incoming,result.outgoing);
      assert.equal(result.incoming,theme==='dark'?'rgb(36, 53, 75)':'rgb(248, 251, 255)');
      assert.equal(result.radius,'16px');
      assert.equal(result.author,'Другой');
      assert(result.authorWidth<=1);
      assert.equal(result.headerControl,theme==='dark'?'rgb(231, 238, 249)':'rgb(35, 51, 74)');
      assert.equal(result.scheme,theme);
      assert.equal(result.themeColor,theme==='dark'?'#162337':'#f6f9fd');
      for(const k of ['inBounds','textFits','inputFits','formWithin','noBubbleBlur','headerFullWidth','headerAboveMessages','pillHidden','pageFits']) assert(result[k],JSON.stringify({width,theme,k,result}));
      if(process.env.FPCHAT_SCREENSHOT202&&[390,1280].includes(width))await page.screenshot({path:process.env.FPCHAT_SCREENSHOT202+'-chat-'+width+'-'+theme+'.png'});
      console.log('PASS direct chat layout and theme',width,theme);
    }
  }
  assert(await page.locator('[data-message-id="202004"] .reply-block').isVisible());
  await page.locator('[data-message-id="202002"] > .bubble').click({button:'right'});
  await page.locator('.message-context-menu').waitFor();
  assert(await page.locator('.message-context-action').count()>0);
  await page.keyboard.press('Escape');
  await page.locator('.message-context-menu').waitFor({state:'hidden'});
  await page.locator('.composer-attach').click();
  const attachments=page.locator('.fp-checklist-dialog189[open]');
  await attachments.waitFor();
  for(const label of ['Фото или видео','Файл','Геопозиция','Список']) await attachments.getByRole('button',{name:label,exact:true}).waitFor();
  assert.equal(await attachments.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(30, 45, 67)');
  await page.keyboard.press('Escape');
  await attachments.waitFor({state:'hidden'});
  // Actual encrypted upload through the existing file input and preview.
  const base64=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=480;c.height=360;
    const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,480,360);
    g.addColorStop(0,'#476c95');g.addColorStop(1,'#c5a183');
    ctx.fillStyle=g;ctx.fillRect(0,0,480,360);
    ctx.fillStyle='#f4eee6';ctx.beginPath();ctx.arc(310,100,40,0,2*Math.PI);ctx.fill();
    ctx.fillStyle='#263f54';ctx.beginPath();ctx.moveTo(0,360);ctx.lineTo(200,110);ctx.lineTo(345,360);ctx.fill();
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.locator('#mediaFileInput').setInputFiles({name:'preview-test.png',mimeType:'image/png',buffer:Buffer.from(base64,'base64')});
  await page.locator('.media-preview-overlay').waitFor();
  await page.locator('.media-send-btn').click();
  await page.locator('#messages .media-grid.one .media-thumb').waitFor();
  await page.waitForFunction(()=>document.querySelector('#messages .media-grid.one .media-thumb')?.naturalWidth>0);
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});await page.waitForTimeout(350);
    const size=await page.locator('#messages .media-grid.one').evaluate(grid=>{
      const b=grid.closest('.bubble').getBoundingClientRect(),g=grid.getBoundingClientRect();
      return {width:g.width,frame:b.width-g.width};
    });
    assert(size.width<=340.5&&size.frame<=12,JSON.stringify(size));
    if(process.env.FPCHAT_SCREENSHOT202 && width!==320)await page.screenshot({path:process.env.FPCHAT_SCREENSHOT202+'-media-'+width+'.png'});
  }
  await page.locator('#messages .media-grid.one .media-tile').click();
  await page.locator('.media-viewer-overlay').waitFor();
  await page.locator('.media-viewer-close').click();
  await page.locator('.media-viewer-overlay').waitFor({state:'hidden'});
  console.log('PASS media upload, compact preview, viewer and existing attachments/context menu');
  for(const mode of ['private','legacy']){
    await page.evaluate(async({id,mode})=>{
      showChatsList();await openChat(id);
      appendMessage(document.getElementById('messages'),{id:mode==='private'?202010:202011,type:'text',status:'read',created_at:new Date().toISOString(),sender_device_id:'remote202',sender_name:'Автор комнаты'},'Тест',false,false);
    },{id:rooms[mode],mode});
    const author=page.locator('#messages .message-author2021').last();
    assert.equal(await author.textContent(),'Автор комнаты');
    assert(await author.evaluate(n=>n.getBoundingClientRect().width>1));
    console.log('PASS author remains visible in',mode);
  }
  await page.evaluate(()=>showChatsList());
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});await page.waitForTimeout(350);
    await page.locator('#chatRows .chat-row').first().waitFor();
    await page.locator('#fpSystemChatHost145 .chat-row').waitFor();
    const result=await page.evaluate(()=>{
      const r=document.querySelector('#chatRows .chat-row'),s=document.querySelector('#fpSystemChatHost145 .chat-row');
      const a=r.querySelector('.p-row206').getBoundingClientRect(),b=s.querySelector('.fp-system145-icon').getBoundingClientRect();
      const css=getComputedStyle(r),line=getComputedStyle(r,'::after');
      return {radius:css.borderRadius,border:css.borderBottomColor,lineLeft:line.left,avatarWidth:a.width,systemWidth:b.width,avatarAlign:Math.abs(a.left-b.left)<=1,scroll:document.documentElement.scrollWidth<=innerWidth+1};
    });
    assert.equal(result.radius,'0px');assert.equal(result.border,'rgba(0, 0, 0, 0)');assert.equal(result.lineLeft,'73px');
    assert.equal(result.avatarWidth,result.systemWidth);assert(result.avatarAlign&&result.scroll,JSON.stringify(result));
    if(process.env.FPCHAT_SCREENSHOT202&&width!==320)await page.screenshot({path:process.env.FPCHAT_SCREENSHOT202+'-list-'+width+'.png'});
    console.log('PASS aligned list and system row',width);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('#fpBottomNav201').waitFor();
  assert.deepEqual(await page.locator('#fpBottomNav201 button').evaluateAll(nodes=>nodes.map(n=>n.dataset.tab201)),['contacts','chats','settings']);
  await page.locator('[data-tab201=settings]').click();
  await page.locator('.fp-settings131').waitFor();
  assert(await page.locator('.fp-settings131-row').count()>0);
  await page.goto(origin+'/account?mode=register');
  await cssLoaded(page);
  await page.locator('#content').waitFor();
  assert.equal(await page.locator('body').getAttribute('class'),'fp-account-glass202');
  assert.deepEqual(errors,[]);
  console.log('PASS existing navigation and account theme');
}).catch(error=>{console.error(error);process.exitCode=1;});
