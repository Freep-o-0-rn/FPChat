'use strict';
const originals=require('./avatar-original206');
// Public fields are revocable publications. The encrypted account vault is never read.
// Audience checks use only verified identities, explicit contacts and open shared rooms.

// Build 200.6: viewer-safe photo resolution shared with the block module.
// Avatar audiences are independent of username discovery. Only verified
// identities, room-scoped imports and blocks participate in photo access.
function createPhotoAccess(db){
  if(!db) throw new Error('photo access requires a database');
  let statements=null;
  function stmts(){
    if(statements)return statements;
    const has= name=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
    const columns=name=>has(name)?db.prepare(`PRAGMA table_info(${name})`).all().map(column=>column.name):[];
    // Test fixtures may use minimal schemas; prepare only what actually exists.
    const roomsExpiry=columns('rooms').includes('expires206');
    const hasImports=has('avatar_room_claims203')&&has('account_room_imports206')&&has('accounts200')&&has('account_guests200');
    const hasBlocks=has('chat_request_blocks');
    // An imported membership is evidence of a shared room for photos only,
    // never an identity alias or a new audience for the biography.
    const membership=(alias,ids,account)=>`(${alias}.device_id IN (SELECT value FROM json_each(@${ids}))
      OR EXISTS(SELECT 1 FROM avatar_room_claims203 c JOIN account_room_imports206 i ON i.account=c.account AND i.room=c.room AND i.device=c.device
        WHERE i.account=@${account} AND i.room=r.public_id AND i.device=${alias}.device_id
        AND NOT EXISTS(SELECT 1 FROM accounts200 a WHERE a.principal=i.device)
        AND NOT EXISTS(SELECT 1 FROM account_guests200 g WHERE g.principal=i.device)))`;
    const shared=(left,right,extra='')=>has('rooms')&&has('participants')
      ? db.prepare(`SELECT 1 AS yes FROM participants pa
        JOIN participants pb ON pb.room_id=pa.room_id AND pb.id<>pa.id
        JOIN rooms r ON r.id=pa.room_id
        WHERE ${left} AND ${right}
          AND pa.access_revoked=0 AND pb.access_revoked=0
          AND r.status='open'${roomsExpiry?' AND (r.expires206 IS NULL OR r.expires206>@now)':''}
          ${extra} LIMIT 1`):null;
    const sharedOpenRoom=shared('pa.device_id IN (SELECT value FROM json_each(@owners))','pb.device_id IN (SELECT value FROM json_each(@viewers))');
    const importedPhotoRoom=hasImports?shared(membership('pa','owners','subjectAccount'),membership('pb','viewers','viewerAccount'),
      hasBlocks?`AND NOT EXISTS(SELECT 1 FROM chat_request_blocks bl WHERE
        ((bl.blocker_device_id=pa.device_id OR bl.blocker_device_id IN (SELECT value FROM json_each(@owners)))
         AND (bl.blocked_device_id=pb.device_id OR bl.blocked_device_id IN (SELECT value FROM json_each(@viewers))))
        OR ((bl.blocker_device_id=pb.device_id OR bl.blocker_device_id IN (SELECT value FROM json_each(@viewers)))
         AND (bl.blocked_device_id=pa.device_id OR bl.blocked_device_id IN (SELECT value FROM json_each(@owners)))))`:''):null;
    statements={
      canonical: has('account_guests200')&&has('accounts200')
        ? db.prepare('SELECT a.principal FROM account_guests200 g JOIN accounts200 a ON a.id=g.account WHERE g.principal=?')
        : null,
      accountOfPrincipal: has('accounts200')?db.prepare('SELECT id FROM accounts200 WHERE principal=?'):null,
      searchVisible: has('user_privacy_settings')?db.prepare('SELECT allow_username_search AS visible FROM user_privacy_settings WHERE device_id=?'):null,
      card: has('profile_cards206')?db.prepare('SELECT photo,photo_scope AS photoScope FROM profile_cards206 WHERE account=?'):null,
      guestsOfAccount: has('account_guests200')?db.prepare('SELECT principal FROM account_guests200 WHERE account=?'):null,
      blocked: has('chat_request_blocks')?db.prepare(`SELECT 1 FROM chat_request_blocks WHERE
        (blocker_device_id IN (SELECT value FROM json_each(@owners)) AND blocked_device_id IN (SELECT value FROM json_each(@viewers))) OR
        (blocked_device_id IN (SELECT value FROM json_each(@owners)) AND blocker_device_id IN (SELECT value FROM json_each(@viewers))) LIMIT 1`):null,
      contacts: has('contacts201')?db.prepare('SELECT 1 FROM contacts201 WHERE owner=? AND subject IN (SELECT value FROM json_each(?)) LIMIT 1'):null,
      sharedOpenRoom,importedPhotoRoom
    };
    return statements;
  }
  const json=list=>JSON.stringify([...new Set(list.filter(Boolean))]);
  function relation(viewerDeviceId,subjectDeviceId,{roomViewer=null,roomSubject=null}={}){
    const s=stmts(),subject=String(subjectDeviceId||'').trim(),viewer=String(viewerDeviceId||'').trim();
    const canonical=id=>s.canonical?.get(id)?.principal||id;
    const subjectId=canonical(subject),viewerId=canonical(viewer);
    const subjectAccount=s.accountOfPrincipal?.get(subjectId)?.id||'',viewerAccount=s.accountOfPrincipal?.get(viewerId)?.id||'';
    const aliases=id=>id&&s.guestsOfAccount?s.guestsOfAccount.all(id).map(row=>row.principal):[];
    const owners=json([subject,subjectId,...aliases(subjectAccount)]),viewers=json([viewer,viewerId,...aliases(viewerAccount)]);
    // A verified room-local participant can still carry a block. Do not add
    // that participant to the global contact/alias set.
    const blockViewers=json([...JSON.parse(viewers),roomViewer]),blockOwners=json([...JSON.parse(owners),roomSubject]);
    const self=!!viewerId&&viewerId===subjectId,blocked=!self&&!!s.blocked?.get({owners:blockOwners,viewers:blockViewers});
    const params={owners,viewers,now:Date.now()};
    const peer=self||(!blocked&&!!viewer&&!!s.sharedOpenRoom?.get(params));
    const photoPeer=peer||(!blocked&&!!viewer&&(!!viewerAccount||!!subjectAccount)&&!!s.importedPhotoRoom?.get({...params,subjectAccount,viewerAccount}));
    const contact=!blocked&&!!viewer&&!!subjectAccount&&!!s.contacts?.get(subjectAccount,viewers);
    const knownContact=!blocked&&!!viewerAccount&&!!s.contacts?.get(viewerAccount,owners);
    const searchable=Number(s.searchVisible?.get(subjectId)?.visible??1)!==0;
    return {subjectAccount,self,blocked,peer,photoPeer,contact,knownContact,searchable};
  }
  function photoFor(viewer,subject,{roomKnown=false,roomViewer=null,roomSubject=null}={}){
    const s=stmts(),r=relation(viewer,subject,{roomViewer,roomSubject});
    if(!r.subjectAccount||r.blocked)return '';
    const card=s.card?.get(r.subjectAccount);
    if(!card?.photo)return '';
    return r.self||card.photoScope==='all'||(card.photoScope==='peers'&&(r.photoPeer||roomKnown))||(card.photoScope==='contacts'&&r.contact)?card.photo:'';
  }
  return {photoFor,relation};
}

