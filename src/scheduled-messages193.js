'use strict';

// Durable sender-only queue. Only ciphertext, IV and routing metadata are stored.
function installScheduled193({app,db,q,isRoomOpen,userBlocks,messageToDto,broadcastRoomMessage,broadcastUnreadState,sendPushForMessage,cleanupMedia,mediaThumbnailUrl,tickGroupScheduled}) {
  db.exec("CREATE TABLE IF NOT EXISTS scheduled_messages193 (id INTEGER PRIMARY KEY AUTOINCREMENT, room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, sender_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE, client_id TEXT NOT NULL, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, reply_id INTEGER, due_ms INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1, error TEXT, UNIQUE(room_id,sender_id,client_id)); CREATE INDEX IF NOT EXISTS idx_scheduled193_due ON scheduled_messages193(due_ms) WHERE error IS NULL");
  if(!db.prepare('PRAGMA table_info(scheduled_messages193)').all().some(c=>c.name==='message_type')) db.exec("ALTER TABLE scheduled_messages193 ADD COLUMN message_type TEXT NOT NULL DEFAULT 'text'");
  db.exec("CREATE TABLE IF NOT EXISTS scheduled_media_sent193(room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,sender_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,client_id TEXT NOT NULL,message_id INTEGER NOT NULL,PRIMARY KEY(room_id,sender_id,client_id))");
  const query={
    media:db.prepare("SELECT * FROM media WHERE scheduled_id=? AND status='scheduled' ORDER BY file_order,id"),
    reserve:db.prepare("UPDATE media SET status='scheduled',scheduled_id=? WHERE id=? AND room_id=? AND upload_device_id=? AND status='pending' AND message_id IS NULL AND scheduled_id IS NULL"),
    attach:db.prepare("UPDATE media SET status='attached',message_id=?,scheduled_id=NULL,updated_at=datetime('now') WHERE id=? AND scheduled_id=? AND status='scheduled'"),
    removeMedia:db.prepare("DELETE FROM media WHERE scheduled_id=? AND status='scheduled'"),
    sent:db.prepare('SELECT message_id FROM scheduled_media_sent193 WHERE room_id=? AND sender_id=? AND client_id=?'),
    recordSent:db.prepare('INSERT INTO scheduled_media_sent193(room_id,sender_id,client_id,message_id) VALUES(?,?,?,?)'),
    find:db.prepare('SELECT * FROM scheduled_messages193 WHERE room_id=? AND sender_id=? AND client_id=?'),
    list:db.prepare('SELECT * FROM scheduled_messages193 WHERE room_id=? AND sender_id=? ORDER BY due_ms,id'),
    insert:db.prepare('INSERT INTO scheduled_messages193(room_id,sender_id,client_id,ciphertext,iv,reply_id,due_ms,message_type) VALUES(?,?,?,?,?,?,?,?)'),
    update:db.prepare('UPDATE scheduled_messages193 SET ciphertext=?,iv=?,due_ms=?,revision=revision+1,error=NULL WHERE id=? AND revision=?'),
    remove:db.prepare('DELETE FROM scheduled_messages193 WHERE id=?'),
    due:db.prepare('SELECT * FROM scheduled_messages193 WHERE error IS NULL AND due_ms<=? ORDER BY due_ms,id LIMIT 100'),
    failed:db.prepare('UPDATE scheduled_messages193 SET error=?,revision=revision+1 WHERE id=?'),
    byId:db.prepare('SELECT * FROM scheduled_messages193 WHERE id=?'),
    sender:db.prepare('SELECT * FROM participants WHERE id=? AND room_id=? AND access_revoked=0')
  };
  const dto=row=>({clientId:row.client_id,ciphertext:row.ciphertext,iv:row.iv,replyToMessageId:row.reply_id,dueAt:row.due_ms,revision:row.revision,error:row.error,type:row.message_type,media:row.message_type==='media'?query.media.all(row.id).map(m=>({id:m.id,public_id:m.public_id,media_kind:m.media_kind,mime_type:m.mime_type,size_bytes:m.size_bytes})):[]});
  const bad=(res,status,error)=>res.status(status).json({ok:false,error});
  function auth(req,res,write=false){
    const room=q.findRoomByPublicId.get(String(req.params.publicId||''));
    const deviceId=String(req.body?.deviceId||req.query.deviceId||'');
    const sender=room&&q.findParticipant.get(room.id,deviceId);
    if(!sender){bad(res,403,'ACCESS_REVOKED');return null;}
    if(write&&(!isRoomOpen(room)||!userBlocks.roomSendGuard(room.id,deviceId).ok)){bad(res,409,'ROOM_UNAVAILABLE');return null;}
    return {room,sender,deviceId};
  }
  function payload(body){
    const ciphertext=typeof body.ciphertext==='string'?body.ciphertext:'';
    const iv=typeof body.iv==='string'?body.iv:'';
    const dueAt=body.dueAt;
    const base64=/^[A-Za-z0-9+/]+={0,2}$/;
    if(!base64.test(ciphertext)||ciphertext.length>100000||ciphertext.length%4||Buffer.from(ciphertext,'base64').length<(body.messageType==='media'?16:17)||!base64.test(iv)||iv.length!==16||Buffer.from(iv,'base64').length!==12) return null;
    if(!Number.isSafeInteger(dueAt)||dueAt<=Date.now()||dueAt>Date.now()+366*86400000) return null;
    return {ciphertext,iv,dueAt};
  }
  const clientId=req=>String(req.params.clientId||req.body?.clientId||'');
  const validId=id=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
  const base='/api/rooms/:publicId/scheduled';
  // Notification of queue activity must NOT leak to the peer: use polling, not a room broadcast.
  function published(room,sender,id){return q.findMessageByClientId.get(room.id,sender.id,id)||query.sent.get(room.id,sender.id,id);}
  const commit=db.transaction((id,now,force=false,expectedRevision=null)=>{
    const row=query.byId.get(id);
    if(!row||(!force&&(row.error||row.due_ms>now))||(expectedRevision!==null&&row.revision!==expectedRevision))return null;
    const room=q.findRoomById.get(row.room_id),sender=query.sender.get(row.sender_id,row.room_id);
    if(!room||!sender||!isRoomOpen(room)||!userBlocks.roomSendGuard(room.id,sender.device_id).ok){
      query.failed.run('ROOM_UNAVAILABLE',row.id);return {failed:true};
    }
    let message=published(room,sender,row.client_id),created=false;
    if(!message){
      const reply=row.reply_id&&q.findMessageInRoom.get(row.reply_id,room.id)?row.reply_id:null;
      const isMedia=row.message_type==='media';
      const media=isMedia?query.media.all(row.id):[];
      if(isMedia&&!media.length){query.failed.run('MEDIA_UNAVAILABLE',row.id);return {failed:true};}
      const result=q.createMessage.run(room.id,sender.id,row.ciphertext,row.iv,isMedia?'media':'text',isMedia?null:row.client_id,reply);
      const messageId=Number(result.lastInsertRowid);
      for(const item of media)if(query.attach.run(messageId,item.id,row.id).changes!==1)throw Error('scheduled media attach failed');
      if(isMedia)query.recordSent.run(room.id,sender.id,row.client_id,messageId);
      message=q.findMessageById.get(messageId,room.id);
      if(!message)throw Error('scheduled message insert failed');
      created=true;
    }
    query.remove.run(row.id);
    const dto=created?messageToDto(message):null;
    if(dto?.type==='media')dto.media=q.listMediaByMessageId.all(dto.id).map(m=>({...m,thumbnail_url:mediaThumbnailUrl(m)}));
    return {room,sender,message:dto,created};
  });
  function publish(result){
    if(!result?.created)return;
    const {room,sender,message}=result;
    try{broadcastRoomMessage(room,message,sender.device_id);broadcastUnreadState(room);}catch(error){console.warn('[scheduled193] realtime delivery failed',error.message);}
    // No plaintext preview is persisted or sent to the server for scheduled messages.
    Promise.resolve().then(()=>sendPushForMessage({roomId:room.id,messageId:message.id,roomPublicId:room.public_id,senderDeviceId:sender.device_id,senderName:sender.display_name,preview:''})).catch(error=>console.warn('[scheduled193] push failed',error.message));
  }
  app.get(base,(req,res)=>{
    const a=auth(req,res);if(!a)return;
    res.set('Cache-Control','no-store').json({ok:true,items:query.list.all(a.room.id,a.sender.id).map(dto),serverTime:Date.now()});
  });
  app.post(base,(req,res)=>{
    const a=auth(req,res,true);if(!a)return;
    const id=clientId(req);if(!validId(id))return bad(res,400,'INVALID_ID');
    const existing=query.find.get(a.room.id,a.sender.id,id);
    if(existing)return res.json({ok:true,item:dto(existing)});
    if(published(a.room,a.sender,id))return res.json({ok:true,published:true});
    const p=payload(req.body);if(!p)return bad(res,400,'INVALID_CONTENT_OR_TIME');
    if(query.list.all(a.room.id,a.sender.id).length>=100)return bad(res,409,'QUEUE_LIMIT');
    const reply=Number(req.body.replyToMessageId);
    const replyId=Number.isSafeInteger(reply)&&reply>0&&q.findMessageInRoom.get(reply,a.room.id)?reply:null;
    const type=req.body.messageType==='media'?'media':'text';
    const ids=type==='media'&&Array.isArray(req.body.mediaIds)?req.body.mediaIds:[];
    if(type==='media'&&(!ids.length||ids.length>10||new Set(ids).size!==ids.length||ids.some(x=>!Number.isSafeInteger(x)||x<=0)))return bad(res,400,'MEDIA_UNAVAILABLE');
    if(type==='text'&&req.body.mediaIds?.length)return bad(res,400,'MEDIA_UNAVAILABLE');
    const create=db.transaction(()=>{
      const media=type==='media'?q.listPendingMediaByIds.all(a.room.id,JSON.stringify(ids)):[];
      if(media.length!==ids.length||media.some(m=>m.status!=='pending'||m.message_id!==null||m.scheduled_id!==null||m.upload_device_id!==a.deviceId||!['image','video','file'].includes(m.media_kind)))return false;
      const created=query.insert.run(a.room.id,a.sender.id,id,p.ciphertext,p.iv,replyId,p.dueAt,type);
      for(const m of media)if(query.reserve.run(created.lastInsertRowid,m.id,a.room.id,a.deviceId).changes!==1)throw Error('reservation conflict');
      return true;
    });
    if(!create())return bad(res,409,'MEDIA_UNAVAILABLE');
    res.json({ok:true,item:dto(query.find.get(a.room.id,a.sender.id,id))});
  });
  app.patch(base+'/:clientId',(req,res)=>{
    const a=auth(req,res,true);if(!a)return;
    const row=query.find.get(a.room.id,a.sender.id,clientId(req));
    if(!row)return bad(res,404,'NOT_FOUND');
    if(row.revision!==req.body.revision)return bad(res,409,'REVISION_CONFLICT');
    if(req.body.sendNow===true){
      const result=commit(row.id,Date.now(),true,row.revision);
      if(!result||result.failed)return bad(res,409,'ROOM_UNAVAILABLE');
      publish(result);return res.json({ok:true,published:true,messageId:result.message?.id||null});
    }
    const p=payload({...req.body,messageType:row.message_type});if(!p)return bad(res,400,'INVALID_CONTENT_OR_TIME');
    query.update.run(p.ciphertext,p.iv,p.dueAt,row.id,row.revision);
    res.json({ok:true,item:dto(query.find.get(a.room.id,a.sender.id,row.client_id))});
  });
  app.delete(base+'/:clientId',(req,res)=>{
    const a=auth(req,res);if(!a)return;
    const row=query.find.get(a.room.id,a.sender.id,clientId(req));
    if(!row)return bad(res,404,'NOT_FOUND');
    if(row.revision!==req.body.revision)return bad(res,409,'REVISION_CONFLICT');
    const files=db.transaction(()=>{const media=query.media.all(row.id);query.removeMedia.run(row.id);query.remove.run(row.id);return media;})();
    for(const media of files)cleanupMedia(media);
    res.json({ok:true});
  });
  function tick(){
    try{
      for(const row of query.due.all(Date.now())){
        try{publish(commit(row.id,Date.now()));}catch(error){console.warn('[scheduled193] retry next tick',error.message);}
      }
    }catch(error){console.warn('[scheduled193] scan failed',error.message);}
    try{tickGroupScheduled?.();}catch(error){console.warn('[scheduled193] group scan failed',error.message);}
  }
  const timer=setInterval(tick,1000);timer.unref();
  tick();
  return {tick,close:()=>clearInterval(timer)};
}
module.exports={installScheduled193};
