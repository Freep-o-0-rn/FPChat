'use strict';
// Account-owned reusable media, separate from encrypted chat messages. Public
// releases are immutable snapshots; edits never bypass moderation.
const {randomUUID}=require('node:crypto');
const {mp4Info}=require('./mp4-gif226');
const MAX_BYTES=8*1024*1024, MAX_PIXELS=4096*4096;
const boundedAnimation=(frames,duration,pixels)=>frames>0&&frames<=180&&duration<=30000&&pixels<=70_000_000;
function gifInfo(b,w,h){
  if(b.length<14||!w||!h)return null;
  let p=13+(b[10]&128?3*(2**((b[10]&7)+1)):0),frames=0,duration=0,pixels=0,delay=100;
  const blocks=()=>{while(p<b.length){const n=b[p++];if(!n)return true;if(p+n>b.length)return false;p+=n;}return false;};
  while(p<b.length){
    const tag=b[p++];if(tag===0x3b)return p===b.length&&boundedAnimation(frames,duration,pixels)?{animated:frames>1}:null;
    if(tag===0x21){if(p>=b.length)return null;const extension=b[p++];if(extension===0xf9){if(p+6>b.length||b[p]!==4||b[p+5]!==0)return null;delay=Math.max(20,b.readUInt16LE(p+2)*10);p+=6;}else if(!blocks())return null;continue;}
    if(tag!==0x2c||p+9>b.length)return null;
    const x=b.readUInt16LE(p),y=b.readUInt16LE(p+2),fw=b.readUInt16LE(p+4),fh=b.readUInt16LE(p+6),flags=b[p+8];p+=9;
    if(!fw||!fh||x+fw>w||y+fh>h)return null;
    if(flags&128)p+=3*(2**((flags&7)+1));
    if(p>=b.length||b[p]<2||b[p]>8)return null;p++;
    if(!blocks())return null;
    frames++;duration+=delay;pixels+=w*h;delay=100;
    if(!boundedAnimation(frames,duration,pixels))return null;
  }
  return null;
}
function webpChunks(b,w,h,animated){
  let p=12,frames=0,duration=0,pixels=0,still=0,animationHeader=false;
  while(p+8<=b.length){const name=b.toString('ascii',p,p+4),n=b.readUInt32LE(p+4),start=p+8,end=start+n;if(end>b.length)return false;
    if(name==='ANIM'){if(n!==6)return false;animationHeader=true;}
    if(name==='ANMF'){if(n<24)return false;const x=b.readUIntLE(start,3)*2,y=b.readUIntLE(start+3,3)*2,fw=b.readUIntLE(start+6,3)+1,fh=b.readUIntLE(start+9,3)+1,d=b.readUIntLE(start+12,3);if(x+fw>w||y+fh>h)return false;frames++;duration+=Math.max(20,d);pixels+=w*h;if(!boundedAnimation(frames,duration,pixels))return false;}
    if(name==='VP8 '||name==='VP8L')still++;
    p=end+(n&1);
  }
  return p===b.length&&(animated?animationHeader&&frames>1&&boundedAnimation(frames,duration,pixels):still===1&&!frames&&!animationHeader);
}
function pngChunks(b){
  let p=8,idat=false;
  while(p+12<=b.length){const n=b.readUInt32BE(p),name=b.toString('ascii',p+4,p+8),end=p+12+n;if(end>b.length)return false;if(name==='IDAT')idat=true;if(name==='acTL'||name==='fcTL'||name==='fdAT')return false;if(name==='IEND')return idat&&n===0&&end===b.length;p=end;}
  return false;
}
function imageInfo(bytes){
  if(!Buffer.isBuffer(bytes)||bytes.length<16||bytes.length>MAX_BYTES)return null;
  let width=0,height=0,mime='',animated=false;
  if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR'&&bytes.length>=33){
    mime='image/png';width=bytes.readUInt32BE(16);height=bytes.readUInt32BE(20);if(!pngChunks(bytes))return null;
  }else if(/^GIF8[79]a$/.test(bytes.toString('ascii',0,6))){
    mime='image/gif';width=bytes.readUInt16LE(6);height=bytes.readUInt16LE(8);const info=gifInfo(bytes,width,height);if(!info)return null;animated=info.animated;
  }else if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.length>=30&&bytes.readUInt32LE(4)+8===bytes.length){
    mime='image/webp';const tag=bytes.toString('ascii',12,16);
    if(tag==='VP8X'){animated=!!(bytes[20]&2);width=1+bytes.readUIntLE(24,3);height=1+bytes.readUIntLE(27,3);}
    else if(tag==='VP8L'&&bytes[20]===47){const v=bytes.readUInt32LE(21);width=(v&16383)+1;height=((v>>>14)&16383)+1;}
    else if(tag==='VP8 '&&bytes[23]===0x9d&&bytes[24]===1&&bytes[25]===0x2a){width=bytes.readUInt16LE(26)&16383;height=bytes.readUInt16LE(28)&16383;}
    if(!webpChunks(bytes,width,height,animated))return null;
  }else if(bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217){
    mime='image/jpeg';let p=2;
    while(p+4<bytes.length){if(bytes[p++]!==255)break;while(bytes[p]===255)p++;const marker=bytes[p++];if(p+2>bytes.length)break;const size=bytes.readUInt16BE(p);if(size<2||p+size>bytes.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&size>=8){height=bytes.readUInt16BE(p+3);width=bytes.readUInt16BE(p+5);break;}if(marker===218)break;p+=size;}
  }
  return mime&&width>0&&height>0&&width<=4096&&height<=4096&&width*height<=MAX_PIXELS?{mime,width,height,animated}:null;
}
function installStickers221({app,db,post,authorized,current,check,staffGate,roles,audit}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS sticker_packs221(id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, visibility TEXT NOT NULL DEFAULT 'private', cover TEXT, revision INTEGER NOT NULL DEFAULT 1, deleted INTEGER NOT NULL DEFAULT 0, approved TEXT, pending TEXT, rejected TEXT, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sticker_assets221(id TEXT PRIMARY KEY,owner TEXT NOT NULL,pack TEXT,kind TEXT NOT NULL, name TEXT NOT NULL,emoji TEXT NOT NULL,mime TEXT NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL,animated INTEGER NOT NULL,bytes BLOB NOT NULL,active INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sticker_assets_pack221 ON sticker_assets221(pack,active,created);
    CREATE INDEX IF NOT EXISTS sticker_assets_owner221 ON sticker_assets221(owner,active);
    CREATE TABLE IF NOT EXISTS sticker_subs221(account TEXT NOT NULL,pack TEXT NOT NULL,position INTEGER NOT NULL,PRIMARY KEY(account,pack));
    CREATE TABLE IF NOT EXISTS sticker_marks221(account TEXT NOT NULL,asset TEXT NOT NULL,kind TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(account,asset,kind));
    CREATE TABLE IF NOT EXISTS sticker_reports221(id TEXT PRIMARY KEY,account TEXT NOT NULL,pack TEXT NOT NULL,reason TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(account,pack));
    CREATE TABLE IF NOT EXISTS sticker_moderation221(id TEXT PRIMARY KEY,actor TEXT NOT NULL,pack TEXT NOT NULL,action TEXT NOT NULL,reason TEXT NOT NULL,created INTEGER NOT NULL);
  `);
  const sql=s=>db.prepare(s),text=(v,n=80)=>typeof v==='string'?v.trim().slice(0,n):'';
  const itemSelect='id,owner,pack,kind,name,emoji,mime,width,height,animated,active,created';
  // Old GIF removals only toggled active=0. They are private standalone
  // assets, never part of a published pack snapshot. Sent chat messages
  // hold their own encrypted media copy, so their source is independent.
  if(sql("SELECT 1 FROM sticker_assets221 WHERE kind='gif' AND pack IS NULL AND active=0 LIMIT 1").get()){
    db.transaction(()=>{
      sql("DELETE FROM sticker_marks221 WHERE asset IN (SELECT id FROM sticker_assets221 WHERE kind='gif' AND pack IS NULL AND active=0)").run();
      sql("DELETE FROM sticker_assets221 WHERE kind='gif' AND pack IS NULL AND active=0").run();
    })();
  }
  const pack=id=>sql('SELECT * FROM sticker_packs221 WHERE id=? AND deleted=0').get(text(id));
  const dto=a=>({id:a.id,pack:a.pack,kind:a.kind,name:a.name,emoji:a.emoji,mime:a.mime,width:a.width,height:a.height,animated:!!a.animated,url:'/api/stickers221/asset/'+a.id});
  const items=id=>sql('SELECT '+itemSelect+' FROM sticker_assets221 WHERE pack=? AND active=1 ORDER BY created,id').all(id).map(dto);
  const snapshot=p=>({id:p.id,title:p.title,cover:p.cover,revision:p.revision,items:items(p.id)});
  const parse=s=>s?JSON.parse(s):null;
  const staff=req=>{const s=authorized(req);staffGate(s);check(roles.get(s.account).level>=2||roles.get(s.account).role==='moderator','FORBIDDEN',403);return s;};
  function visible(p,s,review=false){
    if(!p)return null;
    if(s?.account===p.owner)return {...snapshot(p),visibility:p.visibility,status:p.pending?'pending':p.rejected?'rejected':p.approved?(parse(p.approved).revision===p.revision?'approved':'changes'):'draft',reason:p.rejected||'',own:true};
    if(review)return parse(p.pending)||parse(p.approved)||snapshot(p);
    if(p.visibility==='link')return snapshot(p);
    if(p.visibility==='public')return parse(p.approved);
    return null;
  }
  function canRead(a,s,review=false){
    if(!a)return false;
    if(s?.account===a.owner&&a.active)return true;
    if(!a.pack)return false;
    const p=pack(a.pack),v=visible(p,s,review);
    return !!v?.items.some(x=>x.id===a.id);
  }
  function owner(req,id){const s=authorized(req),p=pack(id);check(p?.owner===s.account,'PACK_NOT_FOUND',404);return [s,p];}
  function bump(id){sql('UPDATE sticker_packs221 SET revision=revision+1,pending=NULL,rejected=NULL,updated=? WHERE id=?').run(Date.now(),id);}
  function describe(p,v){const n=sql('SELECT count(*) n FROM sticker_subs221 WHERE pack=?').get(p.id).n;const login=sql('SELECT login FROM accounts200 WHERE id=?').get(p.owner)?.login||'';return {...v,author:login,subscribers:n};}
  post('stickers221/list',(req,res,b)=>{
    const s=current(req),query=text(b.q,80).toLowerCase(),page=Math.min(100,Math.max(0,Number(b.page)||0));
    const publicPacks=sql("SELECT * FROM sticker_packs221 WHERE deleted=0 AND visibility='public' AND approved IS NOT NULL ORDER BY updated DESC LIMIT 2000").all().map(p=>describe(p,parse(p.approved))).filter(p=>!query||[p.title,p.author,...p.items.map(i=>i.name+' '+i.emoji)].join(' ').toLowerCase().includes(query));
    if(b.sort==='popular')publicPacks.sort((a,b)=>b.subscribers-a.subscribers);
    if(!s)return {own:[],added:[],gifs:[],marks:[],public:publicPacks.slice(page*30,page*30+30),more:publicPacks.length>(page+1)*30,registered:false};
    const own=sql('SELECT * FROM sticker_packs221 WHERE owner=? AND deleted=0 ORDER BY updated DESC').all(s.account).map(p=>describe(p,visible(p,s)));
    const added=sql('SELECT p.* FROM sticker_subs221 j JOIN sticker_packs221 p ON p.id=j.pack WHERE j.account=? AND p.deleted=0 ORDER BY j.position,j.pack').all(s.account).map(p=>{const v=visible(p,s);return v&&describe(p,v);}).filter(Boolean);
    const gifs=sql('SELECT '+itemSelect+" FROM sticker_assets221 WHERE owner=? AND kind='gif' AND active=1 ORDER BY created DESC").all(s.account).map(dto);
    const marks=sql('SELECT asset,kind FROM sticker_marks221 WHERE account=? ORDER BY updated DESC LIMIT 300').all(s.account).map(m=>{const a=sql('SELECT '+itemSelect+' FROM sticker_assets221 WHERE id=?').get(m.asset);return canRead(a,s)?{kind:m.kind,item:dto(a)}:null;}).filter(Boolean);
    return {own,added,gifs,marks,public:publicPacks.slice(page*30,page*30+30),more:publicPacks.length>(page+1)*30,registered:true};
  });
  post('stickers221/pack',(req,res,b)=>{const p=pack(b.id),v=visible(p,current(req));check(v,'PACK_NOT_FOUND',404);return {pack:describe(p,v)};});
  post('stickers221/create',(req,res,b)=>{
    const s=authorized(req),title=text(b.title);check(title,'TITLE_REQUIRED');check(sql('SELECT count(*) n FROM sticker_packs221 WHERE owner=? AND deleted=0').get(s.account).n<50,'LIMIT',409);
    const id=randomUUID();sql('INSERT INTO sticker_packs221(id,owner,title,updated) VALUES(?,?,?,?)').run(id,s.account,title,Date.now());return {id};
  });
  post('stickers221/upload',(req,res,b)=>{
    const s=authorized(req),kind=b.kind==='gif'?'gif':'sticker';let p=null;
    if(kind==='sticker'){p=owner(req,b.pack)[1];check(items(p.id).length<120,'LIMIT',409);}
    check(typeof b.data==='string'&&b.data.length<=Math.ceil(MAX_BYTES/3)*4&&/^[A-Za-z0-9+/]+={0,2}$/.test(b.data),'INVALID_IMAGE');
    const bytes=Buffer.from(b.data,'base64'),isMP4=bytes.toString('ascii',4,8)==='ftyp';
    const info=isMP4&&kind==='gif'?mp4Info(bytes):imageInfo(bytes);
    check(info,isMP4?'INVALID_MP4':'INVALID_IMAGE');
    check(kind!=='gif'||info.animated,'ANIMATION_REQUIRED');
    // Quick copies reuse an identical private asset of this account only.
    // Explicit editor uploads retain their previous naming/duplicate behavior.
    if(kind==='gif'&&b.reuseExisting===true){
      const existing=sql('SELECT '+itemSelect+" FROM sticker_assets221 WHERE owner=? AND kind='gif' AND pack IS NULL AND active=1 AND length(bytes)=? AND bytes=? ORDER BY created DESC,id LIMIT 1").get(s.account,bytes.length,bytes);
      if(existing)return {item:dto(existing),reused:true};
    }
    const quota=sql('SELECT count(*) n, COALESCE(sum(length(bytes)),0) bytes FROM sticker_assets221 WHERE owner=?').get(s.account);
    check(quota.n<500&&quota.bytes+bytes.length<=150*1024*1024,'QUOTA',409);
    const id=randomUUID();
    db.transaction(()=>{sql('INSERT INTO sticker_assets221(id,owner,pack,kind,name,emoji,mime,width,height,animated,bytes,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,s.account,p?.id||null,kind,text(b.name)||'Без названия',text(b.emoji,120),info.mime,info.width,info.height,Number(info.animated),bytes,Date.now());if(p)bump(p.id);})();
    return {item:dto(sql('SELECT '+itemSelect+' FROM sticker_assets221 WHERE id=?').get(id))};
  });
  post('stickers221/edit',(req,res,b)=>{
    const [s,p]=owner(req,b.id);const title=text(b.title)||p.title;const cover=b.cover==null?p.cover:text(b.cover);
    check(!cover||items(p.id).some(i=>i.id===cover),'INVALID_COVER');
    sql('UPDATE sticker_packs221 SET title=?,cover=? WHERE id=?').run(title,cover,p.id);bump(p.id);return {};
  });
  post('stickers221/remove-item',(req,res,b)=>{
    const s=authorized(req),a=sql('SELECT '+itemSelect+' FROM sticker_assets221 WHERE id=? AND active=1').get(text(b.id));check(a?.owner===s.account,'NOT_FOUND',404);
    db.transaction(()=>{
      if(a.kind==='gif'&&!a.pack){
        // No published snapshot can reference a standalone personal GIF.
        // Free collection quota and remove favorite/recent references atomically.
        sql('DELETE FROM sticker_marks221 WHERE asset=?').run(a.id);
        sql('DELETE FROM sticker_assets221 WHERE id=? AND owner=?').run(a.id,s.account);
      }else{
        // Stickers can be retained by an immutable approved pack snapshot.
        sql('UPDATE sticker_assets221 SET active=0 WHERE id=?').run(a.id);
        if(a.pack){sql('UPDATE sticker_packs221 SET cover=NULL WHERE id=? AND cover=?').run(a.pack,a.id);bump(a.pack);}
      }
    })();return {};
  });
  post('stickers221/visibility',(req,res,b)=>{
    const [,p]=owner(req,b.id);check(['private','link','public'].includes(b.visibility),'INVALID');
    if(b.visibility==='public'){check(items(p.id).length,'EMPTY_PACK');const snap=JSON.stringify(snapshot(p));sql("UPDATE sticker_packs221 SET pending=?,rejected=NULL,visibility=CASE WHEN approved IS NULL THEN 'private' ELSE 'public' END WHERE id=?").run(snap,p.id);}
    else sql('UPDATE sticker_packs221 SET visibility=?,approved=NULL,pending=NULL,rejected=NULL WHERE id=?').run(b.visibility,p.id);
    return {};
  });
  post('stickers221/delete',(req,res,b)=>{const [,p]=owner(req,b.id);sql('UPDATE sticker_packs221 SET deleted=1,approved=NULL,pending=NULL WHERE id=?').run(p.id);return {};});
  post('stickers221/subscribe',(req,res,b)=>{
    const s=authorized(req),p=pack(b.id);
    if(b.remove){sql('DELETE FROM sticker_subs221 WHERE account=? AND pack=?').run(s.account,text(b.id));return {};}
    check(visible(p,s),'PACK_NOT_FOUND',404);check(sql('SELECT count(*) n FROM sticker_subs221 WHERE account=?').get(s.account).n<300||sql('SELECT 1 FROM sticker_subs221 WHERE account=? AND pack=?').get(s.account,p.id),'LIMIT',409);
    sql('INSERT OR IGNORE INTO sticker_subs221 VALUES(?,?,?)').run(s.account,p.id,Date.now());return {};
  });
  post('stickers221/order',(req,res,b)=>{
    const s=authorized(req);check(Array.isArray(b.ids)&&b.ids.length<=300,'INVALID');
    db.transaction(()=>{b.ids.forEach((id,i)=>sql('UPDATE sticker_subs221 SET position=? WHERE account=? AND pack=?').run(i,s.account,text(id)));})();return {};
  });
  post('stickers221/mark',(req,res,b)=>{
    const s=authorized(req),id=text(b.id);check(['favorite','recent'].includes(b.kind),'INVALID');
    if(b.remove){sql('DELETE FROM sticker_marks221 WHERE account=? AND asset=? AND kind=?').run(s.account,id,b.kind);return {};}
    check(canRead(sql('SELECT '+itemSelect+' FROM sticker_assets221 WHERE id=?').get(id),s),'NOT_FOUND',404);
    db.transaction(()=>{sql('INSERT OR REPLACE INTO sticker_marks221 VALUES(?,?,?,?)').run(s.account,id,b.kind,Date.now());sql('DELETE FROM sticker_marks221 WHERE account=? AND kind=? AND asset NOT IN(SELECT asset FROM sticker_marks221 WHERE account=? AND kind=? ORDER BY updated DESC LIMIT 150)').run(s.account,b.kind,s.account,b.kind);})();return {};
  });
  post('stickers221/report',(req,res,b)=>{const s=authorized(req),p=pack(b.id),reason=text(b.reason,500);check(p?.visibility==='public'&&p.approved&&reason,'INVALID');sql('INSERT OR IGNORE INTO sticker_reports221 VALUES(?,?,?,?,?)').run(randomUUID(),s.account,p.id,reason,Date.now());return {};});
  post('stickers221/moderation',(req,res,b)=>{
    staff(req);return {pending:sql('SELECT * FROM sticker_packs221 WHERE pending IS NOT NULL AND deleted=0 ORDER BY updated LIMIT 100').all().map(p=>describe(p,parse(p.pending))),reported:sql('SELECT r.*,p.title FROM sticker_reports221 r JOIN sticker_packs221 p ON p.id=r.pack ORDER BY r.created DESC LIMIT 100').all(),log:sql('SELECT * FROM sticker_moderation221 ORDER BY created DESC LIMIT 100').all()};
  });
  post('stickers221/review',(req,res,b)=>{
    const s=staff(req),p=pack(b.id),reason=text(b.reason,500);check(p&&['approve','reject','unpublish'].includes(b.action),'INVALID');check(p.owner!==s.account,'SELF_REVIEW',403);
    db.transaction(()=>{
      if(b.action!=='unpublish'){const pending=parse(p.pending);check(pending&&pending.revision===b.revision&&p.revision===b.revision,'REVISION_CONFLICT',409);if(b.action==='approve')sql("UPDATE sticker_packs221 SET approved=pending,pending=NULL,rejected=NULL,visibility='public' WHERE id=?").run(p.id);else{check(reason,'REASON_REQUIRED');sql('UPDATE sticker_packs221 SET pending=NULL,rejected=? WHERE id=?').run(reason,p.id);}}
      else{check(reason,'REASON_REQUIRED');sql("UPDATE sticker_packs221 SET visibility='private',approved=NULL,pending=NULL,rejected=? WHERE id=?").run(reason,p.id);}
      sql('INSERT INTO sticker_moderation221 VALUES(?,?,?,?,?,?)').run(randomUUID(),s.account,p.id,b.action,reason,Date.now());
      audit.log('stickers221/'+b.action,s.account,p.owner,true,{pack:p.id,reason});
    }).immediate();return {};
  });
  app.get('/api/stickers221/asset/:id',(req,res)=>{
    const s=current(req),a=sql('SELECT * FROM sticker_assets221 WHERE id=?').get(text(req.params.id));
    let review=false;if(req.query.review==='1'){try{staff(req);review=true;}catch{}}
    if(!canRead(a,s,review))return res.sendStatus(404);
    res.set({'Content-Type':a.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Content-Disposition':'inline'});
    // Safari requires byte-range responses for a video source. Authorization
    // above applies equally to the full file, HEAD and every requested range.
    if(a.mime==='video/mp4'){
      const size=a.bytes.length;res.set('Accept-Ranges','bytes');
      const range=req.headers?.range;
      if(range){
        const match=/^bytes=(\d*)-(\d*)$/.exec(range);
        let start=0,end=size-1;
        if(match&&(match[1]||match[2])){
          if(match[1]){start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
          else start=Math.max(0,size-Number(match[2]));
        }else start=size;
        if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start){res.set('Content-Range','bytes */'+size);return res.sendStatus(416);}
        res.status(206).set('Content-Range','bytes '+start+'-'+end+'/'+size).set('Content-Length',String(end-start+1));return res.send(a.bytes.subarray(start,end+1));
      }
    }
    res.send(a.bytes);
  });
  // The public client key is necessary for the documented direct integration.
  // Never provide application secrets; only a specifically configured browser key.
  app.get('/api/stickers221/klipy-config',(req,res)=>res.set('Cache-Control','no-store').json({enabled:!!process.env.FPCHAT_KLIPY_CLIENT_KEY,key:process.env.FPCHAT_KLIPY_CLIENT_KEY||'',sandbox:process.env.FPCHAT_KLIPY_SANDBOX==='1'}));
}
module.exports={installStickers221,imageInfo};
