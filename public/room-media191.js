/* Room info / catalog view. Media transport stays with FPMediaManager177 + FPNetwork171. */
(()=>{
'use strict';
let active=null;
const tabs191=Object.freeze([['media','Медиа'],['image','Фото'],['video','Видео'],['file','Файлы'],['audio','Голосовые'],['checklist','Списки'],['links','Ссылки']].map(Object.freeze));
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const button=(label,fn)=>{const b=el('button','',label);b.type='button';b.onclick=fn;return b;};
function live(a){return a.current()&&!a.controller.signal.aborted;}
function clearPage(a){a.pageController?.abort();a.observer?.disconnect();a.content.replaceChildren();for(const u of a.urls)URL.revokeObjectURL(u);a.urls.clear();}
function close(){const a=active;if(!a)return;active=null;a.dispose();a.release?.();a.root.remove();a.trigger?.focus({preventScroll:true});}
async function thumb(a,item,img,signal){
 try{const blob=await FPMediaManager177.thumbnail(a.room,item,signal,{consumer:'library-thumb',parent:a.view?.context?window.FPRuntime169?.loading?.roomToken(a.view.context)?.id:null,legacy:true});
 if(!live(a)||signal.aborted||!img.isConnected)return;
 const url=URL.createObjectURL(blob);a.urls.add(url);img.src=url;
 }catch{if(live(a)&&!signal.aborted&&img.isConnected)img.alt='Нет превью';}
}
function jump(a,id){if(live(a))a.jump(id);}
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
 if(!data.items.length){a.content.append(el('div','fp-media191-status',a.next?'На этой странице ничего нет':'Здесь пока ничего нет'));return;}
 const visual=['media','image','video'].includes(a.kind);
 let group=null,month=null;const pending=[];
 for(const item of data.items){
  if(!live(a)||signal.aborted)return;
  const date=String(item.created_at||'').slice(0,7);
  if(date!==month||!group){month=date;const label=date?new Date(date+'-01T12:00:00').toLocaleDateString('ru-RU',{month:'long',year:'numeric'}):'';a.content.append(el('h3','fp-media191-month',label));group=el('div',visual?'fp-media191-grid':'fp-media191-list');a.content.append(group);}
  if(visual){
    const b=button('',()=>{if(live(a))a.openVisual(item);});b.className='fp-media191-tile';b.setAttribute('aria-label',item.name||(item.media_kind==='video'?'Открыть видео':'Открыть фото'));
    const img=el('img');img.alt='';img.draggable=false;img.decoding='async';b.append(img);pending.push([img,item]);
    if(item.media_kind==='video')b.append(el('span','fp-media191-duration','▶ '+Math.round(Number(item.duration_seconds)||0)+' с'));
    group.append(b);
  }else{
    let title=item.title||'Голосовое сообщение';
    if(a.kind==='checklist'&&!item.title){try{title=await decryptText(item.iv,item.ciphertext,a.view.key);}catch{title='Список';}}
    if(a.kind==='file'&&!item.title)title=await window.FPFiles211.filename(item,a.view.key);
    if(a.kind==='links')title=item.url;
    if(!live(a)||signal.aborted)return;
    const b=button('',()=>jump(a,item.message_id));b.className='fp-media191-row';
    b.append(el('strong','',title),el('small','',[item.sender_name,a.kind==='checklist'?(item.total!=null?item.checked+'/'+item.total+' выполнено':'Список'):a.kind==='file'?window.FPFiles211.size(item.size_bytes):a.kind==='audio'?Math.round(Number(item.duration_seconds)||0)+' с':null].filter(Boolean).join(' · ')));
    if(a.kind==='links'){const link=el('a','fp-media191-link','Открыть ссылку');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';group.append(b,link);}else group.append(b);
  }
 }
 if(pending.length){
   const items=new Map(pending),queue=[];let running=0;
   const pump=()=>{while(!signal.aborted&&live(a)&&running<2&&queue.length){const img=queue.shift(),item=items.get(img);running++;void thumb(a,item,img,signal).finally(()=>{running--;pump();});}};
   if('IntersectionObserver' in window){a.observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;a.observer?.unobserve(entry.target);queue.push(entry.target);}pump();}, {root:a.observerRoot===null?null:a.content,rootMargin:'180px'});for(const [img] of pending)a.observer.observe(img);}
   else{queue.push(...items.keys());pump();}
 }
 a.content.scrollTop=savedTop;
 }catch(e){if(!live(a)||signal.aborted)return;a.content.replaceChildren(el('div','fp-media191-status','Не удалось загрузить медиатеку'),button('Повторить',()=>void load(a,cursor)));a.prev.disabled=!a.stack.length;}
}
function mountCatalog(host,adapter,initialKind='media',{showTabs=true}={}){
 const tabs=el('nav','fp-media191-tabs'),content=el('div','fp-media191-content'),footer=el('footer','fp-media191-footer'),label=el('span','','Страница 1');
 const a={...adapter,content,kind:tabs191.some(x=>x[0]===initialKind)?initialKind:'media',cursor:null,next:null,stack:[],urls:new Set(),controller:new AbortController(),pageLabel:label};
 a.prev=button('‹ Новее',()=>{if(a.stack.length)void load(a,a.stack.pop());});
 a.more=button('Старее ›',()=>{if(a.next){a.stack.push(a.cursor);void load(a,a.next);}});
 footer.append(a.prev,label,a.more);host.classList.add('fp-catalog191');if(showTabs)host.append(tabs);host.append(content,footer);
 a.select=kind=>{if(!live(a)||a.kind===kind||!tabs191.some(x=>x[0]===kind))return;a.kind=kind;a.stack=[];for(const x of tabs.children)x.setAttribute('aria-selected',String(x.dataset.mediaKind191===kind));void load(a);};
 for(const [kind,name] of tabs191){const b=button(name,()=>a.select(kind));b.dataset.mediaKind191=kind;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(kind===a.kind));tabs.append(b);}
 tabs.setAttribute('role','tablist');
 a.dispose=()=>{clearTimeout(a.refreshTimer);a.controller.abort();clearPage(a);};
 window.addEventListener('fpchat:media-invalidated191',event=>{if(String(event.detail?.roomId)!==String(a.room)||!live(a))return;clearTimeout(a.refreshTimer);a.refreshTimer=setTimeout(()=>{if(live(a))void load(a,a.cursor,true);},180);},{signal:a.controller.signal});
 void load(a);return a;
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
 const panel=el('div','fp-media191-panel');panel.append(head,info);root.append(panel);root.onclick=e=>{if(e.target===root)close();};
 document.body.append(root);
 const a=mountCatalog(panel,{room,view,root,current:()=>isRoomViewCurrent170(view)&&root.isConnected,jump:id=>{close();void findAndFocusReplyMessage(Number(id));},openVisual:item=>openMediaViewer([item],0)},initialKind);
 active=a;a.trigger=document.getElementById('roomInfo191');a.release=window.FPLayer173?.claim('modal','room-media191');
 view.context?.signal?.addEventListener('abort',()=>{if(active===a)close();},{once:true,signal:a.controller.signal});
 window.FPProfiles206?.room({room,info,title,policy,close,signal:a.controller.signal});
 back.focus({preventScroll:true});
}
function invalidate(room,id){
 window.dispatchEvent(new CustomEvent('fpchat:media-invalidated191',{detail:{roomId:String(room),messageId:id||null}}));

}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&active&&!document.querySelector('.media-viewer-overlay')){if(window.FPBack192?.back()||!window.FPBack192&&(close(),true)){e.preventDefault();e.stopImmediatePropagation();}}},true);
window.FPRoomMedia191=Object.freeze({open,close,invalidate,mountCatalog,tabs:tabs191,showPhotos(room){if(active?.room===room){if(active.kind!=='image')active.root.querySelector('[data-media-kind191=image]')?.click();}else open(room,'image');},reloadPanel:()=>active?.kind||null,isOpen:()=>!!active});
})();
