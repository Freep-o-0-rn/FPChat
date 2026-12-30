'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const row=(p,id)=>p.locator('[data-room-id="'+id+'"]');
const input=p=>p.locator('#msgInput');
const waitPreview=(p,id,text)=>p.waitForFunction(({id,text})=>document.querySelector('[data-room-id="'+id+'"] .draft-text')?.textContent===text,{id,text});
const ready=(p,id)=>p.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&document.getElementById('msgInput'),id);
const open=async(p,id)=>{await row(p,id).click({position:{x:140,y:26}});await ready(p,id);};
const back=async p=>{await p.locator('#backMob').click();await p.waitForFunction(()=>state.roomId===null&&state.view==='chats');};
const save=async(p,text)=>{await input(p).fill(text);await p.evaluate(()=>saveDraftNow(state.roomId));};
const reload=async p=>{await p.reload();await p.waitForFunction(()=>window.FPChatList174&&!document.getElementById('bootHold152')&&!state.roomId);};
const read=async(p,id)=>p.evaluate(async id=>{
  const st=STORAGE.get(STORAGE.roomState(id));
  const res=await fetch('/api/rooms/'+id+'/draft?deviceId='+encodeURIComponent(st.deviceId),{cache:'no-store'});
  const {draft}=await res.json();
  return {text:draft?.ciphertext?await decryptText(draft.iv,draft.ciphertext,await getRoomKey(id,st.secret)):'',reply:draft?.reply_to_message_id||null};
},id);
async function create(p,mode206){
  return p.evaluate(async mode206=>{
    const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID();
    const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,mode206,...recovery})});
    const data=await response.json();if(!response.ok)throw Error(JSON.stringify(data));
    STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId,mode206});upsertChat(data.publicId,{mode206});return data.publicId;
  },mode206);
}
run(async({newClient,errors})=>{
  const p=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const a=await create(p,'direct'),b=await create(p,'private-sync'),c=await create(p,'private');
  const textA='Черновик A: сохраняем текст и превью\nВторая строка 🌟',textB='Черновик B: ответ на сообщение';
  await open(p,a);await save(p,textA);await back(p);
  await open(p,b);await input(p).fill('Исходное сообщение');await p.locator('#sendBtn').click();
  await p.waitForFunction(()=>Array.from(document.querySelectorAll('#messages .msg[data-message-id]')).some(n=>n.textContent.includes('Исходное сообщение')&&Number(n.dataset.messageId)>0));
  const replyId=await p.evaluate(()=>{
    const n=Array.from(document.querySelectorAll('#messages .msg[data-message-id]')).find(n=>n.textContent.includes('Исходное сообщение')&&Number(n.dataset.messageId)>0);
    const id=Number(n.dataset.messageId);setSelectedReply(state.roomId,getMessageReplyMeta(id));return id;
  });
  await save(p,textB);await back(p);
  assert.deepEqual(await read(p,a),{text:textA,reply:null});
  assert.deepEqual(await read(p,b),{text:textB,reply:replyId});
  await reload(p);await waitPreview(p,a,textA);await waitPreview(p,b,textB);
  assert.equal(await row(p,c).locator('.draft-label').count(),0);
  const fail=route=>route.fulfill({status:503,contentType:'application/json',body:'{"ok":false}'});
  await p.route('**/rooms/'+a+'/draft?*',fail);
  try{
    await open(p,a);
    assert.equal(await input(p).inputValue(),textA,'An already restored list draft must be in the composer even if the repeated GET fails');
    await back(p);await waitPreview(p,a,textA);
  }finally{await p.unroute('**/rooms/'+a+'/draft?*',fail);}
  console.log('PASS 220.2: cached saved text survives failed subsequent request, preview and composer agree');
  // Another authorised device can change the server draft. Refreshing only
  // the reply's display metadata during that GET is not a local edit.
  const remoteB='Обновлённый на другом устройстве ответ';
  await p.evaluate(async({id,text,replyId})=>{
    const st=STORAGE.get(STORAGE.roomState(id)),enc=await encryptText(text,await getRoomKey(id,st.secret));
    const res=await fetch('/api/rooms/'+id+'/draft',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId:st.deviceId,replyToMessageId:replyId,...enc})});
    if(!res.ok)throw Error('remote draft fixture failed');
  },{id:b,text:remoteB,replyId});
  const delayedGet=async(id,check)=>{
    let release,seen;const blocked=new Promise(r=>{release=r;}),started=new Promise(r=>{seen=r;});
    const handler=async route=>{const response=await route.fetch();seen();await blocked;await route.fulfill({response});};
    await p.route('**/rooms/'+id+'/draft?*',handler);
    try{
      await row(p,id).click({position:{x:140,y:26}});
      await Promise.race([started,new Promise((_,reject)=>setTimeout(()=>reject(Error('draft GET not started')),8000))]);
      await p.waitForSelector('#msgInput');
      await check(release);
      release();await ready(p,id);
    }finally{release();await p.unroute('**/rooms/'+id+'/draft?*',handler);}
  };
  await delayedGet(b,async()=>{
    assert.equal(await input(p).inputValue(),textB,'saved text must be hydrated before GET finishes');
    assert.equal(await p.locator('#replyComposerBar').isVisible(),true);
    await p.evaluate(id=>window.dispatchEvent(new CustomEvent('fpchat:message-store172-changed',{detail:{roomId:id}})),b);
  });
  assert.equal(await input(p).inputValue(),remoteB);
  assert.equal(await p.evaluate(()=>state.drafts[state.roomId].replyTo?.messageId),replyId);
  await back(p);await waitPreview(p,b,remoteB);
  console.log('PASS 220.2: text and reply are visible before delayed GET; fresh server draft can replace clean state despite reply metadata refresh');

  const freshA='Новый текст, пока загружается старый черновик';
  await delayedGet(a,async()=>{
    assert.equal(await input(p).inputValue(),textA);
    await save(p,freshA);
  });
  assert.equal(await input(p).inputValue(),freshA);
  await back(p);await waitPreview(p,a,freshA);
  console.log('PASS 220.2: local edit wins over a delayed GET and remains visible in the list');

  // Fast leave and immediate re-open while the old write is still blocked.
  // The next edit AND delete must remain local-authoritative until confirmed.
  let releasePut,markPut;const putGate=new Promise(r=>{releasePut=r;}),firstPut=new Promise(r=>{markPut=r;});
  let writes=0;const methods=[];
  const hold=async route=>{
    const method=route.request().method();methods.push(method);
    if(method==='PUT'&&++writes===1){markPut();await putGate;}
    await route.continue();
  };
  await p.route('**/rooms/'+a+'/draft',hold);
  const pending='Быстрый выход, запись ещё выполняется';
  try{
    await open(p,a);await input(p).fill(pending);await back(p);
    await Promise.race([firstPut,new Promise((_,reject)=>setTimeout(()=>reject(Error('pending write not flushed')),8000))]);
    await waitPreview(p,a,pending);
    assert.equal(await p.evaluate(id=>state.drafts[id].saveTimer===null,a),true);
    await open(p,a);assert.equal(await input(p).inputValue(),pending);
    await input(p).fill('Ещё более новый текст');await p.evaluate(()=>{window.__secondDraft2202=saveDraftNow(state.roomId);});
    await input(p).fill('');await p.evaluate(()=>{window.__clearDraft2202=saveDraftNow(state.roomId);});
    await back(p);await p.waitForFunction(id=>!document.querySelector('[data-room-id="'+id+'"] .draft-label'),a);
    assert.deepEqual(methods,['PUT'],'new PUT/DELETE must not overtake blocked PUT');
    await open(p,a);assert.equal(await input(p).inputValue(),'');
    releasePut();
    assert.equal(await p.evaluate(()=>window.__clearDraft2202),true);
    assert.deepEqual(methods,['PUT','DELETE'],'superseded intermediate PUT is omitted');
    assert.deepEqual(await read(p,a),{text:'',reply:null});
    await back(p);
  }finally{releasePut();await p.unroute('**/rooms/'+a+'/draft',hold);}
  console.log('PASS 220.2: fast exit flush, immediate re-open with pending save, ordered PUT/DELETE and no draft resurrection');

  // A failed encrypted write remains in memory, is visible on re-entry and
  // can be retried by the existing writer on the next open.
  await open(p,c);
  const offlineText='Приватный черновик, запись с первой попытки не удалась';
  let failed=false;
  const failOnce=async route=>{
    if(!failed&&route.request().method()==='PUT'){failed=true;return route.fulfill({status:503,contentType:'application/json',body:'{"ok":false}'});}
    await route.continue();
  };
  await p.route('**/rooms/'+c+'/draft',failOnce);
  try{
    await input(p).fill(offlineText);
    assert.equal(await p.evaluate(()=>saveDraftNow(state.roomId)),false);
    await back(p);await waitPreview(p,c,offlineText);
    await open(p,c);assert.equal(await input(p).inputValue(),offlineText);
    await p.waitForFunction(id=>{const d=state.drafts[id];return d&&d.savedRevision===d.editRevision&&!d.writeTail;},c);
    assert.deepEqual(await read(p,c),{text:offlineText,reply:null});await back(p);
  }finally{await p.unroute('**/rooms/'+c+'/draft',failOnce);}
  await reload(p);await waitPreview(p,b,remoteB);await waitPreview(p,c,offlineText);
  assert.equal(await row(p,a).locator('.draft-label').count(),0);
  await open(p,c);assert.equal(await input(p).inputValue(),offlineText);
  await back(p);await open(p,b);
  assert.equal(await input(p).inputValue(),remoteB);assert.equal(await p.locator('#replyComposerBar').isVisible(),true);
  await p.locator('#sendBtn').click();
  await p.waitForFunction(({id,text})=>state.roomId===id&&Array.from(document.querySelectorAll('#messages .msg')).some(node=>node.textContent.includes(text))&&document.getElementById('msgInput')?.value===''&&state.drafts[id].savedRevision===state.drafts[id].editRevision,{id:b,text:remoteB});
  await back(p);assert.equal(await row(p,b).locator('.draft-label').count(),0);assert.deepEqual(await read(p,b),{text:'',reply:null});
  assert.deepEqual(errors,[]);
  console.log('PASS 220.2: failed save retry, full restart, isolation of three room types and sending a restored reply clears preview/server');
}).catch(e=>{console.error(e);process.exitCode=1;});
