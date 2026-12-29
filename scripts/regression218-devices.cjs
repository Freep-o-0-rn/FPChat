'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),express=require('express'),vm=require('node:vm');
const {MessageChannel}=require('node:worker_threads');
const {createDb}=require('../src/db'),{installAccounts}=require('../src/accounts200');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-218-'));
process.env.FPCHAT_AUDIT_KEY_FILE=path.join(tmp,'audit.key');
const day=86400000,password='test secure password 218',token=()=>crypto.randomBytes(32).toString('base64url'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),packed=()=>token().slice(0,16)+'.'+token();
async function serverTest(){
 const db=createDb(path.join(tmp,'db.sqlite'));require('../src/notification-service181').ensureNotificationSchema181(db);require('../src/system-events-server').ensureSystemEventsSchema(db);
 const app=express(),sockets=new Map();app.use(express.json());const accounts=installAccounts({app,db,origin:'https://fpchat.ru',sockets});
 const now=Date.now(),salt=token(),verifier=crypto.scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024}).toString('base64url');
 const owner=()=>{const id=crypto.randomUUID(),principal=crypto.randomUUID();db.prepare('INSERT INTO accounts200 VALUES(?,?,?,?,?,?,?,?,1,?)').run(id,principal,token(),salt,verifier,hash(token()),packed(),packed(),now-100*day);return {id,principal};};
 const a=owner(),b=owner();
 function device(a,created,active){
  const id=crypto.randomUUID(),raw=token();db.prepare('INSERT INTO sessions200 VALUES(?,?,?,?,?,?,?)').run(id,hash(raw),a.id,'Device',created,active,now+100*day);
  db.prepare('INSERT INTO session_meta218(session,active,rotation) VALUES(?,?,?)').run(id,active,created);return {id,cookie:'fp200_session='+raw};
 }
 const old=device(a,now-40*day,now-1000),fresh=device(a,now-1000,now-1000),idle=device(a,now-50*day,now-10*day),other=device(b,now-40*day,now);
 const server=await new Promise(ok=>{const s=app.listen(0,'127.0.0.1',()=>ok(s));});const base='http://127.0.0.1:'+server.address().port;
 async function req(route,body={},d=old){
  const r=await fetch(base+'/api/accounts200/'+route,{method:'POST',headers:{origin:base,cookie:d.cookie,'content-type':'application/json','user-agent':'Mozilla/5.0 (iPhone) AppleWebKit Safari/605.1'},body:JSON.stringify(body)});
  return {status:r.status,body:await r.json(),cookies:r.headers.getSetCookie()};
 }
 const ok=async(...args)=>{const r=await req(...args);assert.equal(r.status,200,JSON.stringify(r.body));return r;};
 const deny=async(code,...args)=>{const r=await req(...args);assert.equal(r.body.code,code,JSON.stringify(r.body));assert(r.status>=400);};
 try{
  const me=(await ok('me',{device218:{mode:'pwa',build:'218'}})).body;
  assert.equal(me.idleDays218,90);assert.equal(me.devices.find(d=>d.id===old.id).kind,'phone');assert.equal(me.devices.find(d=>d.id===old.id).mode,'pwa');
  assert.equal(me.devices.find(d=>d.id===old.id).country,null);
  await ok('devices218/rename',{session:fresh.id,name:'Никита'});
  assert.equal((await ok('me',{},fresh)).body.devices.find(d=>d.id===fresh.id).label,'Никита');
  await deny('NO_SESSION','devices218/rename',{session:other.id,name:'Чужой'});
  await deny('DEVICE_NAME','devices218/rename',{session:old.id,name:' '});
  await deny('DEVICE_TRUST_REQUIRED','revoke',{session:old.id,password},fresh);
  await deny('DEVICE_TRUST_REQUIRED','revoke-others',{password},fresh);
  await deny('STEP_UP','revoke',{session:old.id,approval:token()},fresh);
  await deny('DEVICE_TRUST_REQUIRED','devices218/policy',{days:7,password,confirmExpired:true},fresh);
  await deny('DEVICE_TRUST_REQUIRED','password/start',{password},fresh);
  const keyOld=token(),keyNew=token();db.prepare('INSERT INTO credentials200 VALUES(?,?,?,?,?,?)').run(keyOld,a.id,crypto.randomBytes(48),0,now-2*day,'Old key');
  db.prepare('INSERT INTO credentials200 VALUES(?,?,?,?,?,?)').run(keyNew,a.id,crypto.randomBytes(48),0,now,'New key');
  const web=(await ok('passkey/options',{action:'devices218-trusted',binding:old.id},fresh)).body;
  assert.deepEqual(web.options.allowCredentials.map(x=>x.id),[keyOld]);
  await deny('PASSWORD_LENGTH','revoke',{session:fresh.id});
  await deny('CREDENTIALS','devices218/policy',{days:7,password:'wrong password',confirmExpired:true});
  await deny('DEVICE_POLICY_CONFIRM','devices218/policy',{days:7,password});
  const ws={session200:idle.id,terminate(){this.closed=true;}};sockets.set(a.principal,new Set([ws]));
  await ok('devices218/policy',{days:7,password,confirmExpired:true});assert(ws.closed);
  await deny('SESSION_REQUIRED','me',{},idle);
  const before=db.prepare('SELECT active FROM session_meta218 WHERE session=?').get(old.id).active;
  await ok('me');assert.equal(db.prepare('SELECT active FROM session_meta218 WHERE session=?').get(old.id).active,before);
  const rotated=await ok('activity218',{session:old.id});const renewed={...old,cookie:rotated.cookies.find(x=>x.startsWith('fp200_session=')).split(';')[0]};
  assert.notEqual(renewed.cookie,old.cookie);await ok('me',{},old);await ok('me',{},renewed);
  await deny('SESSION_REQUIRED','activity218',{session:fresh.id},renewed);
  db.prepare('UPDATE session_meta218 SET previous_until=0 WHERE session=?').run(old.id);await deny('SESSION_REQUIRED','me',{},old);
  await ok('devices218/policy',{days:180,password},renewed);
  db.prepare('UPDATE session_meta218 SET active=? WHERE session=?').run(now-179*day,fresh.id);
  await ok('me',{},fresh);db.prepare('UPDATE session_meta218 SET active=? WHERE session=?').run(now-181*day,fresh.id);
  await deny('SESSION_REQUIRED','me',{},fresh);
  await ok('me',{},other);
  console.log('PASS 218 device metadata, scope, rename, idle policies, no polling activity, protected revocation, trusted key eligibility, rotation grace and expiry');
 }finally{await new Promise(ok=>server.close(ok));db.close();}
}
async function swTest(){
 const listeners={};let windows=[],opened=[];
 const ctx={self:{location:{origin:'https://fpchat.ru'},addEventListener:(type,fn)=>listeners[type]=fn},clients:{matchAll:async()=>windows,openWindow:async url=>opened.push(url)},URL,URLSearchParams,Number,MessageChannel,setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/sw.js'),'utf8'),ctx);
 const roomId='ABCDEF1234567890',recipient218='user-device';
 const fire=async(data)=>{let pending;listeners.notificationclick({notification:{data,close(){}},waitUntil:p=>pending=p});await pending;};
 const calls=[];const client=(url,accept=true,fail=false)=>({url,focus:async()=>{if(fail)throw Error('focus');calls.push(url);},postMessage:(data,ports)=>{calls.push(data.type);ports[0].postMessage({accepted:accept});ports[0].close();}});
 windows=[client('https://fpchat.ru/account?mode=devices'),client('https://fpchat.ru/',true)];
 await fire({roomId,messageId:9,recipient218});assert.deepEqual(calls,['https://fpchat.ru/','open-chat']);assert.equal(opened.length,0);
 windows=[client('https://fpchat.ru/',false),client('https://fpchat.ru/chat/'+roomId,true,true)];
 await fire({roomId,messageId:9,recipient218});assert.equal(opened.length,1);const url=new URL(opened[0]);assert.equal(url.searchParams.get('messageId'),'9');assert.equal(new URLSearchParams(url.hash.slice(1)).get('fpPushRecipient'),recipient218);
 windows=[client('https://fpchat.ru/account?mode=unlock')];await fire({target:'system',systemEventId:42,recipient218});assert.equal(opened.length,1);assert.equal(calls.at(-1),'open-system');
 windows=[];await fire({target:'system',systemEventId:42,url:'https://other.invalid/'});assert.equal(new URL(opened.at(-1)).origin,'https://fpchat.ru');assert.equal(new URL(opened.at(-1)).searchParams.get('systemEvent'),'42');
 console.log('PASS 218 SW acknowledgement, skip account tools, rejected/failing client fallback, locked target and same-origin cold link');
}
(async()=>{try{await serverTest();await swTest();}finally{fs.rmSync(tmp,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
