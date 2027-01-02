// Shared presentation for the settings, username and room information screens.
// All room actions use the existing chat, account, block and media owners.
(()=>{
'use strict';
const icons={
  copy:'M8 8h12v13H8zM16 5V3H4v13h1',
  share:'M12 16V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2',
  qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4h-4M14 19v2M21 14v.2',
  pen:'m4 16-1 5 5-1L21 7l-4-4zM14 6l4 4',
  chat:'M21 11a9 8 0 0 1-9 8 11 11 0 0 1-4-.8l-5 2 1.5-5A8 8 0 0 1 3 11a9 8 0 1 1 18 0Z',
  bell:'M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 20q2 3 4 0',
  muted:'m3 3 18 18M8 4a6 6 0 0 1 10 5v4M6 7c0 8-3 8-3 10h13M10 20q2 3 4 0',
  media:'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M15 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  menu:'M3 6h18M3 12h18M3 18h18',
  more:'M5 12h.1M12 12h.1M19 12h.1',
  person:'M16 21v-2a6 5 0 0 0-6-5H8a6 5 0 0 0-6 5v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M19 8v6m-3-3h6',
  check:'m4 12 5 5L20 6',
  star:'m12 3 3 6 6.5 1-4.8 4.6 1.2 6.5-5.9-3-5.9 3 1.2-6.5L2.5 10 9 9Z',
  block:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM6 6l12 12',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
  close:'M6 6l12 12M18 6 6 18',
  back:'M20 12H4m7-7-7 7 7 7',
  settings:'M4 7h6m6 0h4M4 17h1m6 0h9M16 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM11 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  link:'m10 14 4-4M8 11l-3 3a4 4 0 1 0 5 6l4-4M16 13l3-3a4 4 0 1 0-5-6l-4 4',
  key:'M14 11a5 5 0 1 0-2-3L3 17v4h4v-3h3z',
  plus:'M12 4v16M4 12h16'
};
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
const icon=name=>{
  const n=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(n.namespaceURI,'path');
  n.setAttribute('class','p-icon206');n.setAttribute('aria-hidden','true');n.setAttribute('viewBox','0 0 24 24');
  p.setAttribute('d',icons[name]);if(name==='more')p.setAttribute('stroke-width','4');
  n.append(p);return n;
};
function button(name,text,fn,cls='p-btn206'){
  const n=el('button',cls);n.type='button';n.setAttribute('aria-label',text);
  n.append(icon(name),el('span','',text));n.onclick=fn;return n;
}
function clickable(n,label,fn){
  n.tabIndex=0;n.setAttribute('role','button');n.setAttribute('aria-label',label);
  n.onclick=fn;n.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();n.click();}};
}
function dialog(title){
  const d=el('dialog','profile-dialog206'),h=el('header');
  const exit=button('close','Закрыть',()=>d.close(),'p-x206');
  d.setAttribute('aria-label',title);h.append(el('strong','',title),exit);d.append(h);
  d.onclick=e=>{if(e.target===d&&e.clientY<d.getBoundingClientRect().top)d.close();};
  document.body.append(d);
  const release=window.FPLayer173?.claim('modal','profile-action206');
  d.onclose=()=>{release?.();d.remove();};d.showModal();return d;
}
// Do not let an Escape on a photo or QR also close the profile beneath it.
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.querySelector('dialog.profile-dialog206[open]'))e.stopImmediatePropagation();
},true);
function toast(text){
  document.querySelector('.p-toast206')?.remove();
  const t=el('div','p-toast206',text);t.setAttribute('role','status');
  (document.querySelector('dialog.profile-dialog206[open]')||document.body).append(t);setTimeout(()=>t.remove(),2400);
}
const profileUrl=name=>location.origin+'/?profile='+encodeURIComponent(name);
async function copy(text){
  try{await navigator.clipboard.writeText(text);toast('Скопировано');}
  catch{const d=dialog('Скопируйте вручную'),input=el('input');input.value=text;input.readOnly=true;d.append(input);input.select();}
}
// Build 200.6: инициалы и отрисовка лица имеют единственного владельца — FPChatAvatars206.
const paint=(n,name,src='')=>window.FPChatAvatars206.paint(n,name,src);
function zoom(n,label,scope){void window.FPChatAvatars206.openOriginal(n,label,scope);}
let qrLoading;
async function share(username){
  const url=profileUrl(username),d=dialog('@'+username);
  const holder=el('div','p-qr206','Подготовка QR-кода…');
  d.append(holder,el('p','',url),button('copy','Скопировать ссылку',()=>copy(url)));
  if(navigator.share)d.append(button('share','Поделиться',async()=>{
    try{await navigator.share({title:'@'+username,url});}catch(e){if(e.name!=='AbortError')toast('Не удалось поделиться');}
  }));
  d.append(el('small','','Для открытия по ссылке нужен разрешённый поиск по логину.'));
  try{
    if(!window.qrcode)await(qrLoading??=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.onload=resolve;s.onerror=reject;
      s.src='/account-assets/qrcode.js';document.head.append(s);
    }));
    const qr=window.qrcode(0,'M');qr.addData(url);qr.make();
    const img=el('img');img.alt='QR-код профиля';img.src=qr.createDataURL(6,24);holder.replaceChildren(img);
  }catch{qrLoading=null;holder.textContent='QR-код недоступен. Скопируйте ссылку ниже.';}
}
function main(root,nick){
  const row=root.querySelector('[data-open=profile]'),face=row.querySelector('.fp-settings131-icon');
  paint(face,nick,localStorage.getItem('fpchat:avatar200'));
  row.classList.add('p-main206');
  row.querySelector('small').textContent=nick;
}
async function publication(host,avatar){
  const A=FPAccount200;
  const load=async()=>{
    host.textContent='Загрузка…';
    try{
      const {card}=await A.api('card-settings');if(!host.isConnected)return;
      const bio=el('textarea'),counter=el('small','p-count206');
      bio.id='profileBio206';bio.rows=2;bio.value=card.bio;bio.placeholder='Несколько слов о себе';
      const label=el('label','','О себе');label.htmlFor=bio.id;
      const field=(title,value,id)=>{
        const row=el('label','p-scope206'),select=el('select');select.id=id;
        for(const [key,name] of [['none','Никто'],['peers','Собеседники'],['all','Все']])select.add(new Option(name,key));
        select.value=value;row.append(title,select);host.append(row);return select;
      };
      host.replaceChildren(label,bio,counter);
      const bs=field('Кто видит описание',card.bioScope,'bioScope206');
      // Build 200.6: видимость фотографии управляется только в разделе
      // «Настройки → Конфиденциальность → Фотография профиля». Здесь остаются
      // установка, замена и удаление фотографии.
      const photo=A.read(A.AVATAR)||'';
      const help=el('small','p-hint206','Один профиль для всех чатов и комнат. Видимые другим фото и описание хранятся на сервере.');
      const note=el('small','p-result206');note.setAttribute('role','status');
      const save=button('check','Сохранить',async()=>{
        if(bs.value==='none'&&bio.value.trim()&&!card.bio){
          note.textContent='Выберите, кто увидит описание.';return;
        }
        if(card.photoScope!=='none'&&!card.photo&&!photo){note.textContent='Сначала добавьте фото.';return;}
        for(const input of [save,bio,bs])input.disabled=true;
        try{
          const result=await A.api('card-settings',{save:true,revision:card.revision,bio:bs.value==='none'?'':bio.value.trim(),
            bioScope:bs.value,photoScope:card.photoScope,photo:card.photoScope==='none'?'':card.photo});
          Object.assign(card,result.card);bio.value=card.bio;measure();note.textContent='Изменения сохранены';save.hidden=true;
        }catch(e){note.textContent=e.message==='CARD_CHANGED'?'Профиль изменён на другом устройстве. Откройте его заново.':'Не удалось сохранить. Попробуйте ещё раз.';}
        finally{save.disabled=bio.disabled=bs.disabled=false;}
      });
      save.hidden=true;
      function measure(){
        const chars=Array.from(bio.value);
        if(chars.length>150)bio.value=chars.slice(0,150).join('');
        counter.textContent=Array.from(bio.value).length+' / 150';
      }
      measure();
      for(const input of [bio,bs])input.oninput=()=>{
        measure();save.hidden=false;
        note.textContent=bs.value==='none'&&card.bio?'После сохранения описание будет удалено.':'';
      };
      if(!photo)help.textContent+=' Чтобы открыть доступ к фото, добавьте аватар.';
      host.append(help,save,note);
    }catch{host.replaceChildren(button('back','Повторить загрузку профиля',load));}
  };
  await load();
}
function owner({body,hero,avatar,nickCard,card,signedIn,nickInput}){
  const actions=el('div','p-quick206'),menu=body.querySelector('.fp-profile-actions200');
  const edit=button('pen','Изменить',()=>{nickInput.focus();nickInput.select();});
  let user;
  const send=button('qr','Поделиться',()=>share(user)),login=button('copy','Логин',()=>copy('@'+user));
  actions.append(edit,login,send);
  hero.after(actions);
  if(signedIn){
    const settings=el('div','fp-settings131-card p-about206');
    menu.after(settings);void publication(settings,avatar);
    const logout=menu.querySelector('[data-open=logout]');
    if(logout){const bottom=el('div','fp-settings131-group');bottom.append(logout);settings.after(bottom);}
    nickCard.after(card);
  }else nickCard.after(card);
  return (username,nick)=>{
    user=username;send.hidden=login.hidden=!user;
    const img=avatar.querySelector('img');
    avatar.classList.add('p-face206');
    if(!img)paint(avatar,nick);
    if(img||signedIn)clickable(avatar,img?'Открыть аватар':'Добавить аватар',()=>{
      if(avatar.querySelector('img'))zoom(avatar,nick,{owner:signedIn,username:user});else menu.querySelector('[data-open=avatar]').click();
    });
  };
}
async function openRoom(id){
  const trigger=document.getElementById('roomInfo191');
  const blocks=window.FPRoomBlocks165;
  const data=blocks&&await blocks.status(id,true);
  if(!trigger?.isConnected||state.roomId!==id)return;
  if(data?.peer?.username&&window.FPUsernameSearch143?.openProfile({...data.peer,room206:id}))return;
  window.FPRoomMedia191?.open(id);
}
function chatButtons(sheet,actions,info,id,peer){
  if(!sheet.isConnected||!id||sheet.dataset.room206||!hasLocalRoomState(id))return;
  sheet.dataset.room206=id;
  const close=()=>window.FPUsernameSearch143.closeProfile();
  const current=()=>state.roomId===id&&document.querySelector('#roomInfo191');
  const show=async media=>{
    close();
    document.querySelector('.fp-system145-overlay .fp-system145-back')?.click();
    if(!current())await openChat(id);
    if(!current())return;
    if(media)window.FPRoomMedia191?.open(id);else document.getElementById('msgInput')?.focus();
  };
  const activity=el('small','p-activity206',peer?formatPresenceLabel(peer):'');
  const c=state.chats.find(x=>x.roomId===id);
  if(c?.mode206?.startsWith('private')){
    const mode=c.mode206==='private'?'Без синхронизации':'С синхронизацией';
    const expiry=c.expires206?' · Удаление '+new Date(c.expires206).toLocaleString('ru-RU'):'';
    info.before(el('small','p-room-label206','Приватная комната · '+mode+expiry));
  }
  sheet.querySelector('.fp-profile144-head').append(activity);
  function redraw(){
    const muted=!!state.roomMute[id];
    actions.replaceChildren(button('chat','Написать',()=>show(false)),button('media','Медиа',()=>show(true)),
      button(muted?'muted':'bell',muted?'Без звука':'Звук',()=>{
        toggleRoomMute206(id);redraw();toast(state.roomMute[id]?'Уведомления выключены':'Уведомления включены');
      }),button('qr','Поделиться',()=>share(sheet.dataset.username)));

  }
  redraw();
  const request=sheet.querySelector('.fp-profile145-request');
  if(request&&(!c?.mode206?.startsWith('private')||request.dataset.roomId===id)){
    request.hidden=true;sheet.querySelector('.fp-profile145-status').hidden=true;
  }
}
function publicSheet({sheet,avatar,handle,user,info}){
  const actions=el('div','p-quick206');
  actions.append(button('copy','Логин',()=>copy('@'+user.username)),button('qr','Поделиться',()=>share(user.username)));
  info.before(actions);
  const contact=window.FPContacts201?.profileButton(user);if(contact)info.after(contact);
  sheet.dataset.username=user.username;
  const currentId=user.room206||state.roomId;
  const current=window.FPRoomBlocks165?.cached(currentId);
  if(user.room206||current?.peer?.username===user.username){
    chatButtons(sheet,actions,info,currentId,user.room206?user:current.peer);
  }
  const request=sheet.querySelector('.fp-profile145-request');
  if(request){
    const status=sheet.querySelector('.fp-profile145-status');
    const observer=new MutationObserver(()=>{
      const direct=request.dataset.roomId;
      if(!sheet.isConnected||!direct)return;
      if(!hasLocalRoomState(direct)){
        request.disabled=true;
        request.textContent='Чат на другом устройстве';
        status.textContent='Для открытия нужна синхронизация чата.';
        return;
      }
      if(!sheet.dataset.room206)chatButtons(sheet,actions,info,direct);
      if(sheet.dataset.room206===direct)request.hidden=status.hidden=true;
      else{
        request.textContent='Открыть личный чат';
        status.hidden=true;
      }
    });
    observer.observe(request,{attributes:true,attributeFilter:['data-room-id']});
  }
  clickable(handle,'Скопировать логин',()=>copy('@'+user.username));
  paint(avatar,user.displayName);
  info.textContent=user.isSelf?'Это ваш профиль':'Переписка начнётся, когда собеседник примет запрос.';
  // Build 200.6: единственный кэш карточки и живое обновление открытого экрана.
  const applyCard=card=>{
    if(!sheet.isConnected)return;
    if(user.room206&&!STORAGE.get(STORAGE.roomState(user.room206))?.mode206?.startsWith('private')){
      window.FPChatAvatars206.mountRoom(avatar,user.room206,user.displayName,false,null,true);
      clickable(avatar,'Открыть аватар',()=>{if(avatar.querySelector('img'))zoom(avatar,user.displayName,{roomId:user.room206,username:user.username});});
    }else if(card?.photo){
      paint(avatar,user.displayName,card.photo);
      clickable(avatar,'Открыть аватар',()=>zoom(avatar,user.displayName,{username:user.username,owner:!!user.isSelf}));
    }else if(avatar.querySelector('img')){
      paint(avatar,user.displayName);
    }
    if(card?.bio){info.hidden=false;info.replaceChildren(el('small','','О себе'),el('div','p-bio206',card.bio));}
    else if(!user.isSelf)info.hidden=true;
  };
  const username=String(user.username||'').trim().toLowerCase();
  const unwatch=window.FPChatAvatars206.watch((changed,entry)=>{
    if(sheet.isConnected&&!changed)applyCard(null);
    else if(sheet.isConnected&&changed===username)applyCard(entry);
  },username);
  sheet._fpUnwatch206=()=>{unwatch();sheet._fpUnwatch206=null;};
  applyCard(window.FPChatAvatars206.peek(username));
  void window.FPChatAvatars206.getCard(username).then(applyCard);
}
async function openUsername(username,isCurrent=()=>true,groupContext=null){
  if(!/^[a-z0-9_]{1,32}$/i.test(username))return;
  try{
    const params=new URLSearchParams({username,deviceId:getOrCreateDeviceId()});
    const r=await fetch('/api/users/by-username?'+params,{cache:'no-store'});
    const data=await r.json();
    if(!isCurrent())return;
    if(!r.ok||!data.user||!window.FPUsernameSearch143?.openProfile({...data.user,...(groupContext?{groupContext}: {})})){toast('Профиль недоступен');return false;}return true;
  }catch{if(isCurrent())toast('Не удалось загрузить профиль');}
}
function fromRequest(node,username){
  clickable(node,'Профиль @'+username,()=>openUsername(username));
}
function linked(){
  const url=new URL(location.href),name=url.searchParams.get('profile');
  if(!name||url.pathname!=='/'||url.searchParams.has('settings'))return;
  url.searchParams.delete('profile');history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  void openUsername(name);
}
function room({room:id,info,title,policy,close,signal}){
  const privateRoom=policy?.mode206?.startsWith('private');
  const avatar=info.querySelector('.fp-media191-avatar'),name=info.querySelector('h2'),status=info.querySelector('small');
  const tools=el('div','p-quick206'),extra=el('div','p-details206');
  info.append(extra,tools);
  const live=()=>info.isConnected&&!signal.aborted;
  let peer=null;
  function refreshName(){
    const value=state.roomNames[id]||peer?.displayName||(privateRoom?'Приватная комната':'Чат '+shortId(id));
    name.textContent=value;title.textContent=privateRoom?'О комнате':'О чате';
    window.FPChatAvatars206.mountRoom(avatar,id,value,privateRoom);
    clickable(avatar,'Открыть аватар',()=>{if(avatar.querySelector('img'))zoom(avatar,value,{roomId:id});});
  }
  refreshName();
  function rename(){
    return renameChat({value:state.roomNames[id]||'',placeholder:peer?.displayName||'Название чата',maxLength:48,current:live,save:value=>{
      if(value)state.roomNames[id]=value;else delete state.roomNames[id];saveRoomNames();renderChats();refreshName();
      const label=document.querySelector('#roomInfo191 strong');if(label&&state.roomId===id){
        const lock=label.querySelector('.lock206');label.textContent=name.textContent;if(lock)label.prepend(lock);
      }
    }});
  }
  function more(){
    const d=dialog(privateRoom?'Действия с комнатой':'Действия с чатом');
    signal.addEventListener('abort',()=>d.close(),{once:true});
    d.append(button('pen','Переименовать у себя',()=>{d.close();rename();}));
    for(const [i,[label,action]] of FPAccount200.roomActions(id).entries()){
      d.append(button(i?'person':'star',label,()=>{if(live()){action();renderTools();}d.close();}));
    }
    if(peer?.username)d.append(button('qr','Поделиться профилем',()=>{d.close();share(peer.username);}));
    const blocks=window.FPRoomBlocks165;
    if(!blocks)return;
    blocks.status(id,true).then(data=>{
      if(!live()||!d.open||!data?.peer)return;
      const b=button('block',data.blockedByMe?'Разблокировать':'Заблокировать',async()=>{
        if(!live()||b.disabled)return;
        b.disabled=true;
        if(await (data.blockedByMe?blocks.unblock:blocks.block)(id)){d.close();if(live())close();}
        else b.disabled=false;
      });
      b.classList.add('p-red206');d.append(b);
    });
  }
  function renderTools(){
    const muted=!!state.roomMute[id];
    tools.replaceChildren(button('chat','Написать',()=>{close();document.querySelector('#msgInput')?.focus();}),
      button(muted?'muted':'bell',muted?'Без звука':'Звук',()=>{
        window.toggleRoomMute206(id);renderTools();
        toast(state.roomMute[id]?'Уведомления выключены':'Уведомления включены');
      }));
    const contact=window.FPContacts201?.roomAction(id);
    if(contact)tools.append(button('person',contact[0],()=>contact[1]()));
    tools.append(button('more','Ещё',more));
  }
  renderTools();
  if(privateRoom)void window.FPChatAvatars206.roomCard(id).then(card=>{
    if(!live()||!card?.creator)return;
    const edit=button('pen','Фото комнаты',()=>{
      const d=dialog('Фотография комнаты'),file=el('input');
      file.type='file';file.accept='image/jpeg,image/png,image/webp';d.append(file);
      const note=el('small','','');d.append(note);
      const save=button('check','Сохранить',async()=>{
        if(!file.files[0])return;save.disabled=true;
        try{await window.FPChatAvatars206.setRoomPhoto(id,file.files[0]);d.close();}catch{note.textContent='Не удалось сохранить фото комнаты';save.disabled=false;}
      });
      const remove=button('close','Удалить фотографию',async()=>{
        remove.disabled=true;try{await window.FPChatAvatars206.setRoomPhoto(id,null);d.close();}catch{note.textContent='Не удалось удалить фото';remove.disabled=false;}
      });
      d.append(save,remove);signal.addEventListener('abort',()=>d.close(),{once:true});
    });
    extra.append(edit);
  }).catch(()=>{});
  const blocks=window.FPRoomBlocks165;
  if(!blocks)return;
  void blocks.status(id,true).then(async data=>{
    if(!live()||!data?.peer)return;
    peer=data.peer;
    refreshName();status.textContent=formatPresenceLabel(peer);
    if(data.communicationBlocked||!peer.username)return;
    const handle=button('person','@'+peer.username,()=>{
      close();
      window.FPUsernameSearch143?.openProfile({...peer,room206:id});
    },'p-handle206');
    extra.append(handle);
  });
}
function renameChat({value='',placeholder='Название чата',current=()=>true,save,maxLength=100}){
  const d=dialog('Переименовать у себя'),input=el('input');input.maxLength=maxLength;input.value=value;input.placeholder=placeholder;input.setAttribute('aria-label','Новое имя');
  const apply=()=>{if(current())save(input.value.trim());d.close();};d.append(input,el('small','','Это имя видите только вы.'),button('check','Сохранить',apply));input.onkeydown=e=>{if(e.key==='Enter')apply();};input.select();return d;
}
function renameRoom(id){
  const owner=localStorage.getItem('fpchat:device-id');
  return renameChat({value:state.roomNames[id]||'',maxLength:48,current:()=>owner===localStorage.getItem('fpchat:device-id')&&state.chats.some(c=>c.roomId===id),save:value=>{if(value)state.roomNames[id]=value;else delete state.roomNames[id];saveRoomNames();renderChats();if(state.roomId===id)openChat(id);}});
}
function row(node,chat,label,privateRoom){
  const avatar=node.querySelector(':scope > .p-row206')||el('button','p-row206');avatar.type='button';
  avatar.setAttribute('aria-label','Профиль собеседника');
  window.FPChatAvatars206.mountRoom(avatar,chat.roomId,label||'',privateRoom);
  avatar.onclick=async e=>{
    e.stopPropagation();
    if(!hasLocalRoomState(chat.roomId))return toast('Доступ к чату на этом устройстве отсутствует');
    if(state.roomId!==chat.roomId||!document.getElementById('roomInfo191'))await openChat(chat.roomId);
    if(state.roomId===chat.roomId)void openRoom(chat.roomId);
  };
  if(avatar.parentNode!==node)node.prepend(avatar);
}
function header(node,id){
  const face=el('button','p-header206');face.type='button';face.setAttribute('aria-label','Профиль собеседника');
  window.FPChatAvatars206.mountRoom(face,id,state.roomNames[id]||'',!!node.querySelector('.lock206'));
  face.onclick=()=>openRoom(id);
  node.parentElement.classList.add('p-header-box206');node.before(face);
}
function navigation(){
  for(const [view,code] of Object.entries({contacts:'person',chats:'chat',create:'plus',join:'link',restore:'key',settings:'settings'})){
    document.querySelector('#sidebar [data-view="'+view+'"] span')?.replaceChildren(icon(code));
  }
  const menu=document.getElementById('mobileMenuBtn');
  if(menu){
    menu.replaceChildren(icon('menu'));menu.setAttribute('aria-label','Меню');
  }
}
window.FPProfiles206=Object.freeze({renameChat,renameRoom,main,owner,publicSheet,fromRequest,room,row,header,linked,openRoom,openUsername});
navigation();
})();
