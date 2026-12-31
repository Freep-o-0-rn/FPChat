/* Build 189.3: checklist UI, synchronization, drafts and explicit edit mode. */
(function(){
  'use strict';
  const records=new WeakMap();
  let creationDraft=null, draftDock=null, restoring=false;
  const modes={personal:'Личный',shared:'Совместный',public:'Общий'};
  function el(tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function button(text,fn){
    const b=el('button','fp-checklist-button189',text);
    if(['Отправить','Сохранить'].includes(text))b.classList.add('fp-checklist-primary189');
    else if(text.startsWith('+ '))b.classList.add('fp-checklist-add189');
    b.type='button';b.addEventListener('click',e=>{e.stopPropagation();fn(e);});return b;
  }

  // Handle-only reorder. Capture on the stable list, never on a moving row.
  let reorder192=null;
  function restoreOrder192(s){
    if(s.row.parentElement!==s.list)return;
    const next=s.originalNext?.parentElement===s.list?s.originalNext:null;
    if(s.row.nextElementSibling!==next)s.list.insertBefore(s.row,next);
  }
  function finishReorder192(s,commit){
    if(reorder192!==s)return;
    reorder192=null;cancelAnimationFrame(s.frame);s.lease?.release();s.cleanup();
    s.row.classList.remove('fp-checklist-dragging192');s.list.classList.remove('fp-checklist-reordering192');
    s.handle.removeAttribute('aria-grabbed');s.row.style.translate=s.oldTranslate;
    try{if(s.list.hasPointerCapture(s.id))s.list.releasePointerCapture(s.id);}catch{}
    if(!commit||!s.list.isConnected||s.row.parentElement!==s.list||!s.allowed()){restoreOrder192(s);return;}
    if(s.row.nextElementSibling!==s.originalNext)s.changed(s.row,s.list,s.originalNext);
  }
  function cancelReorder192(root){
    const s=reorder192;if(s&&(!root||root.contains(s.list)))finishReorder192(s,false);
  }
  function place192(s){
    if(!s.list.isConnected||s.row.parentElement!==s.list||!s.allowed()){finishReorder192(s,false);return;}
    if(!s.moved&&Math.abs(s.y-s.startY)<5)return;
    s.moved=true;
    const bounds=s.list.getBoundingClientRect(),height=s.row.getBoundingClientRect().height;
    const target=Math.max(bounds.top,Math.min(bounds.bottom,s.y-s.grabY+height/2));
    const next=Array.from(s.list.children).find(n=>{if(n===s.row)return false;const r=n.getBoundingClientRect();return target<r.top+r.height/2;})||null;
    if(s.row.nextElementSibling!==next)s.list.insertBefore(s.row,next);
    const natural=s.row.getBoundingClientRect().top-s.shift;
    s.shift=Math.max(bounds.top,Math.min(bounds.bottom-height,s.y-s.grabY))-natural;
    s.row.style.translate='0 '+s.shift+'px';
  }
  function frame192(s){
    if(reorder192!==s)return;
    if(!s.list.isConnected||!s.allowed()){finishReorder192(s,false);return;}
    if(s.moved||Math.abs(s.y-s.startY)>=5){
      const sc=s.scroller;
      if(sc?.isConnected){
        const r=sc.getBoundingClientRect(),b=s.list.getBoundingClientRect(),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom),band=Math.min(52,(bottom-top)/3);
        let delta=0;
        if(band>0&&s.y<top+band&&b.top<top+4)delta=-Math.min(18,Math.ceil((top+band-s.y)/3));
        else if(band>0&&s.y>bottom-band&&b.bottom>bottom-4)delta=Math.min(18,Math.ceil((s.y-bottom+band)/3));
        if(delta){if(sc.id==='messages')window.FPScroll173?.write(sc,sc.scrollTop+delta,'auto');else sc.scrollTop+=delta;}
      }
      place192(s);
    }
    if(reorder192===s)s.frame=requestAnimationFrame(()=>frame192(s));
  }
  function reorderHandle192(row,list,allowed,changed){
    const handle=button('☰',()=>{});
    handle.classList.add('fp-checklist-handle192');handle.title='Перетащить пункт';
    handle.setAttribute('aria-label','Переместить пункт');
    handle.setAttribute('aria-description','Перетащите вверх или вниз. С клавиатуры используйте стрелки.');
    handle.addEventListener('pointerdown',event=>{
      if(reorder192||!allowed()||event.button!==0||event.isPrimary===false||!list.isConnected)return;
      const rect=row.getBoundingClientRect(),s={row,list,handle,allowed,changed,id:event.pointerId,startY:event.clientY,y:event.clientY,grabY:event.clientY-rect.top,originalNext:row.nextElementSibling,oldTranslate:row.style.translate,shift:0,moved:false,frame:0,lease:null,scroller:list.closest('dialog.fp-checklist-dialog189')||list.closest('#messages,.fp-g230-feed')};
      if(event.pointerType!=='mouse'&&window.FPGesture135){
        s.lease=window.FPGesture135.watchAction('checklist-reorder192',event,reason=>{if(reason!=='end')finishReorder192(s,false);});
        if(!s.lease?.claim()){s.lease?.release();return;}
      }
      event.preventDefault();event.stopPropagation();
      const move=e=>{if(e.pointerId!==s.id)return;e.preventDefault();e.stopPropagation();s.y=e.clientY;};
      const end=e=>{if(e.pointerId!==s.id)return;e.preventDefault();e.stopPropagation();s.y=e.clientY;place192(s);finishReorder192(s,true);};
      const cancel=e=>{if(e.pointerId===s.id)finishReorder192(s,false);};
      const blur=()=>finishReorder192(s,false);
      const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finishReorder192(s,false);}};
      const visibility=()=>{if(document.hidden)blur();};
      s.cleanup=()=>{
        list.removeEventListener('pointermove',move);list.removeEventListener('pointerup',end);
        list.removeEventListener('pointercancel',cancel);list.removeEventListener('lostpointercapture',cancel);
        window.removeEventListener('blur',blur);window.removeEventListener('keydown',key,true);document.removeEventListener('visibilitychange',visibility);
      };
      reorder192=s;
      list.addEventListener('pointermove',move);list.addEventListener('pointerup',end);
      list.addEventListener('pointercancel',cancel);list.addEventListener('lostpointercapture',cancel);
      window.addEventListener('blur',blur);window.addEventListener('keydown',key,true);document.addEventListener('visibilitychange',visibility);
      try{list.setPointerCapture(event.pointerId);}catch{finishReorder192(s,false);return;}
      row.classList.add('fp-checklist-dragging192');list.classList.add('fp-checklist-reordering192');
      handle.setAttribute('aria-grabbed','true');s.frame=requestAnimationFrame(()=>frame192(s));
    });
    handle.addEventListener('keydown',event=>{
      if(reorder192||!allowed()||!['ArrowUp','ArrowDown'].includes(event.key))return;
      event.preventDefault();event.stopPropagation();
      const originalNext=row.nextElementSibling,before=event.key==='ArrowUp'?row.previousElementSibling:originalNext?.nextElementSibling??null;
      if(event.key==='ArrowUp'&&!before||event.key==='ArrowDown'&&!originalNext)return;
      list.insertBefore(row,before);handle.focus({preventScroll:true});changed(row,list,originalNext);
    });
    return handle;
  }
  function field(value='',placeholder=''){
    const node=el('input','fp-checklist-input189');node.value=value;node.placeholder=placeholder;node.maxLength=1000;return node;
  }
  function selectMode(value){
    const s=el('select','fp-checklist-input189');
    for(const [id,name] of Object.entries(modes)){const o=el('option','',name);o.value=id;s.append(o);}
    s.value=value;return s;
  }
  function context(roomId,group230=null){
    if(group230){if(!group230.current())throw Error('Чат изменился');return {roomId,group230,deviceId:group230.owner,view:{context:{signal:group230.signal}}};}
    const view=captureRoomView170();
    if(String(view.roomId)!==String(roomId)||!isRoomViewCurrent170(view))throw new Error('Чат изменился');
    const deviceId=STORAGE.get(STORAGE.roomState(roomId))?.deviceId;
    if(!deviceId)throw new Error('Нет доступа к чату');
    return {roomId,view,deviceId};
  }
  function current(ctx){return ctx.group230?ctx.group230.current():isRoomViewCurrent170(ctx.view);}
  function endpoint(ctx,id){return '/api/rooms/'+encodeURIComponent(ctx.roomId)+(id?'/messages/'+id+'/checklist':'/checklists');}
  async function api(ctx,id,method='GET',body){
    if(ctx.group230)return ctx.group230.api('checklist',id,method,body);
    const url=endpoint(ctx,id)+(method==='GET'?'?deviceId='+encodeURIComponent(ctx.deviceId):'');
    const response=await fetch(url,{method,cache:'no-store',signal:ctx.view.context?.signal,headers:method==='GET'?undefined:{'Content-Type':'application/json'},body:method==='GET'?undefined:JSON.stringify({...body,deviceId:ctx.deviceId})});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw Object.assign(new Error(data?.code==='CHECKLIST_REVISION_CONFLICT'?'Список изменился. Повторите действие.':data?.error||'Ошибка списка'),{status:response.status,code:data?.code});
    return data;
  }
  async function enc(ctx,value){
    if(ctx.group230)return ctx.group230.encrypt('checklist',value);
    const key=await getRoomKey(ctx.roomId);
    if(!key||!current(ctx))throw new Error('Ключ чата недоступен');
    return encryptText(value,key);
  }
  // A modal owns a layer only while open. Minimizing releases it synchronously;
  // context cancellation never discards a creation draft.
  const backDialogs192=new WeakMap();
  function modal(ctx,title,build,options={}){
    if(!current(ctx))return null;
    const d=el('dialog','fp-checklist-dialog189'+(options.compactAnchor?' fp-attachments211':''));
    d.setAttribute('aria-modal','true');
    d.setAttribute('aria-label',title);
    const panel=el('div','fp-checklist-panel189');
    const head=el('div','fp-checklist-head189'), actions=el('div','fp-checklist-head-actions189');
    const err=el('div','fp-checklist-error189');err.setAttribute('role','alert');
    let finished=false,release=null;
    function close(reason='close'){
      if(finished)return;
      cancelReorder192(d);finished=true;
      ctx.view.context?.signal?.removeEventListener('abort',abort);
      release?.();release=null;
      if(d.open)d.close();
      d.remove();
      options.onClosed?.(reason);
    }
    const abort=()=>close('context');
    const requestClose=()=>{cancelReorder192(d);return options.onRequestClose?options.onRequestClose(close):close();};
    if(options.onMinimize){
      const minimize=button('−',()=>{cancelReorder192(d);options.onMinimize(close);});minimize.title='Свернуть';minimize.setAttribute('aria-label','Свернуть создание списка');actions.append(minimize);
    }
    const x=button('✕',requestClose);x.title='Закрыть';x.setAttribute('aria-label','Закрыть');actions.append(x);
    head.append(el('strong','',title),actions);if(!options.compactAnchor)panel.append(head);
    const back=()=>{cancelReorder192(d);if(options.onMinimize)options.onMinimize(close);else requestClose();};
    backDialogs192.set(d,back);
    d.addEventListener('cancel',e=>{e.preventDefault();back();});
    d.addEventListener('close',()=>close('native'),{once:true});
    ctx.view.context?.signal?.addEventListener('abort',abort,{once:true});
    build(panel,err,close);
    if(!options.compactAnchor)panel.append(err);d.append(panel);document.body.append(d);
    try{
      d.showModal();
      release=window.FPLayer173?.claim?.('modal','checklist189-'+crypto.randomUUID());
      if(options.compactAnchor){
        const anchor=options.compactAnchor,viewport=window.visualViewport;
        const place=()=>{
          if(!current(ctx)||!anchor.isConnected){close('context');return;}
          const rect=anchor.getBoundingClientRect(),widthNow=d.offsetWidth,heightNow=d.offsetHeight;
          const left=viewport?.offsetLeft||0,top=viewport?.offsetTop||0,w=viewport?.width||innerWidth,h=viewport?.height||innerHeight;
          const margin=10, width=Math.min(widthNow,w-margin*2);
          d.style.left=Math.max(left+margin,Math.min(rect.left,left+w-width-margin))+'px';
          const above=rect.top-heightNow-8,below=rect.bottom+8;
          d.style.top=Math.max(top+margin,Math.min(above>=top+margin?above:below,top+h-heightNow-margin))+'px';
        };
        const prevRelease=release;release=()=>{viewport?.removeEventListener('resize',place);viewport?.removeEventListener('scroll',place);window.removeEventListener('resize',place);anchor.setAttribute('aria-expanded','false');prevRelease?.();};
        anchor.setAttribute('aria-expanded','true');anchor.setAttribute('aria-haspopup','dialog');
        d.addEventListener('click',e=>{if(e.target===d&&!panel.contains(e.target))requestClose();});
        viewport?.addEventListener('resize',place);viewport?.addEventListener('scroll',place);window.addEventListener('resize',place);place();
      }
    }catch(e){close('context');throw e;}
    return d;
  }
  function draftName(draft){
    return draft.group230?draft.group230.title:state.roomNames?.[draft.roomId]||draft.roomId;
  }
  function syncDraftDock(){
    if(creationDraft?.group230&&!creationDraft.group230.alive())creationDraft=null;
    if(!creationDraft||creationDraft.dialog){
      draftDock?.remove();draftDock=null;return;
    }
    const draft=creationDraft;
    if(!draftDock){
      draftDock=el('div','fp-checklist-dock189');
      draftDock.setAttribute('aria-label','Свёрнутый черновик списка');
      document.body.append(draftDock);
    }
    const details=el('span','fp-checklist-dock-text189');
    details.append(el('strong','','Черновик списка'),el('small','',draftName(draft)+' · '+(draft.title.trim()||'Без названия')));
    const restore=button('Развернуть',()=>void restoreDraft());
    restore.disabled=restoring||draft.busy;
    const discard=button('✕',()=>{
      if(draft.busy||restoring)return;
      if(confirm('Удалить черновик списка?')){creationDraft=null;syncDraftDock();}
    });
    discard.classList.add('fp-checklist-danger189');discard.disabled=draft.busy||restoring;discard.setAttribute('aria-label','Удалить черновик');
    draftDock.replaceChildren(details,restore,discard);
  }
  async function restoreDraft(){
    const draft=creationDraft;
    if(!draft||draft.dialog||draft.busy||restoring)return;
    restoring=true;syncDraftDock();
    try{
      if(draft.group230){
        if(!draft.group230.alive())throw Error('Аккаунт изменился. Черновик не отправлен.');
        const adapter=await draft.group230.restore();if(!adapter||!adapter.current())throw Error('Группа недоступна');
        if(creationDraft!==draft)return;draft.group230=adapter;showDraft(draft);return;
      }
      const persisted=STORAGE.get(STORAGE.roomState(draft.roomId));
      if(!persisted?.secret||persisted.deviceId!==draft.deviceId)throw new Error('Нет доступа к исходному чату. Черновик не отправлен.');
      if(state.roomId!==draft.roomId||chatViewReadyRoomId!==draft.roomId)await openChat(draft.roomId);
      if(creationDraft!==draft)return;
      if(state.roomId!==draft.roomId||chatViewReadyRoomId!==draft.roomId)throw new Error('Не удалось открыть исходный чат');
      showDraft(draft);
    }catch(e){alert(e.message||'Не удалось открыть черновик');}
    finally{restoring=false;syncDraftDock();}
  }
  function create(roomId,group230=null){
    if(creationDraft){void restoreDraft();return;}
    let ctx;try{ctx=context(roomId,group230);}catch(e){return alert(e.message);}
    creationDraft={roomId:ctx.roomId,group230,deviceId:ctx.deviceId,clientMessageId:crypto.randomUUID(),title:'',items:[''],mode:'shared',busy:false,dialog:null};
    showDraft(creationDraft);
  }
  function showDraft(draft){
    if(creationDraft!==draft||draft.dialog||draft.busy)return;
    let ctx;try{ctx=context(draft.roomId,draft.group230);}catch(e){alert(e.message);return;}
    if(ctx.deviceId!==draft.deviceId){alert('Устройство черновика изменилось');return;}
    const dialog=modal(ctx,'Новый список',(panel,err,close)=>{
      const name=field(draft.title,'Название');name.setAttribute('aria-label','Название списка');
      const list=el('div','fp-checklist-list189');
      const mode=selectMode(draft.mode);mode.setAttribute('aria-label','Права доступа');
      function save(){
        draft.title=name.value;draft.mode=mode.value;
        draft.items=Array.from(list.querySelectorAll('input')).map(x=>x.value);
      }
      function add(value=''){
        if(list.children.length>=100)return;
        const row=el('div','fp-checklist-row189');const input=field(value,'Пункт');
        input.setAttribute('aria-label','Пункт списка');input.addEventListener('input',save);
        const remove=button('✕',()=>{row.remove();save();});remove.classList.add('fp-checklist-danger189');remove.setAttribute('aria-label','Удалить пункт');
        row.append(input,reorderHandle192(row,list,()=>!draft.busy,save),remove);
        list.append(row);return input;
      }
      for(const value of draft.items)add(value);
      name.addEventListener('input',save);mode.addEventListener('change',save);
      const submit=button('Отправить',async()=>{
        if(draft.busy||creationDraft!==draft)return;
        cancelReorder192(panel);save();
        const title=draft.title.trim(),texts=draft.items.map(x=>x.trim()).filter(Boolean),accessMode=draft.mode;
        if(!title||!texts.length){err.textContent='Введите название и хотя бы один пункт';return;}
        draft.busy=true;err.textContent='';
        const controls=Array.from(panel.querySelectorAll('input,select,button'));
        const prior=controls.map(control=>control.disabled);
        controls.forEach(control=>control.disabled=true);
        try{
          const run=async()=>{
            const encryptedTitle=ctx.group230?title:await enc(ctx,title);
            const items=await Promise.all(texts.map(async text=>({id:crypto.randomUUID(),...await enc(ctx,text)})));
            return api(ctx,null,'POST',{title:encryptedTitle,items,mode:accessMode,clientMessageId:draft.clientMessageId});
          };
          const result=await (window.FPSendManager177?.dispatch?window.FPSendManager177.dispatch(run):run());
          if(!result?.message)throw new Error('Отправка не подтверждена');
          // The server has confirmed creation. Clear the draft even if the
          // room changes before the local renderer sees the message.
          if(creationDraft===draft)creationDraft=null;
          close('sent');
          if(current(ctx)){if(ctx.group230)await ctx.group230.received(result.message);else{await processStableIncomingMessage(ctx.roomId,result.message,ctx.deviceId,{notify:false}).catch(()=>{});if(current(ctx))window.FPScroll173?.navigateBottom(document.getElementById('messages'));}}
        }catch(e){if(current(ctx)&&creationDraft===draft)err.textContent=e.message||'Ошибка отправки';}
        finally{
          draft.busy=false;
          controls.forEach((control,i)=>control.disabled=prior[i]);
          syncDraftDock();
        }
      });
      panel.append(name,list,button('+ Добавить пункт',()=>{add()?.focus();save();}),el('div','','Права доступа'),mode,el('small','','Личный: только автор. Совместный: участники отмечают. Общий: участники также редактируют.'),submit);
      // Save on the closing path as well, including programmatic navigation.
      draft.capture=save;
    },{
      onMinimize(close){if(!draft.busy){draft.capture?.();close('minimize');}},
      onRequestClose(close){
        if(draft.busy)return;
        draft.capture?.();
        const dirty=draft.title.trim()||draft.items.some(x=>x.trim())||draft.mode!=='shared';
        if(dirty&&!confirm('Удалить черновик списка?'))return;
        if(creationDraft===draft)creationDraft=null;
        close('discard');
      },
      onClosed(reason){
        if(creationDraft===draft&&reason!=='sent'&&reason!=='discard')draft.capture?.();
        draft.capture=null;draft.dialog=null;syncDraftDock();
      }
    });
    draft.dialog=dialog;
    syncDraftDock();
  }
  function attachments(roomId,input,fileInput,anchor,group230=null){
    let ctx;try{ctx=group230?{group230,view:{context:{signal:group230.signal}}}:context(roomId);}catch{return;}
    const existing=document.querySelector('dialog.fp-attachments211[open]');
    if(existing){backDialogs192.get(existing)?.();return;}
    if(!input||!fileInput||!anchor)return;
    modal(ctx,'Вложения',(panel,err,close)=>{
      const choose=(label,icon,action)=>{
        const b=button(label,()=>{if(!current(ctx))return;close();action();});
        b.classList.add('fp-attachment211-row');b.prepend(window.FPFiles211.icon(icon));panel.append(b);
      };
      if(!group230||group230.allowed('photo_video'))choose('Фото или видео','photo',()=>input.click());
      if(!group230||group230.allowed('files'))choose('Файл','file',()=>fileInput.click());
      if(group230){if(group230.location)choose('Геопозиция','location',group230.location);if(group230.checklist)choose('Список','list',group230.checklist);}
      else{if(window.FPLocation194)choose('Геопозиция','location',()=>window.FPLocation194.create(roomId));choose('Список','list',()=>create(roomId));}
    },{compactAnchor:anchor});
  }
  function editItem(rec,item,text){
    modal(rec.ctx,item?'Редактировать пункт':'Добавить пункт',(panel,err,close)=>{
      const input=field(text||'','Текст пункта');
      const submit=button('Сохранить',async()=>{
        if(submit.disabled)return;
        const value=input.value.trim();if(!value){err.textContent='Введите текст';return;}
        submit.disabled=true;
        try{
          const encrypted=await enc(rec.ctx,value);
          if(item){const latest=rec.data?.items.find(i=>i.id===item.id);if(!latest||latest.ciphertext!==item.ciphertext||latest.iv!==item.iv)throw new Error('Пункт изменён другим участником. Откройте его заново.');}
          const op=item?{op:'edit',itemId:item.id,...encrypted}:{op:'add',item:{id:crypto.randomUUID(),...encrypted}};
          await mutate(rec,op);close();
        }catch(e){if(current(rec.ctx))err.textContent=e.message;}
        finally{submit.disabled=false;}
      });
      panel.append(input,submit);
    });
  }
  async function mutate(rec,operation){
    if(rec.busy||!rec.data||!current(rec.ctx))throw new Error('Список занят или чат изменился');
    rec.busy=true;
    const revision=rec.data.revision;
    rec.root.setAttribute('aria-busy','true');
    try{
      const data=await api(rec.ctx,rec.id,'PATCH',{revision,operation});
      await paint(rec,data.checklist);
    }catch(e){
      if(e.status===409)await refresh(rec);
      throw e;
    }finally{rec.busy=false;rec.root.removeAttribute('aria-busy');}
  }
  function act(rec,op){void mutate(rec,op).catch(e=>{if(current(rec.ctx))alert(e.message);});}
  async function paint(rec,data){
    if(!current(rec.ctx)||!data||data.revision<Math.max(rec.data?.revision??-1,rec.pendingRevision??-1))return;
    rec.pendingRevision=data.revision;
    const ticket=++rec.paintTicket;
    const texts=await Promise.all(data.items.map(item=>(rec.ctx.group230?rec.ctx.group230.decrypt('checklist',item):decryptRoomText(rec.ctx.roomId,item)).catch(()=>null)));
    if(ticket!==rec.paintTicket||!current(rec.ctx)||data.revision<(rec.data?.revision??-1))return;
    rec.data=data;rec.texts=texts;
    renderChecklist(rec);
  }
  function renderChecklist(rec){
    cancelReorder192(rec.root);
    if(!current(rec.ctx)||!rec.data)return;
    const data=rec.data,texts=rec.texts;
    const own=rec.ctx.group230?data.own===true:Number(state.me?.id)===Number(data.authorId);
    const canToggle=rec.ctx.group230?data.canToggle&&rec.ctx.group230.allowed('checklist'):own||data.mode!=='personal';
    const canEdit=rec.ctx.group230?data.canEdit&&rec.ctx.group230.allowed('checklist'):own||data.mode==='public';
    if(!canEdit)rec.editing=false;
    const editing=canEdit&&rec.editing;
    rec.root.classList.toggle('fp-checklist-editing189',Boolean(editing));
    rec.headerButton.hidden=!canEdit;
    rec.headerButton.disabled=!canEdit;
    rec.headerButton.textContent=editing?'✓':'✎';
    rec.headerButton.title=editing?'Готово':'Редактировать список';
    rec.headerButton.setAttribute('aria-label',rec.headerButton.title);
    rec.headerButton.setAttribute('aria-pressed',String(Boolean(editing)));
    const done=data.items.filter(i=>i.checked).length;
    const body=el('div','fp-checklist-list189');
    const progress=el('progress','fp-checklist-progress189');progress.max=Math.max(1,data.items.length);progress.value=done;
    progress.setAttribute('aria-label','Выполнение списка');
    body.append(el('small','fp-checklist-status189',done+' из '+data.items.length+' · '+(modes[data.mode]||data.mode)),progress);
    const rows=el('div','fp-checklist-items189');
    data.items.forEach((item,index)=>{
      const row=el('div','fp-checklist-item189');row.dataset.itemId=item.id;const label=el('label','fp-checklist-label189');
      const check=el('input');check.type='checkbox';check.checked=item.checked;check.disabled=!canToggle;
      check.addEventListener('change',()=>{const target=check.checked;check.checked=item.checked;act(rec,{op:'toggle',itemId:item.id,checked:target});});
      const contents=el('span','fp-checklist-item-text189');const text=el('span',item.checked?'fp-checklist-done189':'',texts[index]??'Пункт недоступен');
      contents.append(text);
      if(item.checked&&item.completedBy)contents.append(el('small','fp-checklist-actor189',item.completedBy.name||'Участник'));
      label.append(check,contents);row.append(label);
      if(editing){
        const tools=el('div','fp-checklist-tools189');
        const edit=button('✎',()=>editItem(rec,item,texts[index]));edit.disabled=texts[index]===null;edit.title='Редактировать';
        const remove=button('✕',()=>{if(confirm('Удалить пункт?'))act(rec,{op:'remove',itemId:item.id});});remove.title='Удалить';remove.classList.add('fp-checklist-danger189');
        const handle=reorderHandle192(row,rows,()=>!rec.busy&&rec.editing&&current(rec.ctx)&&rec.data===data,(moved,list,originalNext)=>{
          const beforeId=moved.nextElementSibling?.dataset.itemId??null;
          void mutate(rec,{op:'move',itemId:item.id,beforeId}).catch(e=>{
            if(list.isConnected&&moved.parentElement===list&&rec.data===data)restoreOrder192({row:moved,list,originalNext});
            if(current(rec.ctx))alert(e.message);
          });
        });
        tools.append(edit,handle,remove);row.append(tools);
      }
      rows.append(row);
    });
    body.append(rows);
    if(editing)body.append(button('+ Добавить пункт',()=>editItem(rec,null,'')));
    if(editing&&own){const select=selectMode(data.mode);select.setAttribute('aria-label','Изменить права доступа');select.addEventListener('change',()=>{const next=select.value;select.value=data.mode;act(rec,{op:'mode',mode:next});});body.append(select);}
    rec.root.replaceChildren(body);
  }
  async function refresh(rec){
    if(!current(rec.ctx))return;
    try{const data=await api(rec.ctx,rec.id);await paint(rec,data.checklist);}
    catch(e){if(current(rec.ctx)&&!rec.data){const retry=button('Повторить загрузку',()=>void refresh(rec));rec.root.replaceChildren(el('small','',e.message),retry);}}
  }
  function mount(row,roomId,message,group230=null){
    if(message.type!=='checklist')return;
    let ctx;try{ctx=context(roomId,group230);}catch{return;}
    const root=el('div','fp-checklist189');root.dataset.checklistId=String(message.id);
    root.append(el('small','','Загрузка списка…'));
    for(const event of ['click','pointerdown','touchstart','contextmenu'])root.addEventListener(event,e=>e.stopPropagation());
    const bubble=row.querySelector('.bubble');
    if(!bubble)return;
    const title=bubble.querySelector('.message-text');
    if(!title)return;
    const header=el('div','fp-checklist-titlebar189');
    const toggle=button('✎',()=>{
      if(!rec.data||rec.busy||!current(ctx))return;
      if(ctx.group230?(!rec.data.canEdit||!ctx.group230.allowed('checklist')):Number(state.me?.id)!==Number(rec.data.authorId)&&rec.data.mode!=='public')return;
      rec.editing=!rec.editing;renderChecklist(rec);
    });
    toggle.classList.add('fp-checklist-edit-toggle189');
    toggle.hidden=true;toggle.disabled=true;
    toggle.title='Редактировать список';toggle.setAttribute('aria-label',toggle.title);
    for(const event of ['pointerdown','touchstart','contextmenu'])toggle.addEventListener(event,e=>e.stopPropagation());
    bubble.insertBefore(header,title);header.append(title,toggle);
    bubble.insertBefore(root,bubble.querySelector('.meta'));
    const rec={root,ctx,headerButton:toggle,id:Number(message.id),data:null,texts:[],editing:false,paintTicket:0,busy:false};
    records.set(root,rec);void refresh(rec);
  }
  function refreshMounted(id=null){
    document.querySelectorAll('.fp-checklist189').forEach(root=>{
      const rec=records.get(root);if(rec&&(!id||rec.id===Number(id)))void refresh(rec);
    });
  }
  function ingest(payload){
    if(payload?.type!=='checklist:update')return false;
    if(String(payload.roomId)===String(state.roomId))refreshMounted(payload.messageId);
    window.FPRoomMedia191?.invalidate(payload.roomId);
    return true;
  }
  window.FPChecklist189=Object.freeze({attachments,create,mount,ingest,refreshMounted,refreshGroup(row){const rec=records.get(row.querySelector('.fp-checklist189'));if(rec?.ctx.group230)void refresh(rec);},backDialog(d){const back=backDialogs192.get(d);if(!d?.open||!back)return false;back();return true;}});
  window.addEventListener('fpchat:account-change',()=>{if(creationDraft?.group230&&!creationDraft.group230.alive()){creationDraft=null;syncDraftDock();}});
  window.addEventListener('fpchat:boot-ready',()=>{try{window.FPRuntime?.registerOwner?.('checklist189',{role:'checklist-state-ui',mode:'active-owner',owns:'mounted checklist state, encrypted item operations, creation dialog and RAM-only draft'});}catch{}},{once:true});
})();
