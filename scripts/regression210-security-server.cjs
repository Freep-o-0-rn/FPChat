'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),express=require('express');
const {createDb}=require('../src/db'),{installAccounts}=require('../src/accounts200');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-210-'));
process.env.FPCHAT_AUDIT_KEY_FILE=path.join(tmp,'audit.key');
const password='test password 210',next='new password 210',pin='5742';
const token=()=>crypto.randomBytes(32).toString('base64url');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const packed=()=>token().slice(0,16)+'.'+token();
async function main(){
 const db=createDb(path.join(tmp,'db.sqlite'));
 require('../src/notification-service181').ensureNotificationSchema181(db);
 require('../src/system-events-server').ensureSystemEventsSchema(db);
 // Start with the exact legacy credential columns, no label.
 db.exec(`CREATE TABLE accounts200(id TEXT PRIMARY KEY, principal TEXT NOT NULL UNIQUE, login TEXT NOT NULL UNIQUE,
 salt TEXT NOT NULL, verifier TEXT NOT NULL, recovery TEXT NOT NULL, wrapped TEXT NOT NULL,vault TEXT NOT NULL,version INTEGER NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE credentials200(id TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts200(id),public_key BLOB NOT NULL,counter INTEGER NOT NULL,created INTEGER NOT NULL);`);
 function owner(login){
  const id=crypto.randomUUID(),principal=crypto.randomUUID(),salt=token(),ts=Date.now();
  const verifier=crypto.scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024}).toString('base64url');
  db.prepare('INSERT INTO accounts200 VALUES(?,?,?,?,?,?,?,?,1,?)').run(id,principal,login,salt,verifier,hash(token()),packed(),packed(),ts);
  return {id,principal,login};
 }
 const a=owner('owner210'),b=owner('other210'),c=owner('plain210');
 const key1=token(),key2=token(),keyOther=token(),publicKey=crypto.randomBytes(48);
 for(const [id,account,at] of [[key1,a,1],[key2,a,2],[keyOther,b,3]])db.prepare('INSERT INTO credentials200 VALUES(?,?,?,?,?)').run(id,account.id,publicKey,7,at);
 const app=express(),sockets=new Map();app.use(express.json());installAccounts({app,db,origin:'https://fpchat.ru',sockets});
 function session(a){
  const sid=crypto.randomUUID(),raw=token(),ts=Date.now();
  db.prepare('INSERT INTO sessions200 VALUES(?,?,?,?,?,?,?)').run(sid,hash(raw),a.id,'fixture',ts,ts,ts+3600000);
  return {sid,cookie:'fp200_session='+raw};
 }
 const first=session(a),second=session(a),other=session(b),plain=session(c);
 // Distinguish the earlier trusted session from the newly created second session.
 db.prepare('UPDATE sessions200 SET created=created-86400000 WHERE id=?').run(first.sid);
 const server=await new Promise(ok=>{const s=app.listen(0,'127.0.0.1',()=>ok(s));});
 const base='http://127.0.0.1:'+server.address().port;
 async function request(route,body={},s=first){
  const r=await fetch(base+'/api/accounts200/'+route,{method:'POST',headers:{origin:base,cookie:s.cookie,'content-type':'application/json'},body:JSON.stringify(body)});
  return {status:r.status,body:await r.json()};
 }
 const ok=async(...args)=>{const r=await request(...args);assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
 const deny=async(code,...args)=>{const r=await request(...args);assert(r.status>=400,JSON.stringify(r.body));assert.equal(r.body.code,code,JSON.stringify(r.body));};
 try{
  const firstMe=await ok('me');assert.deepEqual(firstMe.passkeys.map(k=>k.name),['Пользователь 1','Пользователь 2']);
  assert.deepEqual(db.prepare('SELECT public_key,counter FROM credentials200 WHERE id=?').get(key1),{public_key:publicKey,counter:7});
  await ok('passkey/rename',{id:key1,name:'Никита'});
  assert.equal((await ok('me',{},second)).passkeys[0].name,'Никита');
  await deny('KEY_NAME','passkey/rename',{id:key1,name:'   '});
  await deny('PASSKEY','passkey/rename',{id:keyOther,name:'Чужой'});
  assert.equal((await ok('me',{},other)).passkeys[0].name,'Пользователь 1');
  console.log('PASS 210 additive credential migration, stable public keys and counters, shared names, empty/foreign names rejected');
  await deny('CREDENTIALS','security204/prepare-pin',{password:'incorrect password'});
  const {setupProof}=await ok('security204/prepare-pin',{password});
  await deny('STEP_UP','security204/config',{setupProof,nextPin:pin,appLock:true},second);
  await deny('STEP_UP','security204/config',{setupProof,nextPin:pin,reset:true,appLock:true});
  await ok('security204/config',{setupProof,nextPin:pin,appLock:true,biometric:true});
  await deny('STEP_UP','security204/config',{setupProof,nextPin:pin,reset:true});

  await ok('security204/config',{password,nextPin:pin,appLock:true,biometric:true},second);
  await ok('security204/config',{pin,appLock:false,timeout:0});
  assert.deepEqual((await ok('me')).security204,{hasPin:true,pinLocked:false,biometric:true,appLock:false,timeout:0});
  await ok('security204/config',{pin,appLock:true});
  await ok('passkey/remove',{id:key1,password});
  assert.equal((await ok('me')).security204.biometric,true);
  await ok('passkey/remove',{id:key2,password});
  for(const s of [first,second]){
   const me=await ok('me',{},s);assert.equal(me.passkeys.length,0);assert.equal(me.security204.biometric,false);assert.equal(me.security204.hasPin,true);
  }
  await ok('security204/unlock',{pin});
  console.log('PASS 210 PIN remains for QR when protection is disabled; removing last key disables biometric on all sessions, PIN stays usable');
  // Give the rate limiter a fresh window, without sleeping.
  const realNow=Date.now;let offset=0;Date.now=()=>realNow()+offset;
  try{
   offset+=61000;
   await deny('PASSWORD_STEP','password',{password,next});
   await deny('CREDENTIALS','password/start',{password:'incorrect password'});
   const started=await ok('password/start',{password});
   assert.equal(started.security204.hasPin,true);
   await deny('PASSWORD_STEP','password',{flow:started.flow,next});
   await deny('PASSWORD_STEP','password/confirm',{flow:started.flow,pin},second);
   await deny('STEP_UP','password/confirm',{flow:started.flow,approval:token()});
   await deny('PIN_INVALID','password/confirm',{flow:started.flow,pin:'9876'});
   await ok('password/confirm',{flow:started.flow,pin});
   await deny('PASSWORD_STEP','password',{flow:started.flow,next},other);
   await ok('password/cancel',{flow:started.flow});
   await deny('PASSWORD_STEP','password',{flow:started.flow,next});
   const expired=await ok('password/start',{password});
   await ok('password/confirm',{flow:expired.flow,pin});
   offset+=301000;
   await deny('PASSWORD_STEP','password',{flow:expired.flow,next});
   const changed=await ok('password/start',{password});
   await ok('password/confirm',{flow:changed.flow,pin});
   await ok('security204/config',{pin,timeout:60});
   await deny('PASSWORD_STEP','password',{flow:changed.flow,next});
   const final=await ok('password/start',{password});
   await ok('password/confirm',{flow:final.flow,pin});
   const before=db.prepare('SELECT vault,wrapped,recovery FROM accounts200 WHERE id=?').get(a.id);
   await deny('PASSWORD_LENGTH','password',{flow:final.flow,next:'short'});
   await ok('password',{flow:final.flow,next});
   await deny('PASSWORD_STEP','password',{flow:final.flow,next:'another password'});
   assert.deepEqual(db.prepare('SELECT vault,wrapped,recovery FROM accounts200 WHERE id=?').get(a.id),before);
   assert.equal((await ok('me')).account,a.id);
   await deny('SESSION_REQUIRED','me',{},second);
   await deny('CREDENTIALS','password/start',{password});
   await ok('password/start',{password:next});
   const noFactor=await ok('password/start',{password},plain);
   assert.equal(noFactor.security204.hasPin,false);
   await ok('password',{flow:noFactor.flow,next},plain);
   console.log('PASS 210 password flow rejects bypass, wrong/forged proof, cross-session use, replay, cancellation, expiry and changed config; preserves vault, revokes only other sessions; no-factor flow works');
  }finally{Date.now=realNow;}
 }finally{await new Promise(ok=>server.close(ok));db.close();fs.rmSync(tmp,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
