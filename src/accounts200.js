'use strict';
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const {validatePublicUsername}=require('./username-rules');
const webauthn=require('@simplewebauthn/server');
const scrypt=promisify(crypto.scrypt);
const token=()=>crypto.randomBytes(32).toString('base64url');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&crypto.timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
const isToken=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(s);
const isId=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);
const fail=(status,code)=>{throw Object.assign(new Error(code),{status,code});};
const check=(ok,code='INVALID',status=400)=>{if(!ok)fail(status,code);};
const nameOf=s=>typeof s==='string'?s.trim().slice(0,48):'';
const loginOf=s=>nameOf(s).replace(/^@/,'').toLowerCase();
const lifetime=90*86400000;
const encrypted=(text,max=750000)=>typeof text==='string'&&text.length<=max&&/^[a-zA-Z0-9_-]{16}\.[a-zA-Z0-9_-]{24,}$/.test(text);
function installAccounts({app,db,origin,sockets,userBlocks=null}){
  require('./username-server').ensureUsernameProfileSchema(db);
  require('./username-server').ensureUserPrivacySchema(db);
  const sql=s=>db.prepare(s);
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts200(
      id TEXT PRIMARY KEY, principal TEXT NOT NULL UNIQUE, login TEXT NOT NULL UNIQUE,
      salt TEXT NOT NULL, verifier TEXT NOT NULL, recovery TEXT NOT NULL, wrapped TEXT NOT NULL,
      vault TEXT NOT NULL, version INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions200(
      id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, account TEXT NOT NULL REFERENCES accounts200(id),
      label TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_account200 ON sessions200(account);
    CREATE TABLE IF NOT EXISTS credentials200(
      id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts200(id), public_key BLOB NOT NULL,
      counter INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS subscriptions200(endpoint TEXT PRIMARY KEY, session TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS enrollment200(principal TEXT PRIMARY KEY, proof TEXT, room TEXT, salt TEXT);
    CREATE TABLE IF NOT EXISTS account_guests200(
      principal TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts200(id) ON DELETE CASCADE);
    CREATE INDEX IF NOT EXISTS account_guests_owner200 ON account_guests200(account);
    CREATE TABLE IF NOT EXISTS account_room_imports206(
      account TEXT NOT NULL REFERENCES accounts200(id) ON DELETE CASCADE,
      room TEXT NOT NULL, device TEXT NOT NULL, PRIMARY KEY(account,room));
    CREATE TABLE IF NOT EXISTS account_questions206(
      account TEXT PRIMARY KEY REFERENCES accounts200(id) ON DELETE CASCADE,
      question TEXT NOT NULL, salt TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS account_meta200(key TEXT PRIMARY KEY);
  `);
  // Freeze the legacy ownership evidence once. A later room/recovery update must
  // never be able to claim a historical name, list of contacts or membership.
  db.transaction(()=>{
    if(!sql("INSERT OR IGNORE INTO account_meta200 VALUES ('legacy-snapshot')").run().changes)return;
    db.exec(`
      INSERT OR IGNORE INTO enrollment200(principal,proof,room,salt)
        SELECT rec.device_id,rec.recovery_verifier,r.public_id,rec.recovery_salt FROM recovery rec
        JOIN rooms r ON r.id=rec.room_id JOIN participants p ON p.device_id=rec.device_id AND p.room_id=rec.room_id
        WHERE rec.revoked=0 AND p.access_revoked=0 ORDER BY rec.id DESC;
      INSERT OR IGNORE INTO enrollment200(principal)
        SELECT device_id FROM participants UNION SELECT device_id FROM user_profiles
        UNION SELECT device_id FROM user_identities WHERE display_name NOT GLOB 'Гость-[0-9][0-9][0-9][0-9][0-9]';
    `);
  }).immediate();
  // Keep the original enrollment check for the identity. A second, older
  // recovery credential can only carry the existing public name to a fresh ID.
  // Freeze eligible credentials once. Later room creation/rotation cannot add any.
  db.exec(`CREATE TABLE IF NOT EXISTS guest_login_proofs206(
    guest TEXT NOT NULL, login TEXT NOT NULL, room TEXT NOT NULL,
    salt TEXT NOT NULL, proof TEXT NOT NULL, PRIMARY KEY(guest,room))`);
  db.transaction(()=>{
    if(!sql("INSERT OR IGNORE INTO account_meta200 VALUES ('guest-login-snapshot')").run().changes)return;
    db.exec(`INSERT INTO guest_login_proofs206(guest,login,room,salt,proof)
      SELECT u.device_id,u.username_normalized,r.public_id,c.recovery_salt,c.recovery_verifier
      FROM user_profiles u JOIN enrollment200 e ON e.principal=u.device_id
      JOIN recovery c ON c.device_id=u.device_id JOIN rooms r ON r.id=c.room_id
      JOIN participants p ON p.room_id=r.id AND p.device_id=u.device_id
      LEFT JOIN rooms anchor ON anchor.public_id=e.room
      LEFT JOIN recovery a ON a.room_id=anchor.id AND a.device_id=e.principal
      WHERE u.role='user' AND e.room IS NOT NULL AND r.public_id<>e.room
        AND (c.id<a.id OR (a.id IS NULL AND c.created_at<=u.created_at))
        AND c.revoked=0 AND p.access_revoked=0`);
  }).immediate();
  const loginProofs=sql(`SELECT f.room,f.salt,f.proof FROM guest_login_proofs206 f
    JOIN rooms r ON r.public_id=f.room
    JOIN recovery c ON c.room_id=r.id AND c.device_id=f.guest
    JOIN participants p ON p.room_id=r.id AND p.device_id=f.guest
    WHERE f.guest=? AND f.login=? AND c.revoked=0 AND p.access_revoked=0
      AND c.recovery_verifier=f.proof AND c.recovery_salt=f.salt
      AND (r.expires206 IS NULL OR r.expires206>?)`);
  const audit=require('./account-audit200').installAudit(db);
  const roles=require('./account-roles200').installRoles(db,audit);
  const events=require('./system-events-server').createSystemEventStore(db);
  function notify(a,text){
    events.add({deviceId:a.principal,eventType:'account_security',payload:{text}});
  }
  const owner=sql('SELECT id FROM accounts200 WHERE principal=? UNION ALL SELECT account AS id FROM account_guests200 WHERE principal=?');
  const principal={get:id=>owner.get(id,id)};
  const guestIds=sql('SELECT principal FROM account_guests200 WHERE account=? ORDER BY principal').pluck();
  const linked=account=>guestIds.all(account);
  // Scope for the encrypted client snapshot only. Never include these in
  // principal lookup, guest enrollment or permissions for another identity.
  const imports=sql('SELECT room,device AS deviceId FROM account_room_imports206 WHERE account=?');
  const addImport=sql('INSERT INTO account_room_imports206(account,room,device) VALUES(?,?,?)');
  const byLogin=sql('SELECT * FROM accounts200 WHERE login=?');
  const byId=sql('SELECT * FROM accounts200 WHERE id=?');
  const session=sql(`SELECT s.id,s.account,s.seen,s.expires,a.principal,a.login FROM sessions200 s
    JOIN accounts200 a ON a.id=s.account WHERE s.token_hash=? AND s.expires>?`);
  const now=()=>Date.now();
  const {site,problem,sameSite}=require('./account-origin200').accountSites(origin);
  function cookieName(req,kind){return (site(req).startsWith('https:')?'__Host-':'')+'fp200_'+kind;}
  function cookie(req,kind){
    const prefix=cookieName(req,kind)+'=';
    const v=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(prefix))?.slice(prefix.length);
    return isToken(v)?v:'';
  }
  function setCookie(req,res,kind,value){
    res.cookie(cookieName(req,kind),value,{httpOnly:true,sameSite:'lax',secure:site(req).startsWith('https:'),path:'/',maxAge:value?lifetime:0});
  }
  function current(req){
    const raw=cookie(req,'session');
    if(!site(req)||!raw)return null;
    const row=session.get(hash(raw),now());
    if(row&&roles.until(row.account))return null;
    if(row&&now()-row.seen>60000)sql('UPDATE sessions200 SET seen=? WHERE id=?').run(now(),row.id);
    return row;
  }
  function authorized(req){
    const row=current(req);check(row,'SESSION_REQUIRED',401);return row;
  }
  function closeSockets(id,sid){
    for(const ws of sockets.get(id)||[])if(!sid||ws.session200===sid)ws.terminate();
  }
  function revoke(account,id){
    const {principal:id200}=byId.get(account);
    if(!sql('DELETE FROM sessions200 WHERE id=? AND account=?').run(id,account).changes)return;
    const endpoints=sql('SELECT endpoint FROM subscriptions200 WHERE session=?').all(id);
    for(const deviceId of [id200,...linked(account)]){
      for(const {endpoint} of endpoints){
        for(const table of ['push_subscriptions','device_push_subscriptions'])sql('DELETE FROM '+table+' WHERE endpoint=? AND device_id=?').run(endpoint,deviceId);
      }
      closeSockets(deviceId,id);
    }
    sql('DELETE FROM subscriptions200 WHERE session=?').run(id);
    elevated.delete(id);
  }
  function revokeOthers(id,keep=null){
    for(const row of sql('SELECT id FROM sessions200 WHERE account=?').all(id))if(row.id!==keep)revoke(id,row.id);
    for(const [key,p] of pending)if(p.account===id)pending.delete(key);
    for(const [key,c] of challenges)if(c.account===id)challenges.delete(key);
  }
  function issue(req,res,a){
    check(!roles.until(a.id),'ACCOUNT_BLOCKED',403);
    const raw=token(),id=crypto.randomUUID(),ts=now();
    const label=nameOf(req.body.label)||'FPChat';
    sql('INSERT INTO sessions200 VALUES (?,?,?,?,?,?,?)').run(id,hash(raw),a.id,label,ts,ts,ts+lifetime);
    setCookie(req,res,'session',raw);
    req.auditActor=a.id;
    if(req.path!==base+'register')notify(a,'Новый вход в FPChat · '+label+'. Проверьте список устройств в настройках аккаунта.');
    return {session:id,account:a.id,linked:linked(a.id),imports:imports.all(a.id),principal:a.principal,login:a.login,vault:a.vault,version:a.version};
  }
  const question=sql('SELECT question,salt FROM account_questions206 WHERE account=?');
  const freshProfiles=new Map();
  const limits=new Map(),pending=new Map(),challenges=new Map(),elevated=new Map();
  const privileged=new Set(['roles/read','roles/write','support/read','moderation/block','moderation/revoke','announcement','audit/check']);
  const unlocked=s=>elevated.get(s.id)?.until>now();
  function staffGate(s){
    check(roles.allowed(s.account,'accounts.read'),'FORBIDDEN',403);
    check(unlocked(s),'STEP_UP',403);
  }
  function keyGate(s){
    if(roles.get(s.account).level&&sql('SELECT 1 FROM credentials200 WHERE account=?').get(s.account))staffGate(s);
  }
  function limit(key,max,ttl=60000){
    let row=limits.get(key);
    if(!row||row.until<=now()){check(limits.size<20000,'RATE_LIMIT',429);row={n:0,until:now()+ttl};limits.set(key,row);}
    check(++row.n<=max,'RATE_LIMIT',429);
  }
  function cleanup(){
    for(const table of [limits,pending,challenges,elevated,freshProfiles])for(const [key,row] of table)if(row.until<=now())table.delete(key);
    for(const s of sql('SELECT id,account FROM sessions200 WHERE expires<=?').all(now()))revoke(s.account,s.id);
  }
  setInterval(cleanup,30000).unref();
  const base='/api/accounts200/';
  const logged=new Set(['login','register','claim','authorize','vault','logout','revoke','revoke-others','password','reset','passkey/verify','passkey/remove']);
  function record(req,path,success){
    if(!logged.has(path))return;
    const actor=req.auditActor||null;
    const target=actor||(typeof req.body?.login==='string'?byLogin.get(loginOf(req.body.login))?.id:null)||null;
    audit.log(path,actor,target,success);
  }
  function post(path,fn){
    app.post(base+path,async(req,res)=>{
      res.set('Cache-Control','private, no-store');
      try{
        const reason=problem(req);
        if(reason)return res.status(403).json({ok:false,code:'ACCOUNT_ORIGIN',reason});
        check(req.is('application/json')&&req.body&&typeof req.body==='object','JSON_REQUIRED');
        if(!['me','vault','claim','guest'].includes(path))limit('ip:'+req.ip,100);
        req.auditActor=current(req)?.account;
        if(privileged.has(path))staffGate(authorized(req));
        if(path==='claim'&&req.body.recovery)limit('claim:'+req.ip,40);
        if(path==='vault')limit('vault:'+authorized(req).id,100);
        if(['register','login','reset','authorize','passkey/options','passkey/remove','password','roles/write','moderation/block','moderation/revoke','announcement'].includes(path)){
          limit('password:'+req.ip,40);limit('login:'+loginOf(req.body.login||current(req)?.login),14);
        }
        const result=await fn(req,res,req.body);
        if(!result?.waiting)record(req,path,true);
        res.json({ok:true,...result});
      }catch(e){
        if(sameSite(req)&&e.status!==429&&e.code!=='AUDIT_INTEGRITY'){
          try{
            if(privileged.has(path)&&req.auditActor)audit.log(path,req.auditActor,null,false);
            else record(req,path,false);
          }catch{console.error('Account audit unavailable');}
        }
        const known=Number.isInteger(e.status)&&e.status>=400&&e.status<=499;
        if(!known)console.error('Account operation failed',path,e.name,e.code||'');
        res.status(known?e.status:500).json({ok:false,code:known?e.code:'ACCOUNT_ERROR'});
      }
    });
  }
  let hashing=0;
  async function derive(password,salt){
    check(typeof password==='string'&&password.length<=256&&Array.from(password).length>=6,'PASSWORD_LENGTH');
    check(hashing<2,'RATE_LIMIT',429);hashing++;
    try{return (await scrypt(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024})).toString('base64url');}
    finally{hashing--;}
  }
  async function confirm(req,password){
    const s=authorized(req),a=byId.get(s.account);
    check(same(await derive(password,a.salt),a.verifier)&&authorized(req).id===s.id,'CREDENTIALS',403);
    return a;
  }
  function noSession(req){check(!current(req),'ALREADY_SIGNED_IN',409);}
  const legacy=sql('SELECT * FROM enrollment200 WHERE principal=?');
  function owns(req,id,proof){
    const row=legacy.get(id);
    if(!row||!row.proof)return false;
    return row.room?same(row.proof,proof):!!cookie(req,'guest')&&same(row.proof,hash(cookie(req,'guest')));
  }
  const ownerDevices=accountId=>{const row=byId.get(accountId);return row?[row.principal,...linked(accountId)]:[];};
  require('./contacts201').installContacts201({db,post,authorized,current,owns,check,sockets,userBlocks,ownerDevices});
  const profileCards=require('./profile-cards206').installProfileCards({db,post,authorized,current,owns,check,sockets,userBlocks,ownerDevices});
  post('guest',(req,res,b)=>{
    noSession(req);const id=b.principal;check(isId(id));
    const row=legacy.get(id);
    let issued=false;
    if(!row&&!principal.get(id)){
      limit('guest:'+req.ip,40);
      const raw=token();
      // Only a new, empty identity can be enrolled with a browser cookie.
      const occupied=sql(`SELECT 1 FROM participants WHERE device_id=? UNION SELECT 1 FROM user_profiles WHERE device_id=?`).get(id,id);
      if(!occupied){
        sql('INSERT INTO enrollment200(principal,proof) VALUES(?,?)').run(id,hash(raw));
        setCookie(req,res,'guest',raw);issued=true;
      }
    }
    const profile=(row?.room||owns(req,id))&&sql("SELECT username_normalized FROM user_profiles WHERE device_id=? AND role='user'").get(id);
    const username=profile?.username_normalized||'';
    let loginHints=[];
    if(username&&Array.isArray(b.savedRooms)&&!principal.get(id)){
      const saved=new Set(b.savedRooms.slice(0,1024));
      loginHints=loginProofs.all(id,username,now()).filter(x=>saved.has(x.room)).map(({room,salt})=>({room,salt}));
    }
    return {room:row?.room||null,salt:row?.salt||null,username,loginHints,registered:!!principal.get(id),
      canEnroll:issued||!!row?.room||owns(req,id)};
  });
  const guests=require('./account-legacy200').legacyRooms(db,principal,legacy,same,check);
  for(const step of ['rooms','verify'])post('legacy/'+step,(req,res,b)=>{
    noSession(req);limit('legacy:'+req.ip,20);
    check(isId(b.principal)&&!principal.get(b.principal)&&registrationOwner(req,b),'GUEST_PROOF',403);
    const available=step==='rooms'&&b.inspect!==undefined?guests.transferable(b.inspect):undefined;
    return {rooms:guests.examine(b.principal,b.rooms,step==='verify'),available};
  });
  // Allocate a new principal without overwriting the existing guest cookie. An
  // unsuccessful registration must leave the old guest eligible to transfer.
  post('fresh',req=>{
    noSession(req);
    limit('fresh:'+req.ip,15);
    check(freshProfiles.size<10000,'RATE_LIMIT',429);
    const principal=crypto.randomUUID(),ticket=token();
    freshProfiles.set(principal,{proof:hash(ticket),until:now()+180000});
    return {principal,ticket};
  });
  function registrationOwner(req,b){
    if(!b.ticket)return owns(req,b.principal,b.proof);
    // The ticket proves only the new principal. Every additional legacy ID
    // still requires full, independent evidence in guests.examine at commit.
    const row=freshProfiles.get(b.principal);
    return isToken(b.ticket)&&row?.until>now()&&same(row.proof,hash(b.ticket))&&
      !b.proof&&Array.isArray(b.rooms)&&!principal.get(b.principal)&&
      !legacy.get(b.principal)&&!sql('SELECT 1 FROM participants WHERE device_id=? UNION SELECT 1 FROM user_profiles WHERE device_id=?').get(b.principal,b.principal);
  }
  const publicOwner=sql('SELECT device_id,role FROM user_profiles WHERE username_normalized=?');
  function loginStatus(req,login,source){
    const validation=validatePublicUsername(login);
    check(validation.ok&&validation.username===login,'USERNAME_INVALID');
    if(byLogin.get(login))return 'taken';
    const owner=publicOwner.get(login);
    if(!owner)return 'free';
    const id=source?.principal;
    if(owner.role!=='user'||!isId(id)||owner.device_id!==id||principal.get(id))return 'taken';
    if(owns(req,id,source.proof))return 'current';
    if(Array.isArray(source.older)&&source.older.length<=1024){
      const proofs=new Map(source.older.map(x=>[x?.room,x?.proof]));
      if(loginProofs.all(id,login,now()).some(x=>same(x.proof,proofs.get(x.room))))return 'current';
    }
    return 'unverified';
  }
  post('check-login',(req,res,b)=>{
    noSession(req);limit('check-login:'+req.ip,60);
    return {status:loginStatus(req,loginOf(b.login),b.source)};
  });
  post('register',async(req,res,b)=>{
    noSession(req);
    const id=b.principal,login=loginOf(b.login),name=nameOf(b.name);
    check(isId(id)&&name&&isToken(b.recovery)&&encrypted(b.wrapped,250)&&encrypted(b.vault));
    check(validatePublicUsername(login).ok,'USERNAME_INVALID');
    check(b.publishedPhoto===undefined||typeof b.publishedPhoto==='string'&&b.publishedPhoto.length<=90100&&(!b.publishedPhoto||/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(b.publishedPhoto)),'PHOTO_INVALID');
    check(registrationOwner(req,b),'GUEST_PROOF',403);
    if(b.challenge!==undefined){
      const c=b.challenge;
      check(c&&typeof c.question==='string'&&c.question.trim().length>=1&&c.question.length<=100&&
            !/[\x00-\x1f]/.test(c.question)&&isToken(c.salt)&&c.question!==b.password,'INVALID_QUESTION');
    }
    const salt=token(),verifier=await derive(b.password,salt);
    noSession(req);
    const a=db.transaction(()=>{
      const prior=sql('SELECT role,username_normalized FROM user_profiles WHERE device_id=?').get(id);
      check(!prior||prior.role==='user'&&prior.username_normalized===login,'PROFILE_MISMATCH',409);
      check(!principal.get(id)&&registrationOwner(req,b),'GUEST_PROOF',403);
      const source=b.ticket?b.source:{principal:id,proof:b.proof};
      const status=loginStatus(req,login,source);
      check(status!=='unverified','LOGIN_PROOF',409);
      check(status!=='taken','USERNAME_TAKEN',409);
      if(b.source&&b.ticket)check(status==='current','LEGACY_CHANGED',409);
      const extra=b.rooms===undefined?[]:b.rooms;
      const checked=guests.examine(id,extra,true);
      check(checked.length===extra.length,'LEGACY_CHANGED',409);
      const ids=new Set(checked.map(row=>row.deviceId));
      const selected=guests.transferable(b.selected===undefined?[]:b.selected);
      check(selected.length===(b.selected?.length??0),'LEGACY_CHANGED',409);
      if(b.ticket&&status==='current'){
        const moved=sql(`UPDATE user_profiles SET device_id=?,updated_at=datetime('now')
          WHERE device_id=? AND username_normalized=? AND role='user'`).run(id,source.principal,login);
        check(moved.changes===1,'LEGACY_CHANGED',409);
        sql('DELETE FROM guest_login_proofs206 WHERE guest=?').run(source.principal);
      }
      const aid=crypto.randomUUID();
      sql('INSERT INTO accounts200 VALUES (?,?,?,?,?,?,?,?,1,?)').run(aid,id,login,salt,verifier,hash(b.recovery),b.wrapped,b.vault,now());
      if(b.publishedPhoto)sql("INSERT INTO profile_cards206(account,photo,photo_scope,photo_state203) VALUES(?,?,'peers','present')").run(aid,b.publishedPhoto);
      if(b.challenge)sql('INSERT INTO account_questions206 VALUES (?,?,?)').run(aid,b.challenge.question.trim(),b.challenge.salt);
      sql(`INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,?,?,?)
        ON CONFLICT(device_id) DO UPDATE SET display_name=excluded.display_name`).run(id,login,login,name);
      sql(`INSERT INTO user_identities(device_id,display_name) VALUES(?,?)
        ON CONFLICT(device_id) DO UPDATE SET display_name=excluded.display_name`).run(id,name);
      for(const {room,deviceId} of selected){
        if(deviceId!==id&&!ids.has(deviceId))addImport.run(aid,room,deviceId);
      }
      for(const other of ids)sql('INSERT INTO account_guests200(principal,account) VALUES (?,?)').run(other,aid);
      for(const deviceId of [id,...ids]){
        sql('DELETE FROM enrollment200 WHERE principal=?').run(deviceId);
        sql('DELETE FROM guest_login_proofs206 WHERE guest=?').run(deviceId);
        for(const t of ['push_subscriptions','device_push_subscriptions'])sql('DELETE FROM '+t+' WHERE device_id=?').run(deviceId);
      }
      return byId.get(aid);
    }).immediate();
    freshProfiles.delete(id);
    for(const deviceId of [id,...linked(a.id)])closeSockets(deviceId);
    // A clean registration uses an unrelated new identity. Leave the old
    // cookie intact until the browser has installed the replacement profile.
    if(!b.ticket)setCookie(req,res,'guest','');
    if(b.publishedPhoto)profileCards.broadcastCardChange(a.id);
    return issue(req,res,a);
  });
  post('finish-clean',(req,res)=>{
    authorized(req);
    setCookie(req,res,'guest','');
  });
  post('me',req=>{
    const s=authorized(req),a=byId.get(s.account);
    return {hasQuestion:!!question.get(s.account),access:roles.get(s.account),linked:linked(s.account),imports:imports.all(s.account),staffUnlocked:unlocked(s),session:s.id,principal:a.principal,account:a.id,login:a.login,version:a.version,
      vault:req.body.version===a.version?undefined:a.vault,
      devices:sql('SELECT id,label,created,seen,expires FROM sessions200 WHERE account=? AND expires>? ORDER BY seen DESC').all(a.id,now()),
      passkeys:sql('SELECT id,created FROM credentials200 WHERE account=?').all(a.id)};
  });
  post('roles/read',(req,res,b)=>{
    const s=authorized(req);
    check(roles.allowed(s.account,'accounts.roles.read'),'FORBIDDEN',403);
    const t=roles.target(loginOf(b.login));
    roles.requireLower(s.account,t);
    audit.log('roles/read',s.account,t.id);
    return {target:t,roles:roles.options(s.account)};
  });
  post('roles/write',async(req,res,b)=>{
    const s=authorized(req);
    check(roles.allowed(s.account,'accounts.roles.write'),'FORBIDDEN',403);
    await confirm(req,b.password);staffGate(s);
    check(typeof b.previous==='string'&&b.previous&&typeof b.role==='string');
    return {target:roles.assign(s.account,loginOf(b.login),b.role,b.previous)};
  });
  function staff(req,b,permission){
    const session=authorized(req);staffGate(session);
    const actor=session.account;
    check(roles.allowed(actor,permission),'FORBIDDEN',403);
    const t=roles.target(loginOf(b.login));
    roles.requireLower(actor,t);
    return {actor,t};
  }
  post('support/read',(req,res,b)=>{
    const {actor,t}=staff(req,b,'accounts.read');
    audit.log('support/read',actor,t.id);
    const devices=sql('SELECT count(*) n FROM sessions200 WHERE account=? AND expires>?').get(t.id,now()).n;
    return {target:{id:t.id,login:t.login,created:t.created,label:t.label,blockedUntil:t.blockedUntil,devices}};
  });
  post('audit/check',(req,res,b)=>{
    const {actor,t}=staff(req,b,'audit.check');
    check(typeof b.ticket==='string'&&/^[0-9]{1,16}$/.test(b.ticket)&&
      ['login','claim','logout','revoke','revoke-others','password','reset','authorize','vault','roles/write','passkey/verify','moderation/block','moderation/revoke'].includes(b.action));
    limit('checks:'+actor,15);
    return {result:audit.check(actor,t.id,b.action,b.ticket,now()-86400000)};
  });
  post('moderation/revoke',async(req,res,b)=>{
    staff(req,b,'sessions.revoke');await confirm(req,b.password);
    const {actor,t}=staff(req,b,'sessions.revoke');
    db.transaction(()=>{revokeOthers(t.id);audit.log('moderation/revoke',actor,t.id);}).immediate();
  });
  post('moderation/block',async(req,res,b)=>{
    check([0,1,24,168,-1].includes(b.hours));
    const permission=b.hours===-1?'block.permanent':'block.temporary';
    staff(req,b,permission);await confirm(req,b.password);
    db.transaction(()=>{
      const {actor,t}=staff(req,b,permission);
      if(t.blockedUntil===Number.MAX_SAFE_INTEGER)check(roles.allowed(actor,'block.permanent'),'FORBIDDEN',403);
      const until=b.hours===-1?Number.MAX_SAFE_INTEGER:now()+b.hours*3600000;
      if(!b.hours)sql('DELETE FROM account_blocks200 WHERE account=?').run(t.id);
      else{
        sql('INSERT OR REPLACE INTO account_blocks200 VALUES(?,?)').run(t.id,until);
        revokeOthers(t.id);
      }
      audit.log('moderation/block',actor,t.id,true,{hours:b.hours});
    }).immediate();
  });
  post('announcement',async(req,res,b)=>{
    const actor=authorized(req).account;
    check(roles.allowed(actor,'announcements.send'),'FORBIDDEN',403);
    check(typeof b.text==='string'&&b.text.trim().length>0&&b.text.length<=500);
    limit('news:'+actor,3);
    await confirm(req,b.password);staffGate(authorized(req));
    check(roles.allowed(actor,'announcements.send'),'FORBIDDEN',403);
    const targets=sql('SELECT principal FROM accounts200').all();
    db.transaction(()=>{
      for(const t of targets)events.add({deviceId:t.principal,eventType:'account_announcement',payload:{text:b.text.trim()}});
      audit.log('announcement',actor,null,true,{count:targets.length});
    }).immediate();
    return {count:targets.length};
  });
  post('vault',(req,res,b)=>{
    const s=authorized(req);check(encrypted(b.vault)&&Number.isSafeInteger(b.version));
    const info=sql('UPDATE accounts200 SET vault=?,version=version+1 WHERE id=? AND version=?').run(b.vault,s.account,b.version);
    check(info.changes,'SYNC_CONFLICT',409);
    return {version:b.version+1};
  });
  post('logout',(req,res)=>{
    const s=authorized(req);revoke(s.account,s.id);setCookie(req,res,'session','');
  });
  post('revoke',(req,res,b)=>{
    const s=authorized(req);check(s.id!==b.session&&isId(b.session));
    check(sql('SELECT 1 FROM sessions200 WHERE account=? AND id=?').get(s.account,b.session),'NO_SESSION',404);
    revoke(s.account,b.session);
  });
  post('revoke-others',req=>{
    const s=authorized(req);revokeOthers(s.account,s.id);
  });
  // No usable chat session is issued by a first factor. Only claim() may
  // complete this short-lived grant after the key handoff or recovery proof.
  function startPair(a,method='qr'){
    if(a)check(!roles.until(a.id),'ACCOUNT_BLOCKED',403);
    check(pending.size<10000,'RATE_LIMIT',429);
    const id=token(),poll=token();
    pending.set(id,{method,poll:hash(poll),account:a?.id,verifier:a?.verifier,until:now()+180000});
    return {id,poll,...(a?{challenge:question.get(a.id)}:{})};
  }
  function pair(b){
    const p=pending.get(b.id);
    check(p&&p.until>now(),'PAIR_EXPIRED',410);
    return p;
  }
  post('login',async(req,res,b)=>{
    noSession(req);
    const a=byLogin.get(loginOf(b.login)),v=await derive(b.password,a?.salt||token());
    check(a&&same(v,a.verifier)&&byId.get(a.id).verifier===v,'CREDENTIALS',403);
    return startPair(a,'password');
  });
  post('pair',req=>{noSession(req);return startPair(null);});
  post('authorize',async(req,res,b)=>{
    const a=await confirm(req,b.password),p=pair(b);
    check(!p.sealed&&(!p.account||p.account===a.id)&&encrypted(b.sealed,250),'WRONG_PAIR',409);
    p.account=a.id;p.sealed=b.sealed;p.verifier=a.verifier;p.issuer=current(req).id;
  });
  post('claim',(req,res,b)=>{
    noSession(req);
    const p=pair(b);check(isToken(b.poll)&&same(hash(b.poll),p.poll),'PAIR_EXPIRED',410);
    if(!p.sealed&&!b.recovery)return {waiting:true};
    const a=p.account&&byId.get(p.account);
    check(a&&a.verifier===p.verifier,'PAIR_EXPIRED',410);
    if(p.sealed)check(sql('SELECT 1 FROM sessions200 WHERE id=? AND account=? AND expires>?').get(p.issuer,a.id,now()),'PAIR_EXPIRED',410);
    else {
      const counter='answer:'+a.id;
      const attempts=limits.get(counter);
      if(attempts?.until>now()&&attempts.n>=6)fail(429,'RATE_LIMIT');
      if(!isToken(b.recovery)||!same(hash(b.recovery),a.recovery)){
        if(question.get(a.id))limit(counter,6,180000);
        fail(403,'RECOVERY');
      }
      limits.delete(counter);
    }
    pending.delete(b.id);
    return {...issue(req,res,a),sealed:p.sealed,wrapped:p.sealed?undefined:a.wrapped};
  });
  post('reset',async(req,res,b)=>{
    noSession(req);
    const a=byLogin.get(loginOf(b.login));
    // A secret answer can only unlock a short-lived, authenticated login.
    // Never use it as a password reset or an administrative override.
    check(a&&!question.get(a.id)&&isToken(b.recovery)&&same(hash(b.recovery),a.recovery),'RECOVERY',403);
    check(!roles.until(a.id),'ACCOUNT_BLOCKED',403);
    const salt=token(),v=await derive(b.password,salt);
    check(byId.get(a.id).verifier===a.verifier,'RETRY',409);
    sql('UPDATE accounts200 SET salt=?,verifier=? WHERE id=?').run(salt,v,a.id);
    // Recovery of the vault does not reset the employee's independent factor.
    if(!roles.get(a.id).level)sql('DELETE FROM credentials200 WHERE account=?').run(a.id);
    revokeOthers(a.id);
    return {...issue(req,res,byId.get(a.id)),wrapped:a.wrapped};
  });

  post('password',async(req,res,b)=>{
    const a=await confirm(req,b.password),sid=authorized(req).id;
    const salt=token(),v=await derive(b.next,salt);
    check(authorized(req).id===sid&&byId.get(a.id).verifier===a.verifier,'RETRY',409);
    sql('UPDATE accounts200 SET salt=?,verifier=? WHERE id=?').run(salt,v,a.id);
    revokeOthers(a.id,sid);
  });
  post('passkey/options',async(req,res,b)=>{
    const enroll=b.action==='register',elevate=b.action==='elevate';
    if(!enroll&&!elevate)noSession(req);
    const a=enroll||elevate?await confirm(req,b.password):byLogin.get(loginOf(b.login));
    if(enroll)keyGate(authorized(req));
    if(elevate)check(roles.allowed(a.id,'accounts.read'),'FORBIDDEN',403);
    const rpID=new URL(site(req)).hostname;
    const credentials=a?sql('SELECT id FROM credentials200 WHERE account=?').all(a.id):[];
    check(challenges.size<10000,'RATE_LIMIT',429);
    const options=enroll?await webauthn.generateRegistrationOptions({
      rpName:'FPChat',rpID,userID:Buffer.from(a.id),userName:a.login,
      attestationType:'none',authenticatorSelection:{residentKey:'preferred',userVerification:'required'},
      excludeCredentials:credentials
    }):await webauthn.generateAuthenticationOptions({rpID,userVerification:'required',
      allowCredentials:credentials.length?credentials:[{id:token()}]});
    const id=token();
    challenges.set(id,{challenge:options.challenge,account:a?.id,verifier:a?.verifier,
      elevate,session:enroll||elevate?authorized(req).id:null,until:now()+120000,origin:site(req)});
    return {id,options};
  });
  post('passkey/verify',async(req,res,b)=>{
    const c=challenges.get(b.id);
    challenges.delete(b.id);
    check(c&&c.until>now()&&c.account&&c.origin===site(req),'PASSKEY',403);
    const a=byId.get(c.account);
    const opts={response:b.response,expectedChallenge:c.challenge,expectedOrigin:c.origin,
      expectedRPID:new URL(c.origin).hostname,requireUserVerification:true};
    try{
      if(c.session&&!c.elevate){
        const result=await webauthn.verifyRegistrationResponse(opts);
        check(result.verified&&authorized(req).id===c.session&&byId.get(a.id).verifier===c.verifier);
        keyGate(authorized(req));
        const key=result.registrationInfo.credential;
        sql('INSERT INTO credentials200 VALUES (?,?,?,?,?)').run(key.id,a.id,Buffer.from(key.publicKey),key.counter,now());
        return;
      }
      if(c.elevate)check(authorized(req).id===c.session);
      else noSession(req);
      const cred=sql('SELECT * FROM credentials200 WHERE account=? AND id=?').get(a.id,b.response.id);
      check(cred);
      const result=await webauthn.verifyAuthenticationResponse({...opts,
        credential:{id:cred.id,publicKey:new Uint8Array(cred.public_key),counter:cred.counter}});
      check(result.verified&&byId.get(a.id).verifier===c.verifier);
      check(sql('UPDATE credentials200 SET counter=? WHERE id=? AND counter=?').run(result.authenticationInfo.newCounter,cred.id,cred.counter).changes);
      if(c.elevate){
        check(authorized(req).id===c.session&&roles.allowed(a.id,'accounts.read'));
        elevated.set(c.session,{until:now()+300000});
        return {staffUnlocked:true};
      }
      return startPair(a,'passkey');
    }catch{fail(403,'PASSKEY');}
  });
  post('passkey/remove',async(req,res,b)=>{
    await confirm(req,b.password);
    const s=authorized(req);
    keyGate(s);
    if(roles.get(s.account).level)check(sql('SELECT count(*) n FROM credentials200 WHERE account=?').get(s.account).n>1,'LAST_KEY',409);
    check(typeof b.id==='string'&&b.id.length<=1500);
    sql('DELETE FROM credentials200 WHERE id=? AND account=?').run(b.id,s.account);
    for(const {id} of sql('SELECT id FROM sessions200 WHERE account=?').all(s.account))elevated.delete(id);
    for(const [key,p] of pending)if(p.account===s.account&&p.method==='passkey')pending.delete(key);
  });

  // Every legacy handler still receives the stable participant id. Registered
  // principals additionally require the session cookie on every transport.
  function guard(req,res,next){
    const actor=[req.query?.deviceId,req.body?.deviceId,req.body?.senderDeviceId];
    if(/\/chat-requests\//i.test(req.path))actor.push(req.body?.targetDeviceId);
    if(Array.isArray(req.body?.deviceIds))actor.push(...req.body.deviceIds);
    for(const raw of actor){
      if(raw==null)continue;
      if(typeof raw!=='string'||raw.length>64||raw!==raw.trim()||raw.includes('\0'))
        return res.status(400).json({ok:false,code:'INVALID_DEVICE'});
      const account=principal.get(raw);
      if(!account)continue;
      const s=current(req);
      if(s?.account!==account.id||(req.method!=='GET'&&req.method!=='HEAD'&&!sameSite(req)))
        return res.status(401).json({ok:false,code:'SESSION_REQUIRED'});
      if(/^\/(?:api\/)?profile\/username\/?$/i.test(req.path)&&['PUT','DELETE'].includes(req.method))
        return res.status(409).json({ok:false,code:'LOGIN_FIXED',error:'Логин аккаунта закреплён'});
      if(/^\/(?:api\/)?push\//i.test(req.path)&&typeof req.body?.subscription?.endpoint==='string'){
        const endpoint=req.body.subscription.endpoint;
        res.once('finish',()=>{
          if(res.statusCode===200)sql('INSERT OR REPLACE INTO subscriptions200 VALUES (?,?)').run(endpoint,s.id);
        });
      }
    }
    next();
  }
  function socket(req,id,ws){
    const account=principal.get(id);
    if(!account)return true;
    const s=current(req);
    if(!sameSite(req)||s?.account!==account.id)return false;
    ws.session200=s.id;ws.expires200=s.expires;
    return true;
  }
  return {guard,socket};
}
module.exports={installAccounts};
