/* Build 189.1: checklist UI and server synchronization owner. */
(function(){
  'use strict';
  const records=new WeakMap();
  const modes={personal:'Личный',shared:'Совместный',public:'Общий'};
  function el(tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function button(text,fn){
    const b=el('button','fp-checklist-button189',text);
    b.type='button';b.addEventListener('click',e=>{e.stopPropagation();fn(e);});return b;
  }
  function field(value='',placeholder=''){
    const node=el('input','fp-checklist-input189');node.value=value;node.placeholder=placeholder;node.maxLength=1000;return node;
  }
  function selectMode(value){
    const s=el('select','fp-checklist-input189');
    for(const [id,name] of Object.entries(modes)){const o=el('option','',name);o.value=id;s.append(o);}
    s.value=value;return s;
  }
  function context(roomId){
    const view=captureRoomView170();
    if(String(view.roomId)!==String(roomId)||!isRoomViewCurrent170(view))throw new Error('Чат изменился');
    const deviceId=STORAGE.get(STORAGE.roomState(roomId))?.deviceId;
    if(!deviceId)throw new Error('Нет доступа к чату');
    return {roomId,view,deviceId};
  }
  function current(ctx){return isRoomViewCurrent170(ctx.view);}
  function endpoint(ctx,id){return '/api/rooms/'+encodeURIComponent(ctx.roomId)+(id?'/messages/'+id+'/checklist':'/checklists');}
  async function api(ctx,id,method='GET',body){
    const url=endpoint(ctx,id)+(method==='GET'?'?deviceId='+encodeURIComponent(ctx.deviceId):'');
    const response=await fetch(url,{method,cache:'no-store',signal:ctx.view.context?.signal,headers:method==='GET'?undefined:{'Content-Type':'application/json'},body:method==='GET'?undefined:JSON.stringify({...body,deviceId:ctx.deviceId})});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw Object.assign(new Error(data?.code==='CHECKLIST_REVISION_CONFLICT'?'Список изменился. Повторите действие.':data?.error||'Ошибка чек-листа'),{status:response.status,code:data?.code});
    return data;
  }
  async function enc(ctx,value){
    const key=await getRoomKey(ctx.roomId);
    if(!key||!current(ctx))throw new Error('Ключ чата недоступен');
    return encryptText(value,key);
  }
  function modal(ctx,title,build){
    if(!current(ctx))return;
    const d=el('dialog','fp-checklist-dialog189');
    d.setAttribute('aria-modal','true');
    const release=window.FPLayer173?.claim?.('modal','checklist189-'+crypto.randomUUID());
    const panel=el('div','fp-checklist-panel189');
    const head=el('div','fp-checklist-head189');head.append(el('strong','',title),button('✕',()=>d.close()));panel.append(head);
    const err=el('div','fp-checklist-error189');err.setAttribute('role','alert');
    const close=()=>{if(d.open)d.close();else d.remove();};
    d.addEventListener('close',()=>{ctx.view.context?.signal?.removeEventListener('abort',close);release?.();d.remove();},{once:true});
    ctx.view.context?.signal?.addEventListener('abort',close,{once:true});
    build(panel,err,close);
    panel.append(err);d.append(panel);document.body.append(d);d.showModal();
  }
  function create(roomId){
    let ctx;try{ctx=context(roomId);}catch(e){return alert(e.message);}
    const clientMessageId=crypto.randomUUID();
    modal(ctx,'Новый чек-лист',(panel,err,close)=>{
      const name=field('','Название');name.setAttribute('aria-label','Название списка');
      const list=el('div','fp-checklist-list189');
      function add(){
        if(list.children.length>=100)return;
        const row=el('div','fp-checklist-row189');const input=field('','Пункт');
        input.setAttribute('aria-label','Пункт списка');
        row.append(input,button('↑',()=>{if(row.previousElementSibling)list.insertBefore(row,row.previousElementSibling);}),button('↓',()=>{if(row.nextElementSibling)list.insertBefore(row.nextElementSibling,row);}),button('✕',()=>row.remove()));
        list.append(row);return input;
      }
      add();
      const mode=selectMode('shared');mode.setAttribute('aria-label','Права доступа');
      const submit=button('Отправить',async()=>{
        if(submit.disabled)return;
        const title=name.value.trim(), texts=Array.from(list.querySelectorAll('input')).map(x=>x.value.trim()).filter(Boolean);
        if(!title||!texts.length){err.textContent='Введите название и хотя бы один пункт';return;}
        submit.disabled=true;err.textContent='';
        try{
          const run=async()=>{
            const encryptedTitle=await enc(ctx,title);
            const items=await Promise.all(texts.map(async text=>({id:crypto.randomUUID(),...await enc(ctx,text)})));
            return api(ctx,null,'POST',{title:encryptedTitle,items,mode:mode.value,clientMessageId});
          };
          const result=await (window.FPSendManager177?.dispatch?window.FPSendManager177.dispatch(run):run());
          if(!result?.message)throw new Error('Отправка не подтверждена');
          if(current(ctx))await processStableIncomingMessage(ctx.roomId,result.message,ctx.deviceId,{notify:false});
          close();
        }catch(e){if(current(ctx))err.textContent=e.message||'Ошибка отправки';}
        finally{submit.disabled=false;}
      });
      panel.append(name,list,button('+ Добавить пункт',()=>add()?.focus()),el('div','','Права доступа'),mode,el('small','','Личный: только автор. Совместный: участники отмечают. Общий: участники также редактируют.'),submit);
    });
  }
  function attachments(roomId,input){
    let ctx;try{ctx=context(roomId);}catch{return;}
    modal(ctx,'Вложения',(panel,err,close)=>{
      panel.append(button('Фото и файлы',()=>{close();input.click();}),button('Чек-лист',()=>{close();create(roomId);}));
    });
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
    const texts=await Promise.all(data.items.map(item=>decryptRoomText(rec.ctx.roomId,item).catch(()=>null)));
    if(ticket!==rec.paintTicket||!current(rec.ctx)||data.revision<(rec.data?.revision??-1))return;
    rec.data=data;
    const own=Number(state.me?.id)===Number(data.authorId);
    const canToggle=own||data.mode!=='personal';
    const canEdit=own||data.mode==='public';
    const done=data.items.filter(i=>i.checked).length;
    const body=el('div','fp-checklist-list189');
    const progress=el('progress','fp-checklist-progress189');progress.max=Math.max(1,data.items.length);progress.value=done;
    progress.setAttribute('aria-label','Выполнение списка');
    body.append(el('small','',done+' из '+data.items.length+' · '+(modes[data.mode]||data.mode)),progress);
    const rows=el('div','fp-checklist-items189');
    data.items.forEach((item,index)=>{
      const row=el('div','fp-checklist-item189');const label=el('label','fp-checklist-label189');
      const check=el('input');check.type='checkbox';check.checked=item.checked;check.disabled=!canToggle;
      check.addEventListener('change',()=>{const target=check.checked;check.checked=item.checked;act(rec,{op:'toggle',itemId:item.id,checked:target});});
      const contents=el('span','');const text=el('span',item.checked?'fp-checklist-done189':'',texts[index]??'Пункт недоступен');
      contents.append(text);
      if(item.checked&&item.completedBy)contents.append(el('small','fp-checklist-actor189',item.completedBy.name||'Участник'));
      label.append(check,contents);row.append(label);
      if(canEdit){
        const tools=el('div','fp-checklist-tools189');
        const edit=button('✎',()=>editItem(rec,item,texts[index]));edit.disabled=texts[index]===null;edit.title='Редактировать';
        const up=button('↑',()=>act(rec,{op:'move',itemId:item.id,beforeId:data.items[index-1]?.id}));up.disabled=index===0;up.title='Выше';
        const down=button('↓',()=>act(rec,{op:'move',itemId:item.id,beforeId:data.items[index+2]?.id??null}));down.disabled=index===data.items.length-1;down.title='Ниже';
        const remove=button('✕',()=>{if(confirm('Удалить пункт?'))act(rec,{op:'remove',itemId:item.id});});remove.title='Удалить';
        tools.append(edit,up,down,remove);row.append(tools);
        row.draggable=true;
        row.addEventListener('dragstart',e=>{e.stopPropagation();rec.dragId=item.id;e.dataTransfer.setData('text/plain',item.id);e.dataTransfer.effectAllowed='move';});
        row.addEventListener('dragend',()=>{rec.dragId=null;});
        row.addEventListener('dragover',e=>{if(rec.dragId){e.preventDefault();e.stopPropagation();}});
        row.addEventListener('drop',e=>{if(!rec.dragId)return;e.preventDefault();e.stopPropagation();const id=rec.dragId;rec.dragId=null;if(id!==item.id){const rect=row.getBoundingClientRect();const before=e.clientY>rect.top+rect.height/2?(data.items[index+1]?.id??null):item.id;act(rec,{op:'move',itemId:id,beforeId:before});}});
      }
      rows.append(row);
    });
    body.append(rows);
    if(canEdit)body.append(button('+ Добавить пункт',()=>editItem(rec,null,'')));
    if(own){const select=selectMode(data.mode);select.setAttribute('aria-label','Изменить права доступа');select.addEventListener('change',()=>{const next=select.value;select.value=data.mode;act(rec,{op:'mode',mode:next});});body.append(select);}
    rec.root.replaceChildren(body);
  }
  async function refresh(rec){
    if(!current(rec.ctx))return;
    try{const data=await api(rec.ctx,rec.id);await paint(rec,data.checklist);}
    catch(e){if(current(rec.ctx)&&!rec.data){const retry=button('Повторить загрузку',()=>void refresh(rec));rec.root.replaceChildren(el('small','',e.message),retry);}}
  }
  function mount(row,roomId,message){
    if(message.type!=='checklist')return;
    let ctx;try{ctx=context(roomId);}catch{return;}
    const root=el('div','fp-checklist189');root.dataset.checklistId=String(message.id);
    root.append(el('small','','Загрузка списка…'));
    for(const event of ['click','pointerdown','touchstart','contextmenu'])root.addEventListener(event,e=>e.stopPropagation());
    const bubble=row.querySelector('.bubble');
    if(!bubble)return;
    bubble.insertBefore(root,bubble.querySelector('.meta'));
    const rec={root,ctx,id:Number(message.id),data:null,paintTicket:0,busy:false,dragId:null};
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
    return true;
  }
  window.FPChecklist189=Object.freeze({attachments,mount,ingest,refreshMounted});
  window.addEventListener('fpchat:boot-ready',()=>{try{window.FPRuntime?.registerOwner?.('checklist189',{role:'checklist-state-ui',mode:'active-owner',owns:'mounted checklist state, encrypted item operations and creation dialog'});}catch{}},{once:true});
})();
