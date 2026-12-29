'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const express=require('express');
const {createDb}=require('../src/db');
const {installAccounts}=require('../src/accounts200');
const {ensureUserBlocks165Schema}=require('../src/user-blocks165');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-avatar213-'));
process.env.FPCHAT_AUDIT_KEY_FILE=path.join(temp,'audit.key');
const token=()=>crypto.randomBytes(32).toString('base64url');
const enc=()=>token().slice(0,16)+'.'+token();
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const key=()=>({salt:token(),proof:crypto.randomBytes(32).toString('base64')});
const mac=(k,room,device,account='')=>crypto.createHmac('sha256',k.proof).update(JSON.stringify(['FPChat/avatar203',room,device,account])).digest('hex');
const photo='data:image/jpeg;base64,/9j/AA==',nextPhoto='data:image/jpeg;base64,/9j/AQ==';
async function run(){
  let db=createDb(path.join(temp,'test.sqlite'));
  require('../src/notification-service181').ensureNotificationSchema181(db);
  require('../src/system-events-server').ensureSystemEventsSchema(db);
  ensureUserBlocks165Schema(db);
  const sockets=new Map(),events=[];
  // Initial install supplies the 212 account schema. Remove only the new
  // snapshot/table marker before seeding the pre-upgrade database.
  installAccounts({app:express(),db,origin:'https://fpchat.ru',sockets});
  db.exec("DROP TABLE avatar_room_proofs213; DELETE FROM account_meta200 WHERE key='avatar-room-snapshot213'");
  const A=crypto.randomUUID(),B=crypto.randomUUID(),oldB=crypto.randomUUID(),G=crypto.randomUUID(),N=crypto.randomUUID(),C=crypto.randomUUID();
  const account=(id,principal,login)=>{
    const raw=token();
    db.prepare('INSERT INTO accounts200 VALUES(?,?,?,?,?,?,?,?,1,?)').run(id,principal,login,'salt','verifier',token(),'wrapped','vault',Date.now());
    db.prepare('INSERT INTO sessions200 VALUES(?,?,?,?,?,?,?)').run(crypto.randomUUID(),hash(raw),id,'test',Date.now(),Date.now(),Date.now()+600000);
    db.prepare('INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,?,?,?)').run(principal,login,login,login);
    return 'fp200_session='+raw;
  };
  const ca=account('A',A,'alex'),cb=account('B',B,'boris'),cc=account('C',C,'carol');
  const addRoom=(id,devices,mode=null)=>{
    const room=db.prepare('INSERT INTO rooms(public_id,mode206) VALUES(?,?)').run(id,mode).lastInsertRowid;
    for(const d of devices)db.prepare('INSERT INTO participants(room_id,device_id,display_name) VALUES(?,?,?)').run(room,d,'Peer');
    return room;
  };
  const recovery=(id,d,k)=>db.prepare('INSERT INTO recovery(room_id,device_id,recovery_salt,recovery_verifier) VALUES(?,?,?,?)').run(id,d,k.salt,k.proof);
  const anchor=(d,room,k)=>db.prepare('INSERT INTO enrollment200(principal,proof,room,salt) VALUES(?,?,?,?)').run(d,k.proof,room,k.salt);
  const old='OLDIMPORT0000001',anchorB='ANCHORB000000001',guest='OLDGUEST00000001',anchorG='ANCHORG000000001',newRoom='NEWROOM000000001',other='OTHEROLD00000001';
  const oldKey=key(),bAnchorKey=key(),gKey=key(),gAnchorKey=key(),otherKey=key();
  const oldId=addRoom(old,[A,oldB]);recovery(oldId,oldB,oldKey);
  recovery(addRoom(anchorB,[oldB]),oldB,bAnchorKey);anchor(oldB,anchorB,bAnchorKey);
  const guestId=addRoom(guest,[A,G]);recovery(guestId,G,gKey);
  recovery(addRoom(anchorG,[G]),G,gAnchorKey);anchor(G,anchorG,gAnchorKey);
  recovery(addRoom(other,[A,G]),G,otherKey);
  db.prepare('INSERT INTO account_room_imports206(account,room,device) VALUES(?,?,?)').run('B',old,oldB);
  // A different account with an unverified import cannot use room IDs alone.
  db.prepare('INSERT INTO account_room_imports206(account,room,device) VALUES(?,?,?)').run('C',old,oldB);
  for(const id of ['A','B'])db.prepare("INSERT INTO profile_cards206(account,photo,photo_scope,photo_state203) VALUES(?,?,'peers','present')").run(id,photo);
  // The old-name migration in 212 has consumed its older-login proof. Only
  // the old room recovery remains, just as in the reported regression.
  const compromised='CONFLICT00000001',compId=addRoom(compromised,[A,N]),original=key(),changed=key();
  recovery(compId,N,changed);anchor(N,compromised,original);
  db.close();db=createDb(path.join(temp,'test.sqlite'));
  const app=express();app.use(express.json({limit:'24mb'}));
  installAccounts({app,db,origin:'https://fpchat.ru',sockets});
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const origin='http://127.0.0.1:'+server.address().port;
  const api=async(route,body={},cookie='')=>{
    const r=await fetch(origin+'/api/accounts200/'+route,{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await r.json();assert(r.ok&&data.ok,JSON.stringify(data));
    return {...data,cookie:r.headers.getSetCookie().find(c=>c.startsWith('fp200_session='))?.split(';')[0]};
  };
  const faces=(c,roomId,deviceId,extra={})=>api('room-faces201',{rooms:[{roomId,deviceId,...extra}]},c);
  const face=async(...a)=>(await faces(...a)).faces[0];
  const proof=(k,r,d,a='')=>({proofRoom:r,proof:mac(k,r,d,a)});
  const scope=async s=>{
    const {card}=await api('card-settings',{},ca);
    return api('card-settings',{save:true,revision:card.revision,bio:'',bioScope:'none',photoScope:s,photo:s==='none'?'':photo},ca);
  };
  try{
    sockets.set(A,new Set([{readyState:1,send:raw=>events.push(JSON.parse(raw))}]));
    assert.equal((await face(cb,old,oldB)).photo,'');assert.equal((await face(ca,old,A)).photo,'');
    const challenge=await faces(cb,old,oldB);
    assert(challenge.challenges[0].keys.some(k=>k.room===old&&k.salt===oldKey.salt));
    assert(!JSON.stringify(challenge).includes(oldKey.proof));
    assert.equal((await face(cc,old,oldB,proof(oldKey,old,oldB,'B'))).photo,'');
    assert.equal((await face(cb,old,oldB,{proofRoom:old,proof:'0'.repeat(64)})).photo,'');
    assert.equal((await face(cb,old,oldB,proof(oldKey,old,oldB,'B'))).photo,photo);
    assert.equal((await face(ca,old,A)).photo,photo);
    assert.equal((await face(cc,old,oldB,proof(oldKey,old,oldB,'C'))).photo,'');
    assert.equal(db.prepare('SELECT account FROM avatar_room_claims203 WHERE room=? AND device=?').get(old,oldB).account,'B');
    addRoom(newRoom,[A,B]);
    assert.equal((await face(cb,newRoom,B)).photo,photo);assert.equal((await face(ca,newRoom,A)).photo,photo);
    assert(events.some(x=>x.roomId===old&&x.type==='room:avatar201'));
    assert.equal(db.prepare('SELECT COUNT(*) n FROM account_guests200').get().n,0);
    console.log('PASS pre-213 imported account: current-room evidence restores both avatars, never creates a global alias');

    assert.equal(await face('',guest,G),undefined);
    assert.equal((await face('',guest,G,proof(gKey,guest,G))).photo,photo);
    // A stale exact-room code can be accompanied by a valid anchor proof.
    const alternative={proofRoom:anchorG,proof:mac(gAnchorKey,guest,G)};
    assert.equal((await face('',guest,G,{proofRoom:guest,proof:'0'.repeat(64),proofs213:[alternative]})).photo,photo);
    assert.equal(await face('',other,G,proof(gKey,guest,G)),undefined); // room-bound replay
    const fake=key();
    db.prepare('UPDATE recovery SET recovery_salt=?,recovery_verifier=? WHERE room_id=? AND device_id=?').run(fake.salt,fake.proof,guestId,G);
    assert.equal(await face('',guest,G,proof(fake,guest,G)),undefined);
    require('../src/avatar-room-proofs213').installAvatarRoomProofs213(db); // migration rerun must not refreeze
    assert.equal(await face('',guest,G,proof(fake,guest,G)),undefined);
    assert.equal(await face('',compromised,N,proof(changed,compromised,N)),undefined);
    assert.equal((await face('',compromised,N,proof(original,compromised,N))).photo,photo);
    db.prepare('UPDATE recovery SET recovery_salt=?,recovery_verifier=? WHERE room_id=? AND device_id=?').run(gKey.salt,gKey.proof,guestId,G);
    await scope('all');assert.equal((await face('',guest,G,proof(gKey,guest,G))).photo,photo);
    await scope('none');assert.equal((await face('',guest,G,proof(gKey,guest,G))).photo,'');
    await scope('peers');
    db.prepare('INSERT INTO chat_request_blocks(blocker_device_id,blocked_device_id) VALUES(?,?)').run(A,G);
    assert.equal((await face('',guest,G,proof(gKey,guest,G))).photo,'');
    db.prepare('DELETE FROM chat_request_blocks').run();
    db.prepare('UPDATE participants SET access_revoked=1 WHERE room_id=? AND device_id=?').run(guestId,G);
    assert.equal(await face('',guest,G,proof(gKey,guest,G)),undefined);
    db.prepare('UPDATE participants SET access_revoked=0 WHERE room_id=? AND device_id=?').run(guestId,G);
    console.log('PASS guest current-room proof, multiple candidates, replay, mutation/restart, hidden photo, block and revocation');

    // Reproduce a new detached registration with an older login proof.
    // Seed a previously frozen login credential after the upgrade snapshot:
    // consuming it must preserve relevant room evidence and claim atomically.
    const named=crypto.randomUUID(),namedRoom='NAMEDOLD00000001',namedAnchor='NAMEDANCHOR00001';
    const namedKey=key(),namedAnchorKey=key();
    recovery(addRoom(namedRoom,[A,named]),named,namedKey);
    recovery(addRoom(namedAnchor,[named]),named,namedAnchorKey);
    anchor(named,namedAnchor,namedAnchorKey);
    db.prepare("INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,'named','named','Named')").run(named);
    db.prepare('INSERT INTO guest_login_proofs206(guest,login,room,salt,proof) VALUES(?,?,?,?,?)').run(named,'named',namedRoom,namedKey.salt,namedKey.proof);
    const {principal,ticket}=await api('fresh');
    const result=await api('register',{principal,ticket,name:'Named',login:'named',password:'abc123',recovery:token(),wrapped:enc(),vault:enc(),rooms:[],
      selected:[{room:namedRoom,deviceId:named},{room:namedAnchor,deviceId:named}],source:{principal:named,older:[{room:namedRoom,proof:namedKey.proof}]},publishedPhoto:nextPhoto});
    assert(result.cookie);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM guest_login_proofs206 WHERE guest=?').get(named).n,0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM avatar_room_proofs213 WHERE device=?').get(named).n,1);
    const namedClaims=db.prepare('SELECT room FROM avatar_room_claims203 WHERE device=?').pluck().all(named);
    assert.deepEqual(namedClaims,[namedRoom]); // no inference for another imported room
    assert.equal((await face(ca,namedRoom,A)).photo,nextPhoto);
    assert.equal((await face(result.cookie,namedRoom,named)).photo,photo);
    console.log('PASS previously verified older login transfer keeps exact room claim and proof; no claim in another room');
    await api('avatar-photo201',{photo:nextPhoto},ca);
    assert.equal((await face(cb,old,oldB)).photo,nextPhoto);
    assert(events.every(x=>!x.photo));
    console.log('PASS updated photo propagates through the restored room mapping; no image bytes in events');
  }catch(e){throw e;}finally{
    await new Promise(resolve=>server.close(resolve));db.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
