'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';
run(async({newClient,origin,errors})=>{
  const p=await newClient(page=>page.setViewportSize({width:390,height:844}));
  await p.goto(origin+'/account?mode=register');
  await wizard.fill(p,'ReactionUser','reactionuser230','demo456','Какая была первая игра?','тестовая фраза');
  await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
  await p.waitForFunction(()=>window.FPGroups230?.enabled()&&window.FPReactionDetails188&&window.FPReactionPicker188&&!document.getElementById('bootHold152'));
  await p.waitForFunction(()=>window.FPSettings131);
  await p.evaluate(()=>{setView('settings');FPSettings131.restore('appearance');});
  const quick=p.locator('#fpQuickReactions230');
  await quick.locator('[data-reaction-id="surprise"]').waitFor();
  assert.equal(await quick.locator('[aria-pressed="true"]').count(),7);
  for(const id of ['joy','thumb_down','smiling_hearts','clap']){
    const b=quick.locator('[data-reaction-id="'+id+'"]');await b.click();
    await quick.locator('[data-reaction-id="'+id+'"][aria-pressed="false"]').waitFor();
  }
  await quick.locator('[data-reaction-id="surprise"]').click();
  await p.waitForFunction(()=>document.querySelector('#fpQuickReactions230 [data-reaction-id="surprise"]')?.getAttribute('aria-pressed')==='true');
  await p.evaluate(()=>setView('chats'));
  const id=await p.evaluate(async()=>{
    await FPGroupCrypto230.identity();
    const {group}=await FPGroupCrypto230.call('create',{title:'Reaction test 230',type:'open',history:'hidden'});
    await FPGroups230.open(group.id);return group.id;
  });
  await p.waitForFunction(()=>document.querySelector('.fp-g230-composer')?.dataset.groupReady230==='1');
  await p.locator('#groupMsgInput230').fill('Reaction message 230');
  await p.getByRole('button',{name:'Отправить',exact:true}).click();
  const row=p.locator('.fp-g230-message').filter({hasText:'Reaction message 230'});
  await row.waitFor();
  const context=p.locator('.message-context-root[data-fp-group230]');
  const rid=await row.getAttribute('data-message230');
  const select=async(id)=>{
    await row.getByText('Reaction message 230',{exact:true}).click({button:'right'});
    await context.locator('.fp-reaction-quick-button188[data-reaction-id="'+id+'"]').click();
    await context.waitFor({state:'detached'});
    await p.waitForFunction(({id,rid,group})=>FPReactionManager188.get('group230:'+group,Number(rid))?.myReactions.some(r=>r.reactionId===id)&&FPReactionManager188.snapshot().pendingMutations===0,{id,rid,group:await p.evaluate(()=>FPGroups230.activeId())});
  };
  for(const id of ['surprise','fire','heart','thumb_up'])await select(id);
  assert.equal(await row.locator('.fp-reaction-pill188').count(),3);
  assert.equal(await row.locator('[data-reaction-id="surprise"]').count(),0);
  const pill=row.locator('.fp-reaction-pill188[data-reaction-id="fire"]');
  await pill.locator('.fp-reaction-avatar188').waitFor();
  await pill.click({button:'right'});
  const details=p.getByRole('dialog',{name:'Реакции на сообщение'});
  await details.waitFor();await details.getByText('ReactionUser',{exact:true}).waitFor();
  await details.getByRole('tab',{name:/Все/}).click();
  await details.getByText('ReactionUser',{exact:true}).waitFor();
  assert.equal(await details.locator('.fp-reaction-details188-emojis span').count(),3);
  await details.getByRole('button',{name:'Закрыть'}).click();
  await pill.locator('.fp-reaction-emoji188').click();
  await pill.waitFor({state:'detached'});
  await p.waitForFunction(()=>FPReactionManager188.snapshot().pendingMutations===0);
  await p.reload();
  await row.waitFor();await row.locator('.fp-reaction-pill188[data-reaction-id="heart"]').waitFor();
  assert.equal(await row.locator('.fp-reaction-pill188').count(),2);
  assert.deepEqual(await p.evaluate(async()=> (await FPReactionManager188.getQuickReactions()).map(r=>r.id)),['heart','thumb_up','fire','surprise']);
  // CDP touch events go through the actual gesture manager (not a synthetic
  // direct call to open the Details widget).
  const touchTarget=row.locator('.fp-reaction-pill188[data-reaction-id="heart"] .fp-reaction-emoji188');
  await touchTarget.scrollIntoViewIfNeeded();
  const box=await touchTarget.boundingBox(),cdp=await p.context().newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await details.waitFor();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await p.evaluate(()=>FPReactionInteractionManager188.snapshot().longPresses),1);
  await details.waitFor();await details.getByText('ReactionUser',{exact:true}).waitFor();
  await details.getByRole('button',{name:'Закрыть'}).click();await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();
  console.log('PASS 230.0.19 group settings UI, shared rendering, 4th eviction, details/tabs, removal, F5 and touch release');
  // Exercise the same quick preference, picker, render and details owner in
  // both room modes on the same account, not mock state or a second UI.
  for(const mode206 of ['direct','private']){
    const room=await p.evaluate(async mode206=>{
      const deviceId=getOrCreateDeviceId(),secret='reactions230-'+crypto.randomUUID();
      const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
      const response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'ReactionUser',roomSecret:secret,mode206,...recovery})});
      const data=await response.json();if(!response.ok)throw Error(JSON.stringify(data));
      STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId,mode206:data.mode206,inviteLink:data.inviteLink});
      upsertChat(data.publicId,{mode206:data.mode206});await openChat(data.publicId);return data.publicId;
    },mode206);
    await p.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&state.ws?.readyState===1,room);
    await p.locator('#msgInput').fill('Reaction '+mode206);await p.locator('#sendBtn').click();
    const message=p.locator('#messages .msg').filter({hasText:'Reaction '+mode206});await message.waitFor();
    await message.getByText('Reaction '+mode206,{exact:true}).click({button:'right'});
    await p.locator('.message-context-root .fp-reaction-quick-button188[data-reaction-id="surprise"]').click();
    const chip=message.locator('.fp-reaction-pill188[data-reaction-id="surprise"]');
    await chip.waitFor();await p.waitForFunction(()=>FPReactionManager188.snapshot().pendingMutations===0);
    await chip.click({button:'right'});
    await details.waitFor();await details.locator('.fp-reaction-details188-row').waitFor();
    await details.getByRole('button',{name:'Закрыть'}).click();
    console.log('PASS 230.0.19 '+mode206+' same quick preference, catalog, render and details');
  }
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
