'use strict';
// Account-owned phone book. No device IDs or account IDs leave this API.
// A saved contact is not a friendship and never grants access to a room.
const {randomUUID}=require('crypto');
function installContacts201({db,post,authorized,current,owns,check,sockets,ownerDevices,userBlocks}){
  db.exec(`CREATE TABLE IF NOT EXISTS contacts201(
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts200(id) ON DELETE CASCADE,
    subject TEXT NOT NULL, name TEXT NOT NULL, alias TEXT NOT NULL DEFAULT '',
    UNIQUE(owner,subject));
    CREATE INDEX IF NOT EXISTS contacts201_subject ON contacts201(subject);
    CREATE TABLE IF NOT EXISTS contact_migration201(owner TEXT NOT NULL,room TEXT NOT NULL,PRIMARY KEY(owner,room));`);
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
  let photoAccess;
  const access=()=>photoAccess??=require('./profile-cards206').createPhotoAccess(db);
  const roomIdOK=v=>typeof v==='string'&&/^[a-z0-9]{16}$/i.test(v);
  function roomAccess(req,id,device){
    if(!roomIdOK(id)||typeof device!=='string')return null;
    const me=current(req);
    if(me){
      if(!ownerDevices(me.account).includes(device)&&!imported.get(me.account,id,device))return null;
    }else if(!owns(req,device))return null;
    const room=roomById.get(id,Date.now());if(!room)return null;
    const members=participants.all(room.id),mine=members.find(x=>x.device_id===device&&!x.access_revoked);
    if(!mine)return null;
    return {room,viewer:device,peer:members.find(x=>x.id!==mine.id&&!x.access_revoked&&!x.device_id.startsWith('blocked-attempt:')),creator:members[0]?.id===mine.id,members};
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
  function add(me,subject){
    const id=person(subject),p=profile.get(id);
    if(!p||id===me.principal||access().relation(me.principal,id).blocked)return false;
    if(rows.all(me.account).some(r=>person(r.subject)===id))return true;
    check(rows.all(me.account).length<500,'CONTACT_LIMIT',409);
    insert.run(randomUUID(),me.account,id,p.name);
    return true;
  }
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
      out.push({presence,id:r.id,displayName:available?p.name:r.name,alias:r.alias,username:available?p.username:null,
        blocked:!!rel.blocked});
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
      else if(typeof b.username==='string'&&/^[a-z0-9_]{4,32}$/i.test(b.username)){
        const p=byUsername.get(b.username.toLowerCase());if(p&&profile.get(person(p.device_id))?.visible)id=p.device_id;
      }
      check(id&&add(me,id),'CONTACT_UNAVAILABLE',404);contactChanged(me,id);
    }else if(op==='remove'||op==='rename'){
      const r=typeof b.id==='string'&&find.get(me.account,b.id);check(r,'CONTACT_UNAVAILABLE',404);
      if(op==='remove'){
        for(const item of rows.all(me.account))if(person(item.subject)===person(r.subject))sql('DELETE FROM contacts201 WHERE owner=? AND id=?').run(me.account,item.id);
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
  post('room-faces201',(req,res,b)=>{
    check(Array.isArray(b.rooms)&&b.rooms.length<=20,'ROOM_FACES');
    const photos=access(),faces=[];
    for(const entry of b.rooms){
      const d=roomAccess(req,entry?.roomId,entry?.deviceId);if(!d)continue;
      const {room,peer,viewer,creator}=d;
      if(room.mode206?.startsWith('private')){
        faces.push({roomId:room.public_id,privateRoom:true,creator,revision:room.avatar201_revision,
          iv:room.avatar201_iv,ciphertext:room.avatar201_ciphertext});
      }else{
        const personId=peer&&person(peer.device_id),p=personId&&profile.get(personId),rel=peer&&photos.relation(viewer,peer.device_id);
        faces.push({roomId:room.public_id,displayName:rel?.blocked?'':(p?.visible?p.name:peer?.display_name)||'',
          username:!rel?.blocked&&p?.visible?p.username:null,photo:peer?photos.photoFor(viewer,peer.device_id,{roomKnown:true}):''});
      }
    }
    return {faces};
  });
  post('room-avatar201',(req,res,b)=>{
    const d=roomAccess(req,b.roomId,b.deviceId);
    check(d?.room?.mode206?.startsWith('private')&&d.creator,'FORBIDDEN',403);
    check(Number.isSafeInteger(b.revision)&&b.revision===d.room.avatar201_revision,'CARD_CHANGED',409);
    const empty=b.iv===''&&b.ciphertext==='';
    check(empty||typeof b.iv==='string'&&/^[A-Za-z0-9+/]{16}$/.test(b.iv)&&typeof b.ciphertext==='string'&&b.ciphertext.length<=125000&&/^[A-Za-z0-9+/]+={0,2}$/.test(b.ciphertext),'ROOM_AVATAR');
    sql('UPDATE rooms SET avatar201_iv=?,avatar201_ciphertext=?,avatar201_revision=avatar201_revision+1 WHERE id=?').run(b.iv,b.ciphertext,d.room.id);
    notify(d.members.filter(m=>!m.access_revoked).map(m=>m.device_id),{type:'room:avatar201',roomId:d.room.public_id,hasPhoto:!empty,revision:b.revision+1});
    return {revision:b.revision+1};
  });
}
module.exports={installContacts201};
