/* Room info / catalog view. Media transport stays with FPMediaManager177 + FPNetwork171. */
(()=>{
'use strict';
let active=null;
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const button=(label,fn)=>{const b=el('button','',label);b.type='button';b.onclick=fn;return b;};
function live(a){return active===a&&isRoomViewCurrent170(a.view)&&!a.controller.signal.aborted;}
function clearPage(a){a.pageController?.abort();a.observer?.disconnect();a.content.replaceChildren();for(const u of a.urls)URL.revokeObjectURL(u);a.urls.clear();}
function close(){const a=active;if(!a)return;active=null;clearTimeout(a.refreshTimer);a.controller.abort();clearPage(a);a.release?.();a.root.remove();a.trigger?.focus({preventScroll:true});}
async function thumb(a,item,img,signal){
 try{const deviceId=STORAGE.get(STORAGE.roomState(a.room))?.deviceId,key=await getRoomKey(a.room);
 const blob=await readEncryptedMedia174('/api/media/'+encodeURIComponent(item.public_id)+'/thumb?deviceId='+encodeURIComponent(deviceId),'image/webp',key,{signal,fpConsumer186:'library-thumb'});
 if(!live(a)||signal.aborted||!img.isConnected)return;
 const url=URL.createObjectURL(blob);a.urls.add(url);img.src=url;
 }catch{if(live(a)&&!signal.aborted&&img.isConnected)img.alt='Нет превью';}
}
async function jumpGIF(a,id){
 if(!live(a))return;
 const view=a.view;close();await findAndFocusReplyMessage(Number(id));
 if(!isRoomViewCurrent170(view))return;
 const row=findMessageElement(id);
 if(row?.isConnected)window.FPMessageContext216?.openForMessage(row,row.querySelector('.media-tile')||row.querySelector('.fp223-external-frame')||row);
}
async function externalThumb(a,item,img,signal){
 if(!window.FPExpressions221?.autoloadGIF()||signal.aborted)return;
 try{
  const data=await window.FPExpressions221.lookupExternal(a.view,item.slug);
  if(!live(a)||signal.aborted||!img.isConnected)return;
  // Direct provider rendition, no proxy or persistent media cache.
  const url=window.FPExpressions221.rendition(data,'sm','jpg')||(window.FPExpressions221.autoplay()?window.FPExpressions221.rendition(data,'sm','gif'):null);
  if(url){img.referrerPolicy='no-referrer';img.src=url;}
 }catch{}
}
function jump(a,id){if(!live(a))return;close();void findAndFocusReplyMessage(Number(id));}
async function load(a,cursor=null,preserve=false){
 if(!live(a))return;
 const savedTop=preserve?a.content.scrollTop:0;clearPage(a);const pc=new AbortController();a.pageController=pc;const signal=pc.signal;
 a.cursor=cursor;a.next=null;a.content.append(el('div','fp-media191-status','Загрузка…'));a.prev.disabled=true;a.more.disabled=true;
 try{
 const data=await FPMediaManager177.libraryPage(a.room,{kind:a.kind,limit:60,...(cursor?{cursor}: {})},signal);
 if(!live(a)||signal.aborted)return;
 a.content.replaceChildren();a.next=data.hasMore?data.nextCursor:null;
 a.prev.disabled=!a.stack.length;a.more.disabled=!a.next;
 a.pageLabel.textContent='Страница '+(a.stack.length+1);
 if(!data.items.length){a.content.append(el('div','fp-media191-status',a.kind==='gif'&&a.next?'В этой части истории нет GIF. Можно посмотреть более старые сообщения.':'Здесь пока ничего нет'));return;}
 if(a.kind==='gif'){
   const pending=[];
   for(const [source,label] of [['local','GIF из чата'],['klipy','KLIPY']]){
     const items=data.items.filter(i=>i.source===source);if(!items.length)continue;
     a.content.append(el('h3','fp-media191-month',label));const grid=el('div','fp-media191-grid fp-media227-gif-grid');a.content.append(grid);
     for(const item of items){
       const b=button('',()=>void jumpGIF(a,item.message_id));b.className='fp-media191-tile fp-media227-gif-tile';b.dataset.messageId=String(item.message_id);b.setAttribute('aria-label','Перейти к GIF в чате');
       b.oncontextmenu=e=>{e.preventDefault();void jumpGIF(a,item.message_id);};
       const img=el('img');img.alt='';img.draggable=false;img.decoding='async';img.hidden=true;img.onload=()=>{if(live(a)&&!signal.aborted)img.hidden=false;};
       b.append(el('span','fp-media227-gif-label','GIF'),img);grid.append(b);pending.push([img,item]);
     }
   }
   // Observe the tile, not the initially hidden image.
   const byTile=new Map(pending.map(([img,item])=>[img.parentElement,[img,item]]));
   a.observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;a.observer?.unobserve(entry.target);const [img,item]=byTile.get(entry.target)||[];if(item)void (item.source==='klipy'?externalThumb(a,item,img,signal):thumb(a,item,img,signal));}},{root:a.content,rootMargin:'120px'});
   for(const [b] of byTile)a.observer.observe(b);
   a.content.scrollTop=savedTop;return;
 }
 const visual=['media','image','video'].includes(a.kind);
 let group=null,month=null;const pending=[];
 for(const item of data.items){
  if(!live(a)||signal.aborted)return;
  const date=String(item.created_at||'').slice(0,7);
  if(date!==month||!group){month=date;const label=date?new Date(date+'-01T12:00:00').toLocaleDateString('ru-RU',{month:'long',year:'numeric'}):'';a.content.append(el('h3','fp-media191-month',label));group=el('div',visual?'fp-media191-grid':'fp-media191-list');a.content.append(group);}
  if(visual){
    const b=button('',()=>{if(live(a))openMediaViewer([item],0);});b.className='fp-media191-tile';b.setAttribute('aria-label',item.media_kind==='video'?'Открыть видео':'Открыть фото');
    const img=el('img');img.alt='';img.draggable=false;img.decoding='async';b.append(img);pending.push([img,item]);
    if(item.media_kind==='video')b.append(el('span','fp-media191-duration','▶ '+Math.round(Number(item.duration_seconds)||0)+' с'));
    group.append(b);
  }else{
    let title='Голосовое сообщение';
    if(a.kind==='checklist'){try{title=await decryptText(item.iv,item.ciphertext,a.view.key);}catch{title='Список';}}
    if(a.kind==='file')title=await window.FPFiles211.filename(item,a.view.key);
    if(!live(a)||signal.aborted)return;
    const b=button('',()=>jump(a,item.message_id));b.className='fp-media191-row';
    b.append(el('strong','',title),el('small','',[item.sender_name,a.kind==='checklist'?item.checked+'/'+item.total+' выполнено':a.kind==='file'?window.FPFiles211.size(item.size_bytes):Math.round(Number(item.duration_seconds)||0)+' с'].filter(Boolean).join(' · ')));
    group.append(b);
  }
 }
 if(pending.length){
   const items=new Map(pending);a.observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;a.observer?.unobserve(entry.target);const item=items.get(entry.target);if(item)void thumb(a,item,entry.target,signal);}}, {root:a.content,rootMargin:'180px'});
   for(const [img] of pending)a.observer.observe(img);
 }
 a.content.scrollTop=savedTop;
 }catch(e){if(!live(a)||signal.aborted)return;a.content.replaceChildren(el('div','fp-media191-status','Не удалось загрузить медиатеку'),button('Повторить',()=>void load(a,cursor)));a.prev.disabled=!a.stack.length;}
}
function open(room,initialKind='media'){
 if(String(state.roomId)!==String(room)||chatViewReadyRoomId!==room)return;
 close();const view=captureRoomView170(),root=el('section','fp-room-media191');root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Информация о чате');
 const head=el('header','fp-media191-head'),back=button('‹ Назад',close),title=el('strong','',state.roomNames[room]||'Комната '+shortId(room));head.append(back,title);
 const info=el('div','fp-media191-summary');info.append(el('div','fp-media191-avatar',title.textContent.slice(0,1)),el('h2','',title.textContent),el('small','',document.getElementById('presenceLine')?.textContent||''));
 const policy=state.chats.find(c=>c.roomId===room);
 if(policy?.mode206?.startsWith('private')){
   const sync=policy.mode206==='private'?'Без синхронизации':'С синхронизацией';
   const until=policy.expires206?' · Удаление '+new Date(policy.expires206).toLocaleString('ru-RU'):'';
   info.append(el('small','','Приватная комната · '+sync+until));
 }
 const tabs=el('nav','fp-media191-tabs'),content=el('div','fp-media191-content'),footer=el('footer','fp-media191-footer'),label=el('span','','Страница 1');
 const a={room,view,root,content,kind:initialKind==='image'?'image':'media',cursor:null,next:null,stack:[],urls:new Set(),controller:new AbortController(),trigger:document.getElementById('roomInfo191'),pageLabel:label,release:null};
 a.prev=button('‹ Новее',()=>{if(a.stack.length)void load(a,a.stack.pop());});
 a.more=button('Старее ›',()=>{if(a.next){a.stack.push(a.cursor);void load(a,a.next);}});
 footer.append(a.prev,label,a.more);const panel=el('div','fp-media191-panel');panel.append(head,info,tabs,content,footer);root.append(panel);root.onclick=e=>{if(e.target===root)close();};
 for(const [kind,name] of [['media','Медиа'],['image','Фото'],['video','Видео'],['gif','GIF'],['file','Файлы'],['audio','Голосовые'],['checklist','Списки']]){
  const b=button(name,()=>{if(!live(a)||a.kind===kind)return;a.kind=kind;a.stack=[];for(const x of tabs.children)x.setAttribute('aria-selected',String(x===b));void load(a);});b.dataset.mediaKind191=kind;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(kind===a.kind));tabs.append(b);
 }
 tabs.setAttribute('role','tablist');active=a;document.body.append(root);a.release=window.FPLayer173?.claim('modal','room-media191');
 view.context?.signal?.addEventListener('abort',()=>{if(active===a)close();},{once:true,signal:a.controller.signal});
 window.FPProfiles206?.room({room,info,title,policy,close,signal:a.controller.signal});
 back.focus({preventScroll:true});void load(a);
}
function invalidate(room,id){
 window.dispatchEvent(new CustomEvent('fpchat:media-invalidated191',{detail:{roomId:String(room),messageId:id||null}}));
 const a=active;if(!a||String(room)!==String(a.room))return;
 if(a.refreshTimer)clearTimeout(a.refreshTimer);
 a.refreshTimer=setTimeout(()=>{if(live(a))void load(a,a.cursor,true);},180);
}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&active&&!document.querySelector('.media-viewer-overlay')){e.preventDefault();close();}},true);
window.FPRoomMedia191=Object.freeze({open,close,invalidate,showPhotos(room){if(active?.room===room){if(active.kind!=='image')active.root.querySelector('[data-media-kind191=image]')?.click();}else open(room,'image');},isOpen:()=>!!active});
})();
