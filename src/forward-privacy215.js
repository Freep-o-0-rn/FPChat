'use strict';
// Account owners share one policy; guests are scoped to the existing device
// identity. Room-specific legacy ownership only counts after a verified claim.
const forward=require('./message-forward214');
const stores=new WeakMap();
function fail(code,status=403){throw Object.assign(Error(code),{status,code});}
function store(db){
  if(stores.has(db))return stores.get(db);
  db.exec('CREATE TABLE IF NOT EXISTS forward_privacy215(owner_key TEXT PRIMARY KEY,blocked INTEGER NOT NULL CHECK(blocked IN(0,1)))');
  db.exec('CREATE TABLE IF NOT EXISTS forward_origin215(message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,principal TEXT NOT NULL,room_public_id TEXT)');
  const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").pluck().all());
  const owns=tables.has('accounts200')&&tables.has('account_guests200')?db.prepare('SELECT id FROM accounts200 WHERE principal=? UNION ALL SELECT account FROM account_guests200 WHERE principal=?'):null;
  const claim=tables.has('avatar_room_claims203')&&tables.has('account_room_imports206')?db.prepare(`SELECT c.account AS id FROM avatar_room_claims203 c JOIN account_room_imports206 i ON i.account=c.account AND i.room=c.room AND i.device=c.device WHERE c.room=? AND c.device=?`):null;
  const read=db.prepare('SELECT blocked FROM forward_privacy215 WHERE owner_key=?');
  const write=db.prepare('INSERT INTO forward_privacy215 VALUES (?,?) ON CONFLICT(owner_key) DO UPDATE SET blocked=excluded.blocked');
  const inherited=owns?db.prepare(`SELECT 1 FROM forward_privacy215 f WHERE f.blocked=1 AND f.owner_key IN(
    SELECT 'device:'||principal FROM accounts200 WHERE id=? UNION ALL SELECT 'device:'||principal FROM account_guests200 WHERE account=?
   ) LIMIT 1`):null;
  const hidden=db.prepare('SELECT 1 FROM message_hidden WHERE room_id=? AND message_id=? AND device_id=?');
  function owner(device,room){
    const direct=owns?.get(device,device)?.id;if(direct)return 'account:'+direct;
    if(room){const rows=claim?.all(room,device)||[];if(rows.length===1)return 'account:'+rows[0].id;}
    return 'device:'+device;
  }
  function blocked(device,room){
    const key=owner(device,room),explicit=read.get(key);if(explicit)return explicit.blocked===1;
    if(key.startsWith('account:')){const account=key.slice(8);return !!inherited?.get(account,account)||read.get('device:'+device)?.blocked===1;}
    return false;
  }
  const originRead=db.prepare('SELECT principal,room_public_id AS roomId FROM forward_origin215 WHERE message_id=?');
  const originWrite=db.prepare('INSERT INTO forward_origin215(message_id,principal,room_public_id) VALUES(?,?,?)');
  const original=(room,row)=>originRead.get(row.id)||{principal:row.sender_device_id,roomId:room.public_id};
  const remember=(id,origin)=>{if(origin)originWrite.run(id,origin.principal,origin.roomId||null);};
  const api={owner,blocked,write,hidden,original,remember};stores.set(db,api);return api;
}
function allowed(db,room,row,deviceId){
  if(!row||!forward.TYPES.has(row.type)||row.deleted_for_all)return false;
  const s=store(db),author=row.sender_device_id;
  const actor=s.owner(deviceId,room.public_id),origin=s.original(room,row);
  return (s.owner(author,room.public_id)===actor||!s.blocked(author,room.public_id))&&
    (s.owner(origin.principal,origin.roomId)===actor||!s.blocked(origin.principal,origin.roomId));
}
function exactSource(db,q,roomId,messageId,deviceId){
  const room=q.findRoomByPublicId.get(String(roomId||''));
  if(!room||typeof deviceId!=='string'||!q.findParticipant.get(room.id,deviceId))fail('ACCESS_REVOKED');
  const id=Number(messageId),row=Number.isSafeInteger(id)&&id>0?q.findMessageById.get(id,room.id):null;
  if(!row||row.deleted_for_all||!forward.TYPES.has(row.type)||store(db).hidden.get(room.id,id,deviceId))fail('MESSAGE_UNAVAILABLE',404);
  return {room,row};
}
const attachmentClass=value=>value==='audio'||value==='voice'?'audio':value==='file'||value==='files'?'file':['image','video','photo_video','gif_sticker'].includes(value)?'visual':null;
function sameAttachments(source,target){
  const classify=items=>items.map(attachmentClass).sort();
  const a=classify(source),b=classify(target);
  return a.length===b.length&&!a.includes(null)&&!b.includes(null)&&a.every((v,i)=>v===b[i]);
}
function validate(db,q,body,kind,meta,destinationRoom,destinationDevice,groupSource230,targetMedia){
  if(!meta)return;
  const source=body.forwardSource215;
  if(source?.groupId){
    if(!groupSource230||source.roomId||!Number.isSafeInteger(source.messageId))fail('FORWARD_SOURCE_REQUIRED',400);
    const origin=groupSource230(source,kind);if(kind==='media'&&!sameAttachments(origin.attachmentKinds,targetMedia||[]))fail('FORWARD_TYPE_MISMATCH',400);return origin;
  }
  if(!source||typeof source.deviceId!=='string'||typeof source.roomId!=='string'||!Number.isSafeInteger(source.messageId))fail('FORWARD_SOURCE_REQUIRED',400);
  const {room,row}=exactSource(db,q,source.roomId,source.messageId,source.deviceId);
  const s=store(db);
  if(s.owner(source.deviceId,room.public_id)!==s.owner(destinationDevice,destinationRoom.public_id))fail('FORWARD_SOURCE_ACTOR_MISMATCH');
  if(!allowed(db,room,row,source.deviceId))fail('FORWARD_FORBIDDEN');
  const expected=row.type==='live_location'?'location':row.type;
  if(kind!==expected)fail('FORWARD_TYPE_MISMATCH',400);
  if(kind==='media'&&!sameAttachments(q.listMediaByMessageId.all(row.id).map(x=>x.media_kind),targetMedia||[]))fail('FORWARD_TYPE_MISMATCH',400);
  return s.original(room,row);
}
function install({app,db,q,accounts}){
  const s=store(db);
  const wrap=fn=>(req,res,next)=>{res.set('Cache-Control','no-store');try{fn(req,res);}catch(e){if(e.status)return res.status(e.status).json({ok:false,code:e.code});next(e);}};
  function actor(value){if(typeof value!=='string'||!value.trim()||value.length>64||value!==value.trim())fail('INVALID_DEVICE',400);return value;}
  app.get('/api/profile/messages215',wrap((req,res)=>{
    const device=actor(req.query.deviceId);res.json({ok:true,blockForwarding:s.blocked(device),...accounts.privacy215(req,device)});
  }));
  app.patch('/api/profile/messages215',wrap((req,res)=>{
    const device=actor(req.body?.deviceId),blocked=req.body?.blockForwarding;
    if(typeof blocked!=='boolean')fail('PRIVACY_FIELDS_REQUIRED',400);
    if(!accounts.privacy215(req,device,blocked,req.body?.proof215))fail('GUEST_PROOF_REQUIRED');
    s.write.run(s.owner(device),blocked?1:0);res.json({ok:true,blockForwarding:blocked});
  }));
  app.get('/api/rooms/:publicId/forward215/allowed',wrap((req,res)=>{
    const device=actor(req.query.deviceId),room=q.findRoomByPublicId.get(req.params.publicId);
    if(!room||!q.findParticipant.get(room.id,device))fail('ACCESS_REVOKED');
    const ids=[...new Set(String(req.query.ids||'').split(',').map(Number))];
    if(!ids.length||ids.length>100||ids.some(id=>!Number.isSafeInteger(id)||id<=0))fail('INVALID_MESSAGE_IDS',400);
    res.json({ok:true,allowed:ids.filter(id=>{try{const {row}=exactSource(db,q,room.public_id,id,device);return allowed(db,room,row,device);}catch{return false;}})});
  }));
}
module.exports={install,allowed,validate,exactSource,store,sameAttachments};
