'use strict';
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {run}=require('./browser-harness174.cjs');
const token=()=>randomBytes(32).toString('base64url');
run(async({newClient,origin,errors,temp,root})=>{
 const android=root+'/android-location';
 execFileSync('java',['-m','jdk.compiler/com.sun.tools.javac.Main','-d',temp,android+'/CheckCipher.java',
   android+'/app/src/main/java/ru/fpchat/location/PointCipher.java']);
 const sender=await newClient(page=>page.addInitScript(()=>{
   Object.defineProperty(navigator,'userAgent',{value:'Android'});
 })),receiver=await newClient();
 await sender.setViewportSize({width:360,height:720});
 await sender.context().grantPermissions(['geolocation'],{origin});
 await sender.context().setGeolocation({latitude:55.03,longitude:82.92,accuracy:10});
 const {a,b}=await require('./location-pair194.cjs')(sender,receiver);
 await sender.evaluate(()=>window.FPLocation194.create(state.roomId));
 const dialog=sender.getByRole('dialog',{name:'Геолокация'});
 await dialog.getByRole('radio',{name:'Транслировать геопозицию'}).check();
 await dialog.getByRole('button',{name:'Начать трансляцию'}).click();
 const live=receiver.locator('#messages .msg[data-message-type="live_location"]');
 const mine=sender.locator('#messages .msg[data-message-type="live_location"]');
 await live.getByText('55.03000, 82.92000',{exact:true}).waitFor();
 const id=Number(await live.getAttribute('data-message-id'));
 const path=origin+'/api/rooms/'+a.roomId+'/messages/'+id+'/location';
 const get=async()=> (await (await fetch(path+'?deviceId='+encodeURIComponent(b.deviceId))).json()).location;
 const call=async(op,token,body={},expected=200)=>{
   const res=await fetch(origin+'/api/location/android',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op,token,...body})});
   const data=await res.json();
   assert.equal(res.status,expected,op+' '+data.code);
   for(const field of ['deviceId','point','pointKey','writer','token','room','key'])assert(!(field in data));
   return data;
 };
 async function prepare(){
   await mine.getByRole('button',{name:'В фоне'}).click();
   const link=sender.getByRole('link',{name:'Открыть FPChat GPS'});
   await link.waitFor({timeout:7000});
   const intent=await link.getAttribute('href');
   const match=intent.match(/^intent:\/\/share\/#Intent;scheme=fpchatgps;package=ru.fpchat.location;S.ticket=([-_a-zA-Z0-9]{43});S.key=([-_a-zA-Z0-9]{43});end$/);
   assert(match,'handoff must target the FPChat GPS package');
   return {ticket:match[1],key:match[2]};
 }
 assert.equal(await live.getByRole('button',{name:'В фоне'}).count(),0);
 const old=await prepare();
 await sender.getByRole('dialog',{name:'Фоновая трансляция'}).getByRole('button',{name:'Закрыть'}).click();
 const {ticket,key}=await prepare();
 await call('preview',old.ticket,{},403);
 const preview=await call('preview',ticket);
 assert.equal(preview.author,await sender.evaluate(()=>state.nick));assert.equal(preview.audience,await receiver.evaluate(()=>state.nick));
 assert.equal(await sender.evaluate(()=>FPLocation194.hasActiveTransfer()),true);
 const writer=token();
 const claimed=await call('claim',ticket,{writer});
 assert.equal((await call('claim',ticket,{writer})).revision,claimed.revision);
 await call('claim',ticket,{writer:token()},403);
 await call('preview',ticket,{},403);
 await call('status',ticket,{},403);
 await call('extend',writer,{},400);
 await sender.waitForFunction(()=>!FPLocation194.hasActiveTransfer());
 await mine.getByText(/FPChat GPS/).waitFor();
 assert.equal(await mine.getByRole('button',{name:'Продлить'}).count(),0);
 assert.equal((await fetch(path,{method:'PATCH',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({deviceId:a.deviceId,op:'update',revision:claimed.revision,point:(await get()).point})})).status,409);
 await sender.close();
 const [iv,ciphertext]=execFileSync('java',['-cp',temp,'ru.fpchat.location.CheckCipher'],{input:key+'\n',encoding:'utf8'}).trim().split(' ');
 const point={iv,ciphertext};
 const accepted=await call('update',writer,{revision:claimed.revision,point});
 assert(accepted.accepted);
 assert.equal((await call('update',writer,{revision:claimed.revision,point})).accepted,false);
 assert.equal((await call('status',writer)).revision,accepted.revision);
 await live.getByText('55.12345, 82.98765',{exact:true}).waitFor({timeout:10000});
 const d=await get(),encoded=JSON.stringify(d);
 assert.deepEqual(d.point,point);assert(d.pointKey);
 for(const secret of [key,ticket,writer,'55.12345','latitude','longitude','androidControl'])assert(!encoded.includes(secret));
 const feed=(await (await fetch(origin+'/api/rooms/'+a.roomId+'/locations?deviceId='+b.deviceId)).json()).items;
 assert.deepEqual(feed[0].pointKey,d.pointKey);
 await call('stop',writer);
 await live.getByText('Трансляция завершена',{exact:true}).waitFor({timeout:10000});
 await call('update',writer,{revision:accepted.revision,point},403);
 assert.equal((await get()).status,'stopped');
 assert.deepEqual(errors,[]);
 console.log('PASS Android handoff, single writer, JVM AES-GCM to browser with sender closed, expiry of credentials on stop');
}).catch(error=>{console.error(error);process.exitCode=1;});
