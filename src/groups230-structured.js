'use strict';
// Encrypted fields for the shared checklist/location components. Message
// visibility is granted by the existing group data plane; mutable fields
// MUST use the current epoch, never the key of the original message.
const lists=require('./message-checklists189');
const locations=require('../public/location-contract194');
const kinds=new Set(['checklist','location']);
function install({db,sql,route,tx,check,now,getMember,visible,allowCurrent,canMember,packed,uuid,byMember,publicSender,changed,notify,msg}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS group_structured230(
      message_id INTEGER PRIMARY KEY REFERENCES group_messages230(id) ON DELETE CASCADE,
      group_id TEXT NOT NULL REFERENCES groups230(id),
      kind TEXT NOT NULL CHECK(kind IN ('checklist','location')),
      revision INTEGER NOT NULL DEFAULT 0,
      state_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS group_structured230_group ON group_structured230(group_id,kind);
    CREATE TRIGGER IF NOT EXISTS group_structured230_deleted AFTER UPDATE OF deleted ON group_messages230
      WHEN NEW.deleted=1 BEGIN DELETE FROM group_structured230 WHERE message_id=NEW.id; END;
  `);
  const find=(g,id)=>sql('SELECT * FROM group_structured230 WHERE group_id=? AND message_id=?').get(g.id,id);
  function field(e,kind,value){
    check(value&&value.epoch===e,'GROUP_EPOCH_CHANGED',409);
    const token=uuid(value.token);check(typeof value.iv==='string'&&typeof value.ciphertext==='string','GROUP_CIPHER');
    packed(value.iv+'.'+value.ciphertext,kind==='location'?3072:6144);
    return {epoch:e,token,iv:value.iv,ciphertext:value.ciphertext};
  }
  const validator=(e,kind)=>v=>field(e,kind,v);
  function initial(g,m,kind,epoch,body,forwarded=false){
    if(!kinds.has(kind)){check(body===undefined,'GROUP_VALUE');return null;}
    check(body&&typeof body==='object'&&!Array.isArray(body),'GROUP_VALUE');
    if(kind==='checklist'){const result=lists.initialState(body,validator(epoch,kind),{allowEmpty:forwarded});if(forwarded)result.items.forEach((item,i)=>{item.checked=body.items[i].checked===true;});return result;}
    return locations.create({type:body.type,minutes:body.minutes,authorId:m.id,point:body.point},now(),{readPoint:validator(epoch,kind),validAuthor:id=>id===m.id});
  }
  function write(g,id,kind,state){
    if(state)sql('INSERT INTO group_structured230(message_id,group_id,kind,state_json) VALUES(?,?,?,?)').run(id,g.id,kind,JSON.stringify(state));
  }
  function descriptor(g,row){
    if(!kinds.has(row.kind)||row.deleted)return null;
    const r=find(g,row.id);if(!r)return null;
    return {revision:r.revision,type:r.kind==='location'?JSON.parse(r.state_json).type:'checklist'};
  }
  function read(g,m,id,kind){
    const row=visible(g,m,id),record=find(g,id);
    check(row.kind===kind&&record?.kind===kind,kind==='checklist'?'CHECKLIST_NOT_FOUND':'LOCATION_NOT_FOUND',404);
    return {row,record,state:JSON.parse(record.state_json)};
  }
  function answer(g,m,row,record,state){
    const own=row.sender===m.id,author=publicSender(row,g,m);
    // Do not leak an anonymous sender's ID through auxiliary routes.
    const authorId=own||!row.anonymous?row.sender:'anonymous:'+row.id;
    if(record.kind==='checklist'){
      const allowed=canMember(g,m,'checklist');
      return {checklist:{messageId:row.id,authorId,own,mode:state.mode,revision:record.revision,items:state.items,
        canToggle:allowed&&(own||state.mode!=='personal'),canEdit:allowed&&(own||state.mode==='public')}};
    }
    const time=now();let status=locations.status(state,time);
    const sender=byMember(g.id,row.sender);if(status==='active'&&(!sender?.active||sender.joined_revision>row.epoch))status='stopped';
    return {location:{...state,authorId,messageId:row.id,own,name:author.name,status,serverTime:time}};
  }
  function result(g,m,row){
    if(!kinds.has(row.kind))return {};
    const r=find(g,row.id);return r?answer(g,m,row,r,JSON.parse(r.state_json)):{};
  }
  function persist(g,row,record,next){
    const data=JSON.stringify(next);if(data===record.state_json)return record;
    const revision=record.revision+1;
    sql('UPDATE group_structured230 SET revision=?,state_json=? WHERE message_id=? AND group_id=?').run(revision,data,row.id,g.id);
    changed(g,row.id);notify(g.id);return {...record,revision,state_json:data};
  }
  route('checklist/get',(a,b)=>{const {g,m}=getMember(a,b),{row,record,state}=read(g,m,b.messageId,'checklist');return {...answer(g,m,row,record,state),epoch:g.membership_revision};});
  route('checklist/update',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),{row,record,state}=read(g,m,b.messageId,'checklist');
    allowCurrent(g,m,g.membership_revision,'checklist');
    check(b.revision===record.revision,'CHECKLIST_REVISION_CONFLICT',409);
    const anonymous=m.anonymous&&canMember(g,m,'anonymous');
    const actor={id:m.id,display_name:anonymous?g.title:publicSender({sender:m.id,anonymous:false},g,m).name};
    const next=lists.applyOperation(state,b.operation,actor,row.sender,new Date(now()).toISOString(),validator(g.membership_revision,'checklist'));
    if(anonymous&&b.operation?.op==='toggle'&&b.operation.checked){
      const item=next.items.find(i=>i.id===b.operation.itemId);
      const before=state.items.find(i=>i.id===b.operation.itemId);
      if(item?.checked&&!before?.checked)item.completedBy={id:null,name:g.title};
    }
    return {...answer(g,m,row,persist(g,row,record,next),next),epoch:g.membership_revision};
  }));
  route('location/get',(a,b)=>{const {g,m}=getMember(a,b),{row,record,state}=read(g,m,b.messageId,'location');return {...answer(g,m,row,record,state),epoch:g.membership_revision};});
  route('location/update',(a,b)=>tx(()=>{
    const {g,m}=getMember(a,b),{row,record,state}=read(g,m,b.messageId,'location');
    check(row.sender===m.id,'LOCATION_FORBIDDEN',403);
    // Stopping an existing transmission is always allowed for its owner.
    if(b.op!=='stop')allowCurrent(g,m,g.membership_revision,'location');
    const next=locations.mutate(state,b,m.id,now(),validator(g.membership_revision,'location'));
    return {...answer(g,m,row,persist(g,row,record,next),next),epoch:g.membership_revision};
  }));
  route('location/list',(a,b)=>{
    const {g,m}=getMember(a,b),items=[],seen=new Set(),time=now();
    for(const r of sql(`SELECT * FROM (SELECT s.*,row_number() OVER(PARTITION BY x.sender ORDER BY x.id DESC) rn
      FROM group_structured230 s JOIN group_messages230 x ON x.id=s.message_id
      JOIN group_members230 u ON u.id=x.sender AND u.active=1
      WHERE s.group_id=? AND s.kind='location' AND x.epoch>=? AND x.deleted=0 AND u.joined_revision<=x.epoch
      AND json_extract(s.state_json,'$.type')='live_location'
      AND json_extract(s.state_json,'$.stoppedAt') IS NULL AND json_extract(s.state_json,'$.expiresAt')>?)
      WHERE rn=1 ORDER BY message_id DESC LIMIT 100`).all(g.id,m.history_floor,time)){
      const state=JSON.parse(r.state_json);if(locations.status(state,time)!=='active'||seen.has(state.authorId))continue;
      const row=msg(g,r.message_id);seen.add(state.authorId);items.push(answer(g,m,row,r,state).location);
    }
    return {items,serverTime:time,epoch:g.membership_revision};
  });
  return {initial,write,descriptor,result,kinds};
}
module.exports={install};
