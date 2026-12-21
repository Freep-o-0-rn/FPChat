'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const express=require('express');
const {createDb}=require('../src/db');
const {installAccounts}=require('../src/accounts200');
const {installAudit}=require('../src/account-audit200');
const {installRoles}=require('../src/account-roles200');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-accounts200-'));
process.env.FPCHAT_AUDIT_KEY_FILE=path.join(temp,'private','audit.key');
const file=path.join(temp,'account.sqlite');
const token=()=>crypto.randomBytes(32).toString('base64url');
const encrypted=()=>token().slice(0,16)+'.'+token();
async function test(){
  const db=createDb(file);
  require('../src/notification-service181').ensureNotificationSchema181(db);
  require('../src/system-events-server').ensureSystemEventsSchema(db);
  const principal=crypto.randomUUID(),proof=token(),room='ABCD1234ABCD5678';
  db.prepare('INSERT INTO rooms(public_id) VALUES(?)').run(room);
  db.prepare("INSERT INTO participants(room_id,device_id,display_name) VALUES(1,?,'Тест')").run(principal);
  db.prepare("INSERT INTO recovery(room_id,device_id,recovery_salt,recovery_verifier) VALUES(1,?,'salt',?)").run(principal,proof);
  const app=express();
  app.use(express.json());
  installAccounts({app,db,origin:'https://fpchat.ru',sockets:new Map()});
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const origin='http://127.0.0.1:'+server.address().port;
  async function request(route,body,cookie='',site=origin){
    const r=await fetch(origin+'/api/accounts200/'+route,{method:'POST',headers:{Origin:site,Cookie:cookie,'Content-Type':'application/json'},
      body:JSON.stringify(body)});
    return {status:r.status,body:await r.json(),cookie:r.headers.getSetCookie().find(c=>c.startsWith('fp200_session='))};
  }
  try{
    assert.equal((await request('guest',{principal},'','https://example.org')).status,403);
    const guest=await request('guest',{principal});
    assert.equal(guest.body.room,room);
    assert(!JSON.stringify(guest).includes(proof));
    const account={name:'Тест',login:'legacy_200',principal,password:token(),recovery:token(),vault:encrypted(),wrapped:encrypted()};
    db.prepare('UPDATE recovery SET recovery_verifier=?').run('changed');
    assert.equal((await request('register',{...account,proof:'changed'})).body.code,'GUEST_PROOF');
    const registration=await request('register',{...account,proof});
    assert.equal(registration.status,200);
    assert.match(registration.cookie,/HttpOnly/i);assert.match(registration.cookie,/SameSite=Lax/i);
    const cookie=registration.cookie.split(';')[0];
    const me=await request('me',{},cookie);
    assert.equal(me.body.access.role,'user');
    assert.equal(me.body.principal,principal);
    assert.equal((await request('vault',{vault:encrypted(),version:0},cookie)).body.code,'SYNC_CONFLICT');
    const ticket=await request('login',account);
    assert.equal(ticket.cookie,undefined);assert(!ticket.body.vault);
    assert.equal((await request('claim',ticket.body)).body.waiting,true);
    assert.equal((await request('claim',{...ticket.body,recovery:token()})).body.code,'RECOVERY');
    const claim=await request('claim',{...ticket.body,recovery:account.recovery});
    assert.equal(claim.body.principal,principal);
    assert.equal((await request('claim',{...ticket.body,recovery:account.recovery})).body.code,'PAIR_EXPIRED');
    assert.equal((await request('revoke',{session:claim.body.session},cookie)).status,200);
    assert.equal((await request('me',{},claim.cookie.split(';')[0])).status,401);
    console.log('PASS legacy enrollment, origin, sessions, version conflict, single-use proof, revocation');
  }finally{server.close();db.close();}
  const persisted=createDb(file);
  try{
    const audit=installAudit(persisted),roles=installRoles(persisted,audit);
    const ins=persisted.prepare('INSERT INTO accounts200 SELECT ?,?,?,salt,verifier,recovery,wrapped,vault,version,created FROM accounts200 WHERE login=?');
    for(const login of ['owner200','admin200','helper200','moder200'])ins.run(login,crypto.randomUUID(),login,'legacy_200');
    roles.assign('server','owner200','owner');
    roles.assign('owner200','admin200','admin','user');
    roles.assign('admin200','helper200','support','user');
    roles.assign('admin200','moder200','moderator','user');
    assert(!roles.allowed('helper200','block.temporary'));
    assert(roles.allowed('moder200','block.temporary'));
    assert(!roles.allowed('moder200','block.permanent'));
    assert.throws(()=>roles.assign('admin200','helper200','admin','support'),/FORBIDDEN/);
    assert.throws(()=>roles.assign('owner200','admin200','user','admin'),/LAST_ADMIN/);
    assert.throws(()=>roles.assign('admin200','admin200','user','admin'),/SELF_ROLE/);
    assert.throws(()=>roles.assign('admin200','moder200','user','support'),/ROLE_CHANGED/);
    assert.throws(()=>roles.assign('admin200','moder200','unknown','moderator'),/INVALID_ROLE/);
    const id=roles.target('legacy_200').id;
    assert.equal(audit.check('helper200',id,'claim','841',0),'confirmed');
    assert.equal(audit.check('helper200',id,'password','842',0),'not_confirmed');
    assert.equal(audit.check('helper200','absent','claim','843',0),'insufficient');
    for(const {packet} of persisted.prepare('SELECT packet FROM fp_events.entries').iterate()){
      for(const field of ['helper200','audit/check',id])assert(!packet.includes(field));
    }
    console.log('PASS roles, hierarchy, last administrator, encrypted journal and three verdicts');
    persisted.exec('UPDATE fp_events.entries SET packet=zeroblob(50) WHERE seq=2');
    assert.throws(()=>audit.check('helper200',id,'claim','844',0),/AUDIT_INTEGRITY/);
  }finally{persisted.close();}
  const corrupt=createDb(file);
  try{assert.throws(()=>installAudit(corrupt),/AUDIT_INTEGRITY/);}finally{corrupt.close();}
  fs.unlinkSync(file+'.events200');
  const missing=createDb(file);
  try{assert.throws(()=>installAudit(missing),/AUDIT_INTEGRITY/);}finally{missing.close();}
  console.log('PASS server rejects modified or missing journal at restart');
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
