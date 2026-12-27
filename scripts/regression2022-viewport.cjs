'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');

run(async({newClient,errors})=>{
  const page=await newClient(p=>p.setViewportSize({width:393,height:852}));
  await page.evaluate(async()=>{
    const secret=crypto.randomUUID(),deviceId=getOrCreateDeviceId(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const room=await(await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})})).json();
    STORAGE.set(STORAGE.roomState(room.publicId),{secret,deviceId});upsertChat(room.publicId,{});
    await openChat(room.publicId);
  });
  const measure=()=>page.evaluate(()=>{
    const vv=window.visualViewport,app=document.getElementById('appRoot').getBoundingClientRect();
    const form=document.getElementById('sendForm'),box=document.getElementById('messages');
    const lower=vv.offsetTop+vv.height;
    const controls=[form.querySelector('.composer-attach'),form.querySelector('.composer-input-wrap'),form.querySelector('.fp-voice-record-btn')].map(el=>{
      const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};
    });
    return {appBottom:app.bottom,lower,width:vv.width,controls,keyboard:document.documentElement.classList.contains('fp-keyboard-open'),padding:parseFloat(getComputedStyle(form).paddingBottom),messageBottom:box.getBoundingClientRect().bottom,formTop:form.getBoundingClientRect().top};
  });
  const check=(r,label,min)=>{
    assert(Math.abs(r.appBottom-r.lower)<=2,label+' viewport mismatch '+JSON.stringify(r));
    assert(r.padding>=min,label+' unsafe padding '+JSON.stringify(r));
    assert(r.controls.every(c=>c.left>=-1&&c.right<=r.width+1&&c.bottom<=r.lower-min+2&&c.top>=r.formTop-1),label+' clipped controls '+JSON.stringify(r));
    assert(r.messageBottom<=r.formTop+1,label+' composer overlaps history '+JSON.stringify(r));
  };
  for(const [width,height] of [[320,568],[393,852],[393,620],[768,1024],[844,390]]){
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>Math.abs(document.getElementById('appRoot').getBoundingClientRect().bottom-(visualViewport.height+visualViewport.offsetTop))<=2);
    const r=await measure();check(r,width+'x'+height,20);
    console.log('PASS closed composer within viewport, safe bottom gap',width,height,r.padding);
  }
  await page.setViewportSize({width:393,height:852});
  await page.waitForTimeout(1600);
  await page.locator('#msgInput').focus();
  await page.setViewportSize({width:393,height:485});
  await page.waitForFunction(()=>document.documentElement.classList.contains('fp-keyboard-open'));
  await page.waitForTimeout(100);
  let r=await measure();check(r,'keyboard open',8);assert.equal(r.padding,8);
  console.log('PASS keyboard uses compact bottom gap without home-area double padding');
  await page.locator('#msgInput').blur();
  await page.setViewportSize({width:393,height:852});
  await page.waitForFunction(()=>!document.documentElement.classList.contains('fp-keyboard-open'));
  await page.waitForTimeout(1600);
  r=await measure();check(r,'keyboard close',20);
  console.log('PASS padding and viewport recover after keyboard closes');
  // A genuine same-width shrink is not an indefinitely stale keyboard viewport.
  await page.setViewportSize({width:393,height:500});
  await page.waitForFunction(()=>Math.abs(document.getElementById('appRoot').getBoundingClientRect().bottom-visualViewport.height)<=2);
  r=await measure();check(r,'same width resize',20);
  await page.waitForTimeout(800);
  await page.locator('#msgInput').focus();
  await page.waitForTimeout(800);
  assert.equal((await measure()).keyboard,false,'focus without actual viewport shrink must not be treated as keyboard');
  await page.locator('#msgInput').blur();
  console.log('PASS same-width resize remains inside real visible height and does not fake keyboard opening');
  assert.deepEqual(errors,[]);
  console.log('NOTE Chromium viewport/keyboard simulation; physical safe-area and iOS/Android keyboard acceptance remain required.');
}).catch(e=>{console.error(e);process.exitCode=1;});
