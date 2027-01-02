/* One encrypted snapshot of key material and shared preferences. Message bodies,
   drafts, read receipts, block lists and participants keep their existing owners. */
(()=>{
  'use strict';
  const C=window.FPDomainMigrationContract195;
  const ID='fpchat:device-id',MARK='fpchat:account200',ROOM='fpchat:room:',LIST='fpchat:active-chats';
  const NICK='fpchat:nick',NAMES='fpchat:room-names',MUTE='fpchat:room-mute',PENDING='fpchat:chat-request-pending-rooms:v1';
  const LOCAL_ONLY='fpchat:account-local-rooms200';
  const AVATAR='fpchat:avatar200',FAVORITES='fpchat:favorites200',CONTACTS='fpchat:contacts200';
  const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const read=k=>localStorage.getItem(k),json=(k,def)=>JSON.parse(read(k)||JSON.stringify(def));
  const fail=message=>{throw Error(message);};
  const format=data=>{
    let text='';const bytes=new Uint8Array(data);
    for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(text).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  };
  const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  const secret=()=>format(random(32));
  async function proof(secret){
    if(!/^[a-zA-Z0-9_-]{43}$/.test(secret)||format(decode(secret))!==secret)fail('RECOVERY');
    return format(await crypto.subtle.digest('SHA-256',enc.encode('FPChat recovery 200/'+secret)));
  }
  async function answerKey(answer,salt){
    const text=answer.normalize('NFKC').trim().replace(/\s+/gu,' ');
    const key=await crypto.subtle.importKey('raw',enc.encode(text),'PBKDF2',false,['deriveBits']);
    return format(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('FPChat/answer/206/'+salt),
      iterations:600000,hash:'SHA-256'},key,256));
  }
  const aes=raw=>crypto.subtle.importKey('raw',decode(raw),'AES-GCM',false,['encrypt','decrypt']);
  async function seal(raw,context,plain){
    const key=typeof raw==='string'?await aes(raw):raw,iv=random(12);
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(context)},key,enc.encode(JSON.stringify(plain)));
    return format(iv)+'.'+format(encrypted);
  }
  async function open(raw,context,packed){
    try{
      const key=typeof raw==='string'?await aes(raw):raw;
      const [iv,data]=packed.split('.');
      return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:enc.encode(context)},key,decode(data))));
    }catch{fail('DECRYPT');}
  }
  const PUSH218='fpchat:pending-push218';
  function readPush218(){
    try{
      const p=JSON.parse(sessionStorage.getItem(PUSH218)||'null');
      if(p&&p.until>Date.now()&&p.account===read(MARK)&&p.principal===read(ID))return p;
      sessionStorage.removeItem(PUSH218);
    }catch{}
    return null;
  }
  function rememberPush218(value){
    if(!value||!['open-chat','open-system','open-group230'].includes(value.type))return null;
    const room=value.type==='open-chat'?String(value.roomId||''):null;
    const groupId=value.type==='open-group230'?String(value.groupId||''):null;
    if(value.type==='open-group230'&&!/^[0-9a-f-]{36}$/i.test(groupId))return null;
    if(room&&!/^[A-Z0-9]{16}$/.test(room)||value.type==='open-chat'&&!room)return null;
    const eventId=Number(value.systemEventId),messageId=Number(value.messageId);
    if(value.type==='open-system'&&(!Number.isSafeInteger(eventId)||eventId<=0))return null;
    // A linked room may use an older participant ID rather than the account principal.
    let roomDevice=null;try{roomDevice=room?json(ROOM+room,{}).deviceId:null;}catch{}
    if(value.recipient218&&value.recipient218!==read(ID)&&value.recipient218!==roomDevice)return null;
    if(!read(ID))return null;
    const p={type:value.type,roomId:room,...(groupId?{groupId}:{}),messageId:Number.isSafeInteger(messageId)&&messageId>0?messageId:null,
      systemEventId:Number.isSafeInteger(eventId)&&eventId>0?eventId:null,refType:value.refType||null,refId:value.refId||null,
      account:read(MARK),principal:read(ID),recipient218:value.recipient218||null,until:Date.now()+15*60000,nonce:crypto.randomUUID()};
    try{sessionStorage.setItem(PUSH218,JSON.stringify(p));return p;}catch{return null;}
  }
  function clearPush218(p){
    if(!p||readPush218()?.nonce===p.nonce)sessionStorage.removeItem(PUSH218);
  }
  function capturePush218(){
    const url=new URL(location.href),recipient218=new URLSearchParams(url.hash.slice(1)).get('fpPushRecipient');
    const roomId=url.pathname.match(/^\/chat\/([A-Z0-9]{16})$/)?.[1];
    const systemEventId=url.searchParams.get('systemEvent');
    const groupId=url.searchParams.get('group230');
    const value=groupId?{type:'open-group230',groupId,messageId:url.searchParams.get('groupMessage230'),recipient218}:roomId&&url.searchParams.get('push')==='1'?{type:'open-chat',roomId,messageId:url.searchParams.get('messageId'),recipient218}:
      systemEventId?{type:'open-system',systemEventId,recipient218}:null;
    if(!value)return null;
    const old=readPush218();
    if(old&&old.type===value.type&&old.roomId===(value.roomId||null)&&(old.groupId||null)===(value.groupId||null)&&old.messageId===(Number(value.messageId)||null)&&old.systemEventId===(Number(value.systemEventId)||null))return old;
    return rememberPush218(value);
  }
  // The exclusive PIN document can accept the intent but cannot open
  // private content. After successful unlock, the app boot consumes it.
  if(location.pathname==='/account'&&new URLSearchParams(location.search).get('mode')==='unlock'&&'serviceWorker' in navigator){
    navigator.serviceWorker.addEventListener('message',event=>{
      const p=rememberPush218(event.data);
      event.ports?.[0]?.postMessage({accepted:!!p});
    });
  }
  function cleanPushUrl218(){
    const url=new URL(location.href);
    for(const key of ['push','messageId','systemEvent','group230','groupMessage230'])url.searchParams.delete(key);
    if(new URLSearchParams(url.hash.slice(1)).has('fpPushRecipient'))url.hash='';
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  }
  function deviceMetadata218(){
    return {mode:window.matchMedia?.('(display-mode: standalone)')?.matches||navigator.standalone===true?'pwa':'browser',
      tablet:/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1,
      build:String(window.FPBoot152?.version?.()?.build||document.querySelector('script[src*="account-core200.js"]')?.src.match(/[?&]v=([\d.]+)/)?.[1]||'')};
  }
  async function api(path,body={},signal=null,onProgress=null){
    if(['me','register','claim','accounts204/resume'].includes(path))body={...body,device218:deviceMetadata218()};
    const long=path==='groups230/attachment/upload'||path==='groups230/attachment/get'||path==='avatar-original206'||body.original206===true||typeof body.original206==='string'||typeof body.original206==='object';
    const controller=new AbortController(),cancel=()=>controller.abort();
    const timer=setTimeout(cancel,long?90000:20000);
    if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});
    try{
      if(path==='groups230/attachment/upload'&&onProgress&&window.FPNetwork171?.upload){
        const xhr=await window.FPNetwork171.upload({url:'/api/accounts200/'+path,body:JSON.stringify(body),
          headers:{'Content-Type':'application/json'},signal:controller.signal,onProgress,responseType:'json'});
        if(xhr.status<200||xhr.status>=300||!xhr.response?.ok)fail(xhr.response?.code||'NETWORK');
        return xhr.response;
      }
      const res=await fetch('/api/accounts200/'+path,{method:'POST',cache:'no-store',credentials:'same-origin',referrerPolicy:'strict-origin',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:path==='activity218',signal:controller.signal});
      const data=await res.json().catch(()=>null);
      if(data?.code==='ACCOUNT_ORIGIN'&&data.reason)fail('ACCOUNT_ORIGIN_'+data.reason);
      if(!res.ok||!data?.ok)fail(data?.code||'NETWORK');
      return data;
    }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
  }
  const platform=()=>/iPhone/i.test(navigator.userAgent)?'iPhone':/iPad/i.test(navigator.userAgent)?'iPad':
    /Android/i.test(navigator.userAgent)?'Android':/Windows/i.test(navigator.userAgent)?'Windows':/Mac/i.test(navigator.userAgent)?'Mac':'Браузер';
  // The local wrapping CryptoKey is non-extractable and excluded from file exports.
  async function store(action,value){
    const db=await new Promise((ok,no)=>{
      const r=indexedDB.open('fpchat-device200',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('device');
      r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);
    });
    try{return await new Promise((ok,no)=>{
      const tx=db.transaction('device',['get','park-list','park-get'].includes(action)?'readonly':'readwrite'),obj=tx.objectStore('device');
      const r=action==='get'?obj.get('session'):action==='clear'?obj.delete('session'):
        action==='park-list'?obj.getAll():action==='park-get'?obj.get('park:'+value):
        action==='park-delete'?obj.delete('park:'+value):action==='park-put'?obj.put(value,'park:'+value.record.session):
        obj.put(value,'session');
      tx.oncomplete=()=>ok(r.result);tx.onabort=()=>no(tx.error);
    });}finally{db.close();}
  }
  async function device(){
    const d=await store('get');
    if(!d||d.account!==read(MARK)||d.principal!==read(ID))fail('LOCKED');
    return {...d,raw:await open(d.key,'device/'+d.account,d.wrapped)};
  }
  const SECURITY204='fpchat:security204',UNLOCK204='fpchat:unlocked204',HIDDEN204='fpchat:hidden204',NAV204='fpchat:nav204';
  const LAST209='fpchat:last-activity209',RETURN209='fpchat:lock-return209';
  let lockArmed209=false,locking209=false,lockTimer209=null,lastWrite209=0,securityRaw209=null,securityCache209=null;
  function securitySettings204(value){
    const normalized=saved=>({...saved,timeout:[0,30,60,300,900].includes(saved.timeout)?saved.timeout:0});
    if(value){
      const previous=securitySettings204(),raw=JSON.stringify(value);
      if(raw!==securityRaw209)localStorage.setItem(SECURITY204,raw);
      securityRaw209=raw;securityCache209=normalized(value);
      if(previous.appLock!==securityCache209.appLock||previous.timeout!==securityCache209.timeout)armDeadline209();
      return securityCache209;
    }
    const raw=read(SECURITY204);
    if(securityCache209&&raw===securityRaw209)return securityCache209;
    securityRaw209=raw;securityCache209=normalized(raw?JSON.parse(raw):{appLock:false,timeout:0});
    return securityCache209;
  }
  function activityAt209(){
    const stored=sessionStorage.getItem(LAST209)??sessionStorage.getItem(HIDDEN204);
    const stamp=Number(stored);
    return stored!==null&&Number.isFinite(stamp)&&stamp>0?stamp:null;
  }
  function markUnlocked204(){
    if(locking209)return;
    if(read(MARK)){
      sessionStorage.setItem(UNLOCK204,read(MARK));
      sessionStorage.setItem(LAST209,String(Date.now()));lastWrite209=Date.now();
    }
    sessionStorage.removeItem(HIDDEN204);
    armDeadline209();
    reportActivity218();
  }
  function shouldLock204(security=securitySettings204()){
    if(!read(MARK)||!security.appLock)return false;
    if(sessionStorage.getItem(UNLOCK204)!==read(MARK))return true;
    const last=activityAt209();
    return security.timeout>0&&last!==null&&Date.now()-last>=security.timeout*1000;
  }
  function rememberLockReturn209(){
    // Only restore an authorized local room for the same account. Never use
    // an arbitrary URL or an old room from another account/browser session.
    let room='';
    try{room=typeof state!=='undefined'?String(state.roomId||''):'';}catch{}
    if(!room)room=location.pathname.match(/^\/chat\/([A-Z0-9]{16})$/)?.[1]||'';
    const prior=sessionStorage.getItem(RETURN209);
    if(/^[A-Z0-9]{16}$/.test(room)&&read(ROOM+room)){
      sessionStorage.setItem(RETURN209,JSON.stringify({account:read(MARK),room}));
    }else if(!prior||location.pathname!=='/account')sessionStorage.removeItem(RETURN209);
  }
  function lockReturn209(){
    let saved;try{saved=JSON.parse(sessionStorage.getItem(RETURN209)||'null');}catch{}
    sessionStorage.removeItem(RETURN209);
    if(readPush218())return '/';
    return saved?.account===read(MARK)&&/^[A-Z0-9]{16}$/.test(saved.room)&&read(ROOM+saved.room)?'/chat/'+saved.room:'/';
  }
  function lockNow209(security=securitySettings204()){
    if(locking209||!shouldLock204(security))return false;
    locking209=true;clearTimeout(lockTimer209);lockTimer209=null;
    capturePush218();rememberLockReturn209();
    document.documentElement.classList.add('fp-lock204-pending');
    sessionStorage.removeItem(UNLOCK204);
    // The existing exclusive, server-verified lock screen remains the owner.
    location.replace('/account?mode=unlock');return true;
  }
  function armDeadline209(){
    clearTimeout(lockTimer209);lockTimer209=null;
    if(!lockArmed209||locking209||!read(MARK)||!securitySettings204().appLock)return;
    if(shouldLock204()){lockTimer209=setTimeout(lockNow209,0);return;}
    const timeout=securitySettings204().timeout;
    if(!timeout)return; // 0 = unlimited inactivity, not immediate lock.
    let last=activityAt209();
    if(last===null){last=Date.now();sessionStorage.setItem(LAST209,String(last));}
    lockTimer209=setTimeout(()=>{
      lockTimer209=null;if(!lockNow209())armDeadline209();
    },Math.max(0,last+timeout*1000-Date.now()));
  }
  function navigateAccount204(path){
    const url=new URL(path,location.origin);
    if(url.origin!==location.origin||url.pathname!=='/account')fail('INVALID');
    if(read(MARK)&&!shouldLock204())
      sessionStorage.setItem(NAV204,JSON.stringify({account:read(MARK),path:url.pathname+url.search,until:Date.now()+5000}));
    location.assign(url.pathname+url.search);
  }
  function consumeNavigation204(){
    // Existing one-use navigation marker is consumed, but a navigation is
    // no longer proof of activity and must never reset the idle deadline.
    sessionStorage.removeItem(NAV204);
  }
  let activitySent218=0,activityBusy218=false;
  function reportActivity218(){
    if(activityBusy218||Date.now()-activitySent218<60000||document.hidden||!read(MARK)||shouldLock204())return;
    activityBusy218=true;
    device().then(d=>api('activity218',{session:d.session})).then(()=>{activitySent218=Date.now();}).catch(()=>{}).finally(()=>{activityBusy218=false;});
  }
  function armLock204(){
    if(lockArmed209||!read(MARK))return;
    lockArmed209=true;
    if(activityAt209()===null)sessionStorage.setItem(LAST209,String(Date.now()));
    const activity=e=>{
      if(!e.isTrusted||document.hidden||!read(MARK))return;
      const security=securitySettings204(),now=Date.now();
      if(!locking209&&!shouldLock204(security)&&!['pointermove','touchmove'].includes(e.type))reportActivity218();
      if(!locking209&&(!security.appLock||((e.type==='pointermove'||e.type==='touchmove')&&now-lastWrite209<300)))return;
      if(locking209||lockNow209(security)){
        if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();return;
      } // A late event must not revive an expired session or dispatch an action.
      if(!security.timeout)return;
      sessionStorage.setItem(LAST209,String(now));lastWrite209=now;
      sessionStorage.removeItem(HIDDEN204);
      if(lockTimer209===null)armDeadline209(); // the existing timer rechecks last activity
    };
    for(const type of ['pointerdown','pointermove','touchstart','touchmove','keydown','wheel','input','click'])
      document.addEventListener(type,activity,{capture:true,passive:false});
    const resume=()=>{if(!document.hidden&&!lockNow209())armDeadline209();};
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('focus',resume);
    window.addEventListener('pageshow',resume);
    window.addEventListener('pagehide',()=>{clearTimeout(lockTimer209);lockTimer209=null;});
    window.addEventListener('storage',e=>{if(e.key===SECURITY204)armDeadline209();});
    armDeadline209();
  }
  const profileKey204=k=>k.startsWith('fpchat:')||k==='lastSelectedRoomId';
  function profileEntries204(){return Object.keys(localStorage).filter(profileKey204).map(k=>[k,read(k)]);}
  // A welcome screen is read-only. An active, orphaned, parked or migrating
  // profile is never classified as an empty browser merely because its ID is absent.
  async function emptyBrowser205(){
    const emptyLocal=()=>!matchMedia('(display-mode: standalone)').matches&&navigator.standalone!==true&&
      !Object.keys(localStorage).some(k=>profileKey204(k)&&k!=='fpchat:theme'&&k!=='fpchat:pwa-installed');
    try{
      if(!emptyLocal())return false;
      const records=await store('park-list');
      return Array.isArray(records)&&!records.length&&emptyLocal();
    }catch{return false;}
  }
  function clearProfile204(){
    for(const k of Object.keys(localStorage))if(profileKey204(k))localStorage.removeItem(k);
    sessionStorage.removeItem(UNLOCK204);sessionStorage.removeItem(HIDDEN204);sessionStorage.removeItem(NAV204);sessionStorage.removeItem(LAST209);sessionStorage.removeItem(RETURN209);clearPush218();
  }
  async function parked204(){
    const local=(await store('park-list')).filter(x=>x?.record?.session&&x?.snapshot);
    if(!local.length)return {local,available:[]};
    const {sessions}=await api('accounts204/list',{sessions:local.map(x=>x.record.session)});
    return {local,available:local.filter(x=>sessions.some(y=>y.id===x.record.session&&y.account===x.record.account&&y.principal===x.record.principal))};
  }
  async function stagePark204(){
    await sync();
    const record=await store('get');
    if(!record||record.account!==read(MARK))fail('LOCKED');
    const existing=(await store('park-list')).filter(x=>x?.record?.session&&x?.snapshot);
    if(existing.length>=19)fail('RATE_LIMIT');
    const entries=profileEntries204();
    const snapshot=await seal(record.key,'park204/'+record.session,entries);
    await store('park-put',{record,snapshot,nick:read(NICK)||record.login});
    await api('accounts204/park',{session:record.session});
    // If interrupted before this point, the staged encrypted snapshot remains
    // recoverable in the exclusive account document.
    await store('clear');clearProfile204();
  }
  async function restorePark204(saved,head){
    const d=saved.record;
    if(head.session!==d.session||head.account!==d.account||head.principal!==d.principal)fail('LOCKED');
    const entries=await open(d.key,'park204/'+d.session,saved.snapshot);
    if(!Array.isArray(entries)||entries.some(e=>!Array.isArray(e)||e.length!==2||!profileKey204(e[0])||typeof e[1]!=='string'))fail('LOCKED');
    const data=new Map(entries);
    if(data.get(MARK)!==d.account||data.get(ID)!==d.principal)fail('LOCKED');
    // Keep the staged snapshot until the active slot has safely been restored.
    clearProfile204();await store('put',d);
    for(const [k,v] of entries)if(k!==MARK)localStorage.setItem(k,v);
    localStorage.setItem(MARK,d.account);markUnlocked204();
    await store('park-delete',d.session);
  }
  async function resumePark204(saved){
    const head=await api('accounts204/resume',{session:saved.record.session});
    await restorePark204(saved,head);
  }
  async function recoverPark204(){
    const local=(await store('park-list')).filter(x=>x?.record?.session&&x?.snapshot);
    if(!local.length)return false;
    const active=await api('me').catch(e=>{if(e.message==='SESSION_REQUIRED')return null;throw e;});
    if(active){
      const saved=local.find(x=>x.record.session===active.session&&x.record.account===active.account);
      if(saved){
        const stored=await store('get');
        // Parking was interrupted before the server accepted it, or a resume
        // completed but the local slot was not yet installed.
        if(read(MARK)===active.account&&stored?.session===active.session)await store('park-delete',active.session);
        else{await restorePark204(saved,active);return true;}
      }
    }else if(read(MARK)){
      const stored=await store('get');
      const matching=local.find(x=>x.record.account===read(MARK)&&x.record.principal===read(ID)&&(!stored||x.record.session===stored.session));
      if(matching){
        const {sessions}=await api('accounts204/list',{sessions:[matching.record.session]});
        if(sessions.some(x=>x.id===matching.record.session)){
          await store('clear');clearProfile204();return true;
        }
      }
    }
    return false;
  }
  const roomPattern=/^[A-Z0-9]{16}$/i;
  const devicePattern=/^[a-zA-Z0-9._:-]{1,64}$/;
  const validRoom=v=>v&&typeof v.deviceId==='string'&&devicePattern.test(v.deviceId)&&
    typeof v.secret==='string'&&v.secret.length>0&&v.secret.length<=4096&&
    (v.recoveryCode==null||typeof v.recoveryCode==='string');
  // Keep the participant from the original room. Never guess a replacement ID.
  // Local-only rows must survive both the first sign-in and subsequent merges.
  function roomAccess(id,linked,imports){
    const allowed=new Set([id,...linked]),exact=new Map(imports.map(x=>[x.room,x.deviceId]));
    return (room,device)=>allowed.has(device)||exact.get(room)===device;
  }
  function project(linked=[],id=read(ID),imports=[],unavailable=new Set()){
    const allowed=roomAccess(id,linked,imports),data={id,nick:read(NICK)||'',avatar:read(AVATAR)||''};
    const pending=json(PENDING,{}),names=json(NAMES,{}),mute=json(MUTE,{}),list=json(LIST,[]);
    if(!Array.isArray(list)||!pending||typeof pending!=='object'||Array.isArray(pending))fail('INVALID_PROFILE');
    const preference=read(MARK)?json(LOCAL_ONLY,null):null;
    const excluded=new Set(preference?.account===read(MARK)?preference?.rooms:[]);
    const local=new Set(),privateRooms=new Set(),candidates=[],rooms=new Map();
    for(const key of Object.keys(localStorage)){
      if(!key.startsWith(ROOM))continue;
      let info;
      try{info=json(key,null);}catch{info=null;}
      rooms.set(key.slice(ROOM.length),info);
    }
    for(const room of new Set([...rooms.keys(),...Object.keys(pending),...list.map(c=>c?.roomId)])){
      const info=rooms.get(room),waiting=Object.hasOwn(pending,room)?pending[room]:undefined;
      if(typeof room!=='string'||!roomPattern.test(room)||(rooms.has(room)&&!validRoom(info))||
        (waiting!==undefined&&(!validRoom(waiting)||waiting.roomId!==room))||
        (info&&waiting&&(info.deviceId!==waiting.deviceId||info.secret!==waiting.secret))||
        (!info&&(!waiting||list.some(c=>c?.roomId===room)))){
        local.add(room);continue;
      }
      const entry=info||waiting;
      if(info?.mode206==='private'||waiting?.mode206==='private'){
        privateRooms.add(room);local.add(room);continue;
      }
      if(excluded.has(room)||unavailable.has(room)){local.add(room);continue;}
      if(!allowed(room,entry.deviceId)){
        local.add(room);
        const code=info?.recoveryCode||waiting?.recoveryCode;
        candidates.push({deviceId:entry.deviceId,room,code});
        continue;
      }
      if(info){
        data['room/'+room]=info;
        if(names[room])data['name/'+room]=names[room];
        if(mute[room])data['mute/'+room]=true;
      }
      if(waiting)data['pending/'+room]=waiting;
    }
    for(const chat of list)if(data['room/'+chat?.roomId])data['listed/'+chat.roomId]=true;
    for(const [prefix,key] of [['favorite',FAVORITES],['contact',CONTACTS]]){
      for(const room of json(key,[]))if(data['room/'+room])data[prefix+'/'+room]=true;
    }
    return {data,local,candidates,privateRooms};
  }
  const capture=(linked,imports)=>project(linked,read(ID),imports).data;
  function roomPairs(data){
    const pairs=new Map();
    for(const [k,v] of Object.entries(data)){
      const [type,room]=k.split('/');
      if(type==='room'||type==='pending')pairs.set(room,{room,deviceId:v.deviceId});
    }
    return [...pairs.values()];
  }
  async function roomProof(code,salt){
    const digest=await crypto.subtle.digest('SHA-256',enc.encode(code+':'+salt));
    return btoa(String.fromCharCode(...new Uint8Array(digest)));
  }
  function savedCodes(){
    const id=read(ID),codes=new Map();
    function add(room,row){
      if(roomPattern.test(room)&&row?.deviceId===id&&typeof row.recoveryCode==='string'&&row.recoveryCode)codes.set(room,row.recoveryCode);
    }
    try{for(const [room,row] of Object.entries(json(PENDING,{})))add(room,row);}catch{}
    for(const k of Object.keys(localStorage)){
      if(k.startsWith(ROOM))try{add(k.slice(ROOM.length),json(k,null));}catch{}
    }
    return codes;
  }
  async function loginSource(guest,includeOlder){
    const principal=read(ID),codes=savedCodes(),anchor=codes.get(guest.room);
    const proof=anchor?await roomProof(anchor,guest.salt):null;
    const older=[];
    if(includeOlder)for(const {room,salt} of guest.loginHints||[]){
      if(codes.has(room))older.push({room,proof:await roomProof(codes.get(room),salt)});
    }
    return {principal,proof,older};
  }
  async function prepareRegistration(guest){
    const first=project(),guestId=first.data.id,anchor=guest.room;
    let {proof}=await loginSource(guest,false);
    // The room key stays inside the encrypted vault. The server only checks
    // existing memberships. Linking a whole identity still needs its proofs.
    const inspect=[...roomPairs(first.data),...first.candidates.map(({deviceId,room})=>({deviceId,room}))];
    let available=[];
    const incomplete=new Set(first.candidates.filter(x=>!x.code).map(x=>x.deviceId));
    const candidates=first.candidates.filter(x=>!incomplete.has(x.deviceId));
    const pairs=candidates.map(({deviceId,room})=>({deviceId,room}));
    async function verifyRooms(request){
      const hints=await api('legacy/rooms',{...request,rooms:pairs,inspect});
      if(!Array.isArray(hints.available))fail('NETWORK');
      available=hints.available;
      const proofs=[];
      for(const {deviceId,room,salt} of hints.rooms){
        const candidate=candidates.find(x=>x.deviceId===deviceId&&x.room===room);
        if(candidate)proofs.push({deviceId,room,proof:await roomProof(candidate.code,salt)});
      }
      if(!proofs.length)return [];
      const verified=await api('legacy/verify',{...request,rooms:proofs});
      return proofs.filter(x=>verified.rooms.some(r=>r.deviceId===x.deviceId&&r.room===x.room));
    }
    // An unavailable anchor must never authorize the old principal. Independent
    // guests may still prove their own rooms. A network error aborts the preview.
    let detached=!guest.canEnroll||!!(anchor&&!proof),rooms=[];
    if(!detached&&(inspect.length||anchor)){
      try{rooms=await verifyRooms({principal:guestId,proof});}
      catch(e){if(e.message!=='GUEST_PROOF')throw e;detached=true;}
    }
    if(detached){
      proof=null;
      if(inspect.length){
        const {principal,ticket}=await api('fresh');
        rooms=await verifyRooms({principal,ticket});
      }
    }
    if(read(ID)!==guestId)fail('LEGACY_CHANGED');
    const linked=[...new Set(rooms.map(r=>r.deviceId))];
    // The actual new ID is issued at submit time, after the user fills the form.
    const id=detached?null:guestId;
    const permitted=new Map(available.map(x=>[x.room,x.deviceId]));
    const unavailable=new Set(inspect.filter(x=>permitted.get(x.room)!==x.deviceId).map(x=>x.room));
    const {data,local,privateRooms}=project(linked,id,available,unavailable);
    validate(data,id,linked,available);
    const names=json(NAMES,{});
    const retained=Array.from(local,room=>{
      const known=typeof room==='string'&&roomPattern.test(room);
      const name=known&&typeof names[room]==='string'&&names[room].trim();
      return {room,title:name||(known?'Чат '+room.slice(-6):'Запись без номера'),
        reason:privateRooms.has(room)
          ?'Приватная комната без синхронизации':unavailable.has(room)?'Чат недоступен для переноса':'Неполные данные'};
    });
    return {data,proof,rooms,retained,detached,available};
  }

  function selectRegistration(plan,excluded){
    const data={...plan.data};
    const available=new Set(Object.keys(data).filter(k=>/^(room|pending)\//.test(k)).map(k=>k.split('/')[1]));
    const localOnly=[...excluded].filter(room=>available.has(room));
    const skipped=new Set(localOnly);
    for(const k of Object.keys(data))if(skipped.has(k.split('/')[1]))delete data[k];
    // A partially selected secondary ID must not claim the skipped rooms.
    const selected=roomPairs(data),chosen=new Set(selected.map(x=>x.room));
    const partial=new Set(plan.rooms.filter(row=>!chosen.has(row.room)).map(row=>row.deviceId));
    const rooms=plan.rooms.filter(row=>!partial.has(row.deviceId));
    const linked=[...new Set(rooms.map(row=>row.deviceId))];
    validate(data,data.id,linked,plan.available);
    return {data,rooms,selected,localOnly:[...new Set([...localOnly,...(plan.retained||[]).map(x=>x.room).filter(x=>typeof x==='string'&&roomPattern.test(x))])]};
  }

  function validate(data,id,linked=[],imports=[]){
    const allowed=roomAccess(id,linked,imports);
    if(!data||data.id!==id||typeof data.nick!=='string'||typeof data.avatar!=='string'||
      (data.avatar&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{1,90000}$/.test(data.avatar)))fail('INVALID_PROFILE');
    for(const [k,v] of Object.entries(data)){
      if(['id','nick','avatar'].includes(k))continue;
      if(!/^(room|name|mute|pending|listed|favorite|contact)\/[A-Z0-9]{16}$/i.test(k))fail('INVALID_PROFILE');
      if(k.startsWith('room/')||k.startsWith('pending/')){
        if(!validRoom(v)||v.mode206==='private'||!allowed(k.split("/")[1],v.deviceId)||(k.startsWith('pending/')&&v.roomId!==k.slice(8)))fail('INVALID_PROFILE');
      }else if(k.startsWith('name/')?typeof v!=='string':v!==true)fail('INVALID_PROFILE');
    }
  }
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  // Protect each conversation independently. The pending invitation and the
  // active room are two stages of the same credential, never two new keys.
  const roomFields=['room','pending','listed','name','mute','favorite','contact'];
  function compatible(left,right){
    return left.deviceId===right.deviceId && left.secret===right.secret &&
      (!left.recoveryCode||!right.recoveryCode||left.recoveryCode===right.recoveryCode) &&
      (!left.mode206||!right.mode206||left.mode206===right.mode206);
  }
  function merge(base,local,remote,protectedRooms=null){
    const conflicts=protectedRooms||new Set(),merged={...remote};
    const ids=new Set();
    for(const data of [base,local,remote])for(const key of Object.keys(data)){
      if(/^(room|pending)\//.test(key))ids.add(key.split('/')[1]);
    }
    for(const id of ids){
      const room='room/'+id,pending='pending/'+id;
      const records=[local[room],remote[room],local[pending],remote[pending]].filter(Boolean);
      const before=base[room]||base[pending],here=local[room]||local[pending],there=remote[room]||remote[pending];
      const concurrentDelete=before&&((!here&&there&&!equal(there,before))||(!there&&here&&!equal(here,before)));
      if(concurrentDelete||records.some((a,i)=>records.slice(i+1).some(b=>!compatible(a,b))))conflicts.add(id);
    }
    if(!protectedRooms&&conflicts.size)fail('ROOM_CONFLICT');
    for(const k of new Set([...Object.keys(local),...Object.keys(base)])){
      if(conflicts.has(k.split('/')[1])||equal(local[k],base[k]))continue;
      if(k.startsWith('room/')&&local[k]&&remote[k]&&!equal(local[k],remote[k])){
        const here=local[k],there=remote[k];
        const entry={...there};
        for(const field of Object.keys(here)){
          if(!equal(here[field],base[k]?.[field])||!Object.hasOwn(there,field))entry[field]=here[field];
        }
        if(here.recoveryCode||there.recoveryCode)entry.recoveryCode=here.recoveryCode||there.recoveryCode;
        if(here.mode206||there.mode206)entry.mode206=here.mode206||there.mode206;
        merged[k]=entry;
      }else if(Object.hasOwn(local,k))merged[k]=local[k];else delete merged[k];
    }
    for(const id of ids)if(!conflicts.has(id)){
      const room='room/'+id,pending='pending/'+id;
      if(merged[room]){
        // Promotion may already have removed the pending row on either device.
        const code=local[pending]?.recoveryCode||remote[pending]?.recoveryCode;
        if(!merged[room].recoveryCode&&code)merged[room]={...merged[room],recoveryCode:code};
        delete merged[pending];
      }
    }
    for(const k of Object.keys(merged))if(/^(name|mute|listed|favorite|contact)\//.test(k)&&!merged['room/'+k.split('/')[1]])delete merged[k];
    return merged;
  }
  function apply(data,{fresh=false,linked=[],imports=[],conflicts=new Set()}={}){
    validate(data,data.id,linked,imports);
    const local=fresh?new Set():project(linked,data.id,imports).local;
    if(conflicts.size){
      // The full encrypted vault keeps the server copy. Leave each conflicting
      // local row, preference and pending invitation untouched on this device.
      data={...data};
      for(const id of conflicts){
        local.add(id);
        for(const field of roomFields)delete data[field+'/'+id];
      }
    }
    for(const room of local)if(data['room/'+room]||data['pending/'+room])fail('ROOM_CONFLICT');
    const snapshot=C.snapshot(localStorage),entries=fresh?new Map():new Map(snapshot);
    const existing=new Map((fresh?[]:json(LIST,[])).filter(Boolean).map(c=>[c.roomId,c]));
    const names={},mute={},pending={},chats=[],favorites=[],contacts=[];
    for(const k of entries.keys())if(k.startsWith(ROOM)||k==='fpchat:profile-setup:v1')entries.delete(k);
    for(const [k,v] of Object.entries(data)){
      const [type,room]=k.split('/');
      if(type==='room')entries.set(ROOM+room,JSON.stringify(v));
      if(type==='listed'){
        const info=data['room/'+room];
        chats.push({unread:0,lastActivity:0,...existing.get(room),roomId:room,mode206:info?.mode206,expires206:info?.expires206});
      }
      if(type==='name')names[room]=v;
      if(type==='mute')mute[room]=true;
      if(type==='pending')pending[room]=v;
      if(type==='favorite')favorites.push(room);
      if(type==='contact')contacts.push(room);
    }
    entries.set(ID,data.id);entries.set(NICK,data.nick);
    for(const [key,value] of [[LIST,chats],[NAMES,names],[MUTE,mute],[PENDING,pending]])entries.set(key,JSON.stringify(value));
    const bundle={schema:C.SCHEMA,entries:[...entries]};
    if(local.size){
      C.replaceAccountPart(localStorage,bundle,snapshot,local);
      for(const [key,arr] of [[FAVORITES,favorites],[CONTACTS,contacts]]){
        for(const room of json(key,[]))if(local.has(room))arr.push(room);
      }
    }else C.replaceProfile(localStorage,bundle,snapshot);
    localStorage.setItem(AVATAR,data.avatar);
    localStorage.setItem(FAVORITES,JSON.stringify(favorites));
    localStorage.setItem(CONTACTS,JSON.stringify(contacts));
    if(typeof state!=='undefined'){
      const previousRooms=state.chats.map(c=>c.roomId);
      state.nick=data.nick;state.roomNames=json(NAMES,{});state.roomMute=json(MUTE,{});state.chats=json(LIST,[]);
      for(const roomId of previousRooms)if(!read(ROOM+roomId)){window.FPChatAvatars206?.forgetRoom(roomId);window.FPMessageStore172?.releaseRoom(roomId);if(typeof roomKeyCache!=='undefined')roomKeyCache.delete(roomId);}
      renderChats();
      if(state.ws?.catalog206)window.sendClientState?.();
    }
  }
  const vaultContext=id=>'FPChat/vault/200/'+id;
  async function remember(result,raw,fresh,registration=null){
    const data=await open(raw,vaultContext(result.principal),result.vault);
    validate(data,result.principal,result.linked,result.imports);
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const wrapped=await seal(key,'device/'+result.account,raw);
    const d={key,wrapped,principal:result.principal,account:result.account,session:result.session,
      version:result.version,base:result.vault,login:result.login};
    await store('put',d);
    if(registration){
      const install=registration.clean?C.installCleanAccount:C.installAccountKeepingRooms;
      try{install(localStorage,registration.before,result.account,result.principal,data.nick,data.avatar,registration.localOnly);}
      catch(e){await store('clear').catch(()=>{});throw e;}
      return;
    }
    if(fresh)apply(data,{fresh:result.principal!==read(ID),linked:result.linked,imports:result.imports});
    localStorage.setItem(MARK,result.account);markUnlocked204();
    localStorage.setItem(NICK,data.nick);
    localStorage.setItem(AVATAR,data.avatar);
  }
  let running=null,lastConflicts=[],syncedAvatar203=null,avatarReconciled203=false,avatarChecking203=null,avatarGeneration203=0;
  async function syncOnce(){
    const d=await device(),{raw,...record}=d;
    const head=await api('me',{version:d.version});
    if(head.account!==d.account||head.session!==d.session)fail('SESSION_REQUIRED');
    if(head.security204)securitySettings204(head.security204);
    const ctx=vaultContext(d.principal);
    const base=await open(raw,ctx,d.base),remote=head.vault?await open(raw,ctx,head.vault):base;
    validate(remote,d.principal,head.linked,head.imports);
    const {data:local,local:retained}=project(head.linked,read(ID),head.imports);
    const conflicts=new Set();
    // Advancing the vault version for an unrelated change must not turn a
    // simultaneous delete/edit into an upload on the next device sync.
    for(const id of d.conflicts||[]){
      const present=data=>!!(data['room/'+id]||data['pending/'+id]);
      if(present(local)!==present(remote))conflicts.add(id);
    }
    for(const room of retained){
      if(['room/','pending/'].some(k=>base[k+room]||remote[k+room]))conflicts.add(room);
    }
    const next=merge(base,local,remote,conflicts);
    validate(next,d.principal,head.linked,head.imports);
    let version=head.version,packed=head.vault||d.base;
    if(!equal(next,remote)){
      packed=await seal(raw,ctx,next);
      version=(await api('vault',{version,vault:packed})).version;
    }
    const isolated=[...conflicts].sort();
    if(version!==d.version||!equal(isolated,d.conflicts||[])){
      if(read(MARK)!==d.account||!equal(capture(head.linked,head.imports),local))fail('SYNC_CONFLICT');
      if(version!==d.version&&!equal(local,next))apply(next,{linked:head.linked,imports:head.imports,conflicts});
      await store('put',{...record,version,base:packed,conflicts:isolated});
    }
    for(const room of conflicts)retained.add(room);
    lastConflicts=[...conflicts];
    syncedAvatar203={account:d.account,version,login:head.login,photo:next.avatar};
    return {...head,localCount:retained.size,conflicts:lastConflicts};
  }
  function sync(){
    if(!running){
      const run=async()=>{
        for(let i=0;i<3;i++){
          try{return await syncOnce();}catch(e){if(e.message!=='SYNC_CONFLICT'||i===2)throw e;}
        }
      };
      running=(navigator.locks?navigator.locks.request('fpchat-sync200',run):run()).finally(()=>{running=null;});
    }
    return running;
  }
  // One device-list presentation and revoke flow for the app settings and the
  // exclusive account document. The host supplies its own DOM and navigation.
  const idleOptions218=[[7,'1 неделя'],[30,'1 месяц'],[90,'3 месяца'],[180,'6 месяцев']];
  const recent218=(info,d)=>Date.now()-info.devices.find(x=>x.id===info.session)?.created<86400000&&d.id!==info.session&&d.created<=info.devices.find(x=>x.id===info.session)?.created;
  const deviceError218=e=>({DEVICE_TRUST_REQUIRED:'На новом устройстве в первые 24 часа нужен ранее созданный ключ доступа. Иначе завершите сеанс с прежнего устройства.',DEVICE_POLICY_CONFIRM:'Подтвердите завершение неактивных сеансов.',PIN_INVALID:'Неверный PIN-код.',PIN_LOCKED:'PIN-код заблокирован. Используйте пароль или ключ доступа.',CREDENTIALS:'Неверный пароль.',NO_SESSION:'Сеанс уже завершён.',DEVICE_NAME:'Введите название от 1 до 48 символов.',STEP_UP:'Подтверждение истекло. Повторите попытку.',PASSWORD_LENGTH:'Введите пароль аккаунта.'}[e?.message]||'Не удалось выполнить действие. Повторите попытку.');
  function proofDialog218(info,binding,restricted,action,current){
    if(restricted&&!info.trustedKeys218)throw Error('DEVICE_TRUST_REQUIRED');
    const sec=info.security204||{};
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');dialog.className='fp-device218-dialog';
      const add=(tag,text,parent=dialog)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;};
      add('h3','Подтвердите действие');
      add('p',restricted?'Для нового устройства требуется ключ доступа, созданный до этого входа.':'Подтвердите действие PIN-кодом, Face ID или паролем аккаунта.');
      const err=add('p','');err.setAttribute('role','alert');
      let busy=false,done=false;
      function finish(){if(done)return;done=true;dialog.close();dialog.remove();resolve();}
      dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)finish();});
      const control=(text,fn,parent=dialog)=>{const b=add('button',text,parent);b.type='button';b.onclick=fn;return b;};
      async function run(getProof){
        if(busy||!current())return;
        busy=true;err.textContent='';for(const b of dialog.querySelectorAll('button'))b.disabled=true;
        try{const proof=await getProof();if(!current()||done)return finish();await action(proof);finish();}
        catch(e){err.textContent=deviceError218(e);if(!current())finish();}
        finally{busy=false;for(const b of dialog.querySelectorAll('button'))b.disabled=false;}
      }
      if((restricted||sec.biometric)&&window.PublicKeyCredential){
        control('Подтвердить ключом доступа / Face ID',()=>run(async()=>{
          if(!window.SimpleWebAuthnBrowser)await new Promise((ok,no)=>{
            const script=document.createElement('script');script.src='/account-assets/webauthn.js';script.onload=ok;script.onerror=no;document.head.append(script);
          });
          const opts=await api('passkey/options',{action:restricted?'devices218-trusted':'devices218',binding});
          const response=await window.SimpleWebAuthnBrowser.startAuthentication({optionsJSON:opts.options});
          return {approval:(await api('passkey/verify',{id:opts.id,response})).approval};
        }));
      }
      if(!restricted){
        if(sec.hasPin&&!sec.pinLocked){
          let value='';const dots=add('div','○ ○ ○ ○');dots.className='fp-device218-dots';
          const keypad=add('div','');keypad.className='fp-device218-pad';
          for(const digit of ['1','2','3','4','5','6','7','8','9','0','⌫']){
            control(digit,()=>{value=digit==='⌫'?value.slice(0,-1):value.length<4?value+digit:value;dots.textContent=Array.from({length:4},(_,i)=>i<value.length?'●':'○').join(' ');if(value.length===4){const pin=value;value='';dots.textContent='○ ○ ○ ○';void run(()=>({pin}));}},keypad);
          }
        }
        const password=add('input','');password.type='password';password.autocomplete='current-password';password.placeholder='Пароль аккаунта';password.setAttribute('aria-label','Пароль аккаунта');
        control('Подтвердить паролем',()=>run(()=>({password:password.value})));
      }
      control('Отмена',finish);document.body.append(dialog);dialog.showModal();
      // A navigation/account change closes the dialog instead of allowing an
      // old screen to act on a new account.
      const watcher=setInterval(()=>{if(done||!current()){clearInterval(watcher);finish();}},250);
    });
  }
  function presentDevices(info,{heading,note,row,button,authorize,reload,current=()=>true,selected=null,openDetails=()=>{},host}){
    const stamp=ts=>new Date(ts).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
    const kind=d=>({phone:'Смартфон',tablet:'Планшет',desktop:'Компьютер'}[d.kind]||'Устройство');
    const mode=d=>d.mode==='pwa'?'Приложение':d.mode==='browser'?'Браузер':'';
    const country=d=>{try{return d.country?new Intl.DisplayNames(['ru'],{type:'region'}).of(d.country):'';}catch{return '';}};
    const meta=d=>[kind(d),d.os,d.browser,mode(d)].filter(Boolean).join(' · ');
    const active=d=>Date.now()-d.seen<120000?'Активен недавно':'Активность · '+stamp(d.seen);
    const execute=(binding,restricted,fn)=>proofDialog218(info,binding,restricted,fn,current);
    const add=(tag,text,parent=host)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
    const target=info.devices.find(d=>d.id===selected);
    if(selected){
      if(!target){note('Сеанс уже завершён.');button('К устройствам',()=>openDetails(null));return;}
      const here=target.id===info.session;
      const r=row(target.label,meta(target),here?'Это устройство':active(target));
      heading('Информация о сеансе');
      note('Вход · '+stamp(target.created));
      note('Последняя активность · '+stamp(target.seen));
      if(target.build)note('Сборка FPChat · '+target.build);
      if(country(target))note('Страна · '+country(target));
      const caption=add('label','Название устройства'),name=add('input','',caption);name.value=target.label;name.maxLength=48;name.autocomplete='off';
      button('Сохранить название',async()=>{await api('devices218/rename',{session:target.id,name:name.value});if(current())await reload(selected);});
      if(!here)button('Завершить сеанс',async()=>{
        if(!current()||!confirm('Завершить сеанс «'+target.label+'»?'))return;
        await execute(target.id,recent218(info,target),async proof=>{await api('revoke',{session:target.id,...proof});if(current())await reload(null);});
      },'danger');
      return;
    }
    button('Подключить новое устройство',authorize,'primary');
    if(info.localCount)note('Только на этом устройстве — '+info.localCount+'. На новое устройство эти записи не перенесутся.');
    const ordered=info.devices.slice().sort((a,b)=>Number(b.id===info.session)-Number(a.id===info.session));
    for(const [i,d] of ordered.entries()){
      if(i===0)heading('Это устройство');
      if(i===1)heading('Другие активные сеансы');
      const r=row(d.label,meta(d),[country(d),d.id===info.session?'Текущий сеанс':active(d)].filter(Boolean).join(' · '));
      r.classList.add('fp-device218-row');
      const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.setAttribute('class','fp-device218-icon');
      const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('d',d.kind==='phone'?'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm3 17h2':d.kind==='tablet'?'M5 2h14v20H5z M11 19h2':'M3 3h18v13H3z M12 16v5 M8 21h8');icon.append(path);r.prepend(icon);
      button('Подробнее',()=>openDetails(d.id),'',r);
    }
    if(ordered.length>1)button('Завершить все остальные сеансы',async()=>{
      if(!current()||!confirm('Отключить все устройства, кроме текущего?'))return;
      await execute('others',ordered.some(d=>recent218(info,d)),async proof=>{await api('revoke-others',proof);if(current())await reload(null);});
    },'danger');
    heading('Автоматически завершать сеансы');
    const select=add('select','');select.setAttribute('aria-label','Если сеанс неактивен');
    for(const [days,label] of idleOptions218){const o=add('option',label,select);o.value=String(days);}
    select.value=String(info.idleDays218||90);
    note('Если устройство не использовалось выбранный срок. Фоновая синхронизация и push не продлевают сеанс.');
    button('Применить',async()=>{
      const days=Number(select.value),previous=info.idleDays218||90;
      if(days===previous)return;
      if(days<previous&&!confirm('Сократить срок неактивности? Сеансы, превысившие новый срок, будут завершены.'))return;
      await execute('policy:'+days,days<previous&&ordered.some(d=>recent218(info,d)),async proof=>{
        await api('devices218/policy',{days,confirmExpired:days<previous,...proof});if(current())await reload(null);
      });
    });
  }
  const deviceLabel=()=>platform()+' · '+(/Edg\//.test(navigator.userAgent)?'Edge':/Firefox/.test(navigator.userAgent)?'Firefox':/Chrome|CriOS/.test(navigator.userAgent)?'Chrome':'Safari');
  // A publication can be repaired only after the existing encrypted vault
  // has synchronized, and only from its current avatar. Never upload a hidden
  // avatar or restore an explicitly deleted server publication.
  function reconcileAvatar203(){
    const snapshot=syncedAvatar203,generation=avatarGeneration203;
    if(avatarReconciled203||!snapshot||snapshot.account!==read(MARK)||snapshot.photo!==(read(AVATAR)||''))return;
    if(avatarChecking203)return avatarChecking203;
    const current=()=>generation===avatarGeneration203&&read(MARK)===snapshot.account&&syncedAvatar203?.version===snapshot.version&&(read(AVATAR)||'')===snapshot.photo;
    avatarChecking203=(async()=>{
      const {card}=await api('card-settings');
      if(!current())return;
      let resolved=card;
      if(snapshot.photo&&!card.photo&&card.photoState==='legacy'&&(card.revision===0||card.photoScope!=='none')){
        resolved=(await api('avatar-bootstrap201',{photo:snapshot.photo,version:snapshot.version})).card;
        if(!current())return;
        if(!resolved.photo&&resolved.photoState==='legacy')return;
      }
      const authoritative=resolved.photo|| (resolved.photoState==='deleted'?'':null);
      if(authoritative!==null&&authoritative!==snapshot.photo){
        if(authoritative)localStorage.setItem(AVATAR,authoritative);else localStorage.removeItem(AVATAR);
        await sync();
      }
      avatarReconciled203=true;
    })().catch(()=>{}).finally(()=>{
      avatarChecking203=null;
      if(generation!==avatarGeneration203)queueMicrotask(reconcileAvatar203);
    });
    return avatarChecking203;
  }
  function avatarPublicationChanged203(username){
    if(!syncedAvatar203||syncedAvatar203.account!==read(MARK)||syncedAvatar203.login!==username)return;
    avatarReconciled203=false;avatarGeneration203++;
    window.dispatchEvent(new Event('fpchat:account-change'));
  }
  async function boot(){
    capturePush218();
    if(!read(MARK))return true;
    if(shouldLock204()){lockNow209();return false;}
    try{await sync();if(shouldLock204()){lockNow209();return false;}void reconcileAvatar203();}
    catch(e){
      if(['SESSION_REQUIRED','LOCKED','DECRYPT'].includes(e.message)){location.replace('/account?mode=locked');return false;}
      // A transient API failure is not a logged-out account. Keep the last
      // local vault and retry on the existing resume/update path.
      if(!navigator.onLine||['TimeoutError','TypeError'].includes(e.name)||['NETWORK','RATE_LIMIT','SYNC_CONFLICT'].includes(e.message))return true;
      location.replace('/account');return false;
    }
    return true;
  }
  function start(){
    armLock204();
    if(!read(MARK)){
      for(const [name,mode] of [['emptyAccount200','register'],['emptyLogin200','login']]){
        const b=document.getElementById(name);
        if(b){b.hidden=false;b.onclick=()=>location.assign('/account?mode='+mode);}
      }
      const id=read(ID)||getOrCreateDeviceId();
      api('guest',{principal:id}).then(info=>{
        if(info.registered&&!read(MARK)&&id===read(ID))location.replace('/account?mode=login');
      }).catch(e=>{if(e.message==='ALREADY_SIGNED_IN'&&!read(MARK))location.replace('/account');});
      return;
    }
    let timer,leaving=false;
    function showStatus(){
      let a=document.getElementById?.('fp-sync-warning200');
      if(!lastConflicts.length){a?.remove();return;}
      if(!a){
        a=document.createElement('a');a.href='/account';a.id='fp-sync-warning200';
        document.querySelector('.chat-list-top')?.after(a);
      }
      a.textContent='Чатов с разными данными — '+lastConflicts.length+' · Подробнее';
    }
    showStatus();
    function update(){
      if(leaving||document.hidden)return;
      sync().then(()=>{showStatus();void reconcileAvatar203();}).catch(e=>{
        if(['SESSION_REQUIRED','LOCKED'].includes(e.message)){location.replace('/account?mode=locked');return;}
        if(document.getElementById('fp-sync-warning200'))return;
        const a=document.createElement('a');a.href='/account';a.id='fp-sync-warning200';
        a.textContent='Синхронизация приостановлена · Проверить';
        document.querySelector('.chat-list-top')?.after(a);
      });
    }
    window.addEventListener('fpchat:account-change',()=>{clearTimeout(timer);timer=setTimeout(update,500);});
    window.addEventListener('online',update);
    // Leaving a page fires visibilitychange too. Starting /me on that edge
    // races WebKit's teardown. Local changes remain in storage for resume.
    document.addEventListener('visibilitychange',()=>{
      clearTimeout(timer);
      if(!document.hidden)update();
    });
    window.addEventListener('pagehide',()=>{leaving=true;clearTimeout(timer);});
    window.addEventListener('pageshow',e=>{
      leaving=false;
      if(e.persisted)update();
    });
    window.addEventListener('storage',e=>{if(e.key===MARK||e.key===ID||e.key===null)location.reload();});
    setInterval(()=>{if(!document.hidden)update();},12000);
  }
  let selected='all';
  function filterChats(){
    const groups={all:null,direct:[],private:[],groups:(window.FPGroups230?.listSnapshot()||[]).map(g=>'group230:'+g.id),favorites:[],contacts:[]};
    if(read(MARK)){groups.favorites=json(FAVORITES,[]);}
    for(const chat of state.chats){
      const mode=chat.mode206;
      if(mode==='private'||mode==='private-sync')groups.private.push(chat.roomId);
      else groups.direct.push(chat.roomId);
    }
    if(!groups.private.length&&!groups.groups.length)groups.direct=[];
    if(selected!=='all'&&!groups[selected].length)selected='all';
    let bar=document.getElementById('accountFilters200');
    if(!bar&&(groups.private.length||groups.groups.length||groups.favorites.length||groups.contacts.length)){
      bar=document.createElement('div');bar.id='accountFilters200';
      for(const [id,label] of [['all','Все'],['direct','Чаты'],['private','Комнаты'],['groups','Группы'],['favorites','Избранное'],['contacts','Контакты']]){
        const b=document.createElement('button');b.type='button';b.dataset.group=id;b.textContent=label;
        b.onclick=()=>{selected=id;renderChats();};bar.append(b);
      }
      document.getElementById('emptyChats')?.before(bar);
    }
    if(bar){
      bar.hidden=!groups.private.length&&!groups.groups.length&&!groups.favorites.length&&!groups.contacts.length;
      for(const b of bar.children){
        const id=b.dataset.group;b.hidden=id!=='all'&&!groups[id].length;
        b.setAttribute('aria-pressed',String(id===selected));
      }
    }
    return groups[selected]?new Set(groups[selected]):null;
  }
  function roomActions(room){
    if(!read(MARK))return [];
    return [[FAVORITES,'избранное','избранного']].map(([key,add,remove])=>{
      const has=json(key,[]).includes(room);
      return [has?'Убрать из '+remove:'Добавить в '+add,()=>{
        const set=new Set(json(key,[]));if(has)set.delete(room);else set.add(room);
        localStorage.setItem(key,JSON.stringify([...set]));renderChats();
        window.dispatchEvent(new Event('fpchat:account-change'));
      }];
    });
  }
  window.FPAccount200=Object.freeze({roomActions,filterChats,presentDevices,deviceError218,readPush218,rememberPush218,capturePush218,clearPush218,cleanPushUrl218,deviceLabel,ID,MARK,NICK,AVATAR,FAVORITES,CONTACTS,api,secret,proof,seal,open,
    answerKey,capture,savedCodes,loginSource,prepareRegistration,selectRegistration,validate,vaultContext,device,store,remember,sync,boot,start,platform,read,json,merge,avatarPublicationChanged203,securitySettings204,markUnlocked204,shouldLock204,armLock204,lockReturn209,stagePark204,parked204,resumePark204,recoverPark204,clearProfile204,navigateAccount204,consumeNavigation204,emptyBrowser205});
})();
