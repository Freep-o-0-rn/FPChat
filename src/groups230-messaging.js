'use strict';
// Group data plane. No legacy room IDs, room secrets, or attachment endpoints.
// Server stores opaque encrypted bodies/key envelopes and membership metadata.
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const policy=require('../public/media-policy230');
const KIND=['photo_video','files','voice','gif_sticker'];
const MAX_FILE=policy.legacyBytes,MAX_THUMB=policy.thumbnailBytes,MAX_BODY=48*1024,MAX_PAGE=50,DAY=86400000;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const {catalog,reactionById,isReactionEnabled,reactionChangePlan}=require('./reactions-catalog188');
const reactionByEmoji=value=>catalog.reactions.find(r=>r.type==='emoji'&&r.value===value);
const reactionDto=id=>{const r=reactionById(id);return {reactionId:id,type:r?.type||'emoji',value:r?.value||id,category:r?.category||'other'};};
const reactionTime=t=>t==null?null:new Date(t).toISOString();
const random=()=>crypto.randomUUID();
function ensureMessaging(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS group_identities230(
      principal TEXT PRIMARY KEY, public_key TEXT NOT NULL, sealed_private TEXT NOT NULL, created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS group_epochs230(
      group_id TEXT NOT NULL REFERENCES groups230(id), epoch INTEGER NOT NULL, creator TEXT NOT NULL,
      created INTEGER NOT NULL, PRIMARY KEY(group_id,epoch)
    );
    CREATE TABLE IF NOT EXISTS group_envelopes230(
      group_id TEXT NOT NULL, epoch INTEGER NOT NULL, recipient TEXT NOT NULL REFERENCES group_members230(id),
      sender TEXT NOT NULL REFERENCES group_members230(id), sender_key TEXT NOT NULL, sealed TEXT NOT NULL,
      PRIMARY KEY(group_id,epoch,recipient), FOREIGN KEY(group_id,epoch) REFERENCES group_epochs230(group_id,epoch)
    );
    CREATE TABLE IF NOT EXISTS group_key_requests230(
      group_id TEXT NOT NULL, epoch INTEGER NOT NULL, recipient TEXT NOT NULL REFERENCES group_members230(id),
      PRIMARY KEY(group_id,epoch,recipient), FOREIGN KEY(group_id,epoch) REFERENCES group_epochs230(group_id,epoch)
    );
    CREATE TABLE IF NOT EXISTS group_threads230(
      group_id TEXT PRIMARY KEY REFERENCES groups230(id), change_seq INTEGER NOT NULL DEFAULT 0,
      pin_message INTEGER, pin_epoch INTEGER
    );
    CREATE TABLE IF NOT EXISTS group_messages230(
      id INTEGER PRIMARY KEY AUTOINCREMENT, group_id TEXT NOT NULL REFERENCES groups230(id),
      client_id TEXT NOT NULL, sender TEXT NOT NULL REFERENCES group_members230(id), epoch INTEGER NOT NULL,
      kind TEXT NOT NULL, sealed TEXT NOT NULL, anonymous INTEGER NOT NULL CHECK(anonymous IN (0,1)),
      created INTEGER NOT NULL, edited INTEGER, deleted INTEGER NOT NULL DEFAULT 0, reply_id INTEGER,
      forwarded TEXT, forward_author TEXT, change_seq INTEGER NOT NULL,
      UNIQUE(group_id,sender,client_id), FOREIGN KEY(group_id,epoch) REFERENCES group_epochs230(group_id,epoch)
    );
    CREATE INDEX IF NOT EXISTS group_messages230_history ON group_messages230(group_id,id DESC);
    CREATE INDEX IF NOT EXISTS group_messages230_change ON group_messages230(group_id,change_seq);
    CREATE INDEX IF NOT EXISTS group_messages230_sender ON group_messages230(group_id,sender,created DESC);
    CREATE TABLE IF NOT EXISTS group_attachments230(
      id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups230(id), owner TEXT NOT NULL REFERENCES group_members230(id),
      epoch INTEGER NOT NULL, client_id TEXT NOT NULL, kind TEXT NOT NULL, size INTEGER NOT NULL,
      created INTEGER NOT NULL, message_id INTEGER REFERENCES group_messages230(id),
      FOREIGN KEY(group_id,epoch) REFERENCES group_epochs230(group_id,epoch)
    );
    CREATE INDEX IF NOT EXISTS group_attachments230_message ON group_attachments230(message_id);
    CREATE INDEX IF NOT EXISTS group_attachments230_cleanup ON group_attachments230(created,message_id);
    CREATE INDEX IF NOT EXISTS group_attachments230_owner ON group_attachments230(group_id,owner,message_id);
    CREATE TABLE IF NOT EXISTS group_pins230(
      group_id TEXT NOT NULL REFERENCES groups230(id), message_id INTEGER NOT NULL REFERENCES group_messages230(id),
      owner TEXT NOT NULL, pinned_at INTEGER NOT NULL, PRIMARY KEY(group_id,message_id,owner)
    );
    CREATE INDEX IF NOT EXISTS group_pins230_owner ON group_pins230(group_id,owner);
    CREATE TABLE IF NOT EXISTS group_scheduled230(
      group_id TEXT NOT NULL REFERENCES groups230(id), sender TEXT NOT NULL REFERENCES group_members230(id),
      client_id TEXT NOT NULL, epoch INTEGER NOT NULL, kind TEXT NOT NULL, sealed TEXT NOT NULL,
      attachments TEXT NOT NULL, reply_id INTEGER, due_ms INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
      error TEXT, retry_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(group_id,sender,client_id), FOREIGN KEY(group_id,epoch) REFERENCES group_epochs230(group_id,epoch)
    );
    CREATE INDEX IF NOT EXISTS group_scheduled230_due ON group_scheduled230(due_ms,retry_at) WHERE error IS NULL;
    CREATE TABLE IF NOT EXISTS group_view_state230(
      group_id TEXT NOT NULL REFERENCES groups230(id), member_id TEXT NOT NULL REFERENCES group_members230(id),
      floor INTEGER NOT NULL, anchor_id INTEGER, offset_px INTEGER NOT NULL, at_bottom INTEGER NOT NULL,
      position_version INTEGER NOT NULL, position_writer TEXT NOT NULL, PRIMARY KEY(group_id,member_id)
    );
    CREATE TABLE IF NOT EXISTS group_drafts230(
      group_id TEXT NOT NULL REFERENCES groups230(id), member_id TEXT NOT NULL REFERENCES group_members230(id),
      floor INTEGER NOT NULL, sealed TEXT, revision INTEGER NOT NULL, writer TEXT NOT NULL,
      PRIMARY KEY(group_id,member_id)
    );
    CREATE TABLE IF NOT EXISTS group_mentions230(
      message_id INTEGER NOT NULL REFERENCES group_messages230(id), member_id TEXT NOT NULL REFERENCES group_members230(id),
      PRIMARY KEY(message_id,member_id)
    );
    CREATE INDEX IF NOT EXISTS group_mentions230_member ON group_mentions230(member_id,message_id);
    CREATE TABLE IF NOT EXISTS group_reads230(
      message_id INTEGER NOT NULL REFERENCES group_messages230(id), member_id TEXT NOT NULL REFERENCES group_members230(id),
      read_at INTEGER NOT NULL, PRIMARY KEY(message_id,member_id)
    );
    CREATE TABLE IF NOT EXISTS group_reactions230(
      message_id INTEGER NOT NULL REFERENCES group_messages230(id), member_id TEXT NOT NULL REFERENCES group_members230(id),
      id INTEGER PRIMARY KEY AUTOINCREMENT, reaction_id TEXT NOT NULL, created_at INTEGER, first_seen_id INTEGER,
      UNIQUE(message_id,member_id,reaction_id)
    );
    CREATE TABLE IF NOT EXISTS group_mutes230(
      group_id TEXT NOT NULL REFERENCES groups230(id), member_id TEXT NOT NULL REFERENCES group_members230(id),
      muted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(group_id,member_id)
    );
  `);
  // Preserve all existing single reactions. Their historical creation time was not stored.
  if(db.prepare("PRAGMA table_info(group_reactions230)").all().some(c=>c.name==="emoji")){
    db.transaction(()=>{
      db.exec("ALTER TABLE group_reactions230 RENAME TO group_reactions230_legacy; CREATE TABLE group_reactions230(message_id INTEGER NOT NULL REFERENCES group_messages230(id), member_id TEXT NOT NULL REFERENCES group_members230(id), id INTEGER PRIMARY KEY AUTOINCREMENT, reaction_id TEXT NOT NULL, created_at INTEGER, first_seen_id INTEGER, UNIQUE(message_id,member_id,reaction_id))");
      const insert=db.prepare("INSERT INTO group_reactions230(message_id,member_id,reaction_id) VALUES(?,?,?)");
      const page=db.prepare("SELECT rowid AS migration_id,* FROM group_reactions230_legacy WHERE (? IS NULL OR rowid>?) ORDER BY rowid LIMIT 1000");
      let cursor=null;for(;;){
        const rows=page.all(cursor,cursor);if(!rows.length)break;
        for(const row of rows){
          const reaction=reactionByEmoji(row.emoji);if(!reaction)throw Error('Unknown legacy group reaction: '+row.emoji);
          insert.run(row.message_id,row.member_id,reaction.id);
        }
        cursor=rows.at(-1).migration_id;
      }
      db.exec("WITH firsts AS (SELECT message_id,reaction_id,min(id) n FROM group_reactions230 GROUP BY message_id,reaction_id) UPDATE group_reactions230 SET first_seen_id=(SELECT n FROM firsts WHERE firsts.message_id=group_reactions230.message_id AND firsts.reaction_id=group_reactions230.reaction_id); DROP TABLE group_reactions230_legacy");
    }).immediate();
  }
  if(!db.prepare("PRAGMA table_info(group_attachments230)").all().some(c=>c.name==="complete"))db.exec("ALTER TABLE group_attachments230 ADD COLUMN complete INTEGER NOT NULL DEFAULT 1");
  if(!db.prepare("PRAGMA table_info(group_attachments230)").all().some(c=>c.name==="thumb_size"))db.exec("ALTER TABLE group_attachments230 ADD COLUMN thumb_size INTEGER NOT NULL DEFAULT 0");
  if(!db.prepare("PRAGMA table_info(group_attachments230)").all().some(c=>c.name==="scheduled"))db.exec("ALTER TABLE group_attachments230 ADD COLUMN scheduled INTEGER NOT NULL DEFAULT 0");
  if(!db.prepare("PRAGMA table_info(group_scheduled230)").all().some(c=>c.name==="mentions"))db.exec("ALTER TABLE group_scheduled230 ADD COLUMN mentions TEXT NOT NULL DEFAULT '[]'");
  // Consume legacy single shared pin atomically; restarts must not recreate a removed pin.
  db.transaction(()=>{
    db.exec("INSERT OR IGNORE INTO group_pins230(group_id,message_id,owner,pinned_at) SELECT t.group_id,m.id,'',m.created FROM group_threads230 t JOIN group_messages230 m ON m.group_id=t.group_id AND m.id=t.pin_message WHERE m.deleted=0; UPDATE group_threads230 SET pin_message=NULL,pin_epoch=NULL WHERE pin_message IS NOT NULL");
  }).immediate();
  if(!db.prepare("PRAGMA table_info(group_messages230)").all().some(c=>c.name==="forward_author"))db.exec("ALTER TABLE group_messages230 ADD COLUMN forward_author TEXT");
  if(!db.prepare("PRAGMA table_info(group_messages230)").all().some(c=>c.name==="forward_author_room"))db.exec("ALTER TABLE group_messages230 ADD COLUMN forward_author_room TEXT");
}
function installMessaging(ctx){
  const {db,route,tx,sql,check,now,findGroup,needMember,activeMembers,byMember,canMember,admin,canManage,memberDto,audit,fullDto,idName,accountFor,banned,ownerDevices,notify,notifyPersonal,notifyMessage,mentionCandidates}=ctx;
  ensureMessaging(db);
  const dir=path.resolve(process.env.FPCHAT_UPLOAD_DIR||path.join(__dirname,'../data/uploads'),'groups230');
  fs.mkdirSync(dir,{recursive:true});
  const fileName=id=>path.join(dir,id+'.bin');
  const thumbName=id=>path.join(dir,id+'.thumb');
  const unlinkAttachment=id=>{for(const name of [fileName(id),thumbName(id)])try{fs.unlinkSync(name);}catch{}};
  function int(v,min=1,max=Number.MAX_SAFE_INTEGER){check(Number.isSafeInteger(v)&&v>=min&&v<=max,'GROUP_VALUE');return v;}
  function uuid(v){check(typeof v==='string'&&UUID.test(v),'GROUP_VALUE');return v;}
  function packed(v,max,min=16){
    check(typeof v==='string'&&v.length<=Math.ceil(max*4/3)+20&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v),'GROUP_CIPHER');
    const [iv,data]=v.split('.'),i=Buffer.from(iv,'base64url'),d=Buffer.from(data,'base64url');
    check(i.length===12&&i.toString('base64url')===iv&&d.length>=min&&d.length<=max&&d.toString('base64url')===data,'GROUP_CIPHER');
    return v;
  }
  function pub(v){
    check(typeof v==='string'&&/^[A-Za-z0-9_-]{87}$/.test(v),'GROUP_KEY');
    const raw=Buffer.from(v,'base64url');
    check(raw.length===65&&raw[0]===4&&raw.toString('base64url')===v,'GROUP_KEY');
    try{crypto.ECDH.convertKey(raw,'prime256v1',undefined,undefined,'uncompressed');}catch{check(false,'GROUP_KEY');}
    return v;
  }
  const identity=p=>sql('SELECT * FROM group_identities230 WHERE principal=?').get(p);
  const envelope=(g,e,m)=>sql('SELECT * FROM group_envelopes230 WHERE group_id=? AND epoch=? AND recipient=?').get(g,e,m);
  const epochExists=(g,e)=>!!sql('SELECT 1 FROM group_epochs230 WHERE group_id=? AND epoch=?').get(g,e);
  function ownId(a){const i=identity(a.principal);check(i,'GROUP_KEY_REQUIRED',409);return i;}
  function eligible(g,m,e){
    if(!m?.active||e<m.history_floor||e>g.membership_revision)return false;
    const a=accountFor(m.principal);
    // An enrolled former guest must migrate and rotate before any new access.
    if(a&&a.principal!==m.principal)return false;
    const aliases=a?ctx.ownerDevices(a.account):[m.principal];
    return !banned(g,{aliases});
  }
  function accessible(g,m,e){check(e>=m.history_floor&&e<=g.membership_revision&&epochExists(g.id,e),'GROUP_HISTORY_FORBIDDEN',403);}
  const envelopeDto=(row)=>({epoch:row.epoch,sender:row.sender,recipient:row.recipient,senderKey:row.sender_key,sealed:row.sealed});
  const getMember=(a,b)=>{const g=findGroup(b.id),m=needMember(g,a);return {g,m};};
  const targets=(g,m,e)=>activeMembers(g.id).filter(x=>eligible(g,x,e)&&!envelope(g.id,e,x.id)).map(x=>({id:x.id,publicKey:identity(x.principal)?.public_key})).filter(x=>x.publicKey);
  function thread(g){sql('INSERT OR IGNORE INTO group_threads230(group_id) VALUES(?)').run(g.id);return sql('SELECT * FROM group_threads230 WHERE group_id=?').get(g.id);}
  function seq(g){thread(g);return sql('UPDATE group_threads230 SET change_seq=change_seq+1 WHERE group_id=? RETURNING change_seq').get(g.id).change_seq;}
  function changed(g,id){sql('UPDATE group_messages230 SET change_seq=? WHERE group_id=? AND id=?').run(seq(g),g.id,id);}
  const msg=(g,id)=>sql('SELECT * FROM group_messages230 WHERE group_id=? AND id=?').get(g.id,id);
  function visible(g,m,id,deleted=false){const v=msg(g,int(id));check(v&&v.epoch>=m.history_floor&&(deleted||!v.deleted),'GROUP_MESSAGE_NOT_FOUND',404);return v;}
  function allowCurrent(g,m,e,kind){
    check(e===g.membership_revision&&epochExists(g.id,e)&&envelope(g.id,e,m.id),'GROUP_EPOCH_CHANGED',409);
    check(canMember(g,m,kind),'GROUP_FORBIDDEN',403);
    // An account conversion cannot retain access through an older guest identity.
    // Fail closed until the stale membership is removed and the epoch rotates.
    const stale=activeMembers(g.id).some(x=>!eligible(g,x,e)&&envelope(g.id,e,x.id));
    check(!stale,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
  }
  function publicSender(row,g,viewer){
    if(row.anonymous)return {id:null,name:g.title,anonymous:true};
    const member=byMember(g.id,row.sender);
    const dto=member?memberDto(member):null;
    return {id:member?.id||null,name:dto?.name||'Участник',anonymous:false,roleName:dto?.roleName,roleColor:dto?.roleColor,roleRank:dto?.roleRank,showRoleLabel:dto?.showRoleLabel};
  }
  // Same authority for the client affordance and the destructive route.
  const canDelete=(g,m,row)=>!row.deleted&&(row.sender===m.id||admin(m,'delete_messages')&&(m.role==='owner'||canManage(m,byMember(g.id,row.sender))));
  function reactionRows(g,row){
    return sql(`SELECT r.*,x.active,x.anonymous,x.guest,x.principal FROM group_reactions230 r
      JOIN group_members230 x ON x.id=r.member_id AND x.group_id=? WHERE r.message_id=? ORDER BY r.id`).all(g.id,row.id);
  }
  function reactionSummary(g,m,row,rows=reactionRows(g,row)){
    const buckets=new Map();
    for(const r of rows){if(!buckets.has(r.reaction_id))buckets.set(r.reaction_id,[]);buckets.get(r.reaction_id).push(r);}
    const firstSeen=list=>list.reduce((min,r)=>Math.min(min,r.first_seen_id??r.id),Infinity);
    const reactions=[...buckets].sort((a,b)=>b[1].length-a[1].length||firstSeen(a[1])-firstSeen(b[1])).map(([id,list])=>{
      const descriptor=reactionDto(id),count=list.length,visible=list.filter(r=>r.active&&!r.anonymous&&!(r.guest&&accountFor(r.principal))).reverse().slice(0,2);
      const memberIds=count<=2?visible.map(r=>r.member_id):[];
      return {...descriptor,emoji:descriptor.value,count,mine:list.some(r=>r.member_id===m.id),memberIds,previewParticipantIds:memberIds};
    });
    return {messageId:row.id,reactionRevision:row.change_seq,catalogVersion:catalog.version,reactions,
      myReactions:rows.filter(r=>r.member_id===m.id).map(r=>({...reactionDto(r.reaction_id),createdAt:reactionTime(r.created_at)}))};
  }
  function dto(g,m,row){
    const mine=row.sender===m.id,author=publicSender(row,g,m);
    const reactionState=reactionSummary(g,m,row);
    const attachments=row.deleted?[]:sql('SELECT id,kind,size,thumb_size FROM group_attachments230 WHERE message_id=? ORDER BY rowid').all(row.id);
    const read=mine?sql('SELECT count(*) n FROM group_reads230 WHERE message_id=?').get(row.id).n:0;
    const unread=!mine&&!row.deleted&&!sql('SELECT 1 FROM group_reads230 WHERE message_id=? AND member_id=?').get(row.id,m.id);
    const reader=mine&&read===1?sql('SELECT member_id,read_at FROM group_reads230 WHERE message_id=?').get(row.id):null;
    const readerMember=reader?byMember(g.id,reader.member_id):null;
    const readAt=readerMember&&!hiddenRead(readerMember.principal)?reader.read_at:null;
    const canForward=forwardAllowed(g,m,row)&&canMember(g,m,'forward');
    const replied=row.reply_id?msg(g,row.reply_id):null;
    const reply=replied&&replied.epoch>=m.history_floor&&!replied.deleted?replied.id:null;
    return {mentioned:!row.deleted&&!!sql('SELECT 1 FROM group_mentions230 WHERE message_id=? AND member_id=?').get(row.id,m.id),id:row.id,clientId:row.client_id,epoch:row.epoch,kind:row.kind,sealed:row.deleted?null:row.sealed,mine,author,
      created:row.created,edited:row.edited,deleted:!!row.deleted,canForward,canDelete:canDelete(g,m,row),replyId:reply,forwarded:row.forwarded,change:row.change_seq,attachments,...reactionState,read,unread,readAt,structured:structured.descriptor(g,row)};
  }
  function forwardAllowed(g,m,row){
    if(row.deleted)return false;const author=byMember(g.id,row.sender);if(!author)return false;
    const original=row.forward_author||author.principal;
    try{const policy=require('./forward-privacy215').store(db),actor=policy.owner(m.principal);return (author.id===m.id||!policy.blocked(author.principal))&&(policy.owner(original,row.forward_author_room)===actor||!policy.blocked(original,row.forward_author_room));}catch{return false;}
  }
  // Both transports repeat membership, visibility and author policy checks
  // inside the destination transaction. A preview never grants permission.
  function authorizeForward(a,source,roomKind){
    const src=findGroup(source.groupId),sm=needMember(src,a),row=visible(src,sm,source.messageId);
    check(forwardAllowed(src,sm,row)&&canMember(src,sm,'forward'),'GROUP_FORWARD_FORBIDDEN',403);
    const attachmentKinds=sql('SELECT kind FROM group_attachments230 WHERE message_id=? ORDER BY rowid').all(row.id).map(x=>x.kind);
    const type=structured.kinds.has(row.kind)?row.kind:attachmentKinds.length?'media':'text';
    if(roomKind)check(roomKind===type,'GROUP_FORWARD_TYPE');
    return {src,sm,row,origin:{principal:row.forward_author||byMember(src.id,row.sender).principal,roomId:row.forward_author_room||null,attachmentKinds}};
  }
  function fromRoom(a,source,kind,reference,attachmentKinds){
    const privacy=require('./forward-privacy215'),policy=privacy.store(db);
    check(ctx.roomQueries&&typeof source.roomId==='string'&&Number.isSafeInteger(source.messageId),'GROUP_FORWARD_TYPE');
    const q=ctx.roomQueries(),{room,row}=privacy.exactSource(db,q,source.roomId,source.messageId,source.deviceId);
    check(policy.owner(a.principal)===policy.owner(source.deviceId,room.public_id),'FORWARD_SOURCE_ACTOR_MISMATCH',403);
    check(privacy.allowed(db,room,row,source.deviceId),'GROUP_FORWARD_FORBIDDEN',403);
    if(row.type==='text')check(kind==='text'||reference,'GROUP_FORWARD_TYPE');
    else if(row.type==='checklist')check(kind==='checklist','GROUP_FORWARD_TYPE');
    else if(['location','live_location'].includes(row.type))check(kind==='location','GROUP_FORWARD_TYPE');
    else {
      check(row.type==='media'&&!reference&&(KIND.includes(kind)||kind==='mixed'),'GROUP_FORWARD_TYPE');
      const items=q.listMediaByMessageId.all(row.id);
      check(items.length>0&&privacy.sameAttachments(items.map(item=>item.media_kind),attachmentKinds),'GROUP_FORWARD_TYPE');
    }
    return {row,origin:policy.original(room,row)};
  }
  function hiddenRead(p){
    // Reuse the existing account/device privacy policy; if unavailable fail closed.
    try{
      const scope=require('./forward-privacy215').store(db),key=scope.owner(p);
      const row=sql('SELECT hidden FROM read_privacy216 WHERE owner_key=?').get(key);
      if(row)return !!row.hidden;
      if(key.startsWith('account:')){
        const a=key.slice(8);
        if(sql('SELECT hidden FROM read_privacy216 WHERE owner_key=?').get('device:'+p)?.hidden===1)return true;
        return !!sql(`SELECT 1 FROM read_privacy216 WHERE hidden=1 AND owner_key IN (
          SELECT 'device:'||principal FROM accounts200 WHERE id=? UNION ALL SELECT 'device:'||principal FROM account_guests200 WHERE account=?) LIMIT 1`).get(a,a);
      }
      return false;
    }catch{return true;}
  }
  function pinRows(g,m){
    return sql(`SELECT r.id,r.edited,max(p.owner='') shared,max(p.owner=?) personal
      FROM group_pins230 p JOIN group_messages230 r ON r.id=p.message_id AND r.group_id=p.group_id
      WHERE p.group_id=? AND (p.owner='' OR p.owner=?) AND r.deleted=0 AND r.epoch>=?
      GROUP BY r.id ORDER BY r.id`).all(m.id,g.id,m.id,m.history_floor);
  }
  function pins(g,m){return pinRows(g,m).map(r=>({messageId:r.id,shared:!!r.shared,personal:!!r.personal,message:dto(g,m,msg(g,r.id))}));}
  function viewState(g,m){
    const r=sql('SELECT * FROM group_view_state230 WHERE group_id=? AND member_id=? AND floor=?').get(g.id,m.id,m.history_floor);
    if(!r)return null;
    if(!r.at_bottom&&(!r.anchor_id||!msg(g,r.anchor_id)||msg(g,r.anchor_id).epoch<m.history_floor))return null;
    return {atBottom:!!r.at_bottom,anchorMessageId:r.anchor_id,anchorOffsetPx:r.offset_px,positionVersion:r.position_version,positionWriter:r.position_writer};
  }
  function draftState(g,m){
    const r=sql('SELECT sealed,revision,writer FROM group_drafts230 WHERE group_id=? AND member_id=? AND floor=?').get(g.id,m.id,m.history_floor);
    return r||null;
  }
  function revisionWriter(v,w){int(v,1);check(typeof w==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(w),'GROUP_VALUE');}
  route('thread/view-state',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b);
    if(b.positionVersion===undefined)return {viewState:viewState(g,m)};
    revisionWriter(b.positionVersion,b.positionWriter);check(typeof b.atBottom==='boolean','GROUP_VALUE');
    const offset=int(b.anchorOffsetPx??0,-100000,100000),anchor=b.atBottom?null:visible(g,m,b.anchorMessageId,true).id;
    sql(`INSERT INTO group_view_state230 VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(group_id,member_id) DO UPDATE SET
      floor=excluded.floor,anchor_id=excluded.anchor_id,offset_px=excluded.offset_px,at_bottom=excluded.at_bottom,position_version=excluded.position_version,position_writer=excluded.position_writer
      WHERE excluded.floor!=floor OR excluded.position_version>position_version OR (excluded.position_version=position_version AND excluded.position_writer>position_writer)`)
      .run(g.id,m.id,m.history_floor,anchor,b.atBottom?0:offset,b.atBottom?1:0,b.positionVersion,b.positionWriter);
    return {viewState:viewState(g,m)};
  }));
  route('thread/draft',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b);
    if(b.revision===undefined)return {draft:draftState(g,m)};
    revisionWriter(b.revision,b.writer);check(b.sealed===null||typeof b.sealed==='string','GROUP_VALUE');
    if(b.sealed!==null)packed(b.sealed,MAX_BODY);
    // Keep a versioned tombstone for an explicit clear, so an older device
    // cannot resurrect its draft on reconnect.
    const changed=sql(`INSERT INTO group_drafts230 VALUES(?,?,?,?,?,?) ON CONFLICT(group_id,member_id) DO UPDATE SET
      floor=excluded.floor,sealed=excluded.sealed,revision=excluded.revision,writer=excluded.writer
      WHERE excluded.floor!=floor OR excluded.revision>revision OR (excluded.revision=revision AND excluded.writer>writer)`).run(g.id,m.id,m.history_floor,b.sealed,b.revision,b.writer).changes;
    if(changed)notifyPersonal?.(g,m);
    return {draft:draftState(g,m)};
  }));
  // Indexed history IDs are not change-sequence cursors. Every request uses
  // the current membership floor, and an exact jump must be authorised.
  route('thread/history',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),limit=b.limit===undefined?MAX_PAGE:int(b.limit,1,100);
    const before=b.before===undefined?null:int(b.before),after=b.afterId===undefined?null:int(b.afterId),anchor=b.anchor===undefined?null:int(b.anchor);
    check([before,after,anchor].filter(x=>x!==null).length<=1,'GROUP_VALUE');
    let rows;
    if(anchor!==null){
      visible(g,m,anchor);
      const left=sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? AND id<=? ORDER BY id DESC LIMIT ?').all(g.id,m.history_floor,anchor,limit).reverse();
      const right=sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? AND id>? ORDER BY id LIMIT ?').all(g.id,m.history_floor,anchor,limit);
      rows=left.concat(right);
    }else if(after!==null)rows=sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? AND id>? ORDER BY id LIMIT ?').all(g.id,m.history_floor,after,limit);
    else rows=(before!==null?sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? AND id<? ORDER BY id DESC LIMIT ?').all(g.id,m.history_floor,before,limit):sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? ORDER BY id DESC LIMIT ?').all(g.id,m.history_floor,limit)).reverse();
    const first=rows[0]?.id??(before??after??0),last=rows.at(-1)?.id??first;
    return {messages:rows.map(r=>dto(g,m,r)),hasOlder:!!sql('SELECT 1 FROM group_messages230 WHERE group_id=? AND epoch>=? AND id<? LIMIT 1').get(g.id,m.history_floor,first),
      hasNewer:!!sql('SELECT 1 FROM group_messages230 WHERE group_id=? AND epoch>=? AND id>? LIMIT 1').get(g.id,m.history_floor,last)};
  }));
  // The catalog uses the same visibility boundary as history, but searches
  // indexed attachment metadata rather than decrypting every message.
  // Photo/video subtype and links remain encrypted and are filtered locally.
  route('thread/library',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),limit=b.limit===undefined?MAX_PAGE:int(b.limit,1,60);
    const kind=b.kind||'media',direction=b.direction||'older';
    check(['media','image','video','audio','file','checklist','links'].includes(kind)&&['older','newer'].includes(direction),'GROUP_VALUE');
    const attachmentKind={media:'photo_video',image:'photo_video',video:'photo_video',audio:'voice',file:'files'}[kind];
    const filter=attachmentKind?" AND EXISTS (SELECT 1 FROM group_attachments230 f WHERE f.message_id=x.id AND f.kind='"+attachmentKind+"')":kind==='checklist'?" AND x.kind='checklist'":"";
    const base="SELECT x.* FROM group_messages230 x WHERE x.group_id=? AND x.epoch>=? AND x.deleted=0"+filter;
    const item=r=>{
      const result=dto(g,m,r);
      if(kind==='checklist'){const list=structured.result(g,m,r).checklist;if(list)result.catalogChecklist={total:list.items.length,checked:list.items.filter(i=>i.checked===true).length};}
      return result;
    };
    const read=(dir,anchor,count)=>sql(base+(anchor===null?'':' AND x.id'+(dir==='newer'?'>':'<')+'?')+' ORDER BY x.id '+(dir==='newer'?'ASC':'DESC')+' LIMIT ?').all(g.id,m.history_floor,...(anchor===null?[]:[anchor]),count+1);
    if(b.around!==undefined){
      check(kind==='media'&&b.cursor===undefined,'GROUP_VALUE');
      const f=sql("SELECT message_id FROM group_attachments230 WHERE id=? AND group_id=? AND kind='photo_video'").get(uuid(b.around),g.id);
      check(f?.message_id,'GROUP_ATTACHMENT_NOT_FOUND',404);
      const center=visible(g,m,f.message_id),half=Math.floor((limit-1)/2);
      const left=read('older',center.id,half),right=read('newer',center.id,limit-1-half);
      const rows=[...left.slice(0,half).reverse(),center,...right.slice(0,limit-1-half)];
      return {messages:rows.map(item),hasOlder:left.length>half,hasNewer:right.length>limit-1-half,olderCursor:String(rows[0].id),newerCursor:String(rows.at(-1).id)};
    }
    const anchor=b.cursor===undefined?null:int(Number(b.cursor));
    const result=read(direction,anchor,limit),rows=[];
    let slots=0;
    for(const row of result){
      const count=attachmentKind?sql('SELECT count(*) n FROM group_attachments230 WHERE message_id=? AND kind=?').get(row.id,attachmentKind).n:1;
      // Preserve whole albums at a page edge; a large album is never split
      // or silently lost by the message-level cursor.
      if(rows.length&&slots+count>limit)break;
      rows.push(row);slots+=count;
      if(slots>=limit)break;
    }
    return {messages:rows.map(item),hasMore:result.length>rows.length,nextCursor:rows.length?String(rows.at(-1).id):null};
  }));
  function mentionIds(g,m,ids){
    if(ids===undefined)return [];
    check(Array.isArray(ids)&&ids.length<=100&&ids.every(id=>typeof id==='string'&&id.length<=64),'GROUP_VALUE');
    const allowed=new Set(mentionCandidates(g,m).map(p=>p.id));
    return [...new Set(ids)].filter(id=>allowed.has(id));
  }
  function setMentions(messageId,ids){
    sql('DELETE FROM group_mentions230 WHERE message_id=?').run(messageId);
    for(const id of ids)sql('INSERT INTO group_mentions230 VALUES(?,?)').run(messageId,id);
  }
  function preview(g,m){
    const last=sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? AND deleted=0 ORDER BY id DESC LIMIT 1').get(g.id,m.history_floor);
    const unread=sql(`SELECT count(*) n,min(id) first FROM group_messages230 x WHERE group_id=? AND epoch>=? AND deleted=0 AND sender!=?
      AND NOT EXISTS(SELECT 1 FROM group_reads230 WHERE message_id=x.id AND member_id=?)`).get(g.id,m.history_floor,m.id,m.id);
    const mentions=sql(`SELECT count(*) n FROM group_mentions230 t JOIN group_messages230 x ON x.id=t.message_id WHERE x.group_id=? AND x.epoch>=? AND x.deleted=0 AND t.member_id=? AND NOT EXISTS(SELECT 1 FROM group_reads230 r WHERE r.message_id=x.id AND r.member_id=t.member_id)`).get(g.id,m.history_floor,m.id).n;
    return {mentions,draft230:draftState(g,m),last:last?{id:last.id,kind:last.kind,created:last.created,edited:last.edited,authorName:publicSender(last,g,m).name,mine:last.sender===m.id}:null,unread:unread.n,firstUnreadId:unread.first,
      muted:!!sql('SELECT muted FROM group_mutes230 WHERE group_id=? AND member_id=?').get(g.id,m.id)?.muted};
  }
  const structured=require('./groups230-structured').install({db,sql,route,tx,check,now,getMember,visible,allowCurrent,canMember,packed,uuid,byMember,publicSender,changed,notify,msg});
  route('identity/get',a=>{const i=identity(a.principal);return {identity:i?{publicKey:i.public_key,sealedPrivate:i.sealed_private}:null};});
  route('identity/register',(a,b)=>tx(()=>{
    pub(b.publicKey);packed(b.sealedPrivate,4096);
    sql('INSERT OR IGNORE INTO group_identities230 VALUES(?,?,?,?)').run(a.principal,b.publicKey,b.sealedPrivate,now());
    const i=identity(a.principal);
    // Concurrent devices receive the first registered pair, never replace it.
    return {identity:{publicKey:i.public_key,sealedPrivate:i.sealed_private}};
  }));
  route('crypto/prepare',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b);ownId(a);
    const epoch=int(b.epoch??g.membership_revision);
    check(epoch>=m.history_floor&&epoch<=g.membership_revision,'GROUP_HISTORY_FORBIDDEN',403);
    const exists=epochExists(g.id,epoch);
    check(exists||epoch===g.membership_revision,'GROUP_EPOCH_CHANGED',409);
    const own=envelope(g.id,epoch,m.id);
    const recipients=(!exists||own)?targets(g,m,epoch):[];
    return {epoch,memberId:m.id,exists,own:own?envelopeDto(own):null,recipients};
  }));
  route('crypto/publish',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),i=ownId(a),e=int(b.epoch);
    check(e>=m.history_floor&&e<=g.membership_revision,'GROUP_HISTORY_FORBIDDEN',403);
    const exists=epochExists(g.id,e);
    check(exists?!!envelope(g.id,e,m.id):e===g.membership_revision,'GROUP_EPOCH_CHANGED',409);
    const allowed=new Map(targets(g,m,e).map(x=>[x.id,x.publicKey]));
    check(Array.isArray(b.envelopes)&&b.envelopes.length>0&&b.envelopes.length<=100,'GROUP_KEY');
    const ids=new Set();
    for(const v of b.envelopes){check(v&&allowed.get(uuid(v.recipient))===v.publicKey&&!ids.has(v.recipient),'GROUP_KEY_TARGET_CHANGED',409);ids.add(v.recipient);packed(v.sealed,48,48);}
    if(!exists){
      check(ids.size===allowed.size&&ids.has(m.id),'GROUP_KEY_TARGET_CHANGED',409);
      sql('INSERT INTO group_epochs230 VALUES(?,?,?,?)').run(g.id,e,m.id,now());
    }
    for(const v of b.envelopes){
      sql('INSERT INTO group_envelopes230 VALUES(?,?,?,?,?,?)').run(g.id,e,v.recipient,m.id,i.public_key,v.sealed);
      sql('DELETE FROM group_key_requests230 WHERE group_id=? AND epoch=? AND recipient=?').run(g.id,e,v.recipient);
    }
    notify(g.id,null,true);return {epoch:e};
  }));
  route('crypto/keys',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b);ownId(a);
    check(Array.isArray(b.epochs)&&b.epochs.length<=100,'GROUP_VALUE');let requested=false;
    const keys=[],missing=[];
    for(const e of new Set(b.epochs)){
      int(e);accessible(g,m,e);
      const v=envelope(g.id,e,m.id);
      if(v)keys.push(envelopeDto(v));else{
        missing.push(e);
        requested=!!sql('INSERT OR IGNORE INTO group_key_requests230 VALUES(?,?,?)').run(g.id,e,m.id).changes||requested;
      }
    }
    if(requested)notify(g.id,null,true);
    return {keys,missing};
  }));
  route('thread/sync',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),t=thread(g);
    const after=b.after===undefined?null:int(b.after,0),before=b.before===undefined?null:int(b.before);
    check(after===null||before===null,'GROUP_VALUE');
    const limit=MAX_PAGE;
    const rows=after!==null?sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? AND change_seq>? ORDER BY change_seq LIMIT ?').all(g.id,m.history_floor,after,limit+1):
      before!==null?sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? AND id<? ORDER BY id DESC LIMIT ?').all(g.id,m.history_floor,before,limit+1):
      sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? ORDER BY id DESC LIMIT ?').all(g.id,m.history_floor,limit+1);
    const more=rows.length>limit,selected=rows.slice(0,limit);
    const next=after!==null&&more?selected.at(-1).change_seq:t.change_seq;
    const pending=sql(`SELECT DISTINCT r.epoch FROM group_key_requests230 r JOIN group_envelopes230 x ON x.group_id=r.group_id AND x.epoch=r.epoch
      JOIN group_members230 m ON m.id=r.recipient WHERE r.group_id=? AND x.recipient=? AND m.active=1 AND m.history_floor<=r.epoch
      ORDER BY r.epoch DESC LIMIT 4`).all(g.id,m.id).map(x=>x.epoch);
    const pinned=pinRows(g,m);
    // Refresh just the visible single-reader receipts when the existing
    // always-show setting requests them, without fetching the history again.
    const readPolicy=[];
    if(b.readPolicyIds!==undefined){
      check(Array.isArray(b.readPolicyIds)&&b.readPolicyIds.length<=50,'GROUP_VALUE');
      for(const id of new Set(b.readPolicyIds)){
        const r=msg(g,int(id));if(!r||r.sender!==m.id||r.deleted||r.epoch<m.history_floor)continue;
        const readers=sql('SELECT member_id,read_at FROM group_reads230 WHERE message_id=? LIMIT 2').all(r.id),reader=readers.length===1?readers[0]:null,member=reader?byMember(g.id,reader.member_id):null;
        readPolicy.push({id:r.id,readAt:member&&!hiddenRead(member.principal)?reader.read_at:null});
      }
    }
    return {viewState:after===null&&before===null?viewState(g,m):undefined,group:fullDto(g,a,m),messages:selected.map(r=>dto(g,m,r)),change:next,more,readPolicy,
      pin:pinned.filter(p=>p.shared).at(-1)?.id||null,
      pinsVersion:JSON.stringify(pinned.map(p=>[p.id,p.shared,p.personal,p.edited])),scheduledCount:sql("SELECT count(*) n FROM group_scheduled230 WHERE group_id=? AND sender=? AND epoch>=?").get(g.id,m.id,m.history_floor).n,pendingEpochs:pending,
      epochReady:!!envelope(g.id,g.membership_revision,m.id),preview:preview(g,m)};
  }));
  route('thread/message',(a,b)=>{const {g,m}=getMember(a,b),row=visible(g,m,b.messageId),message=dto(g,m,row);
    const username=b.forwardPreview===true&&message.canForward&&row.forwarded==null&&!row.anonymous?
      (row.sender===m.id&&!m.anonymous?memberDto(m).username:mentionCandidates(g,m).find(p=>p.id===row.sender)?.username)||null:null;
    return {message,username};});
  route('thread/forward-allowed',(a,b)=>{
    const {g,m}=getMember(a,b);check(Array.isArray(b.ids)&&b.ids.length>0&&b.ids.length<=100,'GROUP_VALUE');
    const ids=[...new Set(b.ids.map(id=>int(id)))];
    return {allowed:canMember(g,m,'forward')?ids.filter(id=>{const row=msg(g,id);return row&&row.epoch>=m.history_floor&&forwardAllowed(g,m,row);}):[]};
  });
  function prepareSend(a,b,{scheduled=false,fromQueue=false}={}){
    const {g,m}=getMember(a,b),client=uuid(b.clientId),e=int(b.epoch);
    const existing=sql('SELECT * FROM group_messages230 WHERE group_id=? AND sender=? AND client_id=?').get(g.id,m.id,client);
    if(existing){check(existing.epoch>=m.history_floor,'GROUP_HISTORY_FORBIDDEN',403);return {g,m,existing};}
    if(!fromQueue&&!scheduled)check(!scheduledRow(g,m,client),'GROUP_MESSAGE_CONFLICT',409);
    const kind=b.kind;
    check(['text',...KIND,'location','checklist','mixed'].includes(kind),'GROUP_VALUE');
    if(kind==='mixed'){check(!!b.forward,'GROUP_FORWARD_TYPE');allowCurrent(g,m,e,'forward');}
    else allowCurrent(g,m,e,kind);
    packed(b.sealed,MAX_BODY);
    const initial=structured.initial(g,m,kind,e,b.structured,!!b.forward);
    const files=b.attachments??[];
    check(Array.isArray(files)&&files.length<=policy.maxFiles&&new Set(files).size===files.length,'GROUP_VALUE');
    const reference=b.expressionRef===true;
    check(reference?kind==='gif_sticker'&&files.length===0:(KIND.includes(kind)||kind==='mixed')?files.length>0:files.length===0,'GROUP_ATTACHMENT');
    const attachmentKinds=[];
    for(const file of files){
      const f=sql('SELECT * FROM group_attachments230 WHERE id=?').get(uuid(file));
      check(f&&f.complete&&f.group_id===g.id&&f.owner===m.id&&f.epoch===e&&f.client_id===client&&f.message_id===null&&!!f.scheduled===fromQueue&&(kind==='mixed'?KIND.includes(f.kind):f.kind===kind),'GROUP_ATTACHMENT',409);
      attachmentKinds.push(f.kind);
    }
    if(kind==='mixed'){const categories=new Set(attachmentKinds);check(categories.size>1,'GROUP_FORWARD_TYPE');for(const category of categories)allowCurrent(g,m,e,category);}
    let reply=null,forwarded=null,forwardAuthor=null,forwardAuthorRoom=null;
    if(b.replyId!=null){
      if(fromQueue){const r=msg(g,int(b.replyId));if(r&&!r.deleted&&r.epoch>=m.history_floor)reply=r.id;}
      else reply=visible(g,m,b.replyId).id;
    }
    if(b.forward){
      if(kind==='location')check(b.structured?.type==='location','GROUP_FORWARD_TYPE');
      check(canMember(g,m,'forward'),'GROUP_FORBIDDEN',403);
      if(b.forward.roomId){
        check(!b.forward.groupId,'GROUP_FORWARD_TYPE');
        const {row,origin}=fromRoom(a,b.forward,kind,reference,attachmentKinds);
        forwardAuthor=origin.principal;forwardAuthorRoom=origin.roomId||null;
        // Legacy origin metadata is encrypted. Never substitute a relay's identity.
        forwarded=b.forward.hidden||row.forward_iv214?'':row.sender_name;
      }else{
        const {src,sm,row,origin}=authorizeForward(a,b.forward);
        check(row.kind===kind&&require('./forward-privacy215').sameAttachments(origin.attachmentKinds,attachmentKinds),'GROUP_FORWARD_TYPE');
        forwardAuthor=origin.principal;forwardAuthorRoom=origin.roomId||null;
        forwarded=b.forward.hidden?'':row.forwarded??publicSender(row,src,sm).name;
      }
    }
    return {g,m,client,e,kind,initial,files,reply,forwarded,forwardAuthor,forwardAuthorRoom,mentions:mentionIds(g,m,b.mentionIds)};
  }
  function sendPrepared(prepared,b){
    const {g,m,existing,client,e,kind,initial,files,reply,forwarded,forwardAuthor,forwardAuthorRoom,mentions}=prepared;
    if(existing)return {message:dto(g,m,existing),...structured.result(g,m,existing),duplicate:true};
    if(!canMember(g,m,'bypass_slow')&&g.slow_seconds>0){
      const last=sql('SELECT created FROM group_messages230 WHERE group_id=? AND sender=? ORDER BY created DESC LIMIT 1').get(g.id,m.id);
      check(!last||last.created+g.slow_seconds*1000<=now(),'GROUP_SLOW_MODE',429);
    }
    const change=seq(g),stamp=now();
    const id=Number(sql(`INSERT INTO group_messages230(group_id,client_id,sender,epoch,kind,sealed,anonymous,created,reply_id,forwarded,forward_author,forward_author_room,change_seq)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(g.id,client,m.id,e,kind,b.sealed,m.anonymous&&canMember(g,m,'anonymous')?1:0,stamp,reply,forwarded,forwardAuthor,forwardAuthorRoom,change).lastInsertRowid);
    for(const f of files)sql('UPDATE group_attachments230 SET message_id=?,scheduled=0 WHERE id=?').run(id,f);
    structured.write(g,id,kind,initial);setMentions(id,mentions);
    const created=msg(g,id);notify(g.id);notifyMessage?.(g.id,id,m.id);return {message:dto(g,m,created),...structured.result(g,m,created),duplicate:false};
  }
  route('thread/send',(a,b)=>tx(()=>sendPrepared(prepareSend(a,b),b)));
  // Sender-only durable queue. Its due worker is called by the EXISTING 193
  // scheduler; publication uses the same group send executor (including epoch,
  // visibility and slow-mode checks), never re-encrypts on the server.
  const scheduledRow=(g,m,client)=>sql('SELECT * FROM group_scheduled230 WHERE group_id=? AND sender=? AND client_id=?').get(g.id,m.id,client);
  const queueDto=r=>({clientId:r.client_id,epoch:r.epoch,kind:r.kind,sealed:r.sealed,replyToMessageId:r.reply_id,dueAt:r.due_ms,revision:r.revision,error:r.error,type:r.kind==='text'?'text':'media',media:JSON.parse(r.attachments).map(id=>({id,media_kind:r.kind==='files'?'file':r.kind==='voice'?'audio':r.kind==='gif_sticker'?'gif':'media'}))});
  const queueTime=v=>{check(Number.isSafeInteger(v)&&v>now()&&v<=now()+366*DAY,'INVALID_CONTENT_OR_TIME');return v;};
  const queueDelete=r=>sql('DELETE FROM group_scheduled230 WHERE group_id=? AND sender=? AND client_id=?').run(r.group_id,r.sender,r.client_id);
  function discardScheduled(r){
    const removed=[];for(const id of JSON.parse(r.attachments))if(sql('DELETE FROM group_attachments230 WHERE id=? AND group_id=? AND owner=? AND message_id IS NULL AND scheduled=1').run(id,r.group_id,r.sender).changes)removed.push(id);
    queueDelete(r);
    queueMicrotask(()=>{for(const id of removed)unlinkAttachment(id);});
  }
  route('scheduled/list',(a,b)=>{
    const {g,m}=getMember(a,b);
    return {items:sql('SELECT * FROM group_scheduled230 WHERE group_id=? AND sender=? AND epoch>=? ORDER BY due_ms,client_id').all(g.id,m.id,m.history_floor).map(queueDto),serverTime:now()};
  });
  route('scheduled/create',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),client=uuid(b.clientId);
    const existing=scheduledRow(g,m,client);
    if(existing){check(existing.epoch>=m.history_floor,'GROUP_HISTORY_FORBIDDEN',403);return {item:queueDto(existing)};}
    const prepared=prepareSend(a,b,{scheduled:true});
    if(prepared.existing)return {published:true};
    check(['text','photo_video','files','gif_sticker'].includes(prepared.kind)&&!b.forward&&!b.expressionRef,'GROUP_VALUE');
    const due=queueTime(b.dueAt);
    check(sql('SELECT count(*) n FROM group_scheduled230 WHERE group_id=? AND sender=?').get(g.id,m.id).n<100,'QUEUE_LIMIT',409);
    sql('INSERT INTO group_scheduled230(group_id,sender,client_id,epoch,kind,sealed,attachments,reply_id,due_ms,mentions) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(g.id,m.id,client,prepared.e,prepared.kind,b.sealed,JSON.stringify(prepared.files),prepared.reply,due,JSON.stringify(prepared.mentions));
    for(const id of prepared.files)check(sql('UPDATE group_attachments230 SET scheduled=1 WHERE id=? AND scheduled=0 AND message_id IS NULL').run(id).changes===1,'GROUP_ATTACHMENT',409);
    return {item:queueDto(scheduledRow(g,m,client))};
  }));
  function publishScheduled(a,row){
    const payload={id:row.group_id,clientId:row.client_id,epoch:row.epoch,kind:row.kind,sealed:row.sealed,replyId:row.reply_id,attachments:JSON.parse(row.attachments),mentionIds:JSON.parse(row.mentions)};
    const result=sendPrepared(prepareSend(a,payload,{fromQueue:true}),payload);
    queueDelete(row);return result;
  }
  function scheduledActor(row){
    const m=byMember(row.group_id,row.sender);
    check(m?.active,'GROUP_MEMBER_REQUIRED',403);
    const a=accountFor(m.principal);
    check(!a||a.principal===m.principal,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
    return {principal:m.principal,account:a?.account||null,aliases:a?ownerDevices(a.account):[m.principal]};
  }
  route('scheduled/update',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),row=scheduledRow(g,m,uuid(b.clientId));
    check(row&&row.epoch>=m.history_floor,'NOT_FOUND',404);check(row.revision===b.revision,'REVISION_CONFLICT',409);
    if(b.sendNow===true){const res=publishScheduled(a,row);return {published:true,messageId:res.message.id};}
    const epoch=int(b.epoch);
    // Media ciphertext is bound to the original epoch in its AAD. Never
    // publish old-epoch attachments as new-epoch content.
    check(row.kind==='text'||row.epoch===epoch,'GROUP_EPOCH_CHANGED',409);
    allowCurrent(g,m,epoch,row.kind);packed(b.sealed,MAX_BODY);const due=queueTime(b.dueAt);
    sql('UPDATE group_scheduled230 SET epoch=?,sealed=?,due_ms=?,mentions=?,revision=revision+1,error=NULL,retry_at=0 WHERE group_id=? AND sender=? AND client_id=?')
      .run(epoch,b.sealed,due,JSON.stringify(b.mentionIds===undefined?JSON.parse(row.mentions):mentionIds(g,m,b.mentionIds)),g.id,m.id,row.client_id);
    return {item:queueDto(scheduledRow(g,m,row.client_id))};
  }));
  route('scheduled/delete',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),row=scheduledRow(g,m,uuid(b.clientId));
    check(row&&row.epoch>=m.history_floor,'NOT_FOUND',404);check(row.revision===b.revision,'REVISION_CONFLICT',409);discardScheduled(row);return {};
  }));
  function tickScheduled(){
    if(!db.open)return;
    for(const row of sql('SELECT * FROM group_scheduled230 WHERE error IS NULL AND due_ms<=? AND retry_at<=? ORDER BY due_ms LIMIT 100').all(now(),now())){
      try{tx(()=>{const live=sql('SELECT * FROM group_scheduled230 WHERE group_id=? AND sender=? AND client_id=?').get(row.group_id,row.sender,row.client_id);if(live&&live.revision===row.revision)publishScheduled(scheduledActor(live),live);});}
      catch(e){
        const code=e.code||e.message;
        // A temporary slow-mode limit should delay, not drop, the message.
        if(code==='GROUP_SLOW_MODE')sql('UPDATE group_scheduled230 SET retry_at=? WHERE group_id=? AND sender=? AND client_id=? AND revision=?').run(now()+1000,row.group_id,row.sender,row.client_id,row.revision);
        else if(['GROUP_EPOCH_CHANGED','GROUP_FORBIDDEN','GROUP_MEMBER_REQUIRED','GROUP_NOT_FOUND','GROUP_IDENTITY_MIGRATION_REQUIRED','GROUP_ATTACHMENT','GROUP_HISTORY_FORBIDDEN'].includes(code))
          sql('UPDATE group_scheduled230 SET error=?,revision=revision+1 WHERE group_id=? AND sender=? AND client_id=? AND revision=?').run(code,row.group_id,row.sender,row.client_id,row.revision);
        else console.warn('[group scheduled193] retry next tick',code);
      }
    }
  }
  route('thread/edit',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),row=visible(g,m,b.messageId);
    check(row.sender===m.id&&row.epoch===g.membership_revision&&!structured.kinds.has(row.kind),'GROUP_FORBIDDEN',403);
    allowCurrent(g,m,row.epoch,row.kind);packed(b.sealed,MAX_BODY);
    check(b.change===row.change_seq,'GROUP_MESSAGE_CONFLICT',409);
    sql('UPDATE group_messages230 SET sealed=?,edited=?,change_seq=? WHERE id=?').run(b.sealed,now(),seq(g),row.id);
    if(b.mentionIds!==undefined)setMentions(row.id,mentionIds(g,m,b.mentionIds));
    notify(g.id);return {message:dto(g,m,msg(g,row.id))};
  }));
  route('thread/delete',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),row=visible(g,m,b.messageId);
    check(canDelete(g,m,row),'GROUP_FORBIDDEN',403);
    const attachments=sql('SELECT id FROM group_attachments230 WHERE message_id=?').all(row.id);
    sql('UPDATE group_messages230 SET deleted=1,sealed=?,change_seq=? WHERE id=?').run('',seq(g),row.id);
    sql('DELETE FROM group_reactions230 WHERE message_id=?').run(row.id);
    sql('DELETE FROM group_attachments230 WHERE message_id=?').run(row.id);
    sql('DELETE FROM group_pins230 WHERE group_id=? AND message_id=?').run(g.id,row.id);setMentions(row.id,[]);
    if(row.sender!==m.id)audit(g,m,'delete_message',String(row.id));
    queueMicrotask(()=>{for(const f of attachments)unlinkAttachment(f.id);});
    notify(g.id);return {message:dto(g,m,msg(g,row.id))};
  }));
  route('thread/pins',(a,b)=>{const {g,m}=getMember(a,b);return {pins:pins(g,m)};});
  route('thread/pin',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),scope=b.scope??'shared',action=b.action??(b.messageId==null?'remove':'add');
    check(['shared','personal'].includes(scope)&&['add','remove'].includes(action),'GROUP_VALUE');
    if(scope==='shared')check(canMember(g,m,'pin'),'GROUP_FORBIDDEN',403);
    const owner=scope==='shared'?'':m.id;
    const id=b.messageId??(scope==='shared'?pinRows(g,m).filter(p=>p.shared).at(-1)?.id:null);
    const row=id==null?null:visible(g,m,id);
    check(row||action==='remove','GROUP_VALUE');let changed=false;
    if(row&&action==='add'){
      const already=sql('SELECT 1 FROM group_pins230 WHERE group_id=? AND message_id=? AND owner=?').get(g.id,row.id,owner);
      if(!already){check(sql('SELECT count(*) n FROM group_pins230 WHERE group_id=? AND owner=?').get(g.id,owner).n<100,'GROUP_PIN_LIMIT',409);changed=!!sql('INSERT INTO group_pins230 VALUES(?,?,?,?)').run(g.id,row.id,owner,now()).changes;}
    }else if(row)changed=!!sql('DELETE FROM group_pins230 WHERE group_id=? AND message_id=? AND owner=?').run(g.id,row.id,owner).changes;
    if(changed&&scope==='shared'){audit(g,m,'pin',row?String(row.id):null,{action});notify(g.id);}
    if(changed&&scope==='personal')notifyPersonal?.(g,m);
    // No group broadcast or public audit entry for personal pins.
    return {pins:pins(g,m)};
  }));
  route('thread/react',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),row=visible(g,m,b.messageId);
    check(canMember(g,m,'react'),'GROUP_FORBIDDEN',403);
    const own=sql('SELECT id,reaction_id FROM group_reactions230 WHERE message_id=? AND member_id=? ORDER BY id').all(row.id,m.id);
    let plan;
    if(Object.hasOwn(b,'reactionId')){
      check(typeof b.reactionId==='string'&&reactionById(b.reactionId)&&['add','remove'].includes(b.operation),'GROUP_VALUE');
      check(b.operation==='remove'||isReactionEnabled(b.reactionId),'REACTION_DISABLED',409);
      plan=reactionChangePlan(own,b.reactionId,b.operation);
    }else{
      // Legacy clients retain single-reaction replacement / clear semantics.
      const legacy=b.emoji===null?null:reactionByEmoji(b.emoji);
      check(b.emoji===null||legacy?.enabled,'GROUP_VALUE');
      plan={remove:own.filter(r=>r.reaction_id!==legacy?.id),add:!!legacy&&!own.some(r=>r.reaction_id===legacy.id)};
      b={...b,reactionId:legacy?.id};
    }
    for(const r of plan.remove)sql('DELETE FROM group_reactions230 WHERE id=?').run(r.id);
    if(plan.add){
      const first=sql('SELECT min(COALESCE(first_seen_id,id)) first FROM group_reactions230 WHERE message_id=? AND reaction_id=?').get(row.id,b.reactionId).first;
      sql('INSERT INTO group_reactions230(message_id,member_id,reaction_id,created_at,first_seen_id) VALUES(?,?,?,?,?)').run(row.id,m.id,b.reactionId,now(),first);
    }
    const mutated=plan.add||plan.remove.length>0;
    if(mutated){changed(g,row.id);notify(g.id);}
    return {changed:mutated,message:dto(g,m,msg(g,row.id))};
  }));
  route('thread/reaction-details',(a,b)=>{
    const {g,m}=getMember(a,b),row=visible(g,m,b.messageId);
    const tab=b.reactionId||'all';check(tab==='all'||reactionById(tab),'GROUP_VALUE');
    if(b.revision!=null)check(Number.isSafeInteger(b.revision)&&b.revision===row.change_seq,'REACTION_DETAILS_STALE',409);
    const rows=reactionRows(g,row),summary=reactionSummary(g,m,row,rows),members=new Map();
    for(const r of rows){if(!members.has(r.member_id))members.set(r.member_id,[]);members.get(r.member_id).push(r);}
    const eligible=[...members.values()].map(list=>tab==='all'?list:list.filter(r=>r.reaction_id===tab)).filter(list=>list.length).sort((a,b)=>b.at(-1).id-a.at(-1).id);
    const cursor=b.cursor==null?null:Number(b.cursor);if(cursor!=null)int(cursor);
    const remaining=eligible.filter(list=>cursor==null||list.at(-1).id<cursor),page=remaining.slice(0,30);
    return {reactionRevision:row.change_seq,catalogVersion:catalog.version,tab,tabs:{allCount:members.size,reactions:summary.reactions},
      rows:page.map(list=>{
        const last=list.at(-1),person=last.active&&!last.anonymous&&!(last.guest&&accountFor(last.principal))?byMember(g.id,last.member_id):null;
        // Never expose a member ID or profile for anonymous/inactive actors.
        return {participantId:person?.id||null,displayName:person?memberDto(person).name:last.anonymous?g.title:'Участник',
          avatarUrl:null,isSelf:last.member_id===m.id,profile:person?{allowed:true}:null,
          reactions:list.map(r=>({...reactionDto(r.reaction_id),createdAt:reactionTime(r.created_at)})),lastReactionAt:reactionTime(last.created_at)};
      }),hasMore:remaining.length>30,nextCursor:remaining.length>30?String(page.at(-1).at(-1).id):null,pageSize:30};
  });
  route('thread/read',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b);
    check(Array.isArray(b.ids)&&b.ids.length<=100,'GROUP_VALUE');let n=0;
    for(const id of new Set(b.ids)){
      const row=msg(g,int(id));
      if(!row||row.epoch<m.history_floor||row.deleted||row.sender===m.id)continue;
      if(sql('INSERT OR IGNORE INTO group_reads230 VALUES(?,?,?)').run(row.id,m.id,now()).changes){changed(g,row.id);n++;}
    }
    if(n)notify(g.id);return {changed:n};
  }));
  route('thread/readers',(a,b)=>{
    const {g,m}=getMember(a,b),row=visible(g,m,b.messageId);
    check(row.sender===m.id,'GROUP_FORBIDDEN',403);
    const readers=sql('SELECT member_id,read_at FROM group_reads230 WHERE message_id=? ORDER BY read_at').all(row.id);
    return {readers:readers.map(r=>{const member=byMember(g.id,r.member_id);return {name:member?idName(member.principal).name:'Участник',at:member&&!hiddenRead(member.principal)?r.read_at:null};})};
  });
  route('thread/mute',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b);check(typeof b.muted==='boolean','GROUP_VALUE');
    sql('INSERT INTO group_mutes230 VALUES(?,?,?) ON CONFLICT(group_id,member_id) DO UPDATE SET muted=excluded.muted').run(g.id,m.id,b.muted?1:0);notifyPersonal(g,m);return {muted:b.muted};
  }));
  route('attachment/upload',(a,b)=>{
    const {g,m}=getMember(a,b),e=int(b.epoch),client=uuid(b.clientId),kind=b.kind;check(KIND.includes(kind),'GROUP_VALUE');allowCurrent(g,m,e,kind);
    const ciphertext=packed(b.sealed,MAX_FILE+16,17),id=random();
    check(b.thumbnail===undefined||kind==='photo_video','GROUP_VALUE');
    const thumbnail=b.thumbnail===undefined?null:packed(b.thumbnail,MAX_THUMB+16,17),thumbSize=thumbnail?Buffer.byteLength(thumbnail):0;
    check(sql('SELECT count(*) n FROM group_attachments230 WHERE group_id=? AND owner=? AND message_id IS NULL AND scheduled=0').get(g.id,m.id).n<12,'GROUP_ATTACHMENT_LIMIT',409);
    check(sql('SELECT COALESCE(sum(size+thumb_size),0) n FROM group_attachments230 WHERE group_id=?').get(g.id).n+Buffer.byteLength(ciphertext)+thumbSize<=policy.groupStorageBytes,'GROUP_STORAGE_LIMIT',409);
    try{
      // UUID path, encrypted bytes only. Create exclusively; no overwrite.
      fs.writeFileSync(fileName(id),ciphertext,{flag:'wx',mode:0o600});
      if(thumbnail)fs.writeFileSync(thumbName(id),thumbnail,{flag:'wx',mode:0o600});
      sql('INSERT INTO group_attachments230(id,group_id,owner,epoch,client_id,kind,size,created,thumb_size) VALUES(?,?,?,?,?,?,?,?,?)')
        .run(id,g.id,m.id,e,client,kind,Buffer.byteLength(ciphertext),now(),thumbSize);
    }catch(err){unlinkAttachment(id);throw err;}
    return {attachmentId:id};
  });
  // Large files retain the exact existing AES-GCM packed format. Transfer it
  // in bounded wire segments instead of increasing the JSON parser ceiling.
  // Reserve quota up front and never publish an incomplete attachment.
  route('attachment/start',(a,b)=>{
    const {g,m}=getMember(a,b),e=int(b.epoch),client=uuid(b.clientId),kind=b.kind;
    check(KIND.includes(kind),'GROUP_VALUE');allowCurrent(g,m,e,kind);
    const size=int(b.size,40,policy.packedBytes(policy.groupMaxBytes(kind))),bodyLength=size-17;
    check(bodyLength%4!==1,'GROUP_CIPHER');
    const id=random();
    check(b.thumbnail===undefined||kind==='photo_video','GROUP_VALUE');
    const thumbnail=b.thumbnail===undefined?null:packed(b.thumbnail,MAX_THUMB+16,17),thumbSize=thumbnail?Buffer.byteLength(thumbnail):0;
    check(sql('SELECT count(*) n FROM group_attachments230 WHERE group_id=? AND owner=? AND message_id IS NULL AND scheduled=0').get(g.id,m.id).n<12,'GROUP_ATTACHMENT_LIMIT',409);
    check(sql('SELECT COALESCE(sum(size+thumb_size),0) n FROM group_attachments230 WHERE group_id=?').get(g.id).n+size+thumbSize<=policy.groupStorageBytes,'GROUP_STORAGE_LIMIT',409);
    try{
      fs.writeFileSync(fileName(id),'',{flag:'wx',mode:0o600});
      if(thumbnail)fs.writeFileSync(thumbName(id),thumbnail,{flag:'wx',mode:0o600});
      sql('INSERT INTO group_attachments230(id,group_id,owner,epoch,client_id,kind,size,created,thumb_size,complete) VALUES(?,?,?,?,?,?,?,?,?,0)').run(id,g.id,m.id,e,client,kind,size,now(),thumbSize);
    }catch(err){unlinkAttachment(id);throw err;}
    return {attachmentId:id};
  });
  const readPart=(name,offset,length)=>{
    const fd=fs.openSync(name,'r');try{const buf=Buffer.alloc(length);check(fs.readSync(fd,buf,0,length,offset)===length,'GROUP_ATTACHMENT_NOT_FOUND',404);return buf.toString('ascii');}finally{fs.closeSync(fd);}
  };
  route('attachment/chunk',(a,b)=>{
    const {g,m}=getMember(a,b),id=uuid(b.attachmentId);
    const f=sql('SELECT * FROM group_attachments230 WHERE id=? AND group_id=? AND owner=? AND message_id IS NULL AND scheduled=0').get(id,g.id,m.id);
    check(f,'GROUP_ATTACHMENT_NOT_FOUND',404);allowCurrent(g,m,f.epoch,f.kind);
    const offset=int(b.offset,0,f.size-1),data=b.data;
    check(offset%policy.chunkBytes===0&&typeof data==='string'&&data.length===Math.min(policy.chunkBytes,f.size-offset),'GROUP_VALUE');
    check(offset===0?/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/.test(data):/^[A-Za-z0-9_-]+$/.test(data),'GROUP_CIPHER');
    if(offset+data.length===f.size){const rem=(f.size-17)%4,last=data.at(-1),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';check(rem===0||alphabet.indexOf(last)%(rem===2?16:4)===0,'GROUP_CIPHER');}
    const name=fileName(id),written=fs.statSync(name).size;
    // An uncertain ACK can repeat the identical range, but never overwrite.
    if(offset<written){check(offset+data.length<=written&&readPart(name,offset,data.length)===data,'GROUP_ATTACHMENT',409);}
    else{check(!f.complete&&offset===written,'GROUP_ATTACHMENT',409);fs.appendFileSync(name,data,'ascii');}
    const next=offset+data.length;
    if(next===f.size)sql('UPDATE group_attachments230 SET complete=1 WHERE id=?').run(id);
    return {offset:next,complete:next===f.size};
  });
  route('attachment/get',(a,b)=>{
    const {g,m}=getMember(a,b),id=uuid(b.attachmentId);
    const f=sql('SELECT * FROM group_attachments230 WHERE id=? AND group_id=?').get(id,g.id);
    check(f&&f.complete&&f.message_id&&f.epoch>=m.history_floor,'GROUP_ATTACHMENT_NOT_FOUND',404);
    visible(g,m,f.message_id);
    // A cached encrypted copy is usable only after this same access check.
    const name=b.thumbnail===true?thumbName(id):fileName(id);
    if(b.thumbnail===true)check(f.thumb_size>0,'GROUP_ATTACHMENT_NOT_FOUND',404);
    if(b.authorizeOnly===true){check(fs.existsSync(name),'GROUP_ATTACHMENT_NOT_FOUND',404);return {authorized:true};}
    if(b.offset!==undefined){check(b.thumbnail!==true,'GROUP_VALUE');check(fs.existsSync(name),'GROUP_ATTACHMENT_NOT_FOUND',404);const offset=int(b.offset,0,f.size-1);check(offset%policy.chunkBytes===0,'GROUP_VALUE');const data=readPart(name,offset,Math.min(policy.chunkBytes,f.size-offset));return {data,offset:offset+data.length,size:f.size};}
    check(b.thumbnail===true||f.size<=policy.packedBytes(MAX_FILE),'GROUP_ATTACHMENT_LIMIT',413);
    let sealed;try{sealed=fs.readFileSync(name,'utf8');}catch{check(false,'GROUP_ATTACHMENT_NOT_FOUND',404);}
    return {sealed};
  });
  route('attachment/cancel',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),id=uuid(b.attachmentId);
    const removed=sql('DELETE FROM group_attachments230 WHERE id=? AND group_id=? AND owner=? AND message_id IS NULL AND scheduled=0').run(id,g.id,m.id);
    if(removed.changes)queueMicrotask(()=>unlinkAttachment(id));
    return {};
  }));
  const purge=()=>{
    if(!db.open)return;
    for(const row of sql(`SELECT s.* FROM group_scheduled230 s JOIN group_members230 m ON m.id=s.sender JOIN groups230 g ON g.id=s.group_id WHERE m.active=0 OR g.state='deleted' OR s.epoch<m.history_floor LIMIT 100`).all())tx(()=>discardScheduled(row));
    sql("DELETE FROM group_pins230 WHERE owner IN(SELECT id FROM group_members230 WHERE active=0)").run();
    for(const table of ['group_view_state230','group_drafts230'])sql(`DELETE FROM ${table} WHERE member_id IN(SELECT id FROM group_members230 WHERE active=0) OR floor!=(SELECT history_floor FROM group_members230 WHERE id=member_id)`).run();
    const rows=sql(`SELECT f.id FROM group_attachments230 f JOIN groups230 g ON g.id=f.group_id
      WHERE (f.message_id IS NULL AND f.scheduled=0 AND f.created<?) OR g.state='deleted' LIMIT 100`).all(now()-DAY);
    for(const f of rows){sql('DELETE FROM group_attachments230 WHERE id=?').run(f.id);unlinkAttachment(f.id);}
    sql("DELETE FROM group_key_requests230 WHERE recipient IN(SELECT id FROM group_members230 WHERE active=0)").run();
  };
  const timer=setInterval(purge,60000);timer.unref();
  return {preview,authorizeForward,tickScheduled,close:()=>clearInterval(timer)};
}
module.exports={installMessaging,ensureMessaging,MAX_FILE};
