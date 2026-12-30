'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');

async function createRoom(p,mode){
  return p.evaluate(async mode=>{
    const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,...(mode?{mode206:mode}:{}),...recovery})});
    if(!r.ok)throw Error('create room '+r.status);
    const room=await r.json();
    STORAGE.set(STORAGE.roomState(room.publicId),{deviceId,secret,...(mode?{mode206:mode}:{})});
    upsertChat(room.publicId,mode?{mode206:mode}:{});
    state.roomNames[room.publicId]='Александр Очень Длинное Имя Для Проверки Узкого Экрана';
    saveRoomNames();
    return room.publicId;
  },mode);
}

const geometry=p=>p.evaluate(()=>{
  const h=document.querySelector('.chat-header.fp-header222'),glass=h.querySelector(':scope > .fp-header222-glass');
  const node=selector=>h.querySelector(selector);
  const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,cy:r.y+r.height/2};};
  const back=node('#backMob'),face=node('.p-header206'),name=node('#roomInfo191'),title=name.querySelector('strong'),status=node('#presenceLine'),reload=node('#reloadBtn'),menu=node('#menuBtn');
  const css=n=>getComputedStyle(n);
  const color=n=>{const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');ctx.fillStyle=css(n).backgroundColor;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
  return {outer:rect(h),back:rect(back),glass:rect(glass),face:rect(face),name:rect(name),status:rect(status),reload:rect(reload),menu:rect(menu),
    structure:h.children.length===2&&h.firstElementChild===back&&h.lastElementChild===glass&&glass.contains(face)&&glass.contains(name)&&glass.contains(status)&&glass.contains(reload)&&glass.contains(menu),
    duplicate:document.querySelectorAll('#reloadBtn').length,
    bg:css(glass).backgroundColor,backBg:css(back).backgroundColor,colors:[color(glass),color(back)],outerBg:css(h).backgroundColor,
    glassRadius:css(glass).borderTopLeftRadius,backRadius:css(back).borderTopLeftRadius,backTransform:css(back).transform,
    actionBg:[css(reload).backgroundColor,css(menu).backgroundColor],
    titleOverflow:css(title).textOverflow,titleWhiteSpace:css(title).whiteSpace,
    icons:[!!back.querySelector('svg'),!!reload.querySelector('svg'),!!menu.querySelector('svg')],rootTheme:document.documentElement.dataset.theme,
    viewport:{width:innerWidth,height:innerHeight}};
});
function check(m){
  const fail=JSON.stringify(m);
  assert(m.structure,fail);assert.equal(m.duplicate,1,fail);
  assert(m.back.w>=44&&Math.abs(m.back.w-m.back.h)<1,fail);
  assert(m.back.right<m.glass.x&&m.face.x>=m.glass.x,fail);
  assert(m.face.right<m.name.x&&m.name.right<=m.reload.x+1&&m.status.right<=m.reload.x+1,fail);
  assert(m.reload.right<=m.menu.x+1&&m.menu.right<=m.glass.right&&m.glass.right<=m.outer.right+1,fail);
  assert(m.outer.x>=0&&m.outer.right<=m.viewport.width+1&&m.outer.y>=0&&m.outer.bottom<m.viewport.height,fail);
  for(const k of ['back','face','reload','menu'])assert(Math.abs(m[k].cy-m.glass.cy)<2,fail);
  assert(m.reload.w>=39&&m.menu.w>=39,fail);
  assert(m.name.w>35,fail);
  assert.equal(m.backTransform,'none',fail);assert.equal(m.backRadius,'50%',fail);
  assert.equal(m.glassRadius,'999px',fail);assert.equal(m.outerBg,'rgba(0, 0, 0, 0)',fail);
  assert.notEqual(m.bg,'rgba(0, 0, 0, 0)',fail);assert(m.colors[0].every((v,i)=>Math.abs(v-m.colors[1][i])<=3),fail);
  assert(m.actionBg.every(x=>x==='rgba(0, 0, 0, 0)'),fail);
  assert.equal(m.titleOverflow,'ellipsis',fail);assert.equal(m.titleWhiteSpace,'nowrap',fail);
  assert(m.icons.every(Boolean),fail);
}
run(async({newClient,errors})=>{
  const p=await newClient(p=>p.setViewportSize({width:390,height:844}));
  await p.waitForFunction(()=>window.FPExpressions221&&window.FPAppearance215&&window.FPProfiles206);
  const start=await p.evaluate(()=>performance.timeOrigin);
  const direct=await createRoom(p,null),privateRoom=await createRoom(p,'private-sync');
  await p.evaluate(id=>openChat(id),direct);
  await p.waitForFunction(id=>chatViewReadyRoomId===id&&!!document.querySelector('.fp-header222-glass'),direct);
  for(const [w,h] of [[320,568],[390,844],[430,932],[844,390],[1280,800]]){
    await p.setViewportSize({width:w,height:h});await p.mouse.move(0,0);
    let colors=[];
    for(const theme of ['light','dark']){
      await p.evaluate(theme=>FPAppearance215.applyTheme(theme),theme);
      await p.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
      // Wait for live viewport transition; no page reload.
      await p.waitForTimeout(400);
      const m=await geometry(p);check(m);colors.push(m.bg);
      if(process.env.FPCHAT_222_SCREENSHOT&&w===390&&theme==='dark')await p.locator('.chat-header').screenshot({path:process.env.FPCHAT_222_SCREENSHOT});
    }
    assert.notEqual(colors[0],colors[1]);
    console.log('PASS 222 geometry, uninterrupted glass and themes:',w+'x'+h);
  }
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(id=>{
    const c=state.chats.find(x=>x.roomId===id);c.unread=8;updateUnreadPresentation();
  },privateRoom);
  await p.locator('#backMob .fp221-back-count').getByText('8',{exact:true}).waitFor();
  await p.evaluate(id=>{state.chats.find(x=>x.roomId===id).unread=120;updateUnreadPresentation();},privateRoom);
  await p.locator('#backMob .fp221-back-count').getByText('99+',{exact:true}).waitFor();
  await p.evaluate(id=>{state.chats.find(x=>x.roomId===id).unread=0;updateUnreadPresentation();},privateRoom);
  assert.equal(await p.locator('#backMob .fp221-back-count').count(),0);
  await p.locator('#msgInput').fill('Черновик 222');
  await p.evaluate(()=>{window.__header222=document.querySelector('.chat-header');window.__input222=document.querySelector('#msgInput');window.__box222=document.querySelector('#messages');});
  const sync=p.waitForRequest(r=>r.url().includes('/messages?')&&r.url().includes('limit='));
  await p.locator('#reloadBtn').click();await sync;await p.waitForFunction(()=>!document.querySelector('#reloadBtn')?.disabled);
  assert.equal(await p.locator('#reloadBtn').getAttribute('aria-busy'),null);
  assert.equal(await p.locator('#msgInput').inputValue(),'Черновик 222');
  assert(await p.evaluate(()=>__header222===document.querySelector('.chat-header')&&__input222===document.querySelector('#msgInput')&&__box222===document.querySelector('#messages')));
  assert.equal(await p.locator('#reloadBtn').evaluate(n=>n.classList.contains('fp-refresh-error206')),false);
  await p.locator('#menuBtn').click();await p.locator('#contextMenu:not(.hidden)').waitFor();
  const menu=await p.locator('#contextMenu').boundingBox();assert(menu.x>=0&&menu.x+menu.width<=390+1);
  await p.evaluate(()=>hideMenu());
  await p.locator('#roomInfo191').click();await p.locator('.fp-room-media191').waitFor();
  await p.locator('.fp-media191-head button').first().click();await p.locator('.fp-room-media191').waitFor({state:'detached'});
  await p.locator('.p-header206').click();
  await p.locator('.fp-room-media191,.fp-profile144-overlay').first().waitFor();
  await p.evaluate(()=>handleAndroidBackNavigation());
  await p.waitForFunction(()=>!document.querySelector('.fp-room-media191,.fp-profile144-overlay'));
  assert.equal(await p.locator('#msgInput').inputValue(),'Черновик 222');
  console.log('PASS 222 unread counter, refresh preserving DOM and draft, menu, avatar and media navigation');
  // Existing picker closes before leaving the chat, full mode hides the header.
  await p.locator('.composer-emoji').click();await p.locator('.fp-expression221').waitFor();
  await p.getByRole('button',{name:'Развернуть на весь экран',exact:true}).click();
  assert.equal(await p.locator('.chat-header').isVisible(),false);
  await p.evaluate(()=>handleAndroidBackNavigation());assert.equal(await p.locator('.chat-header').isVisible(),true);
  await p.locator('#backMob').click();assert.equal(await p.locator('.fp-expression221').count(),0);
  assert.equal(await p.evaluate(()=>state.roomId),direct);
  await p.locator('#backMob').click();await p.waitForFunction(()=>document.getElementById('appRoot').dataset.pane==='list');
  await p.evaluate(id=>openChat(id),direct);await p.waitForFunction(id=>chatViewReadyRoomId===id,direct);
  assert.equal(await p.locator('#msgInput').inputValue(),'Черновик 222');
  await p.evaluate(id=>openChat(id),privateRoom);await p.waitForFunction(id=>chatViewReadyRoomId===id,privateRoom);
  await p.mouse.move(0,0);check(await geometry(p));
  assert.equal(await p.evaluate(()=>performance.timeOrigin),start);
  assert.deepEqual(errors,[]);
  console.log('PASS 222 picker/full/back, restored draft, private room and same document');
}).catch(e=>{console.error(e);process.exitCode=1;});
