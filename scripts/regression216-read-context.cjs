'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const Database=require('better-sqlite3'),{run}=require('./browser-harness174.cjs');
run(async({newClient,errors,temp})=>{
  const a=await newClient(p=>p.setViewportSize({width:390,height:844})),b=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const fixture=await a.evaluate(async()=>{
    const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Автор216',roomSecret:secret,...recovery})}),d=await res.json();
    if(!res.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink});upsertChat(d.publicId,{});return {roomId:d.publicId,deviceId,invite:d.inviteLink};
  });
  const reader=await b.evaluate(async invite=>{
    const deviceId=getOrCreateDeviceId(),res=await fetch('/api/invites/'+invite.split('/i/')[1].split(/[?#]/)[0]+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Читатель216'})}),d=await res.json();
    if(!res.ok)throw Error(JSON.stringify(d));STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});return deviceId;
  },fixture.invite);
  async function chat(page){await page.evaluate(async id=>{showChatsList();await openChat(id);},fixture.roomId);await page.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&state.ws?.readyState===1,fixture.roomId);}
  async function settings(page,to){await page.evaluate(()=>setView('settings'));const main=page.locator('.fp-settings131[data-page=main]');await main.waitFor();await main.locator('[data-open='+to+']').click();}
  async function policy(page,expected){await settings(page,'privacy');await page.locator('.fp-settings131[data-page=privacy] [data-open=messages215]').click();await page.waitForFunction(()=>!document.querySelector('#fpHideRead216').disabled);assert.equal(await page.locator('#fpHideRead216').isChecked(),!expected);await page.locator('label[for=fpHideRead216]').click();await page.waitForFunction(()=>document.querySelector('#fpReadStatus216').textContent==='Сохранено');}
  const nav=await a.evaluate(()=>performance.timeOrigin);
  let requests=0;a.on('request',r=>{if(r.url().includes('/read216?'))requests++;});
  await chat(a);await chat(b);
  await a.locator('#msgInput').fill('Message216');await a.locator('#sendBtn').click();
  const row=a.locator('#messages .msg').filter({hasText:'Message216'}),other=b.locator('#messages .msg').filter({hasText:'Message216'});
  await other.waitFor();await row.locator('.fp-read216-trigger').waitFor();
  assert.equal(await row.locator('.fp-read216-line:visible').count(),0);assert.equal(requests,0);
  const id=Number(await row.getAttribute('data-message-id'));
  async function receipt(device=fixture.deviceId){return a.evaluate(async({room,id,device})=>{const res=await fetch('/api/rooms/'+room+'/read216?'+new URLSearchParams({deviceId:device,ids:String(id)}));return {status:res.status,data:await res.json()};},{room:fixture.roomId,id,device});}
  await row.getByRole('button',{name:'Время прочтения'}).click();await a.waitForFunction(()=>document.querySelector('.fp-read216-line')?.textContent.startsWith('Прочитано'));
  const first=(await receipt()).data.messages[id].readers[0];assert(first.readAt&&first.hidden===false);assert.equal((await receipt(reader)).data.messages[id],undefined);assert.equal((await receipt('not-in-room')).status,403);
  // First time is stable even if the existing read queue repeats its ACK.
  await b.evaluate(id=>state.ws.send(JSON.stringify({type:'message:read:bulk',roomId:state.roomId,messageIds:[id]})),id);
  await b.waitForTimeout(250);assert.equal((await receipt()).data.messages[id].readers[0].readAt,first.readAt);
  const dto=await a.evaluate(async({roomId,deviceId,id})=>(await(await fetch('/api/rooms/'+roomId+'/forward214/'+id+'?deviceId='+deviceId)).json()).message,{...fixture,id});assert.equal(dto.read_at,null);
  await policy(b,true);await a.waitForFunction(()=>document.querySelector('.fp-read216-line')?.textContent==='Время прочтения скрыто');assert.equal((await receipt()).data.messages[id].readers[0].readAt,null);assert.equal(await row.getAttribute('data-status'),'read');
  await policy(b,false);await a.waitForFunction(()=>document.querySelector('.fp-read216-line')?.textContent.startsWith('Прочитано'));assert.equal((await receipt()).data.messages[id].readers[0].readAt,first.readAt);
  await policy(a,true);assert.equal((await receipt()).data.messages[id].readers[0].readAt,first.readAt);
  await settings(a,'privacy');await a.locator('[data-open=messages215]').click();await a.locator('label[for=fpAlwaysRead216]').click();assert(await a.locator('#fpAlwaysRead216').isChecked());
  // A nonzero test inset is reserved precisely once by the existing bottom nav.
  const geometry=await a.evaluate(()=>{const root=document.getElementById('appRoot'),nav=document.getElementById('fpBottomNav201');root.style.setProperty('--fp-nav-bottom216','34px');const r={height:nav.getBoundingClientRect().height,padding:parseFloat(getComputedStyle(root).paddingBottom),bottom:Math.abs(root.getBoundingClientRect().bottom-nav.getBoundingClientRect().bottom)};root.style.removeProperty('--fp-nav-bottom216');return r;});
  assert.deepEqual(geometry,{height:90,padding:90,bottom:0});
  await chat(a);await a.waitForFunction(()=>document.querySelector('.fp-read216-line')?.textContent.startsWith('Прочитано'));assert.equal(await a.evaluate(()=>performance.timeOrigin),nav);
  await a.reload();await a.waitForFunction(()=>window.FPRead216&&window.FPVoice&&!document.getElementById('bootHold152'));assert.equal(await a.evaluate(()=>FPAppearance215.prefs().alwaysRead),true);await chat(a);await a.waitForFunction(()=>document.querySelector('.fp-read216-line')?.textContent.startsWith('Прочитано'));
  console.log('PASS 216 first read, demand-only API, sender-only access, no raw DTO time, privacy live, non-reciprocal, persistent display and simulated safe inset');
  // Legacy pair fallback must preserve the existing timestamp; three historical
  // participants must not inherit the same timestamp by inference.
  const db=new Database(path.join(temp,'test.sqlite'));
  const message=db.prepare('SELECT room_id,read_at FROM messages WHERE id=?').get(id);
  const readRow=db.prepare('SELECT * FROM message_reads216 WHERE message_id=?').get(id);assert(readRow);
  db.prepare('DELETE FROM message_reads216 WHERE message_id=?').run(id);
  assert.equal((await receipt()).data.messages[id].readers[0].readAt,new Date(message.read_at.replace(' ','T')+'Z').toISOString());
  const third='third-fixture-216',thirdId=Number(db.prepare('INSERT INTO participants(room_id,display_name,device_id) VALUES(?,?,?)').run(message.room_id,'Третий216',third).lastInsertRowid);
  let group=(await receipt()).data.messages[id];assert(group.group&&group.count===0&&group.total===2);
  db.prepare('INSERT INTO message_reads216 VALUES(?,?,?,?)').run(id,readRow.reader_id,readRow.room_id,readRow.read_at);
  const thirdTime='2026-01-01T15:00:00.000Z';db.prepare('INSERT INTO message_reads216 VALUES(?,?,?,?)').run(id,thirdId,message.room_id,thirdTime);
  db.prepare('INSERT INTO read_privacy216 VALUES(?,1)').run('device:'+third);
  group=(await receipt()).data.messages[id];assert.equal(group.count,2);assert.equal(group.total,2);assert.equal(group.readers.find(x=>x.participantId===thirdId).readAt,null);
  await a.evaluate(()=>FPRead216.invalidate({roomId:state.roomId}));await a.waitForFunction(()=>document.querySelector('.fp-read216-line')?.textContent==='Прочитали 2 из 2');
  await row.locator('.fp-read216-line').click();await a.locator('.fp-read216-overlay').waitFor();assert.match(await a.locator('.fp-read216-overlay').innerText(),/Третий216.*Скрыто/s);assert.equal(await a.evaluate(()=>FPBack192.back()),true);await a.locator('.fp-read216-overlay').waitFor({state:'detached'});
  db.prepare('DELETE FROM participants WHERE id=?').run(thirdId);assert.equal(db.prepare('SELECT count(*) n FROM message_reads216 WHERE reader_id=?').get(thirdId).n,0);db.close();
  console.log('PASS 216 legacy pair, group-ready data (synthetic third participant), independent privacy and modal Back');
  // Context opens after a focused draft, guards actions but does not block Back.
  await a.locator('#msgInput').fill('Draft216');await a.locator('#msgInput').focus();
  // Probe the opening guard in the same browser turn, not a later remote
  // Playwright round trip which can arrive after the 400ms window under load.
  await a.evaluate(()=>{const obs=new MutationObserver(()=>{const root=document.querySelector('.message-context-root');const b=[...root?.querySelectorAll('button')||[]].find(x=>x.textContent.includes('Ответить'));if(!root?.dataset.fpContextGuard216||!b)return;obs.disconnect();b.click();window.__guard229=!!document.querySelector('.message-context-root');});obs.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-fp-context-guard216']});});
  await row.locator('.message-text').click({button:'right'});await a.locator('.message-context-root').waitFor();
  assert.equal(await a.evaluate(()=>document.activeElement.id==='msgInput'),false);
  await a.waitForFunction(()=>window.__guard229!==undefined);assert.equal(await a.evaluate(()=>window.__guard229),true);
  assert.equal(await a.evaluate(()=>FPBack192.back()),true);await a.locator('.message-context-root').waitFor({state:'detached'});
  await row.locator('.message-text').click({button:'right'});await a.waitForFunction(()=>!document.querySelector('.message-context-root')?.dataset.fpContextGuard216);
  await a.getByRole('button',{name:'Ответить',exact:true}).click();assert.equal(await a.locator('#msgInput').inputValue(),'Draft216');assert.equal(await a.evaluate(()=>document.activeElement.id),'msgInput');
  // Actual Chromium touch input, with the opening finger held longer than
  // the action guard, must still not activate an item on release.
  await a.locator('#msgInput').blur();await a.evaluate(()=>clearSelectedReply(state.roomId));
  const cdp=await a.context().newCDPSession(a);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const box=await row.locator('.message-text').boundingBox(),point={x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await a.locator('.message-context-root').waitFor();await a.waitForTimeout(600);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await a.waitForTimeout(180);assert.equal(await a.locator('.message-context-root').count(),1);assert.equal(await a.evaluate(()=>document.activeElement.id==='msgInput'),false);
  await a.evaluate(()=>FPBack192.back());await a.locator('.message-context-root').waitFor({state:'detached'});await cdp.detach();
  assert.deepEqual(errors,[]);console.log('PASS 216 context action delay, no composer focus, immediate Back, deliberate Reply preserves draft, long touch release');
}).catch(e=>{console.error(e);process.exitCode=1;});
