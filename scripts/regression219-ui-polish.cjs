'use strict';
const assert=require('node:assert/strict');
const Database=require('better-sqlite3'),path=require('node:path');
const {run}=require('./browser-harness174.cjs');
run(async({newClient,errors,temp})=>{
 const p=await newClient(page=>page.setViewportSize({width:430,height:932}));
 await p.waitForFunction(()=>window.FPSystem144&&window.FPBrowserBoundary207&&typeof isMainListRefreshSafe207==='function'&&isMainListRefreshSafe207());
 const nav=await p.evaluate(()=>performance.timeOrigin);
 const rooms=await p.evaluate(async()=>{
  const out=[];
  for(let i=0;i<2;i++){
   const deviceId=getOrCreateDeviceId(),secret='refresh219-'+i,recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
   if(!res.ok)throw Error('create room '+res.status);
   const room=await res.json();STORAGE.set(STORAGE.roomState(room.publicId),{deviceId,secret});upsertChat(room.publicId,{});out.push(room.publicId);
  }
  showChatsList();return out;
 });
 await p.waitForFunction(()=>!sessionSync2011&&!stableWsSyncPromise&&!unreadRefreshPromise);
 await p.evaluate(()=>stopAppSyncWatchdog());
 // Insert a new message without a realtime notification, as if it arrived
 // while the page was suspended. Only the actual HTTP refresh may reveal it.
 const encrypted=await p.evaluate(async id=>{
   upsertChat(id,{lastMessage:'Старое превью',lastActivity:'2026-01-01T00:00:00.000Z',unread:0});
   return encryptText('Новое сообщение 219',await getRoomKey(id));
 },rooms[1]);
 const db=new Database(path.join(temp,'test.sqlite'));
 try{
  const r=db.prepare('SELECT id FROM rooms WHERE public_id=?').get(rooms[1]);
  const peer=Number(db.prepare('INSERT INTO participants(room_id,device_id,display_name) VALUES(?,?,?)').run(r.id,'peer219-'+rooms[1],'Тестовый собеседник').lastInsertRowid);
  db.prepare("INSERT INTO messages(room_id,sender_id,ciphertext,iv,status,created_at) VALUES(?,?,?,?,'sent',?)").run(r.id,peer,encrypted.ciphertext,encrypted.iv,new Date().toISOString());
 }finally{db.close();}
 const refresh=()=>p.evaluate(()=>refreshMainList207());
 const requests=[];
 const routePattern='**/api/rooms/*/messages?*';
 let mode='normal';
 await p.route(routePattern,async route=>{
  const url=new URL(route.request().url()),id=url.pathname.split('/')[3],limit=url.searchParams.get('limit');
  requests.push({id,limit});
  if(limit==='1'&&mode==='partial'&&id===rooms[0])return route.fulfill({status:503,body:'temporary unavailable'});
  if(limit==='1'&&mode==='failed')return route.fulfill({status:503,body:'temporary unavailable'});
  if(limit==='1'&&mode==='superseded'){
   const response=await route.fetch();
   // A fresh WS event advanced the authoritative unread sequence before the
   // older HTTP response arrived. This is not a failed network request.
   await p.evaluate(roomId=>noteUnreadEvent(roomId),id);
   return route.fulfill({response});
  }
  return route.continue();
 });
 assert.equal((await refresh()).status,'success');
 await p.waitForFunction(id=>state.chats.some(c=>c.roomId===id&&c.lastMessage==='Новое сообщение 219'&&c.unread===1),rooms[1]);
 await p.getByText('Тестовый собеседник: Новое сообщение 219',{exact:true}).waitFor();
 assert(requests.length>=2&&requests.every(r=>r.limit==='1'),JSON.stringify(requests));
 mode='superseded';requests.length=0;
 assert.equal((await refresh()).status,'success','valid but superseded snapshots are not a failed refresh');
 assert(requests.length>=2);
 mode='partial';requests.length=0;
 assert.equal((await refresh()).status,'partial');
 assert(requests.some(x=>x.id===rooms[1]),'healthy room must still refresh');
 // Confirm the real gesture presents partial feedback instead of the generic error.
 await p.evaluate(()=>{
   const el=document.querySelector('#chatRows .chat-row');
   for(const [type,y] of [['touchstart',280],['touchmove',410],['touchend',410]]){
     const t={identifier:219,target:el,clientX:180,clientY:y},e=new Event(type,{bubbles:true,cancelable:true});
     Object.defineProperties(e,{touches:{value:type==='touchend'?[]:[t]},changedTouches:{value:[t]}});el.dispatchEvent(e);
   }
 });
 await p.getByText('Не все данные обновились',{exact:true}).waitFor({state:'visible'});
 await p.waitForFunction(()=>!document.querySelector('#fpPull207:not([hidden])'));
 // A true failure of every source is distinguishable from partial refresh.
 mode='failed';await p.route('**/api/system/state?*',route=>route.fulfill({status:503,body:'unavailable'}));
 await p.waitForTimeout(100);
 assert.equal((await refresh()).status,'error');
 await p.unroute('**/api/system/state?*');
 await p.unroute(routePattern);
 await p.evaluate(()=>Object.defineProperty(navigator,'onLine',{configurable:true,value:false}));
 assert.equal((await refresh()).status,'offline');
 await p.evaluate(()=>delete navigator.onLine);
 assert.equal(await p.evaluate(()=>performance.timeOrigin),nav);
 console.log('PASS 219 main list: lightweight HTTP, superseded unread race, partial failure, total failure, offline and no reload');
 // Real tab/composer baseline at common mobile widths.
 const navGeom=()=>p.evaluate(()=>{
  const root=document.getElementById('appRoot'),panel=document.getElementById('fpBottomNav201'),b=panel.querySelector('[data-tab201=chats]'),r=b.getBoundingClientRect(),a=root.getBoundingClientRect(),n=panel.getBoundingClientRect();
  return {center:r.top+r.height/2,viewport:a.bottom,padding:parseFloat(getComputedStyle(root).paddingBottom),height:n.height,bottom:n.bottom};
 });
 const composerGeom=()=>p.evaluate(()=>{
  const root=document.getElementById('appRoot'),form=document.getElementById('sendForm'),b=form.querySelector('.fp-voice-record-btn:not(.hidden)')||form.querySelector('#sendBtn'),r=b.getBoundingClientRect(),a=root.getBoundingClientRect(),f=form.getBoundingClientRect();
  return {center:r.top+r.height/2,viewport:a.bottom,padding:parseFloat(getComputedStyle(form).paddingBottom),bottom:f.bottom};
 });
 for(const width of [430,390,320]){
  await p.setViewportSize({width,height:844});await p.evaluate(()=>showChatsList());await p.waitForFunction(()=>isMainListRefreshSafe207());
  const list=await navGeom();assert(Math.abs(list.height-list.padding)<=1,JSON.stringify(list));assert(Math.abs(list.bottom-list.viewport)<=1,JSON.stringify(list));
  await p.evaluate(id=>openChat(id),rooms[0]);await p.waitForFunction(id=>chatViewReadyRoomId===id,rooms[0]);
  await p.waitForFunction(()=>document.getElementById('sendForm')?.getBoundingClientRect().height>50);
  const chat=await composerGeom();assert.equal(chat.padding,26,JSON.stringify(chat));
  assert(Math.abs(chat.bottom-chat.viewport)<=2,JSON.stringify(chat));
  // Compare center offsets from the bottom rather than absolute viewport
  // positions (the native browser may resize between screens).
  assert(Math.abs((list.viewport-list.center)-(chat.viewport-chat.center))<=3,JSON.stringify({width,list,chat}));
 }
 const input=p.locator('#msgInput');
 assert.equal(await input.getAttribute('spellcheck'),'true');
 assert.equal(await input.getAttribute('autocorrect'),'on');
 assert.equal(await input.getAttribute('autocapitalize'),'sentences');
 assert.equal(await input.getAttribute('autocomplete'),'off');
 await input.fill('Тест 219');
 const composed=await p.evaluate(()=>{
  const form=document.getElementById('sendForm'),input=document.getElementById('msgInput');let submits=0;
  const count=e=>{submits++;e.preventDefault();e.stopImmediatePropagation();};
  form.addEventListener('submit',count,true);
  const press=init=>input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,...init}));
  press({isComposing:true});press({keyCode:229});press({shiftKey:true});
  const before=submits;press({});form.removeEventListener('submit',count,true);
  return {before,after:submits,value:input.value};
 });
 assert.deepEqual(composed,{before:0,after:1,value:'Тест 219'});
 assert.equal(await p.evaluate(()=>performance.timeOrigin),nav);
 assert.deepEqual(errors,[]);
 console.log('PASS 219 nav baseline at 430/390/320px, unchanged composer inset, native corrections only on composer and IME Enter guard');
}).catch(e=>{console.error(e);process.exitCode=1;});
