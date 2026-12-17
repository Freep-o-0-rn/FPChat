/* Build 195: one-use recipient key and authenticated, versioned envelope.
 * No room keys, recovery codes or plaintext state leave the browser. */
(function(root,factory){
  const contract = typeof module === 'object' && module.exports ? require('./domain-migration-contract195.js') : root.FPDomainMigrationContract195;
  const api = factory(root.crypto || (typeof require === 'function' && require('node:crypto').webcrypto),contract);
  if (typeof module === 'object' && module.exports) module.exports=api;
  else root.FPDomainMigrationCrypto195=api;
})(typeof globalThis === 'object' ? globalThis : this,function(crypto,C){
  'use strict';
  const ALGORITHM='RSA-OAEP-256+A256GCM';
  const B64=/^[A-Za-z0-9_-]+$/;
  const MAX_CIPHER=Math.ceil((C.MAX_BYTES+16)*4/3);
  const enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
  const fail=code=>{throw new Error(code);};
  const encode=bytes=>{
    const input=new Uint8Array(bytes);let str='';
    for(let i=0;i<input.length;i+=8192)str+=String.fromCharCode(...input.subarray(i,i+8192));
    return btoa(str).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  };
  function decode(value,max){
    if(typeof value!=='string'||!B64.test(value)||value.length>max||value.length%4===1)fail('INVALID_BASE64');
    const result=Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));
    if(encode(result)!==value)fail('INVALID_BASE64');
    return result;
  }
  function publicKey(jwk){
    if(!jwk||jwk.kty!=='RSA'||jwk.e!=='AQAB'||typeof jwk.n!=='string')fail('INVALID_DESTINATION_KEY');
    const modulus=decode(jwk.n,342);
    if(modulus.length!==256 || modulus[0]<128 || !(modulus[255]&1) ||
      Object.keys(jwk).some(k=>!['kty','n','e','alg','ext','key_ops'].includes(k)))fail('INVALID_DESTINATION_KEY');
    if(jwk.alg!==undefined&&jwk.alg!=='RSA-OAEP-256')fail('INVALID_DESTINATION_KEY');
    return {kty:'RSA',n:jwk.n,e:jwk.e,alg:'RSA-OAEP-256',ext:true,key_ops:['encrypt']};
  }
  function aad(binding){
    if(!binding||typeof binding.flow!=='string'||!B64.test(binding.flow)||binding.flow.length<22||
      typeof binding.campaign!=='string'||!binding.campaign||typeof binding.from!=='string'||typeof binding.to!=='string')fail('INVALID_BINDING');
    return enc.encode(JSON.stringify([C.SCHEMA,ALGORITHM,binding.campaign,binding.flow,binding.from,binding.to]));
  }
  function validateEnvelope(envelope){
    if(!envelope||Object.keys(envelope).sort().join(',')!=='alg,ciphertext,iv,key,schema'||
      envelope.schema!==C.SCHEMA||envelope.alg!==ALGORITHM||
      decode(envelope.iv,16).length!==12||decode(envelope.key,342).length!==256||
      decode(envelope.ciphertext,MAX_CIPHER).length<17)fail('INVALID_ENVELOPE');
    return envelope;
  }
  async function createRecipient(){
    const pair=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['encrypt','decrypt']);
    return {privateKey:pair.privateKey,publicKey:publicKey(await crypto.subtle.exportKey('jwk',pair.publicKey))};
  }
  async function seal(bundle,jwk,binding){
    C.validate(bundle);
    const payload=enc.encode(JSON.stringify(bundle));
    if(payload.byteLength>C.MAX_BYTES)fail('BUNDLE_TOO_LARGE');
    const recipient=await crypto.subtle.importKey('jwk',publicKey(jwk),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
    const material=crypto.getRandomValues(new Uint8Array(32));
    try{
      const key=await crypto.subtle.importKey('raw',material,{name:'AES-GCM'},false,['encrypt']);
      const iv=crypto.getRandomValues(new Uint8Array(12)), additionalData=aad(binding);
      const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData,tagLength:128},key,payload);
      const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP',label:additionalData},recipient,material);
      return validateEnvelope({schema:C.SCHEMA,alg:ALGORITHM,iv:encode(iv),key:encode(wrapped),ciphertext:encode(ciphertext)});
    }finally{material.fill(0);payload.fill(0);}
  }
  async function open(envelope,privateKey,binding){
    validateEnvelope(envelope);
    const additionalData=aad(binding);
    const raw=new Uint8Array(await crypto.subtle.decrypt({name:'RSA-OAEP',label:additionalData},privateKey,decode(envelope.key,342)));
    try{
      if(raw.length!==32)fail('INVALID_WRAPPED_KEY');
      const key=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt']);
      const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(envelope.iv,16),additionalData,tagLength:128},key,decode(envelope.ciphertext,MAX_CIPHER)));
      try{const bundle=JSON.parse(dec.decode(plain));C.validate(bundle);return bundle;}finally{plain.fill(0);}
    }finally{raw.fill(0);}
  }
  return Object.freeze({ALGORITHM,MAX_CIPHER,publicKey,validateEnvelope,createRecipient,seal,open});
});
