/* Group encryption uses Web Crypto only. The account's existing encrypted
 * vault key protects the group identity across devices. Epoch keys never go
 * to the server in the clear. No changes to legacy room key storage. */
(()=>{
  'use strict';
  const C=()=>window.FPAccount200,sub=()=>crypto.subtle,enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  function b64(value){const bytes=new Uint8Array(value);let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');}
  const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  const actor=()=>({principal:localStorage.getItem('fpchat:device-id'),account:localStorage.getItem('fpchat:account200')||null});
  const owner=a=>a.account+'|'+a.principal;
  let scope=null,identityPromise=null,epochCache=new Map(),inFlight=new Map(),generation=0;
  function purge(){scope=null;identityPromise=null;epochCache.clear();inFlight.clear();generation++;}
  function context(){
    const a=actor(),id=owner(a);
    if(!a.principal)throw Error('GROUP_AUTH_REQUIRED');
    if(scope!==id){purge();scope=id;}
    return {a,id,generation};
  }
  function guard(c){if(c.generation!==generation||c.id!==owner(actor()))throw Error('GROUP_ACCOUNT_CHANGED');}
  async function call(route,body={},c=context(),signal=null,onProgress=null){
    guard(c);
    const res=await C().api('groups230/'+route,{...body,principal:c.a.principal},signal,onProgress);
    guard(c);return res;
  }
  async function uploadAttachment(body,c=context(),signal=null,onProgress=null){
    const P=window.FPMediaPolicy230,{sealed,...metadata}=body;
    if(sealed.length<=P.packedBytes(P.legacyBytes))return call('attachment/upload',body,c,signal,onProgress);
    const {attachmentId}=await call('attachment/start',{...metadata,size:sealed.length},c,signal);
    try{
      for(let offset=0;offset<sealed.length;){
        guard(c);if(signal?.aborted)throw new DOMException('Aborted','AbortError');
        const data=sealed.slice(offset,offset+P.chunkBytes);
        const result=await call('attachment/chunk',{id:body.id,attachmentId,offset,data},c,signal,(loaded,wire)=>{if(wire)onProgress?.(offset+Math.min(1,loaded/wire)*data.length,sealed.length);});
        if(result.offset!==offset+data.length||result.complete!==(result.offset===sealed.length))throw Error('GROUP_ATTACHMENT');
        offset=result.offset;onProgress?.(offset,sealed.length);
      }
      return {attachmentId};
    }catch(error){try{await call('attachment/cancel',{id:body.id,attachmentId},c);}catch{}throw error;}
  }
  async function downloadAttachment(id,attachment,c=context(),signal=null,thumbnail=false){
    const diagnostic=window.FPRuntime169?.loading,trace=diagnostic?.begin('group-media',{endpoint:thumbnail?'thumb':'blob'});
    try{
      const sealed=await window.FPNetwork171.withMediaSlot({signal,thumbnail,trace},async()=>{
        guard(c);diagnostic?.step(trace,'network-start');
        const result=await downloadAttachmentChunks(id,attachment,c,signal,thumbnail);
        diagnostic?.step(trace,'body-ready',result.length);return result;
      });
      diagnostic?.finish(trace);return sealed;
    }catch(e){diagnostic?.fail(trace,'fetch',e);throw e;}
  }
  async function downloadAttachmentChunks(id,attachment,c,signal,thumbnail){
    const P=window.FPMediaPolicy230,{id:attachmentId,size}=attachment;
    if(thumbnail||!size||size<=P.packedBytes(P.legacyBytes))return (await call('attachment/get',{id,attachmentId,...(thumbnail?{thumbnail:true}:{})},c,signal)).sealed;
    const parts=[];
    for(let offset=0;offset<size;){
      guard(c);if(signal?.aborted)throw new DOMException('Aborted','AbortError');
      const result=await call('attachment/get',{id,attachmentId,offset},c,signal);
      if(result.size!==size||typeof result.data!=='string'||result.data.length!==Math.min(P.chunkBytes,size-offset)||result.offset!==offset+result.data.length)throw Error('GROUP_ATTACHMENT');
      parts.push(result.data);offset=result.offset;
    }
    return parts.join('');
  }
  async function localGuestKey(c){
    const db=await new Promise((yes,no)=>{const r=indexedDB.open('fpchat-groups230-device',1);r.onupgradeneeded=()=>r.result.createObjectStore('keys');r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error);});
    try{
      const key=await sub().generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      guard(c);
      return await new Promise((yes,no)=>{
        const tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys'),req=store.get(c.id);
        let out;req.onsuccess=()=>{out=req.result||key;if(!req.result)store.add(key,c.id);};
        tx.oncomplete=()=>yes(out);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);
      });
    }finally{db.close();}
  }
  async function wrappingKey(c){
    if(!c.a.account)return localGuestKey(c);
    const d=await C().device();guard(c);
    if(d.account!==c.a.account||d.principal!==c.a.principal)throw Error('GROUP_ACCOUNT_CHANGED');
    return d.raw;
  }
  async function identity(c=context()){
    guard(c);if(identityPromise)return identityPromise;
    const task=(async()=>{
      const wrapping=await wrappingKey(c),label='FPChat/group-identity/230/'+c.a.principal;
      let {identity:stored}=await call('identity/get',{},c);
      if(!stored){
        const pair=await sub().generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
        const publicKey=b64(await sub().exportKey('raw',pair.publicKey));
        const sealedPrivate=await C().seal(wrapping,label,await sub().exportKey('jwk',pair.privateKey));
        ({identity:stored}=await call('identity/register',{publicKey,sealedPrivate},c));
      }
      const jwk=await C().open(wrapping,label,stored.sealedPrivate);
      const publicJwk=await sub().importKey('jwk',{kty:'EC',crv:'P-256',x:jwk.x,y:jwk.y,ext:true},{name:'ECDH',namedCurve:'P-256'},true,[]);
      if(b64(await sub().exportKey('raw',publicJwk))!==stored.publicKey)throw Error('GROUP_IDENTITY_MISMATCH');
      const privateKey=await sub().importKey('jwk',jwk,{name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
      guard(c);return {privateKey,publicKey:stored.publicKey};
    })();
    identityPromise=task;task.catch(()=>{if(identityPromise===task)identityPromise=null;});
    return task;
  }
  // Rewrap the *same* private identity before account registration. No epoch
  // key or plaintext private key leaves the browser; the server commits the
  // new wrapping and registration together, or neither.
  async function prepareAccountUpgrade(raw){
    const c=context();if(c.a.account)throw Error('GROUP_ACCOUNT_CHANGED');
    const caps=await call('capabilities',{},c);if(!caps.enabled)return undefined;
    const {identity:stored}=await call('identity/get',{},c);
    const {groups}=await call('list',{},c);
    let wrapping=null,rewrap;
    const getWrapping=async()=>wrapping??(wrapping=await localGuestKey(c));
    if(stored){
      const label='FPChat/group-identity/230/'+c.a.principal;
      const jwk=await C().open(await getWrapping(),label,stored.sealedPrivate);
      const pub=await sub().importKey('jwk',{kty:'EC',crv:'P-256',x:jwk.x,y:jwk.y,ext:true},{name:'ECDH',namedCurve:'P-256'},true,[]);
      if(b64(await sub().exportKey('raw',pub))!==stored.publicKey)throw Error('GROUP_IDENTITY_MISMATCH');
      rewrap={publicKey:stored.publicKey,previous:stored.sealedPrivate,sealedPrivate:await C().seal(raw,label,jwk)};
    }
    const drafts=[];
    for(const g of groups){
      const previous=g.draft230||null;
      // Preserve a newer durable local draft as well as a server draft. Never
      // migrate records belonging to another principal or inaccessible group.
      let local=null;try{const value=JSON.parse(localStorage.getItem('fpchat:group-draft230:|'+c.a.principal+':'+g.id)||'null');
        if(value&&Number.isSafeInteger(value.revision)&&value.revision>0&&typeof value.writer==='string')local=value;
      }catch{}
      const newer=local&&(!previous||local.revision>previous.revision||local.revision===previous.revision&&local.writer>previous.writer);
      const selected=newer?local:previous;if(!selected)continue;
      const {group}=await call('info',{id:g.id},c),label='FPChat/group-draft/230/'+c.a.principal+'/'+g.id;
      const sealed=selected.sealed?await C().seal(raw,label,await C().open(await getWrapping(),label,selected.sealed)):null;
      drafts.push({id:g.id,floor:group.me.historyFloor,previous,revision:selected.revision,writer:selected.writer,sealed});
    }
    guard(c);return rewrap||drafts.length?{identity:rewrap,drafts}:undefined;
  }

  async function aes(raw){return sub().importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);}
  const keyId=(group,epoch)=>group+':'+epoch;
  async function sealWith(key,context,plain){
    const iv=random(12),encrypted=await sub().encrypt({name:'AES-GCM',iv,additionalData:enc.encode(context)},key,plain);
    return b64(iv)+'.'+b64(encrypted);
  }
  async function openWith(key,context,packed){
    const [iv,data]=packed.split('.');
    return new Uint8Array(await sub().decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:enc.encode(context)},key,bytes(data)));
  }
  function envelopeLabel(group,epoch,sender,recipient){return 'FPChat/group-key/230/'+group+'/'+epoch+'/'+sender+'/'+recipient;}
  async function sharedKey(privateKey,publicKey,label){
    const pub=await sub().importKey('raw',bytes(publicKey),{name:'ECDH',namedCurve:'P-256'},false,[]);
    const raw=await sub().deriveBits({name:'ECDH',public:pub},privateKey,256);
    const hkdf=await sub().importKey('raw',raw,'HKDF',false,['deriveKey']);
    return sub().deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('FPChat/group-envelope/230'),info:enc.encode(label)},hkdf,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function acceptEnvelope(group,row,c){
    const id=await identity(c),label=envelopeLabel(group,row.epoch,row.sender,row.recipient);
    const raw=await openWith(await sharedKey(id.privateKey,row.senderKey,label),label,row.sealed);
    if(raw.length!==32)throw Error('GROUP_KEY_INVALID');
    guard(c);
    const cacheKey=keyId(group,row.epoch),old=epochCache.get(cacheKey);
    if(old&&b64(raw)!==b64(old.raw))throw Error('GROUP_EPOCH_KEY_MISMATCH');
    const item={raw,key:await aes(raw)};guard(c);epochCache.set(cacheKey,item);return item;
  }
  async function fetchKeys(group,epochs,c=context()){
    guard(c);await identity(c);
    const needed=[...new Set(epochs)].filter(n=>!epochCache.has(keyId(group,n)));
    if(!needed.length)return [];
    const {keys,missing}=await call('crypto/keys',{id:group,epochs:needed},c);
    for(const row of keys)await acceptEnvelope(group,row,c);
    return missing;
  }
  async function prepareEpoch(group,epoch,c=context()){
    guard(c);
    const k=keyId(group,epoch);
    if(inFlight.has(k))return inFlight.get(k);
    const task=(async()=>{
      const id=await identity(c),prepare=await call('crypto/prepare',{id:group,epoch},c);
      let item=prepare.own?await acceptEnvelope(group,prepare.own,c):null;
      if(prepare.exists&&!item){await fetchKeys(group,[epoch],c);return epochCache.has(k);}
      if(!prepare.exists){const raw=random(32);item={raw,key:await aes(raw)};}
      if(prepare.recipients.length){
        const envelopes=await Promise.all(prepare.recipients.map(async recipient=>{
          const label=envelopeLabel(group,epoch,prepare.memberId,recipient.id);
          return {recipient:recipient.id,publicKey:recipient.publicKey,sealed:await sealWith(await sharedKey(id.privateKey,recipient.publicKey,label),label,item.raw)};
        }));
        try{
          await call('crypto/publish',{id:group,epoch,envelopes},c);
          guard(c);epochCache.set(k,item);
        }catch(error){
          if(!['GROUP_KEY_TARGET_CHANGED','GROUP_EPOCH_CHANGED','GROUP_KEY'].includes(error.message))throw error;
          // Another authorised device may have won initialisation. Never use
          // our proposed random key unless the server accepted that generation.
          return false;
        }
      }else if(prepare.own){epochCache.set(k,item);}
      return epochCache.has(k);
    })();
    inFlight.set(k,task);try{return await task;}finally{if(inFlight.get(k)===task)inFlight.delete(k);}
  }
  const msgLabel=(g,e,client,kind)=>'FPChat/group-message/230/'+g+'/'+e+'/'+client+'/'+kind;
  const fileLabel=(g,e,client,kind,token)=>'FPChat/group-file/230/'+g+'/'+e+'/'+client+'/'+kind+'/'+token;
  function key(g,e,c){guard(c);const k=epochCache.get(keyId(g,e));if(!k)throw Error('GROUP_KEY_WAIT');return k.key;}
  async function sealMessage(g,e,client,kind,value,c=context()){const result=await sealWith(key(g,e,c),msgLabel(g,e,client,kind),enc.encode(JSON.stringify(value)));guard(c);return result;}
  async function openMessage(g,row,c=context()){
    if(row.deleted)return null;
    const raw=await openWith(key(g,row.epoch,c),msgLabel(g,row.epoch,row.clientId,row.kind),row.sealed);
    guard(c);const value=JSON.parse(dec.decode(raw));if(!value||typeof value!=='object')throw Error('GROUP_CIPHER');return value;
  }
  async function sealFile(g,e,client,kind,token,data,c=context()){const result=await sealWith(key(g,e,c),fileLabel(g,e,client,kind,token),data);guard(c);return result;}
  async function openFile(g,row,token,packed,c=context()){const raw=await openWith(key(g,row.epoch,c),fileLabel(g,row.epoch,row.clientId,row.kind,token),packed);guard(c);return raw;}
  const fieldLabel=(g,e,kind,token)=>'FPChat/group-field/230/'+g+'/'+e+'/'+kind+'/'+token;
  async function sealField(g,e,kind,value,c=context()){
    const token=crypto.randomUUID(),sealed=await sealWith(key(g,e,c),fieldLabel(g,e,kind,token),enc.encode(JSON.stringify(value)));
    guard(c);const [iv,ciphertext]=sealed.split('.');return {epoch:e,token,iv,ciphertext};
  }
  async function openField(g,kind,field,c=context()){
    await fetchKeys(g,[field.epoch],c);const raw=await openWith(key(g,field.epoch,c),fieldLabel(g,field.epoch,kind,field.token),field.iv+'.'+field.ciphertext);
    guard(c);return JSON.parse(dec.decode(raw));
  }
  async function sealDraft(group,value,c=context()){const key=await wrappingKey(c),out=await C().seal(key,'FPChat/group-draft/230/'+c.a.principal+'/'+group,value);guard(c);return out;}
  async function openDraft(group,packed,c=context()){const key=await wrappingKey(c),out=await C().open(key,'FPChat/group-draft/230/'+c.a.principal+'/'+group,packed);guard(c);return out;}
  function forget(group){for(const k of epochCache.keys())if(k.startsWith(group+':'))epochCache.delete(k);}
  window.addEventListener('fpchat:account-change',()=>{if(scope!==owner(actor()))purge();});
  window.addEventListener('pagehide',purge);
  window.addEventListener('storage',e=>{if(['fpchat:account200','fpchat:device-id'].includes(e.key))purge();});
  window.FPGroupCrypto230=Object.freeze({call,uploadAttachment,downloadAttachment,identity,prepareAccountUpgrade,context,prepareEpoch,fetchKeys,hasEpoch:(g,e,c=context())=>{guard(c);return epochCache.has(keyId(g,e));},sealMessage,openMessage,sealFile,openFile,sealField,openField,sealDraft,openDraft,forget,purge});
})();
