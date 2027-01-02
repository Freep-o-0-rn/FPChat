'use strict';
const originals206=require('./avatar-original206');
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
const day218=86400000, lifetime=180*day218, maxLifetime218=365*day218;
const idleOptions218=[7,30,90,180];
const encrypted=(text,max=750000)=>typeof text==='string'&&text.length<=max&&/^[a-zA-Z0-9_-]{16}\.[a-zA-Z0-9_-]{24,}$/.test(text);
function installAccounts({app,db,origin,sockets,userBlocks=null,roomQueries=null}){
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
      counter INTEGER NOT NULL, created INTEGER NOT NULL, name TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS subscriptions200(endpoint TEXT PRIMARY KEY, session TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS parked_sessions204(session TEXT PRIMARY KEY, token_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS session_security204(
      session TEXT PRIMARY KEY, salt TEXT, verifier TEXT, failures INTEGER NOT NULL DEFAULT 0,
      biometric INTEGER NOT NULL DEFAULT 0, app_lock INTEGER NOT NULL DEFAULT 0, timeout INTEGER NOT NULL DEFAULT 0);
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
  db.exec(`CREATE TABLE IF NOT EXISTS session_meta218(
    session TEXT PRIMARY KEY, active INTEGER NOT NULL, rotation INTEGER NOT NULL,
    previous TEXT, previous_until INTEGER NOT NULL DEFAULT 0,
    kind TEXT, os TEXT, browser TEXT, mode TEXT, build TEXT, country TEXT);
    CREATE INDEX IF NOT EXISTS session_previous218 ON session_meta218(previous);
    CREATE TABLE IF NOT EXISTS account_policy218(account TEXT PRIMARY KEY, days INTEGER NOT NULL);`);
  require('./push-channels230').ensurePushChannels230(db);
  // Existing active credentials retain their session IDs. Start the new idle
  // clock at migration, rather than expiring devices using legacy polling timestamps.
  db.transaction(()=>{
    const ts=Date.now();
    if(!sql("INSERT OR IGNORE INTO account_meta200 VALUES ('sessions218')").run().changes)return;
    sql('INSERT OR IGNORE INTO session_meta218(session,active,rotation) SELECT id,?,0 FROM sessions200 WHERE expires>?').run(ts,ts);
    sql('UPDATE sessions200 SET expires=MIN(created+?,?) WHERE expires>?').run(maxLifetime218,ts+lifetime,ts);
  }).immediate();
  // 210: additive migration; preserve existing credential IDs, public keys and counters.
  function nextCredentialName210(account){
    const existing=sql('SELECT name FROM credentials200 WHERE account=?').all(account).filter(x=>x.name);
    const names=new Set(existing.map(x=>x.name));
    let n=existing.length+1;while(names.has('Пользователь '+n))n++;
    return 'Пользователь '+n;
  }
  db.transaction(()=>{
    if(!sql('PRAGMA table_info(credentials200)').all().some(c=>c.name==='name'))
      db.exec("ALTER TABLE credentials200 ADD COLUMN name TEXT NOT NULL DEFAULT ''");
    for(const key of sql("SELECT id,account FROM credentials200 WHERE name='' ORDER BY created,id").all())
      sql('UPDATE credentials200 SET name=? WHERE id=?').run(nextCredentialName210(key.account),key.id);
    // Repair legacy states where the last key had already been removed.
    sql('UPDATE session_security204 SET biometric=0 WHERE biometric=1 AND session IN (SELECT s.id FROM sessions200 s WHERE NOT EXISTS (SELECT 1 FROM credentials200 c WHERE c.account=s.account))').run();
  }).immediate();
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
  function notify(a,text,sessionId){
    events.add({deviceId:a.principal,eventType:'account_security',payload:{text,...(sessionId?{sessionId}: {})}});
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
  const session=sql(`SELECT s.*,a.principal,a.login FROM sessions200 s
    JOIN accounts200 a ON a.id=s.account LEFT JOIN session_meta218 m ON m.session=s.id
    WHERE (s.token_hash=? OR (m.previous=? AND m.previous_until>?)) AND s.expires>?`);
  const policy218=account=>sql('SELECT days FROM account_policy218 WHERE account=?').get(account)?.days||90;
  const meta218=id=>sql('SELECT * FROM session_meta218 WHERE session=?').get(id);
  function expired218(s,ts=now()){
    return s.expires<=ts||ts-(meta218(s.id)?.active??s.seen)>=policy218(s.account)*day218;
  }
  function deviceInfo218(req){
    const {os,browser,country}=pairDevice(req),ua=String(req.headers['user-agent']||''),d=req.body?.device218||{};
    const kind=os==='iPad'||(os==='Android'&&!/Mobile/i.test(ua))||(os==='macOS'&&d.tablet===true)?'tablet':
      os==='iPhone'||os==='Android'?'phone': ['Windows','macOS','Linux'].includes(os)?'desktop':'unknown';
    return [kind,kind==='tablet'&&os==='macOS'?'iPadOS':os,browser,['pwa','browser'].includes(d.mode)?d.mode:null,typeof d.build==='string'&&/^\d{1,5}(?:\.\d{1,3})?$/.test(d.build)?d.build:null,country];
  }
  function updateMeta218(req,id){
    const [kind,os,browser,mode,build,country]=deviceInfo218(req);
    sql('UPDATE session_meta218 SET kind=?,os=?,browser=?,mode=COALESCE(?,mode),build=COALESCE(?,build),country=COALESCE(?,country) WHERE session=?').run(kind,os,browser,mode,build,country,id);
  }
  function devices218(account){
    return sql(`SELECT s.id,s.label,s.created,s.seen,s.expires,m.kind,m.os,m.browser,m.mode,m.build,m.country
      FROM sessions200 s LEFT JOIN session_meta218 m ON m.session=s.id WHERE s.account=? ORDER BY s.seen DESC`).all(account)
      .filter(s=>!expired218({...s,account}));
  }
  const now=()=>Date.now();
  const rotated218=new Map();
  const {site,problem,sameSite}=require('./account-origin200').accountSites(origin);
  function cookieName(req,kind){return (site(req).startsWith('https:')?'__Host-':'')+'fp200_'+kind;}
  function cookie(req,kind){
    const prefix=cookieName(req,kind)+'=';
    const v=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(prefix))?.slice(prefix.length);
    return isToken(v)?v:'';
  }
  function setCookie(req,res,kind,value){
    res.cookie(cookieName(req,kind),value,{httpOnly:true,sameSite:'lax',secure:site(req).startsWith('https:'),path:'/',maxAge:value?(kind==='guest'?90*day218:lifetime):0});
  }
  function current(req){
    const raw=cookie(req,'session');
    if(!site(req)||!raw)return null;
    const digest=hash(raw),ts=now(),row=session.get(digest,digest,ts,ts);
    if(row&&expired218(row,ts)){revoke(row.account,row.id);return null;}
    if(row&&roles.until(row.account))return null;
    return row;
  }
  function authorized(req){
    const row=current(req);check(row,'SESSION_REQUIRED',401);return row;
  }
  function closeSockets(id,sid){
    for(const ws of sockets.get(id)||[])if(!sid||ws.session200===sid)ws.terminate();
  }
  function detachChannels(account,id){
    const {principal:id200}=byId.get(account);
    const endpoints=sql('SELECT endpoint FROM subscriptions200 WHERE session=?').all(id);
    for(const deviceId of [id200,...linked(account)]){
      for(const {endpoint} of endpoints){
        for(const table of ['push_subscriptions','device_push_subscriptions'])sql('DELETE FROM '+table+' WHERE endpoint=? AND device_id=?').run(endpoint,deviceId);
      }
      closeSockets(deviceId,id);
    }
    sql("DELETE FROM push_room_channels230 WHERE endpoint IN (SELECT endpoint FROM push_channels230 WHERE kind='account' AND credential=?)").run(id);
    sql("DELETE FROM push_channels230 WHERE kind='account' AND credential=?").run(id);
    sql('DELETE FROM subscriptions200 WHERE session=?').run(id);
    elevated.delete(id);rotated218.delete(id);
    for(const [key,p] of pending)if(p.issuer===id)pending.delete(key);
    for(const [key,c] of challenges)if(c.session===id)challenges.delete(key);
    for(const [key,c] of approvals)if(c.session===id)approvals.delete(key);
    for(const [key,c] of passwordFlows210)if(c.session===id)passwordFlows210.delete(key);
  }
  function revoke(account,id){
    if(!sql('DELETE FROM sessions200 WHERE id=? AND account=?').run(id,account).changes)return;
    sql('DELETE FROM parked_sessions204 WHERE session=?').run(id);
    sql('DELETE FROM session_security204 WHERE session=?').run(id);
    sql('DELETE FROM session_meta218 WHERE session=?').run(id);
    detachChannels(account,id);
  }
  function revokeOthers(id,keep=null){
    for(const row of sql('SELECT id FROM sessions200 WHERE account=?').all(id))if(row.id!==keep)revoke(id,row.id);
    for(const [key,p] of pending)if(p.account===id)pending.delete(key);
    for(const [key,c] of challenges)if(c.account===id)challenges.delete(key);
    for(const [key,c] of approvals)if(c.account===id)approvals.delete(key);
    for(const [key,c] of passwordFlows210)if(c.account===id)passwordFlows210.delete(key);
  }
  function issue(req,res,a){
    check(!roles.until(a.id),'ACCOUNT_BLOCKED',403);
    const raw=token(),id=crypto.randomUUID(),ts=now();
    const label=nameOf(req.body.label)||'FPChat';
    sql('INSERT INTO sessions200 VALUES (?,?,?,?,?,?,?)').run(id,hash(raw),a.id,label,ts,ts,ts+lifetime);
    sql('INSERT INTO session_meta218(session,active,rotation) VALUES(?,?,?)').run(id,ts,ts);
    updateMeta218(req,id);
    setCookie(req,res,'session',raw);
    req.auditActor=a.id;
    if(req.path!==base+'register')notify(a,'Новый вход в FPChat · '+label+'. Проверьте список устройств в настройках аккаунта.',id);
    return {session:id,account:a.id,linked:linked(a.id),imports:imports.all(a.id),principal:a.principal,login:a.login,vault:a.vault,version:a.version};
  }
  const question=sql('SELECT question,salt FROM account_questions206 WHERE account=?');
  const freshProfiles=new Map();
  const limits=new Map(),pending=new Map(),challenges=new Map(),elevated=new Map(),approvals=new Map(),passwordFlows210=new Map();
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
    for(const table of [limits,pending,challenges,elevated,freshProfiles,approvals,passwordFlows210,rotated218])for(const [key,row] of table)if(row.until<=now())table.delete(key);
    const ts=now();
    for(const s of sql(`SELECT s.id,s.account FROM sessions200 s LEFT JOIN session_meta218 m ON m.session=s.id
      LEFT JOIN account_policy218 p ON p.account=s.account WHERE s.expires<=? OR COALESCE(m.active,s.seen)+COALESCE(p.days,90)*?<=?`).all(ts,day218,ts))revoke(s.account,s.id);
    sql('UPDATE session_meta218 SET previous=NULL,previous_until=0 WHERE previous IS NOT NULL AND previous_until<=?').run(ts);
  }
  setInterval(cleanup,30000).unref();
  const base='/api/accounts200/';
  const logged=new Set(['login','register','claim','authorize','vault','logout','revoke','revoke-others','devices218/rename','devices218/policy','password','password/start','password/confirm','reset','passkey/verify','passkey/remove','passkey/rename','security204/prepare-pin','security204/config','security204/unlock','pair/reject','accounts204/park','accounts204/resume']);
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
        if(path.startsWith('groups230/'))limit('groups230-ip:'+req.ip,1200);
        else if(!['me','vault','claim','guest'].includes(path))limit('ip:'+req.ip,100);
        req.auditActor=current(req)?.account;
        if(privileged.has(path))staffGate(authorized(req));
        if(path==='claim'&&req.body.recovery)limit('claim:'+req.ip,40);
        if(path==='vault')limit('vault:'+authorized(req).id,100);
        if(['register','login','reset','authorize','passkey/options','passkey/remove','password','password/start','password/confirm','roles/write','moderation/block','moderation/revoke','announcement'].includes(path)){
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
  const avatarProofs213=require('./avatar-room-proofs213').installAvatarRoomProofs213(db);
  require('./stickers221').installStickers221({app,db,post,authorized,current,check,staffGate,roles,audit});
  const contacts201=require('./contacts201').installContacts201({db,post,authorized,current,owns,check,sockets,userBlocks,ownerDevices,avatarProofs213});
  const profileCards=require('./profile-cards206').installProfileCards({db,post,authorized,current,owns,check,sockets,userBlocks,ownerDevices});
  // Group transport and permissions are isolated from legacy rooms.
  let notifyGroupMessage230=null;
  const groups230=require('./groups230').installGroups230({db,roomQueries,contacts201,post,current,owns,check,confirm,ownerDevices,userBlocks,sockets,limit,
    notifyGroupMessage:event=>notifyGroupMessage230?.(event),enabled:process.env.FPCHAT_GROUPS230_DEV==='1'});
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
      canEnroll:issued||!!row?.room||owns(req,id),groups230:owns(req,id)&&!row?.room?groups230?.guestGroupCount(id)||0:0};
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
    check(b.original206===undefined||!!b.publishedPhoto&&originals206.validOriginal(b.original206),'PHOTO_INVALID');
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
      // The old login was proved above, but a proof for one room must never
      // establish a global alias. Bind selected rooms only when the original
      // identity (cookie/anchor) or that exact frozen room was verified.
      const verifiedRoomClaims213=new Set();
      if(b.ticket&&status==='current'){
        const ownSource=owns(req,source.principal,source.proof);
        const supplied=new Map((Array.isArray(source.older)&&source.older.length<=1024?source.older:[]).map(x=>[x?.room,x?.proof]));
        const proved=new Set(loginProofs.all(source.principal,login,now()).filter(x=>same(x.proof,supplied.get(x.room))).map(x=>x.room));
        for(const {room,deviceId} of selected)
          if(deviceId===source.principal&&(ownSource||proved.has(room)))verifiedRoomClaims213.add(room);
        avatarProofs213.retain(source.principal);
        const moved=sql(`UPDATE user_profiles SET device_id=?,updated_at=datetime('now')
          WHERE device_id=? AND username_normalized=? AND role='user'`).run(id,source.principal,login);
        check(moved.changes===1,'LEGACY_CHANGED',409);
        sql('DELETE FROM guest_login_proofs206 WHERE guest=?').run(source.principal);
      }
      // Room-specific proofs never transfer a second guest's group identity.
      const hasGroupState=p=>groups230?.hasGroupIdentity(p)||(
        sql("SELECT 1 FROM sqlite_master WHERE type='table' AND name='group_identities230'").get()&&
        !!sql('SELECT 1 FROM group_identities230 WHERE principal=? UNION SELECT 1 FROM group_members230 WHERE principal=? UNION SELECT 1 FROM group_requests230 WHERE principal=?').get(p,p,p));
      for(const other of ids)check(!hasGroupState(other),'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
      if(!b.ticket&&hasGroupState(id)){
        check(groups230&&!legacy.get(id)?.room&&owns(req,id),'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
        groups230.upgradeGuest(id,b.groupUpgrade230,true);
      }else check(b.groupUpgrade230===undefined,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
      const aid=crypto.randomUUID();
      sql('INSERT INTO accounts200 VALUES (?,?,?,?,?,?,?,?,1,?)').run(aid,id,login,salt,verifier,hash(b.recovery),b.wrapped,b.vault,now());
      if(b.publishedPhoto)sql("INSERT INTO profile_cards206(account,photo,photo_scope,photo_state203) VALUES(?,?,'peers','present')").run(aid,b.publishedPhoto);
      if(b.original206)originals206.writeProfile(db,aid,b.publishedPhoto,b.original206);
      if(b.challenge)sql('INSERT INTO account_questions206 VALUES (?,?,?)').run(aid,b.challenge.question.trim(),b.challenge.salt);
      sql(`INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,?,?,?)
        ON CONFLICT(device_id) DO UPDATE SET display_name=excluded.display_name`).run(id,login,login,name);
      sql(`INSERT INTO user_identities(device_id,display_name) VALUES(?,?)
        ON CONFLICT(device_id) DO UPDATE SET display_name=excluded.display_name`).run(id,name);
      for(const {room,deviceId} of selected){
        if(deviceId!==id&&!ids.has(deviceId)){
          addImport.run(aid,room,deviceId);
          if((verifiedRoomClaims213.has(room)||owns(req,deviceId))&&
              sql("SELECT 1 FROM rooms WHERE public_id=? AND status='open' AND COALESCE(mode206,'') NOT LIKE 'private%'").get(room))
            sql('INSERT OR IGNORE INTO avatar_room_claims203(account,room,device) VALUES(?,?,?)').run(aid,room,deviceId);
        }
      }
      for(const other of ids)sql('INSERT INTO account_guests200(principal,account) VALUES (?,?)').run(other,aid);
      for(const deviceId of [id,...ids]){
        sql('DELETE FROM push_room_channels230 WHERE endpoint IN (SELECT endpoint FROM push_channels230 WHERE principal=?)').run(deviceId);
        sql('DELETE FROM push_channels230 WHERE principal=?').run(deviceId);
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
  post('me',(req,res)=>{
    const s=authorized(req),a=byId.get(s.account);
    restoreRotation218(req,res,s);
    if(req.body.device218)updateMeta218(req,s.id);
    return {security204:securityInfo(s),hasQuestion:!!question.get(s.account),access:roles.get(s.account),linked:linked(s.account),imports:imports.all(s.account),staffUnlocked:unlocked(s),session:s.id,principal:a.principal,account:a.id,login:a.login,version:a.version,
      vault:req.body.version===a.version?undefined:a.vault,
      devices:devices218(a.id),idleDays218:policy218(a.id),trustedKeys218:!!sql('SELECT 1 FROM credentials200 WHERE account=? AND created<?').get(s.account,s.created),
      passkeys:sql('SELECT id,created,name FROM credentials200 WHERE account=? ORDER BY created,id').all(a.id)};
  });
  function restoreRotation218(req,res,s){
    const rotation=rotated218.get(s.id);
    if(rotation?.until>now()&&same(rotation.previous,hash(cookie(req,'session')))&&same(s.token_hash,hash(rotation.raw)))
      setCookie(req,res,'session',rotation.raw);
  }
  // Explicit foreground interaction, not /me polling, push or WS heartbeats.
  post('activity218',(req,res,b)=>{
    const s=authorized(req);check(b.session===s.id,'SESSION_REQUIRED',401);
    const ts=now(),m=meta218(s.id);
    restoreRotation218(req,res,s);
    if(!m||ts-m.active>=60000||s.seen<m.active){
      sql('INSERT INTO session_meta218(session,active,rotation) VALUES(?,?,0) ON CONFLICT(session) DO UPDATE SET active=excluded.active').run(s.id,ts);
      sql('UPDATE sessions200 SET seen=? WHERE id=?').run(ts,s.id);
    }
    // Rotate only with the current bearer. A short grace covers in-flight HTTP
    // requests, never a second rotation or a parked/revoked session.
    if(ts-(m?.rotation||0)>=30*day218&&same(s.token_hash,hash(cookie(req,'session')))){
      const raw=token(),expiry=Math.min(ts+lifetime,s.created+maxLifetime218);
      db.transaction(()=>{
        sql('UPDATE sessions200 SET token_hash=?,expires=? WHERE id=?').run(hash(raw),expiry,s.id);
        sql('UPDATE session_meta218 SET rotation=?,previous=?,previous_until=? WHERE session=?').run(ts,s.token_hash,ts+30000,s.id);
      }).immediate();
      rotated218.set(s.id,{previous:s.token_hash,raw,until:ts+30000});
      setCookie(req,res,'session',raw);
      for(const id of [s.principal,...linked(s.account)])for(const ws of sockets.get(id)||[])if(ws.session200===s.id)ws.expires200=expiry;
    }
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
      ['login','claim','logout','revoke','revoke-others','devices218/rename','devices218/policy','password','reset','authorize','vault','roles/write','passkey/verify','moderation/block','moderation/revoke'].includes(b.action));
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
  // PIN is an additional factor for an existing, server-verified session, never an account login.
  const securityRow=sql('SELECT * FROM session_security204 WHERE session=?');
  const validPin=pin=>typeof pin==='string'&&/^\d{4}$/.test(pin);
  const weakPin=pin=>/^(\d)\1{3}$/.test(pin)||['1234','4321','0123','3210','1122','1212','2580','0000'].includes(pin);
  function securityInfo(s){
    const row=securityRow.get(s.id);
    return {hasPin:!!row?.verifier,pinLocked:(row?.failures||0)>=5,
      biometric:!!row?.biometric,appLock:!!row?.app_lock,timeout:row?.timeout??0};
  }
  function verifyPin(s,pin){
    const r=securityRow.get(s.id);
    check(r?.verifier,'PIN_SETUP',403);
    check(r.failures<5,'PIN_LOCKED',429);
    // Failures are durable, per session; IP changes and server restarts cannot reset the counter.
    if(!validPin(pin)||!same(audit.pinVerifier(s.id,r.salt,pin),r.verifier)){
      sql('UPDATE session_security204 SET failures=failures+1 WHERE session=?').run(s.id);
      fail(r.failures+1>=5?429:403,r.failures+1>=5?'PIN_LOCKED':'PIN_INVALID');
    }
    sql('UPDATE session_security204 SET failures=0 WHERE session=?').run(s.id);
  }
  function consumeApproval(s,b,purpose,pairId=null){
    const grant=approvals.get(b.approval);
    check(grant&&grant.until>now()&&grant.session===s.id&&grant.account===s.account&&
      grant.purpose===purpose&&grant.pairId===pairId,'STEP_UP',403);
    approvals.delete(b.approval);
  }
  function securityProof(s,b,purpose,pairId=null){
    if(b.approval)consumeApproval(s,b,purpose,pairId);
    else verifyPin(s,b.pin);
  }
  post('security204/prepare-pin',async(req,res,b)=>{
    const s=authorized(req),before=securityRow.get(s.id),reset=b.reset===true;
    check(!before?.verifier||reset,'RETRY',409);
    limit('pin-setup:'+s.account,6,300000);
    const a=await confirm(req,b.password),latest=securityRow.get(s.id);
    check(authorized(req).id===s.id&&byId.get(a.id).verifier===a.verifier&&
      latest?.verifier===before?.verifier&&latest?.failures===before?.failures,'RETRY',409);
    for(const [id,c] of approvals)if(c.session===s.id&&c.purpose==='pinSetup210')approvals.delete(id);
    check(approvals.size<10000,'RATE_LIMIT',429);
    const setupProof=token();
    approvals.set(setupProof,{purpose:'pinSetup210',pairId:reset?'reset':'initial',session:s.id,account:s.account,until:now()+300000});
    return {setupProof};
  });
  post('security204/config',async(req,res,b)=>{
    const s=authorized(req), before=securityRow.get(s.id), prior=securityInfo(s);
    // Initial enrollment and explicit PIN recovery require the account password,
    // outside the QR flow. All other changes require the configured factor.
    if(b.setupProof)check(!before?.verifier||b.reset===true,'STEP_UP',403);
    if(!before?.verifier||b.reset===true){
      if(b.setupProof)consumeApproval(s,{approval:b.setupProof},'pinSetup210',b.reset===true?'reset':'initial');
      else{
        // Older clients can still confirm their account password directly.
        limit('pin-setup:'+s.account,6,300000);
        const a=await confirm(req,b.password);
        check(authorized(req).id===s.id&&byId.get(a.id).verifier===a.verifier,'SESSION_REQUIRED',401);
        const latest=securityRow.get(s.id);
        check(latest?.verifier===before?.verifier&&latest?.failures===before?.failures,'RETRY',409);
      }
    }else securityProof(s,b,'security204');
    let salt=before?.salt||null,verifier=before?.verifier||null,failures=securityRow.get(s.id)?.failures||0;
    if(b.nextPin!==undefined){
      check(validPin(b.nextPin)&&!weakPin(b.nextPin),'PIN_WEAK');
      salt=token();verifier=audit.pinVerifier(s.id,salt,b.nextPin);failures=0;
    }
    if(b.reset===true)check(b.nextPin!==undefined,'PIN_SETUP');
    const biometric=b.biometric===undefined?prior.biometric:b.biometric===true;
    const appLock=b.appLock===undefined?prior.appLock:b.appLock===true;
    const timeout=b.timeout===undefined?prior.timeout:b.timeout;
    check([0,30,60,300,900].includes(timeout),'INVALID');
    if(biometric)check(sql('SELECT 1 FROM credentials200 WHERE account=?').get(s.account),'PASSKEY',403);
    check(!appLock||!!verifier,'PIN_SETUP',403);
    sql(`INSERT INTO session_security204(session,salt,verifier,failures,biometric,app_lock,timeout)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(session) DO UPDATE SET salt=excluded.salt,verifier=excluded.verifier,
      failures=excluded.failures,biometric=excluded.biometric,app_lock=excluded.app_lock,timeout=excluded.timeout`)
      .run(s.id,salt,verifier,failures,Number(biometric),Number(appLock),timeout);
    for(const [key,c] of approvals)if(c.session===s.id)approvals.delete(key);
    for(const [key,c] of challenges)if(c.session===s.id&&c.purpose)challenges.delete(key);
    for(const [key,c] of passwordFlows210)if(c.session===s.id)passwordFlows210.delete(key);
    return {security204:securityInfo(s)};
  });
  post('security204/unlock',(req,res,b)=>{
    const s=authorized(req);securityProof(s,b,'unlock204');
    return {security204:securityInfo(s)};
  });

  // A parked account retains its server session ID but gets a separate HttpOnly
  // capability. An old active cookie cannot be replayed after parking/resuming.
  const parked=sql(`SELECT p.token_hash,s.id,s.account,s.expires,s.created,s.seen,a.login,a.principal
    FROM parked_sessions204 p JOIN sessions200 s ON p.session=s.id JOIN accounts200 a ON s.account=a.id
    WHERE s.id=? AND s.expires>?`);
  const parkKind=id=>'park204_'+id;
  function parkedSession(req,id){
    if(!isId(id))return null;
    const p=parked.get(id,now()),raw=cookie(req,parkKind(id));
    return p&&raw&&same(p.token_hash,hash(raw))&&!expired218(p)&&!roles.until(p.account)?p:null;
  }
  post('accounts204/park',(req,res,b)=>{
    const s=authorized(req);check(s.id===b.session,'SESSION_REQUIRED',401);
    // Never keep an old active bearer valid while another account is selected.
    const raw=token();
    db.transaction(()=>{
      sql('UPDATE sessions200 SET token_hash=? WHERE id=?').run(hash(token()),s.id);
      sql('UPDATE session_meta218 SET previous=NULL,previous_until=0 WHERE session=?').run(s.id);
      sql('INSERT OR REPLACE INTO parked_sessions204 VALUES (?,?)').run(s.id,hash(raw));
    }).immediate();
    detachChannels(s.account,s.id);
    setCookie(req,res,parkKind(s.id),raw);setCookie(req,res,'session','');
    return {session:s.id};
  });
  post('accounts204/list',(req,res,b)=>{
    check(Array.isArray(b.sessions)&&b.sessions.length<=20);
    return {sessions:b.sessions.map(id=>parkedSession(req,id)).filter(Boolean).map(({id,account,login,principal})=>({id,account,login,principal}))};
  });
  post('accounts204/resume',(req,res,b)=>{
    noSession(req);
    const p=parkedSession(req,b.session);check(p,'NO_SESSION',404);
    const raw=token();
    db.transaction(()=>{
      check(sql('DELETE FROM parked_sessions204 WHERE session=? AND token_hash=?').run(p.id,p.token_hash).changes,'NO_SESSION',404);
      sql('UPDATE sessions200 SET token_hash=?,seen=?,expires=? WHERE id=?').run(hash(raw),now(),Math.min(now()+lifetime,p.created+maxLifetime218),p.id);
      sql('UPDATE session_meta218 SET active=?,rotation=?,previous=NULL,previous_until=0 WHERE session=?').run(now(),now(),p.id);
    }).immediate();
    setCookie(req,res,'session',raw);setCookie(req,res,parkKind(p.id),'');
    req.auditActor=p.account;
    return {session:p.id,account:p.account,principal:p.principal};
  });
  post('logout',(req,res,b)=>{
    const s=authorized(req);check(b.session===undefined||b.session===s.id,'SESSION_REQUIRED',401);revoke(s.account,s.id);setCookie(req,res,'session','');
  });
  function older218(s,ids){
    if(now()-s.created>=day218)return false;
    return devices218(s.account).some(d=>d.id!==s.id&&d.created<=s.created&&ids.includes(d.id));
  }
  async function deviceProof218(req,s,b,binding,restricted){
    if(restricted){
      check(b.approval,'DEVICE_TRUST_REQUIRED',403);
      consumeApproval(s,b,'devices218-trusted',binding);
    }else if(b.approval)consumeApproval(s,b,'devices218',binding);
    else if(b.pin!==undefined)verifyPin(s,b.pin);
    else{
      limit('devices-proof:'+s.account,8,300000);
      const a=await confirm(req,b.password);
      check(byId.get(a.id).verifier===a.verifier,'RETRY',409);
    }
    check(authorized(req).id===s.id,'SESSION_REQUIRED',401);
  }
  post('revoke',async(req,res,b)=>{
    const s=authorized(req);check(s.id!==b.session&&isId(b.session));
    check(sql('SELECT 1 FROM sessions200 WHERE account=? AND id=?').get(s.account,b.session),'NO_SESSION',404);
    await deviceProof218(req,s,b,b.session,older218(s,[b.session]));
    revoke(s.account,b.session);
  });
  post('revoke-others',async(req,res,b)=>{
    const s=authorized(req),ids=devices218(s.account).filter(d=>d.id!==s.id).map(d=>d.id);
    await deviceProof218(req,s,b,'others',older218(s,ids));
    // Only revoke the set reviewed before step-up; concurrent new logins
    // are not implicitly included in the user's confirmation.
    for(const id of ids)revoke(s.account,id);
  });
  post('devices218/rename',(req,res,b)=>{
    const s=authorized(req),label=typeof b.name==='string'?b.name.trim():'';
    check(label.length>=1&&label.length<=48&&!/[\x00-\x1f\x7f]/.test(label),'DEVICE_NAME');
    check(sql('UPDATE sessions200 SET label=? WHERE account=? AND id=?').run(label,s.account,b.session).changes,'NO_SESSION',404);
  });
  post('devices218/policy',async(req,res,b)=>{
    const s=authorized(req);check(idleOptions218.includes(b.days),'INVALID');
    const previous=policy218(s.account);
    if(b.days===previous)return;
    const all=devices218(s.account).filter(d=>d.id!==s.id);
    // Changing policy can indirectly log out older devices; apply the same
    // new-session restriction for shortening, even when they are not due yet.
    await deviceProof218(req,s,b,'policy:'+b.days,b.days<previous&&older218(s,all.map(d=>d.id)));
    check(policy218(s.account)===previous,'RETRY',409);
    const due=devices218(s.account).filter(d=>d.id!==s.id&&now()-(meta218(d.id)?.active??d.seen)>=b.days*day218);
    check(!due.length||b.confirmExpired===true,'DEVICE_POLICY_CONFIRM',409);
    // The current explicit action counts as activity; never expire the
    // device that just confirmed a policy update.
    sql('UPDATE session_meta218 SET active=? WHERE session=?').run(now(),s.id);
    sql('UPDATE sessions200 SET seen=? WHERE id=?').run(now(),s.id);
    sql('INSERT OR REPLACE INTO account_policy218 VALUES(?,?)').run(s.account,b.days);
    for(const d of due)revoke(s.account,d.id);
    return {revoked:due.length};
  });
  // No usable chat session is issued by a first factor. Only claim() may
  // complete this short-lived grant after the key handoff or recovery proof.
  function pairDevice(req){
    const ua=String(req.headers['user-agent']||'');
    const os=/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'Устройство';
    const browser=/Edg(?:A|iOS)?\//.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Браузер';
    // An optional country from the local reverse proxy is informational only.
    // Do not geolocate the proxy or send the user's IP to an external service.
    const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket?.remoteAddress);
    const country=site(req).startsWith('https:')&&local&&/^[A-Z]{2}$/.test(req.headers['cf-ipcountry']||'')&&!['XX','T1'].includes(req.headers['cf-ipcountry'])?req.headers['cf-ipcountry']:null;
    return {os,browser,country,created:now()};
  }
  function startPair(a,method='qr',req){
    if(a)check(!roles.until(a.id),'ACCOUNT_BLOCKED',403);
    check(pending.size<10000,'RATE_LIMIT',429);
    const id=token(),poll=token(),expires=now()+(method==='qr'?60000:180000);
    pending.set(id,{method,poll:hash(poll),account:a?.id,verifier:a?.verifier,until:expires,
      device:pairDevice(req),status:'waiting'});
    return {id,poll,expires,...(a?{challenge:question.get(a.id)}:{})};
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
    return startPair(a,'password',req);
  });
  post('pair',req=>{noSession(req);return startPair(null,'qr',req);});
  post('pair/inspect',(req,res,b)=>{
    const s=authorized(req),a=byId.get(s.account),p=pair(b);
    check(!p.sealed&&p.status!=='rejected'&&(!p.account||p.account===a.id)&&(!p.issuer||p.issuer===s.id),'WRONG_PAIR',409);
    if(!p.issuer){
      p.account=a.id;p.verifier=a.verifier;p.issuer=s.id;p.status='scanned';p.until=now()+120000;
    }
    return {device:p.device,login:a.login,expires:p.until,security204:securityInfo(s)};
  });
  post('pair/reject',(req,res,b)=>{
    const s=authorized(req),p=pair(b);
    check(p.issuer===s.id&&p.account===s.account&&p.status==='scanned','WRONG_PAIR',409);
    p.status='rejected';
  });
  post('pair/cancel',(req,res,b)=>{
    noSession(req);const p=pair(b);
    check(isToken(b.poll)&&same(hash(b.poll),p.poll),'PAIR_EXPIRED',410);
    pending.delete(b.id);
  });
  post('authorize',(req,res,b)=>{
    const s=authorized(req),a=byId.get(s.account),p=pair(b);
    check(p.issuer===s.id&&p.account===a.id&&p.verifier===a.verifier&&p.status==='scanned'&&!p.sealed&&encrypted(b.sealed,250),'WRONG_PAIR',409);
    securityProof(s,b,'approve204',b.id);
    p.sealed=b.sealed;p.status='approved';
  });
  post('claim',(req,res,b)=>{
    noSession(req);
    const p=pair(b);check(isToken(b.poll)&&same(hash(b.poll),p.poll),'PAIR_EXPIRED',410);
    if(p.status==='rejected'){pending.delete(b.id);fail(403,'PAIR_REJECTED');}
    if(!p.sealed&&!b.recovery)return {waiting:true,status:p.status,expires:p.until};
    const a=p.account&&byId.get(p.account);
    check(a&&a.verifier===p.verifier,'PAIR_EXPIRED',410);
    if(p.sealed)check(sql('SELECT 1 FROM sessions200 WHERE id=? AND account=? AND expires>?').get(p.issuer,a.id,now()),'PAIR_EXPIRED',410);
    else {
      check(p.method!=='qr','WRONG_PAIR',409);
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
    req.body.label=p.device.os+' · '+p.device.browser;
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

  // 210: password changes require a short-lived, session-bound proof of the
  // current password AND the configured second factor. No legacy direct write.
  function passwordFlow210(s,id){
    const f=typeof id==='string'&&passwordFlows210.get(id),r=securityRow.get(s.id);
    check(f&&f.until>now()&&f.session===s.id&&f.account===s.account&&
      f.verifier===byId.get(s.account).verifier&&f.pinVerifier===(r?.verifier||null)&&
      f.biometric===!!r?.biometric,'PASSWORD_STEP',403);
    return f;
  }
  post('password/start',async(req,res,b)=>{
    const s=authorized(req),a=await confirm(req,b.password);
    check(authorized(req).id===s.id&&byId.get(a.id).verifier===a.verifier,'RETRY',409);
    check(!older218(s,devices218(s.account).map(d=>d.id)),'DEVICE_TRUST_REQUIRED',403);
    for(const [key,f] of passwordFlows210)if(f.session===s.id)passwordFlows210.delete(key);
    check(passwordFlows210.size<10000,'RATE_LIMIT',429);
    const id=token(),r=securityRow.get(s.id),sec=securityInfo(s);
    passwordFlows210.set(id,{session:s.id,account:a.id,verifier:a.verifier,pinVerifier:r?.verifier||null,
      biometric:sec.biometric,verified:!sec.hasPin&&!sec.biometric,until:now()+300000});
    return {flow:id,security204:sec};
  });
  post('password/confirm',(req,res,b)=>{
    const s=authorized(req),f=passwordFlow210(s,b.flow);
    check(!f.verified,'PASSWORD_STEP',403);
    securityProof(s,b,'password210',b.flow);
    f.verified=true;
  });
  post('password/cancel',(req,res,b)=>{
    const s=authorized(req),f=passwordFlows210.get(b.flow);
    if(f?.session===s.id)passwordFlows210.delete(b.flow);
  });
  post('password',async(req,res,b)=>{
    const s=authorized(req),f=passwordFlow210(s,b.flow);
    check(f.verified,'PASSWORD_STEP',403);
    const salt=token(),v=await derive(b.next,salt);
    check(authorized(req).id===s.id&&passwordFlow210(s,b.flow)===f&&f.verified,'PASSWORD_STEP',403);
    passwordFlows210.delete(b.flow);
    sql('UPDATE accounts200 SET salt=?,verifier=? WHERE id=?').run(salt,v,s.account);
    revokeOthers(s.account,s.id);
  });
  post('passkey/options',async(req,res,b)=>{
    const enroll=b.action==='register',elevate=b.action==='elevate';
    const purpose=['approve204','security204','unlock204','password210','devices218','devices218-trusted'].includes(b.action)?b.action:null;
    check(enroll||elevate||purpose||b.action==='login','INVALID');
    if(!enroll&&!elevate&&!purpose)noSession(req);
    const s=purpose?authorized(req):null;
    if(purpose){
      check(purpose==='devices218-trusted'||securityInfo(s).biometric,'PASSKEY',403);
      if(purpose.startsWith('devices218'))check(typeof b.binding==='string'&&(isId(b.binding)||b.binding==='others'||/^policy:(7|30|90|180)$/.test(b.binding)),'INVALID');
      if(purpose==='password210')check(!passwordFlow210(s,b.flow).verified,'PASSWORD_STEP',403);
      if(purpose==='approve204'){
        const p=pair(b);check(p.issuer===s.id&&p.account===s.account&&p.status==='scanned','WRONG_PAIR',409);
      }
    }
    const a=enroll||elevate?await confirm(req,b.password):purpose?byId.get(s.account):byLogin.get(loginOf(b.login));
    if(enroll)keyGate(authorized(req));
    if(elevate)check(roles.allowed(a.id,'accounts.read'),'FORBIDDEN',403);
    const rpID=new URL(site(req)).hostname;
    const credentials=a?(purpose==='devices218-trusted'?sql('SELECT id FROM credentials200 WHERE account=? AND created<?').all(a.id,s.created):sql('SELECT id FROM credentials200 WHERE account=?').all(a.id)):[];
    if(purpose==='devices218-trusted')check(credentials.length,'DEVICE_TRUST_REQUIRED',403);
    check(challenges.size<10000,'RATE_LIMIT',429);
    const options=enroll?await webauthn.generateRegistrationOptions({
      rpName:'FPChat',rpID,userID:Buffer.from(a.id),userName:a.login,
      attestationType:'none',authenticatorSelection:{residentKey:'preferred',userVerification:'required'},
      excludeCredentials:credentials
    }):await webauthn.generateAuthenticationOptions({rpID,userVerification:'required',
      allowCredentials:credentials.length?credentials:[{id:token()}]});
    const id=token();
    challenges.set(id,{challenge:options.challenge,account:a?.id,verifier:a?.verifier,
      enroll,elevate,purpose,pairId:purpose==='approve204'?b.id:purpose==='password210'?b.flow:purpose?.startsWith('devices218')?b.binding:null,session:enroll||elevate||purpose?authorized(req).id:null,until:now()+120000,origin:site(req)});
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
      if(c.enroll){
        const result=await webauthn.verifyRegistrationResponse(opts);
        check(result.verified&&authorized(req).id===c.session&&byId.get(a.id).verifier===c.verifier);
        keyGate(authorized(req));
        const key=result.registrationInfo.credential;
        sql('INSERT INTO credentials200(id,account,public_key,counter,created,name) VALUES (?,?,?,?,?,?)').run(key.id,a.id,Buffer.from(key.publicKey),key.counter,now(),nextCredentialName210(a.id));
        return;
      }
      if(c.elevate||c.purpose)check(authorized(req).id===c.session);
      else noSession(req);
      const cred=sql('SELECT * FROM credentials200 WHERE account=? AND id=?').get(a.id,b.response.id);
      check(cred);
      if(c.purpose==='devices218-trusted')check(cred.created<authorized(req).created,'DEVICE_TRUST_REQUIRED',403);
      const result=await webauthn.verifyAuthenticationResponse({...opts,
        credential:{id:cred.id,publicKey:new Uint8Array(cred.public_key),counter:cred.counter}});
      check(result.verified&&byId.get(a.id).verifier===c.verifier);
      check(sql('UPDATE credentials200 SET counter=? WHERE id=? AND counter=?').run(result.authenticationInfo.newCounter,cred.id,cred.counter).changes);
      if(c.elevate){
        check(authorized(req).id===c.session&&roles.allowed(a.id,'accounts.read'));
        elevated.set(c.session,{until:now()+300000});
        return {staffUnlocked:true};
      }
      if(c.purpose){
        const s=authorized(req);
        check(s.id===c.session&&(c.purpose==='devices218-trusted'||securityInfo(s).biometric));
        if(c.purpose==='password210')check(!passwordFlow210(s,c.pairId).verified,'PASSWORD_STEP',403);
        if(c.purpose==='approve204'){
          const p=pair({id:c.pairId});check(p.issuer===s.id&&p.account===s.account&&p.status==='scanned');
        }
        check(approvals.size<10000,'RATE_LIMIT',429);
        const approval=token();
        approvals.set(approval,{purpose:c.purpose,pairId:c.pairId,session:s.id,account:s.account,until:now()+30000});
        return {approval};
      }
      return startPair(a,'passkey',req);
    }catch{fail(403,'PASSKEY');}
  });
  post('passkey/rename',(req,res,b)=>{
    const s=authorized(req),name=typeof b.name==='string'?b.name.trim():'';
    check(name.length>=1&&name.length<=48&&!/[\x00-\x1f\x7f]/.test(name),'KEY_NAME');
    check(typeof b.id==='string'&&b.id.length<=1500);
    check(sql('UPDATE credentials200 SET name=? WHERE id=? AND account=?').run(name,b.id,s.account).changes,'PASSKEY',404);
  });
  post('passkey/remove',async(req,res,b)=>{
    const a=await confirm(req,b.password);
    const s=authorized(req);
    check(s.account===a.id&&byId.get(a.id).verifier===a.verifier,'RETRY',409);
    keyGate(s);
    if(roles.get(s.account).level)check(sql('SELECT count(*) n FROM credentials200 WHERE account=?').get(s.account).n>1,'LAST_KEY',409);
    check(typeof b.id==='string'&&b.id.length<=1500);
    db.transaction(()=>{
      check(sql('DELETE FROM credentials200 WHERE id=? AND account=?').run(b.id,s.account).changes,'PASSKEY',404);
      if(!sql('SELECT 1 FROM credentials200 WHERE account=?').get(s.account))
        sql('UPDATE session_security204 SET biometric=0 WHERE session IN (SELECT id FROM sessions200 WHERE account=?)').run(s.account);
    }).immediate();
    for(const {id} of sql('SELECT id FROM sessions200 WHERE account=?').all(s.account))elevated.delete(id);
    for(const [key,p] of pending)if(p.account===s.account&&p.method==='passkey')pending.delete(key);
    for(const [key,c] of approvals)if(c.account===s.account)approvals.delete(key);
    for(const [key,c] of challenges)if(c.account===s.account)challenges.delete(key);
    for(const [key,c] of passwordFlows210)if(c.account===s.account)passwordFlows210.delete(key);
  });

  // Build 215: never let a bare device identifier change another profile's
  // forwarding policy. Modern guests use the existing HttpOnly guest cookie;
  // old guests use a single-use, operation-bound proof of the enrollment room.
  const privacyChallenges215=new Map();
  function privacy215(req,id,wanted,provided,scope215='forward-privacy215'){
    const account=principal.get(id),session=current(req);
    const authenticated=account?session?.account===account.id:!session&&owns(req,id);
    if(wanted===undefined){
      if(authenticated)return {canChange215:true};
      if(account||session)return {canChange215:false};
      const anchor=legacy.get(id);
      if(!anchor?.proof||!anchor.room||!anchor.salt)return {canChange215:false};
      for(const [nonce,entry] of privacyChallenges215)if(entry.until<=now())privacyChallenges215.delete(nonce);
      if(privacyChallenges215.size>=2048)return {canChange215:false};
      const nonce=token();privacyChallenges215.set(nonce,{id,scope215,until:now()+300000});
      return {canChange215:true,challenge215:{nonce,room:anchor.room,salt:anchor.salt}};
    }
    if(!sameSite(req))return false;
    if(authenticated)return true;
    if(account||session||typeof provided?.nonce!=='string'||typeof provided?.mac!=='string'||!(/^[a-f0-9]{64}$/.test(provided.mac)))return false;
    const challenge=privacyChallenges215.get(provided.nonce),anchor=legacy.get(id);
    if(challenge?.id!==id||challenge.scope215!==scope215||challenge.until<=now()||!anchor?.room||!anchor.proof)return false;
    privacyChallenges215.delete(provided.nonce);
    const expected=crypto.createHmac('sha256',anchor.proof).update(JSON.stringify(['FPChat/'+scope215,id,provided.nonce,wanted])).digest();
    return crypto.timingSafeEqual(expected,Buffer.from(provided.mac,'hex'));
  }

  // Every legacy handler still receives the stable participant id. Registered
  // principals additionally require the session cookie on every transport.
  function guard(req,res,next){
    const actor=[req.query?.deviceId,req.body?.deviceId,req.body?.senderDeviceId,req.body?.forwardSource215?.deviceId];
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
          if(res.statusCode===200&&!sql('SELECT 1 FROM push_channels230 WHERE endpoint=?').get(endpoint))sql('INSERT OR REPLACE INTO subscriptions200 VALUES (?,?)').run(endpoint,s.id);
        });
      }
    }
    next();
  }
  function socket(req,id,ws){
    const account=principal.get(id);
    if(!account){ws.groupGuestVerified230=!!owns(req,id);return true;}
    const s=current(req);
    if(!sameSite(req)||s?.account!==account.id)return false;
    ws.session200=s.id;ws.expires200=s.expires;
    return true;
  }
  function pushBinding230(req,id,room=null){
    if(!sameSite(req)||!isId(id))return null;
    const s=current(req),registered=principal.get(id);
    if(s&&(registered?.id===s.account||room&&!registered&&sql('SELECT 1 FROM account_room_imports206 WHERE account=? AND room=? AND device=?').get(s.account,room,id)))return {principal:s.principal,kind:'account',credential:s.id};
    const row=legacy.get(id);
    if(!s&&!registered&&row&&!row.room&&owns(req,id))return {principal:id,kind:'guest',credential:row.proof};
    return null;
  }
  function pushBindingValid230(b){
    if(b.kind==='account'){
      const s=sql('SELECT s.*,a.principal FROM sessions200 s JOIN accounts200 a ON a.id=s.account WHERE s.id=? AND NOT EXISTS(SELECT 1 FROM parked_sessions204 WHERE session=s.id)').get(b.credential);
      return !!s&&s.principal===b.principal&&!expired218(s)&&!roles.until(s.account);
    }
    const row=legacy.get(b.principal);
    return b.kind==='guest'&&!principal.get(b.principal)&&!!row&&!row.room&&same(row.proof,b.credential);
  }
  function pushRoomBindingValid230(b,room,device){
    if(!pushBindingValid230(b))return false;
    if(b.kind==='guest')return b.principal===device;
    const owner=principal.get(device),s=sql('SELECT account FROM sessions200 WHERE id=?').get(b.credential);
    return !!s&&(owner?.id===s.account||!owner&&!!sql('SELECT 1 FROM account_room_imports206 i JOIN rooms r ON r.public_id=i.room WHERE i.account=? AND i.device=? AND r.id=?').get(s.account,device,room));
  }
  function pushLegacyAllowed230(req,id){
    // Historical room-only identities can keep the old transport. A modern
    // guest or registered identity may not fall back when its proof is absent.
    return !current(req)&&!principal.get(id)&&(!legacy.get(id)||!!legacy.get(id)?.room);
  }
  function forwardActor231(req,hint){
    check(sameSite(req),'ACCOUNT_ORIGIN',403);
    const s=current(req);
    if(s)return {account:s.account,principal:s.principal};
    if(isId(hint)&&!principal.get(hint)&&owns(req,hint))return {account:null,principal:hint};
    return null;
  }
  function groupSource230(req,source,kind,room,device,authority){
    check(groups230&&sameSite(req),'FORWARD_FORBIDDEN',403);
    return groups230.authorizeRoomForward(req,source,kind,room,device,authority);
  }
  return {guard,socket,privacy215,pushBinding230,pushBindingValid230,pushRoomBindingValid230,pushLegacyAllowed230,forwardActor231,groupSource230,groupActivity230:groups230?.groupActivity,tickGroupScheduled230:()=>groups230?.tickScheduled(),canUseGroupPrincipal:(req,id)=>{if(req.method!=='GET'&&req.method!=='HEAD'&&!sameSite(req))return false;const s=current(req);return s?s.principal===id:!principal.get(id)&&owns(req,id);},setGroupNotifier230:fn=>{notifyGroupMessage230=fn;}};
}
module.exports={installAccounts};
