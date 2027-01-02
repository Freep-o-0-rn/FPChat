/* Build 170: guarded text-send owner.
   Captures room/key/device before async work so a room switch cannot redirect an
   in-flight text send to another room. Existing retry/clientMessageId semantics
   remain unchanged. */
(() => {
  if (window.__fpTextSend170Installed) return;
  window.__fpTextSend170Installed = true;

  const contexts = window.FPRoomContext170;
  if (!contexts) return;

  const boundForms = new WeakMap();
  const sendingForms = new WeakSet();

  function roomStoredDevice(roomId) {
    try { return String(STORAGE.get(STORAGE.roomState(roomId))?.deviceId || '').trim(); }
    catch { return ''; }
  }

  async function encryptForKey(key, text) {
    if (!key) throw new Error('room key unavailable');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(text)
    );
    return { iv: b64.encode(iv), ciphertext: b64.encode(ciphertext) };
  }

  function currentFormContext(form) {
    const context = boundForms.get(form);
    if (!context || !contexts.isCurrent(context)) return null;
    if (String(state?.roomId || '') !== context.roomId) return null;
    return context;
  }

  function finish(operation, status) {
    try { contexts.finishOperation(operation, status); } catch {}
  }

  // Build 193: scheduled text uses this existing text-send owner, not a second submit handler.
  const scheduledForms = new WeakMap();
  let scheduledOverlay = null;
  const scheduleStyle=document.createElement('style');
  scheduleStyle.textContent=
    '.fp-scheduled193-overlay{position:fixed;inset:0;z-index:4600;background:#0008;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);place-items:center;padding:16px;box-sizing:border-box;overscroll-behavior:contain;touch-action:pan-y}'+
    '.fp-scheduled193-panel{width:min(440px,100%);max-width:100%;min-width:0;max-height:100%;min-height:0;overflow-x:hidden;overflow-y:auto;background:var(--panel);color:inherit;border-radius:16px;padding:16px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}'+
    '.fp-scheduled193-panel header,.fp-scheduled193-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.fp-scheduled193-panel header strong{flex:1}.fp-scheduled193-panel button,.fp-scheduled193-panel input,.fp-scheduled193-panel textarea{font:inherit;color:inherit;border:1px solid #8893a344;border-radius:9px;padding:10px;background:transparent;box-sizing:border-box}.fp-scheduled193-panel button{cursor:pointer;text-align:left}.fp-scheduled193-panel button:disabled{opacity:.45;cursor:default}.fp-scheduled193-panel .fp-scheduled193-primary{background:var(--accent);color:white;text-align:center}.fp-scheduled193-panel textarea{width:100%;min-height:90px;resize:vertical} .fp-scheduled193-panel input{width:100%;max-width:100%;min-width:0}.fp-scheduled193-date{width:100%;min-width:0;max-width:100%;overflow:hidden;box-sizing:border-box;flex-shrink:0}.fp-scheduled193-date input[type="datetime-local"]{display:block;appearance:none;-webkit-appearance:none;width:100%;min-width:0;max-width:100%;box-sizing:border-box;margin:0;font-size:16px;min-height:44px;overflow:hidden}.fp-scheduled193-date input::-webkit-date-and-time-value{min-width:0;max-width:100%;margin:0;text-align:left}.fp-scheduled193-panel>textarea,.fp-scheduled193-panel>button{min-width:0;max-width:100%;flex-shrink:0;overflow-wrap:anywhere}.fp-scheduled193-row{display:flex;flex-direction:column;gap:8px;border:1px solid #8893a344;padding:10px;border-radius:12px}.fp-scheduled193-row small,.fp-scheduled193-note{color:var(--muted);font-size:12px}.fp-scheduled193-text{white-space:pre-wrap;overflow-wrap:anywhere}.fp-scheduled193-error{color:var(--danger,#e85b5b);font-size:12px}.fp-scheduled193-calendar{position:relative;flex:0 0 32px;width:32px;height:36px;border:0;background:transparent;color:var(--muted);padding:4px;cursor:pointer}.fp-scheduled193-calendar svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}.fp-scheduled193-calendar:not([data-count]){display:none!important}.fp-scheduled193-calendar[data-count]:after{content:attr(data-count);position:absolute;right:-2px;top:0;background:var(--accent);color:white;border-radius:9px;padding:0 4px;font-size:10px}.fp-voice-recording .fp-scheduled193-calendar,.fp-voice-previewing .fp-scheduled193-calendar,.fp-voice-processing .fp-scheduled193-calendar,.fp-editing-message .fp-scheduled193-calendar,.room-closed .fp-scheduled193-calendar{display:none!important}';
  document.head.appendChild(scheduleStyle);
  const node193=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  const button193=(text,action,cls='')=>{const b=node193('button',cls,text);b.type='button';b.onclick=action;return b;};
  const current193=c=>c?.group230?c.current():contexts.isCurrent(c);
  const device193=c=>c.group230?'group230':roomStoredDevice(c.roomId);
  const input193=(form,c)=>form.querySelector(c.group230?'#groupMsgInput230':'#msgInput');
  const snapshot193=(form,c)=>c.group230?c.snapshot():{text:String(input193(form,c)?.value||''),replyId:ensureDraftState(c.roomId).replyTo?.messageId||null};
  const live193=a=>scheduledOverlay===a&&current193(a.context)&&a.form.isConnected&&(!a.media||mediaPreviewState===a.media.preview);
  const editable193=form=>form.isConnected&&!form.closest('.room-closed,.fp-editing-message')&&!form.matches('.fp-voice-recording,.fp-voice-previewing,.fp-voice-processing');
  function close193(){
    const a=scheduledOverlay;if(!a)return;
    scheduledOverlay=null;a.controller.abort();a.release?.();a.root.remove();
  }
  function dateInput193(ms){
    const d=new Date(ms),pad=n=>String(n).padStart(2,'0');
    return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
  }
  // datetime-local is a wall-clock value in the device's local zone, not UTC.
  function dateField193(ms){
    const wrapper=node193('div','fp-scheduled193-date'),input=node193('input');
    input.type='datetime-local';input.setAttribute('aria-label','Дата и время отправки');
    input.min=dateInput193((Math.floor(Date.now()/60000)+1)*60000);
    input.value=dateInput193(ms);wrapper.append(input);return {wrapper,input};
  }
  function scheduledTime193(input){
    const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?$/.exec(input.value);
    if(!match)return NaN;
    const [,y,m,d,h,min,sec]=match;
    const date=new Date(Number(y),Number(m)-1,Number(d),Number(h),Number(min),Number(sec||0),0);
    if(date.getFullYear()!==Number(y)||date.getMonth()!==Number(m)-1||date.getDate()!==Number(d)||date.getHours()!==Number(h)||date.getMinutes()!==Number(min))return NaN;
    return date.getTime();
  }
  function validScheduledTime193(ms){const now=Date.now();return Number.isSafeInteger(ms)&&ms>now&&ms<=now+366*86400000;}
  const dateError193='Укажите будущую дату и время (не более года).';
  async function request193(context,deviceId,method='GET',id='',body=null,signal){
    if(context.group230)return context.request(method,id,body,signal);
    const url='/api/rooms/'+encodeURIComponent(context.roomId)+'/scheduled'+(id?'/'+encodeURIComponent(id):'')+(method==='GET'?'?deviceId='+encodeURIComponent(deviceId):'');
    const response=await fetch(url,{method,cache:'no-store',signal,...(method==='GET'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,deviceId})})});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw Error(data?.error||'NETWORK_ERROR');
    return data;
  }
  const error193=error=>({MEDIA_UNAVAILABLE:'Вложения недоступны. Выберите их заново.',INVALID_CONTENT_OR_TIME:'Укажите будущее время (не более года) и непустой текст.',REVISION_CONFLICT:'Сообщение изменено. Откройте список заново.',ROOM_UNAVAILABLE:'Чат недоступен для отправки.',NOT_FOUND:'Сообщение уже отправлено или удалено.',QUEUE_LIMIT:'Лимит: 100 сообщений.',ACCESS_REVOKED:'Доступ к чату закрыт.',GROUP_EPOCH_CHANGED:'Ключ группы изменился. Перезапланируйте текст; вложения необходимо загрузить заново.',GROUP_FORBIDDEN:'Недостаточно прав для отправки.',GROUP_MEMBER_REQUIRED:'Вы больше не участник группы.',GROUP_SLOW_MODE:'Подождите до следующей отправки.',GROUP_ATTACHMENT:'Вложения недоступны.',GROUP_NOT_FOUND:'Группа недоступна.',GROUP_IDENTITY_MIGRATION_REQUIRED:'Восстановите доступ к группе после переноса профиля.',GROUP_KEY_WAIT:'Ожидание ключа группы.'}[error?.message]||'Не удалось выполнить действие. Попробуйте ещё раз.');
  async function refreshCount193(form,context){
    const button=form.querySelector('.fp-scheduled193-calendar'),deviceId=device193(context);
    if(!button||!deviceId||!current193(context))return;
    const countRequest=Number(button.dataset.request193||0)+1;button.dataset.request193=String(countRequest);
    try{
      const data=await request193(context,deviceId,'GET','',null,context.signal);
      if(!current193(context)||!button.isConnected||Number(button.dataset.request193)!==countRequest)return;
      if(data.items.length)button.dataset.count=String(data.items.length);else delete button.dataset.count;
    }catch{}
  }
  function open193(form,context,mode,media=null){
    if(!current193(context)||!editable193(form)||sendingForms.has(form)||context.group230&&!context.eligible(mode,!!media))return;
    const deviceId=device193(context);if(!deviceId)return;
    close193();
    const focused=document.activeElement;if(focused?.matches('input,textarea,[contenteditable]'))focused.blur();
    const root=node193('div','fp-scheduled193-overlay'),panel=node193('section','fp-scheduled193-panel');
    root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Отложенные сообщения');
    root.append(panel);document.body.append(root);
    const a={context,deviceId,form,root,panel,media,controller:new AbortController(),release:window.FPLayer173?.claim('modal','scheduled193'),busy:false};
    scheduledOverlay=a;
    const vv=window.visualViewport;
    const fit=()=>{if(!live193(a))return;if(vv){Object.assign(root.style,{inset:'auto',top:vv.offsetTop+'px',left:vv.offsetLeft+'px',width:vv.width+'px',height:vv.height+'px'});}};
    fit();vv?.addEventListener('resize',fit,{signal:a.controller.signal});vv?.addEventListener('scroll',fit,{signal:a.controller.signal});
    context.signal?.addEventListener('abort',()=>{if(scheduledOverlay===a)close193();},{once:true,signal:a.controller.signal});
    a.snapshot={...snapshot193(form,context),clientId:crypto.randomUUID()};
    if(mode==='menu'&&(a.media||a.snapshot.text.trim()))menu193(a);else void list193(a);
  }
  function header193(a,title){
    a.panel.replaceChildren();
    const head=node193('header'),close=button193('×',close193);close.setAttribute('aria-label','Закрыть');head.append(node193('strong','',title),close);a.panel.append(head);
  }
  function menu193(a){
    header193(a,'Отправить сообщение');
    a.panel.append(button193('◷  Отправить позже',()=>a.media?editMedia193(a):edit193(a)));
    a.panel.append(button193('Посмотреть отложенные сообщения',()=>void list193(a)));
  }
  function editMedia193(a){
    if(!live193(a))return;
    header193(a,'Отправить позже');
    a.panel.append(node193('div','','Вложения: '+a.media.preview.items.length));
    const {wrapper:dateWrap,input:date}=dateField193(Date.now()+3600000);
    const error=node193('div','fp-scheduled193-error');
    const save=button193('Запланировать',()=>{
      if(!live193(a))return;
      const dueAt=scheduledTime193(date);
      if(!validScheduledTime193(dueAt)){error.textContent=dateError193;return;}
      const media=a.media;close193();
      void window.FPMediaSend170?.schedule(media.root,dueAt);
    },'fp-scheduled193-primary');
    a.panel.append(dateWrap,error,save,button193('Назад',()=>menu193(a)));
  }
  async function list193(a){
    if(!live193(a))return;
    header193(a,'Отложенные сообщения');const loading=node193('div','','Загрузка…');a.panel.append(loading);
    try{
      const data=await request193(a.context,a.deviceId,'GET','',null,a.controller.signal);
      if(!live193(a)||!loading.isConnected)return;
      loading.textContent='';loading.hidden=true;
      if(!data.items.length)a.panel.append(node193('div','','Нет отложенных сообщений'));
      for(const item of data.items){
        let text,plain;try{if(a.context.group230){plain=await a.context.decrypt(item);text=String(plain.text||'');}else text=await decryptText(item.iv,item.ciphertext,a.context.key);}catch{text=null;}
        if(!live193(a)||!loading.isConnected)return;
        const row=node193('div','fp-scheduled193-row'),actions=node193('div','fp-scheduled193-actions');
        row.append(node193('small','',new Date(item.dueAt).toLocaleString('ru-RU')),node193('div','fp-scheduled193-text',text??'Не удалось расшифровать'));
        if(item.type==='media')row.append(node193('small','','Вложения: '+item.media.length+' · '+item.media.map(m=>m.media_kind==='file'?'Файл':m.media_kind==='video'?'Видео':m.media_kind==='gif'?'GIF':m.media_kind==='media'?'Медиа':'Фото').join(', ')));
        if(item.error)row.append(node193('div','fp-scheduled193-error','Отправка не выполнена: '+error193(Error(item.error))));
        const edit=button193('Изменить',()=>edit193(a,item,text,plain));edit.disabled=text===null||a.context.group230&&!a.context.canEdit(item);
        actions.append(edit,button193('Отправить сейчас',()=>void mutate193(a,item,'PATCH',{sendNow:true})),button193('Удалить',()=>{if(confirm('Удалить отложенное сообщение?'))void mutate193(a,item,'DELETE',{});}));
        row.append(actions);a.panel.append(row);
      }
      loading.remove();
      if(a.media||a.snapshot.text.trim())a.panel.append(button193('Запланировать сообщение',()=>a.media?editMedia193(a):edit193(a)));
      void refreshCount193(a.form,a.context);
    }catch(error){if(live193(a)){loading.textContent=error193(error);a.panel.append(button193('Повторить',()=>void list193(a)));}}
  }
  async function mutate193(a,item,method,body){
    if(!live193(a)||a.busy)return;
    a.busy=true;
    try{await request193(a.context,a.deviceId,method,item.clientId,{...body,revision:item.revision},a.controller.signal);if(live193(a))await list193(a);}
    catch(error){if(live193(a))alert(error193(error));}
    finally{a.busy=false;void refreshCount193(a.form,a.context);}
  }
  function edit193(a,item=null,plain=null,groupPlain=null){
    if(!live193(a))return;
    header193(a,item?'Изменить сообщение':'Отправить позже');
    const text=node193('textarea');text.value=item?plain:a.snapshot.text;text.setAttribute('aria-label','Текст сообщения');text.maxLength=12000;
    const {wrapper:dateWrap,input:date}=dateField193(item?item.dueAt:Date.now()+3600000);
    const error=node193('div','fp-scheduled193-error');
    const save=button193(item?'Сохранить':'Запланировать',async()=>{
      if(!live193(a)||a.busy)return;
      const dueAt=scheduledTime193(date),value=text.value.trim();
      if(!validScheduledTime193(dueAt)){error.textContent=dateError193;return;}
      if(!value&&item?.type!=='media'){error.textContent='Введите текст сообщения.';return;}
      a.busy=true;save.disabled=true;error.textContent='';
      const operation=a.context.group230?null:contexts.beginOperation(a.context.roomId,'scheduled-text193');
      try{
        const encrypted=a.context.group230?await a.context.encrypt(value,item,groupPlain,a.snapshot.clientId):await encryptForKey(a.context.key,value);
        if(!live193(a))return;
        const data=await window.FPSendManager177.dispatch(()=>request193(a.context,a.deviceId,item?'PATCH':'POST',item?.clientId||'',{...encrypted,dueAt,...(item?{revision:item.revision}:{clientId:a.snapshot.clientId,replyToMessageId:a.snapshot.replyId})},a.controller.signal));
        if(!data?.ok)return;
        if(!item&&live193(a)){
          if(a.context.group230)a.context.consume(a.snapshot);
          else {const input=a.form.querySelector('#msgInput'),draft=ensureDraftState(a.context.roomId);
          if(input?.value===a.snapshot.text&&(draft.replyTo?.messageId||null)===a.snapshot.replyId){
            input.value='';draft.text='';draft.replyTo=null;updateReplyComposerBar();window.FPComposer177?.syncUI?.(a.form);autoResizeMessageInput(input);
            void clearDraftOnServer(a.context.roomId);
          }}
          close193();
        }else if(live193(a))await list193(a);
      }catch(e){if(live193(a))error.textContent=error193(e);}
      finally{if(operation)finish(operation,'complete');a.busy=false;save.disabled=false;void refreshCount193(a.form,a.context);}
    },'fp-scheduled193-primary');
    a.panel.append(text,dateWrap,error,save,button193('Назад',()=>item?void list193(a):menu193(a)));
  }
  function bindScheduled193(form,context){
    if(scheduledForms.get(form)===context)return;
    const send=form.querySelector(context.group230?'#groupSendBtn230':'#sendBtn');if(!send||context.signal?.aborted)return;
    form.querySelector('.fp-scheduled193-calendar')?.remove();scheduledForms.set(form,context);
    const calendar=button193('',()=>open193(form,context,'list'),'fp-scheduled193-calendar');
    calendar.setAttribute('aria-label','Отложенные сообщения');
    calendar.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18"/><circle cx="14" cy="15" r="3"/><path d="M14 13v2l1 1"/></svg>';
    send.before(calendar);
    bindPress193(send,context,()=>editable193(form)&&(!context.group230||context.eligible('menu',false)),()=>open193(form,context,'menu'),'chat');
    // Group count is refreshed by its existing sync worker; room retains its
    // sender-only polling. No additional group timer.
    const timer=context.group230?null:setInterval(()=>{if(!form.isConnected||!current193(context)){clearInterval(timer);return;}if(document.visibilityState==='visible')void refreshCount193(form,context);},10000);
    context.signal?.addEventListener('abort',()=>{clearInterval(timer);if(scheduledForms.get(form)===context){scheduledForms.delete(form);calendar.remove();}},{once:true});
    void refreshCount193(form,context);
  }
  function bindPress193(send,context,eligible,open,layer){
    let press=null,suppressUntil=0;
    const on=(type,handler,capture=false)=>send.addEventListener(type,handler,{capture,signal:context.signal});
    function cancel(){if(!press)return;clearTimeout(press.timer);const lease=press.lease;press=null;lease?.release();}
    on('pointerdown',e=>{
      cancel();suppressUntil=0;
      if(e.button!==0||!e.isPrimary||send.disabled||send.closest('[data-forward214]')||!eligible())return;
      if(e.pointerType!=='mouse'&&window.FPGesture135?.currentLayer(e,send)!==layer)return;
      const p={id:e.pointerId,x:e.clientX,y:e.clientY,lease:null,timer:0};press=p;
      if(e.pointerType!=='mouse'){
        p.lease=window.FPGesture135?.watchAction('composer:scheduled193',e,cancel);
        if(!p.lease){cancel();return;}
      }
      p.timer=setTimeout(()=>{
        if(press!==p||!current193(context)||!eligible()||send.disabled||send.closest('[data-forward214]')){cancel();return;}
        if(p.lease&&!p.lease.claim()){cancel();return;}
        suppressUntil=Date.now()+1200;
        cancel();open();
      },500);
    });
    on('pointermove',e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)cancel();});
    on('pointerup',cancel);on('pointercancel',cancel);on('pointerleave',cancel);
    on('click',e=>{if(scheduledOverlay||Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();suppressUntil=0;}},true);
    on('contextmenu',e=>{if(send.disabled||send.closest('[data-forward214]')||!eligible())return;e.preventDefault();if(scheduledOverlay)return;cancel();suppressUntil=Date.now()+1200;open();});
    context.signal?.addEventListener('abort',cancel,{once:true});
  }
  function bindMedia193(root,preview){
    const group=preview?.media230?window.FPGroups230?.scheduledContext?.():null;
    const context=group||(!preview?.media230&&contexts.current()),form=group?.form||document.getElementById('sendForm'),send=root?.querySelector('.media-send-btn');
    if(!context||!form||!send||group&&preview.roomId!==group.roomId)return;
    bindPress193(send,context,()=>mediaPreviewState===preview&&!preview.sending&&!preview.committed&&!preview.cancelled&&(!group||group.eligible('menu',true)),()=>open193(form,context,'menu',{root,preview}),'modal');
  }
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&scheduledOverlay){if(window.FPBack192?.back()||!window.FPBack192&&(close193(),true)){e.preventDefault();e.stopImmediatePropagation();}}},true);
  window.FPScheduled193=Object.freeze({close:close193,isOpen:()=>Boolean(scheduledOverlay),bindMedia:bindMedia193,
    bindGroup:(context,count)=>{if(!context?.group230)return;bindScheduled193(context.form,context);
      const button=context.form.querySelector('.fp-scheduled193-calendar');
      if(button&&Number.isSafeInteger(count)){button.dataset.request193=String(Number(button.dataset.request193||0)+1);if(count)button.dataset.count=String(count);else delete button.dataset.count;}
    },
    refresh:()=>{const group=window.FPGroups230?.scheduledContext?.(),form=group?.form||document.getElementById('sendForm'),context=group||contexts.current();if(form&&context)return refreshCount193(form,context);}});

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget || this;
    if (sendingForms.has(form)) return;
    if (scheduledOverlay) return;
    const context = currentFormContext(form);
    if (!context) return;
    if(window.FPForward214?.submit(form))return;

    const input = form.querySelector('#msgInput') || document.getElementById('msgInput');
    const text = String(input?.value || '').trim();
    if (!text) return;

    const roomId = context.roomId;
    const deviceId = roomStoredDevice(roomId) || String(activeChatDeviceId || '');
    if (!deviceId) return;

    const draft = ensureDraftState(roomId);
    const replyToMessageId = draft.replyTo?.messageId || null;
    if (replyToMessageId && contexts.isCurrent(context)) {
      // This call relies on active-room state, so perform it before any await.
      try { markReplyTargetRead(replyToMessageId); } catch {}
    }

    const operation = contexts.beginOperation(roomId, 'text-send');
    sendingForms.add(form);
    const senderName = String(state?.nick || '');

    try {
      const connected = await ensureWsConnected(deviceId);
      if (!connected || !state.ws || state.ws.readyState !== WebSocket.OPEN || state.ws.deviceId !== deviceId) {
        if (contexts.isCurrent(context)) alert('Нет соединения. Попробуйте обновить чат.');
        finish(operation, 'connection-failed');
        return;
      }

      // Use the immutable key captured by the room context, never state.key after
      // an await: state.key may already belong to another visible room.
      const encrypted = await encryptForKey(context.key, text);
      const clientMessageId = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const outbound = {
        type: 'message:send',
        roomId,
        clientMessageId,
        ...encrypted,
        notificationPreview: window.FPMessagePreview225.pushPreview(text),
        replyToMessageId
      };
      const tempMessage = {
        id: clientMessageId,
        client_message_id: clientMessageId,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        reply_to_message_id: replyToMessageId,
        status: 'sending',
        created_at: createdAt,
        delivered_at: null,
        read_at: null,
        sender_name: senderName,
        sender_device_id: deviceId,
        type: 'text',
        media: []
      };

      const stillVisible = contexts.isCurrent(context) && String(state?.roomId || '') === roomId;
      const box = stillVisible ? document.getElementById('messages') : null;
      try {
        if (box) {
          appendDateSeparatorIfNeeded(box, createdAt);
          appendMessage(box, tempMessage, text, true, false);
          scrollCoordinator.navigateBottom(box);
          window.FPHistory174?.trim('newer');
        }
        upsertRoomMessage(roomId, tempMessage, { text, unread: 0 });
        if (!queuePendingTextSend(outbound)) throw new Error('queue');
      } catch {
        if (stillVisible) alert('Не удалось отправить сообщение. Проверьте соединение.');
        finish(operation, 'queue-failed');
        return;
      }

      // The send now belongs to roomId even if navigation happens while the
      // server-side draft clear is in flight.
      const unchanged = String(draft.text || '').trim() === text && draft.replyTo?.messageId == replyToMessageId;
      if (contexts.isCurrent(context) && form.isConnected && String(input?.value || '').trim() === text) {
        input.value = '';
        if (unchanged) { draft.text = ''; draft.replyTo = null; }
        try { updateReplyComposerBar(); } catch {}
        window.FPComposer177?.syncUI?.(form);
        try { autoResizeMessageInput(input); } catch {}
      }

      if (unchanged) {
        try { await clearDraftOnServer(roomId); } catch {}
      }
      finish(operation, 'queued');
    } catch (error) {
      finish(operation, error?.name === 'AbortError' ? 'cancelled' : 'failed');
      if (contexts.isCurrent(context)) alert('Не удалось отправить сообщение. Проверьте соединение.');
    } finally {
      sendingForms.delete(form);
    }
  }

  function dispatchSubmit(event) {
    const manager = window.FPSendManager177;
    if (!manager?.dispatch) return false;
    return manager.dispatch(() => submit(event));
  }

  function bindCurrentForm() {
    const form = document.getElementById('sendForm');
    const context = contexts.current();
    if (!form || !context || !contexts.isCurrent(context)) return false;
    if (boundForms.get(form) === context && form.onsubmit === dispatchSubmit) return true;

    // Keep the previous handler only for diagnostics/rollback inspection. It is
    // no longer independently assigned to the form after ownership transfer.
    if (!form.__fpLegacySubmit170 && typeof form.onsubmit === 'function') {
      Object.defineProperty(form, '__fpLegacySubmit170', {
        configurable: true,
        value: form.onsubmit
      });
    }

    boundForms.set(form, context);
    form.dataset.fpTextSend170 = String(context.generation);
    form.onsubmit = dispatchSubmit;
    bindScheduled193(form,context);
    const member=()=>{const face=window.FPChatAvatars206?.roomFace(context.roomId);return face&&!face.privateRoom&&face.username?face:null;};
    window.FPChatPresentation230?.bindMentionLinks(document.getElementById('messages'),name=>{const face=member();if(contexts.isCurrent(context)&&face?.username.toLowerCase()===name)void window.FPProfiles206?.openUsername(name,()=>contexts.isCurrent(context));},context.signal);
    window.FPChatPresentation230?.bindMentions(form.querySelector('#msgInput'),{current:()=>contexts.isCurrent(context),signal:context.signal,
      candidates:async()=>{const face=window.FPChatAvatars206?.roomFace(context.roomId);return face&&!face.privateRoom&&face.username?[{username:face.username,name:face.displayName}]:[];}});

    return true;
  }

  window.addEventListener('fpchat:room-open170', (event) => {
    const stage = String(event?.detail?.stage || '');
    if (stage === 'ready') bindCurrentForm();
  }, { passive: true });
  window.addEventListener('fpchat:room-context-ended', () => {
    const form = document.getElementById('sendForm');
    if (form) delete form.dataset.fpTextSend170;
  }, { passive: true });

  // Build 170 layers can load after an initial room was already rendered.
  queueMicrotask(bindCurrentForm);

  window.FPTextSend170 = Object.freeze({ bindCurrentForm });
  try {
    window.FPRuntime?.registerOwner?.('text-send170', {
      role: 'text-submit',
      mode: 'active-owner',
      retryOwner: 'pendingTextSends/app.js',
      dispatcher: 'FPSendManager177'
    });
  } catch {}

  const currentScript = document.currentScript;
  const suffix = (() => {
    try { return new URL(currentScript?.src || '', location.href).search || '?v=170'; }
    catch { return '?v=170'; }
  })();
  if (!window.__fpMediaSend170Installed && !document.querySelector('script[data-fp-media-send170]')) {
    const script = document.createElement('script');
    script.src = `/media-send170.js${suffix}`;
    script.dataset.fpMediaSend170 = '1';
    script.onerror = () => window.FPStartup174?.fail();
    document.body.appendChild(script);
  }
})();
