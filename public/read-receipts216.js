/* Presentation only. Existing message renderer and scroll owner keep control.
 * No read timestamps are persisted; only visible outgoing rows request them. */
(()=>{
  'use strict';
  if(window.FPRead216)return;
  const nodes=new WeakMap(),observed=new Set(),pending=new Set();
  let timer=0,epoch=0,modal=null,always=false,controller=null,activeRoom='';
  const enabled=()=>window.FPAppearance215?.prefs().alwaysRead===true;
  const current=()=>typeof state!=='undefined'?String(state.roomId||''):'';
  const statusOf=node=>['delivered','read'].includes(node?.dataset.status)?node.dataset.status:null;
  const receiptRows='#messages .msg.mine:is([data-status=read],[data-status=delivered])';
  const valid=b=>b?.node.isConnected&&current()===b.room&&nodes.get(b.node)===b&&statusOf(b.node)===b.status&&!!b.status&&b.node.classList.contains('mine');
  const wants=b=>!document.hidden&&valid(b)&&(b.open||always&&b.visible);
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  const displayTime=at=>{const d=new Date(at);if(!at||!Number.isFinite(d.getTime()))return '';return d.toDateString()===new Date().toDateString()?d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):d.toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});};
  function line(b){
    let n=b.node.querySelector('.fp-read216-line');
    if(!n){n=el('button','fp-read216-line');n.type='button';n.hidden=true;n.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(valid(b)&&b.data?.group)openDetails(b);});b.node.querySelector('.bubble')?.append(n);}
    return n;
  }
  function paint(b,error=false){
    if(!valid(b))return;
    const n=line(b),d=b.data,show=b.open||always;
    if(!show){n.hidden=true;n.textContent='';return;}
    if(error){n.hidden=!b.open;n.textContent='Не удалось получить время';n.disabled=true;return;}
    if(!d){n.hidden=!b.open;n.textContent='Загрузка…';n.disabled=true;return;}
    if(b.status==='delivered'){
      const time=displayTime(d.deliveredAt);
      n.textContent=time?'Доставлено '+(time.includes(':')&&!time.includes(' ')?'в ':'')+time:'Время доставки недоступно';
      n.hidden=!(b.open||always&&time);n.disabled=true;return;
    }
    if(d.group){n.textContent='Прочитали '+d.count+' из '+d.total;n.disabled=false;n.hidden=false;return;}
    const first=d.readers?.[0],time=displayTime(first?.readAt);
    n.textContent=time?'Прочитано '+(time.includes(':')&&!time.includes(' ')?'в ':'')+time:first?.hidden?'Время прочтения скрыто':'Время прочтения недоступно';
    n.hidden=!(b.open||always&&time);n.disabled=true;
  }
  function closeDetails(){if(!modal)return false;modal.root.remove();modal.release?.();modal=null;return true;}
  function openDetails(b){
    if(!valid(b)||!b.data?.group)return false;
    closeDetails();const root=el('div','fp-read216-overlay'),sheet=el('section','fp-read216-sheet');
    root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Прочитали');
    const head=el('header','fp-read216-head'),title=el('strong','', 'Прочитали '+b.data.count+' из '+b.data.total),close=el('button','fp-read216-close','×');close.type='button';close.setAttribute('aria-label','Закрыть');close.onclick=closeDetails;head.append(title,close);sheet.append(head);
    for(const reader of b.data.readers){const row=el('div','fp-read216-reader'),avatar=el('span','fp-read216-face');
      // Group-ready participant binding uses the existing scoped avatar owner.
      window.FPChatAvatars206?.mountRoom(avatar,b.room,reader.displayName,false,reader.participantId);
      row.append(avatar,el('span','',reader.displayName),el('small','',displayTime(reader.readAt)||(reader.hidden?'Скрыто':'Недоступно')));sheet.append(row);}
    root.append(sheet);document.body.append(root);root.onclick=e=>{if(e.target===root)closeDetails();};modal={root,b,release:window.FPLayer173?.claim('modal','read216')};return true;
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries){const b=nodes.get(entry.target);if(!b)continue;if(!valid(b)){observer.unobserve(entry.target);observed.delete(entry.target);continue;}b.visible=entry.isIntersecting;if(always&&b.visible&&!b.data&&!b.loading)queue(b);}
  },{rootMargin:'60px'}):null;
  function queue(b){if(!wants(b)||b.loading)return;pending.add(b);if(!timer)timer=setTimeout(flush,45);}
  async function flush(){
    timer=0;if(controller)return;
    const room=current(),list=[...pending].filter(wants).slice(0,80);for(const b of list)pending.delete(b);
    for(const b of [...pending])if(!wants(b))pending.delete(b);
    if(!list.length)return;
    const info=STORAGE.get(STORAGE.roomState(room));if(!info?.deviceId)return;
    const revision=epoch,request=new AbortController(),statuses=new Map(list.map(b=>[b,b.status]));controller=request;list.forEach(b=>b.loading=true);
    try{
      const url='/api/rooms/'+encodeURIComponent(room)+'/read216?'+new URLSearchParams({deviceId:info.deviceId,ids:list.map(b=>b.id).join(',')});
      const r=await fetch(url,{cache:'no-store',signal:request.signal}),data=await r.json();if(!r.ok||!data.ok)throw Error('read');
      if(epoch!==revision||room!==current())return;
      for(const b of list)if(valid(b)&&b.status===statuses.get(b)){const item=data.messages?.[b.id];b.data=item?.status===b.status?item:{status:b.status,group:false,readers:[]};paint(b);if(modal?.b===b){const show=b.data.group;closeDetails();if(show)openDetails(b);}}
    }catch{if(!request.signal.aborted&&revision===epoch)for(const b of list)if(valid(b)&&b.status===statuses.get(b))paint(b,true);}
    finally{
      list.forEach(b=>{b.loading=false;if((revision!==epoch||b.status!==statuses.get(b))&&wants(b))pending.add(b);});
      if(controller===request)controller=null;if(pending.size&&!timer)timer=setTimeout(flush,45);
    }
  }
  function switchRoom(room){
    if(activeRoom===room)return;
    activeRoom=room;epoch++;controller?.abort();pending.clear();closeDetails();observer?.disconnect();observed.clear();
  }
  function mount(node,room=current()){
    if(!node?.classList.contains('mine'))return;
    switchRoom(room);
    const id=Number(node.dataset.messageId),meta=node.querySelector('.meta');
    const status=statusOf(node);
    let b=nodes.get(node);
    if(!meta||!Number.isSafeInteger(id)||id<=0||!status){if(b){node.querySelector('.fp-read216-line')?.remove();observer?.unobserve(node);observed.delete(node);nodes.delete(node);}return;}
    if(!b||b.id!==id||b.room!==room){b={node,id,room,status,open:false,visible:!observer,data:null,loading:false};nodes.set(node,b);}
    else if(b.status!==status){b.status=status;b.data=null;if(modal?.b===b)closeDetails();}
    // The legacy renderer owns time and status, replace only the existing
    // double-check after each update. Avoid nested buttons/cloned listeners.
    const old=meta.querySelector('.fp-read216-trigger');
    if(!old){const tick=Array.from(meta.children).find(n=>['read','delivered'].includes(n.dataset?.fpReceipt230)||n.textContent==='✓✓');
      if(tick){const button=el('button','fp-read216-trigger');button.type='button';button.innerHTML=window.FPChatPresentation230.icon('read');button.onclick=e=>{e.preventDefault();e.stopPropagation();if(!valid(b))return;if(always&&b.status==='read'&&b.data?.group){openDetails(b);return;}b.open=!b.open;if(!b.open&&!always)b.data=null;paint(b);if(wants(b)&&!b.data)queue(b);};tick.replaceWith(button);}}
    meta.querySelector('.fp-read216-trigger')?.setAttribute('aria-label',status==='read'?'Время прочтения':'Время доставки');
    for(const n of observed)if(!n.isConnected){observer?.unobserve(n);observed.delete(n);}
    if(always){if(!observed.has(node)){observed.add(node);observer?.observe(node);}if(b.visible&&!b.data)queue(b);}
    if(wants(b)&&!b.data)queue(b);
    if(b.open||always)paint(b);
  }
  function invalidate(payload){
    if(payload?.roomId!==current())return false;
    epoch++;controller?.abort();pending.clear();closeDetails();
    for(const node of document.querySelectorAll(receiptRows)){
      const b=nodes.get(node);if(!b)continue;
      if(!payload.messageId||b.id===Number(payload.messageId)){b.data=null;paint(b);}
      if(wants(b)&&!b.data)queue(b);
    }
    return true;
  }
  function syncPreference(){
    const next=enabled();if(next===always)return;always=next;
    for(const node of document.querySelectorAll(receiptRows)){
      mount(node);const b=nodes.get(node);if(!b)continue;
      if(!always){b.visible=!observer;observer?.unobserve(node);observed.delete(node);if(!b.open)b.data=null;}
      paint(b);
    }
  }
  window.addEventListener('fpchat:appearance215',syncPreference);
  window.addEventListener('online',()=>invalidate({roomId:current()}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)invalidate({roomId:current()});else{epoch++;controller?.abort();closeDetails();for(const node of document.querySelectorAll('#messages .msg.mine')){const b=nodes.get(node);if(b){b.data=null;paint(b);}}}});
  window.addEventListener('fpchat:account-change',()=>switchRoom(''));
  always=enabled();window.FPRead216=Object.freeze({mount,invalidate,back:closeDetails,leave:()=>switchRoom('')});
})();
