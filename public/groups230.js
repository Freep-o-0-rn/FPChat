/* Group UI uses the existing account, system chat, theme and navigation
 * contracts. A group is never inserted into the legacy room/message store. */
(()=>{
  'use strict';
  const K=()=>window.FPGroupCrypto230,C=()=>window.FPAccount200;
  const $=(s,r=document)=>r.querySelector(s);
  const types={open:'Открытая группа',closed:'Закрытая группа',private:'Приватная группа'};
  const labels={mixed:'Вложения',text:'Сообщение',photo_video:'Фото / видео',files:'Файл',voice:'Голосовое сообщение',gif_sticker:'GIF / стикер',location:'Геопозиция',checklist:'Список'};
  const rights={text:'Сообщения',photo_video:'Фото и видео',files:'Файлы',voice:'Голосовые',gif_sticker:'GIF и стикеры',location:'Геопозиция',checklist:'Списки',invite:'Приглашение участников',pin:'Закрепление',info:'Изменение информации'};
  const adminRights={info:'Информация группы',settings:'Настройки',invite:'Приглашения',approve:'Заявки',remove:'Исключение',ban:'Блокировки',restrict:'Ограничения',links:'Управление ссылками',pin:'Закрепление',delete_messages:'Удаление сообщений',roles:'Управление ролями',audit:'Журнал действий',anonymous:'Анонимность'};
  const permissionNames={...rights,...adminRights,react:'Ставить реакции',forward:'Пересылать сообщения',bypass_slow:'Обход медленного режима'};
  const permissionSections={
    'Сообщения и медиа':['text','photo_video','files','voice','gif_sticker','location','checklist','react','forward'],
    'Участники':['invite','approve','remove','ban','restrict'],
    'Управление чатом':['info','settings','links','pin','delete_messages','bypass_slow'],
    'Администрирование':['roles','audit','anonymous']
  };
  const presetNames={standard:'Стандартный',office:'Офис',fantasy:'Фэнтези',games:'Игры',kitchen:'Кухня',undead:'Нежить',cosmos:'Космос',pirates:'Пираты',sports:'Спорт',academy:'Академия магии',cyberpunk:'Киберпанк'};
  const errorLabels={CLIPBOARD_FAILED:'Не удалось скопировать сообщение.',GROUP_USER_NOT_FOUND:'Пользователь не найден',GROUP_INVITE_UNAVAILABLE:'Приглашение недоступно',GROUP_INVITE_COOLDOWN:'Повторите приглашение позже',GROUP_ROLE_LIMIT:'Достигнут лимит ролей',GROUP_ROLE_IN_USE:'Сначала назначьте участникам другую роль',GROUP_FULL:'Группа заполнена (100 участников)',GROUP_FORBIDDEN:'Недостаточно прав',GROUP_AUTH_REQUIRED:'Войдите в профиль',GROUP_MEMBER_REQUIRED:'Вы больше не участник группы',GROUP_HISTORY_CHANGED:'Доступ к истории изменился. Откройте группу повторно.',GROUP_NOT_FOUND:'Группа недоступна',GROUP_LINK_INVALID:'Ссылка недействительна',GROUP_SLOW_MODE:'Подождите до следующей отправки (медленный режим)',GROUP_KEY_WAIT:'Ожидание ключа от участника группы',GROUP_EPOCH_CHANGED:'Состав группы изменился. Повторите отправку после обновления ключей',GROUP_REQUESTS_DISABLED:'Заявки отключены',GROUP_REGISTERED_REQUIRED:'Создание группы доступно зарегистрированным пользователям',GROUP_FORWARD_FORBIDDEN:'Автор запретил пересылку',GROUP_REVISION_CONFLICT:'Настройки изменились. Откройте их повторно',GROUP_IDENTITY_MIGRATION_REQUIRED:'Нужно восстановить доступ после переноса гостевого профиля',GROUP_ATTACHMENT_LIMIT:'Слишком много незавершённых загрузок',GROUP_STORAGE_LIMIT:'Достигнут лимит хранилища группы',GROUP_ACCOUNT_CHANGED:'Аккаунт изменился',RATE_LIMIT:'Слишком много запросов. Повторите чуть позже'};
  let enabled=false,capOwner='',groups=[],listFlight=null,listFlightOwner='',listTimer=null,overlay=null,modal=null,active=null,scopeSerial=0;
  const modalStack=[];
  const positionMembers=new Map();
  const drafts=new Map(),draftReplyIds=new Map(),previews=new Map(),rowNodes=new Map();
  let searchQuery='',searchRows=[],searchSerial=0,searchError=false,searchPending=false,searchButton=null;
  let booted=false,lastList=0,previewFlight=null;
  const previewAttempts=new Map();let previewTimer=null;
  const session=()=>localStorage.getItem('fpchat:account200')||'';
  const principal=()=>localStorage.getItem('fpchat:device-id')||'';
  const signalOwner=()=>session()+'|'+principal();
  const call=(r,b)=>K().call(r,b);
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
  const append=(parent,...children)=>{parent.append(...children.filter(Boolean));return parent;};
  const iconPaths={plus:'M12 4v16M4 12h16',back:'M15 18l-6-6 6-6',more:'M12 5h.01M12 12h.01M12 19h.01',groups:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-3.9M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8',attach:'M16 7l-8 8a3 3 0 0 0 4 4l8-8a5 5 0 0 0-7-7l-9 9a7 7 0 0 0 10 10',send:'M22 2 9 15M22 2l-7 20-6-7-7-6z',smile:'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0M8 10h.01M16 10h.01M8 15a4 4 0 0 0 8 0',refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',close:'M6 6l12 12M18 6 6 18',search:'M16 16 22 22M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16'};
  function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',iconPaths[name]);svg.append(path);return svg;}
  function button(text,fn,cls='fp-g230-btn',symbol=null){
    const b=el('button',cls,text);b.type='button';if(symbol){b.textContent='';b.append(icon(symbol));b.setAttribute('aria-label',text);b.title=text;}
    b.onclick=e=>{e.stopPropagation();if(fn)void fn(e);};return b;
  }
  function status(target,error){target.textContent=error?errorLabels[error.message]||'Не удалось выполнить действие. Повторите.':'';}
  function action(text,fn,where,cls='fp-g230-btn'){const b=button(text,async()=>{if(b.disabled||!b.isConnected||b.closest('.fp-g230-modal')?.inert)return;b.disabled=true;status(where);try{await fn();}catch(e){status(where,e);}finally{if(b.isConnected)b.disabled=false;}},cls);return b;}
  const stamp=t=>new Intl.DateTimeFormat('ru',{hour:'2-digit',minute:'2-digit'}).format(t);
  const initials=s=>Array.from(s.trim()).slice(0,2).join('').toUpperCase()||'Г';
  function setAvatar(node,name,jpeg,key=name){
    const src=jpeg&&/^[A-Za-z0-9+/]+={0,2}$/.test(jpeg)?'data:image/jpeg;base64,'+jpeg:null;
    window.FPChatAvatars206.paint(node,name,src,key,initials(name));return node;
  }
  function avatar(s,jpeg=null){return setAvatar(el('span','fp-g230-avatar'),s,jpeg);}
  function row(title,sub,fn){const b=button('',fn,'fp-g230-row');append(b,avatar(title),append(el('span','fp-g230-row-copy'),el('strong','',title),el('small','',sub)));return b;}
  function field(parent,label,initial='',type='text'){const l=el('label','fp-g230-field',label),i=el('input');i.type=type;i.value=initial;l.append(i);parent.append(l);return i;}
  function select(parent,label,options,value){const l=el('label','fp-g230-field',label),s=el('select');for(const [key,name] of options){const o=el('option','',name);o.value=key;s.append(o);}s.value=value;l.append(s);parent.append(l);return s;}
  function check(parent,label,checked){const l=el('label','fp-g230-check'),i=el('input');i.type='checkbox';i.checked=checked;append(l,el('span','',label),i);parent.append(l);return i;}
  function section(parent,title){const s=el('section','fp-g230-section');if(title)s.append(el('h3','',title));parent.append(s);return s;}
  function safeFileName(v){return String(v||'Файл').replace(/[\\/\u0000-\u001f]/g,'_').slice(0,200);}
  function topTitle(shell,title,backFn,extra){const h=el('header','fp-g230-head');append(h,button('Назад',backFn,'fp-g230-round','back'),el('strong','',title),extra);shell.append(h);return h;}
  function updateViewport(){/* Existing app viewport sizing owns the shared content pane. */}
  window.addEventListener('fpchat:appearance215',()=>{const s=active;if(!s||!valid(s))return;for(const [id,entry] of s.nodes){const row=s.rows.get(id);if(row&&!row.deleted)patchMeta(s,row,entry.node.querySelector('.fp-g230-bubble'));}});
  function disposeModal(node){if(!node)return;node._dispose230?.();node._release230?.();node._release230=null;node.remove();}
  function activateModal(node){
    modal=node;node.style.display='';node.inert=false;node.removeAttribute('aria-hidden');
    node._release230=window.FPLayer173?.claim('modal','group-sheet-'+(++scopeSerial));
  }
  function closeModal(){
    if(!modal)return false;disposeModal(modal);modal=null;
    if(modalStack.length)activateModal(modalStack.pop());
    return true;
  }
  function clearModals(){
    disposeModal(modal);modal=null;
    for(const parent of modalStack.splice(0))disposeModal(parent);
  }
  function close(returnToList=true){
    clearModals();const old=active;
    if(old){window.FPReactionManager188?.releaseRoom(groupStore(old));window.FPMessagePins230?.leaveGroup(old.pinContext);window.FPScroll173?.stopGroup(old.feed);window.FPMessageSelection230?.closeGroup(old.id);window.FPForward214?.leaveGroup?.(old.composer);}
    active=null;window.FPTyping230?.transition();window.FPGroupMediaGallery230?.close(old?.id);
    if(old){window.FPMediaSend170?.leaveGroup(old.id);window.FPMessageContext216?.closeGroup(old.id);window.FPExpressions221?.closeGroup(old.composer);window.FPVoice?.unmountGroup?.(old.composer);old.closed=true;old.controller.abort();window.FPVoice?.stopGroupPlayback?.(old.id);old.layerRelease?.();for(const entry of old.nodes.values())window.FPExpressions221?.disposeGroup(entry.node);clearTimeout(old.timer);clearTimeout(old.readTimer);clearTimeout(old.draftTimer);saveDraft(old);old.observer?.disconnect();for(const url of old.urls)URL.revokeObjectURL(url);K().forget(old.id);storeOwner()?.releaseRoom(groupStore(old));}
    const wasOpen=!!overlay;overlay?._release230?.();overlay?.remove();overlay=null;if(wasOpen)window.FPMediaSend170?.syncDock();if(wasOpen){renderRows();window.FPViewport173?.settle();window.FPViewport136?.sync();}
    if(wasOpen&&returnToList)window.showChatsList?.();
    window.sendClientState?.();return !!old;
  }
  function back(){if(document.querySelector('#mediaViewerRoot .fp-gallery134'))return false;if(active&&window.FPMessageContext216?.closeGroup(active.id))return true;if(closeModal())return true;if(active&&window.FPExpressions221?.groupPanelOpen(active.composer)&&window.FPExpressions221.back())return true;if(active&&window.fpCommitChatBackTransition?.())return true;if(overlay){const f=overlay.querySelector('.fp-g230-shell')?._back230;if(f){f();return true;}close();return true;}return false;}
  function shell(title,conversation=false){
    close(false);
    const host=window.openGroupPane230?.()||$('#contentPane');
    overlay=el('div','fp-g230-overlay fp-g230-embedded');if(!conversation)overlay._release230=window.FPLayer173?.claim('modal','group-page-'+(++scopeSerial));
    const panel=el('section','fp-g230-shell');overlay.append(panel);host.append(overlay);
    if(title)topTitle(panel,title,back);
    return panel;
  }
  function sheet(title,{key=title,returnTo=false}={}){
    if(!overlay)return null;
    if(returnTo){
      let index=modalStack.length-1;while(index>=0&&modalStack[index]._screen230!==key)index--;
      if(index!==-1){disposeModal(modal);modal=null;for(const node of modalStack.splice(index))disposeModal(node);}
      else if(modal){disposeModal(modal);modal=null;}
    }else if(modal){
      if(modal._screen230===key){disposeModal(modal);modal=null;}
      else {modal._release230?.();modal._release230=null;modal.style.display='none';modal.inert=true;modal.setAttribute('aria-hidden','true');modalStack.push(modal);modal=null;}
    }
    const root=el('div','fp-g230-modal');root._screen230=key;root.setAttribute('role','dialog');root.setAttribute('aria-label',title);
    const panel=el('section','fp-g230-sheet');root.append(panel);overlay.append(root);activateModal(root);
    root.onclick=e=>{if(e.target===root&&modal===root)closeModal();};
    topTitle(panel,title,()=>{if(modal===root)closeModal();});const body=el('div','fp-g230-sheet-body');panel.append(body);return body;
  }
  function currentSheet(body){return !!body?.isConnected&&!!modal?.contains(body);}
  function valid(s){return active===s&&!s.closed&&s.owner===signalOwner()&&s.panel.isConnected;}
  async function list(force=false){
    if(!enabled)return false;
    const owner=signalOwner();
    if(listFlight&&listFlightOwner===owner)return listFlight;
    if(!force&&Date.now()-lastList<2000)return true;
    const task=(async()=>{const res=await call('list',{});if(owner!==signalOwner()||!enabled)return false;const previousUnread=groups.reduce((n,g)=>n+(Number(g.unread)||0),0),prior=groups;
      groups=res.groups;
      for(const id of previews.keys())if(!groups.some(g=>g.id===id&&g.last))previews.delete(id);
      for(const id of previewAttempts.keys())if(!groups.some(g=>g.id===id&&g.last))previewAttempts.delete(id);
      for(const old of prior)if(!groups.some(g=>g.id===old.id)){const key=draftKey(old.id);drafts.delete(key);draftReplyIds.delete(key);draftVersions.delete(key);draftWrites.delete(key);}
      lastList=Date.now();renderRows();
      if(prior.length!==groups.length)void window.renderChats?.();
      if(previousUnread!==groups.reduce((n,g)=>n+(Number(g.unread)||0),0))void window.updateUnreadPresentation?.();void hydrateDrafts();void hydratePreviews();if(groups.length&&!document.hidden){void window.ensureWsConnected?.(window.getSessionDeviceId?.()||principal());window.updateAppSyncWatchdog?.();}return true;})();
    listFlight=task;listFlightOwner=owner;
    try{return await task;}finally{if(listFlight===task){listFlight=null;listFlightOwner='';}}
  }
  function aliasKey(id){return 'fpchat:group-name230:'+principal()+':'+id;}
  function titleFor(g){return localStorage.getItem(aliasKey(g.id))||g.title;}
  function renameGroup(id){
    const g=groups.find(g=>g.id===id),owner=signalOwner();if(!g)return;
    return window.FPProfiles206.renameChat({value:localStorage.getItem(aliasKey(id))||'',placeholder:g.title,current:()=>owner===signalOwner()&&groups.some(g=>g.id===id),save:value=>{
      if(value)localStorage.setItem(aliasKey(id),value);else localStorage.removeItem(aliasKey(id));
      if(active?.id===id&&valid(active)&&active.group)active.title.textContent=titleFor(active.group);renderRows();
    }});
  }
  function showGroupMenu(id,x,y){
    const g=groups.find(g=>g.id===id),owner=signalOwner();if(!g)return;
    const current=()=>owner===signalOwner()&&groups.some(g=>g.id===id);
    const open=async fn=>{if(current()&&await openGroup(id)&&active?.id===id&&current())return fn(active);};
    window.FPChatPresentation230.chatMenu($('#contextMenu'),[
      ['Открыть профиль группы',()=>open(groupProfile)],
      ['Поиск по сообщениям',()=>open(searchMessages)],
      ['Переименовать у себя',()=>current()&&renameGroup(id)],
      [g.muted?'Включить уведомления в этом чате':'Выключить уведомления в этом чате',async()=>{if(!current())return;try{if(!await window.FPNotification181.setChatMuted({groupId:id,muted:!g.muted}))throw Error('GROUP_CONNECTION');await list(true);}catch(e){if(current())alert(errorLabels[e.message]||'Не удалось изменить уведомления');}}],
      ['Меню группы',()=>open(settings)]
    ],x,y,window.hideMenu);
  }
  function visibleGroups(q='',filter=C()?.filterChats()){
    q=q.toLowerCase();return enabled?groups.filter(g=>(!filter||filter.has('group230:'+g.id))&&window.FPChatPresentation230.matchesChatQuery(q,[titleFor(g),g.title,previews.get(g.id)?.text])):[];
  }
  function renderRows(){
    if(!enabled)return;
    const host=$('#chatRows');if(!host)return;
    const q=$('#chatSearch')?.value.trim()||'',wanted=new Set();
    for(const g of visibleGroups(q)){
      wanted.add(g.id);let n=rowNodes.get(g.id);
      if(!n){n=el('div','chat-row fp-g230-list-row');n.dataset.group230=g.id;
        const face=el('button','p-row206');face.type='button';face.setAttribute('aria-label','Профиль группы');face.onclick=async e=>{e.stopPropagation();if(await openGroup(g.id)&&active?.id===g.id)void groupProfile(active);};n.append(face);
        window.FPChatPresentation230.bindChatRow(n,{open:()=>openGroup(g.id),menu:(x,y)=>showGroupMenu(g.id,x,y)});rowNodes.set(g.id,n);}
      const key=draftKey(g.id),draft={text:drafts.get(key)||'',replyTo:draftReplyIds.get(key)},cached=previews.get(g.id),last=g.last,title=titleFor(g);
      const preview=last?(cached?.id===last.id&&cached.edited===last.edited?cached.text:labels[last.kind]||'Сообщение'):'Нет сообщений';
      const sig=JSON.stringify([title,g.count,g.avatar,preview,g.unread,last?.id,last?.created,last?.authorName,last?.mine,g.muted,g.mentions,draft,active?.id===g.id]);
      if(n.dataset.signature!==sig){n.dataset.signature=sig;
        window.FPChatPresentation230.chatRow(n,{title,subtitle:'Группа · '+g.count+' участников',preview,sender:last?.mine?'Вы':last?.authorName||'',draft,unread:g.unread,mentions:g.mentions,muted:g.muted,time:last?(window.formatChatListTime?.(new Date(last.created).toISOString())||stamp(last.created)):'',active:active?.id===g.id});
        setAvatar(n.querySelector('.p-row206'),title,g.avatar,'group230:'+g.id);
      }
      n.dataset.chatOrder=String(last?.created||g.created||0);
      if(!n.isConnected)host.append(n);
    }
    for(const [id,node] of rowNodes)if(!wanted.has(id)){node.remove();rowNodes.delete(id);}
    window.FPChatPresentation230.orderChatRows(host);
    if(wanted.size)$('#emptyChats')?.classList.add('hidden');
    window.updateChatHeaderBadge230?.();
    // Exact @username lookup remains separate from the public group catalog.
    if(q!==searchQuery){searchQuery=q;searchRows=[];searchError=false;searchPending=false;searchSerial++;searchButton?.remove();searchButton=null;$('#fp-g230-global-results')?.remove();}
    if(q&&!q.startsWith('@')){
      if(!searchButton?.isConnected){searchButton=button('Найти группы по названию',()=>searchGlobal(q),'fp-g230-btn fp-g230-search-button');host.append(searchButton);}
      searchButton.disabled=searchPending;searchButton.textContent=searchPending?'Поиск групп…':'Найти группы по названию';
      if(searchRows.length||searchError)window.FPUsernameSearch143.renderGroupResults(q,searchRows,searchError,g=>{if(g.member)return openGroup(g.id);shell(g.title);groupPreview(g);});
      $('#emptyChats')?.classList.add('hidden');
    }
  }
  function summary(row){return window.FPMessagePreview225.groupSummary(row);}
  async function hydratePreviews(){
    if(previewFlight)return;
    const owner=signalOwner(),task=(async()=>{
      const candidates=groups.filter(g=>g.last&&(previews.get(g.id)?.id!==g.last.id||previews.get(g.id)?.edited!==g.last.edited));
      const attempted=g=>{const a=previewAttempts.get(g.id);return a?.id===g.last.id&&a.edited===g.last.edited?a.at:0;};
      for(const g of candidates.sort((a,b)=>attempted(a)-attempted(b)).slice(0,12)){
        if(owner!==signalOwner()||!enabled)return;
        const l=g.last;previewAttempts.set(g.id,{id:l.id,edited:l.edited,at:Date.now()});
        try{
          const {message:r}=await call('thread/message',{id:g.id,messageId:l.id});
          if(owner!==signalOwner()||!enabled)return;
          await K().fetchKeys(g.id,[r.epoch]);if(owner!==signalOwner())return;
          r.plain=await K().openMessage(g.id,r);
          if(owner!==signalOwner()||!enabled)return;if(!r.plain)continue;
          const current=groups.find(x=>x.id===g.id)?.last;
          if(current?.id===r.id&&current.edited===r.edited){previews.set(g.id,{id:r.id,edited:r.edited,text:summary(r)});renderRows();}
        }catch{}finally{if(owner===signalOwner()&&active?.id!==g.id)K().forget(g.id);}
      }
    })();previewFlight=task;try{await task;}finally{if(previewFlight===task){previewFlight=null;if(owner===signalOwner()&&enabled&&!document.hidden&&groups.some(g=>g.last&&(previewAttempts.get(g.id)?.id!==g.last.id||previewAttempts.get(g.id)?.edited!==g.last.edited))){clearTimeout(previewTimer);previewTimer=setTimeout(()=>void hydratePreviews(),1000);}}}
  }
  async function searchGlobal(q){
    const serial=++searchSerial,owner=signalOwner();searchPending=true;renderRows();
    try{const data=await call('search',{q});if(serial!==searchSerial||owner!==signalOwner())return;
      searchRows=data.groups;searchError=searchRows.length?false:true;
    }catch{if(serial===searchSerial&&owner===signalOwner())searchError='error';}
    finally{if(serial===searchSerial){searchPending=false;renderRows();}}
  }
  function mountCreate(){
    if(!enabled)return;
    const modes=$('.modes206');if(!modes)return;
    const panel=modes.parentElement;
    if(!panel.classList.contains('fp-g230-create-chooser')){
      panel.classList.add('fp-g230-create-chooser');
      for(const id of ['direct206','private206'])$('#'+id)?.addEventListener('click',()=>panel.classList.add('fp-g230-chosen'));
    }
    if(session()&&!$('#fp-group-create230')){const b=button('Групповой чат',()=>{window.FPChatPresentation230.creationMode(modes,'group');createGroup();},'fp-g230-create-entry');b.id='fp-group-create230';b.dataset.chatMode230='group';b.setAttribute('aria-pressed','false');b.prepend(icon('groups'));modes.append(b);}
    if(!$('#fp-group-join230')){const join=button('Вступить в группу по ссылке',()=>joinGroup(),'btn btn-secondary');join.id='fp-group-join230';modes.parentElement.append(join);}
  }
  function draftKey(id){return 'fpchat:group-draft230:'+signalOwner()+':'+id;}
  // The draft is local, scoped to the current account. Plaintext is never written
  // to localStorage; the account key (or guest wrapping key) protects the draft.
  function decodeGroupDraft(value){
    const text=typeof value==='string'?value:typeof value?.text==='string'?value.text:'';
    const replyId=Number(value?.replyId);
    return {text,replyId:Number.isSafeInteger(replyId)&&replyId>0?replyId:null};
  }
  function cacheGroupDraft(key,draft){drafts.set(key,draft.text);if(draft.replyId)draftReplyIds.set(key,draft.replyId);else draftReplyIds.delete(key);}
  const draftWrites=new Map(),draftVersions=new Map(),draftWriter=crypto.randomUUID();
  const draftOrder=(a,b)=>window.FPScrollState190.compare(a&&{positionVersion:a.revision,positionWriter:a.writer},b&&{positionVersion:b.revision,positionWriter:b.writer});
  function readDraftDisk(key){
    try{const raw=localStorage.getItem(key);if(!raw)return null;
      if(raw[0]==='{'){const value=JSON.parse(raw);if(Number.isSafeInteger(value.revision)&&typeof value.writer==='string')return value;return null;}
      return {revision:0,writer:'',sealed:raw};
    }catch{return null;}
  }
  function saveDraftDisk(key,record){try{localStorage.setItem(key,JSON.stringify(record));}catch{}draftVersions.set(key,record);}
  async function applyDraftRecord(id,record,{view=null,remote=false}={}){
    const key=draftKey(id),owner=signalOwner(),before=draftVersions.get(key);
    if(!record||before&&draftOrder(before,record)>0)return false;
    const current=()=>owner===signalOwner()&&(groups.some(g=>g.id===id)||view?.group&&valid(view))&&!draftWrites.has(key)&&draftOrder(draftVersions.get(key),record)<=0&&(!view||valid(view)&&!view.draftTouched);
    return window.FPChatPresentation230.restoreDraft(current,async()=>record.sealed?decodeGroupDraft(await K().openDraft(id,record.sealed)):{text:'',replyId:null},decoded=>{
      saveDraftDisk(key,record);cacheGroupDraft(key,decoded);
      if(view&&!view.edit&&!view.busy&&view.composer.dataset.forward214!=='1'){
        view.input.value=decoded.text;view.reply=null;view.replyBar.hidden=true;view.pendingReplyId=decoded.replyId;syncGroupComposer(view);
        if(view.historyReady)void restoreDraftReply(view);
      }
    });
  }
  async function restoreDraft(s){
    const key=draftKey(s.id);
    try{const record=draftVersions.get(key)||readDraftDisk(key);if(record)await applyDraftRecord(s.id,record,{view:s});
      if(valid(s)&&!s.draftTouched&&!s.input.value&&!draftWrites.has(key)){
        s.input.value=drafts.get(key)||'';s.pendingReplyId=draftReplyIds.get(key)||null;syncGroupComposer(s);
      }
    }catch{}
  }
  function saveDraft(s){
    if(s.owner!==signalOwner()||!s.input||s.edit||s.composer?.dataset.forward214==='1'||!s.historyReady&&!s.draftTouched)return;
    writeGroupDraft(s.id,s.input.value,s.reply?.id||s.pendingReplyId||null);
  }
  async function pushDraft(id,key,record,c){
    if(key!==draftKey(id))return false;
    try{const result=await K().call('thread/draft',{id,...record},c);if(key!==draftKey(id))return false;
      const current=draftVersions.get(key);
      if(current&&draftOrder(result.draft,current)>0&&!draftWrites.has(key))await applyDraftRecord(id,result.draft,{view:active?.id===id?active:null,remote:true});
      return true;
    }catch{return false;}
  }
  function writeGroupDraft(id,text,replyId){
    const key=draftKey(id),s=active?.id===id?active:null;
    if(s?.edit){text=s.beforeEdit?.text||'';replyId=s.beforeEdit?.reply?.id||null;}
    if(replyId===undefined)replyId=s?(s.reply?.id||s.pendingReplyId||null):draftReplyIds.get(key)||null;
    const value=[...(window.FPMediaSend170?.groupCaptions(id)||[]),text].filter(Boolean).join('\n');
    const previous=draftVersions.get(key)||readDraftDisk(key);
    if(drafts.has(key)&&drafts.get(key)===text&&(draftReplyIds.get(key)||null)===replyId&&previous?.revision>0&&value===text&&!draftWrites.has(key)){if(s)s.draftTouched=false;return;}
    if(!previous&&!drafts.has(key)&&!value&&!replyId){if(s)s.draftTouched=false;return;}
    if(s)s.draftTouched=true;
    const revision=Math.max(Date.now()*1000,(previous?.revision||0)+1,(draftWrites.get(key)?.revision||0)+1);
    const ticket={revision,writer:draftWriter},c=K().context(),owner=draftWrites.get(key)||{},editSeq=s?.draftEditSeq;let saved=false;
    owner.revision=revision;owner.ticket=ticket;draftWrites.set(key,owner);cacheGroupDraft(key,{text,replyId});renderRows();
    // Share the room writer's sequencing and cancellation; version arbitration
    // on the group server additionally protects simultaneous devices.
    const current=()=>key===draftKey(id)&&draftWrites.get(key)===owner&&owner.ticket===ticket;
    void window.FPDraftWrite2202.enqueue(owner,current,async()=>{
      const sealed=value||replyId?await K().sealDraft(id,replyId?{v:2,text:value,replyId}:value,c):null;
      if(!current())return false;
      const record={...ticket,sealed};saveDraftDisk(key,record);saved=true;
      return pushDraft(id,key,record,c);
    }).finally(()=>{if(current()){draftWrites.delete(key);if(saved&&s&&valid(s)&&s.draftEditSeq===editSeq)s.draftTouched=false;if(saved)refreshListSoon();}});
  }
  async function syncDraft(id,remote,view=null){
    const key=draftKey(id);if(draftWrites.has(key)||view?.edit||view?.busy)return;
    const local=draftVersions.get(key)||readDraftDisk(key);
    if(view?.draftTouched){if(local?.revision>0&&draftOrder(local,remote)>0)void pushDraft(id,key,local,K().context());return;}
    try{
      if(remote&&(!local||draftOrder(remote,local)>0))await applyDraftRecord(id,remote,{view,remote:true});
      else if(local){
        // List hydration may finish between opening the composer and its first
        // history sync. A cached draft must also hydrate the untouched composer.
        if(!drafts.has(key)||view&&valid(view)&&!view.draftTouched&&view.input.value!==(drafts.get(key)||''))await applyDraftRecord(id,local,{view});
        if(local.revision>0&&draftOrder(local,remote)>0)void pushDraft(id,key,local,K().context());
        else if(!remote&&local.revision===0)writeGroupDraft(id,drafts.get(key)||'',draftReplyIds.get(key)||null);
      }
    }catch{}
  }
  async function hydrateDrafts(){
    const owner=signalOwner();
    for(const g of groups){if(owner!==signalOwner())return;await syncDraft(g.id,g.draft230,active?.id===g.id?active:null);}
    if(owner===signalOwner())renderRows();
  }
  async function restoreDraftReply(s){
    const id=s.pendingReplyId;if(!id||!valid(s)||s.reply||s.edit||s.composer?.dataset.forward214==='1')return;
    try{
      // Current membership/visibility always rechecked, including for a
      // checkpoint that refers to an old epoch or a deleted message.
      const {message}=await call('thread/message',{id:s.id,messageId:id});
      if(!valid(s)||s.pendingReplyId!==id||s.reply||s.edit||s.composer?.dataset.forward214==='1')return;
      let row=s.rows.get(id);if(!row?.plain){await K().fetchKeys(s.id,[message.epoch]);row={...message,plain:await K().openMessage(s.id,message)};}
      if(valid(s)&&s.pendingReplyId===id&&!s.reply&&!s.edit&&s.composer?.dataset.forward214!=='1'){s.pendingReplyId=null;composeReply(s,row,false,false);}
    }catch(e){if(valid(s)&&s.pendingReplyId===id&&['GROUP_MESSAGE_NOT_FOUND','GROUP_HISTORY_FORBIDDEN'].includes(e.message)){s.pendingReplyId=null;saveDraft(s);}}
  }
  async function directory(query='',create=false){
    if(!enabled)return;window.closeMobileMenu?.();
    const panel=shell('Группы'),body=el('div','fp-g230-directory');panel.append(body);
    const err=el('p','fp-g230-error');body.append(err);
    if(session())body.append(button('Создать группу',()=>createGroup(panel),'fp-g230-btn primary'));
    const search=field(body,'Поиск по названию',query);search.placeholder='Название группы';
    const results=el('div','fp-g230-directory-results');body.append(results);
    const own=()=>{results.replaceChildren();for(const g of groups)results.append(row(titleFor(g),types[g.type]+' · '+g.count+' участников',()=>openGroup(g.id)));if(!groups.length)results.append(el('p','fp-g230-muted','У вас пока нет групп'));};
    let timer=0,serial=0;
    async function find(){
      const n=++serial,q=search.value.trim();if(!q){own();return;}
      try{const data=await call('search',{q});if(n!==serial||!panel.isConnected)return;results.replaceChildren();for(const g of data.groups)results.append(row(g.title,types[g.type]+' · '+g.count+' участников',()=>groupPreview(g)));if(!data.groups.length)results.append(el('p','fp-g230-muted','Ничего не найдено'));
      if(data.next!==null){let offset=data.next;const more=button('Показать ещё',async()=>{try{const res=await call('search',{q,offset});if(n!==serial||!panel.isConnected)return;for(const g of res.groups)results.insertBefore(row(g.title,types[g.type]+' · '+g.count+' участников',()=>groupPreview(g)),more);offset=res.next;if(offset===null)more.remove();}catch(e){status(err,e);}});results.append(more);}
      }catch(e){if(n===serial&&panel.isConnected)status(err,e);}
    }
    search.oninput=()=>{clearTimeout(timer);serial++;timer=setTimeout(find,250);};
    const link=field(body,'Вступить по ссылке');link.placeholder='Ссылка-приглашение FPChat';
    body.append(action('Открыть приглашение',async()=>{const code=parseLink(link.value);if(!code)throw Error('GROUP_LINK_INVALID');await showLink(code);},err));
    if(create&&session())createGroup(panel);else{own();if(query)void find();}
  }
  function parseLink(raw){raw=String(raw||'').trim();if(/^[\w-]{43}$/.test(raw))return raw;try{const u=new URL(raw,location.origin);if(u.origin!==location.origin)return null;const code=new URLSearchParams(u.hash.slice(1)).get('groupInvite230');return /^[\w-]{43}$/.test(code||'')?code:null;}catch{return null;}}
  let linkTicket230=0;
  async function showLink(code){
    if(!enabled||!/^[\w-]{43}$/.test(code||''))return false;
    const owner=signalOwner(),epoch=window.navigationGeneration230?.(),oldOverlay=overlay,oldModal=modal,ticket=++linkTicket230;
    const current=()=>enabled&&owner===signalOwner()&&epoch===window.navigationGeneration230?.()&&oldOverlay===overlay&&oldModal===modal&&ticket===linkTicket230;
    try{const data=await call('link/preview',{code});if(!current())return false;if(!overlay)shell('Группы');groupPreview(data.group,code,data.approval);return true;}
    catch(e){if(!current())return false;if(!overlay)shell('Приглашение');const p=sheet('Приглашение');status(append(p,el('p','fp-g230-error')).lastChild,e);return false;}
  }
  function groupPreview(g,code=null,approval=false){
    const body=sheet(g.title);if(!body)return;
    const error=el('p','fp-g230-error');append(body,avatar(g.title,g.avatar),el('h2','',g.title),el('p','fp-g230-muted',types[g.type]+' · '+g.count+' / 100'),g.description?el('p','',g.description):null,error);
    if(g.member){body.append(button('Открыть группу',()=>openGroup(g.id),'fp-g230-btn primary'));return;}
    const request=code?approval:g.type==='closed';
    if(g.banned){body.append(el('p','fp-g230-muted','Вступление недоступно'));return;}
    if(request&&!g.requests){body.append(el('p','fp-g230-muted','Вступление только по приглашению'));return;}
    body.append(action(request?'Подать заявку':'Вступить',async()=>{await K().identity();const res=await call(code?'link/join':request?'request':'join',code?{code}:{id:g.id});await list(true);if(!currentSheet(body))return;if(res.group)await openGroup(g.id);else{error.textContent='Заявка отправлена. Решение придёт в системный чат FPChat.';}},error,'fp-g230-btn primary'));
  }
  function participantPicker(body,selected,err,max=99){
    const owner=signalOwner(),chosen=el('div','fp-g230-choice-list'),contacts=el('div','fp-g230-choice-list'),found=el('div','fp-g230-choice-list');
    const input=field(body,'Поиск по @username');input.placeholder='@username';input.autocomplete='off';
    const key=c=>c.username?'u:'+c.username.toLowerCase():'c:'+c.contactId;
    const buttons=new Map();
    function paint(){chosen.replaceChildren();for(const [k,c] of selected){chosen.append(button(c.name+' ×',()=>{selected.delete(k);paint();},'fp-g230-chip'));}for(const [k,bs] of buttons)for(const b of bs){b.classList.toggle('selected',selected.has(k));b.setAttribute('aria-pressed',String(selected.has(k)));}count.textContent='Выбрано: '+selected.size+' / '+max;}
    const count=el('small','fp-g230-muted');
    function choice(c,host){
      const k=key(c),b=row(c.name,c.username?'@'+c.username:'Контакт',()=>{if(selected.has(k))selected.delete(k);else if(selected.size<max)selected.set(k,c);else{err.textContent='Достигнут лимит участников';return;}status(err);paint();});
      if(!buttons.has(k))buttons.set(k,[]);buttons.get(k).push(b);host.append(b);paint();
    }
    async function lookup(){const query=input.value.trim();if(!query)return;found.replaceChildren();try{
      const u=await window.FPUsernameSearch143.lookupUser(query);if(!body.isConnected||owner!==signalOwner())return;
      if(!u||u.isSelf||u.role==='service'){found.append(el('p','fp-g230-muted','Пользователь не найден'));return;}
      choice({username:u.username,name:u.displayName||u.username},found);
    }catch{if(body.isConnected)found.append(el('p','fp-g230-muted','Не удалось найти пользователя'));}}
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();void lookup();}};
    append(body,button('Найти',lookup,'fp-g230-btn'),found,count,chosen,el('h3','','Контакты'),contacts);
    window.FPContacts201.refresh().then(contactsList=>{if(!contacts.isConnected||owner!==signalOwner())return;for(const c of contactsList||[])choice({contactId:c.id,username:c.username,name:c.displayName},contacts);if(!contacts.children.length)contacts.append(el('p','fp-g230-muted','Нет контактов'));}).catch(()=>{if(contacts.isConnected)contacts.append(el('p','fp-g230-muted','Не удалось загрузить контакты'));});paint();
  }
  function inviteTarget(c){return c.contactId?{contactId:c.contactId}:{username:c.username};}
  function joinGroup(){
    const panel=shell('Вступить в группу'),body=el('div','fp-g230-directory');panel.append(body);
    const link=field(body,'Ссылка-приглашение FPChat'),err=el('p','fp-g230-error');
    append(body,err,action('Открыть приглашение',async()=>{const code=parseLink(link.value);if(!code)throw Error('GROUP_LINK_INVALID');await showLink(code);},err,'fp-g230-btn primary'));
  }
  function createGroup(){
    if(!session())return;
    const panel=shell(),body=el('div','fp-g230-directory fp-g230-create-flow'),selected=new Map(),owner=signalOwner();let details={title:'',description:'',type:'private',history:'hidden'},creating=false;
    const head=topTitle(panel,'Новая группа',()=>{close(false);window.setView?.('create');});panel.append(body);
    function stepOne(){body.replaceChildren();panel._back230=()=>{close(false);window.setView?.('create');};const err=el('p','fp-g230-error');head.querySelector('strong').textContent='Новая группа';head.querySelector('button').onclick=()=>{close(false);window.setView?.('create');};
      participantPicker(body,selected,err);append(body,err,button('Далее',stepTwo,'fp-g230-btn primary'));}
    function stepTwo(){body.replaceChildren();head.querySelector('strong').textContent='О группе';panel._back230=()=>{if(!creating){details={title:title.value,description:desc.value,type:type.value,history:history.value};stepOne();}};head.querySelector('button').onclick=panel._back230;
      const title=field(body,'Название',details.title);title.maxLength=100;
      const desc=field(body,'Описание',details.description);desc.maxLength=500;
      const type=select(body,'Тип группы',Object.entries(types),details.type),history=select(body,'История для новых участников',[['hidden','Скрыта'],['visible','Доступна']],details.history),err=el('p','fp-g230-error');
      append(body,el('p','fp-g230-muted','Приглашений: '+selected.size),err,action('Создать',async()=>{
        if(!title.value.trim()){err.textContent='Укажите название';return;}
        creating=true;try{await K().identity();if(!panel.isConnected||owner!==signalOwner())return;
          const {group}=await call('create',{title:title.value,description:desc.value,type:type.value,history:history.value});
          if(owner!==signalOwner())return;let skipped=0;
          try{await K().prepareEpoch(group.id,group.membershipRevision);}catch{}
          for(const c of selected.values()){if(owner!==signalOwner())return;try{await call('invite',{id:group.id,...inviteTarget(c)});}catch{skipped++;}}
          await list(true);if(panel.isConnected&&owner===signalOwner()){await openGroup(group.id);if(skipped&&active)active.error.textContent='Не все приглашения отправлены: '+skipped;}
        }finally{creating=false;}
      },err,'fp-g230-btn primary'));
    }stepOne();
  }
  function nearBottom(s){return !s.hasNewer&&s.feed.scrollHeight-s.feed.clientHeight-s.feed.scrollTop<=40;}
  const historyOwner=()=>window.FPHistory174;
  const storeOwner=()=>window.FPMessageStore172;
  const groupStore=s=>'group230:'+s.id;
  const cachedRow=(s,id)=>storeOwner()?.groupGet(groupStore(s),id);
  function historyAdapter(s){
    const c=K().context();return {kind:'group',history:{},context:{signal:s.controller.signal},current:()=>valid(s),
      page:(params,signal)=>K().call('thread/history',{id:s.id,...params},c,signal)};
  }
  async function decodePage(s,rows,current=()=>valid(s)){
    if(!current())return [];
    const items=rows.map(row=>storeOwner().groupUpsert(groupStore(s),row)).filter(Boolean);
    const epochs=[...new Set(items.filter(r=>!r.deleted&&r.plain===undefined).map(r=>r.epoch))];
    for(let i=0;i<epochs.length&&current();i+=100)try{await K().fetchKeys(s.id,epochs.slice(i,i+100));}catch{}
    for(const row of items){if(!current())return [];if(row.deleted||row.plain!==undefined)continue;
      try{const plain=await K().openMessage(s.id,row);if(!current())return [];const live=cachedRow(s,row.id);if(live?.sealed===row.sealed&&!live.deleted)live.plain=plain;}catch{}
    }
    return items.map(r=>cachedRow(s,r.id)).filter(Boolean);
  }
  function updateBottomButton(s){
    if(!s.bottomButton)return;const bottom=nearBottom(s);if(bottom)s.newIds.clear();
    s.bottomButton.classList.toggle('hidden',!s.historyReady||bottom);
    const unread=Math.max(s.unreadCount||0,s.newIds.size);s.bottomButton.textContent=unread?formatUnreadLabel(unread):'Вниз ↓';
  }
  function scheduleSync(s,delay=150){if(!valid(s))return;clearTimeout(s.timer);s.timer=setTimeout(()=>void sync(s),delay);}
  // Adapter for the existing checklist/location owners. View validity is
  // separate from account validity: a user-started live broadcast can remain
  // active while visiting another chat, but must never survive an account switch.
  function structuredContext(s){
    const id=s.id,owner=s.owner,c=K().context(),flights=new Map();
    let epoch=s.epoch;
    const alive=()=>owner===signalOwner(),current=()=>valid(s),view=()=>active?.id===id&&valid(active)?active:null;
    function convert(e){
      const code=e.code||e.message;e.code=code;
      if(['GROUP_MEMBER_REQUIRED','GROUP_FORBIDDEN','GROUP_HISTORY_FORBIDDEN','GROUP_IDENTITY_MIGRATION_REQUIRED','LOCATION_FORBIDDEN','CHECKLIST_FORBIDDEN'].includes(code))e.status=403;
      if(['GROUP_NOT_FOUND','GROUP_MESSAGE_NOT_FOUND','CHECKLIST_NOT_FOUND','LOCATION_NOT_FOUND','CHECKLIST_ITEM_NOT_FOUND'].includes(code))e.status=404;
      if(/CONFLICT|EPOCH_CHANGED|KEY_WAIT/.test(code))e.status=409;
      if(code==='CHECKLIST_REVISION_CONFLICT')e.message='Список изменился. Повторите действие.';
      return e;
    }
    async function request(route,body,signal=null){
      if(!alive())throw convert(Error('GROUP_ACCOUNT_CHANGED'));
      try{const r=await K().call(route,{id,...body},c,signal);if(Number.isInteger(r.epoch))epoch=r.epoch;return r;}catch(e){throw convert(e);}
    }
    async function keyReady(kind){
      if(!alive())throw Error('GROUP_ACCOUNT_CHANGED');
      const live=view();if(live?.epoch)epoch=Math.max(epoch||0,live.epoch);
      if(!epoch)epoch=(await request('info',{})).group.membershipRevision;
      if(!K().hasEpoch(id,epoch,c)){
        if(!await K().prepareEpoch(id,epoch,c))throw Error('GROUP_KEY_WAIT');
      }
      return epoch;
    }
    const adapter={id,roomId:'group230:'+id,owner,signal:s.controller.signal,current,alive,
      get title(){return view()?.group?.title||s.group?.title||'Группа';},
      allowed:k=>!!view()&&isAdmin(view(),k),
      async restore(){if(!alive())return null;if(!view()&&!await openGroup(id))return null;return view()?.structuredContext||null;},
      async jump(messageId){const a=await adapter.restore();if(a&&view())await jump(view(),messageId);},
      async encrypt(kind,value){const e=await keyReady(kind);return K().sealField(id,e,kind,value,c);},
      async decrypt(kind,field){
        if(!alive())throw Error('GROUP_ACCOUNT_CHANGED');
        if(!K().hasEpoch(id,field.epoch,c)){
          let f=flights.get(field.epoch);
          if(!f){f=K().fetchKeys(id,[field.epoch],c).finally(()=>flights.delete(field.epoch));flights.set(field.epoch,f);}
          await f;
        }
        return K().openField(id,kind,field,c);
      },
      async received(message){if(view())await merge(view(),[message],{stick:true});},
      async api(kind,messageId,method='GET',body={},signal=null){
        if(method==='POST'){
          const live=view();if(!current()||!live?.keyReady||!isAdmin(live,kind)||live.busy)throw convert(Error('GROUP_FORBIDDEN'));
          const {clientMessageId,title}=body,client=clientMessageId,e=await keyReady(kind);
          if(!current())throw Error('GROUP_ACCOUNT_CHANGED');
          live.busy=true;syncGroupComposer(live);
          try{
            const sealed=await K().sealMessage(id,e,client,kind,{text:String(title),files:[]},c);
            const structured=kind==='checklist'?{mode:body.mode,items:body.items}:{type:body.type,minutes:body.minutes,point:body.point};
            const data=await request('thread/send',{epoch:e,clientId:client,kind,sealed,structured,replyId:live.reply?.id||null});
            if(current()){live.reply=null;live.replyBar.hidden=true;scheduleSync(live,100);}
            return data;
          }finally{if(current()){live.busy=false;syncGroupComposer(live);}}
        }
        const route=method==='PATCH'?kind+'/update':messageId?kind+'/get':kind+'/list';
        // Checklist actions are scoped to the open view; live-location updates
        // use the same transport even when the sender navigates elsewhere.
        if(kind==='checklist'&&!current())throw Error('GROUP_ACCOUNT_CHANGED');
        if(method==='PATCH'&&kind==='checklist')await keyReady(kind);
        return request(route,{...body,...(messageId?{messageId}:{})},signal);
      }
    };
    return adapter;
  }
  function pinContext(s){
    const current=()=>valid(s),c=K().context();
    async function hydrate(raw){
      const epochs=[...new Set(raw.map(p=>p.message.epoch).filter(e=>!K().hasEpoch(s.id,e,c)))];
      for(let i=0;i<epochs.length&&current();i+=100)try{await K().fetchKeys(s.id,epochs.slice(i,i+100),c);}catch{}
      const pins=[];
      for(const pin of raw){
        if(!current())return [];
        const r=pin.message;let plain;
        try{const local=s.rows.get(r.id);plain=local?.sealed===r.sealed?local.plain:undefined;plain??=await K().openMessage(s.id,r,c);}catch{}
        if(!current())return [];
        const preview=plain?summary({...r,plain}):'Сообщение недоступно';
        const name=r.author?.name||'Участник';
        pins.push({...pin,mine:r.mine,canDelete:r.canDelete,unavailable:!plain,preview,searchText:(name+' '+preview).toLocaleLowerCase('ru-RU'),
          message:{type:r.attachments.length?'media':'text',sender_name:name,created_at:new Date(r.created).toISOString(),media:(r.attachments||[]).map(f=>{const meta=plain?.files?.find(v=>v.id===f.id);return {media_kind:f.kind==='files'?'file':f.kind==='voice'?'audio':meta?.type?.startsWith('video/')?'video':'image'};})}});
      }
      return pins;
    }
    return {group230:true,roomId:'group230:'+s.id,feed:s.feed,panel:s.panel,before:s.error,current,
      canShared:()=>current()&&isAdmin(s,'pin'),jump:id=>current()&&jump(s,id),
      async list(){if(!current())return [];const data=await K().call('thread/pins',{id:s.id},c,s.controller.signal);return hydrate(data.pins);},
      async mutate(messageId,scope,action){if(!current())throw Error('GROUP_ACCOUNT_CHANGED');const data=await K().call('thread/pin',{id:s.id,messageId,scope,action},c,s.controller.signal);scheduleSync(s,200);return hydrate(data.pins);},
      async remove(id){if(!current())return false;const row=s.rows.get(id);if(row)return !!await deleteGroupMessage(s,id);
        const data=await K().call('thread/delete',{id:s.id,messageId:id},c,s.controller.signal);if(current())scheduleSync(s,100);return !!data.message;}
    };
  }
  async function mentionTargets(id,text,c=K().context(),signal=null){
    const names=window.FPChatPresentation230.mentionNames(text);if(!names.length)return [];
    const {people}=await K().call('thread/mention-candidates',{id},c,signal);
    return people.filter(p=>names.includes(p.username.toLowerCase())).map(p=>p.id);
  }
  async function openMention(s,name){
    if(!valid(s))return;
    try{const {people}=await K().call('thread/mention-candidates',{id:s.id},undefined,s.controller.signal);
      const p=people.find(p=>p.username.toLowerCase()===name);if(p&&valid(s))await openMemberProfile(s,p.id);
    }catch{}
  }
  function scheduledContext(s){
    const current=()=>valid(s),c=K().context(),roomId='group230:'+s.id;
    return {group230:true,roomId,form:s.composer,signal:s.controller.signal,current,
      eligible:(mode,media)=>current()&&!s.edit&&!s.busy&&(mode==='list'||s.keyReady&&(media||isAdmin(s,'text'))),
      snapshot:()=>({text:s.input.value,replyId:s.reply?.id||null}),
      consume(snapshot){if(current()&&!s.edit&&s.input.value===snapshot.text&&(s.reply?.id||null)===snapshot.replyId)finishComposeMode(s,true);},
      canEdit:item=>current()&&s.keyReady&&isAdmin(s,item.kind)&&(item.kind==='text'||item.epoch===s.epoch),
      async request(method,id,body,signal){
        if(!current())throw Error('GROUP_ACCOUNT_CHANGED');
        const route={GET:'list',POST:'create',PATCH:'update',DELETE:'delete'}[method];
        const {replyToMessageId,...fields}=body||{};
        const data=await K().call('scheduled/'+route,{id:s.id,...fields,...(method==='POST'?{replyId:replyToMessageId??null}:{}),...(id?{clientId:id}:{})},c,signal);
        if(!current())throw Error('GROUP_ACCOUNT_CHANGED');
        if(method!=='GET')scheduleSync(s,100);
        return data;
      },
      async decrypt(item){
        if(!current())throw Error('GROUP_ACCOUNT_CHANGED');
        if(!K().hasEpoch(s.id,item.epoch,c))await K().fetchKeys(s.id,[item.epoch],c);
        if(!current())throw Error('GROUP_ACCOUNT_CHANGED');
        return K().openMessage(s.id,item,c);
      },
      async encrypt(text,item,plain,clientId){
        if(!current()||!s.keyReady||!isAdmin(s,item?.kind||'text'))throw Error('GROUP_FORBIDDEN');
        const epoch=s.epoch,kind=item?.kind||'text';
        if(item&&item.kind!=='text'&&item.epoch!==epoch)throw Error('GROUP_EPOCH_CHANGED');
        const sealed=await K().sealMessage(s.id,epoch,item?.clientId||clientId,kind,{...(plain||{files:[]}),text},c);
        if(!current()||epoch!==s.epoch)throw Error('GROUP_EPOCH_CHANGED');
        return {epoch,kind,sealed,mentionIds:await mentionTargets(s.id,text,c,s.controller.signal)};
      }
    };
  }
  async function openGroup(id,target=null,options={}){
    if(!enabled)return false;
    if(!options.notification)window.clearConversationPush230?.();
    if(active?.id===id&&valid(active)&&active.group&&active.historyReady){
      const s=active;if(options.notification&&!await sync(s,true))return false;
      if(!valid(s))return false;
      if(target)return (await jump(s,target))!==false;
      return true;
    }
    const panel=shell(null,true),s={id,owner:signalOwner(),panel,rows:storeOwner().groupWindow("group230:"+id),nodes:new Map(),days:new Map(),newIds:new Set(),historyReady:false,unreadCount:0,unreadAnchor:null,people:new Map(),peopleRevision:null,peopleTicket:0,urls:new Set(),loaded:new Set(),readSent:new Set(),closed:false,busy:false,after:null,more:false,pending:false,reply:null,edit:null,target,sendId:null,controller:new AbortController()};
    active=s;s.historyAdapter=historyAdapter(s);s.structuredContext=structuredContext(s);panel.dataset.groupChat230='1';s.layerRelease=window.FPLayer173?.claim('chat','group-chat-'+(++scopeSerial));renderRows();
    const headerTemplate=el('template');headerTemplate.innerHTML=window.FPChatPresentation230.headerMarkup({group:true,title:'Группа'});
    const head=headerTemplate.content.firstElementChild,identity=$('.fp-g230-identity',head),av=$('.fp-g230-avatar',head);
    identity.onclick=()=>void groupProfile(s);
    $('#groupBack230',head).onclick=back;
    $('#groupReload230',head).onclick=e=>{
      if(!valid(s))return;
      const current=()=>valid(s);
      void window.FPChatPresentation230.withRefresh(e.currentTarget,current,()=>window.FPSyncCoordinator176.refreshConversation({kind:'group',id:s.id,current}));
    };
    $('#groupMenu230',head).onclick=()=>settings(s);
    panel.append(head);
    s.title=$('strong',identity);s.subtitle=$('small',identity);s.avatar=av;
    window.updateChatHeaderBadge230?.();
    s.error=el('div','fp-g230-error chat-error');s.error.setAttribute('role','status');panel.append(s.error);
    s.feed=el('div','fp-g230-feed messages');s.feed.setAttribute('aria-label','Сообщения группы');panel.append(s.feed);window.FPChatPresentation230.bindMentionLinks(s.feed,name=>openMention(s,name),s.controller.signal);
    s.pinContext=pinContext(s);window.FPScroll173?.beginGroup(s.feed,'group230:'+s.id);
    s.bottomButton=button('Вниз ↓',()=>{void goGroupUnread(s);},'new-messages-pill hidden');panel.append(s.bottomButton);
    s.older=button('Загрузить предыдущие сообщения',()=>older(s),'fp-g230-older');s.older.hidden=true;s.feed.append(s.older);
    s.replyBar=el('div','reply-composer-bar');s.replyBar.hidden=true;panel.append(s.replyBar);
    const previewRoot=el('div');previewRoot.id='mediaPreviewRoot';overlay.append(previewRoot);
    s.mediaView=mediaView230(id,s.owner,'group-media:'+scopeSerial);
    const template=el('template');template.innerHTML=window.FPComposerMarkup230(true);
    const composer=template.content.firstElementChild,picker=$('#groupMediaInput230',composer),documents=$('#groupDocumentInput230',composer),attach=$('.composer-attach',composer);
    s.input=$('#groupMsgInput230',composer);s.input.maxLength=16000;s.send=$('#groupSendBtn230',composer);s.composer=composer;s.scheduledContext=scheduledContext(s);panel.append(composer);window.FPMediaSend170?.syncDock();
    s.expressionView={token:'group230:'+scopeSerial,roomId:'group230:'+s.id,context:{signal:s.controller.signal},group230:{current:()=>valid(s),feed:s.feed,pin:()=>nearBottom(s)?()=>requestAnimationFrame(()=>{if(valid(s))window.FPScroll173?.requestBottom(s.feed);}):null,mediaView:s.mediaView,sendExternal:code=>sendSpecial(s,'gif_sticker',code)}};
    window.FPExpressions221?.bind(composer,s.expressionView);
    window.FPVoice?.mountGroup?.(composer,{id:s.id,current:()=>valid(s),hasFiles:()=>false,canSend:()=>canCompose(s),canRecord:()=>valid(s)&&s.keyReady&&!s.busy&&!s.edit&&isAdmin(s,'voice'),send:data=>sendGroupVoice(s,data)});
    attach.setAttribute('aria-haspopup','dialog');attach.setAttribute('aria-expanded','false');
    attach.onclick=e=>{e.preventDefault();if(valid(s))window.FPChecklist189?.attachments(s.id,picker,documents,attach,{current:()=>valid(s),signal:s.controller.signal,allowed:k=>isAdmin(s,k),location:isAdmin(s,'location')&&window.FPLocation194?()=>window.FPLocation194.create(s.structuredContext.roomId,s.structuredContext):null,checklist:isAdmin(s,'checklist')?()=>window.FPChecklist189.create(s.structuredContext.roomId,s.structuredContext):null});};
    window.FPChatPresentation230.bindMentions(s.input,{current:()=>valid(s)&&canCompose(s),signal:s.controller.signal,
      candidates:async()=>{const data=await K().call('thread/mention-candidates',{id:s.id},undefined,s.controller.signal);return data.people;}});
    window.FPComposer177.bindLifecycle(composer,s.input,{current:()=>valid(s),sendOnEnter:()=>matchMedia('(min-width:901px)').matches,onInput:()=>{
      s.draftTouched=true;s.draftEditSeq=(s.draftEditSeq||0)+1;
      if(window.FPForward214?.captureInput('group230:'+s.id,s.input))return;
      clearTimeout(s.draftTimer);s.draftTimer=setTimeout(()=>saveDraft(s),200);
    }});
    composer.onsubmit=e=>{e.preventDefault();void window.FPSendManager177?.dispatch(()=>send(s));};
    for(const [fileInput,fileMode] of [[picker,false],[documents,true]])fileInput.onchange=()=>{
      const files=Array.from(fileInput.files||[]);fileInput.value='';
      if(valid(s)&&files.length)void openMediaPreviewFromFiles(files,fileMode,null,s.mediaView);
    };
    syncGroupComposer(s);window.FPViewport173?.settle();window.FPViewport136?.sync();
    s.feed.onscroll=()=>{if(!valid(s)||!s.historyReady)return;if(s.feed.scrollTop<80&&s.more)void older(s);else if(s.feed.scrollHeight-s.feed.clientHeight-s.feed.scrollTop<80&&s.hasNewer)void newer(s);updateBottomButton(s);queueRead(s);};
    window.sendClientState?.();window.FPTyping230?.transition();
    await restoreDraft(s);if(!valid(s))return false;window.FPForward214?.enterGroup?.();
    try{await K().identity();if(!valid(s))return false;const ok=await sync(s,true);return valid(s)&&!!s.group&&ok===true&&s.targetResult!==false;}
    catch(e){if(valid(s))status(s.error,e);return false;}
  }
  function sync(s,force=false){
    if(!valid(s)||document.hidden||navigator.onLine===false)return Promise.resolve(false);
    if(s.syncFlight){if(!force)s.pending=true;return s.syncFlight;}
    clearTimeout(s.timer);s.syncing=true;
    const work=syncWorker(s,force).finally(()=>{if(s.syncFlight===work)s.syncFlight=null;});
    s.syncFlight=work;return work;
  }
  async function syncCurrent(id,{catalog=false}={}){
    const s=active;if(!s||s.id!==id||!valid(s))return false;
    // Join the existing authorised cursor flight; do not rebuild DOM or
    // manufacture a successful result while it is still running.
    const [ok,listed]=await Promise.all([sync(s,true),catalog?list(true).catch(()=>false):true]);
    if(!ok||!listed||!valid(s))return false;
    // Drain bounded change pages for an explicit refresh. The existing timer
    // continues recovery if the server still has more changes.
    if(catalog)for(let i=0;i<10&&s.moreChanges&&valid(s);i++)if(!await sync(s,true))return false;
    return valid(s)&&(!catalog||!s.moreChanges);
  }
  async function syncWorker(s,force){
    let response,ok=false;
    const diagnostic=window.FPRuntime169?.loading,trace=diagnostic?.begin(s.after===null?'group-open':'group-sync');
    try{
      const request={id:s.id};if(s.after!==null)request.after=s.after;
      if(window.FPAppearance215?.prefs().alwaysRead===true){
        const bounds=s.feed.getBoundingClientRect();request.readPolicyIds=[...s.rows.values()].filter(r=>{const rect=s.nodes.get(r.id)?.node.getBoundingClientRect();return r.mine&&!r.deleted&&r.read===1&&rect&&rect.bottom>bounds.top&&rect.top<bounds.bottom;}).slice(0,50).map(r=>r.id);
      }
      diagnostic?.step(trace,'network-start');response=await K().call('thread/sync',request,undefined,s.controller.signal);diagnostic?.step(trace,'response-ready');if(!valid(s))return false;
      const wasBottom=nearBottom(s),initial=s.after===null,priorChange=s.after,priorRevision=s.group?.revision;
      if(s.group&&(s.group.me.id!==response.group.me.id||s.group.me.historyFloor!==response.group.me.historyFloor)){
        positionMembers.delete(s.id);throw Error('GROUP_HISTORY_CHANGED');
      }
      s.group=response.group;positionMembers.set(s.id,{member:s.group.me.id,owner:s.owner});if(initial)window.rememberReloadChat230?.('group',s.id);s.title.textContent=titleFor(s.group);s.baseSubtitle=s.group.count+' участников'+(Number.isInteger(s.group.online)?' · '+s.group.online+' онлайн':'');s.subtitle.textContent=s.baseSubtitle;window.FPTyping230?.render();setAvatar(s.avatar,s.group.title,s.group.avatar,'group230:'+s.id);
      if(initial)s.more=response.more;
      const membershipChanged=s.epoch!==s.group.membershipRevision;s.epoch=s.group.membershipRevision;
      diagnostic?.step(trace,'key-start');
      if(membershipChanged||!response.epochReady||s.needsShare||!s.keyReady){
        s.needsShare=false;
        try{s.keyReady=await K().prepareEpoch(s.id,s.epoch);}catch(e){s.keyReady=false;if(!['GROUP_EPOCH_CHANGED','GROUP_KEY_TARGET_CHANGED','GROUP_KEY_WAIT'].includes(e.message))throw e;}
      }else s.keyReady=true;
      if(!valid(s))return false;
      // Serve bounded outstanding old-key requests only if this device has
      // the authorised envelope. Current hidden-history users cannot grant it.
      for(const epoch of response.pendingEpochs||[])try{await K().prepareEpoch(s.id,epoch);}catch{}
      if(!valid(s))return false;
      if(priorRevision!==s.group.revision){window.FPReactionDetails188?.closeGroup(groupStore(s));clearPeople(s);}
      else if(Date.now()-(s.peopleRefreshed||0)>60000){s.peopleRefreshed=Date.now();void refreshPeople(s,false,true);}
      diagnostic?.step(trace,'key-ready');diagnostic?.step(trace,'history-start');
      s.unreadCount=Number(response.preview?.unread)||0;s.unreadAnchor=response.preview?.firstUnreadId||null;
      if(initial){
        const checkpoint=window.FPScroll173?.groupCheckpoint(s.feed,s.group.me.id,response.viewState);
        const target=checkpoint?(checkpoint.atBottom?null:checkpoint.anchorMessageId):s.unreadAnchor;
        let first={messages:response.messages,hasOlder:response.more,hasNewer:false};
        if(target&&!first.messages.some(r=>r.id===target&&!r.deleted)){
          try{first=await historyOwner().groupPage(s.historyAdapter,{anchor:target});}
          catch(e){if(e.message!=='GROUP_MESSAGE_NOT_FOUND')throw e;}
        }
        if(!valid(s))return false;
        await merge(s,first.messages,{replace:true,live:false,hasOlder:first.hasOlder,hasNewer:first.hasNewer});
        if(!valid(s))return false;
        window.FPScroll173?.applyGroupInitial(s.feed,s.group.me.id,checkpoint,s.unreadAnchor);
        s.historyReady=true;updateBottomButton(s);await syncDraft(s.id,response.preview?.draft230,s);await restoreDraftReply(s);if(!valid(s))return false;
      }else{
        // A change sequence can include an edit to a row older than the
        // loaded window. Do not mount that isolated row and create a gap.
        await merge(s,response.messages,{stick:wasBottom,live:true});
      }
      diagnostic?.step(trace,'history-ready');
      for(const item of response.readPolicy||[]){const row=s.rows.get(item.id);if(row&&!row.deleted&&row.read===1&&row.readAt!==item.readAt){row.readAt=item.readAt;const node=s.nodes.get(item.id)?.node;if(node)patchMeta(s,row,node.querySelector('.fp-g230-bubble'));}}
      s.after=response.change;s.older.hidden=!s.more;if(!initial)void syncDraft(s.id,response.preview?.draft230,s);
      window.FPMessagePins230?.bindGroup(s.pinContext,response.pinsVersion);
      syncGroupComposer(s);window.FPScheduled193?.bindGroup(s.scheduledContext,response.scheduledCount);
      if(!s.keyReady)s.error.textContent='Ожидание ключа группы. Другой участник должен открыть группу.';else if(s.error.textContent.startsWith('Ожидание ключа группы'))status(s.error);
      s.moreChanges=!!(response.more&&request.after!==undefined);if(s.moreChanges)s.pending=true;
      if(s.target){const target=s.target;s.target=null;s.targetResult=await jump(s,target);}
      if(!valid(s))return false;
      s.lastSyncError=null;if(!initial&&(force||s.memberListIds?.size||s.profileMemberIds?.size))void refreshPeople(s,false,true);queueRead(s);if(initial||priorChange!==s.after||priorRevision!==s.group.revision)refreshListSoon();ok=true;diagnostic?.step(trace,'ready');return true;
    }catch(e){
      diagnostic?.fail(trace,'history',e);
      s.lastSyncError=e?.message||'NETWORK';
      if(valid(s)){
        status(s.error,e);
        if(['GROUP_MEMBER_REQUIRED','GROUP_NOT_FOUND','GROUP_IDENTITY_MIGRATION_REQUIRED','GROUP_HISTORY_CHANGED'].includes(e.message)){
          window.FPMediaSend170?.revokeRoom('group230:'+s.id);
          // Do not continue showing a revoked group's plaintext.
          close();refreshListSoon();const notice=el('div','p-toast206',errorLabels[e.message]||'Нет доступа к группе');document.body.append(notice);setTimeout(()=>notice.remove(),3000);
        }
      }
      return false;
    }finally{diagnostic?.finish(trace,ok?'ok':valid(s)?'error':'cancelled');if(valid(s)){s.syncing=false;const pending=s.pending;s.pending=false;if(!document.hidden)scheduleSync(s,pending?220:15000);}}
  }
  function merge(s,rows,options={}){
    // Sync, older-page loads, edits and sends share one render queue. A stale
    // decrypt may not replace a later revision or move a different view.
    const task=(s.mergeFlight||Promise.resolve()).catch(()=>{}).then(()=>mergeRows(s,rows,options));
    s.mergeFlight=task;return task;
  }
  async function mergeRows(s,rows,{stick=false,prepend=false,live=true,replace=false,hasOlder,hasNewer,current=()=>valid(s)}={}){
    if(!current())return false;
    const accepted=s.textRetry&&rows.some(r=>r.mine&&r.clientId===s.textRetry.clientId);
    if(accepted){s.pendingText?.remove();s.pendingText=null;if(!s.busy){const intent=s.textRetry;s.textRetry=null;if(!s.edit&&s.input.value===intent.raw&&(s.reply?.id||null)===intent.replyId)finishComposeMode(s,true);}}
    const previousIds=[...s.rows.keys()].sort((a,b)=>a-b),first=previousIds[0]||0,last=previousIds.at(-1)||0;
    const retryKeys=replace?[]:[...s.rows.values()].filter(r=>!r.deleted&&r.plain===undefined&&!rows.some(x=>x.id===r.id));
    const items=await decodePage(s,[...rows,...retryKeys],current);if(!current())return false;
    // Sync updates the canonical cache even outside the mounted window.
    // New messages cannot create a gap in an older window.
    const additions=items.filter(row=>replace||!live||s.rows.has(row.id)||row.id>=first&&(!s.hasNewer||row.id<=last));
    if(live)for(const row of items){s.latestKnownId=Math.max(s.latestKnownId||0,row.id);if(row.id>last&&!row.mine&&!row.deleted&&row.unread)s.newIds.add(row.id);if(row.deleted)s.newIds.delete(row.id);}while(s.newIds.size>300)s.newIds.delete(s.newIds.values().next().value);
    const anchor=s.historyReady&&!replace?historyOwner().captureAnchor(s.feed,[...s.feed.querySelectorAll(':scope > [data-message230]')],n=>Number(n.dataset.message230)):null;
    const range=historyOwner().boundIds([...(replace?[]:previousIds),...additions.map(r=>r.id)],prepend?'older':'newer',stick?null:anchor?.id);
    if(hasOlder!==undefined)s.more=!!hasOlder;
    if(hasNewer!==undefined)s.hasNewer=!!hasNewer;
    s.more=!!s.more||range.older;s.hasNewer=!!s.hasNewer||range.newer;
    if((s.latestKnownId||0)>(range.ids.at(-1)||0)||live&&items.some(row=>row.id>last&&!range.ids.includes(row.id)))s.hasNewer=true;
    window.FPScroll173?.positionState?.beforeMutation(s.feed);
    const wanted=new Set(range.ids);for(const [id,entry] of s.nodes)if(!wanted.has(id)){window.FPReactionManager188?.releaseMessage(groupStore(s),id);entry.node.dataset.fpEvicted174='1';releaseMedia(s,entry.node);entry.node.remove();s.nodes.delete(id);}
    s.rows.replace(range.ids);
    const ordered=[...s.rows.values()].sort((a,b)=>a.id-b.id),usedDays=new Set();
    if(s.unreadDivider&&!wanted.has(s.unreadAnchor)){s.unreadDivider.remove();s.unreadDivider=null;}
    // Replace only rows whose revision/decryption state changed, not the composer,
    // active menu, video element, or entire chat on each sync.
    let previous=s.older,prior=null,priorDay='';
    for(const row of ordered){
      const reactions=window.FPReactionManager188;
      if(row.deleted)reactions?.destroyMessage(groupStore(s),row.id);
      else {const signature=JSON.stringify([row.reactionRevision,row.reactions,row.myReactions]);if(s.nodes.get(row.id)?.reactionSignature!==signature||!reactions?.get(groupStore(s),row.id))reactions?.applyAuthoritative(groupStore(s),row.id,row);}
      const signature=JSON.stringify([row.sealed,row.deleted,row.plain!==undefined,row.author?.name,row.forwarded,row.replyId,row.attachments]);
      const metaSignature=JSON.stringify([row.read,row.readAt,row.edited,row.reactions,row.mentioned,isAdmin(s,'react'),window.FPAppearance215?.prefs().alwaysRead===true]);
      let entry=s.nodes.get(row.id);
      if(!entry||entry.signature!==signature){
        const node=messageNode(s,row),old=entry?.node;
        if(old){releaseMedia(s,old);old.replaceWith(node);}
        entry={node,signature,metaSignature,structuredRevision:row.structured?.revision,structuredRights:s.group?.me?.permissions?.join(',')};s.nodes.set(row.id,entry);
      }else if(metaSignature!==entry.metaSignature&&!row.deleted){
        patchMeta(s,row,entry.node.querySelector('.fp-g230-bubble'));entry.metaSignature=metaSignature;
      }
      entry.reactionSignature=JSON.stringify([row.reactionRevision,row.reactions,row.myReactions]);
      const quote=entry.node.querySelector('.reply-block[data-reply-message230]');
      if(quote){
        const parent=cachedRow(s,row.replyId),visible=parent&&!parent.deleted&&parent.plain;
        quote.querySelector('.reply-block-author').textContent=visible?(parent.mine?'Вы':parent.author?.name||'Участник'):'Ответ на сообщение';
        quote.querySelector('.reply-block-preview').textContent=visible?summary(parent):'Сообщение недоступно';
      }
      const rightsSignature=s.group?.me?.permissions?.join(',');
      if(row.structured&&(entry.structuredRevision!==row.structured.revision||entry.structuredRights!==rightsSignature)){
        entry.structuredRevision=row.structured.revision;entry.structuredRights=rightsSignature;
        if(row.kind==='checklist')window.FPChecklist189?.refreshGroup(entry.node);else if(row.kind==='location')window.FPLocation194?.refreshGroup(entry.node);
      }
      const day=getLocalDayKey(row.created);
      if(day&&day!==priorDay){
        let divider=s.days.get(day);if(!divider){divider=el('div','date-sep',formatDateSeparator(row.created));divider.setAttribute('role','separator');s.days.set(day,divider);}else divider.textContent=formatDateSeparator(row.created);
        usedDays.add(day);if(previous.nextElementSibling!==divider)s.feed.insertBefore(divider,previous.nextElementSibling);previous=divider;
      }
      if(s.unreadAnchor===row.id&&!row.deleted){
        if(!s.unreadDivider){s.unreadDivider=el('div','new-messages-divider');s.unreadDivider.setAttribute('role','separator');s.unreadDivider.append(el('span','','Новые сообщения'));}
        if(previous.nextElementSibling!==s.unreadDivider)s.feed.insertBefore(s.unreadDivider,previous.nextElementSibling);previous=s.unreadDivider;
      }
      if(previous.nextElementSibling!==entry.node)s.feed.insertBefore(entry.node,previous.nextElementSibling);
      // Do not combine different or anonymous authors, deleted rows, or a
      // new conversation burst. Keep the individual message ID and media DOM.
      const grouped=!!prior&&row.id!==s.unreadAnchor&&day===priorDay&&!prior.deleted&&!row.deleted&&prior.mine===row.mine&&
        !!row.author?.id&&row.author.id===prior.author?.id&&row.created>=prior.created&&row.created-prior.created<=300000;
      entry.node.classList.toggle('continuation',grouped);
      if(prior)s.nodes.get(prior.id)?.node.classList.toggle('has-next-by-author',grouped);
      entry.node.classList.remove('has-next-by-author');
      previous=entry.node;prior=row;priorDay=day;
    }
    if(s.unreadDivider&&(!s.unreadCount||s.rows.get(s.unreadAnchor)?.deleted)){s.unreadDivider.remove();s.unreadDivider=null;s.unreadAnchor=null;}
    for(const [day,node] of s.days)if(!usedDays.has(day)){node.remove();s.days.delete(day);}
    if(s.historyReady){
      if(stick&&!s.hasNewer)window.FPScroll173?.requestBottom(s.feed);
      else if(!replace&&anchor)historyOwner().restoreAnchorFor(s.feed,anchor,id=>s.nodes.get(id)?.node);
      window.FPScroll173?.positionState?.refresh();updateBottomButton(s);
    }
    s.older.hidden=!s.more;window.FPMessageSelection230?.refreshGroup(s.id);
    void refreshPeople(s);
    const newest=ordered.filter(r=>!r.deleted).at(-1);if(newest?.plain&&!s.hasNewer){previews.set(s.id,{id:newest.id,edited:newest.edited,text:summary(newest)});renderRows();}
    window.FPGroupMediaGallery230?.invalidate(s.id,rows.filter(r=>r.deleted).map(r=>r.id));return true;
  }
  async function loadGroupEdge(s,direction){
    const older=direction==='older';if(!valid(s)||!(older?s.more:s.hasNewer)||!s.rows.size)return false;
    const ids=[...s.rows.keys()],params=older?{before:Math.min(...ids)}:{afterId:Math.max(...ids)};
    try{return await historyOwner().groupLoad(s.historyAdapter,params,(data,current)=>merge(s,data.messages,{prepend:older,live:false,current,...(older?{hasOlder:data.hasOlder}:{hasNewer:data.hasNewer})}));}
    catch(e){if(valid(s)&&e.name!=='AbortError')status(s.error,e);return false;}
  }
  function older(s){return loadGroupEdge(s,'older');}
  function newer(s){return loadGroupEdge(s,'newer');}
  async function jump(s,id,retryTail=true){
    if(!valid(s))return false;id=Number(id)||0;
    try{
      if(!id||!s.nodes.has(id)){
        const done=await historyOwner().groupLoad(s.historyAdapter,id?{anchor:id}:{},(data,current)=>merge(s,data.messages,{replace:true,live:false,hasOlder:data.hasOlder,hasNewer:data.hasNewer,current}),{replace:true});
        if(!done||!valid(s))return false;
      }
      if(!id){if(s.hasNewer)return retryTail?jump(s,0,false):false;window.FPScroll173?.navigateBottom(s.feed);return true;}
      const n=s.nodes.get(id)?.node;if(!n||n.dataset.deleted230)return 'unavailable';
      window.FPScroll173?.focus(n,'smooth',Math.max(8,(s.feed.clientHeight-n.offsetHeight)/2));n.classList.add('highlight');setTimeout(()=>n.classList.remove('highlight'),1200);return true;
    }catch(e){if(valid(s)&&e.name!=='AbortError')status(s.error,e);return e.message==='GROUP_MESSAGE_NOT_FOUND'?'unavailable':false;}
  }
  async function goGroupUnread(s){
    await historyOwner().goToUnread({current:()=>valid(s),firstUnread:()=>s.unreadCount?s.unreadAnchor:null,jump:id=>jump(s,id),
      bottom:()=>s.hasNewer?jump(s,0):window.FPScroll173?.navigateBottom(s.feed)});
    if(valid(s))updateBottomButton(s);
  }
  function resumeGroupRead178(){if(active&&valid(active))queueRead(active);}
  window.addEventListener('fpchat:layer173',resumeGroupRead178);
  document.addEventListener('visibilitychange',resumeGroupRead178);
  function queueRead(s){
    window.FPReadState178.scheduleBatch(s,{
      current:()=>valid(s)&&s.historyReady&&!modal,
      active:()=>valid(s),box:s.feed,
      candidates:()=>Array.from(s.rows.values(),row=>({id:row.id,node:s.nodes.get(row.id)?.node,eligible:!row.mine&&!row.deleted&&row.unread!==false&&!!row.plain})),
      send:ids=>K().call('thread/read',{id:s.id,ids},undefined,s.controller.signal),
      ack:batch=>{for(const id of batch){s.newIds.delete(id);const row=cachedRow(s,id);if(row&&row.unread!==false){row.unread=false;s.unreadCount=Math.max(0,s.unreadCount-1);}}if(!s.unreadCount&&s.unreadDivider){s.unreadDivider.remove();s.unreadDivider=null;s.unreadAnchor=null;}updateBottomButton(s);},
      after:refreshListSoon
    });
  }
  function releaseMedia(s,node){window.FPExpressions221?.disposeGroup(node);for(const player of node.querySelectorAll('.fp-voice-player'))window.FPVoice?.releaseGroupPlayer?.(player);for(const item of node.querySelectorAll('[data-blob230]')){const url=item.dataset.blob230;URL.revokeObjectURL(url);s.urls.delete(url);}}
  function patchMeta(s,row,bubble){
    for(const old of bubble.querySelectorAll(':scope > .fp-g230-meta,:scope > .fp-g230-reactions,:scope > .fp-g230-read-time'))old.remove();
    const footer=el('div','fp-g230-meta meta');if(row.mentioned)footer.append(el('span','fp-g230-mention-badge','@'));if(row.edited)footer.append(el('small','','изм.'));
    footer.append(el('span','',stamp(row.created)));
    if(row.mine){const receipt=button('',()=>readers(s,row),'fp-g230-receipt');receipt.innerHTML=window.FPChatPresentation230.receipt(row.read?'read':'sent');receipt.setAttribute('aria-label',row.read?'Прочитали сообщение':'Сообщение отправлено');footer.append(receipt);}
    bubble.append(footer);
    if(row.mine&&row.read&&window.FPAppearance215?.prefs().alwaysRead===true){
      bubble.append(button(row.read===1&&row.readAt?'Прочитано в '+stamp(row.readAt):'Прочитали: '+row.read,()=>readers(s,row),'fp-g230-read-time'));
    }
    window.FPReactionRenderer188?.mount(bubble.parentElement,groupStore(s),row);

  }
  function messageNode(s,row){
    const P=window.FPChatPresentation230,{row:outer,bubble}=P.messageShell({group:true,mine:row.mine});outer.dataset.message230=String(row.id);if(row.structured)outer.dataset.groupStructured230=row.structured.type;
    if(!row.mine&&!row.deleted){
      const author=row.author?.id?button('',()=>openMemberProfile(s,row.author.id),'fp-g230-author-line'):el('div','fp-g230-author-line'),name=el('span','fp-g230-author',row.author?.name||'Участник');
      if(row.author?.id){let hue=0;for(const c of row.author.id)hue=(hue*31+c.charCodeAt(0))%360;name.style.setProperty('--fp-g230-name-color',`hsl(${hue} 70% 50%)`);author.setAttribute('aria-label','Профиль '+name.textContent);}
      append(author,name);
      const face=row.author?.id?button('',()=>openMemberProfile(s,row.author.id),'fp-g230-author-avatar'):el('div','fp-g230-author-avatar');
      face.append(avatar(row.author?.name||'Участник'));face.dataset.member230=row.author?.id||'';face.dataset.name230=name.textContent;face.setAttribute('aria-label','Аватар '+name.textContent);outer.insertBefore(face,bubble);
      author.dataset.member230=row.author?.id||'';
      if(row.author?.showRoleLabel){const role=el('small','fp-g230-author-role',row.author.roleName);role.style.color=row.author.roleColor||'';author.append(role);}
      bubble.append(author);
      if(row.author?.id&&s.people.has(row.author.id)){paintPerson(author,s.people.get(row.author.id));paintPerson(face,s.people.get(row.author.id));}
    }
    if(row.deleted){outer.dataset.deleted230='1';bubble.append(el('span','fp-g230-muted','Сообщение удалено'));return outer;}
    window.FPForward214?.decorateGroup(outer,row,s.id,()=>valid(s));
    if(row.replyId){
      const template=el('template');template.innerHTML=P.replyMarkup({id:row.replyId,author:'Ответ на сообщение',preview:'Сообщение недоступно',group:true});
      const quote=template.content.firstElementChild;quote.onclick=e=>{e.stopPropagation();void jump(s,row.replyId);};
      bubble.append(quote);
    }
    if(!row.plain)bubble.append(el('span','fp-g230-muted','Ожидание ключа сообщения'));
    else {
      const animations=[],documents=[];
      const photoCount=(row.attachments||[]).filter(f=>f.kind==='photo_video').length;
      const grid=photoCount?el('div','media-grid '+mediaGridLayout230(photoCount)):null;
      const list=row.attachments?.some(f=>f.kind==='files')?el('div','fp-file211-list'):null;
      if(grid)bubble.append(grid);
      if(list)bubble.append(list);
      if(row.plain.text){const parsed=window.FPMessagePreview225?.parse(row.plain.text);if(!parsed||parsed.indices228&&parsed.caption228)bubble.append(P.textNode(window.FPMessagePreview225.displayCaption228(row.plain.text),true));else if(parsed.kind==='klipy'){bubble.append(P.textNode(row.plain.text,true));window.FPExpressions221?.decorate(outer,{type:'text'},row.plain.text,s.expressionView);}}
      for(const f of row.attachments||[]){
        const meta=Array.isArray(row.plain.files)?row.plain.files.find(v=>v.id===f.id):null;
        if(!meta)continue;
        const tile=el('div','fp-g230-media');tile.dataset.attachment230=f.id;
        if(list&&f.kind==='files'){
          const item={media_kind:'file',name:meta.name,size_bytes:meta.size,
            resolve:async signal=>{
              const data=await mediaPayload(s,row,meta,f);
              if(signal.aborted||!valid(s)||!tile.isConnected||s.rows.get(row.id)?.deleted)throw new DOMException('Cancelled','AbortError');
              return new Blob([data],{type:'application/octet-stream'});
            }};
          tile.innerHTML=window.FPFiles211.cardMarkup(item,documents.length);
          documents.push(item);list.append(tile);
        }else{
          const load=button(labels[f.kind]+' · '+safeFileName(meta.name),()=>loadMedia(s,row,f,meta,tile),'fp-g230-file');
          tile.append(load);(f.kind==='photo_video'&&grid?grid:bubble).append(tile);
          if(f.kind==='photo_video'&&grid)tile.classList.add('media-tile');
        }
        if(f.kind==='gif_sticker'&&(isImage(meta.type)||isVideo(meta.type))&&mediaKind230(row,f,meta)==='gif'){
          tile.classList.add('media-tile');tile.dataset.mediaIndex=String(animations.length);
          const img=el('img','media-thumb');img.alt='';tile.replaceChildren(img);
          animations.push({public_id:f.id,media_kind:isVideo(meta.type)?'video':'image',mime_type:meta.type,
            __fpGif226:true,width:meta.width,height:meta.height,file_order:animations.length,
            resolve:async signal=>{
              const data=await mediaPayload(s,row,meta,f);
              if(signal.aborted||!valid(s)||!tile.isConnected)throw new DOMException('Cancelled','AbortError');
              return new Blob([data],{type:meta.type});
            }});
          continue;
        }
        tile._auto230={row,f,meta};if(shouldAutoload(row,f,meta))observeMedia(s,tile,()=>queueMedia230(s,tile));
      }
      if(documents.length)window.FPFiles211.mount(outer,documents,s.expressionView,row);
      if(animations.length)window.FPExpressions221?.decorate(outer,{type:'media',media:animations},row.plain.text,s.expressionView);
    }
    patchMeta(s,row,bubble);
    // Mount the existing components once; the same DOM survives reaction/read updates.
    if(row.plain&&row.structured){
      if(row.kind==='checklist')window.FPChecklist189?.mount(outer,s.structuredContext.roomId,{id:row.id,type:'checklist'},s.structuredContext);
      if(row.kind==='location')window.FPLocation194?.mount(outer,s.structuredContext.roomId,{id:row.id,type:row.structured.type},s.structuredContext);
    }
    window.FPBindReplySwipe230?.(outer,bubble,{capture:()=>({context:{signal:s.controller.signal}}),current:()=>valid(s)&&outer.parentElement===s.feed,reply:()=>composeReply(s,s.rows.get(row.id)||row,false,false)});
    outer.tabIndex=0;outer.onkeydown=e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();window.FPMessageContext216?.openGroup(outer);}};
    return outer;
  }
  function paintPerson(author,person){
    const name=author.querySelector('.fp-g230-author');
    if(person&&name){name.textContent=person.name;author.setAttribute('aria-label','Профиль '+person.name);}
    const jpeg=person?.avatarUrl?.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1]||null;
    const face=author.querySelector('.fp-g230-avatar');if(face){setAvatar(face,person?.name||author.dataset.name230||'Участник',jpeg,author.dataset.member230||person?.id);if(person)author.setAttribute('aria-label','Аватар '+person.name);}
    if(person&&name){
      author.querySelector('.fp-g230-author-role')?.remove();
      if(person.showRoleLabel){const tag=el('small','fp-g230-author-role',person.roleName);tag.style.color=person.roleColor;author.append(tag);}
    }
  }
  function paintReaction(face,person){
    face.hidden=false;
    if(face.classList.contains('fp-reaction-avatar188'))face.dataset.participantId=person?.anonymous?'':face.dataset.reactionMember230||'';
    const name=person&&!person.anonymous?person.name:'Участник';
    face.title=name;
    window.FPChatAvatars206?.paint(face,name,person&&!person.anonymous?person.avatarUrl:null,face.dataset.reactionMember230||name);
  }
  function reactionContext(roomId){
    const s=active;if(!s||!valid(s)||groupStore(s)!==roomId)return null;
    const c=K().context();
    return {roomId,signal:s.controller.signal,memberId:s.group?.me?.id,anonymous:!!s.group?.me?.anonymous,
      current:()=>valid(s),canReact:id=>valid(s)&&isAdmin(s,'react')&&!!cachedRow(s,id)&&!cachedRow(s,id).deleted,
      row:id=>s.nodes.get(Number(id))?.node||null,
      hydrate:()=>{for(const row of s.rows.values())if(!row.deleted){window.FPReactionManager188?.applyAuthoritative(groupStore(s),row.id,row);const node=s.nodes.get(row.id)?.node;if(node)window.FPReactionRenderer188?.mount(node,groupStore(s),row);}},

      mutate:async (messageId,reactionId,operation,signal)=>{
        if(!valid(s))throw new DOMException('Aborted','AbortError');
        const result=await K().call('thread/react',{id:s.id,messageId,reactionId,operation},c,signal);
        if(valid(s))await merge(s,[result.message]);return result;
      },
      details:(messageId,reactionId,cursor,revision,signal)=>K().call('thread/reaction-details',{id:s.id,messageId,reactionId,cursor,revision},c,signal),
      avatar:(node,id,name)=>{
        if(!id){window.FPChatAvatars206?.paint(node,name||'Участник');return;}
        node.dataset.reactionMember230=id;
        paintReaction(node,s.people.get(id));
        if(!s.people.has(id))void refreshReactionPerson(s,id);
      },
      openProfile:id=>valid(s)&&openMemberProfile(s,id,true)
    };
  }
  function refreshReactionPerson(s,id){
    if(!valid(s)||s.people.has(id))return;
    if(!s.reactionPeople)s.reactionPeople=new Set();
    s.reactionPeople.add(id);
    if(s.reactionPeopleQueued)return;s.reactionPeopleQueued=true;
    queueMicrotask(()=>{s.reactionPeopleQueued=false;void refreshPeople(s);});
  }
  function paintMemberRows(s,ids){
    for(const id of ids){
      const person=s.people.get(id);
      for(const row of s.panel.parentElement.querySelectorAll('[data-list-member230]'))if(row.dataset.listMember230===id){
        const face=row.querySelector('.fp-g230-avatar'),copy=row.querySelector('.fp-g230-row-copy');if(!person){window.FPChatAvatars206.paint(face,'Участник',null,id);if(copy){copy.querySelector('small').textContent='Статус недоступен';copy.querySelector('.fp-g230-member-presence')?.remove();}continue;}
        window.FPChatAvatars206.paint(face,person.name,person.avatarUrl,id);copy.querySelector('strong').textContent=person.name;
        copy.querySelector('small').textContent=[person.username?'@'+person.username:null,person.roleName].filter(Boolean).join(' · ');let presence=copy.querySelector('.fp-g230-member-presence');if(!presence){presence=el('small','fp-g230-member-presence');copy.append(presence);}presence.textContent=window.formatPresenceLabel?.(person)||'';
      }
      window.FPUsernameSearch143.updateGroupMember(id,person);
    }
  }
  function clearPeople(s){
    const ids=[...s.people.keys()];s.people.clear();paintMemberRows(s,ids);s.peopleTicket++;s.peopleRefreshed=Date.now();
    for(const author of s.feed.querySelectorAll('[data-member230]'))paintPerson(author,null);
    for(const face of document.querySelectorAll('[data-reaction-member230]'))paintReaction(face,null);
  }
  async function refreshPeople(s,reset=false,soft=false){
    if(!valid(s)||!s.group)return;
    if(reset)clearPeople(s);
    if(s.peopleFlight){s.peopleQueued=true;s.peopleQueuedSoft=s.peopleQueuedSoft||soft;return;}
    const ids=[...new Set([...s.rows.values()].flatMap(r=>[r.author?.id,...(r.reactions||[]).flatMap(x=>x.memberIds||[])]).concat([...(s.reactionPeople||[]),...(s.memberListIds||[]),...(s.profileMemberIds||[])]).filter(Boolean))].filter(id=>soft||!s.people.has(id));
    s.reactionPeople?.clear();
    if(!ids.length)return;
    const ticket=s.peopleTicket;s.peopleFlight=true;
    try{
      for(let i=0;i<ids.length;i+=20){
        const chunk=ids.slice(i,i+20),data=await call('people',{id:s.id,memberIds:chunk});
        if(!valid(s)||ticket!==s.peopleTicket)return;
        for(const id of chunk)s.people.set(id,data.people.find(p=>p.id===id)||null);paintMemberRows(s,chunk);
        for(const author of s.feed.querySelectorAll('[data-member230]'))if(s.people.has(author.dataset.member230))paintPerson(author,s.people.get(author.dataset.member230));
        for(const face of document.querySelectorAll('[data-reaction-member230]'))if(s.people.has(face.dataset.reactionMember230))paintReaction(face,s.people.get(face.dataset.reactionMember230));
      }
    }catch{}finally{if(valid(s)){s.peopleFlight=false;const again=s.peopleQueued||ticket!==s.peopleTicket,queuedSoft=s.peopleQueuedSoft;s.peopleQueued=false;s.peopleQueuedSoft=false;if(again)void refreshPeople(s,false,queuedSoft);}}
  }
  async function openMemberProfile(s,id,reactionProfile=false){
    if(!valid(s))return;
    try{
      // Reauthorize when opening; an old author ID does not grant current access.
      const data=await call('people',{id:s.id,memberIds:[id]});if(!valid(s))return;
      const p=data.people[0];if(!p||reactionProfile&&p.anonymous){status(s.error,Error('GROUP_MEMBER_REQUIRED'));return false;}
      if(p.username&&window.FPProfiles206?.openUsername){const opened=await FPProfiles206.openUsername(p.username,()=>valid(s),{person:p,groupId:s.id,signal:s.controller.signal});if(opened||!valid(s))return opened;}
      (s.profileMemberIds??=new Set()).add(id);
      s.people.set(id,p);return window.FPUsernameSearch143.openGroupMember(p,s.controller.signal,id===s.group.me.id,s.id);
    }catch(e){if(valid(s))status(s.error,e);}
  }
  function isImage(type){return /^image\/(png|jpeg|webp|gif|avif)$/.test(String(type));}
  function isVideo(type){return /^video\/(mp4|webm|quicktime)$/.test(String(type));}
  function isAudio(type){return /^audio\/(mpeg|mp4|ogg|webm|wav|aac|x-m4a)$/.test(String(type));}
  function mediaKind230(row,f,meta){
    if(f.kind==='files')return 'file';if(f.kind==='voice')return 'audio';
    if(f.kind==='gif_sticker')return window.FPMessagePreview225?.parse(row.plain?.text)?.kind==='sticker'?'sticker':'gif';
    return isVideo(meta.type)?'video':'image';
  }
  function shouldAutoload(row,f,meta){
    const kind=mediaKind230(row,f,meta);return kind==='sticker'||(window.FPStorage167?.getAutoload()?.[kind]??kind!=='file');
  }
  function animated230(row,f,meta){const kind=mediaKind230(row,f,meta);return kind==='gif'||kind==='sticker'&&(isVideo(meta.type)||/^image\/(gif|webp)$/.test(meta.type));}
  function queueMedia230(s,tile){
    const item=tile._auto230;if(!valid(s)||!tile.isConnected||!item||tile.dataset.loading||tile.dataset.autoDone230||!shouldAutoload(item.row,item.f,item.meta))return;
    (s.mediaQueue??=new Set()).add(tile);pumpMedia230(s);
  }
  function pumpMedia230(s){
    while(valid(s)&&(s.mediaActive||0)<2&&s.mediaQueue?.size){
      const tile=s.mediaQueue.values().next().value;s.mediaQueue.delete(tile);const item=tile._auto230;
      if(!tile.isConnected||!item||!shouldAutoload(item.row,item.f,item.meta))continue;
      s.mediaActive=(s.mediaActive||0)+1;void loadMedia(s,item.row,item.f,item.meta,tile,true).finally(()=>{s.mediaActive--;pumpMedia230(s);});
    }
  }
  function refreshMediaPolicy230(){
    const s=active;if(!s||!valid(s))return;
    for(const tile of s.feed.querySelectorAll('.fp-g230-media')){
      const item=tile._auto230;if(!item)continue;const enabled=shouldAutoload(item.row,item.f,item.meta),animated=animated230(item.row,item.f,item.meta);
      if(!enabled){s.observer?.unobserve(tile);s.mediaQueue?.delete(tile);}
      if(enabled&&animated&&(window.FPExpressions221?.autoplay?.()??true)&&!tile.querySelector('[data-blob230]'))delete tile.dataset.autoDone230;
      if(enabled&&!tile.dataset.autoDone230&&!tile.querySelector('[data-blob230]'))observeMedia(s,tile,()=>queueMedia230(s,tile));
      if(animated&&(!enabled||!(window.FPExpressions221?.autoplay?.()??true))&&tile.querySelector('[data-blob230]')&&!tile.dataset.manual230){
        releaseMedia(s,tile);tile.replaceChildren(button(labels[item.f.kind]+' · '+safeFileName(item.meta.name),()=>loadMedia(s,item.row,item.f,item.meta,tile),'fp-g230-file'));
        delete tile.dataset.autoDone230;if(enabled)observeMedia(s,tile,()=>queueMedia230(s,tile));
      }
    }
  }
  window.addEventListener('fpchat:storage-settings-changed',refreshMediaPolicy230);
  window.addEventListener('fpchat:expressions-settings-changed',refreshMediaPolicy230);
  function observeMedia(s,node,fn){
    if(!('IntersectionObserver'in window))return;
    if(!s.observer)s.observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){s.observer.unobserve(entry.target);entry.target._load230?.();}},{root:s.feed,rootMargin:'120px'});
    node._load230=fn;s.observer.observe(node);
  }
  async function mediaPayload(s,row,meta,f,signal=s.controller.signal,thumbnail=false){
    const live=()=>valid(s)&&!signal?.aborted&&!cachedRow(s,row.id)?.deleted;
    const context=K().context(),request=extra=>K().call('attachment/get',{id:s.id,attachmentId:f.id,...(thumbnail?{thumbnail:true}:{}),...extra},context,signal);
    const cache=window.FPStorage167;
    const sealed=cache?.groupCipher230?await cache.groupCipher230({attachmentId:f.id,kind:mediaKind230(row,f,meta),thumbnail,current:live,authorize:async()=>{if((await request({authorizeOnly:true})).authorized!==true)throw Error('GROUP_ATTACHMENT_NOT_FOUND');},download:()=>K().downloadAttachment(s.id,f,context,signal,thumbnail)}):await K().downloadAttachment(s.id,f,context,signal,thumbnail);
    if(!live())throw Error('GROUP_ATTACHMENT_NOT_FOUND');return K().openFile(s.id,row,thumbnail?meta.thumbToken:meta.token,sealed);
  }
  async function loadMedia(s,row,f,meta,tile,automatic=false){
    if(!valid(s)||tile.dataset.loading||!tile.isConnected)return;
    tile.dataset.loading='1';if(!automatic)tile.dataset.manual230='1';const b=$('button.fp-g230-file',tile);if(b)b.textContent='Загрузка…';
    try{
      const media=f.kind==='photo_video'?catalogItems(s,[row],'media').find(x=>x.public_id===f.id):null;
      let thumbnail=!!media?.resolveThumbnail,data;
      if(thumbnail)try{data=await window.FPMediaManager177.thumbnail(groupStore(s),media,s.controller.signal,{consumer:'chat-thumb'});}catch{if(!valid(s)||!tile.isConnected)return;thumbnail=false;}
      if(!thumbnail)data=await mediaPayload(s,row,meta,f);
      if(!valid(s)||!tile.isConnected)return;
      if(automatic){tile.dataset.autoDone230='1';if(f.kind==='files')return; // Warm only the ciphertext cache. Download still requires a tap.
        if(!shouldAutoload(row,f,meta)||animated230(row,f,meta)&&!(window.FPExpressions221?.autoplay?.()??true)){if(b)b.textContent=labels[f.kind]+' · '+safeFileName(meta.name);return;}}
      const type=String(meta.type||''),file=thumbnail?data:new Blob([data],{type:isImage(type)||isVideo(type)||isAudio(type)?type:'application/octet-stream'}),url=URL.createObjectURL(file);s.urls.add(url);
      let node;
      if(thumbnail||isImage(type)&&f.kind!=='files'){node=el('img','fp-g230-image');node.alt=safeFileName(meta.name);node.src=url;if(f.kind!=='gif_sticker')node.onclick=()=>viewMedia(s,f.id);}
      else if(isVideo(type)&&f.kind!=='files'){node=el('video');node.src=url;node.playsInline=true;node.preload='metadata';if(f.kind==='gif_sticker'){node.muted=true;node.loop=true;node.autoplay=true;node.controls=false;}else {node.controls=true;node.onclick=()=>viewMedia(s,f.id);}}
      else if(isAudio(type)&&f.kind!=='files'){node=window.FPVoice?.groupPlayer?.({groupId:s.id,attachmentId:f.id,url,blob:file,duration:meta.duration,waveform:meta.waveform,current:()=>valid(s)&&tile.isConnected})||el('audio');if(node.tagName==='AUDIO'){node.src=url;node.controls=true;}}
      else {node=el('a','fp-g230-file',safeFileName(meta.name)+' · Скачать');node.href=url;node.download=safeFileName(meta.name);}
      node.dataset.blob230=url;tile.replaceChildren(node);
      if(f.kind==='photo_video'&&(isImage(type)||isVideo(type))){
        node.classList.add('media-thumb');
        if(isVideo(type)){node.controls=false;tile.append(el('span','media-video-badge','▶'));}
        tile.tabIndex=0;tile.setAttribute('role','button');tile.setAttribute('aria-label','Открыть '+safeFileName(meta.name));
        tile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();viewMedia(s,f.id);}};
      }
    }catch(e){if(tile.isConnected&&b)b.textContent='Повторить · '+safeFileName(meta.name);}
    finally{delete tile.dataset.loading;}
  }
  function catalogItems(s,rows,kind){
    return rows.flatMap(r=>{
      if(r.deleted||!r.plain)return [];
      const common={message_id:r.id,sender_name:r.author?.name,created_at:new Date(r.created).toISOString()};
      if(kind==='links')return window.FPMediaManager177.extractLinks(r.plain.text).map(url=>({...common,url}));
      if(kind==='checklist')return r.kind==='checklist'?[{...common,title:r.plain.text||'Список',...r.catalogChecklist}]:[];
      return (r.attachments||[]).flatMap((f,index)=>{
        const meta=r.plain.files?.find(v=>v.id===f.id);if(!meta)return [];
        const type=f.kind==='photo_video'?(isVideo(meta.type)?'video':isImage(meta.type)?'image':null):f.kind==='voice'?'audio':f.kind==='files'?'file':null;
        if(!type||(kind==='media'?!['image','video'].includes(type):kind!==type))return [];
        const live=signal=>valid(s)&&!signal?.aborted&&!cachedRow(s,r.id)?.deleted;
        const resolve=async(signal,thumbnail=false)=>{
          if(!live(signal))throw Error('GROUP_MEMBER_REQUIRED');
          const data=await mediaPayload(s,r,meta,f,signal,thumbnail);
          if(!live(signal))throw Error('GROUP_MEMBER_REQUIRED');
          return new Blob([data],{type:thumbnail?'image/webp':meta.type});
        };
        return [{...common,public_id:f.id,file_order:index,media_kind:type,mime_type:meta.type,size_bytes:meta.size,duration_seconds:meta.duration||0,caption:r.plain.text||'',name:safeFileName(meta.name),title:type==='audio'?'Голосовое сообщение':safeFileName(meta.name),canDeleteForAll:canDelete(s,r),canForward:!!r.canForward&&isAdmin(s,'forward'),resolve:signal=>resolve(signal),
          ...(f.thumb_size>0&&typeof meta.thumbToken==='string'?{resolveThumbnail:signal=>resolve(signal,true)}:{})}];
      });
    });
  }
  async function catalogPage(roomId,options={},signal){
    const s=active;if(!s||groupStore(s)!==String(roomId)||!valid(s))throw Error('GROUP_MEMBER_REQUIRED');
    const ctx=K().context(),live=()=>valid(s)&&!signal?.aborted;
    let cursor=options.cursor;
    for(let page=0;;page++){
      if(!live())throw new DOMException('Aborted','AbortError');
      const data=await K().call('thread/library',{id:s.id,...options,...(cursor?{cursor}:{})},ctx,signal);
      const decoded=await decodePage(s,data.messages,live);
      if(!live())throw new DOMException('Aborted','AbortError');
      const items=catalogItems(s,decoded,options.kind||'media');
      // Catalog pages use the same descending order as room catalog pages.
      // Around and newer requests arrive ascending, including album order.
      if(!options.around&&options.direction!=='newer')items.sort((a,b)=>b.message_id-a.message_id||(b.file_order||0)-(a.file_order||0));
      if(options.around||items.length||!data.hasMore||!data.nextCursor||data.nextCursor===cursor||options.kind==='links'&&page>=3)return {...data,items};
      cursor=data.nextCursor;
    }
  }
  async function viewMedia(s,id,current=()=>valid(s)){
    if(!valid(s))return;const ticket=s.viewerTicket=(s.viewerTicket||0)+1;
    let initial;
    try{await window.FPViewerStartup192.ensure();initial=await window.FPMediaManager177.libraryPage(groupStore(s),{kind:'media',around:id,limit:13},s.controller.signal);}catch{if(valid(s)&&ticket===s.viewerTicket)s.error.textContent='Не удалось загрузить медиапросмотрщик';return;}
    if(!valid(s)||!current()||ticket!==s.viewerTicket)return;
    const items=initial.items,index=items.findIndex(x=>x.public_id===id);if(index<0)return;
    let {olderCursor,newerCursor,hasOlder,hasNewer}=initial;
    const knownItems=items.slice();
    const loadPage=async(edge,olderDirection,signal)=>{
      if(!valid(s)||signal.aborted)return null;
      const position=knownItems.findIndex(x=>x.public_id===edge);if(position<0)return null;
      const existing=olderDirection?knownItems.slice(Math.max(0,position-60),position).reverse():knownItems.slice(position+1,position+61);
      if(existing.length)return {items:existing,hasMore:olderDirection?position>existing.length||hasOlder:position+existing.length+1<knownItems.length||hasNewer};
      const data=await window.FPMediaManager177.libraryPage(groupStore(s),{kind:'media',direction:olderDirection?'older':'newer',cursor:olderDirection?olderCursor:newerCursor,limit:10},signal);
      if(!valid(s)||signal.aborted)return null;
      if(olderDirection){olderCursor=data.nextCursor;hasOlder=data.hasMore;knownItems.unshift(...data.items.slice().reverse());}
      else{newerCursor=data.nextCursor;hasNewer=data.hasMore;knownItems.push(...data.items);}
      return {items:data.items,hasMore:data.hasMore};
    };
    window.FPGroupMediaGallery230?.open({id:s.id,items,index,hasOlder,hasNewer,loadPage,jump:messageId=>{clearModals();void jump(s,messageId);},photos:()=>groupProfile(s,'image'),
      remove:messageId=>{const row=cachedRow(s,messageId);if(valid(s)&&canDelete(s,row))confirmGroupDelete(s,messageId);},
      forward:messageId=>{const row=cachedRow(s,messageId);if(valid(s)&&row&&!row.deleted&&row.plain&&isAdmin(s,'forward'))void forward(s,row);}
    });
  }
  // UI, queue, progress, cancellation and retry belong to the shared media owner.
  // This adapter captures only the destination and account, never an old chat DOM.
  function mediaView230(id,owner,token){
    const roomId='group230:'+id,alive=()=>enabled&&signalOwner()===owner;
    const live=()=>alive()&&active?.id===id&&valid(active)?active:null;
    const current=()=>live()?.mediaView===view;
    const kindOf=(item,expression)=>{
      if(item.kind==='file')return 'files';
      return expression||item.asGIF230||item.animation228||item.file.type==='image/gif'?'gif_sticker':'photo_video';
    };
    async function cancel(p){
      for(const batch of p.batches230||[]){
        if(batch.sent||!alive())continue;
        for(const meta of batch.files)try{await K().call('attachment/cancel',{id,attachmentId:meta.id},p.account230);}catch{}
      }
    }
    const adapter={
      alive,current,live:()=>!!live(),limit:(kind,mime)=>window.FPMediaPolicy230.maxBytes(kind,mime),
      title:()=>live()?.group?.title||groups.find(g=>g.id===id)?.title||'Группа',
      canPick(){const s=live();return current()&&s.composer.dataset.forward214!=='1'&&s.keyReady&&!s.edit&&!s.busy&&!s.composer.matches('.fp-voice-recording,.fp-voice-previewing,.fp-voice-processing');},
      open:()=>alive()&&openGroup(id),
      reply:()=>live()?.reply?.id||null,
      consumeReply(p){const s=live();if(s?.reply&&p.replyAtOpen===s.reply.id){s.reply=null;s.replyBar.hidden=true;saveDraft(s);}},
      takeCaption(p){const s=live();if(!s)return;p.caption=s.input.value;p.captionMoved228=true;s.input.value='';syncGroupComposer(s);saveDraft(s);},
      restoreCaption(p){
        if(!alive())return;
        const s=live(),key=draftKey(id),text=s?.input.value??drafts.get(key)??'';
        const combined=[p.caption,text].filter(Boolean).join('\n');
        if(s&&!s.edit){s.input.value=combined;syncGroupComposer(s);}
        if(p.started&&p.replyAtOpen&&s&&!s.reply&&!s.edit&&s.rows.has(p.replyAtOpen))composeReply(s,s.rows.get(p.replyAtOpen),false,false);
        writeGroupDraft(id,combined);
      },
      persist(){if(alive())writeGroupDraft(id,live()?.input.value??drafts.get(draftKey(id))??'');},
      error:e=>errorLabels[e.message]||'Не удалось отправить вложения',
      cancel,
      prepare(p,dueAt=null){
        const s=live();if(!s?.keyReady)throw Error('GROUP_KEY_WAIT');
        if(s.edit)throw Error('GROUP_FORBIDDEN');
        const batches=[];
        for(const item of p.items){
          const kind=kindOf(item,p.expression230);
          if(item.file.size>adapter.limit(kind,item.file.type))throw Error('GROUP_ATTACHMENT_LIMIT');
          if(!isAdmin(s,kind)||dueAt!==null&&!['photo_video','files','gif_sticker'].includes(kind))throw Error('GROUP_FORBIDDEN');
          if(batches.at(-1)?.kind!==kind)batches.push({kind,clientId:crypto.randomUUID(),items:[],files:[]});
          batches.at(-1).items.push(item);
        }
        p.account230=K().context();p.epoch230=s.epoch;p.batches230=batches;
      },
      async transfer(p,signal,guard,progress){
        const c=p.account230,epoch=p.epoch230,total=p.items.reduce((n,i)=>n+Math.max(1,i.file.size),0);
        const requireKey=async()=>{guard();if(!K().hasEpoch(id,epoch,c))await K().fetchKeys(id,[epoch],c);guard();};
        let done=0;
        try{
          for(const batch of p.batches230){
            if(batch.payload)continue;
            const {kind,clientId,files,items}=batch;
            for(const [i,item] of items.entries()){
              const f=item.file,size=Math.max(1,f.size),attachmentKind=kind==='mixed'?item.kind:kind;
              if(!files[i]){
                progress('uploading',99*done/total);
                const bytes=await f.arrayBuffer(),token=crypto.randomUUID();await requireKey();
                const sealed=await K().sealFile(id,epoch,clientId,kind,token,bytes,c);guard();
                let thumbnail,thumbToken,preview=item.thumbnailBlob,duration=item.duration??item.durationSeconds;
                if(attachmentKind==='photo_video'){
                  if(!preview?.size)try{const thumb=await (isVideo(f.type)?createVideoThumbBlob(f):createImageThumbBlob(f));preview=thumb.thumbnailBlob;duration??=thumb.durationSeconds;}catch{}
                  guard();
                  if(preview?.size&&preview.size<=window.FPMediaPolicy230.thumbnailBytes){thumbToken=crypto.randomUUID();thumbnail=await K().sealFile(id,epoch,clientId,kind,thumbToken,await preview.arrayBuffer(),c);guard();}
                }
                const result=await K().uploadAttachment({id,epoch,clientId,kind:attachmentKind,sealed,...(thumbnail?{thumbnail}:{})},c,signal,
                  (loaded,wire)=>{if(wire&&!signal.aborted)progress('uploading',99*(done+size*Math.min(1,loaded/wire))/total);});
                files.push({id:result.attachmentId,token,name:safeFileName(f.name),size:f.size,type:f.type||'application/octet-stream',width:item.width,height:item.height,...(thumbToken?{thumbToken}:{}),...(duration!=null?{duration}:{}),...(attachmentKind==='voice'?{waveform:item.waveform}:{})});
                guard();
              }
              done+=size;
            }
          }
          // Each kind has a separate authorisation check on the group server.
          // Freeze IDs and encrypted bodies across uncertain acknowledgements.
          for(const [index,batch] of p.batches230.entries()){
            if(batch.sent)continue;
            const {kind,clientId,files,items}=batch;
            if(!batch.payload){
              await requireKey();
              const caption=index?'':p.captionFrozen;
              const animated=items.flatMap((i,j)=>i.animation228&&i.file.type==='image/webp'?[j]:[]);
              const text=animated.length?window.FPMessagePreview225.encodeAnimations228(caption,animated):caption;
              const sealed=await K().sealMessage(id,epoch,clientId,kind,{text,files,...(p.forwardMeta230?{forwardMeta:p.forwardMeta230}:{})},c);
              batch.payload={id,epoch,kind,clientId,sealed,attachments:files.map(f=>f.id),replyId:index?null:p.replyAtOpen,
                ...(p.forward230?{forward:p.forward230}:{}),...(p.structured230?{structured:p.structured230}:{}),...(kind==='gif_sticker'&&!files.length?{expressionRef:true}:{})};
              if(p.persist230)await p.persist230(batch);
            }
            guard();p.groupCommitting=true;progress('sending',100);
            const planned=p.dueAt!==null&&p.dueAt!==undefined;
            if(planned)p.scheduleCommitPending=true;
            let res;try{res=await K().call(planned?'scheduled/create':'thread/send',planned?{...batch.payload,dueAt:p.dueAt}:{...batch.payload,...(p.forwardAuthority230?{forwardAuthority231:p.forwardAuthority230}:{})},c,signal);}
            catch(e){if(planned&&e.message!=='NETWORK'&&e.name!=='TypeError'&&e.name!=='AbortError')p.scheduleCommitPending=false;throw e;}
            batch.sent=true;p.groupCommitting=false;p.scheduleCommitPending=false;guard();if(p.persist230)await p.persist230(batch);
            if(!index&&p.captionMoved228){p.captionMoved228=false;adapter.persist();}
            const s=live();if(s){scheduleSync(s,100);if(res.message)await merge(s,[res.message],{stick:true});}
            refreshListSoon();
          }
        }finally{p.groupCommitting=false;if(alive()&&!live())K().forget(id);}
      }
    };
    const view={token,roomId,media230:adapter};return view;
  }
  function composeReply(s,row,edit=false,focus=true){
    window.FPForward214?.suspend('group230:'+s.id);
    if(edit&&!s.edit){saveDraft(s);s.beforeEdit={text:s.input.value,reply:s.reply};}
    if(!edit&&s.edit){s.input.value=s.beforeEdit?.text||'';s.beforeEdit=null;}
    s.pendingReplyId=null;s.reply=edit?null:row;s.edit=edit?row:null;s.replyBar.hidden=false;
    window.FPComposer177?.syncReplyMode({bar:s.replyBar,reply:{author:edit?'Редактирование сообщения':row.mine?'Вы':row.author?.name,preview:summary(row)},onCancel:()=>finishComposeMode(s,false)});
    if(edit)s.input.value=String(row.plain?.text||'');else saveDraft(s);
    syncGroupComposer(s);if(focus)s.input.focus();
  }
  function finishComposeMode(s,sent){
    const before=s.edit?s.beforeEdit:null;s.reply=null;s.edit=null;s.beforeEdit=null;s.pendingReplyId=null;s.replyBar.hidden=true;
    if(before){s.input.value=before.text;if(before.reply){composeReply(s,before.reply,false,false);return;}}
    else if(sent)s.input.value='';
    s.input.style.height='';saveDraft(s);syncGroupComposer(s);
  }
  const ambiguousSend=e=>e?.message==='NETWORK'||e?.name==='TypeError'||e?.name==='AbortError';
  function paintPendingText(s,intent){
    if(s.hasNewer)return;
    const P=window.FPChatPresentation230,{row,bubble}=P.messageShell({group:true,mine:true});
    row.classList.add('fp-g230-pending');row.setAttribute('aria-label','Сообщение отправляется');
    bubble.append(P.textNode(intent.text,true));const footer=el('div','fp-g230-meta meta');footer.innerHTML=P.receipt('sending');bubble.append(footer);
    s.pendingText?.remove();s.pendingText=row;s.feed.append(row);
    if(s.historyReady)window.FPScroll173?.requestBottom(s.feed);
  }
  async function sendOne(s,kind,text,files=[],forward=null,replyId=s.reply?.id||null,intent=null){
    if(!valid(s))throw Error('GROUP_ACCOUNT_CHANGED');
    const epoch=intent?.epoch??s.epoch,client=intent?.clientId||crypto.randomUUID(),attachments=[],meta=[];
    const diagnostic=window.FPRuntime169?.loading,trace=diagnostic?.begin('group-send');
    try{
      for(const f of files){
        const token=crypto.randomUUID(),sealed=await K().sealFile(s.id,epoch,client,kind,token,await f.arrayBuffer());
        if(!valid(s))throw Error('GROUP_ACCOUNT_CHANGED');
        const {attachmentId}=await K().uploadAttachment({id:s.id,epoch,clientId:client,kind,sealed},K().context(),s.controller.signal);attachments.push(attachmentId);meta.push({id:attachmentId,token,name:safeFileName(f.name),size:f.size,type:f.type||'application/octet-stream',...(kind==='voice'&&f._voice230?f._voice230:{})});
      }
      const sealed=intent?.payload?.sealed||await K().sealMessage(s.id,epoch,client,kind,{text,files:meta});
      if(!valid(s))throw Error('GROUP_ACCOUNT_CHANGED');const mentionIds=intent?.payload?.mentionIds||(!forward?await mentionTargets(s.id,text,undefined,s.controller.signal):[]);if(!valid(s))throw Error('GROUP_ACCOUNT_CHANGED');const payload={id:s.id,epoch,clientId:client,kind,sealed,attachments,mentionIds,...(kind==='gif_sticker'&&!files.length&&window.FPMessagePreview225?.parse(text)?.kind==='klipy'?{expressionRef:true}:{}),replyId,...(forward?{forward}:{})};
      // Freeze the exact encrypted request across immediate and manual retries.
      if(intent)intent.payload=payload;
      diagnostic?.step(trace,'network-start');let res;try{res=await call('thread/send',payload);}catch(e){if(!ambiguousSend(e)||!valid(s))throw e;res=await call('thread/send',payload);}
      diagnostic?.step(trace,'response-ready');diagnostic?.finish(trace);
      if(valid(s)){await merge(s,[res.message],{stick:true,live:true});if(valid(s)&&s.historyReady){if(s.hasNewer)await jump(s,0);else window.FPScroll173?.navigateBottom(s.feed);}}return res;
    }catch(e){diagnostic?.fail(trace,'fetch',e);for(const id of attachments)try{await call('attachment/cancel',{id:s.id,attachmentId:id});}catch{}throw e;}
  }
  async function send(s){
    if(!valid(s)||s.busy||!canCompose(s)||window.FPScheduled193?.isOpen()||window.FPForward214?.submit(s.composer))return;const raw=s.input.value,value=raw.trim(),reply=s.reply,edit=s.edit;if(!value)return;
    let intent=null;
    if(!edit){
      const match=s.textRetry?.text===value&&s.textRetry?.replyId===(reply?.id||null);
      intent=match?s.textRetry:{clientId:crypto.randomUUID(),epoch:s.epoch,text:value,raw,replyId:reply?.id||null};
      s.textRetry=intent;paintPendingText(s,intent);
    }
    window.FPTyping230?.stop();s.busy=true;syncGroupComposer(s);status(s.error);
    try{
      if(!s.keyReady&&!await K().prepareEpoch(s.id,s.epoch))throw Error('GROUP_KEY_WAIT');
      if(edit){const row=edit;if(row.epoch!==s.epoch)throw Error('GROUP_EPOCH_CHANGED');const sealed=await K().sealMessage(s.id,row.epoch,row.clientId,row.kind,{...row.plain,text:value});
        const res=await call('thread/edit',{id:s.id,messageId:row.id,change:row.change,sealed,mentionIds:await mentionTargets(s.id,value,undefined,s.controller.signal)});await merge(s,[res.message]);
      }else {await sendOne(s,'text',value,[],null,reply?.id||null,intent);if(s.textRetry===intent)s.textRetry=null;}
      if(!valid(s))return;
      if(edit?s.edit===edit:!s.edit&&s.reply===reply){
        const unchanged=s.input.value===raw;
        if(!edit&&!unchanged&&s.input.value.startsWith(raw))s.input.value=s.input.value.slice(raw.length);
        finishComposeMode(s,!!edit||unchanged);
      }else if(!edit&&!s.edit&&s.input.value===raw){s.input.value='';saveDraft(s);}
      status(s.error);scheduleSync(s,100);
    }catch(e){if(valid(s)){if(intent&&s.textRetry===intent&&!ambiguousSend(e))s.textRetry=null;status(s.error,e);scheduleSync(s,400);}}
    finally{if(valid(s)){s.pendingText?.remove();s.pendingText=null;s.busy=false;syncGroupComposer(s);}}
  }
  function canCompose(s){return valid(s)&&s.keyReady&&!s.busy&&isAdmin(s,'text');}
  function syncGroupComposer(s){
    if(!s.composer)return;window.autoResizeMessageInput?.(s.input);
    s.panel.classList.toggle('fp-editing-message',!!s.edit);s.composer.dataset.groupReady230=s.keyReady?'1':'0';
    if(window.FPVoice?.syncComposer)window.FPComposer177.syncUI(s.composer);else s.send.disabled=!canCompose(s)||!s.input.value.trim();
  }
  async function sendSpecial(s,kind,text,files=[]){
    if(!valid(s)||!s.keyReady||s.busy||s.edit||!isAdmin(s,kind))throw Error('GROUP_FORBIDDEN');
    if(files.some(f=>f.size>window.FPMediaPolicy230.maxBytes(kind,f.type)))throw Error('GROUP_ATTACHMENT_LIMIT');
    const reply=s.reply;s.busy=true;syncGroupComposer(s);try{await sendOne(s,kind,text,files,null,reply?.id||null);if(valid(s)){if(s.reply===reply&&!s.edit){s.reply=null;s.replyBar.hidden=true;saveDraft(s);}scheduleSync(s,100);}return true;}catch(e){if(valid(s))status(s.error,e);throw e;}finally{if(valid(s)){s.busy=false;syncGroupComposer(s);}}
  }
  async function sendGroupVoice(s,data){const type=(data.blob.type||'audio/webm').split(';')[0];const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm';const file=new File([data.blob],'voice.'+ext,{type});file._voice230={duration:data.duration,waveform:data.waveform};try{return await sendSpecial(s,'voice','',[file]);}catch{return false;}}
  function confirmGroupDelete(s,id){
    if(!valid(s)||!canDelete(s,cachedRow(s,Number(id))))return;
    window.FPMessageActions206?.deleteGroup(id,{roomId:'group230:'+s.id,current:()=>valid(s),signal:s.controller.signal,remove:messageId=>deleteGroupMessage(s,messageId)});
  }
  function contextDescriptor(node,target){
    const s=active,row=s?.rows.get(Number(node.dataset.message230));if(!s||!valid(s)||!row||row.deleted||!row.plain)return null;
    const actions=[],act=(label,icon,run,cls='',eligible=null)=>actions.push({label,icon,cls,eligible,run:()=>{if(valid(s))return Promise.resolve().then(run).catch(e=>{if(valid(s))status(s.error,e);});}});
    const selected=target?.closest?.('[data-attachment230]')?.dataset.attachment230,attachment=row.attachments?.find(f=>String(f.id)===selected)||row.attachments?.[0],meta=row.plain.files?.find(f=>f.id===attachment?.id);
    act('Ответить','↩',()=>composeReply(s,row));
    if(!node.dataset.expression221&&!(meta&&isImage(meta.type))&&row.plain.text)act('Копировать','⧉',async()=>{if(!await window.FPMessageContext216.copyText(row.plain.text))throw Error('CLIPBOARD_FAILED');});
    if(meta&&isImage(meta.type)){if(!node.dataset.expression221)act('Копировать','⧉',()=>window.FPMessageContext216.copyImage(mediaPayload(s,row,meta,attachment).then(data=>new Blob([data],{type:meta.type}))));act('Сохранить фото','⇩',async()=>{const blob=new Blob([await mediaPayload(s,row,meta,attachment)],{type:meta.type});if(valid(s))await window.FPFiles211.saveMedia(blob,meta.name);});}
    if(meta&&isVideo(meta.type)&&attachment?.kind==='photo_video')act('Сохранить видео','⇩',async()=>{const blob=new Blob([await mediaPayload(s,row,meta,attachment)],{type:meta.type});if(valid(s))await window.FPFiles211.saveMedia(blob,meta.name);});
    if(isAdmin(s,'forward'))act('Переслать',window.FPForward214?.svg('forward')||'→',()=>forward(s,row),'',()=>forwardEligible(s,row));
    if(canDelete(s,row)||isAdmin(s,'forward'))act('Выбрать',window.FPForward214?.svg('select')||'✓',()=>window.FPMessageSelection230?.start(row.id,row.mine));
    if(row.mine&&row.kind==='text'&&row.epoch===s.epoch)act('Редактировать','✎',()=>composeReply(s,row,true));
    if(window.FPMessagePins230)act(window.FPMessagePins230.pin(s.pinContext,row.id)?'Управление закрепом':'Закрепить','⌖',()=>window.FPMessagePins230.open(row.id,s.pinContext));
    if(canDelete(s,row))act('Удалить','⌫',()=>confirmGroupDelete(s,row.id),'danger');
    const expressionFile=attachment&&meta?async()=>{
      if(!await forwardEligible(s,row))throw Error('FORWARD_FORBIDDEN');
      const data=await mediaPayload(s,row,meta,attachment);
      if(!valid(s)||!await forwardEligible(s,row))throw Error('FORWARD_FORBIDDEN');
      return new File([data],safeFileName(meta.name),{type:meta.type||'application/octet-stream'});
    }:null;
    return {id:s.id,messageId:row.id,feed:s.feed,current:()=>valid(s),expressionFile,text:row.plain.text||'',actions,canReact:isAdmin(s,'react'),openMedia:id=>valid(s)&&viewMedia(s,id)};
  }
  function confirmAction(title,fn){const body=sheet(title);if(!body)return;const err=el('p','fp-g230-error');append(body,err,action('Подтвердить',()=>fn(()=>currentSheet(body)),err,'fp-g230-btn danger'),button('Отмена',closeModal));}
  function isAdmin(s,right){return !!s.group?.me?.permissions?.includes(right);}
  function canDelete(s,row){return !!row&&!row.deleted&&(row.mine||row.canDelete===true&&isAdmin(s,'delete_messages'));}
  function hasSelectedMessage(id,mid){const row=active&&valid(active)&&active.id===id&&cachedRow(active,Number(mid));return !!row&&!row.deleted;}
  function canDeleteSelected(id,mid){return !!active&&valid(active)&&active.id===id&&canDelete(active,cachedRow(active,Number(mid)));}
  async function deleteGroupMessage(s,id){
    if(!valid(s)||!canDelete(s,cachedRow(s,Number(id))))throw Error('GROUP_FORBIDDEN');
    const data=await call('thread/delete',{id:s.id,messageId:Number(id)});
    if(valid(s)){await merge(s,[data.message]);scheduleSync(s,100);}
    return data;
  }
  async function deleteSelected(id,mid){
    if(!canDeleteSelected(id,mid))throw Error('GROUP_FORBIDDEN');
    return deleteGroupMessage(active,mid);
  }
  async function readers(s,row){
    const body=sheet('Прочитали сообщение');if(!body)return;const err=el('p','fp-g230-error');body.append(err);
    try{const data=await call('thread/readers',{id:s.id,messageId:row.id});if(!body.isConnected)return;
      if(!data.readers.length)body.append(el('p','fp-g230-muted','Пока никто не прочитал'));
      for(const r of data.readers)body.append(rowLabel(r.name,r.at?stamp(r.at):'Время скрыто'));
    }catch(e){status(err,e);}
  }
  const rowLabel=(name,sub)=>append(el('div','fp-g230-row'),avatar(name),append(el('span','fp-g230-row-copy'),el('strong','',name),el('small','',sub)));
  async function forwardEligible(s,row){try{if(!valid(s)||!isAdmin(s,'forward'))return false;const data=await call('thread/message',{id:s.id,messageId:row.id});return valid(s)&&data.message?.canForward===true;}catch{return false;}}
  function forward(s,row){
    if(valid(s))return window.FPForward214.pick('group230:'+s.id,[row.id]);
  }
  // FPForward214 owns selection, draft, confirmation, retries and the user interface.
  // A group destination uses the same epoch and upload code as a regular group send.
  async function forwardTo(id,job,content,signal,guard,persist){
    guard();
    const c=K().context(),target=mediaView230(id,signalOwner(),null).media230;
    // An uncertain ACK must be retried with exactly the original epoch,
    // client ID and ciphertext. The destination transaction checks access and
    // returns the existing message before testing the current epoch/rights.
    let epoch=job.groupPayload?.epoch;
    if(!job.groupPayload){
      const info=(await K().call('info',{id},c,signal)).group;guard();
      const permissions=info.me?.permissions||[],required=content.kind==='mixed'?[...new Set(content.items.map(x=>x.kind))]:[content.kind];
      if(required.some(k=>!permissions.includes(k))||content.forward&&!permissions.includes('forward'))throw Error('GROUP_FORBIDDEN');
      if(content.items.some(i=>i.file.size>target.limit(i.kind,i.file.type)))throw Error('GROUP_ATTACHMENT_LIMIT');
      epoch=info.membershipRevision;
      if(!K().hasEpoch(id,epoch,c)&&!await K().prepareEpoch(id,epoch,c))throw Error('GROUP_KEY_WAIT');
    }
    guard();
    let structured=null;
    if(!job.groupPayload&&content.structured){
      const value=content.structured,field=v=>K().sealField(id,epoch,value.kind,v,c);
      if(value.kind==='checklist')structured={mode:value.mode,items:await Promise.all(value.items.map(async item=>({id:item.id,checked:item.checked,...await field(item.text)})))};
      else structured={type:'location',point:await field(value.point)};
      guard();
    }
    const batch={kind:content.kind,clientId:job.id,items:content.items,files:(job.groupPayload?.attachments||[]).map(id=>({id})),payload:job.groupPayload};
    const p={account230:c,epoch230:epoch,items:content.items,captionFrozen:content.text,forward230:content.forward,forwardAuthority230:content.authority,forwardMeta230:content.forwardMeta,structured230:structured,batches230:[batch],
      persist230:async b=>{job.groupPayload=b.payload;await persist();guard();}};
    try{await target.transfer(p,signal,guard,()=>{});}
    catch(e){
      if(!batch.payload||['GROUP_EPOCH_CHANGED','GROUP_ATTACHMENT'].includes(e.message)){
        await target.cancel(p);delete job.groupPayload;
      }
      throw e;
    }
  }
  function forwardTargets(){
    return enabled?groups.map(g=>({roomId:'group230:'+g.id,title:titleFor(g),avatar:g.avatar})):[];
  }
  function forwardDraft(id,text,old){
    const value=[old,text].filter(Boolean).join('\n');
    writeGroupDraft(id,value);return value;
  }
  async function groupProfile(s,initial='members'){
    if(!valid(s)||!s.group)return;
    const body=sheet('Группа');if(!body)return;modal.classList.add('fp-g230-profile-modal');
    const g=s.group,hero=el('div','fp-g230-profile-hero'),face=avatar(g.title,g.avatar);
    append(hero,face,el('h2','',titleFor(g)),titleFor(g)!==g.title?el('small','fp-g230-muted',g.title):null,el('p','fp-g230-muted',g.count+' участников'+(Number.isInteger(g.online)?' · '+g.online+' онлайн':'')),g.description?el('p','',g.description):null);
    const quick=el('div','fp-g230-profile-quick');
    append(quick,button('Уведомления',()=>mute(s),'fp-g230-btn'),button('Поиск',()=>searchMessages(s),'fp-g230-btn'),button('Меню',()=>settings(s),'fp-g230-btn'));
    const tabs=el('div','fp-g230-profile-tabs'),content=el('div','fp-g230-profile-content');append(body,hero,quick,tabs,content);
    const opts=[['members','Участники'],...window.FPRoomMedia191.tabs];
    async function change(key){
      if(!body.isConnected)return;
      content.firstElementChild?._dispose230?.();content.replaceChildren();
      const target=el('div','fp-g230-profile-content-inner');content.append(target);
      for(const b of tabs.children)b.setAttribute('aria-selected',String(b.dataset.tab===key));
      if(key==='members')await renderMembers(s,target,true);
      else{
        const catalog=window.FPRoomMedia191.mountCatalog(target,{room:groupStore(s),observerRoot:null,current:()=>target.isConnected&&valid(s),jump:id=>{clearModals();void jump(s,id);},openVisual:item=>viewMedia(s,item.public_id,()=>target.isConnected)},key,{showTabs:false});
        target._dispose230=()=>catalog.dispose();
      }
    }
    for(const [key,label] of opts){const b=button(label,()=>void change(key),'fp-g230-tab');b.dataset.tab=key;b.setAttribute('role','tab');tabs.append(b);}tabs.setAttribute('role','tablist');modal._dispose230=()=>content.firstElementChild?._dispose230?.();await change(({voice:'audio',files:'file'})[initial]||(opts.some(x=>x[0]===initial)?initial:'members'));
  }
  async function settings(s){
    if(!valid(s))return;const body=sheet('Меню группы');if(!body)return;
    const err=el('p','fp-g230-error');body.append(err);
    try{
      const {group:g}=await call('info',{id:s.id});if(!body.isConnected||!valid(s))return;s.group=g;
      const items=(title,entries)=>{const shown=entries.filter(Boolean);if(shown.length){const area=section(body,title);area.classList.add('fp-g230-menu-section');area.append(...shown);}};
      items('',[button('Переименовать у себя',()=>renameGroup(s.id)),button('Участники',()=>members(s)),button('Медиатека',()=>groupProfile(s,'media')),button('Поиск по сообщениям',()=>searchMessages(s)),button('Уведомления',()=>mute(s))]);
      items('Управление группой',[isAdmin(s,'info')&&button('Изменить информацию',()=>editInfo(s)),isAdmin(s,'settings')&&button('Тип, история и медленный режим',()=>permissions(s)),isAdmin(s,'roles')&&button('Роли и разрешения',()=>rolesScreen(s)),isAdmin(s,'audit')&&button('Журнал действий · 48 часов',()=>audit(s))]);
      items('Участники и доступ',[isAdmin(s,'invite')&&button('Пригласить участников',()=>invite(s)),isAdmin(s,'links')&&button('Пригласительные ссылки',()=>links(s)),isAdmin(s,'approve')&&button('Заявки на вступление',()=>requests(s)),isAdmin(s,'ban')&&button('Заблокированные участники',()=>bans(s))]);
      if(isAdmin(s,'anonymous')){const area=section(body,'');const a=check(area,'Анонимный администратор',g.me.anonymous);a.onchange=async()=>{try{await call('anonymous',{id:s.id,enabled:a.checked});scheduleSync(s);}catch(e){a.checked=!a.checked;status(err,e);}};}
      items('',g.me.role==='owner'?[button('Передать владение',()=>transfer(s)),button('Удалить группу',()=>danger(s,'delete'),'fp-g230-btn danger')]:[button('Покинуть группу',()=>confirmAction('Покинуть группу?',async()=>{await call('leave',{id:s.id});if(valid(s))close();await list(true);}), 'fp-g230-btn danger')]);
    }catch(e){status(err,e);}
  }
  async function editInfo(s){
    const body=sheet('Информация');if(!body)return;const g=s.group;let revision=g.revision;
    const profile=section(body,'Аватар группы'),preview=avatar(g.title,g.avatar),picker=el('input');picker.type='file';picker.accept='image/*';picker.hidden=true;
    append(profile,preview,picker,button('Выбрать фото',()=>picker.click()),button('Удалить фото',async()=>{try{revision=(await call('avatar',{id:s.id,jpeg:null})).revision;setAvatar(preview,g.title,null);scheduleSync(s);}catch(e){status(err,e);}}));
    picker.onchange=async()=>{try{const file=picker.files[0];if(!file)return;const image=await createImageBitmap(file);const canvas=el('canvas');canvas.width=canvas.height=180;const size=Math.min(image.width,image.height);canvas.getContext('2d').drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,180,180);image.close();const jpeg=canvas.toDataURL('image/jpeg',.8).split(',')[1];revision=(await call('avatar',{id:s.id,jpeg})).revision;setAvatar(preview,g.title,jpeg);scheduleSync(s);}catch(e){status(err,e);}finally{picker.value='';}};
    const title=field(body,'Название',g.title),description=field(body,'Описание',g.description||''),err=el('p','fp-g230-error');append(body,err,action('Сохранить',async()=>{await call('settings',{id:s.id,revision,patch:{title:title.value,description:description.value}});if(currentSheet(body))closeModal();scheduleSync(s,0);},err,'fp-g230-btn primary'));
  }
  async function permissions(s){
    const body=sheet('Настройки группы');if(!body)return;const g=s.group;
    const type=select(body,'Тип группы',Object.entries(types),g.type),history=select(body,'История для новых участников',[['hidden','Скрыта'],['visible','Доступна']],g.history);
    type.disabled=history.disabled=g.me.role!=='owner';
    const requestsAllowed=check(body,'Разрешить заявки на вступление',g.requests);
    const slow=select(body,'Медленный режим',[[0,'Выкл.'],[10,'10 секунд'],[30,'30 секунд'],[60,'1 минута'],[300,'5 минут'],[900,'15 минут'],[3600,'1 час']],String(g.slowSeconds));

    const err=el('p','fp-g230-error');append(body,err,action('Сохранить',async()=>{const patch={requests:requestsAllowed.checked,slowSeconds:Number(slow.value)};
      if(!type.disabled){patch.type=type.value;patch.history=history.value;}
      await call('settings',{id:s.id,revision:g.revision,patch});if(currentSheet(body))closeModal();scheduleSync(s,0);},err,'fp-g230-btn primary'));
  }
  async function members(s,returnTo=false){const body=sheet('Участники',{returnTo});if(body)await renderMembers(s,body);}
  async function renderMembers(s,body,profile=false){
    if(profile&&isAdmin(s,'invite'))body.append(button('Добавить участников',()=>invite(s),'fp-g230-btn primary'));
    const err=el('p','fp-g230-error');body.append(err);
    try{const data=await call('members',{id:s.id});if(!body.isConnected)return;
      s.memberListIds=new Set(data.members.map(m=>m.id));
      for(const m of data.members){const n=row(m.name,[m.username?'@'+m.username:null,m.roleName].filter(Boolean).join(' · '),()=>profile?openMemberProfile(s,m.id):memberActions(s,m));n.dataset.listMember230=m.id;body.append(n);}
      await refreshPeople(s,false,true);
      if(body.isConnected&&valid(s))paintMemberRows(s,[...s.memberListIds]);
    }catch(e){status(err,e);}
  }
  async function memberActions(s,m){
    const body=sheet(m.name);if(!body)return;
    append(body,avatar(m.name),el('p','',m.username?'@'+m.username:'Участник группы'),button('Открыть профиль',()=>openMemberProfile(s,m.id)));
    if(m.id===s.group.me.id||m.role==='owner'||!(m.roleRank<s.group.me.roleRank))return;
    const err=el('p','fp-g230-error');body.append(err);
    if(!m.guest&&isAdmin(s,'roles')){
      try{
        const data=await call('roles/list',{id:s.id});if(!body.isConnected)return;
        const allowed=data.roles.filter(r=>r.id!=='guest'&&r.id!=='owner'&&r.rank<s.group.me.roleRank&&r.rights?.every(k=>isAdmin(s,k)));
        if(allowed.length){
          const opts=section(body,'Роль участника'),chosen=select(opts,'Роль',allowed.map(r=>[r.id,r.name]),m.roleId);
          if(!chosen.value)chosen.selectedIndex=0;
          opts.append(action('Назначить роль',async()=>{await call('role',{id:s.id,memberId:m.id,roleId:chosen.value,revision:data.revision});scheduleSync(s,0);if(currentSheet(body))await members(s,true);},err));
        }
      }catch(e){status(err,e);}
    }
    if(!body.isConnected)return;
    if(isAdmin(s,'restrict')){
      const area=section(body,'Индивидуальные ограничения'),marks=Object.entries(permissionSections).flatMap(([title,keys])=>{
        const card=section(area,title);return keys.map(k=>[k,check(card,'Запретить: '+permissionNames[k],(m.denied||[]).includes(k))]);
      });
      const duration=select(area,'Срок',[['0','Бессрочно'],['3600000','1 час'],['86400000','1 сутки'],['604800000','1 неделя']],'0');
      area.append(action('Применить ограничения',async()=>{await call('restrict',{id:s.id,memberId:m.id,denied:marks.filter(([,v])=>v.checked).map(([k])=>k),until:Number(duration.value)?Date.now()+Number(duration.value):null});if(currentSheet(body))await members(s,true);scheduleSync(s,0);},err));
    }
    if(isAdmin(s,'remove'))body.append(button('Исключить',()=>confirmAction('Исключить '+m.name+'?',async current=>{await call('remove',{id:s.id,memberId:m.id});if(current())await members(s,true);scheduleSync(s);}), 'fp-g230-btn danger'));
    if(isAdmin(s,'ban'))body.append(button('Заблокировать',()=>confirmAction('Заблокировать '+m.name+'?',async current=>{await call('ban',{id:s.id,memberId:m.id});if(current())await members(s,true);scheduleSync(s);}), 'fp-g230-btn danger'));
  }
  async function rolesScreen(s,returnTo=false){
    const body=sheet('Роли и разрешения',{returnTo});if(!body)return;
    const err=el('p','fp-g230-error');body.append(err);
    try{
      const data=await call('roles/list',{id:s.id});if(!body.isConnected||!valid(s))return;
      const owner=s.group.me.role==='owner';
      const save=async(action,patch)=>{await call('roles/'+action,{id:s.id,revision:data.revision,...patch});scheduleSync(s,0);if(body.isConnected&&modal?.contains(body))await rolesScreen(s,true);};
      if(owner){
        const presets=section(body,'Шаблоны ролей');
        const selected=select(presets,'Стиль',Object.keys(data.presets).map(k=>[k,presetNames[k]||k]),'standard');
        const sample=el('p','fp-g230-muted',data.presets[selected.value].join(' → '));selected.onchange=()=>sample.textContent=data.presets[selected.value].join(' → ');
        append(presets,sample,el('small','fp-g230-muted','Шаблон меняет только названия и цвета встроенных ролей, не права.'),
          action('Применить шаблон',()=>save('preset',{preset:selected.value}),err));
      }
      const list=section(body,'Иерархия ролей');
      const sorted=data.roles.slice(), movable=sorted.filter(r=>!['owner','guest'].includes(r.id));
      let dirty=false;
      function draw(){
        list.replaceChildren(el('h3','','Иерархия ролей'));
        for(const r of [sorted.find(x=>x.id==='owner'),...movable,sorted.find(x=>x.id==='guest')].filter(Boolean)){
          const line=el('div','fp-g230-role-line'),b=button('',()=>roleEditor(s,r,data),'fp-g230-role-main');
          const dot=el('span','fp-g230-role-dot');dot.style.backgroundColor=r.color;
          append(b,dot,append(el('span','fp-g230-row-copy'),el('strong','',r.name),el('small','',r.builtin?'Встроенная роль':'Пользовательская роль')));
          b.disabled=!owner&&(r.rank>=s.group.me.roleRank||!r.rights?.every(k=>isAdmin(s,k)));
          line.append(b);
          if(owner&&movable.includes(r)){
            const idx=movable.indexOf(r),move=delta=>{[movable[idx],movable[idx+delta]]=[movable[idx+delta],movable[idx]];dirty=true;draw();};
            const up=button('↑',()=>move(-1),'fp-g230-role-order'),down=button('↓',()=>move(1),'fp-g230-role-order');
            up.setAttribute('aria-label','Поднять '+r.name);down.setAttribute('aria-label','Опустить '+r.name);up.disabled=idx===0;down.disabled=idx===movable.length-1;
            const handle=button('','', 'fp-g230-role-grip');handle.title='Перетащить роль';handle.setAttribute('aria-label','Перетащить '+r.name);
            for(let i=0;i<3;i++)handle.append(el('span'));
            line.dataset.roleOrder230=String(idx);
            let pointer=null,target=null;
            const clear=()=>{target?.classList.remove('drop-target');line.classList.remove('dragging');pointer=null;target=null;};
            handle.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();pointer=e.pointerId;handle.setPointerCapture(e.pointerId);line.classList.add('dragging');};
            handle.onpointermove=e=>{if(pointer!==e.pointerId)return;const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-role-order230]');target?.classList.remove('drop-target');target=hit&&list.contains(hit)?hit:null;target?.classList.add('drop-target');};
            handle.onpointerup=e=>{if(pointer!==e.pointerId)return;const to=target?Number(target.dataset.roleOrder230):idx;clear();if(to!==idx){movable.splice(to,0,movable.splice(idx,1)[0]);dirty=true;draw();}};
            handle.onpointercancel=clear;handle.onlostpointercapture=clear;
            append(line,up,down,handle);
          }
          list.append(line);
        }
        if(owner){const b=action('Сохранить порядок',()=>save('reorder',{roleIds:movable.map(r=>r.id)}),err,'fp-g230-btn primary');b.disabled=!dirty;list.append(b);}
      }
      draw();
      body.append(button('Создать роль',()=>roleEditor(s,null,data),'fp-g230-btn primary'));
    }catch(e){status(err,e);}
  }
  function roleEditor(s,r,data){
    const body=sheet(r?'Редактирование роли':'Новая роль');if(!body)return;
    const name=field(body,'Название роли',r?.name||'');name.maxLength=40;
    const color=field(body,'Цвет',r?.color||'#559ee4','color'),show=check(body,'Показывать роль рядом с именем',r?.showLabel??true);
    const marks=[];
    for(const [title,keys] of Object.entries(permissionSections)){
      const area=section(body,title);
      for(const key of keys){if(!data.permissions.includes(key))continue;const mark=check(area,permissionNames[key],r?.rights?.includes(key)||false);mark.disabled=r?.id==='owner'||!isAdmin(s,key)||(r?.id==='guest'&&!permissionSections['Сообщения и медиа'].includes(key));marks.push([key,mark]);}
    }
    const err=el('p','fp-g230-error');append(body,err,action('Сохранить',async()=>{
      await call('roles/'+(r?'update':'create'),{id:s.id,revision:data.revision,roleId:r?.id,name:name.value,color:color.value,showLabel:show.checked,rights:marks.filter(([,v])=>v.checked).map(([k])=>k)});
      scheduleSync(s,0);if(body.isConnected&&modal?.contains(body))await rolesScreen(s,true);
    },err,'fp-g230-btn primary'));
    if(r&&!r.builtin)body.append(button('Удалить роль',()=>confirmAction('Удалить роль?',async current=>{await call('roles/delete',{id:s.id,roleId:r.id,revision:data.revision});if(current())await rolesScreen(s,true);scheduleSync(s,0);}), 'fp-g230-btn danger'));
    body.append(button('К списку ролей',()=>rolesScreen(s,true)));
  }
  async function invite(s){
    const body=sheet('Пригласить');if(!body)return;const err=el('p','fp-g230-error'),selected=new Map();participantPicker(body,selected,err,Math.max(0,100-s.group.count));
    append(body,err,action('Отправить приглашения',async()=>{let sent=0,failed=0;for(const c of selected.values()){if(!valid(s)||!body.isConnected)return;try{await call('invite',{id:s.id,...inviteTarget(c)});sent++;}catch{failed++;}}
      err.textContent='Отправлено: '+sent+(failed?' · Не отправлено: '+failed:'');},err,'fp-g230-btn primary'));
  }
  function linkURL(code){return location.origin+'/#'+new URLSearchParams({groupInvite230:code});}
  async function links(s){
    const body=sheet('Пригласительные ссылки');if(!body)return;const err=el('p','fp-g230-error');body.append(err);
    try{const data=await call('links',{id:s.id});if(!body.isConnected)return;
      for(const l of data.links){
        const a=section(body,l.label),url=linkURL(l.code),input=field(a,'Ссылка',url);input.readOnly=true;
        a.append(el('small','fp-g230-muted',(l.approval?'С одобрением':'Прямое вступление')+' · '+l.uses+(l.maxUses?' / '+l.maxUses:'')+' использовано'));
        append(a,action('Копировать ссылку',async()=>{await navigator.clipboard.writeText(url);err.textContent='Ссылка скопирована';},err),
          button('QR-код',()=>qr(url)),action('Отозвать',async()=>{await call('link/revoke',{id:s.id,linkId:l.id});if(currentSheet(body))await links(s);},err,'fp-g230-btn danger'));
      }
      const area=section(body,'Новая ссылка'),title=field(area,'Название','Приглашение'),approval=check(area,'Одобрять заявки',false);
      const duration=select(area,'Срок действия',[['0','Без срока'],['3600000','1 час'],['86400000','1 сутки'],['604800000','1 неделя'],['2592000000','1 месяц']],'0');
      const max=select(area,'Количество использований',[['0','Без ограничения'],['1','1'],['5','5'],['10','10'],['100','100']],'0');
      area.append(action('Создать ссылку',async()=>{await call('link/create',{id:s.id,label:title.value,approval:approval.checked,expires:Number(duration.value)?Date.now()+Number(duration.value):null,maxUses:Number(max.value)||null});if(currentSheet(body))await links(s);},err,'fp-g230-btn primary'));
    }catch(e){status(err,e);}
  }
  async function qr(url){
    const body=sheet('QR-код');if(!body)return;const err=el('p','fp-g230-error');body.append(err);
    try{if(typeof window.qrcode!=='function')await new Promise((resolve,reject)=>{const script=el('script');script.src='/account-assets/qrcode.js';script.onload=resolve;script.onerror=reject;document.head.append(script);});
      if(!body.isConnected)return;const code=window.qrcode(0,'M');code.addData(url);code.make();const image=el('img','fp-g230-qr');image.src=code.createDataURL(5,4);image.alt='QR-код приглашения';body.append(image,action('Копировать ссылку',()=>navigator.clipboard.writeText(url),err));
    }catch(e){status(err,e);}
  }
  async function requests(s){
    const body=sheet('Заявки');if(!body)return;const err=el('p','fp-g230-error');body.append(err);
    try{const data=await call('requests',{id:s.id});if(!body.isConnected)return;
      if(!data.requests.length)body.append(el('p','fp-g230-muted','Нет ожидающих заявок'));
      for(const r of data.requests){const a=section(body,r.name);for(const [accept,label] of [[true,'Принять'],[false,'Отклонить']])a.append(action(label,async()=>{await call('request/resolve',{requestId:r.id,accept});if(currentSheet(body))await requests(s);scheduleSync(s);},err,accept?'fp-g230-btn primary':'fp-g230-btn'));}
    }catch(e){status(err,e);}
  }
  async function bans(s){
    const body=sheet('Заблокированные');if(!body)return;const err=el('p','fp-g230-error');body.append(err);
    try{const data=await call('bans',{id:s.id});if(!body.isConnected)return;
      if(!data.bans.length)body.append(el('p','fp-g230-muted','Список пуст'));
      for(const m of data.bans){const a=section(body,m.name);a.append(action('Разблокировать',async()=>{await call('unban',{id:s.id,memberId:m.memberId});if(currentSheet(body))await bans(s);},err));}
    }catch(e){status(err,e);}
  }
  async function audit(s){
    const body=sheet('Журнал действий');if(!body)return;const err=el('p','fp-g230-error');body.append(err);
    const names={create:'Создание группы',join:'Вступление',leave:'Выход',request:'Заявка',approve:'Заявка одобрена',reject:'Заявка отклонена',role:'Изменение роли',settings:'Настройки',remove:'Исключение',ban:'Блокировка',unban:'Разблокировка',restrict:'Ограничения',link_create:'Создание ссылки',link_revoke:'Отзыв ссылки',invite:'Приглашение',invite_accepted:'Принято приглашение',invite_rejected:'Отклонено приглашение',transfer:'Передача владения',anonymous:'Анонимность',pin:'Закрепление',delete_message:'Удаление сообщения'};
    try{const [a,m]=await Promise.all([call('audit',{id:s.id}),call('members',{id:s.id})]);if(!body.isConnected)return;const people=new Map(m.members.map(x=>[x.id,x.name]));for(const r of a.events)body.append(rowLabel(names[r.action]||'Действие',(people.get(r.actor)||'Система')+' · '+new Date(r.created).toLocaleString('ru')));}
    catch(e){status(err,e);}
  }
  async function transfer(s){
    const body=sheet('Передать владение');if(!body)return;const err=el('p','fp-g230-error');body.append(err);
    try{const {members}=await call('members',{id:s.id});if(!body.isConnected)return;
      for(const m of members.filter(m=>m.id!==s.group.me.id&&!m.guest))body.append(row(m.name,'Передать права владельца',()=>danger(s,'transfer',m)));
    }catch(e){status(err,e);}
  }
  function danger(s,route,member=null){
    const body=sheet(route==='delete'?'Удаление группы':'Передача владения',{key:'confirm-'+route});if(!body)return;
    body.append(el('p','',route==='delete'?'Группа станет недоступна всем участникам.':'Владельцем станет '+member.name+'. Ваши права владельца будут сняты.'));
    const password=field(body,'Пароль аккаунта','','password'),err=el('p','fp-g230-error');
    append(body,err,action('Подтвердить',async()=>{await call(route,{id:s.id,password:password.value,...(member?{memberId:member.id}:{})});password.value='';if(route==='delete'){if(valid(s))close();await list(true);}else{if(currentSheet(body))closeModal();scheduleSync(s,0);}},err,'fp-g230-btn danger'));
  }
  function mute(s){
    const body=sheet('Уведомления');if(!body)return;const g=groups.find(x=>x.id===s.id),err=el('p','fp-g230-error'),mark=check(body,'Отключить уведомления группы',!!g?.muted);body.append(err);
    mark.onchange=async()=>{mark.disabled=true;try{if(!await window.FPNotification181.setChatMuted({groupId:s.id,muted:mark.checked}))throw Error('GROUP_CONNECTION');await list(true);}catch(e){mark.checked=!mark.checked;status(err,e);}finally{mark.disabled=false;}};
  }
  function library(s){return groupProfile(s,'media');}
  function searchMessages(s){
    if(!valid(s))return false;const adapter=s.historyAdapter;
    return historyOwner().openSearch({...adapter,decode:async(rows,current)=>(await decodePage(s,rows,current)).map(r=>({id:r.id,text:r.plain?.text,created:r.created,deleted:r.deleted||!r.plain})),jump:id=>{clearModals();return jump(s,id);}});
  }
  function refreshListSoon(){if(!enabled)return;clearTimeout(listTimer);listTimer=setTimeout(()=>list().catch(()=>{}),Math.max(600,lastList+2050-Date.now()));}
  function ingest(data){
    if(['profile:card','profile:access201','room:avatar201'].includes(data?.type)){if(active)void refreshPeople(active,true);return false;}
    if(data?.type!=='group230:changed')return false;
    if(!enabled)return true;
    // Coalesce WebSocket invalidations and fetch authorised data only.
    if(active?.id===data.groupId){window.FPRoomMedia191?.invalidate(groupStore(active));active.needsShare=active.needsShare||data.keys===true;scheduleSync(active,220);}
    refreshListSoon();return true;
  }
  async function handlePush(value){
    const account=C();
    if(!enabled||value?.type!=='open-group230'||value.recipient218&&value.recipient218!==principal()||account.readPush218()?.nonce!==value.nonce)return false;
    const promise=openGroup(value.groupId,value.messageId,{notification:true});
    const opening=active;
    const ok=await promise;
    if(account.readPush218()?.nonce!==value.nonce)return false;
    // A user navigation wins over the pending notification. A transient
    // network/key failure, on the other hand, remains retryable on resume.
    const denied=['GROUP_MEMBER_REQUIRED','GROUP_NOT_FOUND','GROUP_IDENTITY_MIGRATION_REQUIRED'].includes(opening?.lastSyncError);
    if(ok||denied||active!==opening){
      account.clearPush218(value);account.cleanPushUrl218();return ok;
    }
    return false;
  }
  async function init(){
    if(!C()||!K()||!principal())return;
    const current=signalOwner(),routeEpoch=window.navigationGeneration230?.();if(capOwner===current&&booted)return;booted=true;capOwner=current;
    try{
      const cap=await call('capabilities');if(current!==signalOwner())return;enabled=!!cap.enabled&&!!cap.messaging;
      if(!enabled)return;
      const top=$('.chat-list-top');if(top&&!$('#fp-group-directory230')){const b=button('Новый чат',()=>window.setView?.('create'),'fp-g230-top','plus');b.id='fp-group-directory230';top.append(b);}
      mountCreate();await list(true);await hydrateDrafts();
      if(groups.length){void K().identity().catch(()=>{});try{void window.ensureWsConnected?.(window.getSessionDeviceId?.()||principal());window.updateAppSyncWatchdog?.();}catch{}}
      const url=new URL(location.href),code=parseLink(url.href);
      if(code){url.hash='';history.replaceState(history.state,'',url.pathname+url.search);if(routeEpoch===window.navigationGeneration230?.())await window.routeConversationLink230?.({kind:'group-invite',id:code});}
      const target=C().readPush218()||C().capturePush218();
      if(target?.type==='open-group230')void window.dispatchConversationPush230?.(target);
      else if(!target&&!code){const restore=window.takeGroupReload230?.();if(restore&&groups.some(g=>g.id===restore.id)){const task=openGroup(restore.id),opening=active;if(await task&&active===opening&&valid(opening)&&restore.panel)void groupProfile(opening,restore.panel);}}
    }catch{booted=false;}
  }
  function reset(){
    close();enabled=false;searchSerial++;searchQuery='';searchRows=[];searchButton?.remove();searchButton=null;$('#fp-g230-global-results')?.remove();groups=[];lastList=0;listFlight=null;listFlightOwner='';capOwner='';booted=false;positionMembers.clear();drafts.clear();draftReplyIds.clear();draftWrites.clear();draftVersions.clear();previews.clear();previewAttempts.clear();clearTimeout(previewTimer);void window.updateUnreadPresentation?.();clearTimeout(listTimer);
    for(const n of rowNodes.values())n.remove();rowNodes.clear();$('#fp-group-directory230')?.remove();$('#fp-group-create230')?.remove();$('#fp-group-join230')?.remove();previewFlight=null;K()?.purge();
  }
  window.addEventListener('fpchat:boot-ready',()=>void init(),{once:true});
  window.addEventListener('fpchat:account-change',()=>{if(capOwner!==signalOwner()){reset();void init();}});
  window.addEventListener('storage',e=>{if(['fpchat:account200','fpchat:device-id'].includes(e.key)){reset();void init();}});
  window.addEventListener('online',()=>{if(!enabled)void init();});
  window.visualViewport?.addEventListener('resize',updateViewport);window.visualViewport?.addEventListener('scroll',updateViewport);

  document.addEventListener('keydown',e=>{
    if(window.FPBack192||e.key!=='Escape'||!overlay||e.defaultPrevented||document.querySelector('dialog[open],#mediaViewerRoot .media-viewer-overlay'))return;
    if(window.FPBack192?.back()){e.stopImmediatePropagation();e.preventDefault();return;}
    if(['modal','viewer','context','selection'].includes(window.FPLayer173?.topLayer?.()))return;
    e.stopImmediatePropagation();e.preventDefault();back();
  },true);
  // Existing sockets deliver immediate invalidations; only a slow visible
  // catalog refresh is used as recovery after missing an event/reconnect.
  setInterval(()=>{if(enabled&&!document.hidden)refreshListSoon();},45000);
  window.FPGroups230=Object.freeze({reactionContext,catalogPage,forwardTargets,forwardTo,forwardDraft,openForwardAuthor:(id,member)=>active&&valid(active)&&active.id===id?openMemberProfile(active,member):false,mediaView:()=>active&&valid(active)?active.mediaView:null,structuredContext:()=>active&&valid(active)?active.structuredContext:null,scheduledContext:()=>active&&valid(active)?active.scheduledContext:null,
    activityContext:()=>{const s=active;if(!s||!valid(s))return null;return {roomId:'group230:'+s.id,memberId:s.group?.me?.id,
      canType:()=>valid(s)&&canCompose(s)&&!s.group?.me?.anonymous,
      render:label=>{if(!valid(s)||!s.subtitle)return;s.subtitle.textContent=label||s.baseSubtitle||'Загрузка…';s.subtitle.classList.toggle('fp-typing-label',!!label);}
    };},mountCreate,renderRows,leaveView:()=>overlay?close(false):false,visibleCount:(q,filter)=>visibleGroups(q,filter).length,listSnapshot:()=>enabled?groups.map(g=>({id:g.id,unread:g.unread})):[],unreadExcept:id=>enabled?groups.reduce((n,g)=>n+(g.id===id?0:Number(g.unread)||0),0):0,ingest,back,backModal:closeModal,contextDescriptor,hasSelectedMessage,canDeleteSelected,deleteSelected,backExpressions:()=>active&&window.FPExpressions221?.groupPanelOpen(active.composer)&&window.FPExpressions221.back(),open:openGroup,activeId:()=>active?.id||null,scrollContext:()=>active&&valid(active)?{id:active.id,feed:active.feed,hasNewer:!!active.hasNewer}:null,historyBottom:()=>active&&valid(active)?jump(active,0):Promise.resolve(false),saveViewState:(room,member,p)=>{const g=positionMembers.get(room);if(g?.member!==member||g.owner!==signalOwner())return Promise.resolve({ok:false});return K().call('thread/view-state',{id:room,...p}).then(data=>({ok:true,json:async()=>data}));},isOpen:()=>!!overlay,directory,enabled:()=>enabled,openInvite:showLink,openPush:handlePush,backEdit:()=>{if(!active?.edit||!valid(active))return false;finishComposeMode(active,false);return true;},reloadPanel:()=>modal?.classList.contains('fp-g230-profile-modal')?modal.querySelector('[data-tab][aria-selected=true]')?.dataset.tab:null,hasMembership:()=>enabled&&(groups.length>0||!!active),syncCurrent,suspend:()=>{if(active){clearTimeout(active.timer);clearTimeout(active.draftTimer);saveDraft(active);}},refresh:()=>list(true)});
  if(C()&&principal()&&!document.getElementById('bootHold152')&&document.getElementById('appRoot')&&!document.getElementById('appRoot').classList.contains('hidden-boot'))void init();
})();
