'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
const webp='UklGRoQAAABXRUJQVlA4WAoAAAACAAAAFwAAFwAAQU5JTQYAAAAAAAAAAABBTk1GKAAAAAAAAAAAABcAABcAAMgAAAJWUDhMDwAAAC8XwAUABxD9j/4HIqL/AQBBTk1GKAAAAAAAAAAAABcAABcAAMgAAABWUDhMDwAAAC8XwAUABxDR//4HIqL/AQA=';
const video=fs.readFileSync(path.join(__dirname,'fixtures/mp4-gif226.mp4')).toString('base64');
run(async({newClient,origin,errors})=>{
 const a=await newClient(p=>p.setViewportSize({width:390,height:844})),b=await newClient();
 await a.goto(origin+'/account?mode=register');await wizard.fill(a,'Owner2291','owner2291','demo456','Какая была первая игра?','тестовая фраза');await a.click('button[type=submit]');await a.waitForURL(origin+'/',{timeout:30000});await a.waitForFunction(()=>window.FPExpressions221&&window.FPMediaSend170&&!document.getElementById('bootHold152'));
 const source=await a.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,...await buildRecoveryPayload(generateRecoveryCode(),secret)})});
   const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink});upsertChat(d.publicId,{});return {room:d.publicId,invite:d.inviteLink};
 });
 await b.evaluate(async({invite})=>{const deviceId=getOrCreateDeviceId(),code=invite.split('/i/')[1].split(/[?#]/)[0];const r=await fetch('/api/invites/'+code+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick})});const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});},source);
 async function open(p){await p.evaluate(async id=>{showChatsList();await openChat(id);},source.room);await p.waitForFunction(id=>chatViewReadyRoomId===id&&state.ws?.readyState===WebSocket.OPEN,source.room);}
 await open(a);await open(b);
 const gif=await a.evaluate(async()=>{const c=document.createElement('canvas');c.width=c.height=24;const ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,24,24);const f=ctx.getImageData(0,0,24,24).data;ctx.fillStyle='blue';ctx.fillRect(0,0,24,24);const g=ctx.getImageData(0,0,24,24).data;return Array.from(new Uint8Array(await FPStickerEditor221.encodeGIF([f,g],24,24).arrayBuffer()));});
 const gif64=Buffer.from(gif).toString('base64');
 // The real Chromium DOM receives file clipboard/drop events, including rapid
 // delivery while the thumbnail decoder is deliberately suspended.
 await a.evaluate(async({webp,gif64,video})=>{
   const file=(raw,name,type)=>new File([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],name,{type});
   const c=document.createElement('canvas');c.width=c.height=24;c.getContext('2d').fillRect(0,0,24,24);const png=await new Promise(r=>c.toBlob(r,'image/png'));
   const files=[new File([png],'photo.png',{type:'image/png'}),file(video,'regular.mp4','video/mp4'),new File(['%PDF-1.4\nexample'],'notes.pdf',{type:'application/pdf'}),file(gif64,'original.gif','image/gif'),file(webp,'animation.webp','')];
   window.__paste2291=(target,indices,kind='paste')=>{
     const data=new DataTransfer();for(const i of indices)data.items.add(files[i]);if(!indices.length)data.setData('text/plain','ordinary text');
     const node=document.querySelector(target);if(!node)throw Error('Missing target '+target);
     const e=kind==='paste'?new ClipboardEvent(kind,{clipboardData:data,bubbles:true,cancelable:true}):new DragEvent(kind,{dataTransfer:data,bubbles:true,cancelable:true});
     node.dispatchEvent(e);return e.defaultPrevented;
   };
   window.__gate2291=()=>{
     const original=createImageThumbBlob;let release;
     const pending=new Promise(r=>release=r);window.__entered2291=false;
     createImageThumbBlob=async(...args)=>{window.__entered2291=true;await pending;return original(...args);};
     window.__release2291=()=>{createImageThumbBlob=original;release();};
   };
 },{webp,gif64,video});
 const paste=(target,indices,kind='paste')=>a.evaluate(({target,indices,kind})=>window.__paste2291(target,indices,kind),{target,indices,kind});
 const preview=a.locator('.media-preview-overlay'),input=a.locator('#msgInput'),caption=preview.locator('.media-caption-input'),save=preview.locator('.fp-media228-save input');
 const waitCount=async n=>a.waitForFunction(n=>mediaPreviewState?.items.length===n&&!mediaPreviewState.preparing&&document.querySelectorAll('.media-preview-item').length===n,n);
 const names=()=>a.evaluate(()=>mediaPreviewState.items.map(i=>i.file.name));
 const cancel=async()=>{await preview.getByRole('button',{name:'Отменить',exact:true}).click();await preview.waitFor({state:'detached'});};
 let uploads=0;a.on('request',r=>{if(r.url().includes('/media/upload'))uploads++;});
 await input.fill('original caption');
 await a.evaluate(()=>window.__gate2291());
 assert.equal(await paste('#msgInput',[0]),true);
 await a.waitForFunction(()=>window.__entered2291);
 assert.equal(await paste('#msgInput',[0,2]),true);
 await a.evaluate(()=>window.__release2291());await waitCount(3);
 assert.deepEqual(await names(),['photo.png','photo.png','notes.pdf']);
 assert.equal(await caption.inputValue(),'original caption');
 assert.equal(await input.inputValue(),'');
 await caption.fill('album caption 229.1');
 await caption.evaluate(el=>el.setSelectionRange(5,10));
 assert.equal(await paste('.media-caption-input',[]),false);
 assert.equal(await paste('.media-caption-input',[3]),true);await waitCount(4);
 assert.equal(await caption.inputValue(),'album caption 229.1');
 assert.deepEqual(await caption.evaluate(el=>[document.activeElement===el,el.selectionStart,el.selectionEnd]),[true,5,10]);
 await save.check();
 // A second batch is pasted while the active preview is processing a previous
 // one; the third batch is a drop on the sheet, not the obscured chat.
 await a.evaluate(()=>window.__gate2291());
 assert.equal(await paste('body',[0]),true);await a.waitForFunction(()=>window.__entered2291);
 assert.equal(await preview.getByRole('button',{name:'Отправить',exact:true}).isDisabled(),true);
 assert.equal(await paste('.media-caption-input',[1,4]),true);
 assert.equal(await paste('.media-preview-sheet',[2],'drop'),true);
 await a.evaluate(()=>window.__release2291());await waitCount(8);
 assert.deepEqual(await names(),['photo.png','photo.png','notes.pdf','original.gif','photo.png','regular.mp4','animation.webp','notes.pdf']);
 assert.equal(await save.isChecked(),true);assert.equal(await caption.inputValue(),'album caption 229.1');assert.equal(uploads,0);
 // An unrelated top modal must never feed the obscured sheet.
 await a.evaluate(()=>{const overlay=document.createElement('div');overlay.className='fp221-modal';overlay.style.cssText='position:fixed;inset:0;z-index:99999';overlay.innerHTML='<input id="other2291">';document.body.append(overlay);});
 assert.equal(await paste('#other2291',[0]),false);assert.equal(await paste('body',[0]),false);
 await a.evaluate(()=>document.querySelector('#other2291').parentElement.remove());
 assert.equal(await preview.locator('.media-preview-item').count(),8);
 await preview.getByRole('button',{name:'Отправить',exact:true}).click();await preview.waitFor({state:'detached'});
 const row=b.locator('.msg').filter({has:b.getByText('album caption 229.1',{exact:true})});
 await row.waitFor({timeout:45000});
 assert.equal(await row.locator('.media-tile').count(),6);assert.equal(await row.locator('.fp-file211-card').count(),2);
 assert.equal(await row.locator('.media-tile.fp2262-gif-image').count(),2);
 await a.waitForFunction(()=>!FPMediaSend170.hasPending());assert.equal(uploads,8);
 console.log('PASS 229.1: rapid paste before and after preview, duplicate files, body/caption/drop, caret, GIF selection, overlay boundary, encrypted delivery of eight ordered items');
 // Bounded admission even while thumbnail preparation is blocked.
 await input.fill('cancel caption');await a.evaluate(()=>window.__gate2291());
 await paste('#msgInput',[0]);await a.waitForFunction(()=>window.__entered2291);
 await paste('#msgInput',[2,2,2,2,2,2,2,2,2,2,2]);
 await a.evaluate(()=>window.__release2291());await waitCount(10);
 assert.equal(await preview.locator('.media-preview-item').count(),10);
 await paste('body',[0]);assert.equal(await preview.locator('.media-preview-item').count(),10);
 await cancel();assert.equal(await input.inputValue(),'cancel caption');assert.equal(uploads,8);
 console.log('PASS 229.1: max ten files while preparing; cancellation restores caption and uploads nothing');
 // Manual selection and clipboard appending share the same already-open draft.
 await input.fill('separate composer');
 await a.locator('#mediaFileInput').setInputFiles({name:'manual.gif',mimeType:'image/gif',buffer:Buffer.from(gif64,'base64')});
 await waitCount(1);await caption.fill('manual caption');
 await paste('.media-caption-input',[2,4]);await waitCount(3);
 assert.deepEqual(await names(),['manual.gif','notes.pdf','animation.webp']);
 assert.equal(await caption.inputValue(),'manual caption');assert.equal(await input.inputValue(),'separate composer');
 assert.equal(await save.count(),1);
 await cancel();assert.equal(await input.inputValue(),'separate composer');
 // A pending file must not reopen a cancelled sheet or leak into the next one.
 await paste('#msgInput',[2]);await waitCount(1);await a.evaluate(()=>window.__gate2291());
 await paste('body',[0]);await a.waitForFunction(()=>window.__entered2291);
 await paste('body',[4,2]);await cancel();
 await a.evaluate(()=>window.__release2291());await a.waitForTimeout(300);
 assert.equal(await preview.count(),0);assert.equal(await input.inputValue(),'separate composer');assert.equal(uploads,8);
 await paste('#msgInput',[2]);await waitCount(1);assert.deepEqual(await names(),['notes.pdf']);await cancel();
 // Optional explicit browser clipboard verification, separate from synthetic
 // file events so the deterministic regression remains usable in headless CI.
 if(process.env.FPCHAT_TEST_NATIVE_CLIPBOARD2291==='1'){
   await a.context().grantPermissions(['clipboard-read','clipboard-write'],{origin});
   await a.evaluate(async()=>{
     const c=document.createElement('canvas');c.width=c.height=24;c.getContext('2d').fillRect(0,0,24,24);
     const png=await new Promise(r=>c.toBlob(r,'image/png'));
     await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
   });
   await input.focus();await a.keyboard.press('Control+v');await waitCount(1);
   await caption.focus();await a.keyboard.press('Control+v');await waitCount(2);
   await cancel();console.log('PASS 229.1: Chromium clipboard API and two actual Ctrl+V keystrokes');
 }
 assert.deepEqual(errors,[]);
 console.log('PASS 229.1: manual picker composition, cancel during preparation, no stale files in subsequent preview, no JS errors');
}).catch(error=>{console.error(error);process.exitCode=1;});
