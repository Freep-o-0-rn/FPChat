'use strict';
// The application can submit a fixed set of facts and ask about one event.
// Neither the UI nor the staff API has a read/export endpoint.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const actions=new Set(['register','login','claim','logout','revoke','revoke-others','devices218/rename','devices218/policy','reset','password','password/start','password/confirm',
  'authorize','passkey/verify','passkey/remove','passkey/rename','vault','roles/write','roles/read','audit/check',
  'sync','moderation/block','moderation/revoke','announcement','support/read','expire',
  'security204/prepare-pin','security204/config','security204/unlock','pair/reject','accounts204/park','accounts204/resume']);
const code='AUDIT_INTEGRITY';
function assert(ok){if(!ok)throw Object.assign(Error(code),{code,status:409});}
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function installAudit(db){
  const keyFile=process.env.FPCHAT_AUDIT_KEY_FILE||path.join(os.homedir(),'.fpchat','audit200.key');
  const logFile=db.memory?':memory:':db.name+'.events200';
  db.exec('CREATE TABLE IF NOT EXISTS audit_head200(id INTEGER PRIMARY KEY CHECK(id=1),seq INTEGER NOT NULL,tag TEXT NOT NULL)');
  const head=db.prepare('SELECT * FROM audit_head200 WHERE id=1');
  const existing=head.get();
  if(existing&&!db.memory)assert(fs.existsSync(logFile));
  let key;
  if(db.memory)key=crypto.randomBytes(32);
  else{
    if(!fs.existsSync(keyFile)){
      assert(!existing&&!fs.existsSync(logFile));
      fs.mkdirSync(path.dirname(keyFile),{recursive:true,mode:0o700});
      try{fs.writeFileSync(keyFile,crypto.randomBytes(32),{flag:'wx',mode:0o600});}
      catch(e){if(e.code!=='EEXIST')throw e;}
    }
    key=fs.readFileSync(keyFile);assert(key.length===32);
  }
  db.prepare('ATTACH DATABASE ? AS fp_events').run(logFile);
  db.exec('CREATE TABLE IF NOT EXISTS fp_events.entries(seq INTEGER PRIMARY KEY,packet BLOB NOT NULL)');
  const last=db.prepare('SELECT * FROM fp_events.entries ORDER BY seq DESC LIMIT 1');
  const write=db.prepare('INSERT INTO fp_events.entries VALUES(?,?)');
  const update=db.prepare('UPDATE audit_head200 SET seq=?,tag=? WHERE id=1');
  const first=crypto.createHmac('sha256',key).update('FPChat/audit200').digest('hex');
  if(!existing){
    assert(!last.get());
    db.prepare('INSERT INTO audit_head200 VALUES(1,0,?)').run(first);
  }
  function tail(){
    const h=head.get(),end=last.get();
    assert(h&&h.seq===(end?.seq||0)&&h.tag===(end?digest(end.packet):first));
    return h;
  }
  const aad=(seq,prev)=>Buffer.from('fpchat/events/200/'+seq+'/'+prev);
  const append=db.transaction((action,actor,target,ok=true,ref=null)=>{
    assert(actions.has(action));
    const h=tail(),seq=h.seq+1,nonce=crypto.randomBytes(12);
    const cipher=crypto.createCipheriv('aes-256-gcm',key,nonce);
    cipher.setAAD(aad(seq,h.tag));
    const data=JSON.stringify({time:Date.now(),actor,target,action,ok,ref});
    const packet=Buffer.concat([nonce,cipher.update(data,'utf8'),cipher.final(),cipher.getAuthTag()]);
    write.run(seq,packet);update.run(seq,digest(packet));
  });
  function scan(target,action,since){
    const h=tail();
    let previous=first,count=0,found=false,known=false;
    try{
      for(const {seq,packet} of db.prepare('SELECT * FROM fp_events.entries ORDER BY seq').iterate()){
        assert(++count===seq);
        const cipher=crypto.createDecipheriv('aes-256-gcm',key,packet.subarray(0,12));
        cipher.setAAD(aad(seq,previous));cipher.setAuthTag(packet.subarray(-16));
        const row=JSON.parse(Buffer.concat([cipher.update(packet.subarray(12,-16)),cipher.final()]).toString());
        previous=digest(packet);
        if(target&&row.target===target&&row.time>=since){
          known=true;
          if(row.action===action&&row.ok)found=true;
        }
      }
      assert(count===h.seq&&previous===h.tag);
    }catch{assert(false);}
    return found?'confirmed':known?'not_confirmed':'insufficient';
  }
  const verify=db.transaction((actor,target,action,ticket,since)=>{
    const result=scan(target,action,since);
    append('audit/check',actor,target,true,{ticket,action,since});
    return result;
  });
  db.transaction(()=>scan(null,null,0))();
  // Domain-separated server secret: a database copy alone cannot enumerate a four-digit PIN.
  const pinKey=crypto.createHmac('sha256',key).update('FPChat/PIN/204').digest();
  return {log:(...args)=>append.immediate(...args),check:(...args)=>verify.immediate(...args),
    pinVerifier:(session,salt,pin)=>crypto.createHmac('sha256',pinKey).update(JSON.stringify([session,salt,pin])).digest('hex')};
}
module.exports={installAudit};
