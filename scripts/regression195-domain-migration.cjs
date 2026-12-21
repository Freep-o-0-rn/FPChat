'use strict';
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const express=require('express');
const C=require('../public/domain-migration-contract195');
const E=require('../public/domain-migration-crypto195');
const S=require('../src/domain-migration195');
const B=require('../public/profile-backup-crypto195');
const room='ABCDEFGHIJKLMNOP', device='12345678-1234-4234-9234-123456789abc';
const second='ZYXWVUTSRQPONMLK';
const secret='example-local-secret-not-a-real-key',recoveryCode='R-TEST-CODE';
class Storage {
  constructor(entries=[]){this.data=new Map(entries);}
  get length(){return this.data.size;}
  key(i){return [...this.data.keys()][i]??null;}
  getItem(k){return this.data.get(k)??null;}
  setItem(k,v){this.data.set(k,String(v));}
  removeItem(k){this.data.delete(k);}
}
{
  const before=[['fpchat:device-id',device],['fpchat:room:'+room,'old key'],['fpchat:active-chats','[]'],['fpchat:theme','dark'],['unrelated','untouched']];
  const store=new Storage(before),original=store.setItem.bind(store),initial=C.guestSnapshot(store);
  store.setItem=(k,v)=>{if(k==='fpchat:account200')throw Error('quota');original(k,v);};
  assert.throws(()=>C.installCleanAccount(store,initial,'account','new-identity','Тест',''),/quota/);
  assert.deepEqual(store.data,new Map(before));
  assert.throws(()=>C.installAccountKeepingRooms(store,initial,'account','new-identity','Тест',''),/quota/);
  assert.deepEqual(store.data,new Map(before));
  original('fpchat:contacts200','["new contact"]');
  assert.throws(()=>C.installAccountKeepingRooms(store,initial,'account','new-identity','Тест',''),/LEGACY_CHANGED/);
  assert.throws(()=>C.installCleanAccount(store,initial,'account','new-identity','Тест',''),/LEGACY_CHANGED/);
  assert.equal(store.getItem('fpchat:room:'+room),'old key');
  console.log('PASS clean account rolls back on storage failure and refuses changed guest data');
}
const local=new Storage([
  ['fpchat:device-id',device],['fpchat:room:'+room,JSON.stringify({deviceId:device,secret,recoveryCode})],
  ['fpchat:active-chats',JSON.stringify([{roomId:room,lastMessage:'local preview'}])],
  ['fpchat:chat-request-pending-rooms:v1',JSON.stringify({[second]:{roomId:second,deviceId:device,secret,recoveryCode}})],
  ['fpchat:nick','Demo'],['fpchat:theme','dark'],['fpchat:map-theme','light'],
  ['fpchat:scroll190:'+room+':'+device,JSON.stringify({anchorMessageId:12,atBottom:false})],
  ['fpchat:hidden-messages:'+room+':'+device,'[7]'],
  ['lastSelectedRoomId',room],['fpchat:notification-prompted','1'],
  ['fpchat:pwa-installed','1'],['fpchat:app-build','194'],
  ['fpchat:storage:cache-meta167','{}'],['fpchat:migration:ticket','must-not-copy'],
  ['unrelated','do-not-copy']
]);
const bundle=C.capture(local);
assert.equal(bundle.schema,1);
assert.deepEqual(C.roomPairs(bundle).map(p=>p.roomId).sort(),[room,second].sort());
for(const key of ['fpchat:notification-prompted','fpchat:pwa-installed','fpchat:app-build','fpchat:storage:cache-meta167','fpchat:migration:ticket','unrelated'])assert(!bundle.entries.some(([k])=>k===key),key);
assert.throws(()=>C.validate({schema:2,entries:bundle.entries}));
assert.throws(()=>C.validate({schema:1,entries:[...bundle.entries,bundle.entries[0]]}));
assert.throws(()=>C.validate({schema:1,entries:[...bundle.entries,['unknown','x']]}));
assert.throws(()=>C.validate({schema:1,entries:[['fpchat:nick','x'.repeat(C.MAX_BYTES+1)]]}),/BUNDLE_TOO_LARGE/);
const dest=new Storage();
assert.equal(C.applyImport(dest,bundle),bundle.entries.length);
assert.deepEqual(C.capture(dest),bundle);
assert.equal(C.applyImport(dest,bundle),0);
assert.equal(local.getItem('fpchat:room:'+room),dest.getItem('fpchat:room:'+room));
const conflicting=new Storage([['fpchat:device-id','another-device']]);
assert.throws(()=>C.applyImport(conflicting,bundle),/IDENTITY_CONFLICT/);
assert.equal(conflicting.getItem('fpchat:device-id'),'another-device');
const mixed=new Storage([['fpchat:device-id',device],['fpchat:room:'+room,JSON.stringify({deviceId:device,secret:'different'})]]);
assert.throws(()=>C.applyImport(mixed,bundle),/STATE_CONFLICT/);
const replaced=new Storage([['fpchat:device-id','previous'],['fpchat:room:'+second,'old secret'],
  ['fpchat:profile-setup:v1','old setup'],['unrelated','keep'],['fpchat:migration:flow:v1','in progress']]);
