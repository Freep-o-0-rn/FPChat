/* Build 214: encrypted forwarding drafts and a background batch of ordinary
 * ready sends. No room switch, new socket, or plaintext shared media reference. */
(()=>{
  'use strict';
  if(window.FPForward214)return;
  const TYPES=new Set(['text','media','checklist','location','live_location']);
  const KEY='fpchat:forward214';
  const paths={
    forward:'M4 17c1-6 5-9 11-9V4l7 7-7 7v-4c-5 0-8 1-11 3Z',
    reply:'M20 17c-1-6-5-9-11-9V4l-7 7 7 7v-4c5 0 8 1 11 3Z',
    copy:'M8 8h12v12H8zM16 8V4H4v12h4',
    edit:'m13 5 6 6M4 20l1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L9 19z',
    pin:'M9 3h6l-1 6 4 4v2H6v-2l4-4zM12 15v6',
    trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
    select:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12l3 3 7-7',
    download:'M12 3v12m-6-6 6 6 6-6M4 16v5h16v-5',
    close:'M6 6l12 12M18 6 6 18',
    back:'m15 5-7 7 7 7',
    link:'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',
    users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2c0-2-1-3-3-4M17 3a4 4 0 0 1 0 8',
    eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    eyeOff:'M3 3l18 18M10 5c7-1 12 7 12 7a19 19 0 0 1-4 4M6 6c-3 2-4 6-4 6s4 7 10 7c2 0 3 0 5-1',
    send:'M22 2 9 15M22 2l-7 20-6-7-7-6z'
  };
  const svg=name=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
  const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=null)n.textContent=value;return n;};
  const button=(label,icon,fn,cls='')=>{const b=el('button','fp-fwd214-btn '+cls);b.type='button';if(icon)b.innerHTML=svg(icon);b.append(el('span','',label));b.onclick=fn;return b;};
  const compact=(label,icon,fn,cls='')=>{const b=button(label,icon,fn,'fp-fwd214-icon '+cls);b.setAttribute('aria-label',label);return b;};
  const uuid=()=>crypto.randomUUID();
  let draft=null,scope='',overlay=null,release=null,seq=0,loading=null,pendingWrite=Promise.resolve(),running=false,controller=null;
  const identity=()=>String(localStorage.getItem('fpchat:device-id')||'')+'|'+String(localStorage.getItem('fpchat:account200')||'');
  const groupId=id=>typeof id==='string'&&id.startsWith('group230:')?id.slice(9):null;
  const groups=()=>window.FPGroups230?.forwardTargets?.()||[];
  const currentChat=()=>window.FPGroups230?.activeId()?'group230:'+window.FPGroups230.activeId():state.roomId;
  const K=()=>window.FPGroupCrypto230;
  const room=id=>STORAGE.get(STORAGE.roomState(id));
  const name=id=>groupId(id)?groups().find(g=>g.roomId===id)?.title||'Группа':state.roomNames[id]||'Комната '+String(id).slice(0,8);
  const device=id=>{const d=room(id)?.deviceId;if(!d)throw Error('Нет доступа к чату');return d;};
  const key=async id=>{const k=await getRoomKey(id);if(!k)throw Error('Ключ чата недоступен');return k;};
  const locked=()=>window.FPAccount200?.shouldLock204?.()===true;
  function active(d){return draft===d&&scope===identity()&&!locked();}
  function assertActive(d){if(!active(d)||controller?.signal.aborted)throw new DOMException('Forward cancelled','AbortError');}
  function notify(message){const n=el('div','fp-fwd214-toast',message);n.setAttribute('role','status');document.body.append(n);setTimeout(()=>n.remove(),3500);}
  function persist(){
    const d=draft,v=++seq,owner=scope;
    if(!d){localStorage.removeItem(KEY);return Promise.resolve();}
    const snapshot=JSON.stringify(d);
    pendingWrite=pendingWrite.catch(()=>{}).then(async()=>{
      if(v!==seq||owner!==identity())return;
      const enc=groupId(d.source)?{sealed:await K().sealDraft('forward/'+d.source,snapshot)}:await encryptText(snapshot,await key(d.source));
      if(v===seq&&owner===identity())localStorage.setItem(KEY,JSON.stringify({owner,room:d.source,...enc}));
    });
    return pendingWrite;
  }
  async function restore(){
    const owner=identity();
    if(scope===owner&&draft)return draft;
    if(loading)return loading;
    scope=owner;
    loading=Promise.resolve().then(async()=>{
      try{
        const raw=JSON.parse(localStorage.getItem(KEY)||'null');
        if(raw?.owner!==owner||locked())return null;
        const data=JSON.parse(groupId(raw.room)?await K().openDraft('forward/'+raw.room,raw.sealed):await decryptText(raw.iv,raw.ciphertext,await key(raw.room)));
        if(data.source!==raw.room)return null;
        if(owner!==identity()||scope!==owner||draft||!Array.isArray(data.ids)||!Array.isArray(data.targets))return null;
        draft=data;if(draft.status==='sending')draft.status='paused';
        updateDock();mount();return draft;
      }catch{return null;}
      finally{loading=null;}
    });return loading;
  }
  async function request(url,body,signal){
    const r=await fetch(url,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),signal});
    const data=await r.json().catch(()=>null);
    if(!r.ok||!data?.ok)throw Object.assign(Error(data?.code||data?.error||'HTTP_'+r.status),{status:r.status});
    return data;
  }
  const url=(id,suffix)=>'/api/rooms/'+encodeURIComponent(id)+suffix;
  async function source(id,messageId,signal){
    if(groupId(id)){
      const group=groupId(id),c=K().context();
      const {message:m,username}=await K().call('thread/message',{id:group,messageId,forwardPreview:true},c,signal);
      if(!m.canForward)throw Error('FORWARD_FORBIDDEN');
      await K().fetchKeys(group,[m.epoch],c);
      const plain=await K().openMessage(group,m,c);
      const media=m.attachments.map(f=>{
        const meta=plain.files?.find(x=>x.id===f.id);if(!meta)throw Error('MEDIA_UNAVAILABLE');
        const kind=f.kind==='files'?'file':f.kind==='voice'?'audio':meta.type.startsWith('video/')?'video':'image';
        return {group_kind:f.kind,media_kind:kind,mime_type:meta.type,name:meta.name,
          duration_seconds:meta.duration,waveform:meta.waveform,width:meta.width,height:meta.height,size_bytes:meta.size,
          async resolve(){
            const sealed=await K().downloadAttachment(group,f,c,signal);
            await K().fetchKeys(group,[m.epoch],c);
            return new Blob([await K().openFile(group,m,meta.token,sealed,c)],{type:meta.type});
          }};
      });
      let text=plain.text||'';
      if(m.kind==='gif_sticker'&&media.some(i=>i.media_kind==='video')&&!FPMessagePreview225.parse(text))
        text=FPMessagePreview225.encodeAnimations228(text,media.map((_,i)=>i));
      return {canForward215:true,username,message:{...m,type:m.structured?.type|| (media.length?'media':'text'),media,text,forwardMeta:plain.forwardMeta,sender_name:m.forwarded??m.author?.name}};
    }
    return request(url(id,'/forward214/'+messageId+'?deviceId='+encodeURIComponent(device(id))),null,signal);}
  async function eligible(roomId,ids,signal){
    if(!ids.length||ids.length>100)return false;
    try{
      if(groupId(roomId)){
        const data=await K().call('thread/forward-allowed',{id:groupId(roomId),ids},K().context(),signal);
        return ids.every(id=>data.allowed.includes(Number(id)));
      }
      const data=await request(url(roomId,'/forward215/allowed?'+new URLSearchParams({deviceId:device(roomId),ids:ids.join(',')})),null,signal);
      return ids.every(id=>data.allowed.includes(Number(id)));
    }catch{return false;}
  }
  async function forwardableSource(roomId,messageId,signal){
    const data=await source(roomId,messageId,signal);
    if(data.canForward215!==true)throw Error('FORWARD_FORBIDDEN');
    return data;
  }
  const sourceRef=(d,j)=>groupId(d.source)?{groupId:groupId(d.source),messageId:j.sourceId,principal:K().context().a.principal}:({roomId:d.source,messageId:j.sourceId,deviceId:device(d.source)});

  // A legacy room may have its own participant ID. Prove only the exact
  // room(s) for this forward; never rewrite IDs, link accounts or store proofs
  // in the encrypted pending job. Same-ID transports retain their old path.
  async function authority231(d,j,signal){
    const principal=String(localStorage.getItem('fpchat:device-id')||'');
    const pairs=[d.source,j.target].filter(id=>!groupId(id)).map(roomId=>({roomId,deviceId:device(roomId)}));
    const distinct=new Set([...pairs.map(p=>p.deviceId),...([d.source,j.target].some(groupId)?[principal]:[])]);
    if(distinct.size<=1&&(!localStorage.getItem('fpchat:account200')||pairs.every(p=>p.deviceId===principal)||pairs.length===2&&pairs[0].roomId===pairs[1].roomId))return undefined;
    const {rooms,principal:scope}=await request('/api/forward231/authority',{principal,rooms:pairs.filter((p,i)=>pairs.findIndex(x=>x.roomId===p.roomId&&x.deviceId===p.deviceId)===i)},signal);
    assertActive(d);const proofs=[];
    for(const entry of rooms){
      if(entry.verified===true)continue;
      const info=room(entry.roomId);
      if(info?.deviceId!==entry.deviceId||!info.recoveryCode||typeof entry.salt!=='string')throw Error('FORWARD_ROOM_PROOF_REQUIRED');
      const enc=new TextEncoder(),digest=await crypto.subtle.digest('SHA-256',enc.encode(info.recoveryCode+':'+entry.salt));
      const verifier=btoa(String.fromCharCode(...new Uint8Array(digest)));
      const key=await crypto.subtle.importKey('raw',enc.encode(verifier),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      const mac=await crypto.subtle.sign('HMAC',key,enc.encode(JSON.stringify(['FPChat/forward231',scope,entry.roomId,entry.deviceId])));
      proofs.push({roomId:entry.roomId,deviceId:entry.deviceId,proof:Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,'0')).join('')});
    }
    assertActive(d);return {principal,proofs};
  }

  function close(){
    if(!overlay)return false;
    overlay.remove();overlay=null;release?.();release=null;return true;
  }
  function panel(title){
    close();overlay=el('div','fp-forward214-overlay');overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',title);
    const p=el('section','fp-fwd214-panel');const h=el('header','fp-fwd214-head');h.append(el('h2','',title),compact('Закрыть','close',close));p.append(h);overlay.append(p);overlay.onclick=e=>{if(e.target===overlay)close();};
    document.body.append(overlay);release=window.FPLayer173?.claim('modal','forward214');return p;
  }
  function canForward(roomId,id,node){
    if(!roomId||!Number.isSafeInteger(Number(id))||Number(id)<=0)return false;
    if(groupId(roomId)){const row=window.FPMessageStore172?.groupGet(roomId,id);return row?!row.deleted&&row.canForward!==false:!node?.dataset?.deleted230;}
    return TYPES.has(node?.dataset?.messageType||window.FPMessageStore172?.get?.(roomId,id)?.raw?.type||'text');
  }
  async function pick(sourceRoom,ids){
    if(locked())return;
    const origin=identity(),roomAtStart=currentChat(),viewAtStart=state.view;
    const stillHere=()=>identity()===origin&&currentChat()===roomAtStart&&state.view===viewAtStart&&!locked();
    const idsForCheck=[...new Set(ids.map(Number))].filter(id=>Number.isSafeInteger(id)&&id>0);
    const allowed=await eligible(sourceRoom,idsForCheck);if(!stillHere())return;
    if(!allowed){notify('Некоторые сообщения нельзя пересылать.');return;}
    await restore();if(!stillHere())return;
    if(draft){if(draft.status!=='draft'){updateDock();notify('Сначала завершите текущую пересылку.');return;}const p=panel('Новая пересылка');p.append(el('p','','Заменить текущий черновик пересылки?'),button('Заменить','forward',async()=>{await cancel(false);void pick(sourceRoom,ids);},'primary'),button('Оставить черновик','back',close));return;}
    const unique=[...new Set(ids.map(Number))].filter(id=>Number.isSafeInteger(id)&&id>0).sort((a,b)=>a-b);
    if(!unique.length)return;
    if(unique.length>100){notify('Можно переслать до 100 сообщений за раз.');return;}
    if(!stillHere()||draft)return;
    scope=identity();draft={source:String(sourceRoom),ids:unique,targets:[],hidden:false,comment:'',status:'draft',jobs:[],preview:[]};
    const d=draft;
    picker();void persist();updateDock();
    // Preview data is optional; actual access and contents are checked again at send.
    try{
      const k=groupId(d.source)?null:await key(d.source);
      for(const id of unique.slice(0,3)){
        const row=await source(d.source,id);
        if(!active(d))return;
        const m=row.message;
        const t=m.text??await decryptText(m.iv,m.ciphertext,k);
        const meta=await originDescriptor(d.source,row,k,false);
        if(!active(d))return;
        d.preview.push({id,author:meta.hidden?'':meta.author||m.sender_name||'',text:String(window.FPMessagePreview225.summary(t)||'').slice(0,240)||({media:'Медиа',checklist:'Список',location:'Геопозиция',live_location:'Геопозиция'}[m.type]||'Сообщение')});
      }
      await persist();mount();
    }catch{if(active(d))notify('Некоторые сообщения недоступны.');}
  }
  function picker(){
    if(draft?.status!=='draft')return;
    const d=draft,chosen=new Set(d.targets),p=panel('Переслать в…'),search=el('input','fp-fwd214-search');search.type='search';search.placeholder='Поиск чатов';search.setAttribute('aria-label','Поиск чатов');
    const list=el('div','fp-fwd214-list'),go=button('Продолжить','forward',async()=>{
      if(!active(d)||!chosen.size)return;
      const previous=d.targets[0];d.targets=[...chosen];d.suspended=false;await persist();if(!active(d))return;close();
      if(previous&&previous!==d.targets[0])unmount();
      if(d.targets.length===1){const target=d.targets[0];if(currentChat()!==target){
        if(groupId(target))await FPGroups230.open(groupId(target));else await openChat(target);
      }if(active(d))mount();}
      else settings();
      updateDock();
    },'primary');
    const draw=()=>{
      list.replaceChildren();
      const q=search.value.trim().toLowerCase();
      for(const c of [...state.chats,...groups()]){
        if((!groupId(c.roomId)&&!room(c.roomId)?.deviceId)||c.roomStatus==='closed'||c.status==='closed'||(c.expires206&&c.expires206<=Date.now()))continue;
        const title=name(c.roomId);if(q&&!title.toLowerCase().includes(q))continue;
        const b=el('button','fp-fwd214-row');b.type='button';b.setAttribute('aria-label',title);b.setAttribute('aria-pressed',String(chosen.has(c.roomId)));
        const avatar=el('span','fp-fwd214-avatar',title.slice(0,2).toUpperCase());
        if(groupId(c.roomId)){if(c.avatar){const img=el('img');img.src='data:image/jpeg;base64,'+c.avatar;img.alt='';avatar.replaceChildren(img);}}
        else try{window.FPChatAvatars206?.mountRoom(avatar,c.roomId,title,c.mode206?.startsWith('private'));}catch{}
        const check=el('span','fp-fwd214-check');check.innerHTML=svg('select');
        b.append(avatar,el('span','fp-fwd214-name',title),check);
        b.onclick=()=>{chosen.has(c.roomId)?chosen.delete(c.roomId):chosen.add(c.roomId);draw();};list.append(b);
      }
      if(!list.children.length)list.append(el('p','fp-fwd214-empty','Нет подходящих чатов'));
      go.disabled=!chosen.size;go.querySelector('span').textContent=chosen.size?'Продолжить · '+chosen.size:'Продолжить';
    };
    search.oninput=draw;p.append(search,list,go,button('Отменить пересылку','trash',()=>void cancel(true),'danger'));draw();
  }
  function settings(){
    const d=draft;if(d?.status!=='draft')return;
    const p=panel('Настройки пересылки');
    const preview=el('div','fp-fwd214-preview');
    function draw(){
      preview.replaceChildren();
      for(const item of d.preview){
        const bubble=el('div','fp-fwd214-sample');bubble.append(el('small','',d.hidden||!item.author?'Пересланное сообщение':'Переслано от '+item.author),el('div','',window.FPMessagePreview225.summary(item.text)));preview.append(bubble);
      }
      if(d.ids.length>d.preview.length)preview.append(el('small','','Сообщений: '+d.ids.length));
    }
    draw();
    const hide=button(d.hidden?'Показать имя отправителя':'Скрыть имя отправителя',d.hidden?'eye':'eyeOff',()=>{
      d.hidden=!d.hidden;void persist();hide.innerHTML=svg(d.hidden?'eye':'eyeOff');hide.append(el('span','',d.hidden?'Показать имя отправителя':'Скрыть имя отправителя'));draw();mount();
    });
    p.append(preview,hide,button('Изменить получателя','users',picker));
    if(d.targets.length!==1||currentChat()!==d.targets[0]){
      const input=el('textarea','fp-fwd214-search');input.placeholder='Добавить комментарий…';input.value=d.comment;input.oninput=()=>{d.comment=input.value;void persist();};p.append(input);
      p.append(button('Переслать · '+d.targets.length,'send',()=>void start(),'primary'));
    }else p.append(button('Применить изменения','select',()=>{d.suspended=false;void persist();close();mount();},'primary'));
    p.append(button('Отменить пересылку','trash',()=>void cancel(true),'danger'));
  }
  let bound=null;
  function hasDraft(roomId){return Boolean(draft?.status==='draft'&&!draft.suspended&&draft.targets.length===1&&draft.targets[0]===roomId&&scope===identity());}
  function unmount(){
    if(!bound)return;const {form,input,id,bar,attach,attachWasDisabled,prior}=bound;bound=null;bar.remove();form.removeAttribute('data-forward214');if(attach)attach.disabled=attachWasDisabled;
    if(input.isConnected&&groupId(id)){input.value=prior;autoResizeMessageInput(input);window.FPVoice?.syncComposer(form);return;}
    if(input.isConnected){input.value=ensureDraftState(id).text||'';autoResizeMessageInput(input);updateReplyComposerBar();window.FPComposer177?.syncUI(form);}
  }
  function mount(){
    if(typeof state==='undefined'||locked())return;
    const id=currentChat(),form=document.getElementById(groupId(id)?'groupSendForm230':'sendForm'),input=form?.querySelector('#msgInput,#groupMsgInput230');
    if(!form||!hasDraft(id)||form.closest('.fp-editing-message')){unmount();updateDock();return;}
    if(bound?.form!==form){
      unmount();const bar=el('div','fp-fwd214-bar');form.parentNode.insertBefore(bar,form);const attach=form.querySelector('.composer-attach');bound={form,input,id,prior:input.value,bar,attach,attachWasDisabled:attach?.disabled||false};if(attach)attach.disabled=true;
      form.dataset.forward214='1';input.value=draft.comment;autoResizeMessageInput(input);
    }
    const bar=bound.bar;bar.replaceChildren();
    const details=button('Переслать '+draft.ids.length+' сообщ.','forward',settings,'fp-fwd214-details');
    details.append(el('small','',draft.hidden?'Имя отправителя скрыто':(draft.preview[0]?.author||'Пересланные сообщения')+(draft.preview[0]?.text?' · '+window.FPMessagePreview225.summary(draft.preview[0].text):'')));
    bar.append(details,compact('Настройки или отмена','close',()=>{
      const p=panel('Пересылка');p.append(button('Настройки пересылки','forward',settings),button('Отменить пересылку','trash',()=>void cancel(true),'danger'));
    }));
    document.getElementById('replyComposerBar')?.classList.add('hidden');
    if(groupId(id))window.FPVoice?.syncComposer(form);else window.FPComposer177?.syncUI(form);updateDock();
  }
  function suspend(roomId){if(!hasDraft(roomId))return false;draft.suspended=true;unmount();void persist();updateDock();return true;}
  function captureInput(id,input){if(!hasDraft(id)||bound?.input!==input)return false;draft.comment=input.value;void persist();return true;}
  function restoreInput(input){if(bound?.input!==input||!hasDraft(bound.id))return false;input.value=draft.comment;return true;}
  async function cancel(keep){
    const d=draft;if(!d||d.status!=='draft')return;
    if(keep&&d.comment.trim()&&d.targets.length===1&&groupId(d.targets[0])){
      if(!bound?.form?.isConnected){notify('Откройте группу для сохранения комментария.');return;}
      bound.prior=FPGroups230.forwardDraft(groupId(bound.id),d.comment,bound.prior);
    }else if(keep&&d.comment.trim()&&d.targets.length===1){
      const id=d.targets[0],normal=ensureDraftState(id);
      if(!normal.loaded){
        try{
          const response=await request(url(id,'/draft?deviceId='+encodeURIComponent(device(id))));
          if(!active(d))return;
          if(!normal.text&&response.draft?.iv)normal.text=await decryptText(response.draft.iv,response.draft.ciphertext,await key(id));
          // A remote reply must not be silently discarded. Load the actual chat
          // before merging rather than replacing a draft whose reply isn't cached.
          if(response.draft?.reply_to_message_id&&!normal.replyTo){notify('Откройте чат получателя, чтобы сохранить комментарий в черновик.');return;}
        }catch{notify('Не удалось загрузить обычный черновик. Повторите позже.');return;}
      }
      normal.text=[normal.text,d.comment].filter(Boolean).join('\n');void saveDraftNow(id);
    }
    draft=null;close();unmount();await persist();updateDock();
  }
  function updateDock(){
    let dock=document.getElementById('fp-fwd214-dock');
    if(!draft||locked()||scope!==identity()||(draft.status==='draft'&&bound?.form?.isConnected)){
      dock?.remove();return;
    }
    if(!dock){dock=el('div','fp-fwd214-dock');dock.id='fp-fwd214-dock';document.body.append(dock);}
    dock.replaceChildren();
    const d=draft,done=d.jobs.filter(j=>j.done).length;
    const label=d.status==='draft'?'Черновик пересылки':d.status==='sending'?'Пересылка '+done+' / '+d.jobs.length:'Пересылка приостановлена · '+done+' / '+d.jobs.length;
    const b=button(label,'forward',()=>{if(d.status==='draft'){d.targets.length?settings():picker();}else if(d.status!=='sending')batchStatus();});
    if(d.status==='sending')b.disabled=true;dock.append(b);
  }
  function batchStatus(){
    const d=draft;if(!d||d.status==='draft')return;
    const p=panel('Пересылка');
    for(const id of d.targets){
      const jobs=d.jobs.filter(j=>j.target===id),done=jobs.filter(j=>j.done).length;
      p.append(el('div','fp-fwd214-job',name(id)+' · '+done+'/'+jobs.length+(jobs.find(j=>j.error)?' · '+humanError(jobs.find(j=>j.error).error):'')));
    }
    p.append(button('Повторить оставшиеся','forward',()=>{close();void run(d);},'primary'),button('Удалить незавершённую пересылку','trash',async()=>{
      const confirmPanel=panel('Отменить незавершённую пересылку?');
      confirmPanel.append(el('p','','Уже отправленные сообщения останутся в чатах.'),button('Вернуться','back',batchStatus),button('Удалить оставшиеся','trash',async()=>{
      for(const j of d.jobs.filter(j=>!j.done&&j.uploadIds?.length)){
        try{await fetch(url(j.target,'/media/pending'),{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:device(j.target),uploadIds:j.uploadIds})});}catch{}
      }
      for(const j of d.jobs.filter(j=>!j.done&&j.groupPayload)){
        for(const attachmentId of j.groupPayload.attachments)try{await K().call('attachment/cancel',{id:groupId(j.target),attachmentId});}catch{}
      }
      if(draft===d){draft=null;close();await persist();updateDock();}
      },'danger'));
    },'danger'));
  }
  function humanError(s){
    if(/FORWARD_FORBIDDEN/.test(s))return 'Автор запретил пересылку';
    if(/FORWARD_ROOM_PROOF_REQUIRED/.test(s))return 'Не удалось подтвердить доступ к старому чату. Нужен сохранённый код восстановления';
    if(/ACTOR_MISMATCH/.test(s))return 'Нет подтверждённого доступа к одному из чатов';
    if(/GROUP_ATTACHMENT_LIMIT/.test(s))return 'Превышен допустимый размер или количество вложений';
    if(/FORWARD_TYPE/.test(s))return 'Тип или состав пересылаемого сообщения изменился';
    if(/GROUP_SLOW_MODE/.test(s))return 'Подождите, в группе включён медленный режим';
    if(/GROUP_KEY|GROUP_EPOCH/.test(s))return 'Ключ группы обновляется. Повторите позже';
    if(/MEDIA_UNAVAILABLE|Media 404/.test(s))return 'Вложение недоступно';
    if(/MESSAGE_UNAVAILABLE|MESSAGE_NOT_FOUND|404/.test(s))return 'Сообщение недоступно';
    if(/ROOM_CLOSED/.test(s))return 'Чат закрыт';
    if(/ACCESS|BLOCK|403|GROUP_FORBIDDEN|GROUP_MEMBER_REQUIRED/.test(s))return 'Нет доступа';
    if(/SESSION_REQUIRED|401/.test(s))return 'Войдите в аккаунт повторно';
    if(/429|LIMIT/.test(s))return 'Слишком много запросов. Повторите позже';
    if(/NETWORK|fetch|network|HTTP_5|Load failed/i.test(s))return 'Проверьте подключение и повторите';
    return 'Не удалось отправить';
  }
  // Resolve uncertain HTTP delivery against the original sender and client ID.
  // Never create a second message or a fresh upload after a lost acknowledgement.
  async function saved(j,signal){
    const receipt=await request(url(j.target,'/forward214/receipt/'+encodeURIComponent(j.id)+'?deviceId='+encodeURIComponent(device(j.target))),null,signal);
    return receipt.saved===true;
  }
  async function deliver(d,j,signal){
    const send=async()=>{const authority=j.sourceId!=null?await authority231(d,j,signal):undefined;assertActive(d);return window.FPSendManager177.dispatch(()=>request(url(j.target,j.ready.path),{...j.ready.body,forwardAuthority231:authority},signal));};
    try{await send();}
    catch(error){
      assertActive(d);
      if(error.status&&error.status<500&&error.message!=='MEDIA_UNAVAILABLE'&&error.status!==200)throw error;
      if(await saved(j,signal))return;
      assertActive(d);
      if(error.message==='MEDIA_UNAVAILABLE'&&j.ready.body.messageType==='media'){
        // Pending files can expire while an offline draft waits for a retry.
        // Re-check the source, then restore only missing uploads with their original IDs.
        j.ready=null;j.mediaIds=[];await persist();
        j.ready=await prepare(d,j,signal);await persist();
      }else if(j.sourceId!=null)await forwardableSource(d.source,j.sourceId,signal);
      assertActive(d);await send();
    }
  }
  async function start(){
    const d=draft;if(d?.status!=='draft'||!d.targets.length||!active(d))return;
    d.status='sending';
    for(const target of d.targets){
      if(d.comment.trim())d.jobs.push({target,sourceId:null,id:uuid(),done:false});
      for(const sourceId of d.ids)d.jobs.push({target,sourceId,id:uuid(),done:false});
    }
    try{await persist();}catch{d.status='draft';d.jobs=[];notify('Не удалось сохранить черновик.');return;}
    close();unmount();void run(d);
  }
  function submit(form){if(form.dataset.forward214!=='1')return false;if(hasDraft(currentChat()))void start();return true;}
  async function wrapBlob(blob,k){
    const iv=crypto.getRandomValues(new Uint8Array(12)),encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,await blob.arrayBuffer());
    return new Blob([iv,encrypted],{type:'application/octet-stream'});
  }
  async function uploadMedia(d,j,m,sourceKey,targetKey,signal){
    const items=m.media||[];if(!items.length||items.length>10)throw Error('MEDIA_UNAVAILABLE');
    j.uploadIds ||= items.map(()=>uuid().replaceAll('-',''));j.mediaIds ||= [];
    await persist();
    for(let i=0;i<items.length;i++){
      if(j.mediaIds[i])continue;
      assertActive(d);
      const item=items[i],kind=item.media_kind;
      if(!['image','video','file','audio'].includes(kind))throw Error('MEDIA_UNAVAILABLE');
      const base='/api/media/'+encodeURIComponent(item.public_id),query=item.resolve?'':'?deviceId='+encodeURIComponent(device(d.source));
      const plain=item.resolve?await item.resolve():await readEncryptedMedia174(base+'/blob'+query,item.mime_type,sourceKey,{signal});
      const encrypted=await wrapBlob(plain,targetKey);
      const fd=new FormData(),fields={deviceId:device(j.target),uploadId:j.uploadIds[i],mimeType:kind==='file'?'application/octet-stream':item.mime_type,mediaKind:kind,sizeBytes:plain.size,encryptedSizeBytes:encrypted.size,durationSeconds:item.duration_seconds||0,fileOrder:i};
      fd.append('encryptedFile',encrypted,'file.bin');
      if(kind==='audio'&&item.resolve){
        const meta=await encryptText(JSON.stringify({version:1,waveform:item.waveform||[]}),targetKey);
        fields.metaIv=meta.iv;fields.metaCiphertext=meta.ciphertext;
      }else if(kind==='audio'){
        const data=await request(base+'/voice-meta'+query,null,signal);
        if(data.meta){const meta=await encryptText(await decryptText(data.meta.iv,data.meta.ciphertext,sourceKey),targetKey);fields.metaCiphertext=meta.ciphertext;fields.metaIv=meta.iv;}
      }else{
        const original=item.name||(item.original_name_iv&&item.original_name_ciphertext?await decryptText(item.original_name_iv,item.original_name_ciphertext,sourceKey):'media');
        const encName=await encryptText(original,targetKey);
        Object.assign(fields,{originalNameCiphertext:encName.ciphertext,originalNameIv:encName.iv,width:item.width||0,height:item.height||0});
        if(kind!=='file'){
          let thumb=null;
          if(item.has_thumbnail214){
            try{thumb=await readEncryptedMedia174(base+'/thumb'+query,'image/webp',sourceKey,{signal});}
            catch(e){
              // A missing or damaged preview is not the original attachment.
              // Keep transport/access errors visible and never bypass a 403.
              if(signal.aborted||!(e.message==='Media 404'||e.name==='OperationError'||e.name==='DataError'))throw e;
            }
          }
          if(!thumb?.size){
            assertActive(d);
            try{const preview=await (kind==='image'?createImageThumbBlob(plain):createVideoThumbBlob(plain));thumb=preview.thumbnailBlob;}
            catch{ /* Some old formats cannot produce a local thumbnail. */ }
          }
          assertActive(d);
          if(thumb?.size){
            const encThumb=await wrapBlob(thumb,targetKey);fields.thumbSizeBytes=thumb.size;fields.thumbEncryptedSizeBytes=encThumb.size;fd.append('encryptedThumbnail',encThumb,'thumb.bin');
          }
        }
      }
      for(const [k,v] of Object.entries(fields))fd.append(k,String(v));
      assertActive(d);
      let uploaded;
      if(kind==='audio'){
        const xhr=await FPNetwork171.upload({url:url(j.target,'/voice/upload'),body:fd,signal});const data=JSON.parse(xhr.responseText);
        if(xhr.status<200||xhr.status>=300||!data.ok)throw Error(data.error||'VOICE_UPLOAD_FAILED');uploaded=data.media;
      }else uploaded=await uploadEncryptedMediaXhr(j.target,device(j.target),fd,()=>{},{signal});
      assertActive(d);j.mediaIds[i]=Number(uploaded.id);await persist();
    }
    return j.mediaIds;
  }
  // The same decrypted snapshot/descriptor is used for both destination
  // transports. Live location never transfers the original broadcasting session.
  async function originDescriptor(sourceId,data,sourceKey,hidden){
    const m=data.message;let prior=m.forwardMeta||null;
    if(m.forward_iv214||m.forward_ciphertext214)prior=JSON.parse(await decryptText(m.forward_iv214,m.forward_ciphertext214,sourceKey));
    if(prior&&prior.v!==1)throw Error('FORWARD_METADATA_INVALID');
    if(hidden||prior?.hidden||(!prior&&m.forwarded===''))return {v:1,hidden:true};
    const original=prior?prior.source||null:m.forwarded!=null?null:groupId(sourceId)?{groupId:groupId(sourceId),messageId:m.id}:{roomId:sourceId,messageId:m.id};
    return {v:1,author:String(prior?.author||m.sender_name||'Участник').slice(0,100),username:prior?prior.username||null:data.username||null,source:original};
  }
  async function sourceSnapshot(d,j,signal){
    const data=await forwardableSource(d.source,j.sourceId,signal),m=data.message,sourceKey=groupId(d.source)?null:await key(d.source);
    if(!TYPES.has(m.type))throw Error('MESSAGE_UNAVAILABLE');
    const descriptor=await originDescriptor(d.source,data,sourceKey,d.hidden),text=m.text??await decryptText(m.iv,m.ciphertext,sourceKey);
    let structured=null;
    if(m.type==='checklist'||m.type==='location'||m.type==='live_location'){
      const kind=m.type==='checklist'?'checklist':'location',group=groupId(d.source),c=group?K().context():null;
      const record=group?await K().call(kind+'/get',{id:group,messageId:m.id},c,signal):await request(url(d.source,'/messages/'+m.id+'/'+kind+'?deviceId='+encodeURIComponent(device(d.source))),null,signal);
      const open=field=>group?K().openField(group,kind,field,c):decryptText(field.iv,field.ciphertext,sourceKey);
      if(kind==='checklist'){const list=record.checklist;structured={kind,mode:list.mode,items:await Promise.all(list.items.map(async item=>({id:uuid(),checked:item.checked===true,text:await open(item)})))};}
      else {const point=await open(record.location.point);structured={kind,point:group?point:JSON.parse(point)};}
    }
    assertActive(d);return {m,sourceKey,descriptor,text,structured};
  }
  async function prepare(d,j,signal){
    const targetKey=await key(j.target),actor=device(j.target);
    if(j.sourceId==null){for(const id of d.ids)await forwardableSource(d.source,id,signal);return {path:'/forward214/send',body:{deviceId:actor,clientMessageId:j.id,messageType:'text',...await encryptText(d.comment,targetKey)}};}
    const {m,sourceKey,descriptor,text,structured}=await sourceSnapshot(d,j,signal);
    const forward=await encryptText(JSON.stringify(descriptor),targetKey);
    const body={deviceId:actor,clientMessageId:j.id,forward,forwardSource215:sourceRef(d,j)},enc=await encryptText(text,targetKey);
    if(structured?.kind==='checklist'){
      const items=await Promise.all(structured.items.map(async item=>({id:item.id,checked:item.checked,...await encryptText(item.text,targetKey)})));
      return {path:'/checklists',body:{...body,title:enc,mode:structured.mode,items}};
    }
    if(structured?.kind==='location'){
      return {path:'/locations',body:{...body,type:'location',title:enc,point:await encryptText(JSON.stringify(structured.point),targetKey)}};
    }
    if(m.type==='media'){
      const mediaIds=await uploadMedia(d,j,m,sourceKey,targetKey,signal);
      await forwardableSource(d.source,j.sourceId,signal);
      return {path:'/forward214/send',body:{...body,messageType:'media',...enc,mediaIds}};
    }
    return {path:'/forward214/send',body:{...body,messageType:'text',...enc}};
  }
  async function toGroup(d,j,signal){
    const guard=()=>assertActive(d);
    const send=async content=>{const authority=j.sourceId!=null?await authority231(d,j,signal):undefined;guard();return window.FPSendManager177.dispatch(()=>FPGroups230.forwardTo(groupId(j.target),j,{...content,authority},signal,guard,persist));};
    if(j.groupPayload)return send({kind:j.groupPayload.kind,forward:j.groupPayload.forward,items:[]});
    if(j.sourceId==null){
      for(const id of d.ids)await forwardableSource(d.source,id,signal);
      return send({kind:'text',text:d.comment,items:[]});
    }
    const {m,sourceKey:k,descriptor,text,structured}=await sourceSnapshot(d,j,signal),expression=FPMessagePreview225.parse(text);
    const items=[];
    const classify=item=>item.group_kind||(item.media_kind==='file'?'files':item.media_kind==='audio'?'voice':
        expression?.kind==='sticker'||FPMessagePreview225.isGIFMedia(item,text)?'gif_sticker':'photo_video');
    const kinds=new Set((m.media||[]).map(classify));
    const kind=structured?.kind||(kinds.size>1?'mixed':kinds.size===1?[...kinds][0]:m.kind||(expression?.kind==='klipy'?'gif_sticker':'text'));
    if((m.media||[]).some(item=>item.size_bytes>window.FPMediaPolicy230.maxBytes(item.media_kind,item.mime_type)))throw Error('GROUP_ATTACHMENT_LIMIT');
    for(const item of m.media||[]){
      guard();const itemKind=classify(item);
      if(item.size_bytes>window.FPMediaPolicy230.maxBytes(item.media_kind,item.mime_type))throw Error('GROUP_ATTACHMENT_LIMIT');
      const base='/api/media/'+encodeURIComponent(item.public_id),query=item.resolve?'':'?deviceId='+encodeURIComponent(device(d.source));
      const blob=item.resolve?await item.resolve():await readEncryptedMedia174(base+'/blob'+query,item.mime_type,k,{signal});
      if(blob.size>window.FPMediaPolicy230.maxBytes(item.media_kind,item.mime_type))throw Error('GROUP_ATTACHMENT_LIMIT');
      const name=item.name||(item.original_name_iv?await decryptText(item.original_name_iv,item.original_name_ciphertext,k):'Медиа');
      let waveform=item.waveform;
      if(itemKind==='voice'&&!item.resolve){
        const {meta}=await request(base+'/voice-meta'+query,null,signal);
        if(meta)waveform=JSON.parse(await decryptText(meta.iv,meta.ciphertext,k)).waveform;
      }
      items.push({kind:itemKind,file:new File([blob],name,{type:item.mime_type}),width:item.width,height:item.height,duration:item.duration_seconds,waveform});
    }
    const forward={...sourceRef(d,j),hidden:descriptor.hidden===true};
    await send({kind,text,items,forward,forwardMeta:descriptor,structured});
  }
  async function run(d){
    if(running||!active(d))return;running=true;controller=new AbortController();const signal=controller.signal;
    d.status='sending';updateDock();
    try{
      await persist();
      for(const target of d.targets){
        for(const j of d.jobs.filter(j=>j.target===target&&!j.done)){
          try{
            assertActive(d);j.error=null;
            if(groupId(j.target)){
              await toGroup(d,j,signal);assertActive(d);j.done=true;delete j.groupPayload;await persist();updateDock();continue;
            }
            if(j.ready){
              if(await saved(j,signal)){j.done=true;j.ready=null;j.error=null;await persist();updateDock();continue;}
              if(j.sourceId!=null){await forwardableSource(d.source,j.sourceId,signal);if(!j.ready.body.forwardSource215){j.ready.body.forwardSource215=sourceRef(d,j);await persist();}}
            }else{j.ready=await prepare(d,j,signal);assertActive(d);await persist();}
            assertActive(d);
            // If an ACK was lost, retry precisely the committed ciphertext and ID.
            await deliver(d,j,signal);
            assertActive(d);j.done=true;j.ready=null;j.error=null;await persist();updateDock();
          }catch(e){if(signal.aborted||!active(d))throw e;j.error=String(e.message||e);await persist();break;}
        }
      }
      if(!active(d))return;
      if(d.jobs.every(j=>j.done)){draft=null;await persist();notify('Сообщения пересланы');}
      else {d.status='paused';await persist();notify(humanError(d.jobs.find(j=>j.error)?.error||'')+'. Можно повторить оставшиеся.');}
    }catch(e){if(active(d)){d.status='paused';void persist();}}
    finally{running=false;controller=null;updateDock();}
  }
  const originRoom=meta=>meta?.source?.groupId?'group230:'+meta.source.groupId:meta?.source?.roomId||null;
  async function originalAccess(meta){
    const id=originRoom(meta),messageId=Number(meta?.source?.messageId);
    if(!id||!Number.isSafeInteger(messageId)||messageId<=0)throw Error('MESSAGE_UNAVAILABLE');
    if(groupId(id)){
      if(!groups().some(g=>g.roomId===id))throw Error('ACCESS_REVOKED');
      const result=await K().call('thread/message',{id:groupId(id),messageId});
      if(result.message.deleted)throw Error('MESSAGE_UNAVAILABLE');return result.message;
    }
    if(!room(id))throw Error('ACCESS_REVOKED');
    return (await request(url(id,'/forward214/'+messageId+'?deviceId='+encodeURIComponent(device(id))))).message;
  }
  async function openAuthor(meta,roomId,current){
    if(!meta?.username)return;
    try{
      if(groupId(roomId)){
        if(current())await window.FPProfiles206?.openUsername(meta.username,current);
      }else{
        const data=await request('/api/users/by-username?'+new URLSearchParams({username:meta.username,deviceId:device(roomId)}));
        if(current()&&data.found&&data.user)window.FPUsernameSearch143?.openProfile(data.user);
        else if(current())notify('Профиль недоступен');
      }
    }catch{if(current())notify('Профиль недоступен');}
  }
  function renderOrigin(node,bubble,meta,roomId,current){
    if(!meta||meta.v!==1||bubble.querySelector('.fp-fwd214-origin'))return;
    const origin=el('div','fp-fwd214-origin');
    origin.append(el('small','',meta.hidden?'Пересланное сообщение':'Переслано от'));
    let author=null;
    if(!meta.hidden){
      author=el(meta.username?'button':'span','fp-fwd214-author',String(meta.author||'Участник').slice(0,100));
      if(meta.username){author.type='button';author.onclick=e=>{e.stopPropagation();void openAuthor(meta,roomId,current);};}
      origin.append(author);
    }
    const who=bubble.querySelector('.message-author2021,.fp-g230-author-line');
    if(who)who.after(origin);else bubble.prepend(origin);
    if(meta.hidden||!originRoom(meta))return;
    // The encrypted reference is only navigable by a viewer who currently
    // has access to the exact original, never by a recipient of the copy alone.
    void (async()=>{
      try{
        const original=await originalAccess(meta),id=originRoom(meta);
        if(!node.isConnected||!current())return;
        if(!meta.username&&author&&(groupId(id)?original.author?.id&& !original.author.anonymous:original.sender_device_id!==device(id))){
          author.setAttribute('role','button');author.tabIndex=0;
          const show=async()=>{try{const row=await originalAccess(meta);if(!current())return;
            if(groupId(id)){await FPGroups230.open(groupId(id));if(currentChat()===id&&row.author?.id)await FPGroups230.openForwardAuthor(groupId(id),row.author.id);}
            else {if(currentChat()!==id)await openChat(id);if(currentChat()===id)await window.FPProfiles206?.openRoom(id);}
          }catch{notify('Профиль недоступен');}};
          author.onclick=e=>{e.stopPropagation();void show();};author.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();void show();}};
        }
        node.append(compact('Перейти к исходному сообщению','forward',async e=>{
          e?.stopPropagation();try{await originalAccess(meta);if(!current())return;
            if(groupId(id))await FPGroups230.open(groupId(id),Number(meta.source.messageId));
            else {if(currentChat()!==id)await openChat(id);if(currentChat()===id)await findAndFocusReplyMessage(Number(meta.source.messageId));}
          }catch{notify('Исходное сообщение недоступно');}
        },'fp-fwd214-jump'));
      }catch{}
    })();
  }
  function decorateGroup(node,m,id,current){
    if(m.forwarded==null&&!m.plain?.forwardMeta)return;
    const meta=m.plain?.forwardMeta||{v:1,hidden:!m.forwarded,author:m.forwarded};
    const bubble=node.querySelector('.fp-g230-bubble');if(bubble)renderOrigin(node,bubble,meta,'group230:'+id,current);
  }
  async function decorate(node,m,roomId,k){
    if(!m.forward_ciphertext214||!m.forward_iv214||!k)return;
    try{
      const meta=JSON.parse(await decryptText(m.forward_iv214,m.forward_ciphertext214,k));
      if(meta.v!==1||!node.isConnected||currentChat()!==roomId)return;
      const bubble=node.querySelector('.bubble');if(!bubble)return;
      renderOrigin(node,bubble,meta,roomId,()=>currentChat()===roomId);
      const who=bubble.querySelector('.message-author2021');if(who&&!node.classList.contains('mine')){
        const sender=who.querySelector('b');if(sender){sender.setAttribute('role','button');sender.tabIndex=0;
          const show=()=>{if(currentChat()===roomId)void window.FPProfiles206?.openRoom(roomId);};
          sender.onclick=e=>{e.stopPropagation();show();};sender.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}};
        }
      }
    }catch{}
  }
  function icons(root){
    for(const b of root.querySelectorAll?.('.message-context-action')||[]){
      const label=b.textContent.trim(),action=b.dataset.fpMessageAction;
      const map={edit:'edit',delete:'trash',pin:'pin',select:'select',forward:'forward'};
      const id=map[action]||(/Ответить/.test(label)?'reply':/Копировать/.test(label)?'copy':/Сохранить/.test(label)?'download':/Переслать/.test(label)?'forward':null);
      const slot=b.querySelector('.message-context-action-icon');
      if(id&&slot&&!slot.querySelector('svg'))slot.innerHTML=svg(id);
    }
  }
  window.FPForward214=Object.freeze({enterGroup:()=>void restore().then(mount),leaveGroup(form){
    if(bound?.form===form)unmount();close();updateDock();
  },pick,canForward,eligible,hasDraft,captureInput,restoreInput,mount,submit,decorate,decorateGroup,back:close,suspend,hasPending:()=>Boolean(draft&&draft.status==='sending'),icons,svg});
  window.addEventListener('fpchat:room-open170',e=>{if(e.detail.stage==='ready'){void restore().then(mount);}else if(e.detail.stage==='left'){close();unmount();updateDock();}});
  window.addEventListener('fpchat:account-change',()=>{if(scope!==identity()||locked()){controller?.abort();++seq;draft=null;close();unmount();updateDock();scope=identity();}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overlay){e.preventDefault();e.stopImmediatePropagation();close();}},true);
  document.addEventListener('visibilitychange',()=>{if(locked()){controller?.abort();close();unmount();updateDock();}else if(!document.hidden){void restore().then(mount);}});
  const observer=new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)if(n.nodeType===1){if(n.matches?.('.message-context-root,.message-context-menu,.message-context-action'))icons(n.closest('.message-context-root')||n);else if(n.querySelector?.('.message-context-menu'))icons(n);}});
  const ready=()=>{observer.observe(document.body,{childList:true,subtree:true});void restore().then(updateDock);};
  if(document.readyState==='complete')setTimeout(ready,0);else window.addEventListener('load',ready,{once:true});
})();
