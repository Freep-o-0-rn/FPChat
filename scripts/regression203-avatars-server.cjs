'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const express=require('express');
const {createDb}=require('../src/db');
const {installAccounts}=require('../src/accounts200');
const {ensureUserBlocks165Schema}=require('../src/user-blocks165');
const {createPhotoAccess}=require('../src/profile-cards206');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-avatar203-'));
process.env.FPCHAT_AUDIT_KEY_FILE=path.join(tmp,'audit.key');
const token=()=>crypto.randomBytes(32).toString('base64url');
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const verifier=(code,salt)=>crypto.createHash('sha256').update(code+':'+salt).digest('base64');
const mac=(v,room,device,account='')=>crypto.createHmac('sha256',v).update(JSON.stringify(['FPChat/avatar203',room,device,account])).digest('hex');
const photo='data:image/jpeg;base64,/9j/AA==',otherPhoto='data:image/jpeg;base64,/9j/AQ==';
async function run(){
  const db=createDb(path.join(tmp,'test.sqlite'));
  require('../src/notification-service181').ensureNotificationSchema181(db);
  require('../src/system-events-server').ensureSystemEventsSchema(db);
  ensureUserBlocks165Schema(db);
  const A=crypto.randomUUID(),B=crypto.randomUUID(),C=crypto.randomUUID(),D=crypto.randomUUID(),oldA=crypto.randomUUID(),oldD=crypto.randomUUID(),legacy=crypto.randomUUID(),linked=crypto.randomUUID(),imported=crypto.randomUUID(),lost=crypto.randomUUID();
  const codes={legacy:token(),salt:token()};
  const addRoom=(id,one,two,mode=null)=>{
    const n=db.prepare('INSERT INTO rooms(public_id,mode206) VALUES(?,?)').run(id,mode).lastInsertRowid;
    for(const d of [one,two])db.prepare('INSERT INTO participants(room_id,device_id,display_name) VALUES(?,?,?)').run(n,d,d.slice(0,8));
    return n;
  };
  const r1='LEGACY0000000001',r2='IMPORT0000000001',r3='LINKED0000000001',r4='PRIVATE000000001',r5='LEGACY0000000002',r6='MISSING000000001',r7='FOREIGN000000001',r8='BOTHOLD000000001';
  const legacyRoom=addRoom(r1,A,legacy),importRoom=addRoom(r2,A,imported);
  addRoom(r3,A,linked);const privateRoom=addRoom(r4,A,B,'private-sync');addRoom(r5,C,legacy);addRoom(r6,A,lost);addRoom(r7,A,C);const bothRoom=addRoom(r8,oldA,oldD);
  const original=verifier(codes.legacy,codes.salt);
  db.prepare('INSERT INTO recovery(room_id,device_id,recovery_salt,recovery_verifier) VALUES(?,?,?,?)').run(legacyRoom,legacy,codes.salt,original);
  const proofA=verifier(token(),codes.salt),proofD=verifier(token(),codes.salt);
  for(const [id,proof] of [[oldA,proofA],[oldD,proofD]])db.prepare('INSERT INTO recovery(room_id,device_id,recovery_salt,recovery_verifier) VALUES(?,?,?,?)').run(bothRoom,id,codes.salt,proof);
  const sockets=new Map(),notifications=[];
  const app=express();app.use(express.json());
  installAccounts({app,db,origin:'https://fpchat.ru',sockets});
  const account=(id,principal,login)=>{
    const raw=token();
    db.prepare('INSERT INTO accounts200 VALUES(?,?,?,?,?,?,?,?,1,?)').run(id,principal,login,'salt','verifier',token(),'wrapped','vault',Date.now());
    db.prepare('INSERT INTO sessions200 VALUES(?,?,?,?,?,?,?)').run(crypto.randomUUID(),hash(raw),id,'test',Date.now(),Date.now(),Date.now()+600000);
    db.prepare('INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,?,?,?)').run(principal,login,login,login);
    return 'fp200_session='+raw;
  };
  const ca=account('A',A,'alex203'),cb=account('B',B,'boris203'),cc=account('C',C,'carol203'),cd=account('D',D,'david203');
  db.prepare('INSERT INTO account_guests200(principal,account) VALUES(?,?)').run(linked,'B');
  db.prepare('INSERT INTO account_room_imports206(account,room,device) VALUES(?,?,?)').run('B',r2,imported);
  db.prepare('INSERT INTO account_room_imports206(account,room,device) VALUES(?,?,?)').run('A',r8,oldA);
  db.prepare('INSERT INTO account_room_imports206(account,room,device) VALUES(?,?,?)').run('D',r8,oldD);
  // An import alone must not override a registered principal.
  db.prepare('INSERT INTO account_room_imports206(account,room,device) VALUES(?,?,?)').run('B',r7,C);
  db.prepare('INSERT INTO contacts201(id,owner,subject,name) VALUES(?,?,?,?)').run('contact','A',B,'Boris');
  db.prepare('INSERT INTO profile_cards206(account,photo,photo_scope,photo_state203) VALUES(?,?,?,?)').run('A',photo,'contacts','present');
  db.prepare('INSERT INTO user_privacy_settings(device_id,allow_username_search) VALUES(?,0)').run(A);
  db.prepare('UPDATE rooms SET avatar201_iv=?,avatar201_ciphertext=?,avatar201_revision=1 WHERE id=?').run('iv','encrypted-avatar',privateRoom);
  for(const id of [B,D])sockets.set(id,new Set([{readyState:1,send:raw=>notifications.push({id,...JSON.parse(raw)})}]));
  const listener=await new Promise(resolve=>{const ss=app.listen(0,'127.0.0.1',()=>resolve(ss));});
  const origin='http://127.0.0.1:'+listener.address().port;
  const api=async(route,body,cookie='')=>{
    const response=await fetch(origin+'/api/accounts200/'+route,{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await response.json();
    assert(response.ok&&data.ok,JSON.stringify(data));return data;
  };
  const read=async cookie=>(await api('card',{username:'alex203'},cookie)).photo;
  const faces=async(cookie,roomId,deviceId,extra={})=>api('room-faces201',{rooms:[{roomId,deviceId,...extra}]},cookie);
  const face=async(...args)=>(await faces(...args)).faces[0];
  const scope=async value=>{
    const {card}=await api('card-settings',{},ca);
    return (await api('card-settings',{save:true,revision:card.revision,bio:'',bioScope:'none',photoScope:value,photo:value==='none'?'':photo},ca)).card;
  };
  const block=(a,b)=>db.prepare('INSERT INTO chat_request_blocks(blocker_device_id,blocked_device_id) VALUES(?,?)').run(a,b);
  const unblock=()=>db.prepare('DELETE FROM chat_request_blocks').run();
  try{
    assert.equal(await read(cb),photo);
    assert.equal((await face(cb,r2,imported)).photo,photo);
    assert.equal((await face(cb,r3,linked)).photo,photo);
    assert.equal(await face(cc,r2,imported),undefined);
    assert.equal(await face(cb,r7,C),undefined);
    assert.equal(await read(cc),'');
    assert.equal((await face(cb,r2,imported)).username,null);
    assert(notifications.every(n=>!n.photo));
    console.log('PASS contacts audience uses verified account for imported/linked rooms; registered identity cannot be claimed through an import');
    await scope('peers');
    // The imported room is a scoped relationship, not a global alias.
    assert.equal(await read(cb),photo);
    assert.equal((await face(cb,r2,imported)).photo,photo);
    assert.equal((await face('',r1,legacy)),undefined);
    assert.equal(await read(cd),'');
    assert.equal((await face(cd,r8,oldD)).photo,'');
    // An unverified import cannot publish another account's photo or grant peers.
    assert.equal((await face(ca,r8,oldA,{proofRoom:r8,proof:mac(proofA,r8,oldA,'B')})).photo,'');
    assert.equal(db.prepare('SELECT COUNT(*) n FROM avatar_room_claims203').get().n,0);
    await face(ca,r8,oldA,{proofRoom:r8,proof:mac(proofA,r8,oldA,'A')});
    assert.equal((await face(cd,r8,oldD)).photo,'');
    assert.equal((await face(cd,r8,oldD,{proofRoom:r8,proof:mac(proofD,r8,oldD,'D')})).photo,photo);
    const relation=createPhotoAccess(db).relation(D,A);
    assert.equal(relation.peer,false);assert.equal(relation.photoPeer,true);
    assert.equal(await read(cd),photo);
    block(oldA,oldD);assert.equal(await read(cd),'');assert.equal((await face(cd,r8,oldD)).photo,'');unblock();
    console.log('PASS both imported endpoints require verified room-scoped claims, preserving biography privacy and room-specific blocks');
    const challenge=await faces('',r1,legacy);
    assert.deepEqual(challenge.challenges,[{roomId:r1,keys:[{room:r1,salt:codes.salt}]}]);
    assert(!JSON.stringify(challenge).includes(original));
    const proof={proofRoom:r1,proof:mac(original,r1,legacy)};
    assert.equal((await face('',r1,legacy,proof)).photo,photo);
    assert.equal(await face('',r1,legacy,{...proof,proof:'0'.repeat(64)}),undefined);
    assert.equal(await face('',r5,legacy,proof),undefined); // replay on another room
    // A mutable recovery row must not replace frozen avatar evidence.
    db.prepare('UPDATE recovery SET recovery_verifier=? WHERE room_id=? AND device_id=?').run('forged',legacyRoom,legacy);
    assert.equal(await face('',r1,legacy,{proofRoom:r1,proof:mac('forged',r1,legacy)}),undefined);
    assert.equal((await face('',r1,legacy,proof)).photo,photo);
    assert.equal(await face('',r6,lost),undefined);
    console.log('PASS legacy guest proof is room-bound, no raw code/verifier, forged/missing/replayed credentials rejected');
    await scope('all');
    assert.equal(await read(''),photo);assert.equal(await read(cc),photo);
    assert.equal((await face('',r1,legacy,proof)).photo,photo);
    block(A,B);assert.equal(await read(cb),'');assert.equal((await face(cb,r2,imported)).photo,'');unblock();
    block(imported,A);assert.equal((await face(cb,r2,imported)).photo,'');unblock();
    block(A,legacy);assert.equal((await face('',r1,legacy,proof)).photo,'');unblock();
    db.prepare('UPDATE participants SET access_revoked=1 WHERE room_id=? AND device_id=?').run(importRoom,imported);
    assert.equal(await face(cb,r2,imported),undefined);
    db.prepare('UPDATE participants SET access_revoked=0 WHERE room_id=? AND device_id=?').run(importRoom,imported);
    await scope('none');assert.equal(await read(cb),'');assert.equal((await face('',r1,legacy,proof)).photo,'');
    const priv=await face(cb,r4,B);assert.deepEqual(priv,{roomId:r4,privateRoom:true,creator:false,revision:1,iv:'iv',ciphertext:'encrypted-avatar'});
    console.log('PASS all/peers/contacts/none independent of discovery; blocks, revocation and encrypted private room photo remain enforced');
    db.prepare("UPDATE profile_cards206 SET photo='',photo_scope='all',photo_state203='legacy' WHERE account='A'").run();
    assert.equal((await api('avatar-bootstrap201',{photo,version:0},ca)).card.photo,'');
    assert.equal((await api('avatar-bootstrap201',{photo,version:1},ca)).card.photo,photo);
    assert.equal((await api('avatar-photo201',{photo:otherPhoto},ca)).card.photo,otherPhoto);
    assert.equal((await api('avatar-bootstrap201',{photo,version:1},ca)).card.photo,otherPhoto);
    await api('avatar-photo201',{photo:''},ca);
    assert.equal((await api('avatar-bootstrap201',{photo,version:1},ca)).card.photo,'');
    assert.equal((await api('card-settings',{},ca)).card.photoState,'deleted');
    await scope('none');assert.equal((await api('avatar-bootstrap201',{photo,version:1},ca)).card.photo,'');
    console.log('PASS legacy publication recovery requires matching vault version; replacement, explicit deletion and hidden scope are preserved');
    assert(notifications.length>0);assert(notifications.some(n=>n.id===D&&n.type==='profile:access201'));assert(notifications.every(n=>!n.photo));
  }finally{await new Promise(r=>listener.close(r));db.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
