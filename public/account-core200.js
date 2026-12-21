/* One encrypted snapshot of key material and shared preferences. Message bodies,
   drafts, read receipts, block lists and participants keep their existing owners. */
(()=>{
  'use strict';
  const C=window.FPDomainMigrationContract195;
  const ID='fpchat:device-id',MARK='fpchat:account200',ROOM='fpchat:room:',LIST='fpchat:active-chats';
  const NICK='fpchat:nick',NAMES='fpchat:room-names',MUTE='fpchat:room-mute',PENDING='fpchat:chat-request-pending-rooms:v1';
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
  async function api(path,body={}){
    const res=await fetch('/api/accounts200/'+path,{method:'POST',cache:'no-store',credentials:'same-origin',referrerPolicy:'strict-origin',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
    const data=await res.json().catch(()=>null);
    if(data?.code==='ACCOUNT_ORIGIN'&&data.reason)fail('ACCOUNT_ORIGIN_'+data.reason);
    if(!res.ok||!data?.ok)fail(data?.code||'NETWORK');
    return data;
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
      const tx=db.transaction('device',action==='get'?'readonly':'readwrite'),obj=tx.objectStore('device');
      const r=action==='get'?obj.get('session'):action==='clear'?obj.clear():obj.put(value,'session');
      tx.oncomplete=()=>ok(r.result);tx.onabort=()=>no(tx.error);
    });}finally{db.close();}
  }
  async function device(){
    const d=await store('get');
    if(!d||d.account!==read(MARK)||d.principal!==read(ID))fail('LOCKED');
    return {...d,raw:await open(d.key,'device/'+d.account,d.wrapped)};
  }
  const roomPattern=/^[A-Z0-9]{16}$/i;
  function capture(){
    const id=read(ID),data={id,nick:read(NICK)||'',avatar:read(AVATAR)||''};
    const pending=json(PENDING,{}),names=json(NAMES,{}),mute=json(MUTE,{});
    for(const key of Object.keys(localStorage)){
      if(!key.startsWith(ROOM))continue;
      const room=key.slice(ROOM.length),info=json(key,null);
      if(!roomPattern.test(room)||!info?.secret||info.deviceId!==id)fail('MIXED_PROFILE');
      data['room/'+room]=info;
      if(names[room])data['name/'+room]=names[room];
      if(mute[room])data['mute/'+room]=true;
    }
    for(const chat of json(LIST,[])){
      if(!data['room/'+chat.roomId])fail('MIXED_PROFILE');
      data['listed/'+chat.roomId]=true;
    }
    for(const [room,info] of Object.entries(pending)){
      if(info.deviceId!==id||!roomPattern.test(room))fail('MIXED_PROFILE');
      data['pending/'+room]=info;
    }
    for(const [prefix,key] of [['favorite',FAVORITES],['contact',CONTACTS]]){
      for(const room of json(key,[]))if(data['room/'+room])data[prefix+'/'+room]=true;
    }
    return data;
  }
  function validate(data,id){
    if(!data||data.id!==id||typeof data.nick!=='string'||typeof data.avatar!=='string'||
      (data.avatar&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{1,90000}$/.test(data.avatar)))fail('INVALID_PROFILE');
    for(const [k,v] of Object.entries(data)){
      if(['id','nick','avatar'].includes(k))continue;
      if(!/^(room|name|mute|pending|listed|favorite|contact)\/[A-Z0-9]{16}$/i.test(k))fail('INVALID_PROFILE');
      if(k.startsWith('room/')||k.startsWith('pending/')){
        if(v?.deviceId!==id||typeof v.secret!=='string'||!v.secret)fail('INVALID_PROFILE');
      }else if(k.startsWith('name/')?typeof v!=='string':v!==true)fail('INVALID_PROFILE');
    }
  }
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function merge(base,local,remote){
    const merged={...remote};
    for(const k of new Set([...Object.keys(local),...Object.keys(base)])){
      if(equal(local[k],base[k]))continue;
      if(k.startsWith('room/')&&!equal(remote[k],base[k])&&!equal(remote[k],local[k]))fail('ROOM_CONFLICT');
      if(Object.hasOwn(local,k))merged[k]=local[k];else delete merged[k];
    }
    for(const k of Object.keys(merged))if(/^(name|mute|listed|favorite|contact)\//.test(k)&&!merged['room/'+k.split('/')[1]])delete merged[k];
    return merged;
  }
  function apply(data,{fresh=false}={}){
    validate(data,data.id);
    const snapshot=C.snapshot(localStorage),entries=fresh?new Map():new Map(snapshot);
    const existing=new Map((fresh?[]:json(LIST,[])).map(c=>[c.roomId,c]));
    const names={},mute={},pending={},chats=[],favorites=[],contacts=[];
    for(const k of entries.keys())if(k.startsWith(ROOM)||k==='fpchat:profile-setup:v1')entries.delete(k);
    for(const [k,v] of Object.entries(data)){
      const [type,room]=k.split('/');
      if(type==='room')entries.set(ROOM+room,JSON.stringify(v));
      if(type==='listed')chats.push(existing.get(room)||{roomId:room,unread:0,lastActivity:0});
      if(type==='name')names[room]=v;
      if(type==='mute')mute[room]=true;
      if(type==='pending')pending[room]=v;
      if(type==='favorite')favorites.push(room);
      if(type==='contact')contacts.push(room);
    }
    entries.set(ID,data.id);entries.set(NICK,data.nick);
    for(const [key,value] of [[LIST,chats],[NAMES,names],[MUTE,mute],[PENDING,pending]])entries.set(key,JSON.stringify(value));
    C.replaceProfile(localStorage,{schema:C.SCHEMA,entries:[...entries]},snapshot);
    localStorage.setItem(AVATAR,data.avatar);
    localStorage.setItem(FAVORITES,JSON.stringify(favorites));
    localStorage.setItem(CONTACTS,JSON.stringify(contacts));
    if(typeof state!=='undefined'){
      state.nick=data.nick;state.roomNames=names;state.roomMute=mute;state.chats=chats;
      renderChats();
    }
  }
  const vaultContext=id=>'FPChat/vault/200/'+id;
  async function remember(result,raw,fresh){
    const data=await open(raw,vaultContext(result.principal),result.vault);
    validate(data,result.principal);
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const wrapped=await seal(key,'device/'+result.account,raw);
    const d={key,wrapped,principal:result.principal,account:result.account,session:result.session,
      version:result.version,base:result.vault,login:result.login};
    await store('put',d);
    if(fresh)apply(data,{fresh:result.principal!==read(ID)});
    localStorage.setItem(MARK,result.account);
    localStorage.setItem(NICK,data.nick);
    localStorage.setItem(AVATAR,data.avatar);
  }
  let running=null;
  async function syncOnce(){
    const d=await device(),{raw,...record}=d;
    const head=await api('me',{version:d.version});
    if(head.account!==d.account||head.session!==d.session)fail('SESSION_REQUIRED');
    const ctx=vaultContext(d.principal);
    const base=await open(raw,ctx,d.base),remote=head.vault?await open(raw,ctx,head.vault):base;
    validate(remote,d.principal);
    const local=capture(),next=merge(base,local,remote);
    validate(next,d.principal);
    let version=head.version,packed=head.vault||d.base;
    if(!equal(next,remote)){
      packed=await seal(raw,ctx,next);
      version=(await api('vault',{version,vault:packed})).version;
    }
    if(version!==d.version){
      if(read(MARK)!==d.account||!equal(capture(),local))fail('SYNC_CONFLICT');
      if(!equal(local,next))apply(next);
      await store('put',{...record,version,base:packed});
    }
    return head;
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
  async function boot(){
    if(!read(MARK))return true;
    try{await sync();}
    catch(e){
      if(['SESSION_REQUIRED','LOCKED','DECRYPT'].includes(e.message)){location.replace('/account?mode=locked');return false;}
      if(!navigator.onLine||['TimeoutError','TypeError'].includes(e.name))return true;
      location.replace('/account');return false;
    }
    return true;
  }
  function start(){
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
    let timer;
    function update(){
      sync().then(()=>{document.getElementById('fp-sync-warning200')?.remove();}).catch(e=>{
        if(['SESSION_REQUIRED','LOCKED'].includes(e.message)){location.replace('/account?mode=locked');return;}
        if(document.getElementById('fp-sync-warning200'))return;
        const a=document.createElement('a');a.href='/account';a.id='fp-sync-warning200';
        a.textContent='Синхронизация приостановлена · Проверить';
        document.querySelector('.chat-list-top')?.after(a);
      });
    }
    window.addEventListener('fpchat:account-change',()=>{clearTimeout(timer);timer=setTimeout(update,500);});
    window.addEventListener('online',update);
    document.addEventListener('visibilitychange',update);
    window.addEventListener('storage',e=>{if(e.key===MARK||e.key===ID||e.key===null)location.reload();});
    setInterval(()=>{if(!document.hidden)update();},12000);
  }
  let selected='all';
  function filterChats(){
    if(!read(MARK))return null;
    const groups={all:null,favorites:json(FAVORITES,[]),contacts:json(CONTACTS,[])};
    if(selected!=='all'&&!groups[selected].length)selected='all';
    let bar=document.getElementById('accountFilters200');
    if(!bar&&(groups.favorites.length||groups.contacts.length)){
      bar=document.createElement('div');bar.id='accountFilters200';
      for(const [id,label] of [['all','Все'],['favorites','Избранное'],['contacts','Контакты']]){
        const b=document.createElement('button');b.type='button';b.dataset.group=id;b.textContent=label;
        b.onclick=()=>{selected=id;renderChats();};bar.append(b);
      }
      document.getElementById('emptyChats')?.before(bar);
    }
    if(bar){
      bar.hidden=!groups.favorites.length&&!groups.contacts.length;
      for(const b of bar.children){
        const id=b.dataset.group;b.hidden=id!=='all'&&!groups[id].length;
        b.setAttribute('aria-pressed',String(id===selected));
      }
    }
    return groups[selected]?new Set(groups[selected]):null;
  }
  function roomActions(room){
    if(!read(MARK))return [];
    return [[FAVORITES,'избранное','избранного'],[CONTACTS,'контакты','контактов']].map(([key,add,remove])=>{
      const has=json(key,[]).includes(room);
      return [has?'Убрать из '+remove:'Добавить в '+add,()=>{
        const set=new Set(json(key,[]));if(has)set.delete(room);else set.add(room);
        localStorage.setItem(key,JSON.stringify([...set]));renderChats();
        window.dispatchEvent(new Event('fpchat:account-change'));
      }];
    });
  }
  window.FPAccount200=Object.freeze({roomActions,filterChats,ID,MARK,NICK,AVATAR,FAVORITES,CONTACTS,api,secret,proof,seal,open,
    capture,validate,vaultContext,device,store,remember,sync,boot,start,platform,read,json,merge});
})();
