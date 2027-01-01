'use strict';
// Full server transport matrix, independent of Playwright. Ciphertexts are
// opaque fixtures: this verifies admission, source binding and idempotence,
// not browser-side encryption or the user interface.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process'),DB=require('better-sqlite3');
const uuid=()=>crypto.randomUUID(),token=()=>crypto.randomBytes(32).toString('base64url'),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const packed=(n=64)=>crypto.randomBytes(12).toString('base64url')+'.'+crypto.randomBytes(n).toString('base64url');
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
  const req=async(p,url,body,ok=true)=>{
   const r=await fetch(origin+'/api/'+url,{method:'POST',headers:{origin,cookie:p.cookie,'content-type':'application/json'},body:JSON.stringify(body)});
   const d=await r.json();if(ok){assert.equal(r.status,200,url+' '+JSON.stringify(d));assert(d.ok);}else assert(r.status>=400,url+' '+JSON.stringify(d));return d;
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
  const response=await fetch(origin+'/api/profile/messages215',{method:'PATCH',headers:{origin,cookie:b.cookie,'content-type':'application/json'},body:JSON.stringify({deviceId:b.principal,blockForwarding:true})});
  assert.equal(response.status,200);
  for(const source of [{...sourceGroup,messageId:groupMessage.id},{...sourceRoom,messageId:roomMessage.id}])for(const target of targets){
    const packet=body(target,source);const denied=await send(target,packet,false);
    assert.match(denied.code||'',/FORWARD_FORBIDDEN/);assert.equal(find(target,packet),undefined);
  }
  console.log('PASS 230 author revocation enforced by both destination transports');
 }finally{db?.close();if(server.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r));}fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
