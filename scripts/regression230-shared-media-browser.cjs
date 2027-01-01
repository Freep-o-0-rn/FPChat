'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';
run(async({newClient,origin,errors})=>{
  async function registered(name,username){
    const p=await newClient(async x=>{await x.setViewportSize({width:390,height:844});await x.route("**/api/stickers221/klipy-config",r=>r.fulfill({json:{enabled:false}}));});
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
  await call(b,'join',{id});
  for(const p of [a,b]){
    await p.evaluate(id=>FPGroups230.open(id),id);
    await p.waitForFunction(()=>document.querySelector('.fp-g230-composer')?.dataset.groupReady230==='1');
  }
  const fs=require('node:fs'),bytes=fs.readFileSync(path.join(__dirname,'fixtures/mp4-gif226.mp4'));
  for(const p of [a,b]){p.setDefaultTimeout(30000);p.on('pageerror',e=>console.log('Page error',e.message));p.on('dialog',d=>console.log('Dialog',d.message()));}
  const video='.fp-g230-message .fp226-chat-gif';
  const playing=async p=>p.waitForFunction(selector=>{
    const v=document.querySelector(selector);return v&&!v.hidden&&!v.paused&&v.readyState>=2&&v.videoWidth===96&&v.getBoundingClientRect().height>10;
  },video);
  await a.evaluate(data=>FPExpressions221.api('upload',{kind:'gif',name:'TestGIF230',data}),bytes.toString('base64'));
  await a.locator('#groupMsgInput230').fill('Черновик группы');
  await a.locator('.composer-emoji').click();
  await a.locator('.fp-expression221-switch').getByRole('button',{name:'GIF',exact:true}).click();
  await a.getByRole('button',{name:'Мои GIF',exact:true}).click();
  await b.evaluate(()=>FPExpressions221.setAutoloadGIF(false));
  await a.getByRole('button',{name:'TestGIF230',exact:true}).click();
  await playing(a);
  assert.equal(await a.locator('#groupMsgInput230').inputValue(),'Черновик группы');
  await b.locator('.fp-g230-message .fp223-local-gif-action').waitFor();
  assert.equal(await b.locator(video).getAttribute('src'),null);
  await b.locator('.fp-g230-message .media-tile').click();
  await playing(b);
  for(const p of [a,b]){
    const actual=await p.locator(video).evaluate(async v=>Array.from(new Uint8Array(await (await fetch(v.src)).arrayBuffer())));
    assert.deepEqual(Buffer.from(actual),bytes);
  }
  console.log('PASS 230 My GIF MP4 on sender and recipient, original bytes, shared manual playback, text draft intact');
  await a.evaluate(()=>FPExpressions221.openManager());
  const auto=a.getByLabel('Автоматическое воспроизведение');
  await auto.uncheck();
  await a.waitForFunction(()=>!FPExpressions221.autoplay()&&document.querySelector('.fp226-chat-gif')?.paused);
  await auto.check();
  await a.evaluate(()=>FPExpressions221.closeModal());
  await playing(a);
  console.log('PASS 230 GIF autoplay toggle stops and restarts a visible animation in place');
  await a.evaluate(()=>{
    FPExpressions221.back();
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){
      if(this.matches('.fp226-chat-gif')){
        HTMLMediaElement.prototype.play=play;
        return Promise.reject(new DOMException('Gesture required','NotAllowedError'));
      }
      return play.call(this);
    };
  });
  await a.locator('#groupBack230').click();
  await a.waitForFunction(()=>!FPGroups230.activeId());
  await a.evaluate(id=>FPGroups230.open(id),id);
  await a.locator('.fp-g230-message .fp223-local-gif-action').filter({hasText:'Воспроизвести'}).click();
  await playing(a);
  console.log('PASS 230 denied autoplay keeps one-tap playback after group reopen');
  await b.evaluate(()=>FPExpressions221.setAutoloadGIF(true));
  const png=await a.evaluate(()=>{const c=document.createElement('canvas');c.width=48;c.height=30;c.getContext('2d').fillRect(0,0,48,30);return c.toDataURL().split(',')[1];});
  const photo={name:'shared.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
  await a.locator('#groupMediaInput230').setInputFiles(photo);
  const root=a.locator('#mediaPreviewRoot'),dock=a.locator('#fp-media212-dock');
  await root.locator('.media-caption-input').fill('Подпись альбома');
  await root.locator('.fp-media212-picker').setInputFiles(photo);
  await root.locator('.media-preview-item').nth(1).waitFor();
  await root.locator('.fp-media212-minimize').click();
  await dock.getByRole('button',{name:'Развернуть'}).click();
  assert.equal(await root.locator('.media-caption-input').inputValue(),'Подпись альбома');
  await root.locator('[data-remove="1"]').click();
  assert.equal(await root.locator('.media-preview-item').count(),1);
  await root.locator('.fp-media212-picker').setInputFiles(photo);
  await root.locator('.media-preview-item').nth(1).waitFor();
  await root.locator('.media-send-btn').click();
  await b.getByText('Подпись альбома',{exact:true}).waitFor();
  const tiles=b.locator('.media-grid.few .fp-g230-media img.fp-g230-image');
  await tiles.nth(1).waitFor();
  const boxes=await tiles.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  assert.equal(boxes.length,2);assert.equal(boxes[0].y,boxes[1].y);assert(boxes[0].right<=boxes[1].left&&boxes[1].right<=390);
  console.log('PASS 230 shared photo preview, plus, remove, caption, minimize, restore and send');
  const paste=async(selector)=>a.evaluate(({selector,png})=>{
    const data=new DataTransfer();data.items.add(new File([Uint8Array.from(atob(png),x=>x.charCodeAt(0))],'paste.png',{type:'image/png'}));
    document.querySelector(selector).dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  },{selector,png});
  await paste('#groupMsgInput230');await root.locator('.media-caption-input').waitFor();
  assert.equal(await root.locator('.media-caption-input').inputValue(),'Черновик группы');
  await paste('.media-caption-input');await root.locator('.media-preview-item').nth(1).waitFor();
  await root.locator('.fp-media212-discard').click();
  assert.equal(await a.locator('#groupMsgInput230').inputValue(),'Черновик группы');
  console.log('PASS 230 repeated paste, cancel, original group caption recovered');
  let unblock,entered;const gate=new Promise(r=>unblock=r),started=new Promise(r=>entered=r);
  await a.route('**/groups230/attachment/upload',async route=>{entered();await gate;await route.continue();},{times:1});
  await a.locator('#groupDocumentInput230').setInputFiles({name:'test.txt',mimeType:'text/plain',buffer:Buffer.from('hello')});
  await root.locator('.media-caption-input').fill('Файл в фоне');
  await root.locator('.media-send-btn').click();
  await Promise.race([started,a.waitForTimeout(5000).then(()=>{throw Error('Upload missing');})]);
  await a.locator('#groupBack230').click();
  await a.waitForFunction(()=>!FPGroups230.activeId());
  await dock.locator('.fp-media212-row').waitFor();unblock();
  await b.getByText('Файл в фоне',{exact:true}).waitFor();await a.waitForFunction(()=>!FPMediaSend170.hasPending());
  await a.evaluate(id=>FPGroups230.open(id),id);
  await a.getByText('Файл в фоне',{exact:true}).waitFor();
  const card=b.getByRole('button',{name:'Скачать test.txt'});
  await card.waitFor();assert.match(await card.innerText(),/5 Б/);
  const [download]=await Promise.all([b.waitForEvent('download'),card.click()]);
  assert.equal(download.suggestedFilename(),'test.txt');
  assert.equal(fs.readFileSync(await download.path(),'utf8'),'hello');
  console.log('PASS 230 background file upload after leaving chat, correct destination and one-tap file card download');
  // Simulate a lost acknowledgement after the server has accepted a message.
  let attempts=0;
  await a.route('**/groups230/thread/send',async route=>{
    attempts++;
    if(attempts===1){const response=await route.fetch();assert(response.ok());await route.abort();}else await route.continue();
  });
  await a.locator('#groupMediaInput230').setInputFiles(photo);
  await root.locator('.media-caption-input').fill('Без дублей');
  await root.locator('.media-send-btn').click();
  await dock.locator('.fp-media212-retry').click();
  await a.waitForFunction(()=>!FPMediaSend170.hasPending());
  await b.getByText('Без дублей',{exact:true}).waitFor();
  assert.equal(attempts,2);
  await b.locator('#groupBack230').click();
  await b.waitForFunction(()=>!FPGroups230.activeId());
  await b.evaluate(id=>FPGroups230.open(id),id);
  assert.equal(await b.getByText('Без дублей',{exact:true}).count(),1);
  console.log('PASS 230 retry after lost acknowledgement does not duplicate attachment');
  const gif=await a.evaluate(async()=>{
    const frames=[new Uint8ClampedArray(32*24*4).fill(255),new Uint8ClampedArray(32*24*4).fill(130)];
    return Array.from(new Uint8Array(await FPStickerEditor221.encodeGIF(frames,32,24).arrayBuffer()));
  });
  await a.locator('#groupMediaInput230').setInputFiles({name:'animated.gif',mimeType:'image/gif',buffer:Buffer.from(gif)});
  await root.locator('.media-send-btn').click();
  for(const p of [a,b])await p.waitForFunction(()=>{
    const img=document.querySelector('.fp-g230-message .fp2262-gif-image img');
    return img?.naturalWidth===32&&img.getBoundingClientRect().height>0;
  });
  console.log('PASS 230 native animated GIF from picker displays on both clients');
  await a.locator('#groupMediaInput230').setInputFiles({name:'myclip.mp4',mimeType:'video/mp4',buffer:bytes});
  await root.getByLabel('Отправить как GIF',{exact:true}).check();
  await root.locator('.media-send-btn').click();
  for(const p of [a,b])await p.waitForFunction(selector=>document.querySelectorAll(selector).length===2,video);
  console.log('PASS 230 preview MP4 toggle sends as GIF on both clients');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
