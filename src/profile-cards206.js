'use strict';
// Public fields are an explicit, revocable publication. The account vault and
// the contact list are never read by this service. Room imports grant no rights.

// Build 200.6: viewer-safe photo resolution shared with the block module.
// The scope rules mirror the public `card` endpoint exactly: one stored value
// (all|peers|none), server-side checks for search privacy and blocks in both
// directions, and an open shared room for `peers`. No parallel profile system.
function createPhotoAccess(db){
  if(!db) throw new Error('photo access requires a database');
  let statements=null;
  function stmts(){
    if(statements)return statements;
    const has= name=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
    const columns=name=>has(name)?db.prepare(`PRAGMA table_info(${name})`).all().map(column=>column.name):[];
    // Test fixtures may use minimal schemas; prepare only what actually exists.
    const roomsExpiry=columns('rooms').includes('expires206');
    const sharedOpenRoom=has('rooms')&&has('participants')
      ? db.prepare(`SELECT 1 AS yes FROM participants pa
        JOIN participants pb ON pb.room_id=pa.room_id AND pb.id<>pa.id
        JOIN rooms r ON r.id=pa.room_id
        WHERE pa.device_id IN (SELECT value FROM json_each(@owners))
          AND pb.device_id IN (SELECT value FROM json_each(@viewers))
          AND pa.access_revoked=0 AND pb.access_revoked=0
          AND r.status='open'${roomsExpiry?' AND (r.expires206 IS NULL OR r.expires206>@now)':''} LIMIT 1`)
      : null;
    statements={
      canonical: has('account_guests200')&&has('accounts200')
        ? db.prepare('SELECT a.principal FROM account_guests200 g JOIN accounts200 a ON a.id=g.account WHERE g.principal=?')
        : null,
      accountOfPrincipal: has('accounts200')?db.prepare('SELECT id FROM accounts200 WHERE principal=?'):null,
      searchVisible: has('user_privacy_settings')?db.prepare('SELECT allow_username_search AS visible FROM user_privacy_settings WHERE device_id=?'):null,
      card: has('profile_cards206')?db.prepare('SELECT photo,photo_scope AS photoScope FROM profile_cards206 WHERE account=?'):null,
      guestsOfAccount: has('account_guests200')?db.prepare('SELECT principal FROM account_guests200 WHERE account=?'):null,
      blocked: has('chat_request_blocks')?db.prepare('SELECT 1 AS yes FROM chat_request_blocks WHERE blocker_device_id=? AND blocked_device_id=? LIMIT 1'):null,
      sharedOpenRoom
    };
    return statements;
  }
  const json=list=>JSON.stringify([...new Set(list.filter(Boolean))]);
  // viewerDeviceId, subjectDeviceId -> published photo string (possibly '').
  function photoFor(viewerDeviceId,subjectDeviceId){
    const s=stmts();
    const subject=String(subjectDeviceId||'').trim();
    if(!subject||!s.card)return '';
    const canonical=id=>{const v=s.canonical?.get(String(id||'').trim());return v||String(id||'').trim();};
    const subjectId=canonical(subject);
    const viewer=String(viewerDeviceId||'').trim();
    const viewerId=viewer?canonical(viewer):'';
    const card=s.card.get(s.accountOfPrincipal?.get(subjectId)?.id ?? '');
    if(!card||!card.photo)return '';
    if(viewerId===subjectId)return card.photo;
    if(s.searchVisible&&Number(s.searchVisible.get(subjectId)?.visible??1)===0)return '';
    if(s.blocked&&(s.blocked.get(subject,viewer)||s.blocked.get(viewer,subject)))return '';
    if(card.photoScope==='all')return card.photo;
    if(card.photoScope==='peers'){
      // Mirror the public card endpoint: owner side and viewer side each also
      // include the guest principals linked to their accounts.
      const guestsOfAccount=aid=>aid&&s.guestsOfAccount?s.guestsOfAccount.all(aid).map(row=>row.principal):[];
      const subjectAccount=s.accountOfPrincipal?.get(subjectId)?.id||'';
      const viewerAccount=s.accountOfPrincipal?.get(viewerId)?.id||'';
      const owners=json([subject,subjectId,...guestsOfAccount(subjectAccount)]);
      const viewers=json([viewer,viewerId,...guestsOfAccount(viewerAccount)]);
      return s.sharedOpenRoom&&s.sharedOpenRoom.get({owners,viewers,now:Date.now()})?card.photo:'';
    }
    return '';
  }
  return {photoFor};
}

