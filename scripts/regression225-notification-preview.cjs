'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const preview=require('../public/message-preview225');
const {createDb}=require('../src/db');
const {ensureSystemEventsSchema}=require('../src/system-events-server');
const {createNotificationService181}=require('../src/notification-service181');
const {run}=require('./browser-harness174.cjs');
const marker=(kind,id='test-id',pack='')=>'[FPChat221:'+JSON.stringify({kind,id,pack})+']';
const external=marker('klipy','a'.repeat(160)), own=marker('gif'), sticker=marker('sticker','sticker-id','pack-id');
const broken=external.slice(0,80);
const cases=[[external,'Отправил гифку','GIF'],[own,'Отправил гифку','GIF'],[sticker,'Отправил стикер','Стикер'],[broken,'Новое сообщение','Новое сообщение'],['Sender: '+external,'Новое сообщение','Новое сообщение'],[marker('unknown'),'Новое сообщение','Новое сообщение'],['Привет 😀','Привет 😀','Привет 😀']];
async function unit(){
 for(const [raw,label,summary] of cases){
  assert.equal(preview.notification(raw),label);assert.equal(preview.pushPreview(raw),label);assert.equal(preview.summary(raw),summary);
 }
 assert.equal(preview.parse(external).id.length,160);
 assert.equal(preview.pushPreview('x'.repeat(120)).length,80);
 assert.equal(preview.pushPreview(''),'');
 const gif={type:'media',media:[{media_kind:'image',mime_type:'image/gif'}]};
 assert.equal(preview.messageNotification('',gif),'Отправил гифку');
 assert.equal(preview.messageSummary('',gif),'GIF');
 assert.equal(preview.messageNotification('подпись',gif),'подпись');
 assert.equal(preview.messageSummary('подпись',gif),'подпись');
 console.log('PASS 225: valid, legacy, truncated and invalid expressions, captions and ordinary text');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fp225-'));
 let db;
 try{
  db=createDb(path.join(tmp,'test.sqlite'));ensureSystemEventsSchema(db);
  const subs=[{device_id:'visible',show_text:1,hide_sender:0},{device_id:'hidden',show_text:1,hide_sender:1},{device_id:'textoff',show_text:0,hide_sender:0},{device_id:'both',show_text:0,hide_sender:1},{device_id:'muted',muted:1},{device_id:'sender'},{device_id:'active'}].map((s,i)=>({...s,id:i+1,endpoint:'https://example.invalid/'+i,p256dh:'test',auth:'test'}));
  const sent=[];
  const svc=createNotificationService181({db,q:{listPushForRoom:{all:()=>subs},claimPushDelivery:{run:()=>({changes:1})}},webpush:{sendNotification:async(sub,json)=>sent.push(JSON.parse(json))},pushEnabled:true,hasVisibleRoomSocketForDevice:id=>id==='active'});
  for(const [raw,label] of cases){
   sent.length=0;assert(await svc.sendRoomMessage({roomId:1,messageId:42,roomPublicId:'room225',senderDeviceId:'sender',senderName:'Alice',preview:raw}));
   assert.equal(sent.length,4);assert.deepEqual(sent.map(p=>p.body),['Alice: '+label,label,'Alice: новое сообщение','Новое сообщение']);
   for(const p of sent){assert.equal(p.title,'FPChat');assert.equal(p.messageId,42);assert.equal(p.roomId,'room225');assert.match(p.url,/messageId=42/);assert(!p.body.includes('[FPChat221:'));}
  }
  console.log('PASS 225: real server push formatting and four privacy combinations; muted, own and visible-room suppression');
 }finally{db?.close();fs.rmSync(tmp,{recursive:true,force:true});}
 const handlers={},shown=[];
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../public/sw.js'),'utf8'),{self:{addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(title,opts)=>shown.push({title,...opts})}}});
 for(const [body,expected] of [[external,'Новое сообщение'],['Alice: '+broken,'Новое сообщение'],['Отправил гифку','Отправил гифку']]){
  let pending;handlers.push({data:{json:()=>({title:'FPChat',body,roomId:'room225',messageId:42,recipient218:'hidden'})},waitUntil:p=>pending=p});await pending;
  const p=shown.at(-1);assert.equal(p.body,expected);assert.equal(p.data.messageId,42);assert.equal(p.data.roomId,'room225');assert.equal(p.data.recipient218,'hidden');
 }
 console.log('PASS 225: service worker legacy-payload defense preserves notification navigation data');
}
async function main(){
 await unit();
 await run(async({newClient,errors})=>{
  const p=await newClient(async p=>p.setViewportSize({width:390,height:844}));
  await p.waitForFunction(()=>window.FPMessagePreview225&&typeof showInAppToast==='function');
  // Exercise the actual application toast and text/preview functions, without a remote GIF API.
  const result=await p.evaluate(({cases,external,sticker,broken})=>{
   const roomId='room225',sender='Alice';
   state.roomNames[roomId]=sender;state.roomId=null;state.roomMute[roomId]=false;
   const read=()=>{const n=document.querySelector('#toastRoot .fp-toast:last-child');if(!n)return null;const r=n.getBoundingClientRect();return {title:n.querySelector('strong').textContent,body:n.querySelector('div').textContent,height:r.height,width:r.width,overflow:n.scrollWidth>n.clientWidth};};
   const res=[];
   for(const [raw,label] of cases)for(const [showText,hideSender] of [[true,false],[true,true],[false,false],[false,true]]){
    state.notif={...state.notif,enabled:true,sound:false,showText,hideSender};
    document.getElementById('toastRoot')?.replaceChildren();
    notifyIncoming(sender,raw,roomId);
    res.push({expected:showText?label:'Новое сообщение',title:hideSender?'FPChat':sender,actual:read()});
   }
   document.getElementById('toastRoot')?.replaceChildren();state.notif={...state.notif,enabled:true,showText:true,hideSender:false};
   showInAppToast({roomId,roomName:'Группа',sender,text:external});const group=read();
   const summary=[external,sticker,broken].map(raw=>makeReplyPreview(raw));
   const rows=[external,sticker,broken].map(raw=>{const chat={roomId,lastMessage:raw,lastSender:sender,unread:0};const n=createChatRow174(chat);updateChatRow174(n,chat);return n.querySelector('.last').textContent;});
   document.getElementById('toastRoot')?.replaceChildren();state.roomMute[roomId]=true;notifyIncoming(sender,external,roomId);const muted=read();
   state.roomMute[roomId]=false;notifyIncoming(sender,external,roomId,true);const mine=read();
   state.notif.enabled=false;notifyIncoming(sender,external,roomId);const disabled=read();
   return {res,group,summary,rows,muted,mine,disabled};
  },{cases,external,sticker,broken});
  for(const {expected,title,actual} of result.res){assert(actual);assert.equal(actual.title,title);assert.equal(actual.body,expected);assert(actual.height<130&&actual.width<=390&&!actual.overflow,JSON.stringify(actual));}
  assert.equal(result.group.body,'Alice: Отправил гифку');assert.deepEqual(result.summary,['GIF','Стикер','Новое сообщение']);assert.deepEqual(result.rows,['Alice: GIF','Alice: Стикер','Alice: Новое сообщение']);
  assert.equal(result.muted,null);assert.equal(result.mine,null);assert.equal(result.disabled,null);
  assert.deepEqual(errors,[]);
  console.log('PASS 225: actual browser toast, hide both title and body, compact card, chat/reply preview, mute and notification gating');
  const a=await newClient(async page=>page.route('**/api/stickers221/klipy-config',r=>r.fulfill({json:{enabled:false}})));
  const b=await newClient(async page=>{await page.setViewportSize({width:390,height:844});await page.route('**/api/stickers221/klipy-config',r=>r.fulfill({json:{enabled:false}}));});
  const fixture=await a.evaluate(async()=>{
   state.nick='Sender225';const deviceId=getOrCreateDeviceId(),secret='notify225-'+crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
   const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink});upsertChat(d.publicId,{});await openChat(d.publicId);return {roomId:d.publicId,inviteLink:d.inviteLink};
  });
  await b.evaluate(async invite=>{
   const deviceId=getOrCreateDeviceId(),code=invite.split('/i/')[1].split(/[?#]/)[0];
   const r=await fetch('/api/invites/'+code+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Receiver225'})});
   const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});state.roomNames[d.publicId]='Sender225';STORAGE.set(STORAGE.roomNames,state.roomNames);upsertChat(d.publicId,{});await openChat(d.publicId);
  },fixture.inviteLink);
  for(const page of [a,b])await page.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&state.ws?.readyState===WebSocket.OPEN,fixture.roomId);
  await b.evaluate(()=>{state.notif={...state.notif,enabled:true,showText:true,hideSender:false,sound:false};showChatsList();setView('contacts');});
  await b.waitForFunction(()=>!state.roomId&&state.ws?.readyState===WebSocket.OPEN);
  const frames=[];await a.evaluate(()=>{const raw=state.ws.send.bind(state.ws);window.__sentPreview225=[];state.ws.send=data=>{try{const p=JSON.parse(data);if(p.type==='message:send')window.__sentPreview225.push({preview:p.notificationPreview,ciphertext:p.ciphertext});}catch{}return raw(data);};});
  await a.locator('#msgInput').fill(external);await a.locator('#sendBtn').click();
  const toast=b.locator('#toastRoot .fp-toast').filter({hasText:'Отправил гифку'});
  await toast.waitFor({timeout:10000});
  assert(!(await toast.innerText()).includes('[FPChat221:'));
  frames.push(...await a.evaluate(()=>window.__sentPreview225));
  assert(frames.some(f=>f.preview==='Отправил гифку'&&f.ciphertext&&!f.ciphertext.includes('[FPChat221:')));
  const before=await b.evaluate(()=>performance.timeOrigin);await toast.click();
  await b.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id,fixture.roomId);
  assert.equal(await b.evaluate(()=>performance.timeOrigin),before);
  assert.equal(await b.locator('.msg[data-expression221=klipy]').count(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS 225: actual encrypted WebSocket send, recipient notification from contacts, navigation to original GIF without reload');
 });
}
main().catch(e=>{console.error(e);process.exitCode=1;});
