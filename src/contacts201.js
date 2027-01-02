'use strict';
const originals=require('./avatar-original206');
// Account-owned phone book. No device IDs or account IDs leave this API.
// A saved contact is not a friendship and never grants access to a room.
const {randomUUID,createHmac,timingSafeEqual}=require('crypto');
function installContacts201({db,post,authorized,current,owns,check,sockets,ownerDevices,userBlocks,avatarProofs213}){
  db.exec(`CREATE TABLE IF NOT EXISTS contacts201(
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts200(id) ON DELETE CASCADE,
    subject TEXT NOT NULL, name TEXT NOT NULL, alias TEXT NOT NULL DEFAULT '',
    UNIQUE(owner,subject));
    CREATE INDEX IF NOT EXISTS contacts201_subject ON contacts201(subject);
    CREATE TABLE IF NOT EXISTS contact_migration201(owner TEXT NOT NULL,room TEXT NOT NULL,PRIMARY KEY(owner,room));
    CREATE TABLE IF NOT EXISTS avatar_room_claims203(
      account TEXT NOT NULL REFERENCES accounts200(id) ON DELETE CASCADE,
      room TEXT NOT NULL,device TEXT NOT NULL,PRIMARY KEY(room,device));`);
  // Account-owned preference. Existing phone books keep all contacts; none become favorites automatically.
  if(!db.prepare('PRAGMA table_info(contacts201)').all().some(c=>c.name==='favorite220'))
    db.exec('ALTER TABLE contacts201 ADD COLUMN favorite220 INTEGER NOT NULL DEFAULT 0 CHECK(favorite220 IN (0,1))');
  const cols=db.prepare('PRAGMA table_info(rooms)').all().map(x=>x.name);
  for(const [key,def] of [['avatar201_iv',"TEXT NOT NULL DEFAULT ''"],['avatar201_ciphertext',"TEXT NOT NULL DEFAULT ''"],['avatar201_revision','INTEGER NOT NULL DEFAULT 0']]){
    if(!cols.includes(key))db.exec('ALTER TABLE rooms ADD COLUMN '+key+' '+def);
  }
  const sql=s=>db.prepare(s);
  const canonical=sql('SELECT a.principal FROM account_guests200 g JOIN accounts200 a ON a.id=g.account WHERE g.principal=?');
  const person=id=>canonical.get(id)?.principal||id;
  const profile=sql(`SELECT p.username_normalized username,COALESCE(NULLIF(i.display_name,''),p.display_name,'Пользователь FPChat') name,
    COALESCE(s.allow_username_search,1) visible FROM user_profiles p LEFT JOIN user_identities i ON i.device_id=p.device_id
    LEFT JOIN user_privacy_settings s ON s.device_id=p.device_id WHERE p.device_id=?`);
  const byUsername=sql('SELECT device_id FROM user_profiles WHERE username_normalized=?');
  const rows=sql('SELECT * FROM contacts201 WHERE owner=? ORDER BY rowid');
  const insert=sql('INSERT OR IGNORE INTO contacts201(id,owner,subject,name) VALUES(?,?,?,?)');
  const find=sql('SELECT * FROM contacts201 WHERE owner=? AND id=?');
  const migratedRoom=sql('SELECT 1 FROM contact_migration201 WHERE owner=? AND room=?');
  const roomById=sql("SELECT * FROM rooms WHERE public_id=? AND status='open' AND (expires206 IS NULL OR expires206>?)");
  const participants=sql('SELECT * FROM participants WHERE room_id=? ORDER BY id');
  const imported=sql('SELECT 1 FROM account_room_imports206 WHERE account=? AND room=? AND device=?');
  const registered=sql('SELECT id FROM accounts200 WHERE principal=? UNION SELECT account AS id FROM account_guests200 WHERE principal=?');
  // A room import alone is not ownership proof. Only a frozen recovery
  // challenge or a verified guest cookie may bind a participant for photos.
  const claim=sql(`SELECT a.principal,c.account FROM avatar_room_claims203 c
    JOIN account_room_imports206 i ON i.account=c.account AND i.room=c.room AND i.device=c.device
    JOIN accounts200 a ON a.id=c.account WHERE c.room=? AND c.device=?`);
  const saveClaim=sql(`INSERT INTO avatar_room_claims203(account,room,device) VALUES(?,?,?)
    ON CONFLICT(room,device) DO UPDATE SET account=excluded.account`);
  const enrollment=sql(`SELECT e.proof,e.room,e.salt FROM enrollment200 e
    JOIN rooms r ON r.public_id=e.room JOIN participants p ON p.room_id=r.id AND p.device_id=e.principal
    JOIN recovery c ON c.room_id=r.id AND c.device_id=e.principal
    WHERE e.principal=? AND p.access_revoked=0 AND c.revoked=0`);
  const olderProof=sql(`SELECT f.room,f.salt,f.proof FROM guest_login_proofs206 f
    JOIN rooms r ON r.public_id=f.room JOIN recovery c ON c.room_id=r.id AND c.device_id=f.guest
    JOIN participants p ON p.room_id=r.id AND p.device_id=f.guest
    WHERE f.guest=? AND f.room=? AND c.revoked=0 AND p.access_revoked=0
      AND c.recovery_verifier=f.proof AND c.recovery_salt=f.salt`);
  let photoAccess;
  const access=()=>photoAccess??=require('./profile-cards206').createPhotoAccess(db);
  const roomIdOK=v=>typeof v==='string'&&/^[a-z0-9]{16}$/i.test(v);
  function membership(id,device){
    if(!roomIdOK(id)||typeof device!=='string'||device.length>64)return null;
    const room=roomById.get(id,Date.now());if(!room)return null;
    const members=participants.all(room.id),mine=members.find(x=>x.device_id===device&&!x.access_revoked);
    if(!mine)return null;
    return {room,viewer:device,peer:members.find(x=>x.id!==mine.id&&!x.access_revoked&&!x.device_id.startsWith('blocked-attempt:')),creator:members[0]?.id===mine.id,members};
  }
  function roomAccess(req,id,device){
    if(!roomIdOK(id)||typeof device!=='string')return null;
    const me=current(req);
    if(me){
      if(!ownerDevices(me.account).includes(device)&&!imported.get(me.account,id,device))return null;
    }else if(!owns(req,device))return null;
    return membership(id,device);
  }
  // Read-only avatar challenge for a historical guest. The proof is tied to
  // this room and participant, and is based on the frozen enrollment evidence,
  // never on a mutable recovery verifier or a bare device id.
  function avatarAccess(req,entry){
    const id=entry?.roomId,device=entry?.deviceId,d=membership(id,device);
    if(!d)return {};
    const me=current(req),owner=registered.get(device,device);
    if(d.room.mode206?.startsWith('private')){
      return {data:roomAccess(req,id,device)};
    }
    if(owner){
      return me?.account===owner.id?{data:{...d,principal:me.principal,verified:true}}:{};
    }
    const importedRoom=!!me&&!!imported.get(me.account,id,device);
    if(me&&!importedRoom)return {};
    if(importedRoom&&claim.get(id,device)?.account===me.account)
      return {data:{...d,principal:me.principal,verified:true}};
    const fallback=importedRoom?{data:{...d,principal:me.principal,verified:false}}:{};
    function verifiedAccess({roomSnapshot=false}={}){
      if(importedRoom){
        const previous=claim.get(id,device);
        // A newly migrated room-scoped key can fill an absent binding but
        // must not replace an established association with another account.
        if(roomSnapshot&&previous&&previous.account!==me.account)return fallback;
        saveClaim.run(me.account,id,device);
        if(d.peer){
          const peer=d.peer.device_id,peerOwner=registered.get(peer,peer)||claim.get(id,peer);
          const targets=[peer,...(peerOwner?ownerDevices(peerOwner.id||peerOwner.account):[])];
          notify(targets,{type:'room:avatar201',roomId:id,hasPhoto:!previous});
        }
        if(previous&&previous.account!==me.account)notify(ownerDevices(previous.account),{type:'room:avatar201',roomId:id,hasPhoto:false});
      }
      return {data:{...d,principal:me?.principal||device,verified:true}};
    }
    // An authenticated guest cookie can also prove a selected room after
    // a detached registration. An import alone still grants no identity.
    if(owns(req,device))return verifiedAccess();
    const anchor=enrollment.get(device),older=olderProof.get(device,id),roomProof=avatarProofs213?.read(device,id);
    // Prior frozen evidence wins when keys refer to the same room. Exact
    // room evidence is available even when the enrollment anchor is absent
    // from the client's saved chats.
    const keys=[...new Map([roomProof,older,anchor].filter(x=>x?.proof&&x.room&&x.salt).map(x=>[x.room,x])).values()];
    const submitted=[{proofRoom:entry.proofRoom,proof:entry.proof},
      ...(Array.isArray(entry.proofs213)?entry.proofs213.slice(0,2):[])];
    const supplied=submitted.filter(x=>typeof x?.proof==='string'&&/^[a-f0-9]{64}$/.test(x.proof)&&typeof x.proofRoom==='string');
    if(supplied.length){
      for(const item of supplied){
        const key=keys.find(x=>x.room===item.proofRoom);
        if(!key)continue;
        const expected=createHmac('sha256',key.proof).update(JSON.stringify(['FPChat/avatar203',id,device,me?.account||''])).digest();
        if(timingSafeEqual(expected,Buffer.from(item.proof,'hex')))return verifiedAccess({roomSnapshot:key===roomProof});
      }
      return fallback;
    }
    return {...fallback,challenge:keys.length?{roomId:id,keys:keys.map(({room,salt})=>({room,salt}))}:null};
  }
  function notify(ids,payload){
    const raw=JSON.stringify(payload);
    const targets=new Set(ids);for(const id of ids){const a=sql('SELECT id FROM accounts200 WHERE principal=? UNION SELECT account AS id FROM account_guests200 WHERE principal=?').get(id,id);if(a)for(const alias of ownerDevices(a.id))targets.add(alias);}
    for(const id of targets)for(const ws of sockets?.get(id)||[])if(ws.readyState===1){
      if(payload.roomId&&(ws.catalog206&&!ws.catalog206.has(payload.roomId)))continue;
      if(payload.roomId&&roomById.get(payload.roomId,Date.now())?.mode206==='private'&&!ws.local206?.has(payload.roomId))continue;
      try{ws.send(raw);}catch{}
    }
  }
  function changed(me){notify(ownerDevices(me.account),{type:'contacts:changed201'});}
  function contactChanged(me,subject){
    changed(me);
    const account=sql('SELECT id FROM accounts200 WHERE principal=?').get(person(subject));
    if(account){const p=profile.get(me.principal);
      notify(ownerDevices(account.id),p?.visible&&p.username?{type:'profile:access201',username:p.username,photoVisible:!!access().photoFor(person(subject),me.principal)}:{type:'profile:access201'});
    }
  }
  function add(me,subject,{groupScoped=false}={}){
    const id=person(subject),p=profile.get(id)||(groupScoped?sql('SELECT display_name name FROM user_identities WHERE device_id=?').get(id):null);
    if(!p||id===me.principal||access().relation(me.principal,id).blocked)return false;
    if(rows.all(me.account).some(r=>person(r.subject)===id))return true;
    check(rows.all(me.account).length<500,'CONTACT_LIMIT',409);
    insert.run(randomUUID(),me.account,id,p.name);
    return true;
  }
  let groupCard=()=>null;
  function list(me){
    const seen=new Set(),out=[];
    for(const r of rows.all(me.account)){
      const id=person(r.subject);if(seen.has(id)||id===me.principal)continue;seen.add(id);
      const p=profile.get(id),rel=access().relation(me.principal,id),available=!!p&&!rel.blocked;
      let presence=null;
      if(available&&userBlocks){
        const peer=sql(`SELECT p.* FROM participants p JOIN participants v ON v.room_id=p.room_id AND v.id<>p.id
          JOIN rooms r ON r.id=p.room_id WHERE p.device_id IN (SELECT value FROM json_each(?)) AND v.device_id IN (SELECT value FROM json_each(?))
          AND p.access_revoked=0 AND v.access_revoked=0 AND r.status='open' AND (r.expires206 IS NULL OR r.expires206>?) ORDER BY p.online DESC,p.last_seen_at DESC LIMIT 1`)
          .get(JSON.stringify([id,r.subject]),JSON.stringify(ownerDevices(me.account)),Date.now());
        if(peer){const {participantId,deviceId,displayName,...projected}=userBlocks.participantPresenceDto(peer,me.principal);presence=projected;}
      }
      const scoped=rel.blocked?null:groupCard(me,id,!p?.visible);if(!presence&&scoped)presence=scoped.presence;
      out.push({presence,...(scoped&&!p?.visible?{avatarUrl:scoped.avatarUrl}:{}),id:r.id,displayName:available?p.name:scoped?.name||r.name,alias:r.alias,username:available&&p.visible?p.username:null,
        blocked:!!rel.blocked,favorite:!!r.favorite220});
    }
    return out;
  }
  post('contacts201',(req,res,b)=>{
    const me=authorized(req);
    const op=b.action||'list';
    if(op==='list'){
      // Convert the old encrypted vault's room favourites exactly once. Removed
      // contacts cannot be silently re-added by a second device's old snapshot.
      if(Array.isArray(b.legacy)){
        check(b.legacy.length<=500,'CONTACT_LIMIT');
        let migrated=false;
        db.transaction(()=>{for(const row of b.legacy){
          if(!roomIdOK(row?.roomId)||migratedRoom.get(me.account,row.roomId))continue;
          const found=roomAccess(req,row?.roomId,row?.deviceId);
          if(!found?.peer)continue;
          const mark=sql('INSERT OR IGNORE INTO contact_migration201 VALUES(?,?)').run(me.account,row.roomId);
          if(mark.changes){add(me,found.peer.device_id);migrated=true;}
        }})();
        if(migrated)changed(me);
      }
    }else if(op==='add'){
      let id;
      if(typeof b.roomId==='string')id=roomAccess(req,b.roomId,b.deviceId)?.peer?.device_id;
      else if(typeof b.username==='string'&&/^[a-z0-9_]{1,32}$/i.test(b.username)){
        const p=byUsername.get(b.username.toLowerCase());if(p&&profile.get(person(p.device_id))?.visible)id=p.device_id;
      }
      check(id&&add(me,id),'CONTACT_UNAVAILABLE',404);contactChanged(me,id);
    }else if(['remove','rename','favorite','block'].includes(op)){
      const r=typeof b.id==='string'&&find.get(me.account,b.id);check(r,'CONTACT_UNAVAILABLE',404);
      if(op==='remove'){
        for(const item of rows.all(me.account))if(person(item.subject)===person(r.subject))sql('DELETE FROM contacts201 WHERE owner=? AND id=?').run(me.account,item.id);
      }else if(op==='favorite'){
        check(typeof b.favorite==='boolean','CONTACT_FAVORITE');
        // Old guest aliases may resolve to the same person; keep their preference consistent.
        db.transaction(()=>{for(const item of rows.all(me.account))if(person(item.subject)===person(r.subject))
          sql('UPDATE contacts201 SET favorite220=? WHERE owner=? AND id=?').run(b.favorite?1:0,me.account,item.id);})();
      }else if(op==='block'){
        const subject=person(r.subject);
        check(subject!==me.principal&&profile.get(subject)&&userBlocks,'CONTACT_UNAVAILABLE',404);
        check(userBlocks.block(me.principal,subject).ok,'USER_BLOCK_INVALID');
      }else{
        check(typeof b.alias==='string'&&Array.from(b.alias.trim()).length<=48,'CONTACT_NAME');
        sql('UPDATE contacts201 SET alias=? WHERE owner=? AND id=?').run(b.alias.trim(),me.account,r.id);
      }
      if(op==='remove')contactChanged(me,r.subject);else changed(me);
    }else check(false,'CONTACT_ACTION');
    return {contacts:list(me)};
  });
  // A bounded room-metadata request uses authenticated membership, never just a
  // claimed target ID. Private room photos are encrypted using the room key.
  function roomOriginal(room,known){
    const token='room:'+room.public_id+':'+room.avatar201_revision;
    if(!sql('SELECT 1 FROM room_avatar_original206 WHERE room_id=? AND revision=?').get(room.id,room.avatar201_revision))return {original206:null};
    return known===token?{originalCached206:true,originalToken206:token}:{originalToken206:token,original206:sql('SELECT iv,ciphertext FROM room_avatar_original206 WHERE room_id=? AND revision=?').get(room.id,room.avatar201_revision)};
  }
  post('room-faces201',(req,res,b)=>{
    check(Array.isArray(b.rooms)&&b.rooms.length<=20,'ROOM_FACES');
    check(b.original206!==true||b.rooms.length===1,'ROOM_FACES');
    const photos=access(),faces=[],challenges=[];
    for(const entry of b.rooms){
      const {data:d,challenge}=avatarAccess(req,entry);
      if(challenge)challenges.push(challenge);
      if(!d)continue;
      const {room,peer,viewer,principal=viewer,creator,verified}=d;
      if(room.mode206?.startsWith('private')){
        // A room image and a person are different subjects. Use the existing
        // participant's photo audience, never the encrypted private room photo.
        const personId=peer&&person(peer.device_id),p=personId&&profile.get(personId);
        const photoPerson=peer&&(registered.get(peer.device_id,peer.device_id)?personId:claim.get(room.public_id,peer.device_id)?.principal||personId);
        const rel=peer&&photos.relation(principal,photoPerson,{roomViewer:viewer,roomSubject:peer.device_id});
        const peerPhoto=peer?photos.photoFor(principal,photoPerson,{roomKnown:!!verified,roomViewer:viewer,roomSubject:peer.device_id}):'';
        faces.push({roomId:room.public_id,privateRoom:true,creator,revision:room.avatar201_revision,
          peerParticipantId:peer?.id||null,peerUsername:!rel?.blocked&&p?.visible?p.username:null,peerDisplayName:rel?.blocked?'':(p?.visible?p.name:peer?.display_name)||'',peerPhoto,
          iv:room.avatar201_iv,ciphertext:room.avatar201_ciphertext,
          ...(b.original206===true&&room.avatar201_ciphertext?roomOriginal(room,b.knownOriginal206):{})});
      }else{
        const personId=peer&&person(peer.device_id),p=personId&&profile.get(personId);
        // Only verified room-scoped claims select an old peer's account photo;
        // their name/username and other profile data keep the old rules.
        const photoPerson=peer&&(registered.get(peer.device_id,peer.device_id)?personId:claim.get(room.public_id,peer.device_id)?.principal||personId);
        const rel=peer&&photos.relation(principal,photoPerson,{roomViewer:viewer,roomSubject:peer.device_id});
        const photo=peer?photos.photoFor(principal,photoPerson,{roomKnown:!!verified,roomViewer:viewer,roomSubject:peer.device_id}):'';
        faces.push({roomId:room.public_id,peerParticipantId:peer?.id||null,displayName:rel?.blocked?'':(p?.visible?p.name:peer?.display_name)||'',
          username:!rel?.blocked&&p?.visible?p.username:null,photo,...(b.original206===true&&photo?originals.readProfile(db,rel.subjectAccount,photo,b.knownOriginal206):{})});
      }
    }
    return {faces,challenges};
  });
  post('room-avatar201',(req,res,b)=>{
    const d=roomAccess(req,b.roomId,b.deviceId);
    check(d?.room?.mode206?.startsWith('private')&&d.creator,'FORBIDDEN',403);
    check(Number.isSafeInteger(b.revision)&&b.revision===d.room.avatar201_revision,'CARD_CHANGED',409);
    const empty=b.iv===''&&b.ciphertext==='';
    check(empty||typeof b.iv==='string'&&/^[A-Za-z0-9+/]{16}$/.test(b.iv)&&typeof b.ciphertext==='string'&&b.ciphertext.length<=125000&&/^[A-Za-z0-9+/]+={0,2}$/.test(b.ciphertext),'ROOM_AVATAR');
    check(b.original206===undefined||!empty&&originals.validEncrypted(b.original206),'ROOM_AVATAR');
    db.transaction(()=>{
      sql('UPDATE rooms SET avatar201_iv=?,avatar201_ciphertext=?,avatar201_revision=avatar201_revision+1 WHERE id=?').run(b.iv,b.ciphertext,d.room.id);
      sql('DELETE FROM room_avatar_original206 WHERE room_id=?').run(d.room.id);
      if(b.original206)sql('INSERT INTO room_avatar_original206 VALUES(?,?,?,?)').run(d.room.id,b.revision+1,b.original206.iv,b.original206.ciphertext);
    })();
    notify(d.members.filter(m=>!m.access_revoked).map(m=>m.device_id),{type:'room:avatar201',roomId:d.room.public_id,hasPhoto:!empty,revision:b.revision+1});
    return {revision:b.revision+1};
  });
  // Group caller must first authorize both live memberships with needMember.
  return Object.freeze({
    setGroupCard(resolver){if(typeof resolver==='function')groupCard=resolver;},
    contactId(me,subject){return rows.all(me.account).find(r=>person(r.subject)===person(subject))?.id||null;},
    addGroupMember(me,subject){
      check(me.account&&registered.get(subject,subject)&&add(me,subject,{groupScoped:true}),'CONTACT_UNAVAILABLE',404);
      contactChanged(me,subject);return {contacts:list(me),contactId:rows.all(me.account).find(r=>person(r.subject)===subject)?.id||null};
    }
  });
}
module.exports={installContacts201};
