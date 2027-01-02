/* Shared, stateless chat presentation. Access, transport, scroll, and
 * navigation remain with their current room/group owners. */
(() => {
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths={
    muted:'M3 3l18 18M9 18H5l2-3v-4a5 5 0 0 1 1-3m4-2a5 5 0 0 1 5 5v4l2 3h-2m-7 2a2 2 0 0 0 4 0',back:'M19 12H5m7-7-7 7 7 7',refresh:'M20 4v6h-6M20 10a8 8 0 1 0 .1 5',more:'M12 5h.01M12 12h.01M12 19h.01',
    reply:'M9 10 4 15l5 5M4 15h10a5 5 0 0 0 0-10',copy:'M8 8h12v12H8zM16 4H4v12',save:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',
    edit:'m4 16 13-13 4 4L8 20H4z',delete:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    pin:'m16 3 5 5-5 2-3 6-5-5 6-3 2-5ZM10 14l-7 7',select:'M4 4h16v16H4zM7 12l3 3 7-7',
    jump:'M12 20V4m-6 6 6-6 6 6',forward:'M14 5l7 7-7 7v-5H9c-3 0-5 2-6 4v-3c0-5 3-7 8-7h3z',
    sent:'m5 12 4 4L19 6',read:'m2 12 4 4L16 6m-4 9 2 2L22 9',pending:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 4v5l3 2'
  };
  const names={'↩':'reply','⧉':'copy','⇩':'save','✎':'edit','⌫':'delete','⌖':'pin','📌':'pin','✓':'select','→':'forward','↑':'jump','✏️':'edit','🗑️':'delete','🗑':'delete','☑':'select'};
  function icon(name){
    return paths[name]?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+paths[name]+'"/></svg>':'';
  }
  function menuIcon(value){return names[value]?icon(names[value]):value;}
  function headerMarkup({group=false,title='',privateRoom=false}={}){
    const button=(action,id,label,glyph)=>'<button type="button" id="'+id+'" class="btn btn-icon'+(action==='back'&&!group?' mobile-only':'')+'" data-fp-chat-action="'+action+'" aria-label="'+label+'">'+icon(glyph)+'</button>';
    const identity=group
      ?'<button type="button" class="fp-g230-identity fp-chat-identity230"><span class="fp-g230-avatar" aria-hidden="true">ГР</span><span><strong>'+escape(title)+'</strong><small>Загрузка…</small></span></button>'
      :'<div class="fp-chat-identity230"><button type="button" id="roomInfo191" class="fp-room-title191" aria-label="Медиа чата"><strong>'+(privateRoom?'<span class="lock206" aria-label="Приватная комната"></span>':'')+escape(title)+'</strong></button><div id="presenceLine" class="presence-line"></div><div id="connectionWarning" class="connection-warning hidden"></div></div>';
    return '<header class="chat-header fp-header221 fp-header222'+(group?' fp-g230-head':'')+'">'+
      button('back',group?'groupBack230':'backMob','Назад','back')+
      '<div class="fp-header222-glass">'+identity+'<div class="chat-header-actions">'+
      button('refresh',group?'groupReload230':'reloadBtn','Обновить','refresh')+button('menu',group?'groupMenu230':'menuBtn',group?'Меню группы':'Меню чата','more')+'</div></div></header>';
  }
  function badge(back,count){
    if(!back)return;let node=back.querySelector('.fp221-back-count');
    if(!(count>0)){node?.remove();return;}
    if(!node){node=document.createElement('span');node.className='fp221-back-count';back.append(node);}
    node.textContent=count>99?'99+':String(count);
  }
  async function withRefresh(button,current,action){
    if(button.disabled||!current())return;
    button.disabled=true;button.classList.add('fp-refresh206');button.setAttribute('aria-busy','true');
    let ok=false;
    try{ok=!!await action();}
    catch(error){console.warn('Chat refresh failed',error?.message);}
    finally{if(current()&&button.isConnected){
      button.disabled=false;button.classList.remove('fp-refresh206');button.removeAttribute('aria-busy');
      button.title=ok?'Обновлено':'Не удалось обновить. Повторите попытку';
      button.setAttribute('aria-label',ok?'Обновить':'Не удалось обновить. Повторить');
      button.classList.toggle('fp-refresh-error206',!ok);
    }}
    return ok;
  }
  function messageShell({group=false,mine=false}={}){
    const row=document.createElement(group?'article':'div'),bubble=document.createElement('div');
    row.className=(group?'fp-g230-message':'bubble-wrap msg')+' fp-chat-message230'+(mine?' mine':'');
    bubble.className=group?'fp-g230-bubble bubble':'bubble';
    row.append(bubble);return {row,bubble};
  }
  // Mentions remain encrypted message text. Render them consistently without
  // creating executable links or exposing a hidden identity to the server.
  const mentionPattern=()=>/(^|[^\p{L}\p{N}_@])(@[a-z0-9_]{1,32})(?![a-z0-9_])/giu;
  function mentionNames(value){return [...new Set([...String(value??'').matchAll(mentionPattern())].map(m=>m[2].slice(1).toLowerCase()))];}
  function bindMentionLinks(root,resolve,signal){
    if(!root||signal?.aborted)return;
    const open=e=>{const link=e.target?.closest?.('.fp-mention230');if(!link||!root.contains(link)||e.type==='keydown'&&!['Enter',' '].includes(e.key))return;
      if(e.type==='click'&&e.button!==0)return;const name=link.textContent.slice(1).toLowerCase();
      if(!/^[a-z0-9_]{1,32}$/.test(name))return;e.preventDefault();e.stopPropagation();void resolve(name);};
    root.addEventListener('click',open,{signal});root.addEventListener('keydown',open,{signal});
  }
  function mentionMarkup(value){
    const text=String(value??''),re=mentionPattern();
    let out='',last=0;
    for(const m of text.matchAll(re)){out+=escape(text.slice(last,m.index))+escape(m[1])+'<span class="fp-mention230" role="link" tabindex="0">'+escape(m[2])+'</span>';last=m.index+m[0].length;}
    return out+escape(text.slice(last));
  }
  function textMarkup(value,group=false){return '<div class="'+(group?'fp-g230-text ':'')+'message-text">'+mentionMarkup(value)+'</div>';}
  function textNode(value,group=false){const node=document.createElement('div');node.className=(group?'fp-g230-text ':'')+'message-text';const text=String(value??'');if(text.includes('@'))node.innerHTML=mentionMarkup(text);else node.textContent=text;return node;}
  let mentionPopup=null;
  function dismissMentions(){
    if(!mentionPopup)return false;
    const close=mentionPopup.dismiss;mentionPopup=null;close();return true;
  }
  function bindMentions(input,{current,signal,candidates}){
    if(!input||signal?.aborted)return;
    let ticket=0,timer=null,popup=null,selected=0;
    const context=()=>{const end=input.selectionStart??0;if(end!==input.selectionEnd)return null;
      const found=/(^|[^\p{L}\p{N}_@])@([a-z0-9_]{0,32})$/iu.exec(input.value.slice(0,end));return found?{end,start:end-found[2].length-1,q:found[2].toLowerCase()}:null;};
    const hide=()=>{++ticket;clearTimeout(timer);popup?.remove();if(mentionPopup?.node===popup)mentionPopup=null;popup=null;};
    function update(){
      hide();const token=context();if(!token||!current()||document.activeElement!==input||input.disabled)return;
      const id=ticket;
      timer=setTimeout(async()=>{
        let people;try{people=await candidates();}catch{return;}
        const now=context();if(!now||id!==ticket||!current()||document.activeElement!==input||now.end!==token.end||now.q!==token.q)return;
        const matches=people.filter(p=>/^[a-z0-9_]{1,32}$/i.test(p.username||'')&&p.username.toLowerCase().startsWith(now.q)).slice(0,6);
        if(!matches.length)return;
        dismissMentions();popup=document.createElement('div');popup.className='fp-mention230-list';popup.setAttribute('aria-label','Упоминания');popup.setAttribute('role','listbox');selected=0;
        for(const p of matches){
          const b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.setAttribute('aria-selected',String(p===matches[0]));b.textContent=(p.name?p.name+' · ':'')+'@'+p.username;
          b.addEventListener('pointerdown',e=>e.preventDefault());
          b.onclick=()=>{const t=context();if(!t||!current())return hide();input.setRangeText('@'+p.username+' ',t.start,t.end,'end');hide();input.focus();input.dispatchEvent(new Event('input',{bubbles:true}));};
          popup.append(b);
        }
        input.closest('form')?.before(popup);mentionPopup={node:popup,dismiss:hide};
      },180);
    }
    input.addEventListener('keydown',e=>{
      if(!popup||!['ArrowDown','ArrowUp','Enter'].includes(e.key)||e.isComposing||e.shiftKey)return;
      const buttons=[...popup.querySelectorAll('button')];if(!buttons.length)return;e.preventDefault();e.stopImmediatePropagation();
      if(e.key==='Enter'){buttons[selected]?.click();return;}
      selected=(selected+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
      buttons.forEach((button,index)=>button.setAttribute('aria-selected',String(index===selected)));
    },{signal,capture:true});
    input.addEventListener('input',update,{signal});input.addEventListener('blur',hide,{signal});
    input.addEventListener('compositionstart',hide,{signal});input.addEventListener('compositionend',update,{signal});
    input.closest('form')?.addEventListener('submit',hide,{signal,capture:true});
    signal?.addEventListener('abort',hide,{once:true});
  }
  function replyMarkup({id,author,preview,group=false}){
    return '<button type="button" class="reply-block" data-'+(group?'reply-message230':'reply-message-id')+'="'+escape(id)+'"><div class="reply-block-author">'+escape(author)+'</div><div class="reply-block-preview">'+escape(preview)+'</div></button>';
  }
  function receipt(status){
    const detail={read:['read','#3390ec','Прочитано'],delivered:['read','#9aa0a6','Доставлено'],sent:['sent','currentColor','Отправлено']}[status]||['pending','currentColor','Отправляется'];
    return '<span class="fp-chat-receipt230" data-fp-receipt230="'+escape(status)+'" role="img" aria-label="'+detail[2]+'" style="color:'+detail[1]+'">'+icon(detail[0])+'</span>';
  }

  // Room and group list share markup, gesture handling, sort and menu.
  // Authorization, decryption and destructive actions stay in their adapters.
  function chatRow(row,{title,subtitle='',privateRoom=false,preview='',sender='',unread=0,mentions=0,time='',draft=null,muted=false,active=false}){
    row.classList.add('chat-row');row.classList.toggle('active',!!active);row.classList.toggle('unread',unread>0);
    const avatar=row.querySelector(':scope > .p-row206'),content=document.createElement('template');
    const text=window.FPMessagePreview225.summary(draft?.text?.trim())||'';
    const last=draft&&(draft.text?.trim()||draft.replyTo)?'<div class="last"><span class="draft-label">Черновик</span>'+(text?'<div class="draft-text">'+escape(text)+'</div>':'')+'</div>':'<div class="last">'+(muted?'<span class="fp-list-muted230" aria-label="Без звука">'+icon('muted')+'</span> ':'')+(sender?escape(sender)+': ':'')+escape(window.FPMessagePreview225.summary(preview)||preview||'')+'</div>';
    content.innerHTML='<div class="row-top"><div><div><strong>'+(privateRoom?'<span class="lock206" aria-label="Приватная комната"></span>':'')+escape(title)+'</strong></div>'+(subtitle?'<div class="sys">'+escape(subtitle)+'</div>':'')+'</div><div class="chat-row-meta">'+(mentions?'<span class="fp-g230-mention-badge" aria-label="Упоминания">@</span>':'')+(unread>0?'<span class="chat-unread-badge">'+(unread>99?'99+':unread)+'</span>':'')+'<span class="chat-time">'+escape(time)+'</span></div></div><div class="row-top">'+last+'</div>';
    for(const child of [...row.children])if(child!==avatar)child.remove();
    row.append(content.content);row.dataset.chatRow230='1';
  }
  function bindChatRow(row,{open,menu}){
  let longPressTimer=null,longPressTriggered=false,suppressNextClickUntil=0,startX=0,startY=0;
  let actionLease=null,gestureCancelled=false;
  const clearPressTimer=()=>{if(longPressTimer)clearTimeout(longPressTimer);longPressTimer=null;};
  const releaseAction=()=>{actionLease?.release();actionLease=null;};
  const allowed=(event)=>window.FPGesture135
    ?FPGesture135.currentLayer(event,row)==='base'
    :!document.getElementById('sidebar')?.classList.contains('open')&&document.getElementById('contextMenu')?.classList.contains('hidden');
  row.addEventListener('touchstart',(e)=>{
    clearPressTimer();releaseAction();longPressTriggered=false;gestureCancelled=false;
    const touch=e.touches?.[0];
    if(e.touches?.length!==1||!touch||!allowed(e)){gestureCancelled=true;return;}
    startX=touch.clientX;startY=touch.clientY;
    actionLease=window.FPGesture135?.watchAction?.('room-long-press',e,(reason)=>{
      clearPressTimer();
      if(reason!=='end')gestureCancelled=true;
    })||null;
    longPressTimer=setTimeout(()=>{
      longPressTimer=null;
      if(!row.isConnected||gestureCancelled||!allowed(e))return;
      if(actionLease&&!actionLease.claim())return;
      longPressTriggered=true;suppressNextClickUntil=Date.now()+500;
      menu(startX,startY);navigator.vibrate?.(10);
    },600);
  },{passive:true});
  row.addEventListener('touchmove',(e)=>{
    const touch=e.touches?.[0];if(!touch||!longPressTimer)return;
    if(Math.abs(touch.clientX-startX)>10||Math.abs(touch.clientY-startY)>10){clearPressTimer();releaseAction();}
  },{passive:true});
  row.addEventListener('touchend',(e)=>{
    clearPressTimer();releaseAction();
    if(longPressTriggered===true){e.preventDefault();e.stopPropagation();longPressTriggered=false;}
  },{passive:false});
  row.addEventListener('touchcancel',()=>{clearPressTimer();releaseAction();longPressTriggered=false;gestureCancelled=true;});
  row.addEventListener('pointerdown',(e)=>{if(e.pointerType==='mouse')gestureCancelled=false;},{passive:true});
  row.addEventListener('click',e=>{if(gestureCancelled||longPressTriggered||Date.now()<suppressNextClickUntil){e.preventDefault();e.stopImmediatePropagation();}},{capture:true});
  row.onclick=(e)=>{
    if(gestureCancelled||longPressTriggered===true||Date.now()<suppressNextClickUntil){e.preventDefault();e.stopPropagation();return;}
    open();
  };
  row.oncontextmenu=(e)=>{
    e.preventDefault();e.stopPropagation();
    if(Date.now()<suppressNextClickUntil||isMobileViewport()&&(gestureCancelled||!allowed(e)))return;
    menu(e.clientX,e.clientY);
  };
    row.tabIndex=0;
    row.onkeydown=e=>{if(e.target!==row)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}else if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'){e.preventDefault();const r=row.getBoundingClientRect();menu(r.left+20,r.top+20);}};
  }
  function orderChatRows(host){
    const selector=':scope > [data-room-id], :scope > [data-group230]';
    const ordered=[...host.querySelectorAll(selector)].sort((a,b)=>Number(b.dataset.favoriteOrder||0)-Number(a.dataset.favoriteOrder||0)||Number(b.dataset.chatOrder||0)-Number(a.dataset.chatOrder||0));
    let before=host.querySelector(selector);for(const row of ordered){if(row!==before)host.insertBefore(row,before||null);before=row.nextElementSibling;}
  }
  function chatMenu(host,items,x,y,hide){
    host.replaceChildren();
    for(const [index,[title,action]] of items.entries()){const button=document.createElement('button');button.type='button';button.className='context-item'+(/Удалить|Покинуть/.test(title)?' danger':'');if(index)button.dataset.sep='1';button.textContent=title;button.onclick=()=>{hide();void action();};host.append(button);}
    host.classList.remove('hidden');const r=host.getBoundingClientRect(),margin=8;
    host.style.left=Math.max(margin,Math.min(x,innerWidth-margin-r.width))+'px';host.style.top=Math.max(margin,Math.min(y,innerHeight-margin-r.height))+'px';host.onclick=e=>e.stopPropagation();
  }
  function matchesChatQuery(query,values){const q=String(query||'').trim().toLowerCase();return !q||values.some(value=>String(value||'').toLowerCase().includes(q));}
  function totalUnread(rooms,groups,{roomId=null,groupId=null}={}){
    const count=(rows,excluded,key)=>rows.reduce((n,r)=>n+(r[key]===excluded?0:Math.max(0,Number(r.unread)||0)),0);
    return count(rooms,roomId,'roomId')+count(groups,groupId,'id');
  }
  async function restoreDraft(current,decode,apply){if(!current())return false;const value=await decode();if(!current())return false;apply(value);return true;}
  function creationMode(root,selected){for(const b of root.querySelectorAll('[data-chat-mode230]'))b.setAttribute('aria-pressed',String(b.dataset.chatMode230===selected));}
  window.FPChatPresentation230=Object.freeze({chatRow,bindChatRow,orderChatRows,chatMenu,matchesChatQuery,totalUnread,restoreDraft,creationMode,headerMarkup,badge,withRefresh,messageShell,textMarkup,textNode,mentionMarkup,mentionNames,bindMentionLinks,bindMentions,dismissMentions,replyMarkup,icon,menuIcon,receipt});
})();
