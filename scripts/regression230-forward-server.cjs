'use strict';
// Full server transport matrix, independent of Playwright. Ciphertexts are
// opaque fixtures: this verifies admission, source binding and idempotence,
// not browser-side encryption or the user interface.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn,spawnSync}=require('node:child_process'),DB=require('better-sqlite3');
const uuid=()=>crypto.randomUUID(),token=()=>crypto.randomBytes(32).toString('base64url'),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const packed=(n=64)=>crypto.randomBytes(12).toString('base64url')+'.'+crypto.randomBytes(n).toString('base64url');
const extra=process.env.FPCHAT_FORWARD_EXTRA==='1';
const envelope=()=>({iv:crypto.randomBytes(12).toString('base64'),ciphertext:crypto.randomBytes(64).toString('base64')});
(async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-forward230-')),file=path.join(temp,'test.sqlite');
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const origin='http://127.0.0.1:'+port,server=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,APP_HOST:'127.0.0.1',APP_PORT:String(port),DATABASE_PATH:file,FPCHAT_GROUPS230_DEV:'1',FPCHAT_AUDIT_KEY_FILE:path.join(temp,'audit.key'),FPCHAT_UPLOAD_DIR:path.join(temp,'uploads'),VAPID_PUBLIC_KEY:'',VAPID_PRIVATE_KEY:''},stdio:['ignore','pipe','inherit']});
 let db;
 try{
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('server timeout')),15000);server.stdout.on('data',d=>{if(d.toString().includes('FPChat listening')){clearTimeout(timeout);resolve();}});server.once('exit',c=>{clearTimeout(timeout);reject(Error('server exit '+c));});});
  db=new DB(file);db.pragma('busy_timeout=5000');
  function account(name){
   const id=uuid(),principal=uuid(),raw=token(),sid=uuid(),now=Date.now();
   db.prepare('INSERT INTO accounts200 VALUES(?,?,?,?,?,?,?,?,1,?)').run(id,principal,name,token(),token(),hash(token()),packed(),packed(),now);
   db.prepare('INSERT INTO user_identities(device_id,display_name) VALUES(?,?)').run(principal,name);
   db.prepare('INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,?,?,?)').run(principal,name,name,name);
   db.prepare('INSERT INTO sessions200 VALUES(?,?,?,?,?,?,?)').run(sid,hash(raw),id,'Fixture',now,now,now+3600000);
   db.prepare('INSERT INTO session_meta218(session,active,rotation) VALUES(?,?,?)').run(sid,now,now);
   return {id,principal,cookie:'fp200_session='+raw};
  }
  const a=account('matrixowner230'),b=account('matrixother230');
  const req=async(p,url,body,ok=true,method='POST')=>{
   const r=await fetch(origin+'/api/'+url,{method,headers:{origin,cookie:p.cookie,'content-type':'application/json'},body:JSON.stringify(body)});
   const d=await r.json();if(ok){assert([200,201].includes(r.status),url+' '+r.status+' '+JSON.stringify(d));assert(d.ok);}else assert(r.status>=400,url+' '+JSON.stringify(d));return d;
  };
  const grp=(p,route,body,ok=true)=>req(p,'accounts200/groups230/'+route,{...body,principal:p.principal},ok);
  for(const p of [a,b]){const e=crypto.createECDH('prime256v1');e.generateKeys();await grp(p,'identity/register',{publicKey:e.getPublicKey().toString('base64url'),sealedPrivate:packed(128)});}
  async function room(mode){
   const d=await req(a,'rooms',{mode206:mode,deviceId:a.principal,displayName:'Owner',roomSecret:token(),recoverySalt:token(),recoveryVerifier:token(),recoverySecretIv:token(),recoverySecretCiphertext:token()});
   return {kind:mode,id:d.publicId};
  }
  async function group(){
   const {group:g}=await grp(a,'create',{title:'Matrix '+uuid().slice(0,8),type:'open',history:'hidden'});
   const prep=await grp(a,'crypto/prepare',{id:g.id,epoch:1});await grp(a,'crypto/publish',{id:g.id,epoch:1,envelopes:prep.recipients.map(r=>({...r,recipient:r.id,sealed:packed(48)}))});
   return {kind:'group',id:g.id,epoch:1};
  }
  const sources=[await room('direct'),await room('private'),await group()],targets=[await room('direct'),await room('private'),await group()];
  function sourceRef(s){return s.kind==='group'?{groupId:s.id,messageId:s.messageId,principal:a.principal}:{roomId:s.id,messageId:s.messageId,deviceId:a.principal};}
  function body(t,s){
   return t.kind==='group'?{id:t.id,epoch:t.epoch,clientId:uuid(),kind:'text',sealed:packed(),...(s?{forward:{...sourceRef(s),hidden:true}}:{})}:
    {deviceId:a.principal,clientMessageId:uuid(),messageType:'text',...envelope(),...(s?{forward:envelope(),forwardSource215:sourceRef(s)}:{})};
  }
  const send=(t,body,ok=true)=>t.kind==='group'?grp(a,'thread/send',body,ok):req(a,'rooms/'+t.id+'/forward214/send',body,ok);
  const find=(t,packet)=>t.kind==='group'?db.prepare('SELECT * FROM group_messages230 WHERE group_id=? AND client_id=?').get(t.id,packet.clientId):db.prepare('SELECT m.* FROM messages m JOIN rooms r ON r.id=m.room_id WHERE r.public_id=? AND m.client_message_id=?').get(t.id,packet.clientMessageId);
  for(const s of sources){const packet=body(s);await send(s,packet);s.messageId=find(s,packet).id;}
  // Legacy identities may differ within the same local profile. Only an
  // exact frozen, current recovery proof may bridge them; no account linking.
  if(!extra){
    async function legacyRoom(){
      const deviceId=uuid(),salt=token(),verifier=crypto.createHash('sha256').update(token()).digest('base64');
      const d=await req(a,'rooms',{mode206:'direct',deviceId,displayName:'Legacy',roomSecret:token(),recoverySalt:salt,recoveryVerifier:verifier,recoverySecretIv:token(),recoverySecretCiphertext:token()});
      const room=db.prepare('SELECT id FROM rooms WHERE public_id=?').get(d.publicId);
      db.prepare('INSERT INTO avatar_room_proofs213 SELECT room_id,id,device_id,?,? FROM participants WHERE room_id=? AND device_id=?').run(salt,verifier,room.id,deviceId);
      return {id:d.publicId,kind:'direct',deviceId,salt,verifier,internal:room.id};
    }
    const x=await legacyRoom(),y=await legacyRoom();
    const pairs=[x,y].map(({id,deviceId})=>({roomId:id,deviceId}));
    assert.equal((await req(a,'forward231/authority',{principal:a.principal,rooms:[null,null]},false)).code,'INVALID_DEVICE');
    const challenge=await req(a,'forward231/authority',{principal:a.principal,rooms:pairs});
    assert.equal(challenge.principal,a.principal);assert.equal(challenge.rooms[0].salt,x.salt);assert.equal(challenge.rooms[0].proof,undefined);
    const proof=(room,principal=a.principal)=>({roomId:room.id,deviceId:room.deviceId,proof:crypto.createHmac('sha256',room.verifier).update(JSON.stringify(['FPChat/forward231',principal,room.id,room.deviceId])).digest('hex')});
    const authority={principal:a.principal,proofs:[proof(x),proof(y)]};
    const original={...body(x),deviceId:x.deviceId};await send(x,original);x.messageId=find(x,original).id;
    const packet=(target,src,auth=authority)=>{
      const p=body(target,src);
      if(target.deviceId)p.deviceId=target.deviceId;
      if(src.deviceId)(target.kind==='group'?p.forward:p.forwardSource215).deviceId=src.deviceId;
      if(auth)p.forwardAuthority231=auth;
      return p;
    };
    for(const target of [y,...targets]){
      const bad=packet(target,x,null);await send(target,bad,false);assert.equal(find(target,bad),undefined);
      const tampered=packet(target,x,{...authority,proofs:[{...proof(x),proof:'0'.repeat(64)},proof(y)]});
      await send(target,tampered,false);assert.equal(find(target,tampered),undefined);
      const good=packet(target,x);await send(target,good);const row=find(target,good);assert(row);await send(target,good);assert.equal(find(target,good).id,row.id);
    }
    for(const src of sources){
      const good=packet(y,src);await send(y,good);assert(find(y,good));
    }
    const wrong=packet(y,x,{principal:b.principal,proofs:[proof(x,b.principal),proof(y,b.principal)]});
    await send(y,wrong,false);assert.equal(find(y,wrong),undefined);
    // A changed recovery key cannot replace the frozen evidence.
    db.prepare('UPDATE recovery SET recovery_verifier=? WHERE room_id=? AND device_id=?').run(token(),x.internal,x.deviceId);
    const changed=packet(y,x);await send(y,changed,false);assert.equal(find(y,changed),undefined);
    // No implicit claims or cross-profile linking.
    assert.equal(db.prepare('SELECT count(*) n FROM avatar_room_claims203 WHERE device IN (?,?)').get(x.deviceId,y.deviceId).n,0);
    assert.equal(db.prepare('SELECT count(*) n FROM account_guests200 WHERE principal IN (?,?)').get(x.deviceId,y.deviceId).n,0);
    console.log('PASS 231 frozen exact legacy recovery bridge, room/group targets, reverse directions, tamper, wrong principal, changed verifier, no account linking');
  }
  if(!extra){
  for(const s of sources)for(const t of targets){
   const packet=body(t,s);await send(t,packet);const row=find(t,packet);assert(row);
   await send(t,packet);assert.equal(find(t,packet).id,row.id);
   if(t.kind==='group'){assert.equal(row.sealed,packet.sealed);assert.equal(row.forwarded,'');}
   else{assert.equal(row.ciphertext,packet.ciphertext);assert.equal(row.forward_ciphertext214,packet.forward.ciphertext);}
   console.log('PASS 230 server forwarding',s.kind+' -> '+t.kind,'and duplicate client ID');
   const invalid=body(t,s);
   const ref=t.kind==='group'?invalid.forward:invalid.forwardSource215;ref.messageId=99999999;
   await send(t,invalid,false);assert.equal(find(t,invalid),undefined);
  }
  }
  // Structured and mixed media use the same nine directed edges. Each copy
  // is independently encrypted; completion identity and live session do not travel.
  const field=epoch=>{const [iv,ciphertext]=packed().split('.');return {epoch,token:uuid(),iv,ciphertext};};
  function structuredBody(t,type,s=null){
    const p=body(t,s),list=type==='checklist',live=type==='live_location';
    if(t.kind==='group'){
      p.kind=list?'checklist':'location';
      p.structured=list?{mode:'shared',items:[{id:uuid(),checked:!!s,...field(t.epoch)}]}:{type:live?'live_location':'location',...(live?{minutes:15}:{}),point:field(t.epoch)};
    }else{
      delete p.messageType;p.title=envelope();
      if(list)Object.assign(p,{mode:'shared',items:[{id:uuid(),checked:!!s,...envelope()}]});
      else Object.assign(p,{type,...(live?{minutes:15}:{}),point:envelope()});
    }
    return p;
  }
  const structuredSend=(t,type,p,ok=true)=>t.kind==='group'?send(t,p,ok):req(a,'rooms/'+t.id+'/'+(type==='checklist'?'checklists':'locations'),p,ok);
  if(!extra){
  for(const type of ['checklist','location','live_location']){
    for(const s of sources){
      const packet=structuredBody(s,type),original=await structuredSend(s,type,packet),src={...s,messageId:original.message.id};
      if(type==='checklist'){
        const itemId=original.checklist.items[0].id,operation={op:'toggle',itemId,checked:true};
        if(s.kind==='group')await grp(a,'checklist/update',{id:s.id,messageId:src.messageId,revision:0,operation});
        else await req(a,'rooms/'+s.id+'/messages/'+src.messageId+'/checklist',{deviceId:a.principal,revision:0,operation},true,'PATCH');
      }
      for(const t of targets){
        const copyType=type==='live_location'?'location':type,p=structuredBody(t,copyType,src),copy=await structuredSend(t,copyType,p);
        const duplicate=await structuredSend(t,copyType,p);assert.equal(copy.message.id,duplicate.message.id);
        if(type==='checklist'){assert.equal(copy.checklist.mode,'shared');assert.equal(copy.checklist.items[0].checked,true);assert.equal(copy.checklist.items[0].completedBy,null);assert.notEqual(copy.checklist.items[0].id,original.checklist.items[0].id);}
        else {assert.equal(copy.location.type,'location');assert.equal(copy.location.expiresAt,null);assert.equal(copy.location.status,'static');}
        if(type==='live_location'){const invalid=structuredBody(t,'live_location',src);await structuredSend(t,'live_location',invalid,false);assert.equal(find(t,invalid),undefined);}
        const invalid=structuredBody(t,copyType,{...src,messageId:99999999});await structuredSend(t,copyType,invalid,false);
        console.log('PASS 230 structured',type,s.kind+' -> '+t.kind,'duplicate and denied source');
      }
    }
  }
  for(const s of sources){
    const packet=structuredBody(s,'checklist'),original=await structuredSend(s,'checklist',packet),messageId=original.message.id;
    const operation={op:'remove',itemId:original.checklist.items[0].id};
    if(s.kind==='group')await grp(a,'checklist/update',{id:s.id,messageId,revision:0,operation});
    else await req(a,'rooms/'+s.id+'/messages/'+messageId+'/checklist',{deviceId:a.principal,revision:0,operation},true,'PATCH');
    for(const t of targets){
      const copy=structuredBody(t,'checklist',{...s,messageId});
      (t.kind==='group'?copy.structured:copy).items=[];
      assert.equal((await structuredSend(t,'checklist',copy)).checklist.items.length,0);
      const invalid=structuredBody(t,'checklist');(t.kind==='group'?invalid.structured:invalid).items=[];
      await structuredSend(t,'checklist',invalid,false);
    }
  }
  console.log('PASS 230 empty forwarded checklist allowed on all nine paths; empty new list remains invalid');
  }
  const groupMediaKind=k=>k==='video'?'photo_video':k;
  const roomMediaKind=k=>k==='video'?'video':k==='photo_video'||k==='gif_sticker'?'image':k==='voice'?'audio':'file';
  async function uploadRoom(t,k,i,actor=a){
    const mediaKind=roomMediaKind(k),mimeType=k==='gif_sticker'?'image/gif':mediaKind==='image'?'image/png':mediaKind==='video'?'video/mp4':mediaKind==='audio'?'audio/webm':'application/octet-stream',size=80;
    const fd=new FormData(),name=envelope(),meta=envelope();
    const fields={deviceId:actor.principal,uploadId:uuid().replaceAll('-',''),mediaKind,mimeType,sizeBytes:size,encryptedSizeBytes:size+28,fileOrder:i,originalNameIv:name.iv,originalNameCiphertext:name.ciphertext,width:46,height:32,durationSeconds:3,metaIv:meta.iv,metaCiphertext:meta.ciphertext};
    for(const [key,value] of Object.entries(fields))fd.append(key,String(value));
    fd.append('encryptedFile',new Blob([crypto.randomBytes(size+28)],{type:'application/octet-stream'}),'fixture.bin');
    const r=await fetch(origin+'/api/rooms/'+t.id+(mediaKind==='audio'?'/voice/upload':'/media/upload'),{method:'POST',headers:{origin,cookie:actor.cookie},body:fd});
    const result=await r.json();assert.equal(r.status,200,JSON.stringify(result));return result.media.id;
  }
  async function mediaBody(t,kinds,s=null){
    const p=body(t,s);
    if(t.kind==='group'){
      p.kind=new Set(kinds.map(groupMediaKind)).size===1?groupMediaKind(kinds[0]):'mixed';
      p.attachments=[];for(const k of kinds)p.attachments.push((await grp(a,'attachment/upload',{id:t.id,epoch:t.epoch,clientId:p.clientId,kind:groupMediaKind(k),sealed:packed(96)})).attachmentId);
    }else{
      p.messageType='media';p.mediaIds=[];for(const [i,k] of kinds.entries())p.mediaIds.push(await uploadRoom(t,k,i));
    }
    return p;
  }
  for(const kinds of (extra?[['video'],['gif_sticker'],['photo_video','video']]:[['photo_video'],['files'],['voice'],['photo_video','files','voice']])){
    for(const s of sources){
      // A regular group send uses one category. A mixed group message is
      // created by forwarding the real mixed room source, not a bypass.
      let original;
      if(s.kind==='group'&&new Set(kinds.map(groupMediaKind)).size>1){
        const roomSource=sources[0],pkt=await mediaBody(roomSource,kinds);await send(roomSource,pkt);
        original=await mediaBody(s,kinds,{...roomSource,messageId:find(roomSource,pkt).id});await send(s,original);
      }else{original=await mediaBody(s,kinds);await send(s,original);}
      const src={...s,messageId:find(s,original).id};
      for(const t of targets){
        const p=await mediaBody(t,kinds,src);await send(t,p);const row=find(t,p);assert(row);
        await send(t,p);assert.equal(find(t,p).id,row.id);
        const categoryTable=t.kind==='group'?'group_attachments230':'media';
        const categories=db.prepare('SELECT * FROM '+categoryTable+' WHERE message_id=?').all(row.id);
        assert.equal(categories.length,kinds.length);
        assert.deepEqual(categories.map(x=>t.kind==='group'?x.kind:x.media_kind).sort(),kinds.map(k=>t.kind==='group'?groupMediaKind(k):roomMediaKind(k)).sort());
        const wrong=await mediaBody(t,[kinds[0]==='files'?'voice':'files'],src);
        const denied=await send(t,wrong,false);assert.match(denied.code||'',/TYPE/);assert.equal(find(t,wrong),undefined);
        // Wrong-type attempts did not attach files; release fixture uploads.
        if(t.kind==='group')for(const attachmentId of wrong.attachments)await grp(a,'attachment/cancel',{id:t.id,attachmentId});
        console.log('PASS 230 media',kinds.join('+'),s.kind+' -> '+t.kind,'duplicate, category and count');
      }
    }
  }
  if(extra)return; // A fresh fixture keeps the real principal rate limit in force.
  // An unrelated group's ID is never enough to acquire access.
  const foreign=await grp(b,'create',{title:'Foreign',type:'open',history:'hidden'});
  const invalid=body(targets[0],sources[2]);invalid.forwardSource215.groupId=foreign.group.id;
  await send(targets[0],invalid,false);assert.equal(find(targets[0],invalid),undefined);
  console.log('PASS 230 invalid source rejected on all nine paths; foreign group access denied');
  // Create original messages from a different authorised author, then revoke
  // forwarding before trying to commit them. Test both destination transports.
  const sourceGroup=sources[2],joined=await grp(b,'join',{id:sourceGroup.id});
  const epoch=joined.group.membershipRevision,prep=await grp(a,'crypto/prepare',{id:sourceGroup.id,epoch});
  await grp(a,'crypto/publish',{id:sourceGroup.id,epoch,envelopes:prep.recipients.map(r=>({...r,recipient:r.id,sealed:packed(48)}))});
  const groupMessage=(await grp(b,'thread/send',{id:sourceGroup.id,epoch,kind:'text',clientId:uuid(),sealed:packed()})).message;
  const sourceRoom=sources[1];
  // Fixture adds the second participant through the database, equivalent to
  // an accepted private invite; all message commits use real HTTP routes.
  db.prepare("INSERT INTO participants(room_id,display_name,device_id) SELECT id,'Other',? FROM rooms WHERE public_id=?").run(b.principal,sourceRoom.id);
  const roomPacket={deviceId:b.principal,clientMessageId:uuid(),messageType:'text',...envelope()};
  await req(b,'rooms/'+sourceRoom.id+'/forward214/send',roomPacket);
  const roomMessage=find(sourceRoom,roomPacket);
  const protectedSources=[];
  for(const s of [{...sourceGroup,epoch},sourceRoom]){
    for(const type of ['checklist','location','live_location']){
      const p=structuredBody(s,type);
      const result=s.kind==='group'?await grp(b,'thread/send',p):await req(b,'rooms/'+s.id+'/'+(type==='checklist'?'checklists':'locations'),{...p,deviceId:b.principal});
      protectedSources.push({source:{...s,messageId:result.message.id},type});
    }
    for(const kind of ['photo_video','files','voice']){
      const p=body(s);
      if(s.kind==='group'){
        p.kind=kind;p.attachments=[(await grp(b,'attachment/upload',{id:s.id,epoch,clientId:p.clientId,kind,sealed:packed(96)})).attachmentId];
        await grp(b,'thread/send',p);
      }else{
        p.deviceId=b.principal;p.messageType='media';p.mediaIds=[await uploadRoom(s,kind,0,b)];await req(b,'rooms/'+s.id+'/forward214/send',p);
      }
      protectedSources.push({source:{...s,messageId:find(s,p).id},kinds:[kind]});
    }
  }
  const relays=[];
  for(const original of [{...sourceRoom,messageId:roomMessage.id},{...sourceGroup,messageId:groupMessage.id}]){
    for(const target of targets){const packet=body(target,original);await send(target,packet);relays.push({...target,messageId:find(target,packet).id});}
  }
  const response=await fetch(origin+'/api/profile/messages215',{method:'PATCH',headers:{origin,cookie:b.cookie,'content-type':'application/json'},body:JSON.stringify({deviceId:b.principal,blockForwarding:true})});
  assert.equal(response.status,200);
  for(const source of [{...sourceGroup,messageId:groupMessage.id},{...sourceRoom,messageId:roomMessage.id}])for(const target of targets){
    const packet=body(target,source);const denied=await send(target,packet,false);
    assert.match(denied.code||'',/FORWARD_FORBIDDEN/);assert.equal(find(target,packet),undefined);
  }
  console.log('PASS 230 author revocation enforced by both destination transports');
  const groupAllowed=await grp(a,'thread/forward-allowed',{id:sourceGroup.id,ids:[groupMessage.id,sourceGroup.messageId,99999999]});
  assert.deepEqual(groupAllowed.allowed,[sourceGroup.messageId]);
  console.log('PASS 230 group batch source eligibility excludes blocked and unavailable IDs');

  for(const source of relays)for(const target of targets){
    const packet=body(target,source);const denied=await send(target,packet,false);
    assert.match(denied.code||'',/FORWARD_FORBIDDEN/);assert.equal(find(target,packet),undefined);
  }
  console.log('PASS 230 original author revocation retained through both relay transports (18 paths)');
  for(const {source,type,kinds} of protectedSources)for(const target of targets){
    const packet=type?structuredBody(target,type==='live_location'?'location':type,source):await mediaBody(target,kinds,source);
    const denied=type?await structuredSend(target,type==='live_location'?'location':type,packet,false):await send(target,packet,false);
    assert.match(denied.code||'',/FORWARD_FORBIDDEN/);assert.equal(find(target,packet),undefined);
    if(kinds&&target.kind==='group')for(const attachmentId of packet.attachments)await grp(a,'attachment/cancel',{id:target.id,attachmentId});
  }
  console.log('PASS 230 author revocation enforced for checklist, static/live locations, photo, file and voice (36 paths)');


 }finally{db?.close();if(server.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r));}fs.rmSync(temp,{recursive:true,force:true});}
})().then(()=>{
 if(!extra){
   const r=spawnSync(process.execPath,[__filename],{env:{...process.env,FPCHAT_FORWARD_EXTRA:'1'},stdio:'inherit'});
   if(r.error)throw r.error;if(r.status!==0)throw Error('Additional media matrix failed: '+r.status);
 }
}).catch(e=>{console.error(e);process.exitCode=1;});
