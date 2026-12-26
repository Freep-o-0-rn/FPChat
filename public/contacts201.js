/* Build 201. The account-scoped phone book uses existing authenticated requests;
   the older room contact flags are imported on demand, not used as a second store. */
(()=>{
  'use strict';
  let contacts=[],loading=null,revision=0,screen=null,mutating=false,dirty=false;
  const A=()=>window.FPAccount200, signed=()=>!!A()?.read(A().MARK);
  const make=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
  const btn=(label,fn,cls='btn btn-secondary')=>{const n=make('button',cls,label);n.type='button';n.onclick=fn;return n;};
  function legacy(){
    try{return A().json(A().CONTACTS,[]).slice(0,500).map(roomId=>({roomId,deviceId:STORAGE.get(STORAGE.roomState(roomId))?.deviceId})).filter(x=>x.deviceId);}catch{return [];}
  }
  function status(message){if(screen?.isConnected)screen.querySelector('.contacts201-status').textContent=message;}
  function update(result,token){
    if(token!==revision||!signed())return;
    const next=Array.isArray(result.contacts)?result.contacts:[];
    const changed=JSON.stringify(next)!==JSON.stringify(contacts);contacts=next;
    if(changed&&screen?.isConnected)draw();
    window.dispatchEvent(new Event('fpchat:contacts201'));
  }
  async function refresh(){
    if(!signed()){contacts=[];return contacts;}
    if(loading)return loading;
    const token=revision;
    const promise=A().api('contacts201',{action:'list',legacy:legacy()}).then(r=>{update(r,token);return contacts;});
    loading=promise;
    try{return await promise;}finally{if(loading===promise)loading=null;}
  }
  async function mutate(body){
    if(!signed())throw Error('SESSION_REQUIRED');
    const token=++revision;loading=null;mutating=true;
    try{const result=await A().api('contacts201',body);update(result,token);return result.contacts;}
    finally{mutating=false;if(dirty){dirty=false;void refresh().catch(()=>{});}}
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
    await refresh();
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
  function roomAction(id){
    if(!signed())return null;
    const face=window.FPChatAvatars206?.roomFace(id),known=face?.username&&find(face.username);
    return [known?'Убрать из контактов':'Добавить собеседника в контакты',async()=>{
      try{
        await refresh();
        if(known)await mutate({action:'remove',id:known.id});
        else await addUser({room206:id});
        window.FPContacts201?.toast('Контакты обновлены');
      }catch{window.FPContacts201?.toast('Не удалось изменить контакты');}
    }];
  }
  function toast(text){
    const node=make('div','p-toast206',text);node.setAttribute('role','status');document.body.append(node);setTimeout(()=>node.remove(),2300);
  }
  function manage(c){
    const dialog=make('dialog','profile-dialog206'),h=make('header','',c.alias||c.displayName),input=make('input');
    input.value=c.alias;input.maxLength=48;input.placeholder='Имя только для вас';input.setAttribute('aria-label','Имя контакта');
    const error=make('small','contacts201-status');
    const save=btn('Сохранить имя',async()=>{
      save.disabled=true;try{await mutate({action:'rename',id:c.id,alias:input.value});dialog.close();}
      catch{error.textContent='Не удалось сохранить';save.disabled=false;}
    },'btn btn-primary');
    const remove=btn('Удалить контакт',async()=>{
      if(!confirm('Удалить контакт? Переписка останется.'))return;
      remove.disabled=true;try{await mutate({action:'remove',id:c.id});dialog.close();}
      catch{error.textContent='Не удалось удалить';remove.disabled=false;}
    });
    dialog.append(h,input,save,remove,btn('Закрыть',()=>dialog.close()),error);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
  }
  function draw(){
    if(!screen?.isConnected)return;
    const list=screen.querySelector('.contacts201-list'),query=norm(screen.querySelector('input').value.trim()).replace(/^@/,'');
    list.replaceChildren();
    const shown=contacts.filter(c=>[c.alias,c.displayName,c.username].some(v=>norm(v).includes(query)))
      .sort((a,b)=>(a.alias||a.displayName).localeCompare(b.alias||b.displayName,'ru'));
    for(const c of shown){
      const row=make('div','contacts201-row');
      const open=make('button','contacts201-open');open.type='button';
      const face=make('span','contacts201-face');window.FPChatAvatars206.decorate(face,c.displayName,c.username);
      const copy=make('span','contacts201-copy');
      copy.append(make('strong','',c.alias||c.displayName),make('small','',c.username?'@'+c.username:'Профиль недоступен'));
      if(c.presence)copy.append(make('small','',formatPresenceLabel(c.presence)));
      open.append(face,copy);open.onclick=()=>{if(c.username)window.FPUsernameSearch143?.openProfile({username:c.username,displayName:c.displayName,role:'user',isSelf:false});else manage(c);};
      const options=btn('⋯',()=>manage(c),'contacts201-options');options.setAttribute('aria-label','Настройки контакта '+(c.alias||c.displayName));
      row.append(open,options);list.append(row);
    }
    if(!shown.length)list.append(make('p','contacts201-empty',query?'Ничего не найдено':'Пока нет контактов'));
  }
  function render(root){
    screen=make('section','contacts201-screen');
    const top=make('header','contacts201-top');top.append(make('h2','','Контакты'));
    top.append(btn('Добавить',()=>{
      setView('chats');const search=document.getElementById('chatSearch');search.value='@';search.dispatchEvent(new Event('input',{bubbles:true}));search.focus();
    },'btn btn-primary'));
    const input=make('input');input.placeholder='Поиск контактов';input.setAttribute('aria-label','Поиск контактов');input.type='search';input.oninput=draw;
    const message=make('p','contacts201-status');message.setAttribute('role','status');
    screen.append(top,input,message,make('div','contacts201-list'));root.replaceChildren(screen);
    if(!signed()){
      top.lastElementChild.disabled=true;input.disabled=true;
      message.textContent='Войдите или создайте аккаунт, чтобы синхронизировать контакты.';
      screen.append(btn('Открыть настройки аккаунта',()=>setView('settings')));return;
    }
    draw();message.textContent='Загрузка…';
    void refresh().then(()=>status('')).catch(()=>status('Не удалось загрузить контакты. Откройте раздел повторно.'));
  }
  function ingest(payload){
    if(payload?.type!=='contacts:changed201')return false;
    if(mutating){dirty=true;return true;}
    void refresh().catch(()=>{});
    return true;
  }
  window.addEventListener('online',()=>{if(screen?.isConnected)void refresh().catch(()=>{});});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&screen?.isConnected)void refresh().catch(()=>{});});
  setInterval(()=>{if(screen?.isConnected&&!document.hidden&&!mutating)void refresh().catch(()=>{});},12000);
  window.FPContacts201=Object.freeze({render,refresh,profileButton,roomAction,ingest,toast});
})();
