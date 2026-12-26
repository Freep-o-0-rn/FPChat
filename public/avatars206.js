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

  const cache = new Map();   // username -> {photo, bio, ts}
  const seq = new Map();     // username -> число версий (защита от устаревших ответов)
  const inflight = new Map();// username -> Promise
  const watchers = new Set();// fn(username, entry|null)
  const bindings=new Map(),roomBindings=new Map(),roomCache=new Map(),roomVersions=new Map(),pendingRooms=new Set();
  let epoch=0,roomTimer=0,roomRunning=false,cleanupQueued=false;
  const live=(node,map,b)=>node.isConnected&&map.get(node)===b;
  const roomInfo=id=>{try{return STORAGE.get(STORAGE.roomState(id));}catch{return null;}};
  const roomKey=id=>String(roomInfo(id)?.deviceId||'')+'/'+id;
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
  function paint(node, name, src = '', stableKey=name) {
    if (!node) return;
    node.classList.add('p-face206');
    let hue = 0;
    for (const c of String(stableKey || name || '')) hue = (hue * 31 + c.codePointAt(0)) % 360;
    node.style.setProperty('--face-hue', String(hue));
    node.textContent = initials(name);
    if (isPhoto(src)) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = src;
      img.onerror=()=>{if(img.parentNode===node)node.textContent=initials(name);};
      node.replaceChildren(img);
    }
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
    return account.api('card', { username, viewer: viewerId() }).catch(() => null);
  }

  function evictIfNeeded() {
    while (cache.size > MAX_ENTRIES) {
      let oldest = null;
      for (const [key, entry] of cache) if (!oldest || entry.ts < oldest[1].ts) oldest = [key, entry];
      if (!oldest) break;
      cache.delete(oldest[0]);
    }
  }

  function notify(username) {
    if (!watchers.size) return;
    const entry = cache.get(username) || null;
    for (const fn of [...watchers]) {
      try { fn(username, entry); } catch {}
    }
  }

  // Синхронный доступ к кэшу (для отрисовки без ожидания сети).
  function peek(username) {
    const key = norm(username);
    const entry = key ? cache.get(key) : null;
    if (!entry) return null;
    if (Date.now() - entry.ts >= TTL_MS) return null;
    return entry;
  }

  // Единственная точка получения карточки: дедупликация одновременных запросов,
  // защита от устаревших асинхронных ответов через per-username seq.
  function getCard(username) {
    const key = norm(username);
    if (!key) return Promise.resolve(null);
    const fresh = peek(key);
    if (fresh) return Promise.resolve(fresh);
    const running = inflight.get(key);
    if (running) return running;
    const myEpoch=epoch,mySeq = seq.get(key) || 0;
    const promise = fetchCard(key).then((card) => {
      if (myEpoch!==epoch||(seq.get(key) || 0) !== mySeq) return null; // устаревший ответ
      inflight.delete(key);
      if (card) {
        cache.set(key, { photo: isPhoto(card.photo) ? card.photo : '', bio: typeof card.bio === 'string' ? card.bio : '', ts: Date.now() });
        evictIfNeeded();
        notify(key);
      } else {
        cache.delete(key);
      }
      return card || null;
    }).catch(() => {
      if (myEpoch===epoch&&(seq.get(key) || 0) === mySeq) inflight.delete(key);
      return null;
    });
    inflight.set(key, promise);
    return promise;
  }

  // Инвалидация: серверное событие об изменении карточки или restriction.
  function invalidate(username) {
    const key = norm(username);
    if (!key) return;
    seq.set(key, (seq.get(key) || 0) + 1);
    cache.delete(key);
    inflight.delete(key);
    notify(key);
    cleanup();
    for(const [node,b] of bindings)if(b.key===key)repaint(node,b,b.visible);
    for(const id of new Set([...roomBindings.values()].filter(b=>!b.privateRoom&&(!roomCache.get(roomKey(b.id))?.username||roomCache.get(roomKey(b.id))?.username===key)).map(b=>b.id)))invalidateRoom(id);
  }

  // Приём WebSocket-события profile:card (только метаданные, без фотографии).
  function ingest(payload) {
    const username = norm(payload?.username);
    if (!username) return false;
    invalidate(username);
    return true;
  }

  // Полная очистка при выходе/переключении аккаунта.
  function clear() {
    epoch++;cache.clear();inflight.clear();seq.clear();roomCache.clear();roomVersions.clear();pendingRooms.clear();
    cleanup();
    for(const [node,b] of bindings)repaint(node,b,false);
    for(const [node,b] of roomBindings)drawRoom(node,b,null);
    for(const fn of [...watchers]){try{fn('',null);}catch{}}
  }

  // Восстановление соединения / возврат из фона: устаревшие записи кэша
  // помечаются на повторную загрузку при следующем отображении.
  function resync() {
    clear();
    for(const [node,b] of bindings)repaint(node,b,b.visible);
    for(const [node,b] of roomBindings)if(b.visible)queueRoom(b.id);
  }

  // Подписка открытых экранов на изменения конкретной карточки.
  function watch(fn) {
    if (typeof fn !== 'function') return () => {};
    watchers.add(fn);
    return () => watchers.delete(fn);
  }

  function repaint(node,b,request){
    const cached=peek(b.key);
    paint(node,b.name,cached?.photo||'',b.key||b.name);
    if(request&&b.key)void getCard(b.key).then(()=>{
      if(live(node,bindings,b))paint(node,b.name,peek(b.key)?.photo||'',b.key);
    });
  }
  const cardObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const e of entries){const b=bindings.get(e.target);if(!b)continue;b.visible=e.isIntersecting;if(b.visible)repaint(e.target,b,true);}
  },{rootMargin:'100px'}):null;
  function decorate(node,name,username){
    if(!node)return;
    const b={name,key:norm(username),visible:!cardObserver};bindings.set(node,b);repaint(node,b,!cardObserver);if(cardObserver)cardObserver.observe(node);scheduleCleanup();
  }
  function lockMark(node,badge){
    const icon=document.createElement('span');icon.className=badge?'fp-room-lock201':'fp-room-lock201 full';
    icon.setAttribute('aria-label','Приватная комната');icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
    node.append(icon);
  }
  function drawRoom(node,b,entry){
    const privateRoom=b.privateRoom||entry?.privateRoom;
    paint(node,b.name||entry?.displayName||'FP',entry?.photo||'',entry?.username||b.id);
    if(privateRoom){node.classList.add('fp-private-face201');if(!entry?.photo)node.textContent='';lockMark(node,!!entry?.photo);}
    else node.classList.remove('fp-private-face201');
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const e of entries){
      const b=roomBindings.get(e.target);if(!b)continue;b.visible=e.isIntersecting;
      if(b.visible){const hit=roomCache.get(roomKey(b.id));if(!hit||Date.now()-hit.ts>=TTL_MS)queueRoom(b.id);}
    }
  },{rootMargin:'150px'}):null;
  function mountRoom(node,id,name,privateRoom=false){
    if(!node||!id)return;
    const b={id,name,privateRoom,visible:!observer};roomBindings.set(node,b);scheduleCleanup();
    const cached=roomCache.get(roomKey(id));drawRoom(node,b,cached&&Date.now()-cached.ts<TTL_MS?cached:null);
    if(observer)observer.observe(node);else queueRoom(id);
  }
  function queueRoom(id){
    if(!roomInfo(id)?.deviceId)return;
    pendingRooms.add(id);if(!roomTimer&&!roomRunning)roomTimer=setTimeout(flushRooms,24);
  }
  async function flushRooms(){
    roomTimer=0;if(roomRunning)return;roomRunning=true;
    try{
      while(pendingRooms.size){
        const ids=[...pendingRooms].slice(0,16);ids.forEach(id=>pendingRooms.delete(id));
        const myEpoch=epoch,requested=ids.map(id=>({roomId:id,deviceId:roomInfo(id)?.deviceId,version:roomVersions.get(id)||0})).filter(x=>x.deviceId);
        if(!requested.length)continue;
        let faces=[];try{faces=(await window.FPAccount200.api('room-faces201',{rooms:requested.map(({version,...rest})=>rest)})).faces||[];}catch{}
        for(const item of requested){
          if(epoch!==myEpoch||(roomVersions.get(item.roomId)||0)!==item.version||roomInfo(item.roomId)?.deviceId!==item.deviceId)continue;
          const face=faces.find(x=>x.roomId===item.roomId)||{};
          let photo=face.photo||'';
          if(face.privateRoom&&face.ciphertext)try{photo=await decryptRoomText(item.roomId,face);}catch{photo='';}
          if(epoch!==myEpoch||(roomVersions.get(item.roomId)||0)!==item.version||roomInfo(item.roomId)?.deviceId!==item.deviceId)continue;
          const entry={...face,photo:isPhoto(photo)?photo:'',ts:Date.now()};
          roomCache.set(roomKey(item.roomId),entry);
          if(!entry.privateRoom&&entry.displayName&&typeof rememberPeer206==='function')rememberPeer206(item.roomId,{displayName:entry.displayName});
          if(roomCache.size>MAX_ENTRIES)roomCache.delete(roomCache.keys().next().value);
          for(const [node,b] of roomBindings)if(b.id===item.roomId&&live(node,roomBindings,b))drawRoom(node,b,entry);
        }
        cleanup();
      }
    }finally{roomRunning=false;if(pendingRooms.size)queueRoom([...pendingRooms][0]);}
  }
  function invalidateRoom(id){
    roomVersions.set(id,(roomVersions.get(id)||0)+1);roomCache.delete(roomKey(id));
    for(const [node,b] of roomBindings)if(b.id===id){drawRoom(node,b,null);if(b.visible)queueRoom(id);}
  }
  function roomFace(id){return roomCache.get(roomKey(id))||null;}
  async function roomCard(id){
    const v=roomInfo(id);if(!v?.deviceId)return null;
    return (await window.FPAccount200.api('room-faces201',{rooms:[{roomId:id,deviceId:v.deviceId}]})).faces?.[0]||null;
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
      }finally{URL.revokeObjectURL(url);}
    }
    await window.FPAccount200.api('room-avatar201',{roomId:id,deviceId:info.deviceId,revision:card.revision,...payload});
    invalidateRoom(id);
  }

  window.FPChatAvatars206 = Object.freeze({
    TTL_MS, MAX_ENTRIES,
    initials, paint, peek, getCard, invalidate, ingest, clear, resync, watch, decorate, mountRoom, invalidateRoom, roomFace, roomCard, setRoomPhoto
  });

  // Возврат из фонового режима и восстановление сети — дополнительные точки актуализации.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resync();
  });
  window.addEventListener('online', resync);
  window.addEventListener('fpchat:block-list-changed',resync);
})();
