'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const cases=[
  {name:'iPhone installed (navigator.standalone)',ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',platform:'iPhone',touch:5,standalone:true,media:false,cover:false},
  {name:'iPhone installed (display-mode)',ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',platform:'iPhone',touch:5,standalone:false,media:true,cover:false},
  {name:'iPhone browser',ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',platform:'iPhone',touch:5,standalone:false,media:false,cover:true},
  {name:'iPad installed with desktop UA',ua:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',platform:'MacIntel',touch:5,standalone:false,media:true,cover:false},
  {name:'Android installed',ua:'Mozilla/5.0 (Linux; Android 16; Pixel) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',platform:'Linux armv8l',touch:5,standalone:false,media:true,cover:true},
  {name:'Desktop Mac',ua:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',platform:'MacIntel',touch:0,standalone:false,media:false,cover:true}
];
run(async({newClient,errors})=>{
  for(const c of cases){
    const page=await newClient(async p=>{
      await p.setViewportSize(c.name==='Desktop Mac'?{width:1100,height:760}:{width:430,height:932});
      await p.addInitScript(c=>{
        for(const [name,value] of Object.entries({userAgent:c.ua,platform:c.platform,maxTouchPoints:c.touch,standalone:c.standalone}))
          Object.defineProperty(navigator,name,{configurable:true,value});
        const match=window.matchMedia.bind(window);
        window.matchMedia=query=>{
          const result=match(query);
          if(query==='(display-mode: standalone)')Object.defineProperty(result,'matches',{configurable:true,value:c.media});
          return result;
        };
        // Existing guest fixture: the test never needs to bypass the real PWA
        // first-launch screen or change identity during a reload.
        if(!localStorage.getItem('fpchat:device-id'))localStorage.setItem('fpchat:device-id',crypto.randomUUID());
        if(!localStorage.getItem('fpchat:nick'))localStorage.setItem('fpchat:nick','Viewport2161');
      },c);
    });
    const mode=()=>page.evaluate(()=>document.querySelector('meta[name=viewport]').content);
    assert.equal(await mode(),'width=device-width,initial-scale=1'+(c.cover?',viewport-fit=cover':''));
    assert.equal(await page.locator('meta[name=apple-mobile-web-app-status-bar-style]').getAttribute('content'),'black-translucent');
    for(const [theme,color] of [['dark','#162337'],['light','#f6f9fd']]){
      await page.evaluate(theme=>FPAppearance215.applyTheme(theme),theme);
      assert.equal(await page.locator('meta[name=theme-color]').getAttribute('content'),color);
      const surface=await page.evaluate(()=>[getComputedStyle(document.documentElement).backgroundColor,getComputedStyle(document.getElementById('appRoot')).backgroundColor]);
      const rgb=theme==='dark'?'rgb(22, 35, 55)':'rgb(246, 249, 253)';
      assert.equal(surface[0],rgb);if(c.name!=='Desktop Mac')assert.equal(surface[1],rgb);
    }
    assert.equal(await mode(),'width=device-width,initial-scale=1'+(c.cover?',viewport-fit=cover':''));
    console.log('PASS 216.1 viewport branch and live theme/status bar:',c.name);
    if(c.name===cases[0].name){
      const started=await page.evaluate(()=>performance.timeOrigin);
      const geometry=()=>page.evaluate(()=>{
        const app=document.getElementById('appRoot'),nav=document.getElementById('fpBottomNav201');
        return {bottom:app.getBoundingClientRect().bottom,navBottom:nav.getBoundingClientRect().bottom,
          navHeight:nav.getBoundingClientRect().height,reserve:parseFloat(getComputedStyle(app).paddingBottom),
          viewport:visualViewport.height+visualViewport.offsetTop};
      });
      for(const view of ['contacts','settings','chats']){
        await page.evaluate(v=>setView(v),view);
        const m=await geometry();
        assert(Math.abs(m.bottom-m.viewport)<=2,JSON.stringify(m));
        assert(Math.abs(m.navBottom-m.bottom)<=2,JSON.stringify(m));
        assert(Math.abs(m.navHeight-m.reserve)<=2,JSON.stringify(m));
      }
      const id=await page.evaluate(async()=>{
        const secret=crypto.randomUUID(),deviceId=getOrCreateDeviceId(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
        const room=await(await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...recovery})})).json();
        STORAGE.set(STORAGE.roomState(room.publicId),{secret,deviceId});upsertChat(room.publicId,{});await openChat(room.publicId);return room.publicId;
      });
      await page.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id,id);
      await page.waitForFunction(()=>Math.abs(document.getElementById('appRoot').getBoundingClientRect().bottom-visualViewport.height)<=2);
      const composer=()=>page.evaluate(()=>{
        const form=document.getElementById('sendForm'),app=document.getElementById('appRoot');
        return {formBottom:form.getBoundingClientRect().bottom,appBottom:app.getBoundingClientRect().bottom,padding:parseFloat(getComputedStyle(form).paddingBottom),keyboard:document.documentElement.classList.contains('fp-keyboard-open')};
      });
      let m=await composer();assert(Math.abs(m.formBottom-m.appBottom)<=2,JSON.stringify(m));assert(m.padding>=20);
      await page.locator('#msgInput').fill('Draft2161');
      await page.locator('#msgInput').focus();await page.waitForTimeout(300);await page.setViewportSize({width:430,height:510});
      await page.waitForFunction(()=>document.documentElement.classList.contains('fp-keyboard-open'));
      m=await composer();assert.equal(m.padding,8);assert(Math.abs(m.formBottom-m.appBottom)<=2,JSON.stringify(m));
      await page.locator('#msgInput').blur();await page.setViewportSize({width:430,height:932});
      await page.waitForFunction(()=>!document.documentElement.classList.contains('fp-keyboard-open')&&Math.abs(document.getElementById('appRoot').getBoundingClientRect().bottom-visualViewport.height)<=2);
      await page.waitForTimeout(100);
      m=await composer();assert(m.padding>=20);assert.equal(await page.locator('#msgInput').inputValue(),'Draft2161');
      await page.evaluate(()=>showChatsList());await page.waitForFunction(()=>document.getElementById('appRoot').dataset.pane==='list');
      assert.equal(await page.evaluate(()=>performance.timeOrigin),started);
      assert.equal(await mode(),'width=device-width,initial-scale=1');
      console.log('PASS 216.1 simulated iOS list/settings/contacts/chat, keyboard, draft and return in same document');
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('NOTE platform/mode and geometry tested in Chromium; actual iOS WebKit viewport remains a physical-device acceptance check.');
}).catch(e=>{console.error(e);process.exitCode=1;});
