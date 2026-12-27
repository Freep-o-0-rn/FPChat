'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const express=require('express');
const {createDb}=require('../src/db');
const {installAccounts}=require('../src/accounts200');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-204-'));
process.env.FPCHAT_AUDIT_KEY_FILE=path.join(tmp,'audit.key');
const token=()=>crypto.randomBytes(32).toString('base64url');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const encrypted=()=>token().slice(0,16)+'.'+token();
const password='fixture 204 '+token();
async function main(){
  const db=createDb(path.join(tmp,'db.sqlite'));
  require('../src/notification-service181').ensureNotificationSchema181(db);
  require('../src/system-events-server').ensureSystemEventsSchema(db);
  const app=express(),sockets=new Map();app.use(express.json());
  installAccounts({app,db,origin:'https://fpchat.ru',sockets});
  function account(login){
    const id=crypto.randomUUID(),principal=crypto.randomUUID(),salt=token(),sid=crypto.randomUUID(),raw=token(),ts=Date.now();
    const verifier=crypto.scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024}).toString('base64url');
    db.prepare('INSERT INTO accounts200 VALUES(?,?,?,?,?,?,?,?,1,?)').run(id,principal,login,salt,verifier,hash(token()),encrypted(),encrypted(),ts);
    db.prepare('INSERT INTO sessions200 VALUES(?,?,?,?,?,?,?)').run(sid,hash(raw),id,'fixture',ts,ts,ts+3600000);
    return {id,principal,sid,cookie:'fp200_session='+raw};
  }
  const a=account('alex204'),b=account('nikita204');
  const server=await new Promise(ok=>{const s=app.listen(0,'127.0.0.1',()=>ok(s));});
  const base='http://127.0.0.1:'+server.address().port;
  async function req(route,body={},cookie=''){
    const r=await fetch(base+'/api/accounts200/'+route,{method:'POST',headers:{origin:base,cookie,'content-type':'application/json','user-agent':'Mozilla Chrome/120 Windows'},body:JSON.stringify(body)});
    return {status:r.status,body:await r.json(),cookies:r.headers.getSetCookie()};
  }
  const ok=async(...args)=>{const r=await req(...args);assert.equal(r.status,200,JSON.stringify(r.body));return r;};
  const denied=async(code,...args)=>{const r=await req(...args);assert.equal(r.body.code,code,JSON.stringify(r.body));assert(r.status>=400);};
  const claim=(pair)=>req('claim',pair);
  const cut=cs=>cs.split(';')[0];
  try{
    await denied('PIN_WEAK','security204/config',{password,nextPin:'1234'},a.cookie);
    await ok('security204/config',{password,nextPin:'5742'},a.cookie);
    assert.equal((await ok('me',{},a.cookie)).body.security204.hasPin,true);
    assert.notEqual(db.prepare('SELECT verifier FROM session_security204').get().verifier,'5742');
    const p=(await ok('pair')).body;
    assert(p.expires-Date.now()<=60000);
    await denied('WRONG_PAIR','authorize',{id:p.id,password,sealed:encrypted()},a.cookie);
    const inspect=(await ok('pair/inspect',{id:p.id},a.cookie)).body;
    assert.equal(inspect.login,'alex204');assert(inspect.expires-Date.now()<=120000);
    assert.equal(inspect.device.browser,'Chrome');assert.equal(inspect.device.country,null);
    await denied('WRONG_PAIR','pair/inspect',{id:p.id},b.cookie);
    await denied('PIN_INVALID','authorize',{id:p.id,password,sealed:encrypted()},a.cookie);
    await denied('WRONG_PAIR','authorize',{id:p.id,pin:'5742',sealed:encrypted()},b.cookie);
    await denied('STEP_UP','authorize',{id:p.id,approval:token(),sealed:encrypted()},a.cookie);
    assert.equal((await claim(p)).body.status,'scanned');
    await ok('authorize',{id:p.id,pin:'5742',sealed:encrypted()},a.cookie);
    await denied('WRONG_PAIR','authorize',{id:p.id,pin:'5742',sealed:encrypted()},a.cookie);
    await denied('PAIR_EXPIRED','claim',{id:p.id,poll:token()});
    const second=await claim(p);assert.equal(second.status,200);assert.equal(second.body.account,a.id);
    const secondCookie=cut(second.cookies.find(x=>x.startsWith('fp200_session=')));
    await denied('PAIR_EXPIRED','claim',p);
    const rejected=(await ok('pair')).body;
    await ok('pair/inspect',{id:rejected.id},a.cookie);
    await ok('pair/reject',{id:rejected.id},a.cookie);
    await denied('PAIR_REJECTED','claim',rejected);
    const cancelled=(await ok('pair')).body;
    await ok('pair/cancel',cancelled);await denied('PAIR_EXPIRED','claim',cancelled);
    const expired=(await ok('pair')).body;
    const dateNow=Date.now;Date.now=()=>dateNow()+61000;
    try{await denied('PAIR_EXPIRED','pair/inspect',{id:expired.id},a.cookie);}finally{Date.now=dateNow;}
    console.log('PASS QR scan, explicit approve/deny, no password or forged proof, expiry, cancellation and one-time claim');
    const cs=db.prepare('SELECT * FROM session_security204 WHERE session=?').get(a.sid);
    for(let i=0;i<4;i++)await denied('PIN_INVALID','security204/unlock',{pin:'9876'},a.cookie);
    await denied('PIN_LOCKED','security204/unlock',{pin:'9876'},a.cookie);
    await denied('PIN_LOCKED','security204/unlock',{pin:'5742'},a.cookie);
    assert.equal(db.prepare('SELECT failures FROM session_security204 WHERE session=?').get(a.sid).failures,5);
    assert.equal(db.prepare('SELECT verifier FROM session_security204 WHERE session=?').get(a.sid).verifier,cs.verifier);
    await ok('security204/config',{password,reset:true,nextPin:'6391',appLock:true,timeout:30},a.cookie);
    await ok('security204/unlock',{pin:'6391'},a.cookie);
    console.log('PASS PIN failures persisted, locked after five, protected reset and app lock configuration');
    let closed=0;sockets.set(a.principal,new Set([{session200:a.sid,terminate:()=>closed++},{session200:second.body.session,terminate:()=>assert.fail('other device closed')}]));
    const parked=await ok('accounts204/park',{session:a.sid},a.cookie);
    assert.equal(closed,1);
    const parkCookie=cut(parked.cookies.find(x=>x.startsWith('fp200_park204_')));
    await denied('SESSION_REQUIRED','me',{},a.cookie);
    assert.equal((await ok('accounts204/list',{sessions:[a.sid]},parkCookie)).body.sessions.length,1);
    assert.equal((await ok('accounts204/list',{sessions:[a.sid]},b.cookie)).body.sessions.length,0);
    await denied('NO_SESSION','accounts204/resume',{session:a.sid},'');
    await denied('ALREADY_SIGNED_IN','accounts204/resume',{session:a.sid},b.cookie+'; '+parkCookie);
    await ok('logout',{},b.cookie);
    const resumed=await ok('accounts204/resume',{session:a.sid},parkCookie);
    const active=cut(resumed.cookies.find(x=>x.startsWith('fp200_session=')));
    assert.equal((await ok('me',{},active)).body.account,a.id);
    assert.equal((await ok('me',{},active)).body.security204.appLock,true);
    await denied('NO_SESSION','accounts204/resume',{session:a.sid},parkCookie);
    await ok('logout',{},active);
    await denied('SESSION_REQUIRED','me',{},active);
    assert.equal((await ok('me',{},secondCookie)).body.account,a.id);
    console.log('PASS independent session switching, old cookie replay denied, scoped logout and other device preserved');
  }finally{await new Promise(ok=>server.close(ok));db.close();fs.rmSync(tmp,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
