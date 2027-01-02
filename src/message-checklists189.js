/* Build 189.1: checklist messages. Text is encrypted in the client; only
 * item identity, order, permissions and completion metadata are server-visible. */
'use strict';
const forward214=require('./message-forward214');
const forwardPrivacy215=require('./forward-privacy215');
const MODES = new Set(['personal','shared','public']);
const ITEM_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const MAX_ITEMS = 100;
const MAX_STATE = 96 * 1024;
function fail(status, code) {
  throw Object.assign(new Error(code), { status, code });
}
function envelope(value) {
  if (!value || typeof value.iv !== 'string' || typeof value.ciphertext !== 'string') fail(400,'CHECKLIST_ENCRYPTED_TEXT_REQUIRED');
  const {iv,ciphertext} = value;
  const b64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  if (iv.length !== 16 || !b64.test(iv) || ciphertext.length < 24 || ciphertext.length > 8192 || !b64.test(ciphertext)) fail(400,'CHECKLIST_ENCRYPTED_TEXT_INVALID');
  return {iv,ciphertext};
}
function itemId(id) {
  if (typeof id !== 'string' || !ITEM_ID.test(id)) fail(400,'CHECKLIST_ITEM_ID_INVALID');
  return id;
}
function mode(value) {
  if (!MODES.has(value)) fail(400,'CHECKLIST_MODE_INVALID');
  return value;
}
function validateSize(items) {
  if (items.length > MAX_ITEMS || JSON.stringify(items).length > MAX_STATE) fail(413,'CHECKLIST_LIMIT');
}
function freshItem(value,readEnvelope=envelope) {
  return {id:itemId(value?.id), ...readEnvelope(value), checked:false, completedBy:null, completedAt:null};
}
function initialState(body,readEnvelope=envelope,{allowEmpty=false}={}) {
  const access = mode(body.mode);
  if (!Array.isArray(body.items) || (!allowEmpty&&!body.items.length) || body.items.length > MAX_ITEMS) fail(400,'CHECKLIST_ITEMS_INVALID');
  const items = body.items.map(value=>freshItem(value,readEnvelope));
  if (new Set(items.map(i=>i.id)).size !== items.length) fail(400,'CHECKLIST_DUPLICATE_ITEM');
  validateSize(items);
  return {mode:access,items};
}
function applyOperation(current, operation, actor, authorId, now = new Date().toISOString(),readEnvelope=envelope) {
  const own = actor.id === authorId;
  const op = operation?.op;
  if (op === 'mode' && !own) fail(403,'CHECKLIST_FORBIDDEN');
  if (op === 'toggle' && !own && current.mode === 'personal') fail(403,'CHECKLIST_FORBIDDEN');
  if (['add','edit','remove','move'].includes(op) && !own && current.mode !== 'public') fail(403,'CHECKLIST_FORBIDDEN');
  const items = current.items.map(i=>({...i}));
  const next = {mode:current.mode,items};
  if (op === 'mode') next.mode = mode(operation.mode);
  else if (op === 'add') {
    const added = freshItem(operation.item,readEnvelope);
    if (items.some(i=>i.id===added.id)) fail(409,'CHECKLIST_DUPLICATE_ITEM');
    items.push(added);
  } else {
    if (!['toggle','edit','remove','move'].includes(op)) fail(400,'CHECKLIST_OPERATION_INVALID');
    const id = itemId(operation.itemId);
    const index = items.findIndex(i=>i.id===id);
    if (index === -1) fail(404,'CHECKLIST_ITEM_NOT_FOUND');
    const item = items[index];
    if (op === 'toggle') {
      if (typeof operation.checked !== 'boolean') fail(400,'CHECKLIST_STATUS_INVALID');
      if (item.checked !== operation.checked) {
        item.checked=operation.checked;
        item.completedBy=item.checked?{id:actor.id,name:actor.display_name}:null;
        item.completedAt=item.checked?now:null;
      }
    } else if (op === 'edit') Object.assign(item,readEnvelope(operation));
    else if (op === 'remove') items.splice(index,1);
    else {
      const before=operation.beforeId===null?null:itemId(operation.beforeId);
      if (before===id) return next;
      if (before!==null && !items.some(i=>i.id===before)) fail(404,'CHECKLIST_ITEM_NOT_FOUND');
      items.splice(index,1);
      items.splice(before===null?items.length:items.findIndex(i=>i.id===before),0,item);
    }
  }
  validateSize(items);
  return next;
}

