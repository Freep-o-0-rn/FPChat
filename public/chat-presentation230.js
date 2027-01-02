/* Shared, stateless chat presentation. Access, transport, scroll, and
 * navigation remain with their current room/group owners. */
(() => {
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths={
    back:'M19 12H5m7-7-7 7 7 7',refresh:'M20 4v6h-6M20 10a8 8 0 1 0 .1 5',more:'M12 5h.01M12 12h.01M12 19h.01',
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
  window.FPChatPresentation230=Object.freeze({headerMarkup,badge,withRefresh,messageShell,textMarkup,textNode,mentionMarkup,mentionNames,bindMentionLinks,bindMentions,dismissMentions,replyMarkup,icon,menuIcon,receipt});
})();
