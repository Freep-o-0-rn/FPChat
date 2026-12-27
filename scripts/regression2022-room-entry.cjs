'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const open=async(p,id)=>{await p.evaluate(id=>openChat(id),id);await p.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id,id);};
const back=p=>p.evaluate(()=>showChatsList());
const send=(p,id,text)=>p.evaluate(async({id,text})=>{
  const key=await getRoomKey(id),enc=await encryptText(text,key);
  state.ws.send(JSON.stringify({type:'message:send',roomId:id,clientMessageId:crypto.randomUUID(),...enc}));
},{id,text});
const expectOnce=async(p,text)=>{
  const nodes=p.locator('#messages .msg .message-text').filter({hasText:text});
  assert.equal(await nodes.count(),1,'missing or duplicate message on first open: '+text);
};
run(async({newClient,errors})=>{
  const a=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const b=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const room=await a.evaluate(async()=>{
    const secret=crypto.randomUUID(),deviceId=getOrCreateDeviceId();
    const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const data=await(await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName:state.nick,deviceId,roomSecret:secret,...recovery})})).json();
    if(!data.publicId)throw Error(JSON.stringify(data));
    STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId});
    upsertChat(data.publicId,{});
    return {id:data.publicId,invite:data.inviteLink};
  });
  await b.evaluate(async r=>{
    const deviceId=getOrCreateDeviceId();
    const data=await(await fetch('/api/invites/'+r.invite.split('/i/')[1]+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick})})).json();
    if(!data.roomSecret)throw Error(JSON.stringify(data));
    STORAGE.set(STORAGE.roomState(r.id),{secret:data.roomSecret,deviceId});upsertChat(r.id,{});
    await ensureWsConnected(deviceId);
  },room);
  await open(a,room.id);await open(b,room.id);await back(b);
  await b.waitForFunction(()=>state.ws?.readyState===WebSocket.OPEN&&!stableWsSyncPromise);
  const failures=[];
  // Fetch the actual authorised join snapshot, then hold its HTTP response.
  // New live messages arrive in the meantime (not in the snapshot).
  let captured,release;
  const snapshot=new Promise(r=>captured=r),gate=new Promise(r=>release=r);
  const joinPattern='**/api/rooms/'+room.id+'/join';
  await b.route(joinPattern,async route=>{
    const response=await route.fetch();const data=await response.json();
    captured(data);await gate;await route.fulfill({response});
  });
  const opening=b.evaluate(id=>openChat(id),room.id);
  const old=await snapshot;
  try{
    assert(Array.isArray(old.messages));
    await send(a,room.id,'race-pending-join-2022');
    await b.waitForFunction(id=>state.chats.some(c=>c.roomId===id&&c.lastMessage==='race-pending-join-2022'),room.id);
  }finally{release();}
  await opening;await b.unroute(joinPattern);
  try{await expectOnce(b,'race-pending-join-2022');console.log('PASS real WS during delayed join snapshot appears once on first open');}catch(e){failures.push(e.message);}
  await back(b);

  // Delay the real hydrate stage after room commit but before any message box.
  await b.evaluate(()=>{
    const original=hydrateHistoryForInitialPosition;
    window.entryGate2022={entered:false,release:null};
    hydrateHistoryForInitialPosition=async function(...args){
      entryGate2022.entered=true;
      await new Promise(r=>entryGate2022.release=r);
      return original(...args);
    };
    window.restoreHydrate2022=()=>{hydrateHistoryForInitialPosition=original;};
  });
  const opening2=b.evaluate(id=>openChat(id),room.id);
  await b.waitForFunction(()=>entryGate2022.entered&&!document.getElementById('messages'));
  try{
    await send(a,room.id,'race-before-mount-2022');
    await b.waitForFunction(id=>Number(lastKnownMessageIdByRoom.get(id)||0)>0&&
      (bufferedRoomMessages.get(id)?.length||state.chats.some(c=>c.roomId===id&&c.lastMessage==='race-before-mount-2022')),room.id);
  }finally{await b.evaluate(()=>{restoreHydrate2022();entryGate2022.release();});}
  await opening2;
  try{await expectOnce(b,'race-before-mount-2022');console.log('PASS real WS after commit, before message DOM, appears once');}catch(e){failures.push(e.message);}
  // A second live arrival while the first is being replayed must not overtake
  // it, or produce an extra DOM node after the opening barrier is released.
  await back(b);
  await b.evaluate(()=>{
    const original=hydrateHistoryForInitialPosition;
    window.entryGate2022={entered:false,release:null};
    hydrateHistoryForInitialPosition=async function(...args){
      entryGate2022.entered=true;
      await new Promise(r=>entryGate2022.release=r);
      return original(...args);
    };
    window.restoreHydrate2022=()=>{hydrateHistoryForInitialPosition=original;};
    const originalIncoming=processStableIncomingMessage;
    window.drainGate2022={entered:false,release:null};
    processStableIncomingMessage=async function(...args){
      if(args[3]?.openingView&&!drainGate2022.entered){
        drainGate2022.entered=true;await new Promise(r=>drainGate2022.release=r);
      }
      return originalIncoming(...args);
    };
    window.restoreIncoming2022=()=>{processStableIncomingMessage=originalIncoming;};
  });
  const opening3=b.evaluate(id=>openChat(id),room.id);
  await b.waitForFunction(()=>entryGate2022.entered);
  await send(a,room.id,'race-drain-first-2022');
  await b.waitForFunction(id=>bufferedRoomMessages.get(id)?.length>0,room.id);
  await b.evaluate(()=>{restoreHydrate2022();entryGate2022.release();});
  await b.waitForFunction(()=>drainGate2022.entered);
  assert.equal(await b.evaluate(()=>chatViewReadyRoomId),null);
  try{
    await send(a,room.id,'race-drain-second-2022');
    await a.locator('#messages .message-text').filter({hasText:'race-drain-second-2022'}).waitFor();
    await b.waitForFunction(id=>bufferedRoomMessages.get(id)?.length>0,room.id,{timeout:8000});
  }finally{await b.evaluate(()=>{restoreIncoming2022();drainGate2022.release();});}
  await opening3;
  await expectOnce(b,'race-drain-first-2022');await expectOnce(b,'race-drain-second-2022');
  const ordered=await b.locator('#messages .message-text').allTextContents();
  assert(ordered.indexOf('race-drain-first-2022')<ordered.indexOf('race-drain-second-2022'));
  assert(await b.evaluate(id=>!bufferedRoomMessages.has(id)&&chatViewReadyRoomId===id,room.id));
  await back(b);await open(b,room.id);
  for(const text of ['race-pending-join-2022','race-before-mount-2022','race-drain-first-2022','race-drain-second-2022'])await expectOnce(b,text);
  console.log('PASS arrival during replay, ordered once; reopen has no duplicate or outstanding buffer');
  // Cancel a pending opening after the list got a real incoming message.
  // On the next authorised join its snapshot already includes that message.
  await back(b);
  let gotCancelSnapshot,releaseCancel;
  const cancelSnapshot=new Promise(r=>gotCancelSnapshot=r),cancelGate=new Promise(r=>releaseCancel=r);
  await b.route(joinPattern,async route=>{
    const response=await route.fetch();gotCancelSnapshot();await cancelGate;
    await route.fulfill({response}).catch(()=>{}); // abort is expected
  });
  const cancelled=b.evaluate(id=>openChat(id),room.id);
  await cancelSnapshot;
  try{
    await send(a,room.id,'race-cancelled-2022');
    await b.waitForFunction(id=>state.chats.some(c=>c.roomId===id&&c.lastMessage==='race-cancelled-2022'),room.id);
    await back(b);
  }finally{releaseCancel();}
  await cancelled;await b.unroute(joinPattern);
  assert(await b.evaluate(()=>!state.roomId&&!document.getElementById('messages')));
  await open(b,room.id);await expectOnce(b,'race-cancelled-2022');
  assert(await b.evaluate(id=>!bufferedRoomMessages.has(id),room.id));
  console.log('PASS cancelled join does not mount a stale room; reopen deduplicates snapshot-covered arrivals');
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
