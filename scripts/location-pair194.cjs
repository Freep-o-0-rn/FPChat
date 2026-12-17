'use strict';
const assert=require('node:assert/strict');
module.exports=async function connectLocationClients(sender,receiver){
 const a=await sender.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret='location194-'+crypto.randomUUID();
   const recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Sender194',roomSecret:secret,...recovery})});
   if(!r.ok)throw Error('room create '+r.status);
   const d=await r.json();
   STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink,inviteExpiresAt:d.inviteExpiresAt});
   upsertChat(d.publicId,{});return {roomId:d.publicId,deviceId,inviteLink:d.inviteLink};
 });
 const b=await receiver.evaluate(async invite=>{
   const code=String(invite).split('/i/')[1]?.split(/[?#]/)[0]||'';
   const deviceId=getOrCreateDeviceId();
   const r=await fetch('/api/invites/'+encodeURIComponent(code)+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'Receiver194'})});
   if(!r.ok)throw Error('invite join '+r.status);
   const d=await r.json();STORAGE.set(STORAGE.roomState(d.publicId),{secret:d.roomSecret,deviceId});upsertChat(d.publicId,{});
   return {roomId:d.publicId,deviceId};
 },a.inviteLink);
 assert.equal(a.roomId,b.roomId);
 for(const page of [sender,receiver]){
   await page.evaluate(async room=>{showChatsList();await openChat(room);},a.roomId);
   await page.waitForFunction(room=>state.roomId===room&&state.ws?.readyState===WebSocket.OPEN&&document.querySelector('#sendForm')&&window.FPLocation194,a.roomId);
 }
 return {a,b};
};
