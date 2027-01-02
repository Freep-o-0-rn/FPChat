'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';
run(async({newClient,origin,errors})=>{
  const p=await newClient(async x=>{await x.setViewportSize({width:390,height:844});await x.route('**/api/stickers221/klipy-config',r=>r.fulfill({json:{enabled:false}}));});
  await p.goto(origin+'/account?mode=register');
  await wizard.fill(p,'Boundary Owner','boundaryowner230','demo456','Какая была первая игра?','тестовая фраза');
  await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
  await p.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
  const call=(route,body)=>p.evaluate(({route,body})=>FPGroupCrypto230.call(route,body),{route,body});
  const group=(await call('create',{title:'Boundary 230',type:'open',history:'hidden'})).group;
  await p.evaluate(id=>FPGroups230.open(id),group.id);
  const ready=()=>p.waitForFunction(()=>document.querySelector('#groupSendForm230')?.dataset.groupReady230==='1');
  await ready();
  const headerSignature=()=>p.evaluate(()=>[...document.querySelector('.chat-header.fp-header222').querySelectorAll('[data-fp-chat-action]')].map(b=>[b.dataset.fpChatAction,!!b.querySelector('svg')]));
  const sharedHeader=await headerSignature();
  assert.deepEqual(sharedHeader,[['back',true],['refresh',true],['menu',true]]);
  await p.fill('#groupMsgInput230','Boundary message 230');await p.click('#groupSendBtn230');
  const message=p.locator('.fp-g230-message').filter({hasText:'Boundary message 230'});await message.waitFor();
  await p.evaluate(()=>FPAppearance215.set({font:21,radius:14,tail:100}));
  const presentation=()=>p.evaluate(sel=>{
    const row=document.querySelector(sel),bubble=row.querySelector('.bubble'),text=row.querySelector('.message-text');
    return {shared:row.classList.contains('fp-chat-message230'),font:getComputedStyle(text).fontSize,radius:getComputedStyle(bubble).borderTopLeftRadius,tail:getComputedStyle(bubble,'::after').content};
  },'.fp-g230-message');
  assert.deepEqual(await presentation(),{shared:true,font:'21px',radius:'12px',tail:'""'});
  await p.fill('#groupMsgInput230','Boundary grouped second');await p.click('#groupSendBtn230');
  await p.locator('.fp-g230-message').filter({hasText:'Boundary grouped second'}).waitFor();
  await p.waitForFunction(()=>document.querySelector('.fp-g230-message')?.classList.contains('has-next-by-author'));
  assert.equal((await presentation()).tail,'none');
  const native=selector=>p.evaluate(selector=>{
    const node=document.querySelector(selector);if(!node)throw Error('Missing '+selector);
    const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2});
    const drag=new Event('dragstart',{bubbles:true,cancelable:true});
    node.dispatchEvent(e);node.dispatchEvent(drag);
    return {context:e.defaultPrevented,drag:drag.defaultPrevented,select:getComputedStyle(node).userSelect};
  },selector);
  for(const s of ['.fp-g230-head .fp-g230-identity','.fp-g230-avatar','.fp-g230-feed','.fp-g230-message .message-text','.fp-g230-receipt','#groupSendBtn230']){
    const result=await native(s);assert.deepEqual(result,{context:true,drag:true,select:'none'},s);
    await p.evaluate(()=>FPMessageContext216.back());
  }
  assert.deepEqual(await native('#groupMsgInput230'),{context:false,drag:false,select:'text'});
  // Send actual mobile touch events through Chromium's input pipeline.
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const b=await message.locator('.bubble').boundingBox(),x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await p.waitForTimeout(600);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.locator('.message-context-root[data-fp-group230]').waitFor();
  assert.deepEqual(await native('.message-context-copy'),{context:true,drag:true,select:'none'});
  await p.evaluate(()=>FPMessageContext216.back());
  await p.locator('.fp-g230-identity').click();
  await p.getByRole('tab',{name:'Ссылки',exact:true}).click();
  const profileDocument=await p.evaluate(()=>performance.timeOrigin);
  await p.reload();await ready();
  await p.getByRole('tab',{name:'Ссылки',exact:true,selected:true}).waitFor();
  assert.notEqual(await p.evaluate(()=>performance.timeOrigin),profileDocument);

  assert.equal((await native('.fp-g230-sheet-body')).context,true);
  await p.getByRole('button',{name:'Поиск',exact:true}).click();
  const input=p.locator('.fp-history-search174[open] input').first();await input.waitFor();
  assert.deepEqual(await native('.fp-history-search174[open] input'),{context:false,drag:false,select:'text'});
  const before=await p.evaluate(()=>performance.timeOrigin);
  await p.keyboard.press('Escape');
  await p.getByRole('tab',{name:'Ссылки',exact:true,selected:true}).waitFor();
  await p.evaluate(()=>history.back());await p.waitForFunction(()=>!document.querySelector('.fp-g230-modal'));
  assert.equal(await p.evaluate(()=>performance.timeOrigin),before);
  console.log('PASS 230 native context/drag suppression, real Chromium touch hold, group input exception and hierarchical Back');
  await p.fill('#groupMsgInput230','Saved group draft 230');
  await p.waitForFunction(id=>Object.keys(localStorage).some(k=>k.startsWith('fpchat:group-draft230:')&&k.endsWith(':'+id)),group.id);
  await p.reload();await ready();
  assert.equal(await p.evaluate(()=>FPGroups230.activeId()),group.id);
  await message.waitFor();assert.equal(await p.inputValue('#groupMsgInput230'),'Saved group draft 230');
  assert.notEqual(await p.evaluate(()=>performance.timeOrigin),before);
  const groupDocument=await p.evaluate(()=>performance.timeOrigin);
  await p.locator('#groupReload230').click();
  await p.waitForFunction(()=>!document.querySelector('#groupReload230').disabled);
  assert.equal(await p.evaluate(()=>performance.timeOrigin),groupDocument);
  assert.equal(await p.evaluate(()=>FPGroups230.activeId()),group.id);

  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:6,y:400}]});
  for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:6+22*i,y:400}]});await p.waitForTimeout(20);}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForFunction(()=>!FPGroups230.activeId()&&document.querySelector('#appRoot').dataset.pane==='list');
  assert.equal(await p.evaluate(()=>performance.timeOrigin),groupDocument);
  await p.reload();await p.waitForFunction(()=>FPGroups230.enabled()&&document.querySelector('[data-group230]'));
  assert.equal(await p.evaluate(()=>FPGroups230.activeId()),null);
  const create=mode=>p.evaluate(async mode=>{
    const deviceId=getOrCreateDeviceId(),secret='reload230-'+crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick,roomSecret:secret,mode206:mode,...recovery})});
    const d=await res.json();if(!res.ok)throw Error(JSON.stringify(d));
    STORAGE.set(STORAGE.roomState(d.publicId),{deviceId,secret,mode206:d.mode206});upsertChat(d.publicId,{mode206:d.mode206});
    return d.publicId;
  },mode);
  for(const mode of ['direct','private']){
    const id=await create(mode);
    const listDocument=await p.evaluate(()=>performance.timeOrigin);
    await p.evaluate(id=>{const link=document.createElement('a');link.href=location.origin+'/chat/'+id;document.body.append(link);link.click();link.remove();},id);
    await p.waitForFunction(id=>typeof chatViewReadyRoomId!=='undefined'&&chatViewReadyRoomId===id,id);
    assert.equal(await p.evaluate(()=>performance.timeOrigin),listDocument);

    assert.deepEqual(await headerSignature(),sharedHeader);
    assert.deepEqual(await native('#reloadBtn'),{context:true,drag:true,select:'none'});
    assert.deepEqual(await native('#msgInput'),{context:false,drag:false,select:'text'});
    await p.fill('#msgInput','Saved '+mode);await p.waitForTimeout(400);
    await p.reload();await p.waitForFunction(id=>typeof chatViewReadyRoomId!=='undefined'&&chatViewReadyRoomId===id,id);
    assert.equal(await p.inputValue('#msgInput'),'Saved '+mode);
    const roomDocument=await p.evaluate(()=>performance.timeOrigin);
    await p.locator('#reloadBtn').click();await p.waitForFunction(()=>!document.querySelector('#reloadBtn').disabled);
    assert.equal(await p.evaluate(()=>performance.timeOrigin),roomDocument);
    await p.locator('#roomInfo191').click();await p.locator('[data-media-kind191=video]').click();
    await p.reload();await p.waitForFunction(id=>typeof chatViewReadyRoomId!=='undefined'&&chatViewReadyRoomId===id,id);
    await p.locator('[data-media-kind191=video][aria-selected=true]').waitFor();
    await p.keyboard.press('Escape');await p.waitForFunction(()=>!FPRoomMedia191.isOpen());

    await p.evaluate(()=>showChatsList());
  }
  console.log('PASS 230 reload restores authorised group/direct/private with drafts; list stays list');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
