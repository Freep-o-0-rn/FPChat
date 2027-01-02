/* Build 201. The account-scoped phone book uses existing authenticated requests;
   the older room contact flags are imported on demand, not used as a second store. */
(()=>{
  'use strict';
  let contacts=[],loading=null,revision=0,screen=null,mutating=null,dirty=false,loadedAt=0,owner=null;
  let activeDialog=null,dialogSeq=0,actionSeq=0,hold=null,headingRows=new Map();
  const TTL=15000;
  let rows=new Map();
  const A=()=>window.FPAccount200, signed=()=>!!A()?.read(A().MARK);
  const make=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
  const btn=(label,fn,cls='btn btn-secondary')=>{const n=make('button',cls,label);n.type='button';n.onclick=fn;return n;};
  function legacy(){
    try{return A().json(A().CONTACTS,[]).slice(0,500).map(roomId=>({roomId,deviceId:STORAGE.get(STORAGE.roomState(roomId))?.deviceId})).filter(x=>x.deviceId);}catch{return [];}
  }
  function scope(){const next=A()?.read(A().MARK)||null;if(next!==owner){owner=next;revision++;actionSeq++;closeDialog();cancelHold();contacts=[];loadedAt=0;loading=null;mutating=null;dirty=false;if(screen?.isConnected)draw();}return next;}
  function status(message){if(screen?.isConnected)screen.querySelector('.contacts201-status').textContent=message;}
  function update(result,token){
    scope();if(token!==revision||!signed())return;
    if(!Array.isArray(result?.contacts))throw Error('CONTACT_RESPONSE');
    const next=result.contacts;
    const changed=JSON.stringify(next)!==JSON.stringify(contacts);contacts=next;loadedAt=Date.now();
    if(changed){if(screen?.isConnected)draw();window.dispatchEvent(new Event('fpchat:contacts201'));}
  }
  async function refresh(force=false){
    if(!scope())return contacts;
    if(mutating){if(force)dirty=true;return mutating;}
    if(loading){if(force)dirty=true;return loading;}
    if(!force&&loadedAt&&Date.now()-loadedAt<TTL)return contacts;
    if(!navigator.onLine)return contacts;
    const token=revision;
    const promise=A().api('contacts201',{action:'list',legacy:legacy()}).then(r=>{update(r,token);return contacts;});
    loading=promise;
    try{return await promise;}finally{
      if(loading===promise){loading=null;if(dirty&&!mutating){dirty=false;void refresh(true).catch(()=>{});}}
    }
  }
  function invalidate(){loadedAt=0;if(mutating){dirty=true;return;}void refresh(true).catch(()=>{});}
  async function mutate(body,request=()=>A().api('contacts201',body)){
    if(!scope())throw Error('SESSION_REQUIRED');
    if(mutating)throw Error('CONTACT_BUSY');
    const token=++revision;loading=null;
    const promise=request().then(result=>{update(result,token);if(token!==revision)throw Error('SESSION_CHANGED');return contacts;});
    mutating=promise;
    try{return await promise;}
    finally{if(mutating===promise){mutating=null;if(dirty){dirty=false;void refresh(true).catch(()=>{});}}}
  }
  const norm=v=>String(v||'').toLowerCase();
  const find=username=>contacts.find(x=>x.username&&norm(x.username)===norm(username));
  async function addUser(user){
    if(user.room206){
      const deviceId=STORAGE.get(STORAGE.roomState(user.room206))?.deviceId;
      if(deviceId)return mutate({action:'add',roomId:user.room206,deviceId});
    }
    return mutate({action:'add',username:user.username});
  }
  async function toggleUser(user){
    await refresh(true);
    const c=find(user.username);
    if(c)return mutate({action:'remove',id:c.id});
    return addUser(user);
  }
  function profileButton(user){
    if(!signed()||user.isSelf||!user.username)return null;
    const n=btn('Добавить в контакты',async()=>{
      n.disabled=true;
      try{await toggleUser(user);renderButton();}
      catch{n.textContent='Не удалось сохранить · повторить';}
      finally{n.disabled=false;}
    },'p-btn206 p-contact206 contacts201-profile-action');
    function renderButton(){
      const added=!!find(user.username);
      n.textContent=added?'Убрать из контактов':'Добавить в контакты';
      n.setAttribute('aria-pressed',String(added));n.setAttribute('aria-label',n.textContent);
    }
    renderButton();void refresh().then(renderButton).catch(()=>{});
    const changed=()=>{if(n.isConnected)renderButton();else window.removeEventListener('fpchat:contacts201',changed);};
    window.addEventListener('fpchat:contacts201',changed);
    return n;
  }
  function groupProfileButton(person,groupId,current){
    if(!signed()||!person.canAddContact)return null;
    let id=person.contactId,owner=scope();
    const n=btn('',async()=>{
      if(n.disabled||scope()!==owner||!current())return;
      n.disabled=true;
      try{
        await refresh(true);if(!current()||scope()!==owner)return;
        if(id&&contacts.some(c=>c.id===id)){await mutate({action:'remove',id});id=null;}
        else await mutate(null,async()=>{const result=await window.FPGroupCrypto230.call('contact',{id:groupId,memberId:person.id});id=result.contactId;return result;});
        renderButton();
      }catch{n.textContent='Не удалось сохранить · повторить';}finally{n.disabled=false;}
    },'p-btn206 p-contact206 contacts201-profile-action');
    function renderButton(){const added=!!id&&contacts.some(c=>c.id===id);n.textContent=added?'Убрать из контактов':'Добавить в контакты';n.setAttribute('aria-pressed',String(added));}
    renderButton();void refresh().then(renderButton).catch(()=>{});
    return n;
  }
  function roomAction(id){
    if(!signed())return null;
    const face=window.FPChatAvatars206?.roomFace(id),known=face?.username&&find(face.username);
    return [known?'Убрать из контактов':'Добавить собеседника в контакты',async()=>{
      try{
        await refresh(true);
        const current=face?.username&&find(face.username);
        if(current)await mutate({action:'remove',id:current.id});
        else await addUser({room206:id});
        window.FPContacts201?.toast('Контакты обновлены');
      }catch{window.FPContacts201?.toast('Не удалось изменить контакты');}
    }];
  }
  function toast(text){
    const node=make('div','p-toast206',text);node.setAttribute('role','status');document.body.append(node);setTimeout(()=>node.remove(),2300);
  }
  // All overlays share the existing profile dialog layer / FPBack192 back path.
  const CONTACT_SORT='fpchat:contacts-sort220';
  const collator=new Intl.Collator('ru',{sensitivity:'base',numeric:true});
  const groupCollator=new Intl.Collator('ru',{sensitivity:'variant'});
  const sortMode=()=>{try{return localStorage.getItem(CONTACT_SORT)==='activity'?'activity':'name';}catch{return 'name';}};
  const nameOf=c=>c.alias||c.displayName||'Пользователь FPChat';
  const letterOf=c=>{const first=Array.from(nameOf(c).trim())[0]||'#';return /^\p{L}$/u.test(first)?first.toLocaleUpperCase('ru'):'#';};
  const byName=(a,b)=>Number(letterOf(a)==='#')-Number(letterOf(b)==='#')||groupCollator.compare(letterOf(a),letterOf(b))||collator.compare(nameOf(a),nameOf(b))||collator.compare(a.username||'',b.username||'')||a.id.localeCompare(b.id);
  const online=c=>!!c.presence&&!c.presence.statusUnavailable&&(c.presence.presenceState==='online'||!c.presence.presenceState&&c.presence.online===true);
  function activity(c){
    const p=c.presence;if(!p||p.statusUnavailable||p.presenceState==='unavailable')return [0,0];
    if(online(c))return [5,0];
    if(p.presenceState==='exact'||!p.presenceState){const t=parseServerTime(p.lastSeenAt)?.getTime();if(Number.isFinite(t)){const age=Math.max(0,Date.now()-t)/86400000;return [age<3?4:age<7?3:age<30?2:1,t];}}
    return [{recently:4,week:3,month:2,long_ago:1}[p.presenceState]||0,0];
  }
  const byActivity=(a,b)=>{const [ar,at]=activity(a),[br,bt]=activity(b);return br-ar||bt-at||byName(a,b);};
  const getContact=id=>contacts.find(c=>c.id===id);
  const shapes={
    back:'m15 18-6-6 6-6',search:'M21 21l-5-5M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Z',
    sort:'M4 5h15M4 12h11M4 19h7M19 13v8m-3-3 3 3 3-3',add:'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21v-2a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v2M19 8v6m-3-3h6',
    more:'M5 12h.1M12 12h.1M19 12h.1',chat:'M21 11a9 8 0 0 1-9 8 11 11 0 0 1-4-.8l-5 2 1.5-5A8 8 0 1 1 21 11Z',person:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20a7 7 0 0 1 14 0',
    star:'m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9Z',pen:'m4 16-1 5 5-1L21 7l-4-4zM14 6l4 4',block:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM6 6l12 12',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',close:'m6 6 12 12M18 6 6 18',check:'m4 12 5 5L20 6'
  };
  function icon(kind){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','p-icon206 contacts220-icon');p.setAttribute('d',shapes[kind]);if(kind==='more')p.setAttribute('stroke-width','3.6');svg.append(p);return svg;}
  function iconButton(kind,label,fn,cls='contacts220-icon-btn'){
    const n=btn('',fn,cls);n.setAttribute('aria-label',label);n.title=label;n.append(icon(kind));return n;
  }
  function actionButton(kind,text,fn,{danger=false,disabled=false,action=''}={}){
    const n=btn('',fn,'contacts220-action'+(danger?' danger':''));n.append(icon(kind),make('span','',text));n.disabled=disabled;if(action)n.dataset.contactAction=action;return n;
  }
  function closeDialog(){if(activeDialog){const d=activeDialog;activeDialog=null;d._dispose220?.();if(d.open)d.close();d.remove();}}
  function dialog(title,{menu=false,delay=0,anchor=null,openingTouchId=null}={}){
    actionSeq++;closeDialog();const d=make('dialog','profile-dialog206 contacts220-dialog'+(menu?' contacts220-menu':' '));
    d.setAttribute('aria-label',title);d.tabIndex=-1;const release=window.FPLayer173?.claim('modal','contacts220:'+ ++dialogSeq);let disposed=false;
    function dispose(){if(disposed)return;disposed=true;release?.();d._cancel220?.();if(activeDialog===d)activeDialog=null;}
    d._dispose220=dispose;d.addEventListener('close',()=>{dispose();d.remove();},{once:true});
    let readyAt=performance.now()+delay,openingTouch=openingTouchId!==null;
    // The same finger may be held beyond the initial 400ms guard. Consume
    // its release before the native modal retargets a compatibility click.
    const stopOpeningTouch=e=>{
      if(!openingTouch||!Array.from(e.changedTouches||[]).some(t=>t.identifier===openingTouchId))return;
      openingTouch=false;readyAt=Math.max(readyAt,performance.now()+120);
      if(e.cancelable)e.preventDefault();
      removeOpeningTouch();
    };
    const removeOpeningTouch=()=>{document.removeEventListener('touchend',stopOpeningTouch,true);document.removeEventListener('touchcancel',stopOpeningTouch,true);};
    if(openingTouch){for(const type of ['touchend','touchcancel'])document.addEventListener(type,stopOpeningTouch,{capture:true,passive:false});}
    for(const event of ['click','pointerup','touchend'])d.addEventListener(event,e=>{if(openingTouch||performance.now()<readyAt){e.preventDefault();e.stopImmediatePropagation();}},{capture:true,passive:false});
    d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();});
    if(!menu){const h=make('header');h.append(make('strong','',title),iconButton('close','Закрыть',closeDialog));d.append(h);}
    document.body.append(d);activeDialog=d;d.showModal();
    if(menu){
      const position=()=>{if(!d.open)return;const v=window.visualViewport,x=v?.offsetLeft||0,y=v?.offsetTop||0,w=v?.width||innerWidth,h=v?.height||innerHeight,pad=12;d.style.maxHeight=Math.max(80,h-2*pad)+'px';const r=d.getBoundingClientRect(),a=anchor?.getBoundingClientRect?.()||{right:x+w/2,top:y+h/2,bottom:y+h/2};const top=a.bottom+6+r.height<=y+h-pad?a.bottom+6:a.top-r.height-6;d.style.left=Math.max(x+pad,Math.min(a.right-r.width,x+w-r.width-pad))+'px';d.style.top=Math.max(y+pad,Math.min(top,y+h-r.height-pad))+'px';};
      d._position220=position;window.visualViewport?.addEventListener('resize',position);window.addEventListener('resize',position);d._cancel220=()=>{removeOpeningTouch();window.visualViewport?.removeEventListener('resize',position);window.removeEventListener('resize',position);};
    }
    return d;
  }
  function stillHere(token,root){return !!scope()&&token===actionSeq&&root===screen&&root?.isConnected&&state.view==='contacts';}
  function openProfile(c){if(!c||c.blocked)return;closeDialog();if(c.username)window.FPUsernameSearch143?.openProfile({username:c.username,displayName:c.displayName,role:'user',isSelf:false});else window.FPUsernameSearch143?.openGroupMember({id:c.id,name:c.displayName,roleName:'Контакт',avatarUrl:c.avatarUrl,...c.presence},null);}
  async function writeTo(id){
    const c=getContact(id);if(!c?.username||c.blocked)return;
    closeDialog();const token=++actionSeq,root=screen;const user={username:c.username,displayName:c.displayName};
    try{const data=await window.FPUsernameSearch143.getRequestStatus(user);if(!stillHere(token,root))return;
      const latest=getContact(id);if(!latest||latest.blocked||latest.username!==c.username)return;
      const roomId=data.existingChatRoomId;
      if(roomId&&hasLocalRoomState(roomId)&&state.chats.some(chat=>chat.roomId===roomId)){await openChat(roomId);return;}
      openProfile(latest);
    }catch{if(stillHere(token,root))openProfile(getContact(id));}
  }
  function editName(c){
    const d=dialog('Изменить имя'),input=make('input'),error=make('small','contacts201-status');input.value=c.alias||'';input.maxLength=48;input.placeholder=c.displayName;input.setAttribute('aria-label','Имя контакта');input.autocomplete='off';
    const save=btn('Сохранить',async()=>{save.disabled=true;try{await mutate({action:'rename',id:c.id,alias:input.value});if(activeDialog===d)closeDialog();}catch{if(d.open){error.textContent='Не удалось сохранить имя';save.disabled=false;}}},'btn btn-primary');
    d.append(input,make('small','','Имя видно только вам в разделе «Контакты». Пустое поле возвращает имя профиля.'),save,error);
  }
  function confirmAction(c,kind){
    const block=kind==='block',d=dialog(block?'Заблокировать контакт?':'Удалить контакт?'),error=make('small','contacts201-status');
    d.append(make('p','contacts220-confirm-text',block?`${nameOf(c)} не сможет общаться с вами, пока вы не снимете блокировку.`:`${nameOf(c)} будет удалён из контактов. Переписка останется.`));
    const go=actionButton(block?'block':'trash',block?'Заблокировать':'Удалить',async()=>{go.disabled=true;try{await mutate({action:kind,id:c.id});if(block)window.dispatchEvent(new Event('fpchat:block-list-changed'));if(activeDialog===d)closeDialog();}catch{if(d.open){error.textContent='Не удалось выполнить действие';go.disabled=false;}}},{danger:true,action:kind+'-confirm'});
    d.append(go,btn('Отмена',closeDialog),error);
  }
  async function changeFavorite(c){closeDialog();try{await mutate({action:'favorite',id:c.id,favorite:!c.favorite});}catch{toast('Не удалось изменить избранное');}}
  function contactMenu(id,anchor,delay=0,openingTouchId=null){
    if(!scope())return;const c=getContact(id);if(!c)return;const enabled=!!c.username&&!c.blocked,d=dialog(nameOf(c),{menu:true,anchor,delay,openingTouchId});
    // Actions resolve the latest saved contact ID, not a detached row or old username.
    const invoke=fn=>()=>{const item=scope()&&getContact(id);if(item)fn(item);else closeDialog();};
    d.append(actionButton('chat','Написать',()=>void writeTo(id),{disabled:!enabled,action:'write'}),actionButton('person','Открыть профиль',invoke(openProfile),{disabled:c.blocked,action:'profile'}),actionButton('star',c.favorite?'Убрать из избранного':'В избранное',invoke(changeFavorite),{action:'favorite'}),actionButton('pen','Изменить имя',invoke(editName),{action:'rename'}),actionButton('block','Заблокировать',invoke(item=>confirmAction(item,'block')),{disabled:!enabled,action:'block'}),actionButton('trash','Удалить контакт',invoke(item=>confirmAction(item,'remove')),{danger:true,action:'remove'}));
    d._position220?.();
  }
  function sortMenu(anchor){
    const d=dialog('Сортировка',{menu:true,anchor});
    for(const [value,title,shape] of [['name','По имени','sort'],['activity','По активности','sort']]){
      const option=actionButton(sortMode()===value?'check':shape,title,()=>{try{localStorage.setItem(CONTACT_SORT,value);}catch{}closeDialog();draw();},{action:'sort-'+value});option.setAttribute('aria-pressed',String(sortMode()===value));d.append(option);
    }d._position220?.();
  }
  function addDialog(){
    const d=dialog('Добавить контакт'),form=make('form','contacts220-lookup'),input=make('input'),result=make('div','contacts220-result');input.type='search';input.placeholder='@username';input.setAttribute('aria-label','Username пользователя');input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;
    let timer,controller,seq=0;const marker=owner;
    const current=n=>d.open&&activeDialog===d&&n===seq&&scope()===marker;
    function searchUser(immediate=false){clearTimeout(timer);controller?.abort();const n=++seq,username=norm(input.value.trim()).replace(/^@/,'');result.replaceChildren();if(!username)return;
      if(!/^[a-z0-9_]{1,32}$/.test(username)){result.textContent='Введите полный @username.';return;}
      const run=async()=>{controller=new AbortController();result.textContent='Поиск…';try{const user=await window.FPUsernameSearch143.lookupUser(username,controller.signal);if(!current(n))return;result.replaceChildren();if(!user){result.textContent='Пользователь не найден';return;}
        const row=btn('',()=>{if(!current(n))return;closeDialog();window.FPUsernameSearch143.openProfile(user);},'contacts220-result-row');const avatar=make('span','contacts201-face');window.FPChatAvatars206.decorate(avatar,user.displayName,user.username);const copy=make('span','contacts201-copy');copy.append(make('strong','',user.displayName),make('small','','@'+user.username));row.append(avatar,copy);result.append(row);
      }catch(e){if(current(n)&&e.name!=='AbortError')result.textContent='Не удалось выполнить поиск. Повторите попытку.';}};
      if(immediate)void run();else timer=setTimeout(run,300);
    }
    input.oninput=()=>searchUser();form.onsubmit=e=>{e.preventDefault();searchUser(true);};const search=btn('Найти',null,'btn btn-primary');search.type='submit';form.append(input,search);d.append(form,result);d._cancel220=()=>{++seq;clearTimeout(timer);controller?.abort();};
  }
  function cancelHold(){if(!hold)return;const h=hold;hold=null;clearTimeout(h.timer);h.watch?.release();}
  function gestures(entry){
    const row=entry.row;let suppressUntil=0;
    // A new deliberate press must work immediately after the held gesture.
    row.addEventListener('pointerdown',()=>{suppressUntil=0;},{capture:true});
    row.addEventListener('click',e=>{if(performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}},{capture:true});
    row.addEventListener('contextmenu',e=>{e.preventDefault();if(performance.now()<suppressUntil||activeDialog?.open||hold?.entry===entry||e.pointerType==='touch')return;cancelHold();contactMenu(entry.contact.id,entry.options);});
    row.addEventListener('touchstart',e=>{
      suppressUntil=0;cancelHold();if(activeDialog?.open||e.touches.length!==1||e.target.closest('.contacts201-options'))return;
      const t=e.touches[0],edge=window.FPBrowserBoundary207?.edge||32;if(t.clientX<=edge||t.clientX>=innerWidth-edge)return;
      const h={entry,x:t.clientX,y:t.clientY,id:t.identifier};hold=h;
      h.watch=window.FPGesture135?.watchAction('contacts220-hold',e,cancelHold);if(window.FPGesture135&&!h.watch){cancelHold();return;}
      h.timer=setTimeout(()=>{if(hold!==h||!row.isConnected||activeDialog?.open||h.watch&&!h.watch.claim()){cancelHold();return;}suppressUntil=performance.now()+1100;cancelHold();contactMenu(entry.contact.id,entry.options,400,h.id);},500);
    },{passive:true});
    row.addEventListener('touchmove',e=>{if(hold?.entry!==entry)return;const t=Array.from(e.touches).find(t=>t.identifier===hold.id);if(!t||e.touches.length!==1||Math.hypot(t.clientX-hold.x,t.clientY-hold.y)>10)cancelHold();},{passive:true});
    for(const type of ['touchend','touchcancel'])row.addEventListener(type,()=>{if(hold?.entry===entry)cancelHold();},{passive:true});
  }
  function draw(){
    if(!screen?.isConnected)return;
    const list=screen.querySelector('.contacts201-list'),query=norm(screen.querySelector('input').value.trim()).replace(/^@/,''),mode=sortMode();
    const shown=contacts.filter(c=>[c.alias,c.displayName,c.username].some(v=>norm(v).includes(query))).sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite)||(mode==='activity'?byActivity(a,b):byName(a,b)));
    const wanted=new Set(shown.map(c=>c.id));for(const [id,entry] of rows)if(!wanted.has(id)){entry.row.remove();rows.delete(id);}
    list.querySelector('.contacts201-empty')?.remove();const ordered=[],groups=new Set();let previousGroup=null;
    for(const c of shown){
      const letter=letterOf(c);
      const group=c.favorite?'Избранное':mode==='name'?letter:shown.some(x=>x.favorite)?'Контакты':null;
      if(group&&group!==previousGroup){let h=headingRows.get(group);if(!h){h=make('h3','contacts220-group',group);headingRows.set(group,h);}ordered.push(h);groups.add(group);}previousGroup=group;
      let entry=rows.get(c.id);
      if(!entry){
        const row=make('div','contacts201-row'),open=make('button','contacts201-open');open.type='button';
        const face=make('button','contacts201-face');face.type='button';face.onclick=()=>openProfile(entry.contact);
        const copy=make('span','contacts201-copy'),nameLine=make('span','contacts220-name-line'),name=make('strong'),star=icon('star'),handle=make('small','contacts220-handle'),presence=make('small','contacts220-presence');star.classList.add('contacts220-star');nameLine.append(name,star);copy.append(nameLine,handle,presence);open.append(copy);
        const options=iconButton('more','Настройки контакта',()=>contactMenu(entry.contact.id,options),'contacts201-options');
        open.onclick=()=>{const item=entry.contact;if(item.username&&!item.blocked)void writeTo(item.id);else contactMenu(item.id,options);};
        row.append(face,open,options);row.dataset.contactId=c.id;entry={row,face,name,star,handle,presence,options,contact:null};rows.set(c.id,entry);gestures(entry);
      }
      const old=entry.contact;entry.contact=c;
      if(!old||old.username!==c.username||old.displayName!==c.displayName||old.blocked!==c.blocked||old.avatarUrl!==c.avatarUrl){if(!c.username)window.FPChatAvatars206.paint(entry.face,c.displayName,c.blocked?null:c.avatarUrl,c.id);else window.FPChatAvatars206.decorate(entry.face,c.displayName,c.blocked?null:c.username);}
      const name=nameOf(c),handle=c.username?'@'+c.username:c.blocked?'Профиль недоступен':'Без публичного логина',presence=online(c)?'В сети':c.presence?formatPresenceLabel(c.presence):'Статус недоступен';
      if(entry.name.textContent!==name)entry.name.textContent=name;if(entry.handle.textContent!==handle)entry.handle.textContent=handle;if(entry.presence.textContent!==presence)entry.presence.textContent=presence;
      entry.star.style.display=c.favorite?'':'none';entry.presence.classList.toggle('online',online(c));entry.face.disabled=!!c.blocked;entry.face.setAttribute('aria-label','Профиль '+name);entry.options.setAttribute('aria-label','Настройки контакта '+name);ordered.push(entry.row);
    }
    for(const [key,node] of headingRows)if(!groups.has(key)){node.remove();headingRows.delete(key);}
    let previous=null;for(const node of ordered){const next=previous?previous.nextElementSibling:list.firstElementChild;if(next!==node)list.insertBefore(node,next||null);previous=node;}
    if(!shown.length)list.append(make('p','contacts201-empty',query?'Ничего не найдено':'Пока нет контактов'));
  }
  function render(root){
    scope();closeDialog();cancelHold();actionSeq++;rows=new Map();headingRows=new Map();screen=make('section','contacts201-screen');
    const top=make('header','contacts201-top'),heading=make('div','contacts209-heading');
    const back=iconButton('back','Назад',()=>setView('chats'),'contacts209-back');back.id='backBtn';heading.append(back,make('h2','','Контакты'));top.append(heading);
    const tools=make('div','contacts220-tools'),sort=iconButton('sort','Сортировка контактов',()=>sortMenu(sort)),add=iconButton('add','Добавить контакт',addDialog);tools.append(sort,add);top.append(tools);
    const input=make('input');input.placeholder='Поиск контактов';input.setAttribute('aria-label','Поиск контактов');input.type='search';input.autocomplete='off';input.oninput=draw;input.onsearch=draw;
    const message=make('p','contacts201-status');message.setAttribute('role','status');screen.append(top,input,message,make('div','contacts201-list'));root.replaceChildren(screen);
    if(!signed()){sort.disabled=true;add.disabled=true;input.disabled=true;message.textContent='Войдите или создайте аккаунт, чтобы синхронизировать контакты.';screen.append(btn('Открыть настройки аккаунта',()=>setView('settings')));return;}
    draw();if(!loadedAt)message.textContent='Загрузка…';
    void refreshScreen();
  }
  async function refreshScreen(force=false){const root=screen,marker=scope();if(!root?.isConnected||!marker)return;
    try{await refresh(force);if(root===screen&&root.isConnected&&scope()===marker)status(navigator.onLine?'':'Нет соединения · последние данные');}
    catch{if(root===screen&&root.isConnected&&scope()===marker)status('Не удалось обновить контакты. Повторим при подключении.');}
  }
  function leave(){++actionSeq;closeDialog();cancelHold();}
  function ingest(payload){
    if(payload?.type!=='contacts:changed201')return false;
    invalidate();
    return true;
  }
  window.addEventListener('online',()=>void refreshScreen(true));
  window.addEventListener('offline',()=>{if(screen?.isConnected)status('Нет соединения · последние данные');});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelHold();else void refreshScreen(true);});
  window.addEventListener('fpchat:account-change',scope);
  window.addEventListener('fpchat:block-list-changed',invalidate);
  window.addEventListener('fpchat:room-open170',e=>{if(e.detail?.stage==='started')leave();});
  setInterval(()=>{if(screen?.isConnected&&!document.hidden&&!mutating)void refreshScreen();},15000);
  window.addEventListener('storage',e=>{if(e.key===A()?.MARK||e.key===null)scope();});
  window.FPContacts201=Object.freeze({render,leave,refresh,invalidate,profileButton,groupProfileButton,roomAction,ingest,toast});
})();