function installProfileCards({db,post,authorized,current,owns,check,sockets=null,userBlocks=null,ownerDevices=null}){
  db.exec(`CREATE TABLE IF NOT EXISTS profile_cards206(
    account TEXT PRIMARY KEY REFERENCES accounts200(id) ON DELETE CASCADE,
    bio TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '',
    bio_scope TEXT NOT NULL DEFAULT 'none', photo_scope TEXT NOT NULL DEFAULT 'none',
    revision INTEGER NOT NULL DEFAULT 1, photo_state203 TEXT NOT NULL DEFAULT 'legacy')`);
  originals.init(db);
  if(!db.prepare('PRAGMA table_info(profile_cards206)').all().some(c=>c.name==='photo_state203'))
    db.exec("ALTER TABLE profile_cards206 ADD COLUMN photo_state203 TEXT NOT NULL DEFAULT 'legacy'");
  const read=db.prepare('SELECT bio,photo,bio_scope AS bioScope,photo_scope AS photoScope,revision,photo_state203 AS photoState FROM profile_cards206 WHERE account=?');
  const blank={bio:'',photo:'',bioScope:'none',photoScope:'none',revision:0,photoState:'legacy'};
  const write=db.prepare(`INSERT INTO profile_cards206(account,bio,photo,bio_scope,photo_scope,photo_state203)
    VALUES(@account,@bio,@photo,@bioScope,@photoScope,@photoState)
    ON CONFLICT(account) DO UPDATE SET bio=excluded.bio,photo=excluded.photo,
      bio_scope=excluded.bio_scope,photo_scope=excluded.photo_scope,photo_state203=excluded.photo_state203,revision=revision+1`);
  const scopes=new Set(['none','peers','all','contacts']);
  const bioScopes=new Set(['none','peers','all']);
  const photoAccess=createPhotoAccess(db);
  const validPhoto=value=>typeof value==='string'&&value.length<=90100&&(!value||/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(value));
  // Build 201: real-time invalidation of the public card. Only metadata is
  // pushed (username, revision); the photo bytes stay
  // behind the access-controlled `card` endpoint. Owners and room peers of the
  // subject receive the event; blocked pairs are excluded.
  // Bounded, short-lived subscriptions for verified viewers of public cards.
  // This is not a contact or friendship relation and gives no additional access.
  const observed=new Map();
  function observe(account,viewer){
    if(!viewer)return;const key=account+'/'+viewer;
    observed.delete(key);observed.set(key,{account,viewer,expires:Date.now()+5*60*1000});
    while(observed.size>5000)observed.delete(observed.keys().next().value);
  }
  const usernameByPrincipal=db.prepare('SELECT username_normalized AS username FROM user_profiles WHERE device_id=?');
  const peerDeviceIds=db.prepare(`SELECT DISTINCT p2.device_id AS device,p1.device_id AS ownerDevice,r.public_id AS roomId FROM participants p1
    JOIN participants p2 ON p2.room_id=p1.room_id AND p2.device_id<>p1.device_id AND p2.access_revoked=0
    JOIN rooms r ON r.id=p1.room_id
    WHERE (p1.device_id IN (SELECT value FROM json_each(@ids)) OR EXISTS(
      SELECT 1 FROM avatar_room_claims203 c JOIN account_room_imports206 i ON i.account=c.account AND i.room=c.room AND i.device=c.device
      WHERE c.account=@account AND c.room=r.public_id AND c.device=p1.device_id
        AND NOT EXISTS(SELECT 1 FROM accounts200 a WHERE a.principal=c.device)
        AND NOT EXISTS(SELECT 1 FROM account_guests200 g WHERE g.principal=c.device))) AND p1.access_revoked=0
      AND r.status='open' AND (r.expires206 IS NULL OR r.expires206>@now)`);
  function broadcastCardChange(accountId){
    if(!sockets||!accountId)return;
    try{
      const devices=ownerDevices?ownerDevices(accountId):[];
      const principal=String(devices[0]||'').trim();
      if(!principal)return;
      const username=usernameByPrincipal.get(principal)?.username;
      if(!username)return;
      const card=read.get(accountId);
      const payload={type:'profile:card',username:String(username).toLowerCase(),revision:card?.revision??0};
      const targets=new Set(devices.filter(Boolean));
      for(const row of peerDeviceIds.all({ids:JSON.stringify([...targets]),account:accountId,now:Date.now()})){
        const peer=String(row.device||'').trim();
        if(!peer)continue;
        if(photoAccess.relation(peer,principal,{roomSubject:row.ownerDevice}).blocked)continue;
        targets.add(peer);
        const logical=db.prepare('SELECT id FROM accounts200 WHERE principal=? UNION SELECT account AS id FROM account_guests200 WHERE principal=?').get(peer,peer);
        if(logical){for(const device of ownerDevices(logical.id))targets.add(device);}
        else for(const imported of db.prepare('SELECT account FROM account_room_imports206 WHERE room=? AND device=?').all(row.roomId,peer)){
          for(const device of ownerDevices(imported.account))if(!photoAccess.relation(device,principal,{roomViewer:peer,roomSubject:row.ownerDevice}).blocked)targets.add(device);
        }
      }
      // Contacts who have saved this user also need revocation/refresh events.
      const savedBy=db.prepare("SELECT 1 FROM sqlite_master WHERE name='contacts201'").get()?db.prepare(`SELECT a.principal FROM contacts201 c JOIN accounts200 a ON a.id=c.owner
        WHERE c.subject IN (SELECT value FROM json_each(?))`).all(JSON.stringify(devices)):[];
      for(const row of savedBy)if(!photoAccess.relation(row.principal,principal).blocked)for(const device of ownerDevices(db.prepare('SELECT id FROM accounts200 WHERE principal=?').get(row.principal)?.id)||[])targets.add(device);
      for(const [key,entry] of observed){
        if(entry.expires<=Date.now()){observed.delete(key);continue;}
        if(entry.account===accountId&&!photoAccess.relation(entry.viewer,principal).blocked)targets.add(entry.viewer);
      }
      for(const id of targets){
        const bucket=sockets.get(id);
        if(!bucket)continue;
        const rel=photoAccess.relation(id,principal);
        const raw=JSON.stringify(rel.searchable||id===principal?{...payload,photoVisible:!!photoAccess.photoFor(id,principal),bioVisible:!!card?.bio&&rel.searchable&&!rel.blocked&&(card.bioScope==='all'||card.bioScope==='peers'&&rel.peer)}:{type:'profile:access201'});
        for(const ws of bucket){try{if(ws.readyState===1)ws.send(raw);}catch{}}
      }
    }catch(error){console.error('Profile card broadcast failed',error?.code||error?.name||'error');}
  }
  post('card-settings',(req,res,b)=>{
    const {account}=authorized(req);
    const saved=read.get(account)||blank;
    if(b.save===undefined)return {card:saved};
    check(b.save===true&&b.revision===saved.revision,'CARD_CHANGED',409);
    const {bio,photo,bioScope,photoScope}=b;
    check(bioScopes.has(bioScope)&&scopes.has(photoScope)&&typeof bio==='string'&&Array.from(bio).length<=150);
    check(validPhoto(photo)&&(photoScope!=='none'||photo===''));
    db.transaction(()=>{
      write.run({account,bio:bioScope==='none'?'':bio.trim(),photo,bioScope,photoScope,photoState:photo?'present':saved.photoState});
      if(photo)originals.writeProfile(db,account,photo,undefined,{keepMatching:true});
    })();
    broadcastCardChange(account);
    return {card:read.get(account)};
  });
  // First photo is shared with established peers; later changes keep the
  // explicitly saved audience, including 'none'. Removing a photo preserves it.
  post('avatar-bootstrap201',(req,res,b)=>{
    const {account}=authorized(req);
    check(validPhoto(b.photo),'PHOTO_INVALID');
    const saved=read.get(account);
    // Only recover an unpublished legacy photo from a synchronized account
    // snapshot. Explicit deletions and hidden audiences are never re-published.
    const version=db.prepare('SELECT version FROM accounts200 WHERE id=?').get(account)?.version;
    if(b.photo&&Number.isSafeInteger(b.version)&&version===b.version&&
      (!saved||(!saved.photo&&saved.photoScope!=='none'&&saved.photoState==='legacy'))){
      write.run({account,bio:saved?.bio||'',bioScope:saved?.bioScope||'none',
        photoScope:saved?.photoScope||'peers',photo:b.photo,photoState:'present'});
      broadcastCardChange(account);
    }
    return {card:read.get(account)||blank};
  });
  post('avatar-photo201',(req,res,b)=>{
    const {account}=authorized(req),saved=read.get(account);
    check(validPhoto(b.photo),'PHOTO_INVALID');
    check(b.original206===undefined||!!b.photo&&originals.validOriginal(b.original206),'PHOTO_INVALID');
    const photoScope=saved?.photoScope??'peers';
    db.transaction(()=>{
      write.run({account,bio:saved?.bio||'',bioScope:saved?.bioScope||'none',photoScope,photo:photoScope==='none'?'':b.photo,photoState:b.photo?'present':'deleted'});
      originals.writeProfile(db,account,b.photo,b.original206);
    })();
    broadcastCardChange(account);
    return {card:read.get(account)};
  });
  post('avatar-original206',(req,res,b)=>{
    const {account}=authorized(req);
    check(validPhoto(b.photo),'PHOTO_INVALID');
    return originals.readProfile(db,account,b.photo,b.knownOriginal206);
  });
  post('unpublish-photo',req=>{
    const account=authorized(req).account;
    db.prepare("UPDATE profile_cards206 SET photo='',photo_scope='none',revision=revision+1 WHERE account=? AND photo_scope<>'none'").run(account);
    broadcastCardChange(account);
  });
  // Username privacy and block tables are installed by their respective modules.
  let findOwner;
  post('card',(req,res,b)=>{
    const session=current(req);
    const viewer=session?.principal||(typeof b.viewer==='string'&&owns(req,b.viewer)?b.viewer:'');
    const username=typeof b.username==='string'?b.username.toLowerCase():'';
    check(/^[a-z0-9_]{1,32}$/.test(username));
    findOwner??=db.prepare(`SELECT p.device_id AS id,a.id AS account,COALESCE(s.allow_username_search,1) AS visible
      FROM user_profiles p JOIN accounts200 a ON a.principal=p.device_id
      LEFT JOIN user_privacy_settings s ON s.device_id=p.device_id
      WHERE p.username_normalized=?`);
    const owner=findOwner.get(username),empty={bio:'',photo:''};
    if(!owner)return empty;
    const card=read.get(owner.account);
    if(!card)return empty;
    const rel=photoAccess.relation(viewer,owner.id);
    if(rel.blocked||(!viewer&&typeof b.viewer==='string'&&b.viewer.length<=64&&photoAccess.relation(b.viewer,owner.id).blocked))return empty;
    observe(owner.account,viewer);
    const allows=scope=>scope==='all'||(scope==='peers'&&rel.peer);
    const photo=photoAccess.photoFor(viewer,owner.id);
    return {bio:owner.visible&&allows(card.bioScope)?card.bio:'',photo,
      ...(b.original206===true&&photo?originals.readProfile(db,owner.account,photo,b.knownOriginal206):{})};
  });
  return {broadcastCardChange};
}
module.exports={installProfileCards,createPhotoAccess};
