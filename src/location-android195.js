'use strict';
const crypto=require('node:crypto');
const contract=require('../public/location-contract194');

// One optional handoff per explicitly started live message. Secrets never enter
// message DTOs or WebSocket events. Only the room-encrypted key goes to readers.
function installAndroidLocation195({app,db,q,path,route,fail,auth,read,mutate,update,announce,isRoomOpen,userBlocks}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS location_android195 (
      message_id INTEGER PRIMARY KEY REFERENCES message_locations194(message_id) ON DELETE CASCADE,
      control_hash TEXT, ticket_hash TEXT UNIQUE, ticket_until INTEGER,
      writer_hash TEXT UNIQUE, wrapped_key TEXT, expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_android195_expiry ON location_android195(expires_at);
    CREATE TRIGGER IF NOT EXISTS android195_delete AFTER DELETE ON message_locations194
      BEGIN DELETE FROM location_android195 WHERE message_id=OLD.message_id; END;
  `);
  const cleanup=db.prepare('DELETE FROM location_android195 WHERE expires_at<=?');
  const insert=db.prepare('INSERT INTO location_android195(message_id,control_hash,expires_at) VALUES(?,?,?)');
  const remove=db.prepare('DELETE FROM location_android195 WHERE message_id=?');
  const extend=db.prepare('UPDATE location_android195 SET expires_at=? WHERE message_id=?');
  const prepare=db.prepare(`UPDATE location_android195 SET ticket_hash=?,ticket_until=?,wrapped_key=?
    WHERE message_id=? AND control_hash=? AND writer_hash IS NULL`);
  const claim=db.prepare(`UPDATE location_android195 SET writer_hash=?,control_hash=NULL WHERE message_id=?`);
  const join=`SELECT a.*,r.public_id,m.sender_id,p.device_id FROM location_android195 a
    JOIN messages m ON m.id=a.message_id JOIN rooms r ON r.id=m.room_id
    JOIN participants p ON p.room_id=r.id AND p.id=m.sender_id WHERE a.`;
  const byTicket=db.prepare(join+'ticket_hash=?');
  const byWriter=db.prepare(join+'writer_hash=?');
  const names=db.prepare('SELECT display_name FROM participants WHERE room_id=? AND id<>? AND access_revoked=0 ORDER BY id LIMIT 5');
  function hash(token){
    if(typeof token!=='string'||!/^[-_a-zA-Z0-9]{43}$/.test(token))fail(403,'LOCATION_TOKEN_INVALID');
    return crypto.createHash('sha256').update(token).digest('hex');
  }
  function validate(ctx,session){
    if(ctx.actor.id!==session.authorId)fail(403,'LOCATION_FORBIDDEN');
    if(contract.status(session,Date.now())!=='active')fail(409,'LOCATION_INACTIVE');
  }

  app.post(path+'/android',route((req,res)=>{
    const ctx=auth(req,true),id=Number(req.params.messageId),session=read(ctx,id);
    validate(ctx,session);
    const wrapped=contract.encryptedPoint(req.body.wrappedKey);
    if(session.source==='android'||session.point.iv===wrapped.iv)fail(409,'LOCATION_HANDOFF_INVALID');
    const ticket=crypto.randomBytes(32).toString('base64url');
    const until=Math.min(Date.now()+120000,session.expiresAt);
    if(!prepare.run(hash(ticket),until,JSON.stringify(wrapped),id,hash(req.body.control)).changes)fail(403,'LOCATION_FORBIDDEN');
    res.json({ok:true,ticket,remainingMs:until-Date.now()});
  }));

  const label=value=>String(value||'Участник').replace(/[\p{Cc}\p{Cf}]/gu,'').slice(0,60);
  const command=db.transaction(body=>{
    const {op,token}=body;
    if(!['preview','claim','status','update','stop'].includes(op))fail(400,'LOCATION_OPERATION_INVALID');
    const pairing=op==='preview'||op==='claim';
    const row=(pairing?byTicket:byWriter).get(hash(token));
    if(!row||pairing&&Date.now()>=row.ticket_until)fail(403,'LOCATION_TOKEN_INVALID');
    const room=q.findRoomByPublicId.get(row.public_id),deviceId=row.device_id;
    const actor=room&&q.findParticipant.get(room.id,deviceId);
    if(!actor||actor.id!==row.sender_id)fail(403,'ACCESS_REVOKED');
    const ctx={room,actor,deviceId},id=row.message_id,session=read(ctx,id,op==='stop');
    validate(ctx,session);
    if(op!=='stop'&&(!isRoomOpen(room)||!userBlocks.roomSendGuard(room.id,deviceId).ok))fail(403,'ROOM_UNAVAILABLE');
    const reply={ok:true,remainingMs:session.expiresAt-Date.now(),revision:session.revision};
    let changed=false;
    if(op==='preview'){
      if(row.writer_hash)fail(403,'LOCATION_TOKEN_INVALID');
      const peers=names.all(room.id,actor.id);
      reply.author=label(actor.display_name);
      reply.audience=peers.length?peers.map(p=>label(p.display_name)).join(', ')+(peers.length===5?' и участники чата':''):'Участники этого чата';
    }else if(op==='claim'){
      const writerHash=hash(body.writer);
      if(body.writer===token||row.writer_hash&&row.writer_hash!==writerHash)fail(403,'LOCATION_TOKEN_INVALID');
      if(!row.writer_hash){
        claim.run(writerHash,id);
        // Changing the writer must invalidate racing browser PATCH requests,
        // without making the old point look new.
        session.source='android';reply.revision=++session.revision;
        update.run(JSON.stringify(session),room.id,id);changed=true;
      }
    }else if(op==='update'||op==='stop'){
      if(op==='update'&&body.revision!==session.revision)return {reply:{...reply,accepted:false}};
      const result=mutate(ctx,id,{op,revision:session.revision,point:body.point},JSON.parse(row.wrapped_key));
      reply.revision=result.location.revision;reply.accepted=true;changed=result.changed;
    }
    return {reply,changed,ctx,id};
  });
  app.post('/api/location/android',route((req,res)=>{
    const {reply,changed,ctx,id}=command(req.body||{});
    if(changed)announce(ctx,id,reply.revision);
    res.json(reply);
  }));
  return {
    create(id,session,control){
      if(session.type!=='live_location'||control==null)return;
      cleanup.run(Date.now());insert.run(id,hash(control),session.expiresAt);
    },
    change(id,session,op){
      if(op==='stop')remove.run(id);
      if(op==='extend')extend.run(session.expiresAt,id);
    }
  };
}
module.exports={installAndroidLocation195};
