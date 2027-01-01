'use strict';
const assert=require('node:assert/strict');
const build=String(require('../public/version.json').build),parts=build.split('.').map(Number);
const last=parts.findLastIndex(n=>n>0);parts[last]--;const previous=parts.join('.');
const {run,chooseGuestIfWelcome}=require('./browser-harness174.cjs');
run(async({browser,newClient,origin,errors})=>{
 const p=await newClient(page=>page.setViewportSize({width:390,height:844}));
 await p.waitForFunction(()=>window.FPBrowserBoundary207&&window.FPBack192&&window.__fpSettings131Installed&&isMainListRefreshSafe207());
 await p.evaluate(()=>{
  window.touch207=(node,type,x,y,count=1)=>{
   const t={identifier:207,target:node,clientX:x,clientY:y};
   const e=new Event(type,{bubbles:true,cancelable:true});
   Object.defineProperties(e,{touches:{value:/end|cancel/.test(type)?[]:Array.from({length:count},()=>t)},changedTouches:{value:[t]}});
   node.dispatchEvent(e);return e.defaultPrevented;
  };
  window.refreshCalls207=0;window.realRefresh207=refreshMainList207;
  refreshMainList207=async()=>{refreshCalls207++;return realRefresh207();};
 });
 const nav=await p.evaluate(()=>performance.timeOrigin);
 const swipe=(selector,dx=0,dy=120,x=180,y=420,end='touchend')=>p.evaluate(({selector,dx,dy,x,y,end})=>{
  const el=document.querySelector(selector);if(!el)throw Error('missing '+selector);
  const start=touch207(el,'touchstart',x,y),move=touch207(el,'touchmove',x+dx,y+dy),phase=document.querySelector('#fpPull207:not([hidden])')?.dataset.phase;
  return {start,move,phase,end:touch207(el,end,x+dx,y+dy)};
 },{selector,dx,dy,x,y,end});
 const count=()=>p.evaluate(()=>refreshCalls207);
 const idle=()=>p.waitForFunction(()=>!document.querySelector('#fpPull207:not([hidden])'));
 const same=()=>p.evaluate(()=>performance.timeOrigin);
 assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).overscrollBehavior),'none');
 const empty='.empty-state-card';
 assert(await p.locator(empty).isVisible());
 assert.equal((await swipe(empty,0,35)).phase,'pull');await idle();
 assert.equal((await swipe(empty,0,120,180,420,'touchcancel')).phase,'ready');await idle();
 await swipe(empty,100,4);await swipe(empty,0,-100);assert.equal(await count(),0);
 const pull=await swipe(empty);assert(pull.move&&pull.end&&pull.phase==='ready',JSON.stringify(pull));
 await p.waitForFunction(()=>refreshCalls207===1);await idle();assert.equal(await same(),nav);
 console.log('PASS 207 empty list: threshold, cancellation, axis lock, soft refresh without document reload');
 const id=await p.evaluate(async()=>{
  const deviceId=getOrCreateDeviceId(),secret='boundary207-fixture',recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
  const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})});
  if(!res.ok)throw Error('room '+res.status);
  const room=await res.json();STORAGE.set(STORAGE.roomState(room.publicId),{deviceId,secret});upsertChat(room.publicId,{});renderChats();return room.publicId;
 });
 await p.locator('#chatRows .chat-row').first().waitFor();
 await p.evaluate(()=>{
  const list=document.querySelector('#chatRows');const filler=document.createElement('div');filler.id='fake207';filler.style.cssText='height:1600px;min-height:1600px';list.append(filler);list.scrollTop=150;
 });
 assert(await p.locator('#chatRows').evaluate(n=>n.scrollTop)>1);
 assert.equal((await swipe('#chatRows')).phase,undefined);assert.equal(await count(),1);
 await p.evaluate(()=>{document.querySelector('#fake207').remove();document.querySelector('#chatRows').scrollTop=0;});
 assert.equal((await swipe('#chatRows .chat-row')).phase,'ready');await p.waitForFunction(()=>refreshCalls207===2);await idle();assert.equal(await same(),nav);
 // In-flight pulls cannot create a second refresh.
 await p.evaluate(()=>{refreshMainList207=()=>{refreshCalls207++;return new Promise(resolve=>window.finish207=resolve);};});
 await swipe('#chatRows');await p.waitForFunction(()=>refreshCalls207===3&&window.finish207);
 await swipe('#chatRows');assert.equal(await count(),3);
 await p.evaluate(()=>{finish207(true);refreshMainList207=async()=>{refreshCalls207++;return realRefresh207();};});await idle();
 console.log('PASS 207 populated list: scrolled list stays native, exactly one in-flight refresh');
 await p.evaluate(()=>setView('settings'));await p.waitForFunction(()=>state.view==='settings');
 await swipe('#contentPane');assert.equal(await count(),3);
 await p.evaluate(()=>setView('contacts'));await swipe('#contentPane');assert.equal(await count(),3);
 await p.evaluate(()=>setView('create'));await p.locator('#createBtn').waitFor();await swipe('#contentPane');assert.equal(await count(),3);
 await p.evaluate(()=>setView('chats'));await p.waitForFunction(()=>isMainListRefreshSafe207());
 console.log('PASS 207 settings, contacts and create are excluded from pull refresh');
 await p.evaluate(()=>openMobileMenu());await p.waitForFunction(()=>FPLayer173.topLayer()==='drawer');
 assert((await swipe('#sidebar',70,0,6,400,'touchcancel')).start);
 assert((await swipe('#sidebarOverlay',-70,0,384,400,'touchcancel')).start);
 await swipe('#sidebar',0,120);assert.equal(await count(),3);
 await swipe('#sidebar',-130,0,180,400);await p.waitForFunction(()=>!document.querySelector('#sidebar').classList.contains('open'));
 assert.equal(await same(),nav);
 console.log('PASS 207 drawer: both native edges reserved, vertical gesture no refresh, left swipe closes drawer');
 await p.evaluate(id=>openChat(id),id);await p.waitForFunction(id=>state.roomId===id&&document.querySelector('#msgInput'),id);
 await p.fill('#msgInput','черновик 207');await p.locator('#msgInput').blur();
 assert((await swipe('#messages',0,120)).move);assert.equal(await count(),3);
 assert((await swipe('#messages',-120,0,384,400,'touchcancel')).start);
 const header=await swipe('#roomInfo191',-100,0,384,130,'touchcancel');assert(header.move,JSON.stringify(header));
 await p.locator('#msgInput').focus();const editor=await swipe('#msgInput',0,120,180,700,'touchcancel');assert(!editor.start);
 assert.equal(await p.inputValue('#msgInput'),'черновик 207');
 await p.locator('#msgInput').blur();
 await p.locator('#roomInfo191').click();await p.locator('.fp-room-media191').waitFor();
 await swipe('.fp-media191-content');assert.equal(await count(),3);
 await p.locator('.fp-media191-head button').click();
 await p.locator('#msgInput').waitFor();
 console.log('PASS 207 room, editor and media library: no application refresh, draft survives');
 // Actual version endpoint; hold worker lookup to simulate navigation during update.
 await p.evaluate(async previous=>{localStorage.setItem(APP_BUILD_KEY,previous);await checkAppVersionOnEntry();},previous);
 assert.deepEqual(await p.evaluate(()=>[pendingAppBuild207,localStorage.getItem(APP_BUILD_KEY),state.roomId]),[build,previous,id]);
 assert.equal(await same(),nav);assert.equal(await p.inputValue('#msgInput'),'черновик 207');
 // The back gesture itself must never install the detected build.
 await swipe('#messages',120,0,6,400);
 await p.waitForFunction(()=>isMainListRefreshSafe207());
 await p.evaluate(()=>checkAppVersionOnEntry());
 assert.deepEqual(await p.evaluate(()=>[pendingAppBuild207,localStorage.getItem(APP_BUILD_KEY),state.roomId]),[build,previous,null]);
 assert.equal(await same(),nav);
 // Explicit list refresh is allowed, but an out-and-back navigation still cancels it.
 await p.evaluate(()=>{
  navigator.serviceWorker.getRegistrations=()=>new Promise(resolve=>window.updateGate207=()=>resolve([]));
  void refreshMainList207();
 });
 await p.waitForFunction(()=>window.updateGate207&&appVersionCheckInFlight);
 await p.evaluate(async id=>{await openChat(id);showChatsList();updateGate207();window.updateGate207=null;},id);
 await p.waitForFunction(()=>!appVersionCheckInFlight&&isMainListRefreshSafe207()&&!appRefreshFlight207);
 assert.deepEqual(await p.evaluate(()=>[pendingAppBuild207,localStorage.getItem(APP_BUILD_KEY),state.roomId]),[build,previous,null]);
 assert.equal(await same(),nav);
 await p.evaluate(()=>{void refreshMainList207();});await p.waitForFunction(()=>window.updateGate207&&appVersionCheckInFlight);
 await p.evaluate(()=>updateGate207());await p.waitForFunction(old=>performance.timeOrigin!==old,nav);
 await p.waitForFunction(()=>typeof isMainListRefreshSafe207==='function'&&isMainListRefreshSafe207());
 assert.equal(await p.evaluate(()=>localStorage.getItem(APP_BUILD_KEY)),String(build));
 console.log('PASS 230.0.11 newer version deferred on swipe back; navigation invalidates update; explicit list refresh installs');
 await p.goto(origin+'/account?mode=register');
 await p.waitForFunction(()=>window.FPBrowserBoundary207);
 assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).overscrollBehavior),'none');
 assert.equal(await p.locator('#fpPull207').count(),0);
 console.log('PASS 207 separate account document has browser boundary, no pull refresh');
 // Chromium-generated touch input, not just manually dispatched DOM events.
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try{
  const mobile=await ctx.newPage();mobile.on('pageerror',e=>errors.push(e.message));
  await mobile.goto(origin);await chooseGuestIfWelcome(mobile);
  await mobile.waitForFunction(()=>window.FPBrowserBoundary207&&window.FPGesture135&&window.FPBack192&&window.FPMediaSend170&&window.FPVoice&&window.__fpSettings131Installed&&!document.getElementById('bootHold152')&&typeof isMainListRefreshSafe207==='function'&&isMainListRefreshSafe207());
  await mobile.evaluate(()=>{const real=refreshMainList207;window.calls207=0;refreshMainList207=()=>{calls207++;return real();};});
  const cdp=await ctx.newCDPSession(mobile);
  const nav=await mobile.evaluate(()=>performance.timeOrigin);
  const box=await mobile.locator('.empty-state-card h3').boundingBox();
  const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
  assert(await mobile.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('.empty-state-card h3'),{x,y}));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=6;i++){
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+20*i}]});
   await mobile.waitForTimeout(20);
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await mobile.waitForFunction(()=>calls207===1&&!document.querySelector('#fpPull207:not([hidden])'),{},{timeout:10000});
  assert.equal(await mobile.evaluate(()=>performance.timeOrigin),nav);
  console.log('PASS 207 Chromium touch-input swipe, one refresh and same document');
 }finally{await ctx.close();}
 assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
