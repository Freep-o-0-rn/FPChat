'use strict';
const forward214=require('./message-forward214');
const forwardPrivacy215=require('./forward-privacy215');
const contract = require('../public/location-contract194');
function installLocations194({app,db,q,isRoomOpen,userBlocks,sendToRoomParticipants,broadcastRoomMessage,broadcastUnreadState,messageToDto,sendPushForMessage,groupSource230,forwardActor231}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS message_locations194 (
      message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
      room_id INTEGER NOT NULL, session_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_locations194_room ON message_locations194(room_id);
    CREATE TRIGGER IF NOT EXISTS location194_delete AFTER DELETE ON messages
      BEGIN DELETE FROM message_locations194 WHERE message_id=OLD.id; END;
    CREATE TRIGGER IF NOT EXISTS location194_deleted AFTER UPDATE OF deleted_for_all ON messages
      WHEN NEW.deleted_for_all=1 BEGIN DELETE FROM message_locations194 WHERE message_id=NEW.id; END;
  `);
  const find=db.prepare(`SELECT l.session_json,m.sender_id,m.type FROM message_locations194 l
    JOIN messages m ON m.id=l.message_id AND m.room_id=l.room_id
    WHERE l.room_id=? AND l.message_id=? AND COALESCE(m.deleted_for_all,0)=0`);
  const roomLocations=db.prepare(`SELECT l.message_id,l.session_json,p.display_name FROM message_locations194 l
    JOIN messages m ON m.id=l.message_id AND m.room_id=l.room_id
    JOIN participants p ON p.id=m.sender_id AND p.room_id=l.room_id
    WHERE l.room_id=? AND m.type='live_location' AND COALESCE(m.deleted_for_all,0)=0 AND COALESCE(p.access_revoked,0)=0
    AND NOT EXISTS(SELECT 1 FROM message_hidden h WHERE h.room_id=l.room_id AND h.message_id=l.message_id AND h.device_id=?)
    ORDER BY l.message_id DESC`);
  const hidden=db.prepare('SELECT 1 FROM message_hidden WHERE room_id=? AND message_id=? AND device_id=?');
  const insert=db.prepare('INSERT INTO message_locations194(message_id,room_id,session_json) VALUES (?,?,?)');
  const update=db.prepare('UPDATE message_locations194 SET session_json=? WHERE room_id=? AND message_id=?');
  const owner=db.prepare('SELECT 1 FROM participants WHERE room_id=? AND id=? AND access_revoked=0');
  function fail(status,code){throw Object.assign(new Error(code),{status,code});}
  function auth(req,write){
    const room=q.findRoomByPublicId.get(req.params.publicId);
    if(!room)fail(404,'ROOM_NOT_FOUND');
    const deviceId=String(req.body?.deviceId||req.query?.deviceId||'');
    const actor=deviceId&&q.findParticipant.get(room.id,deviceId);
    if(!actor)fail(403,'ACCESS_REVOKED');
    if(write&&(!isRoomOpen(room)||!userBlocks.roomSendGuard(room.id,deviceId).ok))fail(403,'ROOM_UNAVAILABLE');
    return {room,actor,deviceId};
  }
  function read(ctx,id,allowHidden=false){
    if(!Number.isSafeInteger(id)||id<=0||(!allowHidden&&hidden.get(ctx.room.id,id,ctx.deviceId)))fail(404,'LOCATION_NOT_FOUND');
    const row=find.get(ctx.room.id,id);
    if(!row)fail(404,'LOCATION_NOT_FOUND');
    return JSON.parse(row.session_json);
  }
  function dto(ctx,id,s){
    const now=Date.now();
    let status=contract.status(s,now);
    if(status==='active'&&(!isRoomOpen(ctx.room)||!owner.get(ctx.room.id,s.authorId)))status='stopped';
    return {...s,messageId:id,status,serverTime:now};
  }
  function route(fn){return (req,res,next)=>{res.set('Cache-Control','no-store');try{fn(req,res);}catch(e){if(e.status)return res.status(e.status).json({ok:false,code:e.code});next(e);}};}
  const create=db.transaction((ctx,body,req)=>{
    const clientId=body.clientMessageId;
    if(typeof clientId!=='string'||!/^[a-f0-9-]{36}$/i.test(clientId))fail(400,'LOCATION_CLIENT_ID_INVALID');
    const forward=forward214.envelope(body.forward);
    if(forward&&body.type!=='location')fail(400,'FORWARD_LOCATION_STATIC_REQUIRED');
    const old=q.findMessageByClientId.get(ctx.room.id,ctx.actor.id,clientId);
    if(old){if(old.type!==body.type||!forward214.matches(old,forward)||(forward&&(old.iv!==body.title?.iv||old.ciphertext!==body.title?.ciphertext)))fail(409,'LOCATION_CLIENT_ID_CONFLICT');return {message:messageToDto(old),location:dto(ctx,Number(old.id),read(ctx,Number(old.id))),created:false};}
    const origin=forwardPrivacy215.validate(db,q,body,'location',forward,ctx.room,ctx.actor.device_id,groupSource230&&((source,_kind,authority)=>groupSource230(req,source,'location',ctx.room,ctx.actor.device_id,authority)),undefined,forward?forwardActor231?.(req,body.forwardAuthority231?.principal||ctx.actor.device_id):null);
    const session=contract.create({type:body.type,minutes:body.minutes,authorId:ctx.actor.id,point:body.point},Date.now());
    const title=contract.encryptedPoint(body.title);
    if(title.iv===session.point.iv)fail(400,'LOCATION_IV_REUSE');
    const id=Number(q.createMessage.run(ctx.room.id,ctx.actor.id,title.ciphertext,title.iv,session.type,clientId,null).lastInsertRowid);
    forward214.write(db,id,forward);forwardPrivacy215.store(db).remember(id,origin);
    insert.run(id,ctx.room.id,JSON.stringify(session));
    return {message:messageToDto(q.findMessageById.get(id,ctx.room.id)),location:dto(ctx,id,session),created:true};
  });
  const mutate=db.transaction((ctx,id,body)=>{
    const stopping=body.op==='stop';
    const current=read(ctx,id,stopping);
    if(current.authorId!==ctx.actor.id)fail(403,'LOCATION_FORBIDDEN');
    if(!stopping&&(!isRoomOpen(ctx.room)||!userBlocks.roomSendGuard(ctx.room.id,ctx.deviceId).ok))fail(403,'ROOM_UNAVAILABLE');
    const next=contract.mutate(current,body,ctx.actor.id,Date.now());
    if(next!==current)update.run(JSON.stringify(next),ctx.room.id,id);
    return {location:dto(ctx,id,next),changed:next!==current};
  });
  app.get('/api/rooms/:publicId/locations',route((req,res)=>{
    const ctx=auth(req,false),items=[],seen=new Set(),now=Date.now();
    if(isRoomOpen(ctx.room))for(const row of roomLocations.all(ctx.room.id,ctx.deviceId)){
      const s=JSON.parse(row.session_json);
      if(contract.status(s,now)!=='active'||seen.has(s.authorId))continue;
      seen.add(s.authorId);
      items.push({...s,messageId:row.message_id,status:'active',serverTime:now,name:String(row.display_name||'Участник'),own:s.authorId===ctx.actor.id});
    }
    res.json({ok:true,items,serverTime:now});
  }));
  app.post('/api/rooms/:publicId/locations',route((req,res)=>{
    const ctx=auth(req,true),result=create(ctx,req.body||{},req);
    if(result.created){
      broadcastRoomMessage(ctx.room,result.message,ctx.deviceId);broadcastUnreadState(ctx.room);
      Promise.resolve(sendPushForMessage({roomId:ctx.room.id,messageId:result.message.id,roomPublicId:ctx.room.public_id,senderDeviceId:ctx.deviceId,senderName:ctx.actor.display_name,preview:''})).catch(()=>{});
    }
    res.status(result.created?201:200).json({ok:true,...result});
  }));
  const path='/api/rooms/:publicId/messages/:messageId/location';
  app.get(path,route((req,res)=>{const ctx=auth(req,false),id=Number(req.params.messageId);res.json({ok:true,location:dto(ctx,id,read(ctx,id))});}));
  app.patch(path,route((req,res)=>{
    const ctx=auth(req,false),id=Number(req.params.messageId),result=mutate(ctx,id,req.body||{});
    if(result.changed)sendToRoomParticipants(ctx.room.public_id,{type:'location:update',roomId:ctx.room.public_id,messageId:id,revision:result.location.revision});
    res.json({ok:true,...result});
  }));
}
module.exports={installLocations194};
