'use strict';
// Read-only catalog: no message bodies except encrypted captions/titles.
// Ordering is by published message, then album order, then unique media id.
function parseCursor(value){
 if(value==null||value==='')return null;
 if(typeof value!=='string'||!/^\d+:\d+:\d+$/.test(value))throw Error('invalid cursor');
 const parts=value.split(':').map(Number);
 if(parts.some(n=>!Number.isSafeInteger(n)||n<0)||!parts[0]||!parts[2])throw Error('invalid cursor');
 return parts;
}
const cursor=row=>[row.message_id,row.file_order,row.id].join(':');
function installMediaLibrary191({app,db,q}){
 db.exec("CREATE INDEX IF NOT EXISTS idx_media191_room_order ON media(room_id,message_id,file_order,id) WHERE status='attached'; CREATE INDEX IF NOT EXISTS idx_media191_room_kind_order ON media(room_id,media_kind,message_id,file_order,id) WHERE status='attached'; CREATE INDEX IF NOT EXISTS idx_checklist191_room_message ON message_checklists(room_id,message_id)");
 const visible="m.room_id=? AND COALESCE(m.deleted_for_all,0)=0 AND NOT EXISTS (SELECT 1 FROM message_hidden h WHERE h.room_id=m.room_id AND h.message_id=m.id AND h.device_id=?)";
 const select="SELECT a.id,a.public_id,a.message_id,a.file_order,a.media_kind,a.mime_type,a.width,a.height,a.duration_seconds,a.size_bytes,a.encrypted_size_bytes,a.thumb_encrypted_size_bytes,CASE WHEN a.media_kind='file' THEN a.original_name_ciphertext END AS original_name_ciphertext,CASE WHEN a.media_kind='file' THEN a.original_name_iv END AS original_name_iv,m.created_at,m.ciphertext,m.iv,p.display_name AS sender_name,p.device_id AS sender_device_id FROM media a JOIN messages m ON m.id=a.message_id AND m.room_id=a.room_id JOIN participants p ON p.id=m.sender_id WHERE a.room_id=? AND a.status='attached' AND "+visible;
 const filters={media:"a.media_kind IN ('image','video')",image:"a.media_kind='image'",video:"a.media_kind='video'",audio:"a.media_kind='audio'",file:"a.media_kind='file'"};
 const stmt=new Map();
 function query(kind,dir,hasCursor){
   const k=kind+':'+dir+':'+hasCursor;
   if(!stmt.has(k)){
     const op=dir==='newer'?'>':'<',order=dir==='newer'?'ASC':'DESC';
     stmt.set(k,db.prepare(select+' AND '+filters[kind]+(hasCursor?' AND (a.message_id,a.file_order,a.id) '+op+' (?,?,?)':'')+' ORDER BY a.message_id '+order+',a.file_order '+order+',a.id '+order+' LIMIT ?'));
   }
   return stmt.get(k);
 }
 const source=db.prepare(select+" AND "+filters.media+" AND a.public_id=?");
 const checklist=db.prepare("SELECT m.id AS message_id,m.created_at,m.ciphertext,m.iv,p.display_name AS sender_name,c.mode,c.revision,json_array_length(c.items_json) AS total,(SELECT COUNT(*) FROM json_each(c.items_json) i WHERE json_extract(i.value,'$.checked')=1) AS checked FROM message_checklists c JOIN messages m ON m.id=c.message_id AND m.room_id=c.room_id JOIN participants p ON p.id=m.sender_id WHERE c.room_id=? AND "+visible+" AND m.id<? ORDER BY m.id DESC LIMIT ?");
 // URLs stay encrypted; the client scans bounded pages of accessible bodies.
 const links=db.prepare("SELECT m.id AS message_id,m.created_at,m.ciphertext,m.iv,p.display_name AS sender_name FROM messages m JOIN participants p ON p.id=m.sender_id WHERE "+visible+" AND m.id<? ORDER BY m.id DESC LIMIT ?");
 const mediaDto=({sender_device_id,...r},device)=>({...r,canDeleteForAll:sender_device_id===device,__fpMessageId:r.message_id,__fpMediaOrder:r.file_order,thumbnail_url:['audio','file'].includes(r.media_kind)?null:'/api/media/'+encodeURIComponent(r.public_id)+'/thumb'});
 function read(room,device,kind,dir,anchor,limit){
   const result=query(kind,dir,!!anchor).all(room,room,device,...(anchor||[]),limit+1);
   return {rows:result.slice(0,limit),hasMore:result.length>limit};
 }
 app.get('/api/rooms/:publicId/media-library',(req,res)=>{
   const room=q.findRoomByPublicId.get(req.params.publicId);
   if(!room)return res.status(404).json({ok:false,error:'room not found'});
   const device=String(req.query.deviceId||'').slice(0,64);
   if(!device||!q.findParticipant.get(room.id,device))return res.status(403).json({ok:false,error:'forbidden'});
   const kind=String(req.query.kind||'media'),dir=String(req.query.direction||'older');
   const limit=Math.min(60,Math.max(1,Number.parseInt(req.query.limit,10)||60));
   res.setHeader('Cache-Control','no-store');
   if(kind==='checklist'||kind==='links'){
     const before=req.query.cursor==null?Number.MAX_SAFE_INTEGER:Number(req.query.cursor);
     if(!Number.isSafeInteger(before)||before<=0||req.query.around||dir!=='older')return res.status(400).json({ok:false,error:'invalid checklist cursor'});
     const rows=kind==='links'?links.all(room.id,device,before,limit+1):checklist.all(room.id,room.id,device,before,limit+1),items=rows.slice(0,limit);
     return res.json({ok:true,items,hasMore:rows.length>limit,nextCursor:items.length?String(items.at(-1).message_id):null});
   }
   if(!Object.hasOwn(filters,kind)||!['older','newer'].includes(dir))return res.status(400).json({ok:false,error:'invalid kind or direction'});
   if(req.query.around){
     if(kind!=='media'||req.query.cursor)return res.status(400).json({ok:false,error:'invalid around'});
     const center=source.get(room.id,room.id,device,String(req.query.around).slice(0,128));
     if(!center)return res.status(404).json({ok:false,error:'media not found'});
     const half=Math.floor((limit-1)/2),key=parseCursor(cursor(center));
     const older=read(room.id,device,kind,'older',key,half),newer=read(room.id,device,kind,'newer',key,limit-1-half);
     const rows=[...older.rows.reverse(),center,...newer.rows];
     return res.json({ok:true,items:rows.map(r=>mediaDto(r,device)),hasOlder:older.hasMore,hasNewer:newer.hasMore,olderCursor:cursor(rows[0]),newerCursor:cursor(rows.at(-1))});
   }
   let anchor;try{anchor=parseCursor(req.query.cursor);}catch{return res.status(400).json({ok:false,error:'invalid cursor'});}
   const result=read(room.id,device,kind,dir,anchor,limit);
   return res.json({ok:true,items:result.rows.map(r=>mediaDto(r,device)),hasMore:result.hasMore,nextCursor:result.rows.length?cursor(result.rows.at(-1)):null});
 });
}
module.exports={installMediaLibrary191,parseCursor};
