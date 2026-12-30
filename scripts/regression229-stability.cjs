'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const gif=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');
const mp4=fs.readFileSync(path.join(__dirname,'fixtures/mp4-gif226.mp4')).toString('base64');
run(async({newClient,origin,errors})=>{
 let configRequests=0,providerRequests=0;
 const p=await newClient(async p=>{
   await p.setViewportSize({width:390,height:844});
   await p.route('**/api/stickers221/klipy-config',r=>++configRequests===1?r.abort('failed'):r.fulfill({json:{enabled:true,key:'TEST_CLIENT',sandbox:true}}));
   await p.route('https://api.klipy.com/**',r=>{providerRequests++;return r.fulfill({headers:{'access-control-allow-origin':'*'},json:{result:true,data:{data:[{slug:'audit',title:'Audit GIF',file:{sm:{gif:{url:'https://static.klipy.com/audit.gif',width:100,height:100}}}}],has_next:false}}});});
   await p.route('https://static.klipy.com/**',r=>r.fulfill({contentType:'image/gif',body:gif}));
 });
 await p.goto(origin+'/account?mode=register');
 await wizard.fill(p,'Audit229','audit229','demo456','Какая была первая игра?','ответ аудит');await wizard.submit(p);await p.waitForURL(origin+'/');
 await p.waitForFunction(()=>window.FPExpressions221&&window.FPDevices218&&!document.getElementById('bootHold152'));
 const req=[];p.on('request',r=>{const u=new URL(r.url());if(u.origin===origin&&u.pathname.startsWith('/api/'))req.push({method:r.method(),path:u.pathname});});
 const count=path=>req.filter(r=>r.path.endsWith(path)).length;
 const btn=name=>p.getByRole('button',{name,exact:true}).first();
 const modal=p.locator('.fp221-modal'),picker=p.locator('.fp-expression221');
 const tab=name=>p.locator('.fp-expression221-switch').getByRole('button',{name,exact:true});
 const nav=await p.evaluate(()=>performance.timeOrigin);

 await p.evaluate(()=>setView('settings'));await p.locator('[data-open=devices200]').click();await btn('Подробнее').waitFor();
 let i=count('/accounts200/me');
 await btn('Подробнее').click();await btn('Сохранить название').waitFor();
 await p.locator('.fp-settings131-back').click();await btn('Подробнее').waitFor();
 assert.equal(count('/accounts200/me'),i,'details and back reuse the fresh current-account snapshot');
 await p.locator('.fp-settings131-back').click();
 console.log('PASS 229: device details/back no repeated vault synchronization');

 await p.evaluate(()=>FPExpressions221.openManager('mine'));await btn('Создать набор').waitFor();
 i=count('/stickers221/list');await p.evaluate(()=>window.__modal229=document.querySelector('.fp221-modal'));
 for(let j=0;j<3;j++)await modal.getByRole('button',{name:'Мои наборы',exact:true}).click();
 assert.equal(count('/stickers221/list'),i);assert(await p.evaluate(()=>document.querySelector('.fp221-modal')===window.__modal229));
 await p.evaluate(()=>FPExpressions221.closeModal());
 console.log('PASS 229: current manager tab is a no-op, same DOM and zero extra requests');

 let oldStarted=false;
 const listRoute=async r=>{
   const q=r.request().postDataJSON()?.q||'';
   if(q==='old'){oldStarted=true;await wait(1300);}
   try{await r.fulfill({json:{ok:true,registered:true,own:[],added:[],gifs:[],marks:[],public:q?[{id:q,title:q+' result',author:'audit',items:[]}]:[],more:false}});}catch(e){if(q!=='old')throw e;}
 };
 await p.route('**/api/accounts200/stickers221/list',listRoute);
 await p.evaluate(()=>FPExpressions221.openManager('catalog'));await p.getByText('Пока ничего нет',{exact:true}).waitFor();
 const field=modal.locator('input[type=search]');await field.fill('old');
 for(let j=0;j<30&&!oldStarted;j++)await wait(80);assert(oldStarted);
 await field.fill('new');await p.getByText('new result',{exact:true}).waitFor();await wait(1500);
 assert.equal(await field.inputValue(),'new');assert(await p.getByText('new result',{exact:true}).isVisible());assert.equal(await p.getByText('old result',{exact:true}).count(),0);
 await p.evaluate(()=>FPExpressions221.closeModal());await p.unroute('**/api/accounts200/stickers221/list',listRoute);
 console.log('PASS 229: slow stale catalog response cannot replace new search');

 const pack=await p.evaluate(()=>FPExpressions221.api('create',{title:'Audit Pack'}));
 await p.evaluate(()=>FPExpressions221.openManager('mine'));await p.getByText('Audit Pack',{exact:true}).waitFor();
 await btn('Открыть и редактировать').click();await modal.locator('input[placeholder=Название]').fill('Audit Renamed');
 let release,entered;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);
 const editRoute=async r=>{entered();await gate;await r.continue();};
 await p.route('**/api/accounts200/stickers221/edit',editRoute);
 await btn('Сохранить название').click();await started;await modal.locator('header button').click();await modal.waitFor({state:'detached'});
 // A different window must be left alone by the successful late mutation.
 await p.evaluate(()=>FPExpressions221.openManager('gifs'));await btn('Добавить GIF').waitFor();
 await p.evaluate(()=>window.__modal229=document.querySelector('.fp221-modal'));
 const edited=p.waitForResponse(r=>r.url().endsWith('/stickers221/edit')&&r.ok());release();await edited;
 await p.waitForTimeout(200);assert(await p.evaluate(()=>document.querySelector('.fp221-modal')===window.__modal229));
 assert.equal((await p.evaluate(id=>FPExpressions221.api('pack',{id}),pack.id)).pack.title,'Audit Renamed');
 await p.evaluate(()=>FPExpressions221.closeModal());await p.unroute('**/api/accounts200/stickers221/edit',editRoute);
 console.log('PASS 229: edit commits on server but cannot reopen or close another window');

 await p.evaluate(data=>FPExpressions221.api('upload',{kind:'gif',name:'Audit personal',data,reuseExisting:true}),mp4);
 const room=await p.evaluate(async()=>{const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,mode206:'direct',...await buildRecoveryPayload(generateRecoveryCode(),secret)})});const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId});upsertChat(d.publicId,{mode206:'direct'});await openChat(d.publicId);return d.publicId;});
 await p.waitForFunction(id=>chatViewReadyRoomId===id&&state.ws?.readyState===WebSocket.OPEN,room);
 await p.evaluate(()=>{window.__chat229=document.querySelector('.chat-view');window.__input229=document.querySelector('#msgInput');});
 const openPicker=async()=>{if(!(await picker.count()))await p.locator('.composer-emoji').click();await picker.waitFor();};
 await openPicker();await tab('GIF').click();await picker.getByRole('button',{name:'Повторить',exact:true}).waitFor();
 assert.equal(configRequests,1);assert.equal(providerRequests,0);
 await picker.getByRole('button',{name:'Повторить',exact:true}).click();await picker.getByRole('button',{name:'Audit GIF',exact:true}).waitFor();
 assert.equal(configRequests,2);assert.equal(providerRequests,1);
 console.log('PASS 229: transient KLIPY configuration failure, actual new request on retry');

 await btn('Мои GIF').click();const own=picker.getByRole('button',{name:'Audit personal',exact:true});await own.waitFor();
 i=count('/stickers221/list');await p.evaluate(()=>window.__tile229=document.querySelector('.fp-expression221-tile'));
 const search=picker.locator('input[type=search]');
 await search.fill('no match');assert.equal(await own.count(),0); // hidden, not remounted
 await search.fill('audit');await own.waitFor();
 await search.fill('personal');await own.waitFor();await p.waitForTimeout(500);
 assert.equal(count('/stickers221/list'),i);assert(await p.evaluate(()=>document.querySelector('.fp-expression221-tile')===window.__tile229));
 await p.evaluate(()=>FPExpressions221.close());
 console.log('PASS 229: local search filters existing tiles without API or DOM recreation');

 const png=async mode=>p.evaluate(async mode=>{
   const c=document.createElement('canvas');c.width=c.height=48;c.getContext('2d').fillRect(0,0,48,48);
   const blob=await new Promise(r=>c.toBlob(r,'image/png')),file=new File([blob],'audit.png',{type:'image/png'});
   if(mode==='file'){await openMediaPreviewFromFiles([file]);return;}
   const d=new DataTransfer();d.items.add(file);document.getElementById('msgInput').dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}));
 },mode);
 await png('file');await p.locator('.media-send-btn').click();await p.waitForFunction(()=>!FPMediaSend170.hasPending());const row=p.locator('.msg .media-tile').last();await row.waitFor();
 await openPicker();await row.click();await p.locator('.media-viewer-overlay').waitFor();await p.evaluate(()=>handleAndroidBackNavigation());
 await p.locator('.media-viewer-overlay').waitFor({state:'detached'});assert.equal(await picker.count(),1);
 await row.click({button:'right'});await p.locator('.message-context-root').waitFor();await p.keyboard.press('Escape');
 await p.locator('.message-context-root').waitFor({state:'detached'});assert.equal(await picker.count(),1);
 await p.evaluate(()=>FPExpressions221.openManager('mine'));await modal.waitFor();await p.evaluate(()=>handleAndroidBackNavigation());
 await modal.waitFor({state:'detached'});assert.equal(await picker.count(),1);
 await p.evaluate(()=>handleAndroidBackNavigation());await picker.waitFor({state:'detached'});
 assert(await p.evaluate(()=>document.querySelector('.chat-view')===window.__chat229&&document.querySelector('#msgInput')===window.__input229));
 assert.equal(await p.evaluate(()=>performance.timeOrigin),nav);
 console.log('PASS 229: viewer, context and manager close before picker; unchanged chat/composer/document');

 const input=p.locator('#msgInput'),preview=p.locator('.media-preview-overlay'),caption=preview.locator('.media-caption-input');
 const put=()=>p.waitForResponse(r=>r.url().endsWith('/draft')&&r.request().method()==='PUT'&&r.ok());
 let saved=put();await input.fill('draft survives restart');await saved;
 saved=put();await png('paste');await preview.waitFor();await saved;
 assert.equal(await caption.inputValue(),'draft survives restart');assert.equal(await input.inputValue(),'');
 saved=put();await caption.fill('edited caption survives');await saved;
 await preview.getByRole('button',{name:'Свернуть'}).click();await preview.waitFor({state:'detached'});
 saved=put();await input.fill('new independent text');await saved;
 await p.reload();await p.waitForFunction(()=>window.FPMediaSend170&&window.FPExpressions221&&!document.getElementById('bootHold152'));
 await p.evaluate(id=>openChat(id),room);await p.waitForFunction(id=>chatViewReadyRoomId===id,room);
 await p.waitForFunction(()=>document.getElementById('msgInput')?.value==='edited caption survives\nnew independent text');
 assert.equal(await preview.count(),0);
 console.log('PASS 229: encrypted draft survives restart with edited caption and separate composer text');

 // A successful ACK clears only the transferred caption, not text typed
 // while an upload preview was minimized. Verify the encrypted server
 // draft, then reopen the document again.
 const serverDraft=()=>p.evaluate(async()=>{
   const st=STORAGE.get(STORAGE.roomState(state.roomId));
   const res=await fetch('/api/rooms/'+state.roomId+'/draft?deviceId='+encodeURIComponent(st.deviceId),{cache:'no-store'});
   const {draft}=await res.json();
   return draft?.ciphertext?await decryptText(draft.iv,draft.ciphertext,await getRoomKey(state.roomId,st.secret)):'';
 });
 saved=put();await input.fill('caption to send');await saved;
 saved=put();await png('paste');await preview.waitFor();await saved;
 await preview.getByRole('button',{name:'Свернуть'}).click();await preview.waitFor({state:'detached'});
 saved=put();await input.fill('keep this draft');await saved;
 await p.locator('#fp-media212-dock').getByRole('button',{name:'Развернуть'}).click();await preview.waitFor();
 const ackSave=put();await preview.getByRole('button',{name:'Отправить',exact:true}).click();
 await p.waitForFunction(()=>!FPMediaSend170.hasPending());await ackSave;
 for(let j=0;j<25&&(await serverDraft())!=='keep this draft';j++)await wait(120);
 assert.equal(await serverDraft(),'keep this draft');
 await p.reload();await p.waitForFunction(()=>window.FPMediaSend170&&!document.getElementById('bootHold152'));
 await p.evaluate(id=>openChat(id),room);await p.waitForFunction(id=>chatViewReadyRoomId===id,room);
 await p.waitForFunction(()=>document.getElementById('msgInput')?.value==='keep this draft');
 console.log('PASS 229: successful media ACK clears only its caption, preserves independent encrypted draft across restart');
 assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
