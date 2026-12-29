'use strict';
const assert=require('node:assert/strict');
const {run,chooseGuestIfWelcome}=require('./browser-harness174.cjs');
run(async({browser,origin,errors})=>{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.on('pageerror',error=>errors.push(error.message));
 let releaseGestures,gestureRequested=false,galleryRequested=false;
 const gestureGate=new Promise(resolve=>{releaseGestures=resolve;});
 await page.route('**/gesture-manager135.js*',async route=>{gestureRequested=true;await gestureGate;await route.continue();});
 await page.route('**/media-gallery134.js*',async route=>{galleryRequested=true;assert(await page.evaluate(()=>Boolean(window.FPGesture135)),'gallery loaded before arbiter installed');await route.continue();});
 try{
  await page.goto(origin,{waitUntil:'domcontentloaded'});await chooseGuestIfWelcome(page);
  await page.waitForFunction(()=>window.FPMediaSend170&&window.FPViewerStartup192);
  await page.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret='viewer-ready1925',recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName:state.nick,deviceId,roomSecret:secret,...recovery})});
   if(!response.ok)throw Error('fixture room creation failed');
   const data=await response.json();STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId});upsertChat(data.publicId,{});await openChat(data.publicId);
   const read=readEncryptedMedia174;
   window.fixture1925={items:['a','b'].map(id=>({public_id:'viewer1925-'+id,media_kind:'image',mime_type:'image/svg+xml'}))};
   readEncryptedMedia174=async function(url,...rest){if(!url.includes('/api/media/viewer1925-'))return read(url,...rest);return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="960"><rect width="1280" height="960" fill="#274c77"/></svg>'],{type:'image/svg+xml'});};
  });
  await page.route('**/api/rooms/*/media-library?*',route=>route.fulfill({json:{ok:true,items:['a','b'].map((id,i)=>({id:i+1,message_id:1925,file_order:i,public_id:'viewer1925-'+id,media_kind:'image',mime_type:'image/svg+xml'})),hasOlder:false,hasNewer:false}}));
  await page.evaluate(()=>{openMediaViewer(fixture1925.items,0);openMediaViewer(fixture1925.items,1);});
  assert.equal(await page.locator('.media-viewer-overlay').count(),0,'legacy viewer opened before ready');
  assert.equal(galleryRequested,false,'gallery request raced ahead of gesture manager');
  assert.equal(await page.evaluate(()=>Boolean(window.__fpMediaGallery134Installed)),false);
  releaseGestures();
  await page.waitForFunction(()=>window.__fpMediaGallery134Installed&&document.querySelector('[data-slot="current"] img')?.style.transform.includes('scale(1)'));
  assert(gestureRequested&&galleryRequested);
  assert.equal(await page.evaluate(()=>mediaViewerState.messageMedia[mediaViewerState.index].public_id),'viewer1925-b','latest queued request must win');
  await page.waitForFunction(()=>!document.getElementById('bootHold152'));
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([id,x,y])=>({id,x,y,radiusX:4,radiusY:4,force:1}))});
  await touch('touchStart',[[1,130,430]]);await touch('touchStart',[[1,130,430],[2,230,430]]);
  await touch('touchMove',[[1,80,430],[2,280,430]]);
  await page.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('[data-slot="current"] img')).transform).a>1.5);
  await touch('touchEnd',[[2,280,430]]);await touch('touchEnd',[]);
  assert.equal(await page.evaluate(()=>FPGesture135.snapshot().pointer),null);
  assert.deepEqual(errors,[]);
  console.log('PASS 192.5 delayed gesture manager: no legacy viewer, latest request wins, native pinch on first opening');
 }finally{releaseGestures();}
}).catch(error=>{console.error(error);process.exitCode=1;});
