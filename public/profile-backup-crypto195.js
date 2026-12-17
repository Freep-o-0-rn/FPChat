(function(root,factory){
  const C=typeof module==='object'&&module.exports?require('./domain-migration-contract195'):root.FPDomainMigrationContract195;
  const api=factory(root.crypto||require('node:crypto').webcrypto,C);
  if(typeof module==='object'&&module.exports)module.exports=api;else root.FPProfileBackupCrypto195=api;
})(globalThis,function(crypto,C){
  'use strict';
  const FORMAT='FPChatProfile',VERSION=1,ITERATIONS=600000,MAX_FILE=800*1024;
  const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  const fail=code=>{throw Error(code);};
  const b64=bytes=>{let out='';const data=new Uint8Array(bytes);for(let i=0;i<data.length;i+=8192)out+=String.fromCharCode(...data.subarray(i,i+8192));return btoa(out);};
  function unb64(value,max){
    if(typeof value!=='string'||value.length>Math.ceil(max/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))fail('INVALID_BACKUP');
    const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));if(bytes.length>max||b64(bytes)!==value)fail('INVALID_BACKUP');return bytes;
  }
  const aad=()=>enc.encode(JSON.stringify([FORMAT,VERSION,C.SCHEMA,ITERATIONS,'PBKDF2-SHA256','AES-256-GCM']));
  async function key(password,salt){
    if(typeof password!=='string'||password.length>1024||password.length<12)fail('PASSWORD_LENGTH');
    const bytes=enc.encode(password);
    try{
      const material=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);
      return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    }finally{bytes.fill(0);}
  }
  async function seal(bundle,password){
    C.validate(bundle);
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const secret=await key(password,salt),data=enc.encode(JSON.stringify(bundle));
    try{
      const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(),tagLength:128},secret,data);
      return JSON.stringify({format:FORMAT,version:VERSION,schema:C.SCHEMA,iterations:ITERATIONS,salt:b64(salt),iv:b64(iv),ciphertext:b64(cipher)});
    }finally{data.fill(0);}
  }
  async function open(text,password){
    if(typeof text!=='string'||enc.encode(text).length>MAX_FILE)fail('INVALID_BACKUP');
    let packet;try{packet=JSON.parse(text);}catch{fail('INVALID_BACKUP');}
    if(!packet||packet.format!==FORMAT||packet.version!==VERSION||packet.schema!==C.SCHEMA||packet.iterations!==ITERATIONS||
      Object.keys(packet).sort().join(',')!=='ciphertext,format,iterations,iv,salt,schema,version')fail('INVALID_BACKUP');
    const salt=unb64(packet.salt,16),iv=unb64(packet.iv,12),cipher=unb64(packet.ciphertext,C.MAX_BYTES+16);
    if(salt.length!==16||iv.length!==12||cipher.length<17)fail('INVALID_BACKUP');
    const secret=await key(password,salt);
    let plain;try{
      plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(),tagLength:128},secret,cipher));
      const bundle=JSON.parse(dec.decode(plain));C.validate(bundle);return bundle;
    }catch{fail('BACKUP_DECRYPT_FAILED');}finally{plain?.fill(0);}
  }
  return Object.freeze({MAX_FILE,seal,open});
});
