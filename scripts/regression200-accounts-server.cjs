'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const express=require('express');
const http=require('node:http');
const {accountOrigin,accountSites}=require('../src/account-origin200');
const {createDb}=require('../src/db');
const {installAccounts}=require('../src/accounts200');
const {installAudit}=require('../src/account-audit200');
const {installRoles}=require('../src/account-roles200');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-accounts200-'));
process.env.FPCHAT_AUDIT_KEY_FILE=path.join(temp,'private','audit.key');
const file=path.join(temp,'account.sqlite');
const token=()=>crypto.randomBytes(32).toString('base64url');
const encrypted=()=>token().slice(0,16)+'.'+token();
const primary='https://fpchat.ru',old='https://chat.freep0rndeveloper.website';
const config={PUBLIC_BASE_URL:old+'/'};
async function verifyOrigin(port){
  assert.equal(accountOrigin(config),primary);
  assert.equal(accountOrigin({PUBLIC_BASE_URL:'https://example.org/'}),'https://example.org');
  const move={from:'https://old.example.org',to:'https://next.example.org'};
  assert.equal(accountOrigin({PUBLIC_BASE_URL:move.from},move),move.to);
  assert.equal(accountOrigin({...config,FPCHAT_ACCOUNT_ORIGIN:'https://other.example.org'},move),'https://other.example.org');
  const proxy={host:'127.0.0.1:3010','x-forwarded-host':'fpchat.ru','x-forwarded-proto':'https'};
  const req={headers:{...proxy,origin:primary},socket:{remoteAddress:'192.0.2.45'}};
  assert.equal(accountSites(primary).sameSite(req),false);
  assert.equal(accountSites('http://fpchat.ru').problem({headers:{host:'fpchat.ru',origin:primary}}),'CONFIG');
  const custom=accountSites('https://accounts.example.org:7443/');
  assert(custom.sameSite({headers:{host:'accounts.example.org:7443',origin:'https://accounts.example.org:7443'}}));
  assert(!custom.sameSite({headers:{host:'accounts.example.org',origin:'https://accounts.example.org:7443'}}));
  // Only connect to our temporary local listener. Host simulates the HTTPS proxy.
  async function send(headers,route='guest'){
    return new Promise((resolve,reject)=>{
      const r=http.request({hostname:'127.0.0.1',port,path:'/api/accounts200/'+route,method:'POST',
        headers:{host:'fpchat.ru',origin:primary,'content-type':'application/json','sec-fetch-site':'same-origin',...headers}},
      res=>{
        let data='';res.on('data',c=>data+=c);
        res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(data),cookie:res.headers['set-cookie']?.[0]}));
      });
      r.on('error',reject);
      r.end(JSON.stringify({principal:crypto.randomUUID(),action:'login',login:'fixture200'}));
    });
  }
  for(const headers of [{},{host:'FPCHAT.RU:443'},proxy]){
    const response=await send(headers);
    assert.equal(response.status,200);
    assert.match(response.cookie,/^__Host-fp200_guest=/);
    assert.match(response.cookie,/; Secure/);assert.match(response.cookie,/; HttpOnly/);
  }
  const challenge=await send(proxy,'passkey/options');
  assert.equal(challenge.body.options.rpId,'fpchat.ru');
  for(const [headers,reason] of [
    [{host:new URL(old).host,origin:old},'HOST'],[{origin:old},'MISMATCH'],[{origin:'null'},'MISSING'],
    [{'sec-fetch-site':'cross-site'},'FETCH_SITE'],[{...proxy,host:'other.example.org'},'HOST'],
    [{...proxy,'x-forwarded-host':'wrong.example.org'},'PROXY'],[{...proxy,'x-forwarded-proto':'http'},'PROXY'],
    [{...proxy,'x-forwarded-host':'fpchat.ru, other.example.org'},'PROXY']
  ]){
    const denied=await send(headers);
    assert.equal(denied.status,403);assert(!denied.cookie);
    assert.deepEqual(denied.body,{ok:false,code:'ACCOUNT_ORIGIN',reason});
  }
  console.log('PASS migrated HTTPS host, local proxy, secure cookie, WebAuthn RP ID and rejection diagnostics');
}
async function test(){
  const db=createDb(file);
  require('../src/notification-service181').ensureNotificationSchema181(db);
  require('../src/system-events-server').ensureSystemEventsSchema(db);
  const principal=crypto.randomUUID(),proof=token(),room='ABCD1234ABCD5678';
  db.prepare('INSERT INTO rooms(public_id) VALUES(?)').run(room);
  db.prepare("INSERT INTO participants(room_id,device_id,display_name) VALUES(1,?,'Тест')").run(principal);
  db.prepare("INSERT INTO recovery(room_id,device_id,recovery_salt,recovery_verifier) VALUES(1,?,'salt',?)").run(principal,proof);
  const alias=crypto.randomUUID(),sockets=new Map();
  const rooms=['HIST000000000001','HIST000000000002'].map((room,i)=>{
    const proof=token();
    db.prepare('INSERT INTO rooms(public_id) VALUES(?)').run(room);
    db.prepare("INSERT INTO participants(room_id,device_id,display_name) VALUES(?,?,'Гость')").run(i+2,alias);
    db.prepare("INSERT INTO recovery(room_id,device_id,recovery_salt,recovery_verifier) VALUES(?,?,'salt',?)").run(i+2,alias,proof);
    return {deviceId:alias,room,proof};
  });
  const named=crypto.randomUUID(),older='GUEST00000000001',latest='GUEST00000000002',firstKey=token();
  require('../src/username-server').ensureUsernameProfileSchema(db);
  db.prepare("INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,'demo','demo','Vi')").run(named);
  for(const code of [older,latest]){
    const slot=db.prepare('INSERT INTO rooms(public_id) VALUES(?)').run(code).lastInsertRowid;
    db.prepare("INSERT INTO participants(room_id,device_id,display_name) VALUES(?,?,'Vi')").run(slot,named);
    db.prepare("INSERT INTO recovery(room_id,device_id,recovery_salt,recovery_verifier) VALUES(?,?,'salt',?)").run(slot,named,code===older?firstKey:token());
  }
  const app=express();
  app.use(express.json());
  const accounts=installAccounts({app,db,origin:accountOrigin(config),sockets});
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const origin='http://127.0.0.1:'+server.address().port;
  async function request(route,body,cookie='',site=origin){
    const r=await fetch(origin+'/api/accounts200/'+route,{method:'POST',headers:{Origin:site,Cookie:cookie,'Content-Type':'application/json'},
      body:JSON.stringify(body)});
    return {status:r.status,body:await r.json(),cookie:r.headers.getSetCookie().find(c=>c.startsWith('fp200_session='))};
  }
  try{
    await verifyOrigin(server.address().port);
    assert.equal((await request('guest',{principal},'','https://example.org')).status,403);
    const guest=await request('guest',{principal});
    assert.equal(guest.body.room,room);
    assert(!JSON.stringify(guest).includes(proof));
    const account={name:'Тест',login:'legacy_200',principal,password:token(),recovery:token(),vault:encrypted(),wrapped:encrypted()};
    const preview=async items=>(await request('legacy/verify',{principal,proof,rooms:items})).body.rooms;
    assert.equal((await request('legacy/rooms',{principal,rooms})).status,403);
    assert.deepEqual(await preview(rooms.slice(1)),[]);
    const wrong=[{...rooms[0],proof:token()},rooms[1]];
    assert.deepEqual(await preview(wrong),[]);
    const {principal:newId,ticket:freshTicket}=(await request('fresh',{})).body;
    const fresh={principal:newId,ticket:freshTicket};
    assert.equal((await request('legacy/rooms',{...fresh,principal,rooms})).status,403);
    assert.equal((await request('legacy/rooms',{...fresh,ticket:token(),rooms})).status,403);
    assert.equal((await request('register',{...account,...fresh,principal,rooms:[]})).body.code,'GUEST_PROOF');
    assert.equal((await request('register',{...account,...fresh,proof,rooms})).body.code,'GUEST_PROOF');
    assert.deepEqual((await request('legacy/verify',{...fresh,rooms:wrong})).body.rooms,[]);
    assert.equal((await request('register',{...account,...fresh,rooms:wrong})).body.code,'LEGACY_CHANGED');
    assert.equal(db.prepare('SELECT count(*) n FROM account_guests200').get().n,0);
    console.log('PASS new principal ticket cannot claim another identity or replace room evidence');
    assert.equal((await request('register',{...account,proof,rooms:wrong})).body.code,'LEGACY_CHANGED');
    assert.equal(db.prepare('SELECT count(*) n FROM accounts200').get().n,0);
    assert.equal((await preview(rooms)).length,2);
    db.prepare("INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,'named_200','named_200','Имя')").run(alias);
    assert.deepEqual(await preview(rooms),[]);
    db.prepare('DELETE FROM user_profiles WHERE device_id=?').run(alias);
    const selected=rooms.map(({room,deviceId})=>({room,deviceId}));
    const inspect=async items=>(await request('legacy/rooms',{...fresh,rooms:[],inspect:items})).body.available;
    assert.deepEqual(await inspect(selected),selected);
    assert.deepEqual(await inspect([{room,deviceId:alias}]),[]);
    db.prepare("UPDATE rooms SET mode206='private' WHERE id=3").run();
    assert.deepEqual(await inspect(selected),selected.slice(0,1));
    db.prepare("UPDATE rooms SET mode206=NULL,expires206=1 WHERE id=3").run();
    assert.deepEqual(await inspect(selected),selected.slice(0,1));
    db.prepare("UPDATE rooms SET expires206=NULL WHERE id=3").run();
    db.prepare('UPDATE participants SET access_revoked=1 WHERE room_id=3').run();
    assert.equal((await request('register',{...account,...fresh,rooms:[],selected})).body.code,'LEGACY_CHANGED');
    assert.equal(db.prepare('SELECT count(*) n FROM account_room_imports206').get().n,0);
    assert.deepEqual(await preview(rooms),[]);
    db.prepare('UPDATE participants SET access_revoked=0 WHERE room_id=3').run();
    db.prepare('UPDATE recovery SET recovery_verifier=? WHERE room_id=3').run('changed');
    assert.deepEqual(await preview([rooms[0],{...rooms[1],proof:'changed'}]),[]);
    db.prepare('UPDATE recovery SET recovery_verifier=? WHERE room_id=3').run(rooms[1].proof);
    console.log('PASS guest linking rejects missing, partial, named, revoked and changed ownership evidence');
    db.prepare('UPDATE recovery SET recovery_verifier=? WHERE room_id=1').run('changed');
    assert.equal((await request('register',{...account,proof:'changed'})).body.code,'GUEST_PROOF');
    const registration=await request('register',{...account,proof,rooms});
    assert.equal(registration.status,200);
    assert.match(registration.cookie,/HttpOnly/i);assert.match(registration.cookie,/SameSite=Lax/i);
    const cookie=registration.cookie.split(';')[0];
    const me=await request('me',{},cookie);
    assert.equal(me.body.access.role,'user');
    assert.equal(me.body.principal,principal);
    assert.deepEqual(me.body.linked,[alias]);
    assert.deepEqual(await inspect(selected),[]);
    assert.deepEqual(me.body.imports,[]);
    console.log('PASS exact room checks reject revoked, expired, private and already registered guests');
    const linkedGuest=await request('guest',{principal:alias});
    assert.equal(linkedGuest.body.registered,true);
    assert.equal(linkedGuest.body.canEnroll,false);
    assert.equal((await request('vault',{vault:encrypted(),version:0},cookie)).body.code,'SYNC_CONFLICT');
    const ticket=await request('login',account);
    assert.equal(ticket.cookie,undefined);assert(!ticket.body.vault);
    assert.equal((await request('claim',ticket.body)).body.waiting,true);
    assert.equal((await request('claim',{...ticket.body,recovery:token()})).body.code,'RECOVERY');
    const claim=await request('claim',{...ticket.body,recovery:account.recovery});
    assert.equal(claim.body.principal,principal);
    assert.equal((await request('claim',{...ticket.body,recovery:account.recovery})).body.code,'PAIR_EXPIRED');
    const ws={terminated:false,terminate(){this.terminated=true;}};
    const req={headers:{host:new URL(origin).host,origin,cookie:''},socket:{remoteAddress:'127.0.0.1'}};
    assert.equal(accounts.socket(req,alias,ws),false);
    req.headers.cookie=claim.cookie.split(';')[0];
    assert.equal(accounts.socket(req,alias,ws),true);
    sockets.set(alias,new Set([ws]));
    assert.equal((await request('revoke',{session:claim.body.session,password:account.password},cookie)).status,200);
    assert(ws.terminated);
    assert.equal(accounts.socket(req,alias,ws),false);
    assert.equal((await request('me',{},claim.cookie.split(';')[0])).status,401);
    console.log('PASS legacy enrollment, origin, sessions, version conflict, single-use proof, revocation');
    const guestInfo=(await request('guest',{principal:named,savedRooms:[older]})).body;
    assert.equal(guestInfo.room,latest);
    assert.deepEqual(guestInfo.loginHints,[{room:older,salt:'salt'}]);
    assert(!JSON.stringify(guestInfo).includes(firstKey));
    const source={principal:named,older:[{room:older,proof:firstKey}]};
    const checkLogin=async(login,source)=>(await request('check-login',{login,source})).body;
    assert.equal((await checkLogin('@DeMo',source)).status,'current');
    assert.equal((await checkLogin('demo',{principal:named})).status,'unverified');
    assert.equal((await checkLogin('demo',{principal:alias})).status,'taken');
    assert.equal((await checkLogin('root')).code,'USERNAME_INVALID');
    assert.equal((await checkLogin('a')).status,'free');
    assert.equal((await checkLogin('')).code,'USERNAME_INVALID');
    assert.equal((await checkLogin('abcd')).status,'free');
    const ticket2=(await request('fresh',{})).body;
    const form={...account,...ticket2,rooms:[],login:'@DeMo',source,password:'abc_42'};
    assert.equal((await request('register',{...form,password:'abc_4'})).body.code,'PASSWORD_LENGTH');
    assert.equal((await request('register',{...form,login:'!'})).body.code,'USERNAME_INVALID');
    assert.equal((await request('register',{...form,source:{principal:named}})).body.code,'LOGIN_PROOF');
    db.prepare('UPDATE recovery SET revoked=1 WHERE recovery_verifier=?').run(firstKey);
    assert.equal((await request('register',form)).body.code,'LOGIN_PROOF');
    db.prepare('UPDATE recovery SET revoked=0 WHERE recovery_verifier=?').run(firstKey);
    assert.equal(db.prepare("SELECT device_id FROM user_profiles WHERE username_normalized='demo'").get().device_id,named);
    const accepted=await request('register',form);
    assert.equal(accepted.status,200);assert.equal(accepted.body.login,'demo');
    assert.equal(db.prepare("SELECT device_id FROM user_profiles WHERE username_normalized='demo'").get().device_id,ticket2.principal);
    assert.equal((await checkLogin('demo',source)).status,'taken');
    assert.equal(db.prepare('SELECT count(*) n FROM account_guests200 WHERE principal=?').get(named).n,0);
    const auth=accepted.cookie.split(';')[0];
    const change=await request('password/start',{password:form.password},auth);assert.equal(change.status,200);
    assert.equal((await request('password',{flow:change.body.flow,next:'short'},auth)).body.code,'PASSWORD_LENGTH');
    assert.equal((await request('password',{flow:change.body.flow,next:'pass_6'},auth)).status,200);
    assert.equal((await request('login',{login:'DEMO',password:'pass_6'})).status,200);
    console.log('PASS 1-character login availability, 6-character password, prior username proof, revocation and conflict checks');
    const shortTicket=(await request('fresh',{})).body;
    const shortForm={...account,...shortTicket,rooms:[],login:'a',name:'A',password:'pass_6',challenge:{question:'Q',salt:token()}};
    assert.equal((await request('register',{...shortForm,challenge:{...shortForm.challenge,question:' '}})).body.code,'INVALID_QUESTION');
    const shortAccount=await request('register',shortForm);
    assert.equal(shortAccount.status,200);assert.equal(shortAccount.body.login,'a');
    const shortLogin=await request('login',{login:'a',password:shortForm.password});
    assert.equal(shortLogin.status,200);assert.deepEqual(shortLogin.body.challenge,shortForm.challenge);
    assert.equal((await checkLogin('a')).status,'taken');
    console.log('PASS actual one-character account name, login and control question; empty question rejected');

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
