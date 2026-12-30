'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const row=(p,id)=>p.locator('[data-room-id="'+id+'"]');
const draft=(p,id)=>row(p,id).locator('.draft-label');
async function create(p){
  return p.evaluate(async()=>{
    const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID();
    const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const res=await fetch('/api/rooms',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,mode206:'private-sync',...recovery})});
    const data=await res.json();if(!res.ok)throw Error(JSON.stringify(data));
    STORAGE.set(STORAGE.roomState(data.publicId),{secret,deviceId,mode206:'private-sync'});upsertChat(data.publicId,{mode206:'private-sync'});return {id:data.publicId,invite:data.inviteLink};
  });
}
const open=async(p,id)=>{await p.evaluate(room=>openChat(room),id);await p.waitForSelector('#msgInput');};
const back=async p=>{await p.evaluate(()=>showChatsList());await p.waitForFunction(()=>!state.roomId&&state.view==='chats');};
const save=async(p,text)=>{await p.locator('#msgInput').fill(text);await p.evaluate(()=>saveDraftNow(state.roomId));};
const wire=(p,id,include=true)=>p.evaluate(async({id,include})=>{
  const st=STORAGE.get(STORAGE.roomState(id));
  const response=await fetch('/api/rooms/'+id+'/messages?deviceId='+encodeURIComponent(st.deviceId)+'&limit=1'+(include?'&draft220=1':''));
  return {status:response.status,data:await response.json()};
},{id,include});
run(async({newClient,origin,errors})=>{
  const page=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const peer=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const [a,b,c]=await Promise.all([create(page),create(page),create(page)]);
  await open(page,a.id);await save(page,'220.1 черновик после перезапуска');
  await open(page,b.id);await page.locator('#msgInput').fill('сообщение для ответа');
  await page.locator('#sendBtn').click();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('#messages .msg[data-message-id]')).some(el=>el.textContent.includes('сообщение для ответа')&&Number(el.dataset.messageId)>0));
  await page.evaluate(()=>{
    const el=Array.from(document.querySelectorAll('#messages .msg[data-message-id]')).find(el=>el.textContent.includes('сообщение для ответа')&&Number(el.dataset.messageId)>0);
    const room=state.roomId;setSelectedReply(room,getMessageReplyMeta(Number(el.dataset.messageId)));return saveDraftNow(room);
  });
  await back(page);
  const aWire=await wire(page,a.id),bWire=await wire(page,b.id),cWire=await wire(page,c.id),ordinary=await wire(page,a.id,false);
  assert.equal(aWire.status,200);assert(aWire.data.draft220?.ciphertext&&aWire.data.draft220?.iv);
  assert(!JSON.stringify(aWire.data.draft220).includes('черновик после перезапуска'));
  assert(bWire.data.draft220?.reply_to_message_id);assert.equal(bWire.data.draft220.ciphertext,null);assert.equal(cWire.data.draft220,null);
  assert(!Object.prototype.hasOwnProperty.call(ordinary.data,'draft220'));
  // Another member with their own identity cannot receive the sender's draft.
  await peer.evaluate(async({id,invite})=>{
    const deviceId=getOrCreateDeviceId(),res=await fetch('/api/invites/'+invite.split('/i/')[1]+'/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId,displayName:state.nick})});
    const data=await res.json();if(!res.ok)throw Error(JSON.stringify(data));
    STORAGE.set(STORAGE.roomState(id),{secret:data.roomSecret,deviceId,mode206:'private-sync'});upsertChat(id,{mode206:'private-sync'});
  },a);
  assert.equal((await wire(peer,a.id)).data.draft220,null);
  const forbidden=await peer.evaluate(async id=>(await fetch('/api/rooms/'+id+'/messages?deviceId='+crypto.randomUUID()+'&draft220=1')).status,a.id);
  assert.equal(forbidden,403);
  console.log('PASS 220.1: opt-in encrypted participant drafts, reply-only/empty states, nonmember denied');

  // Real new document. Neither room nor its draft endpoint is opened.
  const roomDraftRequests=[],summaryRequests=[];
  page.on('request',r=>{const u=new URL(r.url());if(/\/draft$/.test(u.pathname)&&r.method()==='GET')roomDraftRequests.push(u.pathname);if(u.searchParams.get('draft220')==='1')summaryRequests.push(u.pathname);});
  await page.reload();await page.waitForFunction(()=>window.FPChatList174&&!document.getElementById('bootHold152')&&state.roomId===null);
  await draft(page,a.id).waitFor();await draft(page,b.id).waitFor();
  assert.equal(await row(page,a.id).locator('.draft-text').textContent(),'220.1 черновик после перезапуска');
  assert.equal(await draft(page,c.id).count(),0);assert.equal(await page.locator('#msgInput').count(),0);
  assert(summaryRequests.some(url=>url.includes(a.id)));assert(summaryRequests.some(url=>url.includes(b.id)));assert.deepEqual(roomDraftRequests,[]);
  const stored=await page.evaluate(()=>JSON.stringify(Object.assign({},localStorage)));assert(!stored.includes('220.1 черновик после перезапуска'));
  console.log('PASS 220.1: after real reload both previews appear without opening chat or draft GET, no plaintext local storage');

  // Capture old list data before opening the room. New user input and later
  // clearing must win even when the first response finishes after returning.
  let release,started;const gate=new Promise(r=>{release=r;}),seen=new Promise(r=>{started=r;});
  let captured=false;
  const routeHandler=async route=>{
    const u=new URL(route.request().url());
    if(captured||!u.pathname.includes(a.id)||u.searchParams.get('draft220')!=='1')return route.continue();
    captured=true;const result=await route.fetch();started();await gate;await route.fulfill({response:result});
  };
  await page.route('**/messages?*',routeHandler);
  await page.reload();
  try{
    await Promise.race([seen,new Promise((_,reject)=>setTimeout(()=>reject(Error('no delayed summary')),12000))]);
    await open(page,a.id);assert.equal(await page.locator('#msgInput').inputValue(),'220.1 черновик после перезапуска');
    await save(page,'новый черновик выигрывает');await back(page);
    assert.equal(await row(page,a.id).locator('.draft-text').textContent(),'новый черновик выигрывает');
    await open(page,a.id);await save(page,'');await back(page);
    release();await page.waitForTimeout(500);await page.evaluate(()=>FPChatList174.idle());
    assert.equal(await draft(page,a.id).count(),0);assert.equal((await wire(page,a.id)).data.draft220,null);
  }finally{release();await page.unroute('**/messages?*',routeHandler);}
  await page.reload();await page.waitForFunction(()=>window.FPChatList174&&!document.getElementById('bootHold152')&&state.roomId===null);await draft(page,b.id).waitFor();
  assert.equal(await draft(page,a.id).count(),0);assert.equal(await draft(page,c.id).count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS 220.1: late startup response cannot resurrect cleared draft; other rooms remain isolated');
}).catch(e=>{console.error(e);process.exitCode=1;});