function installProfileCards({db,post,authorized,current,owns,check,sockets=null,userBlocks=null,ownerDevices=null}){
  db.exec(`CREATE TABLE IF NOT EXISTS profile_cards206(
    account TEXT PRIMARY KEY REFERENCES accounts200(id) ON DELETE CASCADE,
    bio TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '',
    bio_scope TEXT NOT NULL DEFAULT 'none', photo_scope TEXT NOT NULL DEFAULT 'none',
    revision INTEGER NOT NULL DEFAULT 1)`);
  const read=db.prepare('SELECT bio,photo,bio_scope AS bioScope,photo_scope AS photoScope,revision FROM profile_cards206 WHERE account=?');
  const blank={bio:'',photo:'',bioScope:'none',photoScope:'none',revision:0};
  const write=db.prepare(`INSERT INTO profile_cards206(account,bio,photo,bio_scope,photo_scope)
    VALUES(@account,@bio,@photo,@bioScope,@photoScope)
    ON CONFLICT(account) DO UPDATE SET bio=excluded.bio,photo=excluded.photo,
      bio_scope=excluded.bio_scope,photo_scope=excluded.photo_scope,revision=revision+1`);
  const scopes=new Set(['none','peers','all']);
  // Build 200.6: real-time invalidation of the public card. Only metadata is
  // pushed (username, revision, hasPhoto, photoScope); the photo bytes stay
  // behind the access-controlled `card` endpoint. Owners and room peers of the
  // subject receive the event; blocked pairs are excluded.
  const usernameByPrincipal=db.prepare('SELECT username_normalized AS username FROM user_profiles WHERE device_id=?');
  const peerDeviceIds=db.prepare(`SELECT DISTINCT p2.device_id AS device FROM participants p1
    JOIN participants p2 ON p2.room_id=p1.room_id AND p2.device_id<>p1.device_id AND p2.access_revoked=0
    JOIN rooms r ON r.id=p1.room_id
    WHERE p1.device_id IN (SELECT value FROM json_each(@ids))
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
      const payload={type:'profile:card',username:String(username).toLowerCase(),revision:card?.revision??0,hasPhoto:Boolean(card?.photo),photoScope:card?.photoScope||'none'};
      const targets=new Set(devices.filter(Boolean));
      for(const row of peerDeviceIds.all({ids:JSON.stringify([...targets]),now:Date.now()})){
        const peer=String(row.device||'').trim();
        if(!peer||targets.has(peer))continue;
        if(userBlocks&&userBlocks.relationship(peer,principal).communicationBlocked)continue;
        targets.add(peer);
      }
      const raw=JSON.stringify(payload);
      for(const id of targets){
        const bucket=sockets.get(id);
        if(!bucket)continue;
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
    check(scopes.has(bioScope)&&scopes.has(photoScope)&&typeof bio==='string'&&Array.from(bio).length<=150);
    check(typeof photo==='string'&&photo.length<=90100&&
      (photoScope==='none'?photo==='':/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(photo)));
    write.run({account,bio:bioScope==='none'?'':bio.trim(),photo,bioScope,photoScope});
    broadcastCardChange(account);
    return {card:read.get(account)};
  });
  post('unpublish-photo',req=>{
    const account=authorized(req).account;
    db.prepare("UPDATE profile_cards206 SET photo='',photo_scope='none',revision=revision+1 WHERE account=? AND photo_scope<>'none'").run(account);
    broadcastCardChange(account);
  });
  // Username privacy and block tables are installed by their respective modules.
  let findOwner,audience;
  post('card',(req,res,b)=>{
    const session=current(req);
    const viewer=session?.principal||(typeof b.viewer==='string'&&owns(req,b.viewer)?b.viewer:'');
    const username=typeof b.username==='string'?b.username.toLowerCase():'';
    check(/^[a-z0-9_]{4,32}$/.test(username));
    findOwner??=db.prepare(`SELECT p.device_id AS id,a.id AS account,COALESCE(s.allow_username_search,1) AS visible
      FROM user_profiles p JOIN accounts200 a ON a.principal=p.device_id
      LEFT JOIN user_privacy_settings s ON s.device_id=p.device_id
      WHERE p.username_normalized=?`);
    // Only a verified linked participant counts for peer visibility. Check
    // blocks in both directions, including the original pair of guest IDs.
    audience??=db.prepare(`WITH owner(id) AS (
        SELECT @owner UNION SELECT principal FROM account_guests200 WHERE account=@account
      ), viewer(id) AS (
        SELECT @viewer UNION SELECT principal FROM account_guests200 WHERE account=@session
      )
      SELECT EXISTS(SELECT 1 FROM chat_request_blocks WHERE
        (blocker_device_id IN owner AND blocked_device_id IN viewer) OR
        (blocker_device_id IN viewer AND blocked_device_id IN owner)) AS blocked,
      EXISTS(SELECT 1 FROM participants p JOIN participants v ON p.room_id=v.room_id AND p.id<>v.id
        JOIN rooms r ON p.room_id=r.id WHERE p.device_id IN owner AND v.device_id IN viewer
        AND p.access_revoked=0 AND v.access_revoked=0 AND r.status='open'
        AND (r.expires206 IS NULL OR r.expires206>@now)) AS peer`);
    const owner=findOwner.get(username),empty={bio:'',photo:''};
    if(!owner||!owner.visible)return empty;
    const card=read.get(owner.account);
    if(!card)return empty;
    const access=viewer&&audience.get({owner:owner.id,account:owner.account,viewer,session:session?.account||'',now:Date.now()});
    if(access?.blocked)return empty;
    const peer=viewer===owner.id||access?.peer;
    const allows=scope=>scope==='all'||(scope==='peers'&&peer);
    return {bio:allows(card.bioScope)?card.bio:'',photo:allows(card.photoScope)?card.photo:''};
  });
}
module.exports={installProfileCards,createPhotoAccess};
