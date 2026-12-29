'use strict';
// Per-reader first-read evidence. The existing aggregate message status stays
// intact for today's two-member rooms. Legacy timestamps are attributable only
// in rooms with exactly two historical participant rows.
const {store:owners}=require('./forward-privacy215');
function install({app,db,q,accounts,notify}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS read_privacy216(owner_key TEXT PRIMARY KEY,hidden INTEGER NOT NULL CHECK(hidden IN(0,1)));
    CREATE TABLE IF NOT EXISTS message_reads216(
      message_id INTEGER NOT NULL,reader_id INTEGER NOT NULL,room_id INTEGER NOT NULL,read_at TEXT NOT NULL,
      PRIMARY KEY(message_id,reader_id)
    );
    CREATE INDEX IF NOT EXISTS idx_reads216_room_reader ON message_reads216(room_id,reader_id,message_id);
    CREATE TRIGGER IF NOT EXISTS reads216_delete_message AFTER DELETE ON messages BEGIN DELETE FROM message_reads216 WHERE message_id=OLD.id; END;
    CREATE TRIGGER IF NOT EXISTS reads216_delete_participant AFTER DELETE ON participants BEGIN DELETE FROM message_reads216 WHERE reader_id=OLD.id; END;
  `);
  const scope=owners(db),readPolicy=db.prepare('SELECT hidden FROM read_privacy216 WHERE owner_key=?');
  const savePolicy=db.prepare('INSERT INTO read_privacy216 VALUES(?,?) ON CONFLICT(owner_key) DO UPDATE SET hidden=excluded.hidden');
  const inherited=db.prepare(`SELECT 1 FROM read_privacy216 f WHERE f.hidden=1 AND f.owner_key IN(
    SELECT 'device:'||principal FROM accounts200 WHERE id=? UNION ALL SELECT 'device:'||principal FROM account_guests200 WHERE account=?) LIMIT 1`);
  const all=db.prepare('SELECT id,device_id,display_name,access_revoked FROM participants WHERE room_id=? ORDER BY id');
  const get=db.prepare('SELECT id,sender_id,read_at,status,type,deleted_for_all FROM messages WHERE room_id=? AND id=?');
  const write=db.prepare('INSERT OR IGNORE INTO message_reads216(message_id,reader_id,room_id,read_at) VALUES(?,?,?,?)');
  const batch=db.prepare('SELECT id,sender_id,read_at,delivered_at,status,type,deleted_for_all FROM messages WHERE room_id=? AND id IN (SELECT value FROM json_each(?))');
  const loadReads=db.prepare('SELECT message_id,reader_id,read_at FROM message_reads216 WHERE room_id=? AND message_id IN (SELECT value FROM json_each(?))');
  function hidden(device,room){
    const key=scope.owner(device,room),row=readPolicy.get(key);if(row)return row.hidden===1;
    return key.startsWith('account:')&&(!!inherited.get(key.slice(8),key.slice(8))||readPolicy.get('device:'+device)?.hidden===1);
  }
  const asIso=raw=>{if(!raw)return null;const d=new Date(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw)?raw.replace(' ','T')+'Z':raw);return Number.isFinite(d.getTime())?d.toISOString():null;};
  const capture=db.transaction((room,reader,ids)=>{
    const people=all.all(room.id),legacy=people.length===2;
    const changes=[];
    for(const id of ids){
      const target=get.get(room.id,id);
      if(!target||target.deleted_for_all||target.sender_id===reader.id||scope.hidden.get(room.id,id,reader.device_id))continue;
      // A legacy pair's aggregate timestamp is its only exact first-read
      // evidence; never attribute legacy group times to arbitrary readers.
      const at=legacy&&target.status==='read'?asIso(target.read_at):null;
      const created=target.type!=='system'&&!(legacy&&target.status==='read'&&!at)&&write.run(id,reader.id,room.id,at||new Date().toISOString()).changes;
      const status=q.markReadBulk.run(room.id,id,reader.id).changes;
      if(created||status)changes.push({id,status:!!status});
    }
    return changes;
  });
  const fail=(status,code)=>{throw Object.assign(Error(code),{status,code});};
  const wrap=fn=>(req,res,next)=>{res.set('Cache-Control','no-store, private');try{fn(req,res);}catch(e){if(e.status)return res.status(e.status).json({ok:false,code:e.code});next(e);}};
  const actor=v=>{if(typeof v!=='string'||!v.trim()||v.length>64||v!==v.trim())fail(400,'INVALID_DEVICE');return v;};
  app.get('/api/profile/read-privacy216',wrap((req,res)=>{
    const id=actor(req.query.deviceId);res.json({ok:true,hideReadTime:!!hidden(id),...accounts.privacy215(req,id,undefined,undefined,'read-privacy216')});
  }));
  app.patch('/api/profile/read-privacy216',wrap((req,res)=>{
    const id=actor(req.body?.deviceId),wanted=req.body?.hideReadTime;
    if(typeof wanted!=='boolean')fail(400,'PRIVACY_FIELDS_REQUIRED');
    if(!accounts.privacy215(req,id,wanted,req.body?.proof215,'read-privacy216'))fail(403,'GUEST_PROOF_REQUIRED');
    const key=scope.owner(id);savePolicy.run(key,wanted?1:0);
    // Send an invalidation only, never a read time. Include verified aliases
    // and imported rooms of the account, without broadcasting to strangers.
    const devices=new Set([id]),roomIds=new Set();
    if(key.startsWith('account:')){
      const account=key.slice(8);
      for(const row of db.prepare('SELECT principal FROM accounts200 WHERE id=? UNION SELECT principal FROM account_guests200 WHERE account=?').all(account,account))devices.add(row.principal);
      for(const row of db.prepare('SELECT c.room,c.device FROM avatar_room_claims203 c JOIN account_room_imports206 i ON i.account=c.account AND i.room=c.room AND i.device=c.device WHERE c.account=?').all(account))
        if(scope.owner(row.device,row.room)===key)roomIds.add(row.room);
    }
    for(const dev of devices)for(const row of q.listParticipantRoomsByDevice.all(dev))roomIds.add(row.room_public_id);
    for(const roomId of roomIds)notify(roomId,{type:'read:privacy216',roomId});
    res.json({ok:true,hideReadTime:wanted});
  }));
  app.get('/api/rooms/:publicId/read216',wrap((req,res)=>{
    const device=actor(req.query.deviceId),room=q.findRoomByPublicId.get(req.params.publicId);
    const viewer=room&&q.findParticipant.get(room.id,device);if(!viewer)fail(403,'ACCESS_REVOKED');
    const ids=[...new Set(String(req.query.ids||'').split(',').map(Number))];
    if(!ids.length||ids.length>100||ids.some(id=>!Number.isSafeInteger(id)||id<=0))fail(400,'INVALID_MESSAGE_IDS');
    const people=all.all(room.id),byMessage=new Map(),policy=new Map();
    for(const entry of loadReads.all(room.id,JSON.stringify(ids))){
      if(!byMessage.has(entry.message_id))byMessage.set(entry.message_id,new Map());
      byMessage.get(entry.message_id).set(entry.reader_id,asIso(entry.read_at));
    }
    const output={};
    for(const m of batch.all(room.id,JSON.stringify(ids))){
      if(m.deleted_for_all||m.type==='system'||m.sender_id!==viewer.id||scope.hidden.get(room.id,m.id,device))continue;
      const receipts=byMessage.get(m.id)||new Map(),others=people.filter(p=>p.id!==m.sender_id&&!p.access_revoked);
      // Do not fabricate missing historical data for rooms with membership
      // changes or >2 participants. A revoked participant is not displayed.
      if(people.length===2&&m.status==='read'&&asIso(m.read_at)){
        const old=people.find(p=>p.id!==m.sender_id);if(old&&!receipts.has(old.id))receipts.set(old.id,asIso(m.read_at));
      }
      const readers=others.filter(p=>receipts.has(p.id)).map(p=>{
        if(!policy.has(p.device_id))policy.set(p.device_id,hidden(p.device_id,room.public_id));
        return {participantId:p.id,displayName:p.display_name,readAt:policy.get(p.device_id)?null:receipts.get(p.id),hidden:!!policy.get(p.device_id)};
      });
      output[m.id]={status:m.status,deliveredAt:m.status==='delivered'&&people.length===2?asIso(m.delivered_at):null,group:people.length>2,count:readers.length,total:others.length,readers};
    }
    res.json({ok:true,messages:output});
  }));
  return {capture};
}
module.exports={install};
