'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
const bytes=fs.readFileSync(path.join(__dirname,'fixtures/mp4-gif226.mp4'));
const api=(p,name,body={})=>p.evaluate(({name,body})=>FPExpressions221.api(name,body),{name,body});
const asset=async(p,item)=>Buffer.from(await p.evaluate(async url=>Array.from(new Uint8Array(await(await fetch(url)).arrayBuffer())),item.url));
run(async({newClient,origin,errors})=>{
 const setup=p=>p.setViewportSize({width:390,height:844});
 const a=await newClient(setup),b=await newClient(setup);
 async function register(p,name,login){
   await p.goto(origin+'/account?mode=register');await wizard.fill(p,name,login,'demo456','Какая была первая игра?','тестовая фраза');
   await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});await p.waitForFunction(()=>window.FPExpressions221&&window.FPMediaSend170&&!document.getElementById('bootHold152'));
 }
 await register(a,'Owner2271','owner2271');await register(b,'Receiver2271','receiver2271');
 await a.evaluate(()=>FPExpressions221.openManager('gifs'));
 const button=a.getByRole('button',{name:'Добавить GIF',exact:true});
 await button.waitFor();
 const choose=async(p,button,files)=>{const promise=p.waitForEvent('filechooser');await button.click();await (await promise).setFiles(files);};
 const mp4={name:'Original2271.mp4',mimeType:'video/mp4',buffer:bytes};
 await choose(a,button,mp4);
 await a.getByText('GIF добавлена в «Мои GIF»',{exact:true}).waitFor();
 const first=(await api(a,'list')).gifs.find(i=>i.name==='Original2271');assert(first);assert.deepEqual(await asset(a,first),bytes);
 assert.equal(await a.getByRole('button',{name:'Сохранить',exact:true}).count(),0);
 await choose(a,button,mp4);await a.getByText('GIF уже есть в «Мои GIF»',{exact:true}).waitFor();
 assert.equal((await api(a,'list')).gifs.length,1);
 const gif=Buffer.from(await a.evaluate(async()=>{
   const cv=document.createElement('canvas');cv.width=cv.height=32;const c=cv.getContext('2d');c.fillStyle='#f00';c.fillRect(0,0,32,32);const f=c.getImageData(0,0,32,32).data;c.fillStyle='#183';c.fillRect(0,0,32,32);const g=c.getImageData(0,0,32,32).data;
   return Array.from(new Uint8Array(await FPStickerEditor221.encodeGIF([f,g],32,32).arrayBuffer()));
 }));
 await choose(a,button,{name:'Native2271.gif',mimeType:'image/gif',buffer:gif});
 await a.waitForFunction(async()=> (await FPExpressions221.api('list')).gifs.length===2);
 const native=(await api(a,'list')).gifs.find(i=>i.name==='Native2271');assert.deepEqual(await asset(a,native),gif);
 await a.evaluate(()=>FPExpressions221.closeModal());
 console.log('PASS 227.1: actual file picker imports original MP4 and GIF without editor; account-local exact duplicate reuses asset');
 async function create(p,label){return p.evaluate(async label=>{
   const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,...await buildRecoveryPayload(generateRecoveryCode(),secret)})});const d=await response.json();if(!response.ok)throw Error(JSON.stringify(d));
   STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink});state.roomNames[d.publicId]=label;STORAGE.set(STORAGE.roomNames,state.roomNames);upsertChat(d.publicId,{});return {room:d.publicId,invite:d.inviteLink,deviceId};
 },label);}
 async function join(p,f){return p.evaluate(async({invite})=>{const deviceId=getOrCreateDeviceId(),code=invite.split('/i/')[1].split(/[?#]/)[0];const r=await fetch('/api/invites/'+code+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick})});const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});return deviceId;},f);}
 async function open(p,f){await p.evaluate(async id=>{showChatsList();await openChat(id);},f.room);await p.waitForFunction(id=>chatViewReadyRoomId===id&&state.ws?.readyState===WebSocket.OPEN,f.room);}
 const source=await create(a,'Source2271'),target=await create(b,'Target2271');await join(b,source);await join(a,target);
 await open(a,source);await open(b,source);
 await a.locator('.composer-emoji').click();await a.locator('.fp-expression221-switch').getByRole('button',{name:'GIF',exact:true}).click();await a.getByRole('button',{name:'Мои GIF',exact:true}).click();
 await a.getByRole('button',{name:'Original2271',exact:true}).click();
 const incoming=b.locator('.msg[data-expression221=gif]');
 await incoming.waitFor({timeout:30000});await b.waitForFunction(()=>{const n=document.querySelector('.msg[data-expression221=gif]');return n&&Number(n.dataset.messageId)>0});
 async function saveFromChat(){await incoming.locator('.media-tile').click({button:'right'});const save=b.locator('.message-context-menu').getByRole('button',{name:'Добавить GIF',exact:true});await save.waitFor();await b.waitForTimeout(450);await save.click();await b.locator('.message-context-root').waitFor({state:'detached'});}
 await saveFromChat();await b.getByText('GIF добавлена в «Мои GIF»',{exact:true}).waitFor();
 let copied=(await api(b,'list')).gifs;assert.equal(copied.length,1);assert.notEqual(copied[0].id,first.id);assert.deepEqual(await asset(b,copied[0]),bytes);assert.equal(await b.locator('.fp221-modal').count(),0);
 await saveFromChat();await b.getByText('GIF уже есть в «Мои GIF»',{exact:true}).waitFor();assert.equal((await api(b,'list')).gifs.length,1);
 const blocked=await a.evaluate(async deviceId=>{const response=await fetch('/api/profile/messages215',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,blockForwarding:true})});return response.json();},source.deviceId);assert.equal(blocked.ok,true);
 await incoming.locator('.media-tile').click({button:'right'});await b.waitForTimeout(650);assert.equal(await b.locator('.message-context-menu').getByRole('button',{name:'Добавить GIF',exact:true}).isVisible(),false);
 await b.evaluate(()=>FPMessageContext216.back());
 await a.evaluate(async deviceId=>{await fetch('/api/profile/messages215',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,blockForwarding:false})});},source.deviceId);
 console.log('PASS 227.1: received GIF saves directly, private account ownership, duplicate protection and sender forwarding restriction');
 // Source original remains available but an older/missing thumbnail gives a 404.
 const missingThumbs=[];
 await b.route('**/api/media/*/thumb?*',r=>{missingThumbs.push(r.request().url());return r.fulfill({status:404,body:''});});
 // Actual media uploader, using a generated image and the original MP4 as normal video.
 await a.evaluate(()=>FPExpressions221.close());
 await a.evaluate(async raw=>{
   const cv=document.createElement('canvas');cv.width=96;cv.height=64;cv.getContext('2d').fillRect(0,0,96,64);
   const png=await new Promise(r=>cv.toBlob(r,'image/png')),video=new File([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],'normal.mp4',{type:'video/mp4'});
   await openMediaPreviewFromFiles([new File([png],'normal.png',{type:'image/png'}),video]);
 },bytes.toString('base64'));
 await a.locator('.media-send-btn').click();
 const album=b.locator('.msg').filter({has:b.locator('.media-tile[data-media-index="1"]')});await album.waitFor({timeout:30000});
 const ids=await b.evaluate(()=>[...document.querySelectorAll('#messages .msg')].filter(row=>row.dataset.expression221==='gif'||row.querySelectorAll('.media-tile').length===2).map(row=>Number(row.dataset.messageId)));
 assert.equal(ids.length,2);
 await b.evaluate(({room,ids})=>void FPForward214.pick(room,ids),{room:source.room,ids});
 await b.getByRole('button',{name:'Target2271',exact:true}).click();await b.getByRole('button',{name:/Продолжить/}).click();await b.locator('.fp-fwd214-bar').waitFor();await b.locator('#sendBtn').click();
 try{await b.waitForFunction(()=>!localStorage.getItem('fpchat:forward214'),null,{timeout:25000});}
 catch(e){console.error('Forward draft errors',await b.evaluate(async()=>{const d=JSON.parse(localStorage.getItem('fpchat:forward214'));const j=JSON.parse(await decryptText(d.iv,d.ciphertext,await getRoomKey(d.room)));return j.jobs.map(x=>({done:x.done,error:x.error}));}));throw e;}
 await open(a,target);
 const forwarded=await a.evaluate(async()=>{const k=state.key,deviceId=STORAGE.get(STORAGE.roomState(state.roomId)).deviceId,out=[];for(const row of document.querySelectorAll('#messages .msg')){
   const rec=FPMessageStore172.get(state.roomId,Number(row.dataset.messageId));if(!rec?.raw?.forward_iv214)continue;
   const items=[];for(const item of rec.raw.media){const blob=await readEncryptedMedia174('/api/media/'+item.public_id+'/blob?deviceId='+deviceId,item.mime_type,k);const thumb=await readEncryptedMedia174('/api/media/'+item.public_id+'/thumb?deviceId='+deviceId,'image/webp',k);items.push({kind:item.media_kind,mime:item.mime_type,bytes:Array.from(new Uint8Array(await blob.arrayBuffer())),thumb:thumb.size});}
   out.push({kind:FPMessagePreview225.parse(rec.text)?.kind||'album',items});
 }return out;});
 assert.equal(forwarded.length,2);assert(missingThumbs.length>0);
 assert.deepEqual(Buffer.from(forwarded.find(x=>x.kind==='gif').items[0].bytes),bytes);
 const media=forwarded.find(x=>x.kind==='album').items;assert.equal(media.length,2);assert.deepEqual(media.map(i=>i.kind),['image','video']);assert(media[0].bytes.length>0);assert(media[1].bytes.length>0);assert(media.every(i=>i.thumb>0));
 console.log('PASS 227.1: a received MP4 GIF and blank-caption photo/video album forwarded through the real uploader, target decrypted separately and missing source thumbnails regenerated');
 assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