const previous=C.snapshot(replaced);
replaced.setItem('fpchat:nick','changed');
assert.throws(()=>C.replaceProfile(replaced,bundle,previous),/CONCURRENT_STORAGE_CHANGE/);
replaced.removeItem('fpchat:nick');
const set=replaced.setItem.bind(replaced);
let stop=true;
replaced.setItem=(k,v)=>{if(stop&&k==='fpchat:theme'){stop=false;throw Error('quota');}set(k,v);};
assert.throws(()=>C.replaceProfile(replaced,bundle,previous),/quota/);
assert.deepEqual(C.snapshot(replaced),previous);
assert.equal(replaced.getItem(C.JOURNAL),null);
C.replaceProfile(replaced,bundle,previous);
assert.deepEqual(C.capture(replaced),bundle);
assert.equal(replaced.getItem('fpchat:room:'+second),null);
assert.equal(replaced.getItem('fpchat:profile-setup:v1'),null);
assert.equal(replaced.getItem('unrelated'),'keep');
assert.equal(replaced.getItem('fpchat:migration:flow:v1'),'in progress');
console.log('PASS explicit replace, stale snapshot, selective removal and rollback');
const failing=new Storage();
let failOnce=true;
const save=failing.setItem.bind(failing);
failing.setItem=(k,v)=>{if(k==='fpchat:map-theme'&&failOnce){failOnce=false;throw Error('quota');}return save(k,v);};
assert.throws(()=>C.applyImport(failing,bundle),/quota/);
assert.equal(failing.length,0);
const interrupted=new Storage();
const changes=C.planImport(interrupted,bundle);
interrupted.setItem(C.JOURNAL,JSON.stringify({schema:1,changes}));
interrupted.setItem(changes[0].key,changes[0].value);
assert.equal(C.rollback(interrupted),true);
assert.equal(interrupted.length,0);
console.log('PASS storage allowlist, identities, conflicts, exact retry, quota rollback, interrupted journal');
(async()=>{
  let now=Date.parse('2027-02-03T00:00:00Z');
  // The operator helper is exercised only against temporary .env files.
  const fs=require('node:fs'),path=require('node:path');
  const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fpchat-enable-'));
  try{
    const {enable}=require('./enable-migration195.cjs');
    const file=path.join(tmp,'.env');
    const original='\uFEFFAPP_PORT=3040\r\nTEST_VALUE="private # test"\r\nFPCHAT_MIGRATION_ENABLED=0 # keep\r\nFPCHAT_MIGRATION_AUTO="0"';
    fs.writeFileSync(file,original);
    assert(enable(tmp,now,{}));
    const configText=fs.readFileSync(file,'utf8');
    assert(configText.startsWith(original.split('FPCHAT_MIGRATION_ENABLED')[0]));
    assert(configText.includes('FPCHAT_MIGRATION_ENABLED=1 # keep\r\n'));
    const config=S.configuration(require('dotenv').parse(configText));
    assert(config.automatic);
    assert.equal(config.deadline,Date.parse('2027-02-03T17:00:00Z'));
    assert.equal(config.end,Date.parse('2027-02-04T17:00:00Z'));
    assert.equal(config.from,'https://chat.freep0rndeveloper.website');
    assert.equal(config.to,'https://fpchat.ru');
    assert.equal(enable(tmp,now,{}),false);
    const backup=path.join(tmp,'data');
    assert.equal(fs.readdirSync(backup).length,1);
    assert.equal(fs.readFileSync(path.join(backup,fs.readdirSync(backup)[0]),'utf8'),original);
    assert.throws(()=>enable(tmp,config.end,{}));
    assert.throws(()=>enable(tmp,now,{FPCHAT_MIGRATION_ENABLED:'0'}));
    for(const bad of ['FPCHAT_MIGRATION_ID=other',configText+'FPCHAT_MIGRATION_AUTO=1','FPCHAT_MIGRATION_TO=https://example.org']){
      fs.writeFileSync(file,bad);assert.throws(()=>enable(tmp,now,{}));
      assert.equal(fs.readFileSync(file,'utf8'),bad);
    }
    fs.unlinkSync(file);assert(enable(tmp,now,{}));
    assert.equal(enable(tmp,now,{}),false);
    console.log('PASS isolated campaign enable, backup, idempotence, exact dates and conflict protection');
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}

  const guestId=webcrypto.randomUUID(),guest=()=>new Storage([['fpchat:device-id',guestId],['fpchat:nick','Гость-45678'],['fpchat:theme','auto']]);
  const realFetch=global.fetch;
  try{
    let calls=0;
    global.fetch=async(url,request)=>{
      calls++;
      assert.equal(url,'/api/profile/unused-guest');
      assert.deepEqual(JSON.parse(request.body),{deviceId:guestId,guest:'Гость-45678'});
      return {ok:true,json:async()=>({unused:true})};
    };
    for(const [key,value] of [['fpchat:nick','Настоящий профиль'],['fpchat:theme','dark'],['fpchat:profile-setup:v1','{}'],
      ['fpchat:room:'+room,'{}'],['fpchat:scroll190:'+room,'{}'],['fpchat:active-chats','[{}]'],
      ['fpchat:chat-request-pending-rooms:v1','{"pending":true}'],['fpchat:notif','{"enabled":false}'],[C.JOURNAL,'{}']]){
      const protectedProfile=guest();protectedProfile.setItem(key,value);
      const before=[...protectedProfile.data];
      await assert.rejects(C.importProfile(protectedProfile,bundle),key===C.JOURNAL?/UNFINISHED_IMPORT/:/IDENTITY_CONFLICT/);
      assert.deepEqual([...protectedProfile.data],before);
    }
    assert.equal(calls,0);
    const empty=guest();
    assert.throws(()=>C.applyImport(empty,bundle,guestId),/IDENTITY_CONFLICT/);
    await C.importProfile(empty,bundle);
    assert.deepEqual(C.capture(empty),bundle);
    assert.equal(await C.importProfile(empty,bundle),0);assert.equal(calls,1);
    const racing=guest();
    global.fetch=async()=>{racing.setItem('fpchat:nick','New name');return {ok:true,json:async()=>({unused:true})};};
    await assert.rejects(C.importProfile(racing,bundle),/IDENTITY_CONFLICT/);
    assert.equal(racing.getItem('fpchat:nick'),'New name');
    assert.equal(racing.getItem('fpchat:device-id'),guestId);
    for(const answer of [false,undefined,'true']){
      const target=guest(),before=[...target.data];
      global.fetch=async()=>({ok:true,status:200,json:async()=>({unused:answer})});
      await assert.rejects(C.importProfile(target,bundle),answer===false?/IDENTITY_CONFLICT/:/GUEST_CHECK_FAILED/);
      assert.deepEqual([...target.data],before);
    }
    global.fetch=async()=>{throw Error('offline');};
    await assert.rejects(C.importProfile(guest(),bundle),/GUEST_CHECK_FAILED/);
    console.log('PASS empty guest verification, occupied and customized profiles, stale responses, offline and repeat import');
  }finally{global.fetch=realFetch;}
  const env={FPCHAT_MIGRATION_ENABLED:'1',FPCHAT_MIGRATION_ID:'test',FPCHAT_MIGRATION_FROM:'https://old.example.test',FPCHAT_MIGRATION_TO:'https://new.example.test',FPCHAT_MIGRATION_AT:'2027-02-04T00:00:00+07:00',FPCHAT_MIGRATION_END:'2027-02-05T00:00:00+07:00'};
  assert.equal(S.configuration({}),null);
  assert.throws(()=>S.configuration({...env,FPCHAT_MIGRATION_FROM:'https://bad.example/path'}));
  assert.throws(()=>S.configuration({...env,FPCHAT_MIGRATION_TO:env.FPCHAT_MIGRATION_FROM}));
  assert.throws(()=>S.configuration({...env,FPCHAT_MIGRATION_AT:'2027-02-04T00:00:00'}));
  const cfg=S.configuration(env);
  assert.equal(cfg.deadline,Date.parse('2027-02-03T17:00:00Z'));
  const password='test backup password 195';
  const file=await B.seal(bundle,password);
  assert(!file.includes(secret)&&!file.includes(recoveryCode)&&!file.includes(device));
  assert.deepEqual(await B.open(file,password),bundle);
  assert.notEqual(file,await B.seal(bundle,password),'random salt and nonce');
  await assert.rejects(B.open(file,'wrong password test'),/BACKUP_DECRYPT_FAILED/);
  const corrupted=JSON.parse(file);
  corrupted.ciphertext=(corrupted.ciphertext[0]==='A'?'B':'A')+corrupted.ciphertext.slice(1);
  await assert.rejects(B.open(JSON.stringify(corrupted),password));
  await assert.rejects(B.open(JSON.stringify({...JSON.parse(file),iterations:1}),password),/INVALID_BACKUP/);
  await assert.rejects(B.seal(bundle,'short'),/PASSWORD_LENGTH/);
  console.log('PASS password-encrypted backup, fresh salt/nonce, wrong password and tamper rejection');
  const db=new (require('better-sqlite3'))(':memory:');
  const {createPushOriginGuard195}=require('../src/push-origin195');
  let guard=createPushOriginGuard195(db,cfg);
  const request=(host,clientOrigin,path='/subscribe')=>({method:'POST',path,headers:{host,origin:clientOrigin},body:{deviceId:device}});
  const check=(req)=>{let code=200;guard.middleware(req,{status(n){code=n;return this;},json(){}},()=>{});return code;};
  const old=request('old.example.test',cfg.from),target=request('new.example.test',cfg.to);
  assert.equal(check(old),200);
  guard.registered(target,device);
  for(const path of ['/subscribe','/settings','/mute-room','/unsubscribe','/device/subscribe','/device/settings','/device/unsubscribe'])
    assert.equal(check(request('old.example.test',cfg.from,path)),409,path);
  assert.equal(check(target),200);
  assert.equal(check(request('new.example.test',cfg.from)),403);
  guard=createPushOriginGuard195(db,null);assert.equal(check(old),409,'retirement persists when campaign is disabled');
  guard=createPushOriginGuard195(db,{...cfg,from:cfg.to,to:cfg.from,campaign:'future'});
  assert.equal(check(old),200);guard.registered(old,device);
  assert.equal(check(target),409,'later migration reverses the previously retired origin');
  db.close();console.log('PASS old origin push retirement, settings/unsubscribe protection and future campaign');
  const r=S.createRelay(cfg,{now:()=>now,ttl:1000,receiptTtl:2000,maxFlows:2});
  const requestToken=Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const s=r.start({requestToken}),other=r.start();
  assert.deepEqual(r.start({requestToken}),s);
  assert.equal(r.stats().flows,2);
  assert.throws(()=>r.start({requestToken:'invalid'}),/INVALID_REQUEST/);
  assert.throws(()=>r.start(),/RELAY_BUSY/);
  const token=Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const wrong=Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const key=await E.createRecipient(),key2=await E.createRecipient();
  assert.equal(key.privateKey.extractable,false);
  assert.throws(()=>r.recipient({flow:s.flow,sourceToken:s.sourceToken}),/NOT_READY/);
  assert.throws(()=>r.prepare({flow:s.flow,prepareToken:wrong,destinationToken:token,publicKey:key.publicKey}),/DENIED/);
  const prepare={flow:s.flow,prepareToken:s.prepareToken,destinationToken:token,publicKey:key.publicKey};
  assert(r.prepare(prepare).ok);
  assert(r.prepare(prepare).ok);
  assert.throws(()=>r.prepare({...prepare,publicKey:key2.publicKey}),/ALREADY_BOUND/);
  assert.throws(()=>r.recipient({flow:s.flow,sourceToken:wrong}),/DENIED/);
  const recipient=r.recipient({flow:s.flow,sourceToken:s.sourceToken});
  const envelope=await E.seal(bundle,recipient.publicKey,recipient.binding);
  assert(!JSON.stringify(envelope).includes(secret));
  assert(!JSON.stringify(envelope).includes(device));
  assert.deepEqual(await E.open(envelope,key.privateKey,recipient.binding),bundle);
  await assert.rejects(E.open(envelope,key2.privateKey,recipient.binding));
  await assert.rejects(E.open(envelope,key.privateKey,{...recipient.binding,campaign:'different'}));
  const damaged={...envelope,ciphertext:(envelope.ciphertext[0]==='A'?'B':'A')+envelope.ciphertext.slice(1)};
  await assert.rejects(E.open(damaged,key.privateKey,recipient.binding));
  assert.throws(()=>r.upload({flow:s.flow,sourceToken:wrong,envelope}),/DENIED/);
  assert(r.upload({flow:s.flow,sourceToken:s.sourceToken,envelope}).ok);
  assert(r.upload({flow:s.flow,sourceToken:s.sourceToken,envelope}).ok);
  assert.throws(()=>r.upload({flow:s.flow,sourceToken:s.sourceToken,envelope:damaged}),/ALREADY_UPLOADED/);
  assert.throws(()=>r.download({flow:s.flow,destinationToken:wrong}),/DENIED/);
  assert.throws(()=>r.download({flow:other.flow,destinationToken:token}),/DENIED/);
  assert.deepEqual(r.download({flow:s.flow,destinationToken:token}).envelope,envelope);
  assert(r.stats().relayBytes>0);
  assert(r.complete({flow:s.flow,destinationToken:token}).ok);
  assert(r.complete({flow:s.flow,destinationToken:token}).ok);
  assert.equal(r.stats().relayBytes,0);
  assert.throws(()=>r.download({flow:s.flow,destinationToken:token}),/FLOW_EXPIRED/);
  assert.equal(r.status({flow:s.flow,sourceToken:s.sourceToken}).stage,'completed');
  assert.throws(()=>r.status({flow:s.flow,sourceToken:wrong}),/DENIED/);
  now+=2500;r.cleanup();
  assert.deepEqual(r.stats(),{flows:0,receipts:0,relayBytes:0});
  assert.throws(()=>r.status({flow:s.flow,sourceToken:s.sourceToken}),/FLOW_EXPIRED/);
  now=cfg.end;assert.throws(()=>r.start(),/CAMPAIGN_ENDED/);
  console.log('PASS recipient binding, nonexportable private key, authenticated envelope, capability isolation, replay, receipts and TTL');
  const app=express(),http=S.installDomainMigration195(app,cfg,{now:()=>cfg.deadline-1000});
  const listener=app.listen(0,'127.0.0.1');
  await new Promise((resolve,reject)=>{listener.once('listening',resolve);listener.once('error',reject);});
  try{
    const origin='http://127.0.0.1:'+listener.address().port;
    const request=(method,name,host,clientOrigin,body)=>new Promise((resolve,reject)=>{
      const data=body?JSON.stringify(body):null;
      const req=require('node:http').request(origin+'/api/domain-migration/'+name,{method,headers:{Host:host,...(clientOrigin?{Origin:clientOrigin}:{}),...(data?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)}:{})}},response=>{
        let text='';response.setEncoding('utf8');response.on('data',chunk=>text+=chunk);response.on('end',()=>resolve({status:response.statusCode,headers:{get:name=>response.headers[name]},json:async()=>JSON.parse(text)}));
      });req.on('error',reject);req.end(data);
    });
    let response=await request('GET','config','old.example.test');
    assert.equal(response.status,200);
    assert(/no-store/.test(response.headers.get('cache-control')));
    assert.equal((await response.json()).role,'from');
    response=await request('POST','start','new.example.test',cfg.to,{});
    assert.equal(response.status,403);
    response=await request('POST','start','old.example.test','https://evil.example.test',{});
    assert.equal(response.status,403);
    response=await request('POST','start','old.example.test',null,{});
    assert.equal(response.status,403);
    response=await request('POST','start','old.example.test',cfg.from,{});
    assert.equal(response.status,200);
    const credentials=await response.json();
    assert(credentials.flow&&credentials.sourceToken&&credentials.prepareToken);
    response=await request('POST','recipient','new.example.test',cfg.to,{flow:credentials.flow,sourceToken:credentials.sourceToken});
    assert.equal(response.status,403);
    console.log('PASS HTTP role, exact Origin, no-store and capability route restrictions');
  }finally{http.close();await new Promise(resolve=>listener.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