function installChecklists189({app,db,q,isRoomOpen,userBlocks,sendToRoomParticipants,broadcastRoomMessage,broadcastUnreadState,messageToDto,sendPushForMessage,groupSource230,forwardActor231}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS message_checklists (
      message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
      room_id INTEGER NOT NULL,
      mode TEXT NOT NULL CHECK(mode IN ('personal','shared','public')),
      revision INTEGER NOT NULL DEFAULT 0,
      items_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_message_checklists_room ON message_checklists(room_id);
    CREATE TRIGGER IF NOT EXISTS cleanup_checklist_deleted189 AFTER UPDATE OF deleted_for_all ON messages
      WHEN NEW.deleted_for_all=1 BEGIN DELETE FROM message_checklists WHERE message_id=NEW.id; END;
    CREATE TRIGGER IF NOT EXISTS cleanup_checklist_removed189 AFTER DELETE ON messages
      BEGIN DELETE FROM message_checklists WHERE message_id=OLD.id; END;
  `);
  const find=db.prepare(`SELECT c.*, m.sender_id AS author_id FROM message_checklists c
    JOIN messages m ON m.id=c.message_id AND m.room_id=c.room_id
    WHERE c.room_id=? AND c.message_id=? AND m.type='checklist' AND COALESCE(m.deleted_for_all,0)=0`);
  const hidden=db.prepare('SELECT 1 FROM message_hidden WHERE room_id=? AND message_id=? AND device_id=?');
  const insert=db.prepare('INSERT INTO message_checklists(message_id,room_id,mode,items_json) VALUES (?,?,?,?)');
  const update=db.prepare('UPDATE message_checklists SET mode=?,items_json=?,revision=revision+1 WHERE room_id=? AND message_id=? AND revision=?');
  // Match existing room authorization and block admission. Device identity is
  // inherited from FPChat, not replaced with a second identity mechanism.
  function auth(req,write) {
    const room=q.findRoomByPublicId.get(req.params.publicId);
    if (!room) fail(404,'ROOM_NOT_FOUND');
    const deviceId=String((write?req.body?.deviceId:req.query?.deviceId)||'').slice(0,64);
    const actor=deviceId&&q.findParticipant.get(room.id,deviceId);
    if (!actor) fail(403,'ACCESS_REVOKED');
    if (write) {
      if (!isRoomOpen(room)) fail(409,'ROOM_CLOSED');
      const guard=userBlocks.roomSendGuard(room.id,deviceId);
      if (!guard.ok) fail(403,guard.code||'BLOCKED');
    }
    return {room,actor,deviceId};
  }
  function read(ctx,id) {
    if (!Number.isSafeInteger(id)||id<=0||hidden.get(ctx.room.id,id,ctx.deviceId)) fail(404,'CHECKLIST_NOT_FOUND');
    const row=find.get(ctx.room.id,id);
    if (!row) fail(404,'CHECKLIST_NOT_FOUND');
    return row;
  }
  function dto(row) {
    return {messageId:row.message_id,authorId:row.author_id,mode:row.mode,revision:row.revision,items:JSON.parse(row.items_json)};
  }
  function route(fn) {
    return (req,res,next)=>{
      try { fn(req,res); }
      catch(error) {
        if (error.status) return res.status(error.status).json({ok:false,code:error.code,error:error.message});
        next(error);
      }
    };
  }
  const create=db.transaction((ctx,body,req)=>{
    const clientId=body.clientMessageId;
    if (typeof clientId!=='string'||!ITEM_ID.test(clientId)) fail(400,'CHECKLIST_CLIENT_ID_INVALID');
    const forward=forward214.envelope(body.forward);
    const existing=q.findMessageByClientId.get(ctx.room.id,ctx.actor.id,clientId);
    if (existing) {
      if (existing.type!=='checklist'||!forward214.matches(existing,forward)||(forward&&(existing.iv!==body.title?.iv||existing.ciphertext!==body.title?.ciphertext))) fail(409,'CHECKLIST_CLIENT_ID_CONFLICT');
      return {message:messageToDto(existing),checklist:dto(read(ctx,Number(existing.id))),created:false};
    }
    const origin=forwardPrivacy215.validate(db,q,body,'checklist',forward,ctx.room,ctx.actor.device_id,groupSource230&&((source,_kind,authority)=>groupSource230(req,source,'checklist',ctx.room,ctx.actor.device_id,authority)),undefined,forward?forwardActor231?.(req,body.forwardAuthority231?.principal||ctx.actor.device_id):null);
    const title=envelope(body.title), state=initialState(body,envelope,{allowEmpty:!!forward});
    const id=Number(q.createMessage.run(ctx.room.id,ctx.actor.id,title.ciphertext,title.iv,'checklist',clientId,null).lastInsertRowid);
    forward214.write(db,id,forward);forwardPrivacy215.store(db).remember(id,origin);
    if(forward)state.items.forEach((item,i)=>{item.checked=body.items[i].checked===true;});
    insert.run(id,ctx.room.id,state.mode,JSON.stringify(state.items));
    return {message:messageToDto(q.findMessageById.get(id,ctx.room.id)),checklist:dto(read(ctx,id)),created:true};
  });
  const mutate=db.transaction((ctx,id,body)=>{
    const row=read(ctx,id);
    if (!Number.isSafeInteger(body.revision)||body.revision!==row.revision) fail(409,'CHECKLIST_REVISION_CONFLICT');
    const state={mode:row.mode,items:JSON.parse(row.items_json)};
    const next=applyOperation(state,body.operation,ctx.actor,row.author_id);
    if (JSON.stringify(next)===JSON.stringify(state)) return {checklist:dto(row),changed:false};
    if (!update.run(next.mode,JSON.stringify(next.items),ctx.room.id,id,row.revision).changes) fail(409,'CHECKLIST_REVISION_CONFLICT');
    return {checklist:dto(read(ctx,id)),changed:true};
  });
  app.post('/api/rooms/:publicId/checklists',route((req,res)=>{
    const ctx=auth(req,true), result=create(ctx,req.body||{},req);
    if (result.created) {
      broadcastRoomMessage(ctx.room,result.message,ctx.deviceId);
      broadcastUnreadState(ctx.room);
      Promise.resolve(sendPushForMessage({roomId:ctx.room.id,messageId:result.message.id,roomPublicId:ctx.room.public_id,senderDeviceId:ctx.deviceId,senderName:ctx.actor.display_name,preview:''})).catch(()=>{});
    }
    res.status(result.created?201:200).json({ok:true,...result});
  }));
  const path='/api/rooms/:publicId/messages/:messageId/checklist';
  app.get(path,route((req,res)=>{
    const ctx=auth(req,false);
    res.set('Cache-Control','no-store').json({ok:true,checklist:dto(read(ctx,Number(req.params.messageId)))});
  }));
  app.patch(path,route((req,res)=>{
    const ctx=auth(req,true),id=Number(req.params.messageId), result=mutate(ctx,id,req.body||{});
    if (result.changed) sendToRoomParticipants(ctx.room.public_id,{type:'checklist:update',roomId:ctx.room.public_id,messageId:id,revision:result.checklist.revision});
    res.json({ok:true,...result});
  }));
}
module.exports={installChecklists189,applyOperation,initialState};
