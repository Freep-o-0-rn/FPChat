'use strict';
// Group data plane. No legacy room IDs, room secrets, or attachment endpoints.
// Server stores opaque encrypted bodies/key envelopes and membership metadata.
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const KIND=['photo_video','files','voice','gif_sticker'];
const MAX_FILE=8*1024*1024,MAX_BODY=48*1024,MAX_PAGE=50,DAY=86400000;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const EMOJI=['😂','❤️','👍','👎','🔥','🥰','👏','😮','😢','🎉','🤔','😍','😡','😁','🙏','💯'];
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
    CREATE TABLE IF NOT EXISTS group_reads230(
      message_id INTEGER NOT NULL REFERENCES group_messages230(id), member_id TEXT NOT NULL REFERENCES group_members230(id),
      read_at INTEGER NOT NULL, PRIMARY KEY(message_id,member_id)
    );
    CREATE TABLE IF NOT EXISTS group_reactions230(
      message_id INTEGER NOT NULL REFERENCES group_messages230(id), member_id TEXT NOT NULL REFERENCES group_members230(id),
      emoji TEXT NOT NULL, PRIMARY KEY(message_id,member_id)
    );
    CREATE TABLE IF NOT EXISTS group_mutes230(
      group_id TEXT NOT NULL REFERENCES groups230(id), member_id TEXT NOT NULL REFERENCES group_members230(id),
      muted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(group_id,member_id)
    );
  `);
  if(!db.prepare("PRAGMA table_info(group_messages230)").all().some(c=>c.name==="forward_author"))db.exec("ALTER TABLE group_messages230 ADD COLUMN forward_author TEXT");
}
function installMessaging(ctx){
  const {db,route,tx,sql,check,now,findGroup,needMember,activeMembers,byMember,canMember,admin,canManage,memberDto,audit,fullDto,idName,accountFor,banned,notify,notifyMessage}=ctx;
  ensureMessaging(db);
  const dir=path.resolve(process.env.FPCHAT_UPLOAD_DIR||path.join(__dirname,'../data/uploads'),'groups230');
  fs.mkdirSync(dir,{recursive:true});
  const fileName=id=>path.join(dir,id+'.bin');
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
  function dto(g,m,row){
    const mine=row.sender===m.id,author=publicSender(row,g,m);
    const reactions=sql('SELECT emoji,count(*) count,max(member_id=?) mine FROM group_reactions230 WHERE message_id=? GROUP BY emoji').all(m.id,row.id);
    // Bounded avatar samples use only opaque group member IDs. No principal or
    // photo bytes in the message feed; the member-only people route resolves them.
    const samples=reactions.length?sql(`SELECT r.emoji,r.member_id FROM group_reactions230 r
      JOIN group_members230 x ON x.id=r.member_id AND x.group_id=?
      WHERE r.message_id=? AND x.active=1 AND x.anonymous=0 ORDER BY r.member_id`).all(g.id,row.id):[];
    for(const reaction of reactions)reaction.memberIds=samples.filter(x=>x.emoji===reaction.emoji).slice(0,3).map(x=>x.member_id);
    const attachments=row.deleted?[]:sql('SELECT id,kind,size FROM group_attachments230 WHERE message_id=? ORDER BY rowid').all(row.id);
    const read=mine?sql('SELECT count(*) n FROM group_reads230 WHERE message_id=?').get(row.id).n:0;
    const unread=!mine&&!row.deleted&&!sql('SELECT 1 FROM group_reads230 WHERE message_id=? AND member_id=?').get(row.id,m.id);
    const reader=mine&&read===1?sql('SELECT member_id,read_at FROM group_reads230 WHERE message_id=?').get(row.id):null;
    const readerMember=reader?byMember(g.id,reader.member_id):null;
    const readAt=readerMember&&!hiddenRead(readerMember.principal)?reader.read_at:null;
    const canForward=!structured.kinds.has(row.kind)&&forwardAllowed(g,m,row)&&canMember(g,m,'forward');
    const replied=row.reply_id?msg(g,row.reply_id):null;
    const reply=replied&&replied.epoch>=m.history_floor&&!replied.deleted?replied.id:null;
    return {id:row.id,clientId:row.client_id,epoch:row.epoch,kind:row.kind,sealed:row.deleted?null:row.sealed,mine,author,
      created:row.created,edited:row.edited,deleted:!!row.deleted,canForward,canDelete:canDelete(g,m,row),replyId:reply,forwarded:row.forwarded,change:row.change_seq,attachments,reactions,read,unread,readAt,structured:structured.descriptor(g,row)};
  }
  function forwardAllowed(g,m,row){
    if(row.deleted)return false;const author=byMember(g.id,row.sender);if(!author)return false;
    const original=row.forward_author||author.principal;if(author.id===m.id&&original===m.principal)return true;
    try{const policy=require('./forward-privacy215').store(db);return (author.id===m.id||!policy.blocked(author.principal))&&(original===m.principal||!policy.blocked(original));}catch{return false;}
  }
  // Both transports repeat membership, visibility and author policy checks
  // inside the destination transaction. A preview never grants permission.
  function authorizeForward(a,source,roomKind){
    const src=findGroup(source.groupId),sm=needMember(src,a),row=visible(src,sm,source.messageId);
    check(!structured.kinds.has(row.kind)&&forwardAllowed(src,sm,row)&&canMember(src,sm,'forward'),'GROUP_FORWARD_FORBIDDEN',403);
    if(roomKind){
      const media=sql('SELECT 1 FROM group_attachments230 WHERE message_id=? LIMIT 1').get(row.id);
      check(roomKind===(media?'media':'text'),'GROUP_FORWARD_TYPE');
    }
    return {src,sm,row};
  }
  function fromRoom(a,source,kind,reference){
    const privacy=require('./forward-privacy215'),policy=privacy.store(db);
    check(ctx.roomQueries&&typeof source.roomId==='string'&&Number.isSafeInteger(source.messageId),'GROUP_FORWARD_TYPE');
    const q=ctx.roomQueries(),{room,row}=privacy.exactSource(db,q,source.roomId,source.messageId,source.deviceId);
    check(policy.owner(a.principal)===policy.owner(source.deviceId,room.public_id),'FORWARD_SOURCE_ACTOR_MISMATCH',403);
    check(privacy.allowed(db,room,row,source.deviceId),'GROUP_FORWARD_FORBIDDEN',403);
    if(row.type==='text')check(kind==='text'||reference,'GROUP_FORWARD_TYPE');
    else {
      check(row.type==='media'&&!reference,'GROUP_FORWARD_TYPE');
      const items=q.listMediaByMessageId.all(row.id);
      check(items.length>0&&items.every(item=>item.media_kind==='audio'?kind==='voice':item.media_kind==='file'?kind==='files':['photo_video','gif_sticker'].includes(kind)),'GROUP_FORWARD_TYPE');
    }
    return row;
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
  function preview(g,m){
    const last=sql('SELECT * FROM group_messages230 WHERE group_id=? AND epoch>=? AND deleted=0 ORDER BY id DESC LIMIT 1').get(g.id,m.history_floor);
    const unread=sql(`SELECT count(*) n,min(id) first FROM group_messages230 x WHERE group_id=? AND epoch>=? AND deleted=0 AND sender!=?
      AND NOT EXISTS(SELECT 1 FROM group_reads230 WHERE message_id=x.id AND member_id=?)`).get(g.id,m.history_floor,m.id,m.id);
    return {last:last?{id:last.id,kind:last.kind,created:last.created,edited:last.edited,authorName:publicSender(last,g,m).name,mine:last.sender===m.id}:null,unread:unread.n,firstUnreadId:unread.first,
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
    const pin=t.pin_message?msg(g,t.pin_message):null;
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
    return {group:fullDto(g,a,m),messages:selected.map(r=>dto(g,m,r)),change:next,more,readPolicy,
      pin:pin&&pin.epoch>=m.history_floor&&!pin.deleted?pin.id:null,pendingEpochs:pending,
      epochReady:!!envelope(g.id,g.membership_revision,m.id),preview:preview(g,m)};
  }));
  route('thread/message',(a,b)=>{const {g,m}=getMember(a,b);return {message:dto(g,m,visible(g,m,b.messageId))};});
  route('thread/send',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),client=uuid(b.clientId),e=int(b.epoch);
    const existing=sql('SELECT * FROM group_messages230 WHERE group_id=? AND sender=? AND client_id=?').get(g.id,m.id,client);
    if(existing){check(existing.epoch>=m.history_floor,'GROUP_HISTORY_FORBIDDEN',403);return {message:dto(g,m,existing),...structured.result(g,m,existing),duplicate:true};}
    const kind=b.kind;
    check(['text',...KIND,'location','checklist'].includes(kind),'GROUP_VALUE');
    allowCurrent(g,m,e,kind);packed(b.sealed,MAX_BODY);
    const initial=structured.initial(g,m,kind,e,b.structured);
    const files=b.attachments??[];
    check(Array.isArray(files)&&files.length<=10&&new Set(files).size===files.length,'GROUP_VALUE');
    const reference=b.expressionRef===true;
    check(reference?kind==='gif_sticker'&&files.length===0:KIND.includes(kind)?files.length>0:files.length===0,'GROUP_ATTACHMENT');
    for(const file of files){
      const f=sql('SELECT * FROM group_attachments230 WHERE id=?').get(uuid(file));
      check(f&&f.group_id===g.id&&f.owner===m.id&&f.epoch===e&&f.client_id===client&&f.message_id===null&&f.kind===kind,'GROUP_ATTACHMENT',409);
    }
    let reply=null,forwarded=null,forwardAuthor=null;
    if(b.replyId!=null)reply=visible(g,m,b.replyId).id;
    if(b.forward){
      check(!structured.kinds.has(kind),'GROUP_FORWARD_TYPE',403);
      check(canMember(g,m,'forward'),'GROUP_FORBIDDEN',403);
      if(b.forward.roomId){
        check(!b.forward.groupId,'GROUP_FORWARD_TYPE');
        const row=fromRoom(a,b.forward,kind,reference);
        forwardAuthor=row.sender_device_id;
        // Legacy origin metadata is encrypted. Never substitute a relay's identity.
        forwarded=b.forward.hidden||row.forward_iv214?'':row.sender_name;
      }else{
        const {src,sm,row}=authorizeForward(a,b.forward);
        check(row.kind===kind,'GROUP_FORWARD_TYPE');
        forwardAuthor=row.forward_author||byMember(src.id,row.sender).principal;
        forwarded=b.forward.hidden?'':row.forwarded??publicSender(row,src,sm).name;
      }
    }
    if(!canMember(g,m,'bypass_slow')&&g.slow_seconds>0){
      const last=sql('SELECT created FROM group_messages230 WHERE group_id=? AND sender=? ORDER BY created DESC LIMIT 1').get(g.id,m.id);
      check(!last||last.created+g.slow_seconds*1000<=now(),'GROUP_SLOW_MODE',429);
    }
    const change=seq(g),stamp=now();
    const id=Number(sql(`INSERT INTO group_messages230(group_id,client_id,sender,epoch,kind,sealed,anonymous,created,reply_id,forwarded,forward_author,change_seq)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(g.id,client,m.id,e,kind,b.sealed,m.anonymous&&canMember(g,m,'anonymous')?1:0,stamp,reply,forwarded,forwardAuthor,change).lastInsertRowid);
    for(const f of files)sql('UPDATE group_attachments230 SET message_id=? WHERE id=?').run(id,f);
    structured.write(g,id,kind,initial);
    const created=msg(g,id);notify(g.id);notifyMessage?.(g.id,id,m.id);return {message:dto(g,m,created),...structured.result(g,m,created),duplicate:false};
  }));
  route('thread/edit',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),row=visible(g,m,b.messageId);
    check(row.sender===m.id&&row.epoch===g.membership_revision&&!structured.kinds.has(row.kind),'GROUP_FORBIDDEN',403);
    allowCurrent(g,m,row.epoch,row.kind);packed(b.sealed,MAX_BODY);
    check(b.change===row.change_seq,'GROUP_MESSAGE_CONFLICT',409);
    sql('UPDATE group_messages230 SET sealed=?,edited=?,change_seq=? WHERE id=?').run(b.sealed,now(),seq(g),row.id);
    notify(g.id);return {message:dto(g,m,msg(g,row.id))};
  }));
  route('thread/delete',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),row=visible(g,m,b.messageId);
    check(canDelete(g,m,row),'GROUP_FORBIDDEN',403);
    const attachments=sql('SELECT id FROM group_attachments230 WHERE message_id=?').all(row.id);
    sql('UPDATE group_messages230 SET deleted=1,sealed=?,change_seq=? WHERE id=?').run('',seq(g),row.id);
    sql('DELETE FROM group_reactions230 WHERE message_id=?').run(row.id);
    sql('DELETE FROM group_attachments230 WHERE message_id=?').run(row.id);
    sql('UPDATE group_threads230 SET pin_message=NULL,pin_epoch=NULL WHERE group_id=? AND pin_message=?').run(g.id,row.id);
    if(row.sender!==m.id)audit(g,m,'delete_message',String(row.id));
    queueMicrotask(()=>{for(const f of attachments)try{fs.unlinkSync(fileName(f.id));}catch{}});
    notify(g.id);return {message:dto(g,m,msg(g,row.id))};
  }));
  route('thread/pin',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b);check(canMember(g,m,'pin'),'GROUP_FORBIDDEN',403);
    const row=b.messageId==null?null:visible(g,m,b.messageId);thread(g);
    sql('UPDATE group_threads230 SET pin_message=?,pin_epoch=? WHERE group_id=?').run(row?.id||null,row?.epoch||null,g.id);
    audit(g,m,'pin',row?String(row.id):null);notify(g.id);return {};
  }));
  route('thread/react',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),row=visible(g,m,b.messageId);
    check(canMember(g,m,'react'),'GROUP_FORBIDDEN',403);
    check(b.emoji===null||EMOJI.includes(b.emoji),'GROUP_VALUE');
    if(b.emoji===null)sql('DELETE FROM group_reactions230 WHERE message_id=? AND member_id=?').run(row.id,m.id);
    else sql('INSERT INTO group_reactions230 VALUES(?,?,?) ON CONFLICT(message_id,member_id) DO UPDATE SET emoji=excluded.emoji').run(row.id,m.id,b.emoji);
    changed(g,row.id);notify(g.id);return {message:dto(g,m,msg(g,row.id))};
  }));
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
    sql('INSERT INTO group_mutes230 VALUES(?,?,?) ON CONFLICT(group_id,member_id) DO UPDATE SET muted=excluded.muted').run(g.id,m.id,b.muted?1:0);return {};
  }));
  route('attachment/upload',(a,b)=>{
    const {g,m}=getMember(a,b),e=int(b.epoch),client=uuid(b.clientId),kind=b.kind;check(KIND.includes(kind),'GROUP_VALUE');allowCurrent(g,m,e,kind);
    const ciphertext=packed(b.sealed,MAX_FILE+16,17),id=random();
    check(sql('SELECT count(*) n FROM group_attachments230 WHERE group_id=? AND owner=? AND message_id IS NULL').get(g.id,m.id).n<12,'GROUP_ATTACHMENT_LIMIT',409);
    check(sql('SELECT COALESCE(sum(size),0) n FROM group_attachments230 WHERE group_id=?').get(g.id).n+Buffer.byteLength(ciphertext)<=512*1024*1024,'GROUP_STORAGE_LIMIT',409);
    try{
      // UUID path, encrypted bytes only. Create exclusively; no overwrite.
      fs.writeFileSync(fileName(id),ciphertext,{flag:'wx',mode:0o600});
      sql('INSERT INTO group_attachments230(id,group_id,owner,epoch,client_id,kind,size,created) VALUES(?,?,?,?,?,?,?,?)')
        .run(id,g.id,m.id,e,client,kind,Buffer.byteLength(ciphertext),now());
    }catch(err){try{fs.unlinkSync(fileName(id));}catch{}throw err;}
    return {attachmentId:id};
  });
  route('attachment/get',(a,b)=>{
    const {g,m}=getMember(a,b),id=uuid(b.attachmentId);
    const f=sql('SELECT * FROM group_attachments230 WHERE id=? AND group_id=?').get(id,g.id);
    check(f&&f.message_id&&f.epoch>=m.history_floor,'GROUP_ATTACHMENT_NOT_FOUND',404);
    visible(g,m,f.message_id);
    // A cached encrypted copy is usable only after this same access check.
    if(b.authorizeOnly===true){check(fs.existsSync(fileName(id)),'GROUP_ATTACHMENT_NOT_FOUND',404);return {authorized:true};}
    let sealed;try{sealed=fs.readFileSync(fileName(id),'utf8');}catch{check(false,'GROUP_ATTACHMENT_NOT_FOUND',404);}
    return {sealed};
  });
  route('attachment/cancel',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),id=uuid(b.attachmentId);
    const removed=sql('DELETE FROM group_attachments230 WHERE id=? AND group_id=? AND owner=? AND message_id IS NULL').run(id,g.id,m.id);
    if(removed.changes)queueMicrotask(()=>{try{fs.unlinkSync(fileName(id));}catch{}});
    return {};
  }));
  const purge=()=>{
    if(!db.open)return;
    const rows=sql(`SELECT f.id FROM group_attachments230 f JOIN groups230 g ON g.id=f.group_id
      WHERE (f.message_id IS NULL AND f.created<?) OR g.state='deleted' LIMIT 100`).all(now()-DAY);
    for(const f of rows){sql('DELETE FROM group_attachments230 WHERE id=?').run(f.id);try{fs.unlinkSync(fileName(f.id));}catch{}}
    sql("DELETE FROM group_key_requests230 WHERE recipient IN(SELECT id FROM group_members230 WHERE active=0)").run();
  };
  const timer=setInterval(purge,60000);timer.unref();
  return {preview,authorizeForward,close:()=>clearInterval(timer)};
}
module.exports={installMessaging,ensureMessaging,MAX_FILE,EMOJI};
