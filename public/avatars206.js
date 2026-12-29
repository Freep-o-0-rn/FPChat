/* Build 200.6: единая система аватарок — инициалы, отрисовка, кэш и живая инвалидация.
   Единственный клиентский владелец presentation-данных аватарок. Сервер остаётся
   единственным владельцем фотографии и прав доступа (profile_cards206). */
(() => {
  'use strict';
  if (window.__fpAvatars206Installed) return;
  window.__fpAvatars206Installed = true;

  // TTL — только дополнительный механизм актуализации, не основной.
  const TTL_MS = 5 * 60 * 1000;
  const MAX_ENTRIES = 500;
  const RETRY_MS=1500, EMPTY_TTL_MS=60000, MISSING_TTL_MS=15000;

  const cache = new Map();   // username -> {photo, bio, ts}
  const seq = new Map();     // username -> число версий (защита от устаревших ответов)
  const inflight = new Map();// username -> Promise
  const watchers = new Set();// fn(username, entry|null)
  const bindings=new Map(),roomBindings=new Map(),roomCache=new Map(),roomVersions=new Map(),pendingRooms=new Set();
  const roomInflight=new Map(),roomRetry=new Map(),peerSeen=new Map(),cardRetry=new Map(),painted=new WeakMap(),watchedKeys=new Map();
  let epoch=0,roomTimer=0,roomRunning=false,cleanupQueued=false,lastSoftSync=0;
  const live=(node,map,b)=>node.isConnected&&map.get(node)===b;
  const roomInfo=id=>{try{return STORAGE.get(STORAGE.roomState(id));}catch{return null;}};
  const roomKey=id=>{const info=roomInfo(id);return info?.deviceId&&info?.secret?JSON.stringify([info.deviceId,id,info.secret]):'';};
  function fresh(entry){return !!entry&&Date.now()-entry.ts<(entry.missing?MISSING_TTL_MS:!entry.privateRoom&&!entry.photo?EMPTY_TTL_MS:TTL_MS);}
  function cachedRoom(id){const key=roomKey(id);return key?roomCache.get(key)||null:null;}
  function roomValid(id){const v=roomInfo(id);return !!(v?.secret&&v?.deviceId&&(!v.expires206||v.expires206>Date.now())&&!state.chats.some(c=>c.roomId===id&&c.closed));}
  function scheduleCleanup(){if(cleanupQueued)return;cleanupQueued=true;queueMicrotask(()=>{cleanupQueued=false;cleanup();});}
  function cleanup(){
    for(const [node] of bindings)if(!node.isConnected){bindings.delete(node);cardObserver?.unobserve(node);}
    for(const [node] of roomBindings)if(!node.isConnected){roomBindings.delete(node);observer?.unobserve(node);}
  }

  const norm = (value) => String(value || '').trim().toLowerCase();
  const isPhoto = (src) => typeof src === 'string' && /^data:image\/jpeg;base64,/.test(src);

  // Единственная реализация инициалов во всём приложении.
  function initials(value) {
    const words = String(value || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return 'FP';
    const text = words.length > 1
      ? words.slice(0, 2).map((word) => Array.from(word)[0] || '').join('')
      : Array.from(words[0]).slice(0, 2).join('');
    return text.toUpperCase() || 'FP';
  }

  // Единая отрисовка: градиентный фон по хешу имени, инициалы или фотография.
  function paint(node, name, src = '', stableKey=name, fallback=initials(name)) {
    if (!node) return;
    src=isPhoto(src)?src:'';
    const old=painted.get(node);
    if(old?.name===name&&old.src===src&&old.key===stableKey&&old.fallback===fallback&&
      (src?!!node.querySelector('img')||old.pending:!node.querySelector('img')&&node.textContent===fallback))return;
    const next={name,src,key:stableKey,fallback,pending:false};
    painted.set(node,next);
    node.classList.add('p-face206');
    let hue = 0;
    for (const c of String(stableKey || name || '')) hue = (hue * 31 + c.codePointAt(0)) % 360;
    if(node.style.getPropertyValue('--face-hue')!==String(hue))node.style.setProperty('--face-hue', String(hue));
    const prev=node.querySelector('img');
    if(!src){if(prev||node.textContent!==fallback)node.textContent=fallback;return;}
    if(prev?.getAttribute('src')===src)return;
    const img=document.createElement('img');img.alt='';img.draggable=false;img.src=src;
    const apply=()=>{
      if(painted.get(node)!==next)return;
      next.pending=false;
      const lock=node.querySelector('.fp-room-lock201');
      node.replaceChildren(img);if(lock)node.append(lock);
    };
    const failed=()=>{
      if(painted.get(node)!==next)return;
      next.pending=false;painted.delete(node);
      const lock=node.querySelector('.fp-room-lock201');node.textContent=fallback;
      if(lock){lock.classList.add('full');node.append(lock);}
    };
    img.onerror=failed;
    // On replacement decode off-DOM, then swap atomically. The old authorised
    // image remains visible until the new one is ready; clear/revoke cancels it.
    if(prev&&typeof img.decode==='function'){
      next.pending=true;img.decode().then(apply,failed);
    }else apply();
  }

  function viewerId() {
    try {
      if (typeof getOrCreateDeviceId === 'function') return String(getOrCreateDeviceId() || '').trim();
    } catch {}
    try {
      return String(localStorage.getItem('fpchat:device-id') || '').trim();
    } catch {}
    return '';
  }

  function fetchCard(username) {
    const account = window.FPAccount200;
    if (!account || typeof account.api !== 'function') return Promise.resolve(null);
    // Доступ к фотографии проверяет сервер; клиент кэширует только разрешённое.
    return account.api('card', { username, viewer: viewerId() });
  }

  function evictIfNeeded() {
    let bytes=[...cache.values()].reduce((n,v)=>n+v.photo.length+v.bio.length,0);
    while (cache.size > MAX_ENTRIES||bytes>8*1024*1024) {
      let oldest = null;
      for (const [key, entry] of cache) if (!oldest || entry.ts < oldest[1].ts) oldest = [key, entry];
      if (!oldest) break;
      bytes-=oldest[1].photo.length+oldest[1].bio.length;cache.delete(oldest[0]);
    }
  }

  function notify(username) {
    if (!watchers.size) return;
    const entry = cache.get(username) || null;
    for (const fn of [...watchers]) {
      try { fn(username, entry); } catch {}
    }
  }

  // The last verified presentation remains visible during ordinary revalidation.
  // Denials, explicit revocation and session changes use the separate hard path.
  function peek(username) {return cache.get(norm(username))||null;}
  function getCard(username) {
    const key=norm(username);if(!key)return Promise.resolve(null);
    const hit=peek(key);
    if(fresh(hit))return Promise.resolve(hit);
    if(inflight.has(key))return inflight.get(key);
    if(!navigator.onLine||Date.now()<(cardRetry.get(key)||0))return Promise.resolve(hit);
    const myEpoch=epoch,mySeq=seq.get(key)||0;
    const current=()=>myEpoch===epoch&&(seq.get(key)||0)===mySeq;
    const promise=fetchCard(key).then(card=>{
      if(!current())return peek(key);
      if(!card||typeof card.photo!=='string'||typeof card.bio!=='string')throw Error('CARD_RESPONSE');
      const entry={photo:isPhoto(card.photo)?card.photo:'',bio:card.bio,ts:Date.now()};
      const previous=cache.get(key);
      if(previous&&previous.photo!==entry.photo)discardOriginal(s=>!s.owner&&s.username===key);
      cache.set(key,entry);cardRetry.delete(key);evictIfNeeded();
      if(!previous||previous.photo!==entry.photo||previous.bio!==entry.bio)notify(key);
      return entry;
    }).catch(error=>{
      if(current()){
        if(['SESSION_REQUIRED','LOCKED','FORBIDDEN'].includes(error?.message)){clear();return null;}
        cardRetry.set(key,Date.now()+RETRY_MS);
      }
      return peek(key);
    }).finally(()=>{if(inflight.get(key)===promise)inflight.delete(key);});
    inflight.set(key,promise);return promise;
  }
  function expireCard(key,hard=false,bioRevoked=false){
    seq.set(key,(seq.get(key)||0)+1);inflight.delete(key);cardRetry.delete(key);
    const entry=cache.get(key);
    if(hard){cache.delete(key);notify(key);}
    else if(entry){entry.ts=0;if(bioRevoked&&entry.bio){entry.bio='';notify(key);}}
    for(const [node,b] of bindings)if(b.key===key)repaint(node,b,b.visible);
    if(watchedKeys.has(key))void getCard(key).then(()=>notify(key));
  }
  let activeOriginal=null,recentOriginal=null,recentTimer=0;
  function discardOriginal(predicate=()=>true){
    if(recentOriginal&&predicate(recentOriginal.source)){clearTimeout(recentTimer);recentTimer=0;recentOriginal=null;}
    if(activeOriginal&&predicate(activeOriginal.source)){activeOriginal.controller.abort();activeOriginal=null;}
  }
  function imageBlob206(value){
    const match=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value||'');
    if(!match)throw Error('PHOTO_INVALID');
    const binary=atob(match[2]),bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    return new Blob([bytes],{type:'image/'+match[1]});
  }
  async function openOriginal(node,label,scope={}){
    const preview=node.querySelector('img')?.getAttribute('src');
    if(!isPhoto(preview))return;
    if(activeOriginal)activeOriginal.controller.abort();
    const account=window.FPAccount200,roomId=scope.roomId||'',username=norm(scope.username),owner=!!scope.owner;
    const source={roomId,username,owner,viewer:viewerId(),roomKey:roomId?roomKey(roomId):''};
    const id=JSON.stringify([source.viewer,source.roomKey,source.username,owner,preview]);
    const controller=new AbortController(),ticket={source,controller};
    activeOriginal=ticket;
    const current=()=>activeOriginal===ticket&&!controller.signal.aborted&&source.viewer===viewerId()&&(!roomId||roomValid(roomId)&&roomKey(roomId)===source.roomKey);
    const denied=()=>{controller.abort();throw new DOMException('Avatar access changed','AbortError');};
    try{
      await window.FPViewerStartup192.ensure();
      if(!current()||!node.isConnected){if(activeOriginal===ticket){activeOriginal=null;controller.abort();}return;}
      window.FPAvatarViewer206.open({
        label,signal:controller.signal,
        async resolve(signal){
          if(!current())return denied();
          const hit=recentOriginal?.id===id&&Date.now()-recentOriginal.ts<60000?recentOriginal:null;
          const knownOriginal206=hit?.token;
          let result,original,thumbnail=preview;
          if(roomId){
            const info=roomInfo(roomId);
            result=(await fetchRoomFaces([{roomId,deviceId:info.deviceId}],{original206:true,knownOriginal206},signal))[0];
            if(!result)return denied();
            if(result.privateRoom){
              if(!result.ciphertext)return denied();
              const key=await getRoomKey(roomId);
              if(!key)return denied();
              thumbnail=await decryptText(result.iv,result.ciphertext,key);
              if(result.original206)original=await decryptText(result.original206.iv,result.original206.ciphertext,key);
            }else{thumbnail=result.photo;original=result.original206;}
          }else if(owner){
            result=await account.api('avatar-original206',{photo:preview,knownOriginal206},signal);
            original=result.original206;
          }else if(username){
            result=await account.api('card',{username,viewer:source.viewer,original206:true,knownOriginal206},signal);
            thumbnail=result.photo;original=result.original206;
          }else{result={};} // legacy local guest image
          if(!current()||signal.aborted||!isPhoto(thumbnail)||thumbnail!==preview)return denied();
          if(result.originalCached206&&hit?.token===result.originalToken206)return {blob:hit.blob,legacy:false};
          const blob=imageBlob206(original||thumbnail);
          if(original&&result.originalToken206){
            recentOriginal={id,source,blob,token:result.originalToken206,ts:Date.now()};
            clearTimeout(recentTimer);recentTimer=setTimeout(()=>{recentOriginal=null;recentTimer=0;},60000);
          }
          return {blob,legacy:!original};
        },
        closed(){if(activeOriginal===ticket){controller.abort();activeOriginal=null;}}
      });
    }catch(error){
      if(current()){activeOriginal=null;controller.abort();alert('Не удалось открыть фотографию. Повторите попытку.');}
    }
  }
  function invalidate(username,{hard=true,bioRevoked=false}={}){
    const key=norm(username);if(!key)return;
    discardOriginal(s=>s.username===key||s.owner&&!s.username);
    cleanup();expireCard(key,hard,bioRevoked);
    const ids=new Set([...roomBindings.values()].filter(b=>!b.privateRoom&&!isPrivateRoom(b.id)&&(!cachedRoom(b.id)?.username||cachedRoom(b.id)?.username===key)).map(b=>b.id));
    for(const entry of roomCache.values())if(!entry.privateRoom&&(!entry.username||entry.username===key))ids.add(entry.roomId);
    for(const id of [...roomInflight.keys(),...pendingRooms])if(!isPrivateRoom(id)&&(!cachedRoom(id)?.username||cachedRoom(id)?.username===key))ids.add(id);
    for(const id of ids)invalidateRoom(id,{hard});
    // Private room's own encrypted photo is independent of its participant.
    const privateIds=new Set([...roomBindings.values()].filter(b=>(b.privateRoom||isPrivateRoom(b.id))&&b.participantId!=null&&(!cachedRoom(b.id)?.peerUsername||cachedRoom(b.id)?.peerUsername===key)).map(b=>b.id));
    for(const entry of roomCache.values())if(entry.privateRoom&&(!entry.peerUsername||entry.peerUsername===key))privateIds.add(entry.roomId);
    for(const id of privateIds){
      roomVersions.set(id,(roomVersions.get(id)||0)+1);roomRetry.delete(id);
      const entry=cachedRoom(id);if(entry){entry.ts=0;if(hard)entry.peerPhoto='';}
      for(const [node,b] of roomBindings)if(b.id===id&&b.participantId!=null){if(hard)drawRoom(node,b,entry);if(b.visible)queueRoom(id);}
    }
  }
  function ingest(payload) {
    const username=norm(payload?.username);if(!username)return false;
    window.FPAccount200?.avatarPublicationChanged203?.(username);
    // Older servers do not advertise the current permission; fail closed.
    invalidate(username,{hard:payload.photoVisible!==true,bioRevoked:payload.bioVisible===false});return true;
  }
  function clear() {
    discardOriginal();
    epoch++;cache.clear();inflight.clear();seq.clear();roomCache.clear();roomVersions.clear();pendingRooms.clear();roomInflight.clear();roomRetry.clear();peerSeen.clear();cardRetry.clear();lastSoftSync=0;
    cleanup();
    for(const [node,b] of bindings)repaint(node,b,false);
    for(const [node,b] of roomBindings)drawRoom(node,b,null);
    for(const fn of [...watchers]){try{fn('',null);}catch{}}
  }
  function refreshVisible({force=false}={}){
    cleanup();
    const keys=new Set([...bindings.values()].filter(b=>b.visible&&b.key).map(b=>b.key));
    for(const key of watchedKeys.keys())keys.add(key);
    for(const key of keys){
      const entry=cache.get(key);if(force&&entry)entry.ts=0;
      if(!fresh(entry))void getCard(key).then(()=>{for(const [node,b] of bindings)if(b.key===key&&b.visible)repaint(node,b,false);});
    }
    const ids=new Set([...roomBindings.values()].filter(b=>b.visible).map(b=>b.id));
    for(const id of ids){
      const entry=cachedRoom(id);if(force&&entry)entry.ts=0;
      if(!fresh(entry))queueRoom(id);
    }
  }
  function resync({connection=false}={}) {
    // Focus, watchdog reconnect and online may arrive in one burst.
    if(!connection&&Date.now()-lastSoftSync<1000)return;
    lastSoftSync=Date.now();
    if(connection){
      for(const key of inflight.keys())seq.set(key,(seq.get(key)||0)+1);inflight.clear();
      for(const id of roomInflight.keys())roomVersions.set(id,(roomVersions.get(id)||0)+1);
      cardRetry.clear();roomRetry.clear();
    }
    for(const entry of cache.values())entry.ts=0;
    for(const entry of roomCache.values())entry.ts=0;
    refreshVisible();
  }
  function revokeAccess(){
    discardOriginal(s=>!s.owner&&(!s.roomId||!roomInfo(s.roomId)?.mode206?.startsWith('private')));
    cleanup();
    const keys=new Set([...cache.keys(),...inflight.keys(),...watchedKeys.keys(),...bindings.values()].map(v=>typeof v==='string'?v:v.key).filter(Boolean));
    for(const key of keys)expireCard(key,true);
    // Profile access changes must not reset an unrelated encrypted room photo.
    const ids=new Set([...roomBindings.values()].filter(b=>!b.privateRoom).map(b=>b.id));
    for(const id of [...roomInflight.keys(),...pendingRooms])if(!roomInfo(id)?.mode206?.startsWith('private'))ids.add(id);
    for(const [key,entry] of roomCache)if(!entry.privateRoom){roomCache.delete(key);if(entry.roomId)ids.add(entry.roomId);}
    for(const id of ids)if(!isPrivateRoom(id))invalidateRoom(id,{hard:true});
    // A private room's encrypted cover is separate from its peer's identity.
    // Generic access/contacts changes must also discard stale participant photos.
    const privateIds=new Set([...roomInflight.keys(),...pendingRooms].filter(isPrivateRoom));
    for(const b of roomBindings.values())if(b.participantId!=null&&isPrivateRoom(b.id))privateIds.add(b.id);
    for(const entry of roomCache.values())if(entry.privateRoom){entry.peerPhoto='';entry.ts=0;privateIds.add(entry.roomId);}
    for(const id of privateIds){
      roomVersions.set(id,(roomVersions.get(id)||0)+1);roomRetry.delete(id);
      for(const [node,b] of roomBindings)if(b.id===id&&b.participantId!=null){drawRoom(node,b,cachedRoom(id));if(b.visible)queueRoom(id);}
    }
  }

  function watch(fn,username='') {
    if(typeof fn!=='function')return ()=>{};
    watchers.add(fn);const key=norm(username);
    if(key)watchedKeys.set(key,(watchedKeys.get(key)||0)+1);
    return ()=>{watchers.delete(fn);if(key){const n=(watchedKeys.get(key)||1)-1;if(n)watchedKeys.set(key,n);else watchedKeys.delete(key);}};
  }
  function repaint(node,b,request){
    paint(node,b.name,peek(b.key)?.photo||'',b.key||b.name);
    if(request&&b.key)void getCard(b.key).then(()=>{
      if(live(node,bindings,b))paint(node,b.name,peek(b.key)?.photo||'',b.key);
    });
  }
  const cardObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const e of entries){const b=bindings.get(e.target);if(!b)continue;b.visible=e.isIntersecting;if(b.visible)repaint(e.target,b,true);}
  },{rootMargin:'100px'}):null;
  function decorate(node,name,username){
    if(!node)return;
    const previous=bindings.get(node),key=norm(username);
    const b={name,key,visible:previous?.visible??!cardObserver};bindings.set(node,b);repaint(node,b,b.visible);
    if(cardObserver&&!previous)cardObserver.observe(node);scheduleCleanup();
  }
  function lockMark(node,badge){
    const icon=document.createElement('span');icon.className=badge?'fp-room-lock201':'fp-room-lock201 full';
    icon.setAttribute('aria-label','Приватная комната');icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
    node.append(icon);
  }
  function drawRoom(node,b,entry){
    if(b.profileOnly){ // a public profile must never display an encrypted room photograph
      paint(node,b.name,entry?.privateRoom?'':entry?.photo||'',b.id);return;
    }
    if(b.participantId!==null&&b.participantId!==undefined){
      const self=typeof state!=='undefined'&&state.roomId===b.id&&Number(state.me?.id)===Number(b.participantId)&&roomValid(b.id);
      const photo=self?localStorage.getItem('fpchat:avatar200')||'':Number(entry?.peerParticipantId)===Number(b.participantId)?(entry.privateRoom?entry.peerPhoto:entry.photo):'';

      const ownName=self?(state.me?.displayName||state.nick):null;
      const peerName=Number(entry?.peerParticipantId)===Number(b.participantId)?(entry.peerDisplayName||entry.displayName):null;
      const presence=typeof state!=='undefined'&&state.roomId===b.id?Object.values(state.presence||{}).find(p=>Number(p.participantId)===Number(b.participantId))?.displayName:null;
      const name=b.name&&b.name!=='FP'?b.name:ownName||peerName||presence||b.name||'FP';
      paint(node,name,photo,b.id+':'+b.participantId);return;
    }
    const privateRoom=b.privateRoom||entry?.privateRoom;
    const photo=entry?.photo||'',name=b.name||entry?.displayName||'FP';
    paint(node,name,photo,entry?.username||b.id,privateRoom&&!photo?'':initials(name));
    node.classList.toggle('fp-private-face201',!!privateRoom);
    const lock=node.querySelector('.fp-room-lock201');
    if(privateRoom){if(lock)lock.classList.toggle('full',!photo);else lockMark(node,!!photo);}
    else lock?.remove();
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const e of entries){
      const b=roomBindings.get(e.target);if(!b)continue;b.visible=e.isIntersecting;
      if(b.visible&&!fresh(cachedRoom(b.id)))queueRoom(b.id);
    }
  },{rootMargin:'150px'}):null;
  function isPrivateRoom(id){return cachedRoom(id)?.privateRoom||roomInfo(id)?.mode206?.startsWith('private')||state.chats.find(c=>c.roomId===id)?.mode206?.startsWith('private')||false;}
  function mountRoom(node,id,name,privateRoom=false,participantId=null,profileOnly=false){
    if(!node||!id)return;
    const previous=roomBindings.get(node);
    const b={id,name,privateRoom:privateRoom||participantId!=null&&isPrivateRoom(id),participantId,profileOnly,self:participantId!=null&&typeof state!=='undefined'&&state.roomId===id&&Number(state.me?.id)===Number(participantId),visible:previous?.visible??!observer};roomBindings.set(node,b);scheduleCleanup();
    drawRoom(node,b,roomValid(id)?cachedRoom(id):null);
    if(observer&&!previous)observer.observe(node);
    if(b.visible&&!fresh(cachedRoom(id)))queueRoom(id);
  }
  function queueRoom(id){
    if(!roomValid(id)||!navigator.onLine||Date.now()<(roomRetry.get(id)||0))return;
    if(roomInflight.get(id)===(roomVersions.get(id)||0))return;
    pendingRooms.add(id);if(!roomTimer&&!roomRunning)roomTimer=setTimeout(flushRooms,24);
  }
  async function fetchRoomFaces(requested,options={},signal=null){
    const account=window.FPAccount200;
    const rooms=requested.map(({roomId,deviceId})=>({roomId,deviceId}));
    const result=await account.api('room-faces201',{rooms,...options},signal);
    if(!Array.isArray(result.faces))throw Error('ROOM_FACE_RESPONSE');
    const faces=result.faces.slice(),retry=[];
    for(const challenge of Array.isArray(result.challenges)?result.challenges:[]){
      const item=requested.find(x=>x.roomId===challenge.roomId);
      if(!item||!roomValid(item.roomId)||roomInfo(item.roomId)?.deviceId!==item.deviceId)continue;
      const keys=Array.isArray(challenge.keys)?challenge.keys:[],proofs=[];
      for(const {room,salt} of keys.slice().sort((a,b)=>Number(b.room===item.roomId)-Number(a.room===item.roomId))){
        const info=roomInfo(room);
        if(info?.deviceId!==item.deviceId||!info.recoveryCode||typeof salt!=='string')continue;
        try{
          const enc=new TextEncoder(),digest=await crypto.subtle.digest('SHA-256',enc.encode(info.recoveryCode+':'+salt));
          const verifier=btoa(String.fromCharCode(...new Uint8Array(digest)));
          const key=await crypto.subtle.importKey('raw',enc.encode(verifier),{name:'HMAC',hash:'SHA-256'},false,['sign']);
          const mac=await crypto.subtle.sign('HMAC',key,enc.encode(JSON.stringify(['FPChat/avatar203',item.roomId,item.deviceId,account.read(account.MARK)||''])));
          const proof=Array.from(new Uint8Array(mac),byte=>byte.toString(16).padStart(2,'0')).join('');
          proofs.push({proofRoom:room,proof});
          if(proofs.length===3)break;
        }catch{}
      }
      if(proofs.length)retry.push({roomId:item.roomId,deviceId:item.deviceId,...proofs[0],...(proofs.length>1?{proofs213:proofs.slice(1)}:{})});
    }
    if(retry.length){
      const second=await account.api('room-faces201',{rooms:retry,...options},signal);
      if(!Array.isArray(second.faces))throw Error('ROOM_FACE_RESPONSE');
      for(const face of second.faces){const index=faces.findIndex(x=>x.roomId===face.roomId);if(index>=0)faces[index]=face;else faces.push(face);}
    }
    return faces;
  }
  async function flushRooms(){
    roomTimer=0;if(roomRunning)return;roomRunning=true;
    try{
      while(pendingRooms.size){
        const ids=[...pendingRooms].slice(0,16);ids.forEach(id=>pendingRooms.delete(id));
        const myEpoch=epoch,requested=ids.map(id=>({roomId:id,deviceId:roomInfo(id)?.deviceId,key:roomKey(id),version:roomVersions.get(id)||0})).filter(x=>x.key&&roomValid(x.roomId));
        if(!requested.length)continue;
        for(const item of requested)roomInflight.set(item.roomId,item.version);
        let faces;
        try{
          faces=await fetchRoomFaces(requested);
        }catch(error){
          if(epoch===myEpoch){
            if(['SESSION_REQUIRED','LOCKED','FORBIDDEN'].includes(error?.message))clear();
            else for(const item of requested)roomRetry.set(item.roomId,Date.now()+RETRY_MS);
          }
        }
        for(const item of requested){
          const finish=()=>{if(epoch===myEpoch&&roomInflight.get(item.roomId)===item.version)roomInflight.delete(item.roomId);};
          if(!faces||epoch!==myEpoch||(roomVersions.get(item.roomId)||0)!==item.version||roomKey(item.roomId)!==item.key){finish();continue;}
          const face=faces.find(x=>x.roomId===item.roomId);
          let photo=face?.photo||'';
          // Absence in a successful authorised response means inaccessible.
          // A transport error above is not a denial and never writes an empty cache entry.
          if(face?.privateRoom&&face.ciphertext)try{photo=await decryptRoomText(item.roomId,face);}catch{photo='';}
          if(epoch!==myEpoch||(roomVersions.get(item.roomId)||0)!==item.version||roomKey(item.roomId)!==item.key){finish();continue;}
          finish();
          const entry={roomId:item.roomId,privateRoom:!!face?.privateRoom,username:face?.username||'',peerParticipantId:face?.peerParticipantId,peerUsername:face?.peerUsername||'',peerDisplayName:face?.peerDisplayName||'',peerPhoto:isPhoto(face?.peerPhoto)&&roomValid(item.roomId)?face.peerPhoto:'',displayName:face?.displayName||'',creator:!!face?.creator,revision:face?.revision,missing:!face,photo:isPhoto(photo)&&roomValid(item.roomId)?photo:'',ts:Date.now()};
          const previous=roomCache.get(item.key);
          if(previous&&(previous.photo!==entry.photo||previous.revision!==entry.revision))discardOriginal(s=>s.roomId===item.roomId);
          roomRetry.delete(item.roomId);roomCache.set(item.key,entry);
          if(!entry.privateRoom&&entry.displayName&&typeof rememberPeer206==='function')rememberPeer206(item.roomId,{displayName:entry.displayName});
          let bytes=[...roomCache.values()].reduce((n,v)=>n+v.photo.length+(v.peerPhoto?.length||0),0);
          while(roomCache.size>MAX_ENTRIES||bytes>8*1024*1024){const first=roomCache.keys().next().value;bytes-=roomCache.get(first).photo.length+(roomCache.get(first).peerPhoto?.length||0);roomCache.delete(first);}
          for(const [node,b] of roomBindings)if(b.id===item.roomId&&live(node,roomBindings,b))drawRoom(node,b,entry);
        }
        cleanup();
      }
    }finally{roomRunning=false;if(pendingRooms.size&&!roomTimer)roomTimer=setTimeout(flushRooms,24);}
  }
  function invalidateRoom(id,{hard=true}={}){
    discardOriginal(s=>s.roomId===id);
    roomVersions.set(id,(roomVersions.get(id)||0)+1);roomRetry.delete(id);
    const key=roomKey(id),entry=roomCache.get(key);
    if(hard)roomCache.delete(key);else if(entry)entry.ts=0;
    for(const [node,b] of roomBindings)if(b.id===id){if(hard)drawRoom(node,b,null);if(b.visible)queueRoom(id);}
  }
  function forgetRoom(id){
    discardOriginal(s=>s.roomId===id);
    roomVersions.set(id,(roomVersions.get(id)||0)+1);pendingRooms.delete(id);roomRetry.delete(id);peerSeen.delete(id);
    for(const [key,entry] of roomCache)if(entry.roomId===id)roomCache.delete(key);
    for(const [node,b] of roomBindings)if(b.id===id)drawRoom(node,b,null);
  }
  function ensureRoom(id){if(!fresh(cachedRoom(id)))queueRoom(id);}
  function notePeer(id,peer){
    if(!peer?.displayName)return;
    const next=JSON.stringify([peer.deviceId,peer.displayName]);
    if(peerSeen.get(id)===next)return;peerSeen.set(id,next);
    while(peerSeen.size>MAX_ENTRIES)peerSeen.delete(peerSeen.keys().next().value);
    const entry=cachedRoom(id);
    if(entry&&entry.displayName!==peer.displayName)invalidateRoom(id,{hard:false});
    else ensureRoom(id);
  }
  function roomFace(id){return roomValid(id)?cachedRoom(id):null;}
  async function roomCard(id){
    const v=roomInfo(id);if(!v?.deviceId)return null;
    return (await fetchRoomFaces([{roomId:id,deviceId:v.deviceId}]))[0]||null;
  }
  async function setRoomPhoto(id,file){
    const info=roomInfo(id),card=await roomCard(id);
    if(!card?.privateRoom||!card.creator)throw new Error('FORBIDDEN');
    let payload={iv:'',ciphertext:''};
    if(file){
      if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>12*1024*1024)throw new Error('PHOTO_INVALID');
      const image=new Image(),url=URL.createObjectURL(file);
      try{image.src=url;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
        const side=Math.min(image.naturalWidth,image.naturalHeight);
        canvas.getContext('2d').drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,192,192);
        const data=canvas.toDataURL('image/jpeg',.72),key=await getRoomKey(id);
        if(!key||data.length>60000)throw new Error('PHOTO_INVALID');
        payload=await encryptText(data,key);
        const original=await new Promise((resolve,reject)=>{
          const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('PHOTO_INVALID'));reader.readAsDataURL(file);
        });
        payload.original206=await encryptText(original,key);
      }finally{URL.revokeObjectURL(url);}
    }
    await window.FPAccount200.api('room-avatar201',{roomId:id,deviceId:info.deviceId,revision:card.revision,...payload});
    invalidateRoom(id,{hard:!file});
  }

  window.FPChatAvatars206 = Object.freeze({
    TTL_MS, MAX_ENTRIES,
    initials, paint, peek, getCard, invalidate, ingest, clear, resync, revokeAccess, watch, decorate, mountRoom, invalidateRoom, ensureRoom, notePeer, forgetRoom, roomFace, roomCard, setRoomPhoto, openOriginal
  });

  // Возврат из фонового режима и восстановление сети — дополнительные точки актуализации.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resync();
  });
  window.addEventListener('online', resync);
  window.addEventListener('fpchat:block-list-changed',revokeAccess);
  window.addEventListener('fpchat:account-change',()=>{for(const [node,b] of roomBindings)if(b.participantId!=null&&live(node,roomBindings,b))drawRoom(node,b,cachedRoom(b.id));});
  window.addEventListener('storage',e=>{if(e.key==='fpchat:avatar200'){for(const [node,b] of roomBindings)if(b.participantId!=null&&live(node,roomBindings,b))drawRoom(node,b,cachedRoom(b.id));}if(e.key==='fpchat:account200'||e.key==='fpchat:device-id'||e.key===null)clear();});
  setInterval(()=>{if(!document.hidden)refreshVisible();},15000);
})();
