/* Build 223 expression panel. Existing room context, draft, layer and send owners
   retain authority. No provider bytes are copied, proxied or stored. */
(()=>{
'use strict';
const {prefix:PREFIX,parse,summary}=window.FPMessagePreview225;
const paths={smile:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 10h.01M16 10h.01M8 14q4 5 8 0',keyboard:'M3 5h18v14H3zM6 8h1m3 0h1m3 0h1m3 0h1M6 11h1m3 0h1m3 0h1m3 0h1M7 15h10',up:'m5 15 7-7 7 7',down:'m5 9 7 7 7-7',plus:'M12 4v16M4 12h16',bookmark:'M6 3h12v18l-6-4-6 4z',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2',search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-1 5 5 5',settings:'M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2 2m8.8 8.8 2 2M5.6 18.4l2-2m8.8-8.8 2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',close:'m6 6 12 12M18 6 6 18',back:'m15 6-6 6 6 6',refresh:'M20 4v6h-6M20 10a8 8 0 1 0 .1 5',more:'M12 5h.01M12 12h.01M12 19h.01',erase:'M3 12 9 6h12v12H9zM12 9l6 6m0-6-6 6'};
const svg=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const el=(tag,cls='',txt='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
const btn=(label,fn,key)=>{const n=el('button','fp-expression221-button',key?'':label);n.type='button';n.title=label;n.setAttribute('aria-label',label);if(key)n.innerHTML=svg(key);n.onclick=fn;return n;};
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const write=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v));}catch{}};
const localKey=()=>String(localStorage.getItem('fpchat:account200')||localStorage.getItem('fpchat:device-id')||'guest');
const scoped=s=>{let x=2166136261;for(const c of localKey())x=Math.imul(x^c.charCodeAt(0),16777619);return 'fp221:'+String(x>>>0)+':'+s;};
const arr=(k)=>read(scoped(k),[]);
const push=(k,v,max=60)=>write(scoped(k),[v,...arr(k).filter(x=>x!==v)].slice(0,max));
const account=()=>!!localStorage.getItem('fpchat:account200');
const autoplay=()=>read(scoped('autoplay'),true);
const autoloadGIF=()=>window.FPStorage167?.getAutoload()?.gif??(read('fpchat:storage:autoload167',{}).gif!==false);
function setAutoloadGIF(value){
  window.FPStorage167?.setAutoload('gif',Boolean(value));return autoloadGIF();
}
window.addEventListener('fpchat:storage-settings-changed',()=>{for(const update of mountedAnimations)void update();});
const api=async(name,payload={},signal=null)=>{const r=await fetch('/api/accounts200/stickers221/'+name,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(payload),signal});const j=await r.json().catch(()=>null);if(!r.ok||!j?.ok)throw Error(j?.code||'NETWORK');return j;};
const error=e=>({SESSION_REQUIRED:'Войдите в аккаунт.',QUOTA:'Лимит личного хранилища исчерпан.',INVALID_IMAGE:'Неподдерживаемое изображение или превышен размер.',ANIMATION_REQUIRED:'Выберите анимированный GIF, WebP или MP4.',INVALID_MP4:'Нужен MP4 (H.264, до 30 секунд, до 8 МБ и до 1080p).',VIDEO_DECODE:'Не удалось открыть видео на этом устройстве.',IMAGE_TOO_LARGE:'Файл больше 8 МБ.',GIF_UNAVAILABLE:'GIF удалён или недоступен.',REVISION_CONFLICT:'Набор изменился. Обновите список.',FORBIDDEN:'Недостаточно прав.',EMPTY_PACK:'Добавьте хотя бы один стикер.',SELF_REVIEW:'Нельзя модерировать собственный набор.'}[e?.message]||'Не удалось выполнить действие. Попробуйте снова.');
const match=(i,q)=>!q||[i.name,i.emoji,i.title].join(' ').toLocaleLowerCase().includes(q.toLocaleLowerCase());
const dimensions227=(w,h)=>{w=Number(w);h=Number(h);return Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=4096&&h<=4096?{w,h}:{};};
const code=(kind,id='',pack='',dimensions={})=>PREFIX+JSON.stringify({kind,id,pack,...dimensions})+']';
let active=null,modal=null,configPromise=null,accountGeneration=0,lastIdentity=localKey();
const animationRows=new WeakMap(),mountedAnimations=new Set();
const provider=async()=>{
  // Share only a successful configuration or its in-flight request. A
  // transport failure is not the same thing as a disabled integration.
  if(!configPromise){
    const job=fetch('/api/stickers221/klipy-config',{cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error('NETWORK');
      const c=await r.json();
      if(typeof c?.enabled!=='boolean'||c.enabled&&!c.key)throw Error('NETWORK');
      return c;
    }).catch(e=>{if(configPromise===job)configPromise=null;throw e;});
    configPromise=job;
  }
  return configPromise;
};
const customer=()=>{let id=read(scoped('provider-id'),'');if(!id){id=crypto.randomUUID();write(scoped('provider-id'),id);}return id;};
function providerURL(url){try{const u=new URL(url);return u.protocol==='https:'&&['static.klipy.com','static1.klipy.com','static2.klipy.com'].includes(u.hostname)&&!u.username&&!u.password?url:null;}catch{return null;}}
const requestGIF=async(endpoint,params={},signal)=>{
  const c=await provider();if(!c.enabled)throw Error('KLIPY_NOT_CONFIGURED');
  const base='https://api.klipy.com/api/v1/'+encodeURIComponent(c.key)+'/gifs/'+endpoint;
  const q=new URLSearchParams(params);
  const r=await fetch(base+'?'+q,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('KLIPY_'+r.status);
  const j=await r.json();if(!j.result)throw Error('KLIPY_UNAVAILABLE');return j.data;
};
function resultItems(data){return Array.isArray(data)?data:Array.isArray(data?.data)?data.data:[];}
function renditions(i,size='sm',type='gif'){
  const seen=new Set(),out=[];
  for(const key of [size,'hd','md','sm','xs']){
    const f=i?.file?.[key]?.[type],url=providerURL(f?.url);
    if(url&&!seen.has(url)){seen.add(url);out.push({...f,url});}
  }
  return out;
}
function rendition(i,size='sm',type='gif'){return renditions(i,size,type)[0]?.url||null;}
const emotions=[['❤️','любовь'],['👍','согласие'],['👎','не нравится'],['🎉','праздник'],['😂','смех'],['😲','удивление'],['😢','грусть'],['😡','злость']];
const emojis=[['Лица и эмоции','😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😋 😜 🤪 😎 🤓 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 😢 😭 😤 😠 😡 🤬 🤯 😳 🥺 😱 😨 😰 😴 🤔 🤭 🤫 🤗 🙄 😬 🤥 🤢 🤮 🤧 😷 🤒 🫠 🫡 💀 👻 🤡 💩'],['Жесты','👍 👎 👏 🙌 🤝 🤞 ✌️ 👌 🤌 👋 🤙 💪 🙏 🤟 🤘 ✊ 👊 🤛 🤜 ☝️ 👈 👉 👆 👇 🫶 🖐️ 🖖'],['Сердца','❤️ 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❤️‍🔥 💕 💞 💓 💗 💖 💘 💝'],['Животные','🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🦄 🐔 🐧 🐦 🦉 🐺 🐢 🦋 🐝 🐈 🐕'],['Еда','🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🍍 🥑 🍆 🍅 🍕 🍔 🍟 🌭 🍿 🍩 🍪 🎂 ☕ 🍵 🧃'],['Предметы','🎉 🎊 🎁 🎈 🎵 🎮 🎯 ⚽ 🏆 🚀 🚗 ✈️ 🌍 🔥 ⭐ 🌈 ☀️ 🌙 ❄️ ⚡ 💡 📱 💻 📷']];
const tones=['','🏻','🏼','🏽','🏾','🏿'];
const viewCurrent221=view=>view?.group230?view.group230.current():isRoomViewCurrent170(view);
const input221=form=>form.querySelector('#msgInput,#groupMsgInput230');
const live=a=>a===active&&a.form.isConnected&&viewCurrent221(a.view);
function insert(a,value){if(!live(a))return;const input=input221(a.form);const start=input.selectionStart??input.value.length,end=input.selectionEnd??start;input.setRangeText(value,start,end,'end');input.dispatchEvent(new Event('input',{bubbles:true}));push('emoji-recent',value);}
function erase(a){if(!live(a))return;const input=input221(a.form),end=input.selectionEnd??0,start=input.selectionStart??end;if(start!==end)input.setRangeText('',start,end,'end');else if(start>0){const prefix=input.value.slice(0,start);const segments=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(prefix)]:Array.from(prefix).map(segment=>({segment}));input.setRangeText('',start-(segments.at(-1)?.segment.length||1),start,'end');}input.dispatchEvent(new Event('input',{bubbles:true}));}
const mark=async(item,kind,remove=false)=>{if(account())try{await api('mark',{id:item.id,kind,remove});}catch(e){throw e;}else{const list=arr(kind+'-ids').filter(id=>id!==item.id);if(!remove)list.unshift(item.id);write(scoped(kind+'-ids'),list.slice(0,100));}};
function clearPanel(a){
  clearTimeout(a?.timer);a?.controller?.abort();a?.observer?.disconnect();a?.pagination?.disconnect();
  if(a){a.pagination=null;a.observer=null;a.mineGrid=null;a.mineLoading=false;}
  if(a?.body){a.body.querySelectorAll('img').forEach(img=>img.removeAttribute('src'));a.body.querySelectorAll('video[data-src]').forEach(releaseVideo226);a.body.replaceChildren();}
}
function pinIfAtBottom(view=active?.view){
  if(view?.group230)return view.group230.pin?.();
  const box=document.getElementById('messages'),scroll=window.FPScroll173;
  if(!box||!scroll?.requestBottom||scroll.positionState?.mode()==='READ_HISTORY'||scroll.positionState?.interacting())return;
  if(typeof isMessagesAtBottom==='function'&&isMessagesAtBottom(box))return ()=>requestAnimationFrame(()=>{
    if(box.isConnected&&!scroll.positionState?.interacting()&&scroll.positionState?.mode()!=='READ_HISTORY')scroll.requestBottom(box);
  });
}
function close(){
  const a=active;if(!a)return false;active=null;
  clearTimeout(a.handoffTimer);a.handoffObserver?.disconnect();clearTimeout(a.enterTimer);a.enterObserver?.disconnect();
  if(localKey()===a.identity)write(scoped('scrolls'),a.scroll);
  clearPanel(a);a.panel.remove();a.expand.remove();a.toggle.innerHTML=svg('smile');
  a.toggle.setAttribute('aria-label','Эмодзи, стикеры и GIF');
  a.form.parentElement?.classList.remove('fp-expression221-full','fp-expression221-open','fp223-keyboard-handoff','fp223-from-keyboard');
  a.release?.();return true;
}
function mode(a,full){
  if(!live(a)||a.handoff)return;const pin=pinIfAtBottom();a.full=full;
  a.form.parentElement.classList.toggle('fp-expression221-full',full);
  a.expand.innerHTML=svg(full?'down':'up');a.expand.setAttribute('aria-label',full?'Свернуть панель':'Развернуть на весь экран');pin?.();
}
function back(){
  // The expression panel is below viewer/context/modal layers.
  if(modal){if(window.FPBack192?.current()==='expressions-modal'){closeModal();return true;}return false;}
  if(!active)return false;
  if(['viewer','modal','context','selection','voice'].includes(window.FPLayer173?.topLayer?.()))return false;if(active.handoff){return close();}if(active.full){mode(active,false);return true;}return close();}
function keyboard(a){
  if(!live(a)||a.handoff)return;
  const input=input221(a.form),pin=pinIfAtBottom();
  if(!input)return close();
  if(!matchMedia('(max-width:900px)').matches){close();input.focus({preventScroll:true});pin?.();return;}
  // Retain only the compact keyboard slot during the trusted focus gesture.
  // Its height follows the existing viewport owner's visible-height variable:
  // as the native keyboard occupies space, the slot gives up that space.
  if(a.full)mode(a,false);
  clearTimeout(a.enterTimer);a.enterObserver?.disconnect();a.form.parentElement.classList.remove('fp223-from-keyboard');
  const root=a.form.closest('#appRoot'),base=root?.clientHeight||innerHeight;
  const slot=a.panel.getBoundingClientRect().height;
  a.handoff=true;a.panel.style.setProperty('--fp223-handoff-base',base+'px');
  a.panel.style.setProperty('--fp223-handoff-slot',slot+'px');
  a.form.parentElement.classList.add('fp223-keyboard-handoff');
  a.toggle.innerHTML=svg('smile');a.toggle.setAttribute('aria-label','Эмодзи, стикеры и GIF');
  const finish=()=>{if(active===a&&a.handoff){close();pin?.();}};
  if(root&&typeof ResizeObserver==='function'){
    a.handoffObserver=new ResizeObserver(()=>{if(base-root.clientHeight>=slot-12)finish();});
    a.handoffObserver.observe(root);
  }
  a.handoffTimer=setTimeout(finish,500);
  input.focus({preventScroll:true});pin?.();
}
function toggle({form,view}){
  if(active?.form===form&&!active.handoff){keyboard(active);return;}
  if(active)close();open(form,view);
}
function bind(form,view){
  if(!form||form.dataset.fp221)return;form.dataset.fp221='1';const toggleBtn=form.querySelector('.composer-emoji');if(!toggleBtn)return;
  toggleBtn.setAttribute('aria-label','Эмодзи, стикеры и GIF');
  // Keep the textarea focused until the deliberate toggle; a button pointerdown
  // must not independently close the native keyboard before the click.
  toggleBtn.addEventListener('pointerdown',e=>{if(e.button===0)e.preventDefault();});
  toggleBtn.onclick=e=>{e.preventDefault();e.stopPropagation();toggle({form,view});};
  input221(form)?.addEventListener('focus',()=>{if(active?.form===form&&!active.handoff)keyboard(active);});
}
function open(form,view){
  if(!viewCurrent221(view)||form.closest('.fp-editing-message,.room-closed')||form.matches('.fp-voice-recording,.fp-voice-previewing,.fp-voice-processing'))return;
  close();const pin=pinIfAtBottom(view),toggle=form.querySelector('.composer-emoji'),input=input221(form);
  const panel=el('section','fp-expression221'),body=el('div','fp-expression221-body'),top=el('div','fp-expression221-top'),switcher=el('div','fp-expression221-switch'),foot=el('footer','fp-expression221-foot');
  const a={identity:localKey(),form,view,panel,top,body,foot,switcher,toggle,tab:'emoji',scroll:{},q:'',sub:'all',tone:'',full:false,controller:null,gen:0};
  a.expand=btn('Развернуть на весь экран',()=>mode(a,!a.full),'up');a.expand.classList.add('fp-expression221-expand');form.append(a.expand);
  a.expand.addEventListener('pointerdown',e=>{if(e.button===0)e.preventDefault();});
  toggle.innerHTML=svg('keyboard');toggle.setAttribute('aria-label','Обычная клавиатура');
  const root=form.closest('#appRoot'),geometry=window.FPViewport173?.snapshot?.();
  const base=geometry?.closedViewportHeight||0,visible=geometry?.visibleHeight||0;
  // When the native keyboard is still consuming the viewport, compensate the
  // expression slot by that same occluded height. Do not render both keyboard
  // heights in a single frame during a Safari/PWA focusout.
  if(matchMedia('(max-width:900px)').matches&&base-visible>=100){
    const slot=Math.max(238,Math.min(368,base*.36+28));
    panel.style.setProperty('--fp223-enter-base',base+'px');panel.style.setProperty('--fp223-enter-slot',slot+'px');
    form.parentElement.classList.add('fp223-from-keyboard');
    const finish=()=>{if(active===a){form.parentElement.classList.remove('fp223-from-keyboard');a.enterObserver?.disconnect();clearTimeout(a.enterTimer);}};
    if(root&&typeof ResizeObserver==='function'){a.enterObserver=new ResizeObserver(()=>{if(root.clientHeight>=base-3)finish();});a.enterObserver.observe(root);}
    a.enterTimer=setTimeout(finish,600);
  }
  panel.append(top,body,foot);form.after(panel);form.parentElement.classList.add('fp-expression221-open');active=a;
  panel.addEventListener('pointerdown',e=>{if(e.button===0&&e.target.closest('button'))e.preventDefault();});
  // The panel is mounted before blur, never through a second "closed" frame.
  // Focus only the actual textarea or search field, never restore it on a timer.
  input?.blur();pin?.();
  let start=null;top.addEventListener('pointerdown',e=>{if(e.target.closest('input,button'))return;start=e.clientY;});top.addEventListener('pointerup',e=>{if(start!==null&&Math.abs(e.clientY-start)>40)mode(a,e.clientY<start);start=null;});
  body.addEventListener('scroll',()=>{a.scroll[a.tab]=body.scrollTop;},{passive:true});
  render(a);
}
function heading(a,title){a.body.append(el('h4','fp-expression221-heading',title));}
function grid(a,cls=''){const g=el('div','fp-expression221-grid '+cls);a.body.append(g);return g;}
function filterMine229(a){
  if(a.tab!=='gif'||a.sub!=='mine')return false;
  if(a.mineLoading)return true; // the pending list will use the latest query
  if(!a.mineGrid?.grid.isConnected)return false;
  for(const {item,button} of a.mineGrid.entries)button.style.display=match(item,a.q)?'':'none';
  a.body.scrollTop=0;return true;
}
function setQuery(a,q){a.q=q;a.search.value=q;a.scroll[a.tab]=0;if(!filterMine229(a))refresh(a);}
function render(a){
  if(!live(a))return;a.top.replaceChildren();a.foot.replaceChildren();const bar=el('div','fp-expression221-toolbar');
  if(a.tab==='sticker'){bar.append(btn('Каталог наборов',()=>openManager('catalog'),'plus'),btn('Избранное',()=>{a.sub='favorite';refresh(a);},'bookmark'),btn('Недавние',()=>{a.sub='recent';refresh(a);},'clock'),btn('Все наборы',()=>{a.sub='all';refresh(a);}));a.packbar=bar;a.top.append(bar);}
  if(a.tab==='gif'){bar.append(btn('KLIPY',()=>{a.sub='all';a.scroll[a.tab]=0;a.search.placeholder='Search KLIPY';refresh(a);}),btn('Мои GIF',()=>{a.sub='mine';a.scroll[a.tab]=0;a.search.placeholder='Поиск своих GIF';refresh(a);}),btn('Избранное',()=>{a.sub='favorite';refresh(a);},'bookmark'),btn('Недавние',()=>{a.sub='recent';refresh(a);},'clock'));a.top.append(bar);}
  const searchbar=el('div','fp-expression221-search'),input=el('input');input.type='search';input.placeholder=a.tab==='gif'&&a.sub==='all'?'Search KLIPY':'Поиск';input.value=a.q;input.setAttribute('aria-label',input.placeholder);a.search=input;searchbar.append(input);
  input.oninput=()=>{a.q=input.value;a.scroll[a.tab]=0;if(filterMine229(a))return;clearTimeout(a.timer);a.controller?.abort();a.pagination?.disconnect();a.gen++;a.timer=setTimeout(()=>{if(live(a))refresh(a);},400);};
  const cats=el('div','fp-expression221-categories');for(const [emoji,q] of emotions)cats.append(btn(emoji,()=>setQuery(a,a.tab==='emoji'?emoji:q)));searchbar.append(cats);a.top.append(searchbar);
  if(a.tab==='emoji'){const cats=el('div','fp-expression221-toolbar');for(const [name] of emojis)cats.append(btn(name,()=>{const h=a.body.querySelector('[data-category="'+emojis.findIndex(x=>x[0]===name)+'"]');h?.scrollIntoView({block:'start'});}));a.top.append(cats);}
  if(a.tab==='emoji')a.foot.append(btn('Удалить символ',()=>erase(a),'erase'));
  a.switcher.replaceChildren();for(const [id,title] of [['gif','GIF'],['sticker','Стикеры'],['emoji','Эмодзи']]){const b=btn(title,()=>{if(a.tab===id)return;a.search?.blur();a.tab=id;a.sub='all';a.q='';render(a);});b.classList.toggle('selected',id===a.tab);a.switcher.append(b);}a.foot.append(a.switcher);
  if(a.tab!=='emoji')a.foot.append(btn('Управление',()=>openManager(),'settings'));
  refresh(a);
}
function emojiButton(a,g,e){const b=btn(e,()=>insert(a,e));b.classList.add('fp-expression221-emoji');g.append(b);if(emojis[1][1].split(' ').includes(e)){const show=()=>{const m=showModal('Оттенок кожи');for(const t of tones)m.body.append(btn(e.replace(/\ufe0f/g,'')+t,()=>{insert(a,e.replace(/\ufe0f/g,'')+t);closeModal();}));};b.oncontextmenu=ev=>{ev.preventDefault();show();};let timer,start,fired=false;b.addEventListener('pointerdown',ev=>{fired=false;start=[ev.clientX,ev.clientY];timer=setTimeout(()=>{fired=true;show();},500);});b.addEventListener('pointermove',ev=>{if(start&&Math.hypot(ev.clientX-start[0],ev.clientY-start[1])>12)clearTimeout(timer);});for(const ev of ['pointerup','pointerleave','pointercancel'])b.addEventListener(ev,()=>clearTimeout(timer));b.addEventListener('click',ev=>{if(fired){ev.preventDefault();ev.stopImmediatePropagation();fired=false;}},true);}}
function renderEmoji(a){let q=a.q.trim();const recent=arr('emoji-recent');if(!q&&recent.length){heading(a,'Недавние');const g=grid(a,'emoji');recent.forEach(e=>emojiButton(a,g,e));}const groups=emojis.map(([name,values],idx)=>({name,values:values.split(' '),idx}));for(const {name,values,idx} of groups){const filtered=values.filter(e=>!q||e.includes(q)||name.toLowerCase().includes(q.toLowerCase())||emotions.some(([x,n])=>e===x&&n.includes(q.toLowerCase())));if(!filtered.length)continue;const h=el('h4','fp-expression221-heading',name);h.dataset.category=idx;a.body.append(h);const g=grid(a,'emoji');filtered.forEach(e=>emojiButton(a,g,e));}}
function releaseVideo226(v){v.pause();v.removeAttribute('src');v.load();}
function configureGIFVideo226(v){v.muted=true;v.defaultMuted=true;v.loop=true;v.playsInline=true;v.setAttribute('playsinline','');v.controls=false;v.disablePictureInPicture=true;return v;}
function syncPickerAnimation(img){
  if(img.tagName==='VIDEO'){
    const visible=img.isConnected&&img.dataset.fpVisible==='1'&&!document.hidden;
    if(!visible){if(img.hasAttribute('src'))releaseVideo226(img);return;}
    if(img.getAttribute('src')!==img.dataset.src){img.preload=autoplay()?'auto':'metadata';img.src=img.dataset.src;}
    if(autoplay())void img.play().catch(()=>{});else img.pause();
    return;
  }
  const src=img.dataset.src,still=img.dataset.still;
  const next=img.dataset.fpVisible==='1'&&!document.hidden&&autoplay()?src:still;
  if(next){if(img.getAttribute('src')!==next)img.src=next;}else img.removeAttribute('src');
}
function lazyImage(url,alt,root,animated=false,still=''){
  const img=el('img');img.alt=alt||'';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
  if(!animated){img.src=url;return img;}
  img.dataset.src=url;if(still)img.dataset.still=still;
  if(typeof IntersectionObserver==='function'&&root?.body){
    const io=root.observer||(root.observer=new IntersectionObserver(entries=>{
      for(const e of entries){e.target.dataset.fpVisible=e.isIntersecting?'1':'0';syncPickerAnimation(e.target);}
    },{root:root.body,rootMargin:'0px'}));io.observe(img);
  }else img.dataset.fpVisible='1';
  if(!autoplay()&&!still){img.alt='Анимация · '+(alt||'GIF');img.classList.add('fp221-animation-paused');
    if(url.startsWith('/api/')){const frame=new Image();frame.onload=()=>{if(!img.isConnected)return;const c=document.createElement('canvas'),scale=Math.min(1,160/Math.max(frame.naturalWidth,frame.naturalHeight));c.width=Math.max(1,Math.round(frame.naturalWidth*scale));c.height=Math.max(1,Math.round(frame.naturalHeight*scale));try{c.getContext('2d').drawImage(frame,0,0,c.width,c.height);img.dataset.still=c.toDataURL('image/png');syncPickerAnimation(img);}catch{}frame.src='';};frame.src=url;}
  }
  syncPickerAnimation(img);return img;
}
function assetMedia226(item,root){
  if(item.mime!=='video/mp4')return lazyImage(item.url,item.name,root,!!item.animated&&root===active);
  const v=configureGIFVideo226(el('video','fp226-picker-video'));v.dataset.src=item.url;v.setAttribute('aria-label',item.name||'GIF');v.preload='none';
  if(typeof IntersectionObserver==='function'&&root?.body){
    const io=root.observer||(root.observer=new IntersectionObserver(entries=>{for(const e of entries){e.target.dataset.fpVisible=e.isIntersecting?'1':'0';syncPickerAnimation(e.target);}},{root:root.body,rootMargin:'0px'}));io.observe(v);
  }else{v.dataset.fpVisible='1';queueMicrotask(()=>syncPickerAnimation(v));}
  return v;
}
function externalTile(a,g,i){
  const url=rendition(i);if(!url||!i.slug)return false;
  const b=btn(i.title||'GIF',()=>void sendExternal(a,i.slug,i));b.classList.add('fp-expression221-tile');
  b.append(lazyImage(url,i.title,a,true,rendition(i,'sm','jpg')||''));
  b.oncontextmenu=e=>{e.preventDefault();const m=showModal(i.title||'GIF');m.body.append(btn('В избранное',()=>{push('klipy-favorite',i.slug);closeModal();}));};
  g.append(b);return true;
}
async function renderExternalCatalog(a,ok,old){
  const query=a.q.trim(),signal=a.controller.signal,params={...(query?{q:query}:{}),per_page:24,customer_id:customer(),locale:'ru_RU',content_filter:'medium'};
  const endpoint=query?'search':'trending',first=await requestGIF(endpoint,{...params,page:1},signal);
  if(!ok()||signal.aborted)return;
  a.body.replaceChildren();const g=grid(a,'gif'),seen=new Set();
  const add=data=>{let count=0;for(const i of resultItems(data)){if(seen.has(i.slug))continue;if(externalTile(a,g,i)){seen.add(i.slug);count++;}}return count;};
  const hasMore=data=>{const explicit=data?.has_next??data?.has_more??data?.hasNext;return resultItems(data).length>0&&(typeof explicit==='boolean'?explicit:resultItems(data).length>=params.per_page);};
  let page=1,more=hasMore(first),busy=false,failed=false;
  if(!add(first)){a.body.append(el('p','fp221-status','GIF не найдены'));return;}
  const sentinel=el('div','fp223-gif-sentinel');sentinel.setAttribute('role','status');a.body.append(sentinel);
  const load=async()=>{
    if(busy||!more||failed||!ok()||signal.aborted||document.hidden)return;
    busy=true;sentinel.textContent='Загрузка…';
    try{
      const next=await requestGIF(endpoint,{...params,page:page+1},signal);
      if(!ok()||signal.aborted)return;
      page++;more=add(next)>0&&hasMore(next);
      sentinel.textContent='';if(!more){a.pagination?.disconnect();sentinel.remove();}
    }catch(e){
      if(!ok()||signal.aborted)return;failed=true;sentinel.replaceChildren(el('span','',e.message==='KLIPY_429'?'Лимит KLIPY. Повторите позже.':'Не удалось загрузить GIF.'));
      sentinel.append(btn('Повторить',()=>{failed=false;void load();}));
    }finally{busy=false;}
  };
  if(more){
    // One page in flight. The observer uses the panel itself, not page scroll.
    if(typeof IntersectionObserver==='function'){
      a.pagination=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))void load();},{root:a.body,rootMargin:'0px 0px 200px 0px'});
      a.pagination.observe(sentinel);
    }
    a.body.onscroll=()=>{if(a.body.scrollHeight-a.body.clientHeight-a.body.scrollTop<200)void load();};
  }else sentinel.remove();
  a.body.scrollTop=old;
}
function tile(a,g,item){
  const b=btn(item.name||'Стикер',()=>void sendLocal(a,item));b.classList.add('fp-expression221-tile');
  b.append(assetMedia226(item,a));let timer=null,fired=false,start=null;
  const clear=()=>{clearTimeout(timer);timer=null;start=null;};
  b.oncontextmenu=e=>{e.preventDefault();clear();if(!fired&&live(a)){fired=true;itemMenu(item,a);}};
  b.addEventListener('pointerdown',e=>{
    clear();fired=false;if(!e.isPrimary||e.button!==0)return;
    start=[e.clientX,e.clientY];timer=setTimeout(()=>{if(live(a)&&b.isConnected){fired=true;itemMenu(item,a);}},500);
  });
  b.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>12)clear();});
  for(const event of ['pointerup','pointercancel','pointerleave'])b.addEventListener(event,clear);
  b.addEventListener('click',e=>{if(fired){e.preventDefault();e.stopImmediatePropagation();fired=false;}},true);
  g.append(b);return b;
}
function dangerButton2261(label,action){const b=btn(label,action);b.classList.add('fp2261-danger');return b;}
function refreshPersonalGIF2261(){if(active&&live(active)&&active.tab==='gif'&&active.sub!=='all')void refresh(active);}
function confirmDeleteGIF2261(item,{back,done}={}){
  const owner=accountGeneration,m=showModal('Удалить GIF?');let busy=false;
  m.body.append(el('strong','',item.name||'GIF'),el('p','fp221-status','GIF будет удалён из вашей коллекции на всех устройствах. Уже отправленные сообщения сохранятся.'));
  const cancel=btn('Отмена',()=>{if(busy)return;closeModal();back?.();});
  const remove=dangerButton2261('Удалить',async()=>{
    if(busy||modal!==m||owner!==accountGeneration)return;
    busy=true;remove.disabled=cancel.disabled=true;
    try{
      try{await api('remove-item',{id:item.id});}catch(e){
        // A second device may already have removed this item. Do not expose
        // ownership/existence details; refresh the account collection.
        if(e.message!=='NOT_FOUND')throw e;
      }
      if(owner!==accountGeneration)return;
      refreshPersonalGIF2261();
      if(modal===m){closeModal();done?.();}
    }catch(e){if(modal===m)m.status.textContent=error(e);}
    finally{busy=false;remove.disabled=cancel.disabled=false;}
  });
  m.body.append(cancel,remove);
}
function itemMenu(item,a){
  const m=showModal(item.name);const img=assetMedia226(item,m);img.classList.add('fp221-preview');
  m.body.append(img,btn('Отправить',()=>{closeModal();if(a)void sendLocal(a,item);}),btn('В избранное',modalAction229(m,()=>mark(item,'favorite'),()=>{closeModal();if(a)refresh(a);})),btn('Убрать из избранного',modalAction229(m,()=>mark(item,'favorite',true),()=>{closeModal();if(a)refresh(a);})),btn('Сохранить на устройство',()=>{const link=el('a');link.href=item.url;link.download=(item.name||'sticker')+(item.mime==='video/mp4'&&!/\.mp4$/i.test(item.name||'')?'.mp4':'');link.click();}));
  if(item.pack)m.body.append(btn('Открыть набор',()=>openPack(item.pack)));
  // Use the server-returned personal collection, not a guessed asset owner.
  if(account()&&item.kind==='gif'&&!item.pack&&a?.data?.gifs?.some(i=>i.id===item.id)){
    m.body.append(dangerButton2261('Удалить',()=>confirmDeleteGIF2261(item,{back:()=>{if(live(a))itemMenu(item,a);}})));
  }
}
async function refresh(a){
  if(!live(a))return;clearTimeout(a.timer);clearPanel(a);a.body.onscroll=null;a.controller=new AbortController();const controller=a.controller,gen=++a.gen;const ok=()=>live(a)&&gen===a.gen;const old=a.scroll[a.tab]||0;
  if(a.tab==='emoji'){renderEmoji(a);a.body.scrollTop=old;return;}
  a.body.append(el('p','fp221-status','Загрузка…'));
  try{
    if(a.tab==='gif'&&a.sub==='all'){await renderExternalCatalog(a,ok,old);return;}
    a.mineLoading=a.tab==='gif'&&a.sub==='mine';
    const d=await api('list',{sort:'popular'},controller.signal);if(!ok())return;if(!d.registered){const ids=arr('guest-packs');const subs=await Promise.all(ids.slice(0,30).map(id=>api('pack',{id},controller.signal).then(r=>r.pack).catch(()=>null)));d.added=subs.filter(Boolean);}if(!ok())return;a.mineLoading=false;a.data=d;a.body.replaceChildren();
    if(a.tab==='gif'){
      if(a.sub==='mine'){heading(a,'Мои GIF');const g=grid(a,'gif');if(d.registered)g.append(btn('Добавить GIF',()=>chooseGIFFile2271(),'plus'));a.mineGrid={grid:g,entries:d.gifs.map(item=>({item,button:tile(a,g,item)}))};filterMine229(a);}
      else{const k=a.sub==='favorite'?'favorite':'recent';const local=d.marks.filter(m=>m.kind===k&&m.item.kind==='gif').map(m=>m.item);heading(a,k==='favorite'?'Избранное':'Недавние');const g=grid(a,'gif');local.filter(i=>match(i,a.q)).forEach(i=>tile(a,g,i));const ids=arr('klipy-'+k);if(ids.length){try{const remote=await requestGIF('items',{slugs:ids.slice(0,24).join(',')},a.controller.signal);if(!ok())return;heading(a,'KLIPY');const rg=grid(a,'gif');for(const i of resultItems(remote)){if(!match(i,a.q))continue;externalTile(a,rg,i);}}catch{}}}
    }else{
      const packs=[...d.own,...d.added],known=[...packs,...d.public],allItems=known.flatMap(p=>p.items);
      if(a.packbar){a.packbar.querySelectorAll('.pack221').forEach(x=>x.remove());for(const p of packs){const b=btn(p.title,()=>{a.sub=p.id;refresh(a);});b.classList.add('pack221');const cover=p.items.find(i=>i.id===p.cover)||p.items[0];if(cover){b.replaceChildren(lazyImage(cover.url,p.title,a,false));}a.packbar.append(b);}}
      const draw=(title,items,create=false)=>{heading(a,title);const g=grid(a);if(create&&d.registered)g.append(btn('Создать стикер',()=>chooseEditor('sticker'),'plus'));items.filter(i=>match(i,a.q)).forEach(i=>tile(a,g,i));};
      const marks=(k)=>d.registered?d.marks.filter(m=>m.kind===k&&m.item.kind==='sticker').map(m=>m.item):arr(k+'-ids').map(id=>allItems.find(x=>x.id===id)).filter(Boolean);
      if(a.sub==='all'||a.sub==='favorite')draw('Избранное',marks('favorite'));
      if(a.sub==='all'||a.sub==='recent')draw('Недавние',marks('recent'),true);
      if(a.sub==='all'){for(const p of packs)draw(p.title,p.items);draw('Популярные стикеры',d.public.flatMap(p=>p.items).slice(0,24));a.body.append(btn('Открыть каталог',()=>openManager('catalog')));}
      else if(!['favorite','recent'].includes(a.sub)){const p=known.find(x=>x.id===a.sub);if(p)draw(p.title,p.items);}
    }
    a.body.scrollTop=old;
  }catch(e){if(ok()){a.mineLoading=false;a.body.replaceChildren(el('p','fp221-status',e.message==='KLIPY_NOT_CONFIGURED'?'Внешний каталог не подключён. Мои GIF доступны отдельно.':e.message==='KLIPY_429'?'Лимит запросов KLIPY. Повторите позже.':error(e)),btn('Повторить',()=>refresh(a)));}}
}
async function sendLocal(a,item){
  if(!live(a)||a.sending)return;a.sending=true;try{const r=await fetch(item.url,{cache:'no-store',credentials:'same-origin',signal:a.view.context?.signal});if(!r.ok){if(r.status===404&&item.kind==='gif'){refreshPersonalGIF2261();throw Error('GIF_UNAVAILABLE');}throw Error('ASSET');}const blob=await r.blob();if(!live(a))return;
    const file=new File([blob],item.name||'sticker',{type:item.mime||blob.type});
    const view=a.view.group230?.mediaView||a.view;
    const preview=await openMediaPreviewFromFiles([file],false,null,view);
    if(!live(a)||!preview||preview!==mediaPreviewState||preview.items[0]?.file!==file)throw Error('ROOM_CHANGED');
    preview.expression230=item.kind;preview.caption=code(item.kind,item.id,item.pack||'');
    const input=document.querySelector('#mediaPreviewRoot .media-caption-input');if(input)input.value='';
    if(a.full)mode(a,false);await sendMediaFromPreview(document.getElementById('mediaPreviewRoot'));void mark(item,'recent').catch(()=>{});
  }catch(e){if(live(a))alert(error(e));}finally{a.sending=false;}
}
async function sendExternal(a,slug,item){
  if(!live(a)||a.sending||!window.FPMessagePreview225.validProviderSlug(slug))return;
  a.sending=true;try{const view=a.view;
    if(view.group230){const f=renditions(item,'hd')[0];await view.group230.sendExternal(code('klipy',slug,'',dimensions227(f?.width,f?.height)));if(live(a)){push('klipy-recent',slug);if(a.full)mode(a,false);}return;}
    const persisted=STORAGE.get(STORAGE.roomState(view.roomId)),f=renditions(item,'hd')[0],text=code('klipy',slug,'',dimensions227(f?.width,f?.height));if(!persisted?.deviceId||!view.key)throw Error('ROOM');
    const submit=async()=>{const connected=await ensureWsConnected(persisted.deviceId);if(!connected||!live(a)||state.ws?.deviceId!==persisted.deviceId)throw Error('ROOM_CHANGED');const enc=await encryptText(text,view.key);if(!live(a))return;const id=crypto.randomUUID(),at=new Date().toISOString(),replyToMessageId=ensureDraftState(view.roomId).replyTo?.messageId||null;const temp={id,client_message_id:id,...enc,created_at:at,reply_to_message_id:replyToMessageId,sender_name:state.nick,sender_device_id:persisted.deviceId,status:'sending',type:'text',media:[]};appendDateSeparatorIfNeeded(document.getElementById('messages'),at);appendMessage(document.getElementById('messages'),temp,text,true,true);upsertRoomMessage(view.roomId,temp,{text,unread:0});if(!queuePendingTextSend({type:'message:send',roomId:view.roomId,clientMessageId:id,...enc,notificationPreview:window.FPMessagePreview225.pushPreview(text),replyToMessageId},{deviceId:persisted.deviceId}))throw Error('QUEUE');push('klipy-recent',slug);if(a.full)mode(a,false);};
    await window.FPSendManager177.dispatch(submit);
  }catch(e){if(live(a))alert(error(e));}finally{a.sending=false;}
}
function showModal(title){
  closeModal();const root=el('div','fp221-modal'),panel=el('section','fp221-dialog'),header=el('header'),body=el('div','fp221-dialog-body'),status=el('div','fp221-status');panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');header.append(btn('Назад',closeModal,'back'),el('strong','',title));panel.append(header,status,body);root.append(panel);document.body.append(root);const m={root,panel,body,status,header,identity:localKey(),generation:accountGeneration,release:window.FPLayer173?.claim('modal','stickers221'),cleanup:[]};modal=m;root.onclick=e=>{if(e.target===root)closeModal();};return m;
}
const liveModal229=m=>modal===m&&m.root.isConnected&&m.identity===localKey()&&m.generation===accountGeneration;
function modalAction229(m,action,after){
  return async()=>{
    if(!liveModal229(m)||m.busy)return;
    m.busy=true;m.status.textContent='';
    try{const result=await action();if(liveModal229(m)&&result!==false)await after?.(result);}
    catch(e){if(liveModal229(m))m.status.textContent=error(e);}
    finally{m.busy=false;}
  };
}
function closeModal(){if(!modal)return false;const m=modal;modal=null;m.cleanup.forEach(f=>{try{f();}catch{}});m.observer?.disconnect();m.root.querySelectorAll('video').forEach(releaseVideo226);m.release?.();m.root.remove();return true;}
async function openPack(id){
  const m=showModal('Набор стикеров');try{const {pack:p}=await api('pack',{id});if(modal!==m)return;m.header.querySelector('strong').textContent=p.title;m.body.append(el('p','','@'+p.author+' · '+p.subscribers+' добавили'));
    const g=el('div','fp-expression221-grid');m.body.append(g);for(const i of p.items){const b=btn(i.name,()=>{closeModal();if(active)void sendLocal(active,i);});b.append(assetMedia226(i,m));g.append(b);}
    m.body.append(btn('Добавить набор',modalAction229(m,async()=>{if(account())await api('subscribe',{id});else push('guest-packs',id,100);},()=>{closeModal();if(active)refresh(active);})),btn('Поделиться',async()=>{const u=location.origin+'/?stickerPack='+encodeURIComponent(id);try{await navigator.clipboard.writeText(u);m.status.textContent='Ссылка скопирована';}catch{const inp=el('input');inp.value=u;m.body.append(inp);inp.select();}}),btn('Пожаловаться',async()=>{const reason=prompt('Причина жалобы');if(!reason)return;try{await api('report',{id,reason});m.status.textContent='Жалоба отправлена';}catch(e){m.status.textContent=error(e);}}));
  }catch(e){if(modal===m)m.status.textContent=error(e);}
}
async function openManager(tab='mine'){
  const m=showModal('Стикеры и GIF'),navigation=el('div','fp-expression221-toolbar');m.body.append(navigation);for(const [id,name] of [['mine','Мои наборы'],['added','Добавленные'],['gifs','Мои GIF'],['favorite','Избранное'],['catalog','Каталог']])navigation.append(btn(name,()=>{if(id!==tab)openManager(id);}));
  const setting=el('label','fp221-toggle','Автоматическое воспроизведение');const check=el('input');check.type='checkbox';check.checked=autoplay();check.onchange=()=>{write(scoped('autoplay'),check.checked);window.dispatchEvent(new Event('fpchat:expressions-settings-changed'));for(const update of mountedAnimations)void update();m.root.querySelectorAll('video[data-src]').forEach(syncPickerAnimation);if(active)refresh(active);};setting.append(check);m.body.append(setting);
  const search=el('input');search.type='search';search.placeholder='Поиск наборов';const sort=el('select');for(const [value,label] of [['popular','Популярные'],['new','Новые']]){const o=el('option','',label);o.value=value;sort.append(o);}if(tab==='catalog')m.body.append(search,sort);
  const list=el('div','fp221-list');m.body.append(list);
  let seq=0,controller=null;
  const invalidate=()=>{seq++;controller?.abort();clearTimeout(m.timer);};
  const load=async(q='',page=0,append=false)=>{
    if(!liveModal229(m))return;
    invalidate();const n=seq,c=new AbortController();controller=c;
    const current=()=>liveModal229(m)&&n===seq&&!c.signal.aborted;
    m.status.textContent='';
    try{const d=await api('list',{q,page,sort:sort.value},c.signal);if(tab==='added'&&!d.registered)d.added=(await Promise.all(arr('guest-packs').slice(0,30).map(id=>api('pack',{id},c.signal).then(r=>r.pack).catch(()=>null)))).filter(Boolean);if(!current())return;if(!append){list.querySelectorAll('img,video[data-src]').forEach(v=>{m.observer?.unobserve(v);if(v.tagName==='VIDEO')releaseVideo226(v);});list.replaceChildren();}if(tab==='mine'){if(d.registered)list.append(btn('Создать набор',modalAction229(m,async()=>{const title=prompt('Название набора');if(!title?.trim())return false;return api('create',{title});},()=>openManager(tab))));else list.append(el('p','','Создание наборов доступно после входа.'));
      for(const p of d.own){const row=el('div','fp221-pack-row');row.append(el('strong','',p.title),el('small','',p.items.length+' стикеров · '+({pending:'На проверке',rejected:'Отклонён: '+p.reason,approved:'Одобрен',changes:'Есть неопубликованные изменения',draft:'Личный'}[p.status]||p.status)),btn('Открыть и редактировать',()=>managePack(p.id)));list.append(row);}}
      else if(tab==='gifs'){if(d.registered)list.append(btn('Добавить GIF',()=>chooseGIFFile2271(()=>{if(modal===m)void load();})));for(const i of d.gifs){const row=el('div','fp221-pack-row');row.append(assetMedia226(i,m),el('span','',i.name),dangerButton2261('Удалить',()=>confirmDeleteGIF2261(i,{back:()=>openManager('gifs'),done:()=>openManager('gifs')})));list.append(row);}}
      else if(tab==='favorite'){const known=[...d.own,...d.added,...d.public].flatMap(p=>p.items).concat(d.gifs),fav=d.registered?d.marks.filter(x=>x.kind==='favorite').map(x=>x.item):arr('favorite-ids').map(id=>known.find(x=>x.id===id)).filter(Boolean);for(const i of fav){const row=el('div','fp221-pack-row');row.append(assetMedia226(i,m),el('span','',i.name),btn('Убрать',async()=>{await mark(i,'favorite',true);load();}));list.append(row);}for(const slug of arr('klipy-favorite')){const row=el('div','fp221-pack-row');row.append(el('span','','GIF · KLIPY'),btn('Убрать',()=>{write(scoped('klipy-favorite'),arr('klipy-favorite').filter(x=>x!==slug));load();}));list.append(row);}}
      else{const packs=tab==='added'?d.added:d.public;for(const [index,p] of packs.entries()){const row=el('div','fp221-pack-row');row.append(el('strong','',p.title),el('small','',p.items.length+' стикеров · @'+p.author),btn('Открыть',()=>openPack(p.id)));if(tab==='added'){const reorder=async(ids)=>{if(account())await api('order',{ids});else write(scoped('guest-packs'),ids);load();};
        const move=delta=>{if(index+delta<0||index+delta>=packs.length)return;const ids=packs.map(x=>x.id);[ids[index],ids[index+delta]]=[ids[index+delta],ids[index]];void reorder(ids);};const up=btn('Выше',()=>move(-1),'up'),down=btn('Ниже',()=>move(1),'down');up.disabled=index===0;down.disabled=index===packs.length-1;row.append(up,down);
        row.draggable=true;row.ondragstart=e=>e.dataTransfer.setData('text/plain',p.id);row.ondragover=e=>e.preventDefault();row.ondrop=async e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain'),ids=packs.map(x=>x.id).filter(x=>x!==id);ids.splice(index,0,id);await reorder(ids);};row.append(btn('Убрать',async()=>{if(account())await api('subscribe',{id:p.id,remove:true});else write(scoped('guest-packs'),arr('guest-packs').filter(id=>id!==p.id));load();}));}list.append(row);}if(tab==='catalog'&&d.more)list.append(btn('Ещё',e=>{if(!current())return;e.currentTarget.remove();load(q,page+1,true);}));}
      if(!list.childElementCount)list.append(el('p','','Пока ничего нет'));
    }catch(e){if(current())m.status.textContent=error(e);}};
  sort.onchange=()=>load(search.value);
  search.oninput=()=>{invalidate();m.timer=setTimeout(()=>load(search.value),350);};
  m.cleanup.push(invalidate);await load();
}
async function managePack(id){
  const m=showModal('Редактировать набор');
  const edit=(path,payload)=>modalAction229(m,()=>api(path,payload),()=>managePack(id));
  try{
    const {pack:p}=await api('pack',{id});if(!liveModal229(m))return;
    const title=el('input');title.value=p.title;title.maxLength=80;title.placeholder='Название';
    m.body.append(title,btn('Сохранить название',modalAction229(m,()=>api('edit',{id,title:title.value}),()=>managePack(id))),btn('Добавить стикер',()=>chooseEditor('sticker',id)));
    for(const i of p.items){
      const row=el('div','fp221-pack-row');
      row.append(assetMedia226(i,m),el('span','',i.name),btn('Обложка',edit('edit',{id,cover:i.id})),btn('Удалить',modalAction229(m,()=>confirm('Убрать стикер из набора?')?api('remove-item',{id:i.id}):false,()=>managePack(id))));m.body.append(row);
    }
    m.body.append(el('p','','Доступ: '+p.visibility+' · '+p.status));
    for(const [v,label] of [['private','Личный'],['link','По ссылке'],['public','Отправить на модерацию']])m.body.append(btn(label,modalAction229(m,()=>v==='private'||confirm('Сделать изображения набора доступными другим пользователям?')?api('visibility',{id,visibility:v}):false,()=>managePack(id))));
    m.body.append(btn('Поделиться',()=>openPack(id)),btn('Удалить набор',modalAction229(m,()=>confirm('Удалить набор? Уже отправленные стикеры сохранятся в чатах.')?api('delete',{id}):false,()=>openManager())));
  }catch(e){if(liveModal229(m))m.status.textContent=error(e);}
}
// Ready animations are personal library imports, not editor projects.
// Keep the original bytes and use the existing authenticated upload/validation.
let gifImport2271=null;
function gifNotice2271(text){
  const node=el('div','p-toast206',text);node.setAttribute('role','status');node.dataset.gifImport2271='1';document.body.append(node);return node;
}
async function uploadOriginalGIF228(file,name,allowed){
  if(!file?.size)throw Error('INVALID_IMAGE');
  if(file.size>8*1024*1024)throw Error('IMAGE_TOO_LARGE');
  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('INVALID_IMAGE'));reader.readAsDataURL(file);});
  if(!allowed())throw Error('ROOM_CHANGED');
  return api('upload',{kind:'gif',name:name||file.name?.replace(/\.[^.]+$/,'').slice(0,80)||'GIF',data,reuseExisting:true});
}
async function saveSentGIFs228(files,allowed){
  const identity=localKey(),generation=accountGeneration;
  const current=()=>account()&&localKey()===identity&&accountGeneration===generation&&allowed();
  if(!current()||!files.length)return;
  let failed=0;
  for(const file of files){
    if(!current())return;
    try{await uploadOriginalGIF228(file,'',current);}catch{failed++;}
  }
  if(!current())return;
  refreshPersonalGIF2261();
  const notice=gifNotice2271(failed?'Сообщение отправлено. Не удалось сохранить GIF: '+failed:'GIF сохранены в «Мои GIF»');
  setTimeout(()=>notice.remove(),3000);
}
async function addOriginalGIF2271(source,{name='',allowed=()=>true,onSaved}={}){
  const identity=localKey(),generation=accountGeneration;
  const sameAccount=()=>account()&&localKey()===identity&&accountGeneration===generation;
  if(!sameAccount()||!allowed()||gifImport2271?.identity===identity)return;
  const job={identity,notice:gifNotice2271('Добавляем GIF…')};gifImport2271=job;
  let finished=false;
  const say=text=>{if(!sameAccount())return;job.notice.textContent=text;finished=true;};
  try{
    const file=await (typeof source==='function'?source():source);
    if(!sameAccount()||!allowed())return;
    const result=await uploadOriginalGIF228(file,name,()=>sameAccount()&&allowed());
    if(!sameAccount())return;
    refreshPersonalGIF2261();
    onSaved?.();
    say(result.reused?'GIF уже есть в «Мои GIF»':'GIF добавлена в «Мои GIF»');
  }catch(e){
    if(sameAccount()&&allowed())say(e?.message==='FORWARD_FORBIDDEN'?'Пересылка запрещена':error(e));
  }finally{
    if(gifImport2271===job)gifImport2271=null;
    if(finished&&sameAccount())setTimeout(()=>job.notice.remove(),2400);else job.notice.remove();
  }
}
function chooseGIFFile2271(onSaved){
  if(!account()){alert('Добавление GIF доступно только зарегистрированным пользователям.');return;}
  if(gifImport2271?.identity===localKey())return;
  const identity=localKey(),generation=accountGeneration;
  const input=el('input');input.type='file';input.accept='image/gif,image/webp,video/*,.gif,.webp,.mp4';
  input.onchange=()=>{
    const file=input.files?.[0];if(!file||localKey()!==identity||accountGeneration!==generation||!account())return;
    // Retain the existing explicit video-to-GIF workflow for other videos.
    if(file.type.startsWith('video/')&&file.type!=='video/mp4'&&!/\.mp4$/i.test(file.name)){void editor(file,'gif','');return;}
    void addOriginalGIF2271(file,{onSaved});
  };
  input.click();
}
function chooseEditor(kind,pack='',source=null){
  if(!account()){alert('Создание доступно только зарегистрированным пользователям.');return;}
  if(source){void editor(source,kind,pack);return;}
  const owner=accountGeneration,identity=localKey(),from=modal,fromPanel=active;
  const file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/gif,image/webp,video/*,.mp4';file.onchange=()=>{if(file.files?.[0]&&owner===accountGeneration&&identity===localKey()&&modal===from&&active===fromPanel)void editor(file.files[0],kind,pack);};file.click();
}
async function editor(file,kind,pack,legacyVideo=false){
  const owner=accountGeneration,m=showModal(kind==='gif'?'Добавить GIF':'Создать стикер'),E=window.FPStickerEditor221;let source=file,cv=null,original=null,undo=[],tool='erase',changed=false,busy=false;
  try{
    const mp4=kind==='gif'&&!legacyVideo&&(file.type==='video/mp4'||/\.mp4$/i.test(file.name));
    if(mp4&&file.type!=='video/mp4')file=new File([file],file.name,{type:'video/mp4'});
    if(!mp4&&(file.type.startsWith('video/')||/\.mp4$/i.test(file.name))){const start=el('input'),duration=el('input');start.type=duration.type='number';start.min=0;start.value=0;duration.min=.2;duration.max=4;duration.value=3;const preview=el('video');preview.src=URL.createObjectURL(file);preview.controls=true;preview.muted=true;m.cleanup.push(()=>URL.revokeObjectURL(preview.src));m.body.append(preview,el('label','','Начало (сек.)'),start,el('label','','Продолжительность (до 4 сек.)'),duration,btn('Создать анимацию',async()=>{if(busy)return;busy=true;try{const b=await E.clip(file,Number(start.value)||0,Number(duration.value)||3,(i,n)=>{m.status.textContent='Обработка '+Math.round(i/n*100)+'%';});if(modal===m&&owner===accountGeneration)await editor(new File([b],'animation.gif',{type:b.type}),kind,pack);}catch(e){m.status.textContent=error(e);}finally{busy=false;}}));return;}
    if(mp4){
      const v=configureGIFVideo226(el('video','fp221-preview')),u=URL.createObjectURL(file);v.preload='metadata';v.src=u;
      m.cleanup.push(()=>{releaseVideo226(v);URL.revokeObjectURL(u);});
      const originalInfo=el('p','fp221-status','MP4 · без перекодирования. Звук в чате выключен; оригинал может содержать аудиодорожку, доступную при сохранении файла.');
      m.body.append(v,originalInfo,btn('Обрезать в обычный GIF (с потерей качества)',()=>{void editor(file,kind,pack,true);}));
      if(file.size>8*1024*1024)throw Error('IMAGE_TOO_LARGE');
      await new Promise((resolve,reject)=>{
        let timer;const done=err=>{clearTimeout(timer);v.removeEventListener('loadedmetadata',ok);v.removeEventListener('error',bad);err?reject(err):resolve();};
        const ok=()=>done(),bad=()=>done(Error('VIDEO_DECODE'));timer=setTimeout(bad,10000);
        if(v.readyState>=1)ok();else{v.addEventListener('loadedmetadata',ok,{once:true});v.addEventListener('error',bad,{once:true});}
        m.cleanup.push(()=>done(Error('ROOM_CHANGED')));
      });
      if(modal!==m||owner!==accountGeneration)return;
      if(!Number.isFinite(v.duration)||v.duration<=0||v.duration>30.01||!v.videoWidth||!v.videoHeight||v.videoWidth>1920||v.videoHeight>1920||v.videoWidth*v.videoHeight>1920*1080)throw Error('INVALID_MP4');
      originalInfo.textContent='MP4 · '+v.videoWidth+' × '+v.videoHeight+' · '+v.duration.toFixed(1)+' сек. Без перекодирования. В чате без звука; аудиодорожка исходника может сохраниться в файле.';
      void v.play().catch(()=>{});
    }else{
    if(file.size>8*1024*1024)throw Error('IMAGE_TOO_LARGE');
    const isAnimated=file.type==='image/gif'||(file.type==='image/webp'&&new Uint8Array(await file.slice(0,30).arrayBuffer())[20]&2);const animated=!!isAnimated;
    if(kind==='gif'&&!animated)throw Error('ANIMATION_REQUIRED');
    if(animated){const img=el('img','fp221-preview');img.src=URL.createObjectURL(file);m.cleanup.push(()=>URL.revokeObjectURL(img.src));m.body.append(img,el('p','fp221-status','Анимация сохранится без обрезки кадров. Удаление фона доступно для статичных изображений.'));}
    else{cv=await E.decode(file);if(modal!==m)return;original=document.createElement('canvas');original.width=cv.width;original.height=cv.height;original.getContext('2d').drawImage(cv,0,0);const holder=el('div','fp221-canvas');holder.append(cv);m.body.append(holder);const toolbar=el('div','fp-expression221-toolbar');m.body.append(toolbar);
      const saveUndo=()=>{const n=document.createElement('canvas');n.width=cv.width;n.height=cv.height;n.getContext('2d').drawImage(cv,0,0);undo.push({canvas:n,original});if(undo.length>5)undo.shift();changed=true;};
      function swap(n){cv=n;holder.replaceChildren(cv);wire();}
      function wire(){let painting=false;function draw(ev){if(!painting)return;const r=cv.getBoundingClientRect(),x=(ev.clientX-r.left)*cv.width/r.width,y=(ev.clientY-r.top)*cv.height/r.height,ctx=cv.getContext('2d');ctx.save();ctx.beginPath();ctx.arc(x,y,Math.max(6,cv.width/30),0,2*Math.PI);if(tool==='erase'){ctx.globalCompositeOperation='destination-out';ctx.fill();}else if(original.width===cv.width&&original.height===cv.height){ctx.clip();ctx.drawImage(original,0,0);}ctx.restore();}cv.onpointerdown=e=>{e.preventDefault();saveUndo();painting=true;cv.setPointerCapture(e.pointerId);draw(e);};cv.onpointermove=draw;cv.onpointerup=cv.onpointercancel=()=>painting=false;}
      wire();toolbar.append(btn('Убрать фон',()=>{saveUndo();E.removeBackground(cv);}),btn('Ластик',()=>tool='erase'),btn('Восстановить',()=>tool='restore'),btn('Повернуть',()=>{saveUndo();original=E.rotate(original);swap(E.rotate(cv));}),btn('Обрезать',()=>{const p=prompt('Отступы слева, сверху, справа, снизу (%):','0,0,0,0');if(!p)return;const v=p.split(',').map(Number);if(v.length!==4||v.some(x=>!Number.isFinite(x)||x<0||x>90)||v[0]+v[2]>=100||v[1]+v[3]>=100)return;saveUndo();original=E.crop(original,...v);swap(E.crop(cv,...v));}),btn('Отменить',()=>{if(undo.length){const u=undo.pop();original=u.original;swap(u.canvas);}}));
      const range=el('input');range.type='range';range.min=0;range.max=100;range.value=0;m.body.append(el('label','','Сглаживание краёв'),range);range.onchange=()=>{saveUndo();E.smooth(cv,Number(range.value));};
    }
    }
    const name=el('input');name.placeholder='Название';name.value=file.name.replace(/\.[^.]+$/,'').slice(0,80);const emoji=el('input');emoji.placeholder='Эмодзи и теги (поиск)';m.body.append(name,emoji);
    let select=null;if(kind==='sticker'){const d=await api('list');if(modal!==m)return;select=el('select');for(const p of d.own){const o=el('option','',p.title);o.value=p.id;select.append(o);}const opt=el('option','','Создать новый набор');opt.value='';select.append(opt);if(pack)select.value=pack;m.body.append(select);}
    m.body.append(btn('Сохранить',async()=>{if(busy||owner!==accountGeneration||modal!==m)return;busy=true;try{let id=select?.value||'';if(kind==='sticker'&&!id){const title=prompt('Название нового набора');if(!title?.trim())return;id=(await api('create',{title})).id;}const blob=cv&&changed?await E.fileBlob(cv):file;if(blob.size>8*1024*1024)throw Error('IMAGE_TOO_LARGE');const data=await new Promise((r,j)=>{const f=new FileReader();f.onload=()=>r(String(f.result).split(',')[1]);f.onerror=j;f.readAsDataURL(blob);});if(modal!==m||owner!==accountGeneration)return;await api('upload',{kind,pack:id,name:name.value,emoji:emoji.value,data});if(modal===m){closeModal();if(active)refresh(active);}}catch(e){m.status.textContent=error(e);}finally{busy=false;}}));
  }catch(e){if(modal===m)m.status.textContent=error(e);}
}
// Resolve visible external references in batches, scoped to the current room
// generation. Only in-flight promises and mounted-row metadata are retained;
// no provider content, URL or response is stored by FPChat.
let externalQueue=null;
function lookupExternal(view,slug){
  if(!viewCurrent221(view))return Promise.reject(Error('ROOM_CHANGED'));
  if(!externalQueue||externalQueue.token!==view.token||externalQueue.identity!==localKey()){
    externalQueue={token:view.token,identity:localKey(),view,entries:new Map(),timer:null};
  }
  const q=externalQueue,existing=q.entries.get(slug);if(existing)return existing.promise;
  const entry={};entry.promise=new Promise((resolve,reject)=>Object.assign(entry,{resolve,reject}));q.entries.set(slug,entry);
  if(q.timer===null)q.timer=setTimeout(()=>flushExternal(q),35);
  return entry.promise;
}
function flushExternal(q){
  q.timer=null;const pending=[...q.entries].filter(([,entry])=>!entry.started);
  for(let offset=0;offset<pending.length;offset+=24){
    const batch=pending.slice(offset,offset+24);batch.forEach(([,entry])=>entry.started=true);
    const fail=e=>batch.forEach(([,entry])=>entry.reject(e));
    if(q.identity!==localKey()||!viewCurrent221(q.view)){fail(Error('ROOM_CHANGED'));batch.forEach(([id])=>q.entries.delete(id));continue;}
    void requestGIF('items',{slugs:batch.map(([id])=>id).join(',')},q.view.context?.signal).then(async data=>{
      const items=resultItems(data),found=new Map(items.map(item=>[item.slug,item])),missing=[];
      // Never map an ambiguous multi-item response by index. A legacy alias
      // can still resolve through the provider's working single-item path.
      for(const [id,entry] of batch){
        const item=found.get(id)||(batch.length===1&&items.length===1?items[0]:null);
        if(item&&rendition(item,'hd'))entry.resolve(item);
        else if(batch.length>1)missing.push([id,entry]);
        else entry.reject(Error('UNAVAILABLE'));
      }
      // Only unmatched references get one fallback, sequentially and
      // deduplicated for this room generation. No persistent provider cache.
      for(const [id,entry] of missing){
        if(q.identity!==localKey()||!viewCurrent221(q.view)){entry.reject(Error('ROOM_CHANGED'));continue;}
        try{
          const one=resultItems(await requestGIF('items',{slugs:id},q.view.context?.signal));
          if(one.length===1&&rendition(one[0],'hd'))entry.resolve(one[0]);
          else entry.reject(Error('UNAVAILABLE'));
        }catch(e){
          entry.reject(e);
          if(e.message==='KLIPY_429'){for(const [,remaining] of missing)remaining.reject(e);break;}
        }
      }
    },fail).catch(fail).finally(()=>{for(const [id] of batch)q.entries.delete(id);});
  }
}
function trackAnimation(row,view,element,update,stop){
  let disposed=false;
  const obs=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    if(!disposed)void update(entries.some(e=>e.isIntersecting));
  },{root:view.group230?.feed||document.getElementById('messages')}):null;
  let group=animationRows.get(row);
  if(!group){group=new Set();animationRows.set(row,group);}
  const dispose=()=>{if(disposed)return;disposed=true;obs?.disconnect();stop();mountedAnimations.delete(update);view.context?.signal?.removeEventListener('abort',dispose);group.delete(dispose);if(!group.size)animationRows.delete(row);};
  group.add(dispose);mountedAnimations.add(update);
  view.context?.signal?.addEventListener('abort',dispose,{once:true});
  if(obs)obs.observe(element);else void update(true);
}
function sizeGIF2262(frame,w,h,allowUpscale=true){
  w=Number(w);h=Number(h);
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0){w=180;h=120;}
  const scale=Math.min(240/w,240/h,allowUpscale?Infinity:1);
  frame.style.width=Math.max(1,Math.round(w*scale))+'px';
  frame.style.aspectRatio=w+'/'+h;
}
function decorateExternal(row,view,p){
  const label=row.querySelector('.message-text');if(!label)return;
  const frame=el('div','fp223-external-frame'),img=el('img','fp221-external-gif'),action=btn('Загрузить GIF',()=>{
    manual=true;if(failed){failed=false;item=null;failedURLs.clear();singleRetry=true;}void update();
  }),status=el('small','fp223-gif-status');
  img.referrerPolicy='no-referrer';img.decoding='async';img.alt='GIF';img.hidden=true;
  action.classList.add('fp223-gif-action');status.hidden=true;
  const initial=dimensions227(p.w,p.h);
  // Keep a usable retry target even for extremely narrow/tall GIFs; the
  // image itself keeps its proportions (object-fit: contain).
  const sizeFrame=(w,h)=>{const scale=Math.min(240/w,240/h);const width=Math.max(96,Math.round(w*scale)),height=Math.max(48,Math.round(h*scale));frame.style.width=width+'px';frame.style.aspectRatio=width+'/'+height;};
  let sizeKnown=!!initial.w;if(sizeKnown)sizeFrame(initial.w,initial.h);else{frame.style.width='180px';frame.style.aspectRatio='3/2';}
  frame.append(img,action,status);label.replaceChildren(frame);row.querySelector('.meta')?.prepend(el('small','fp223-gif-credit','KLIPY'));
  let visible=false,disposed=false,loading=false,manual=false,failed=false,item=null,sourceURL=null,singleRetry=false;
  const failedURLs=new Set();
  const admitted=()=>!disposed&&row.isConnected&&viewCurrent221(view)&&visible&&!document.hidden&&(autoloadGIF()||manual);
  const setSource=url=>{
    if(url){if(sourceURL!==url){sourceURL=url;img.hidden=true;img.src=url;}}
    else{sourceURL=null;img.hidden=true;if(img.hasAttribute('src'))img.removeAttribute('src');}
  };
  const size=(w,h)=>{const dim=dimensions227(w,h);if(!sizeKnown&&dim.w){sizeKnown=true;sizeFrame(dim.w,dim.h);}};
  const showAction=text=>{frame.classList.add('fp224-gif-placeholder');action.hidden=false;action.textContent=text;action.setAttribute('aria-label',text==='GIF · Повторить'?'Повторить':text);status.hidden=true;};
  const hideAction=()=>{frame.classList.remove('fp224-gif-placeholder');action.hidden=true;status.hidden=true;};
  const showError=()=>{failed=true;setSource(null);showAction('GIF · Повторить');};
  img.onload=()=>{if(sourceURL&&img.naturalWidth>0){size(img.naturalWidth,img.naturalHeight);img.hidden=false;if(autoplay()||manual)hideAction();}};
  img.onerror=()=>{
    // Removing src on scrolling, tab hiding or disposing is not a CDN error.
    if(!sourceURL||!admitted()||img.getAttribute('src')!==sourceURL)return;
    failedURLs.add(sourceURL);setSource(null);void update();
  };
  const update=async(next)=>{
    if(typeof next==='boolean')visible=next;
    if(disposed||!row.isConnected||!viewCurrent221(view))return;
    if(!autoloadGIF()&&!manual){setSource(null);showAction('Загрузить GIF');return;}
    if(!visible||document.hidden){
      setSource(null);
      if(!failed){frame.classList.add('fp224-gif-placeholder');status.textContent='GIF';status.hidden=false;}return;
    }
    if(failed){showAction('GIF · Повторить');return;}
    if(!item){
      if(loading)return;loading=true;frame.classList.add('fp224-gif-placeholder');action.hidden=true;status.hidden=false;status.textContent='GIF';
      try{
        if(singleRetry){
          singleRetry=false;
          const items=resultItems(await requestGIF('items',{slugs:p.id},view.context?.signal));
          item=items.length===1&&rendition(items[0],'hd')?items[0]:null;
        }else item=await lookupExternal(view,p.id);
      }
      catch{failed=true;}
      finally{loading=false;}
      if(disposed||!row.isConnected||!viewCurrent221(view))return;
      if(!item){showError();return;}
      return update();
    }
    status.hidden=true;img.alt=item.title||'GIF';
    const play=autoplay()||manual;
    const candidate=renditions(item,play?'hd':'sm',play?'gif':'jpg').find(f=>!failedURLs.has(f.url));
    if(!candidate){
      if(play)showError();else{setSource(null);showAction('Воспроизвести GIF');}
      return;
    }
    if(play){if(sourceURL===candidate.url&&!img.hidden)hideAction();else{frame.classList.add('fp224-gif-placeholder');action.hidden=true;status.textContent='GIF';status.hidden=false;}}else showAction('Воспроизвести GIF');
    size(Number(candidate.width),Number(candidate.height));setSource(candidate.url);
  };
  action.addEventListener('click',e=>{e.stopPropagation();});
  action.hidden=autoloadGIF();
  if(!action.hidden)showAction('Загрузить GIF');else{frame.classList.add('fp224-gif-placeholder');status.textContent='GIF';status.hidden=false;}
  trackAnimation(row,view,frame,update,()=>{disposed=true;setSource(null);});
}
async function animationBlob(view,item,signal){
  if(view.group230)return item.resolve(signal);
  const st=STORAGE.get(STORAGE.roomState(view.roomId));if(!st?.deviceId)throw Error('ROOM_CHANGED');
  return readEncryptedMedia174('/api/media/'+encodeURIComponent(item.public_id)+'/blob?deviceId='+encodeURIComponent(st.deviceId),item.mime_type,view.key,{signal});
}
function decorateMP4GIF226(row,view,item,tile,img){
  tile.classList.add('fp226-gif-tile');tile.querySelector('.media-video-badge')?.remove();
  sizeGIF2262(tile,item.width,item.height);
  tile.setAttribute('aria-label','GIF');
  const video=configureGIFVideo226(el('video','fp226-chat-gif'));video.preload='auto';video.hidden=true;video.addEventListener('loadedmetadata',()=>sizeGIF2262(tile,video.videoWidth,video.videoHeight));
  const action=el('span','fp223-local-gif-action','GIF · Загрузить');tile.append(video,action);
  let visible=false,disposed=false,manual=false,loading=false,controller=null,url=null,failed=false;
  let blocked=false;
  const stop=()=>{
    blocked=false;controller?.abort();controller=null;
    if(url){releaseVideo226(video);URL.revokeObjectURL(url);url=null;}
    video.hidden=true;img.hidden=false;
  };
  const admitted=()=>!disposed&&visible&&!document.hidden&&row.isConnected&&viewCurrent221(view)&&(autoloadGIF()||manual)&&(autoplay()||manual);
  const update=async(next)=>{
    if(typeof next==='boolean')visible=next;
    if(disposed)return;
    action.hidden=!failed&&(autoloadGIF()&&autoplay()||manual);
    action.textContent=failed?'GIF · Повторить':autoloadGIF()?'GIF · Воспроизвести':'GIF · Загрузить';
    if(!admitted()){stop();return;}
    if(blocked){action.hidden=false;action.textContent='GIF · Воспроизвести';return;}
    if(failed||url||loading)return;
    loading=true;const c=new AbortController();controller=c;
    try{
      const blob=await animationBlob(view,item,c.signal);
      if(c.signal.aborted||!admitted())return;
      url=URL.createObjectURL(blob);video.src=url;video.hidden=false;
      try{await video.play();}catch(e){
        if(c.signal.aborted||!admitted())return;
        if(e.name!=='NotAllowedError')throw e;
        // iOS may require a direct gesture. Keep the authorised blob ready.
        blocked=true;action.hidden=false;action.textContent='GIF · Воспроизвести';return;
      }
      if(c.signal.aborted||!admitted()||!url)return;
      video.hidden=false;img.hidden=true;action.hidden=true;
    }catch(e){if(!c.signal.aborted&&admitted()){failed=true;stop();action.hidden=false;action.textContent='GIF · Повторить';}}
    finally{loading=false;if(controller===c)controller=null;if(c.signal.aborted&&admitted()&&!failed&&!url)void update();}
  };
  tile.addEventListener('click',e=>{
    if(blocked&&url&&admitted()){
      e.preventDefault();e.stopImmediatePropagation();const source=url;
      video.play().then(()=>{if(url===source&&admitted()){blocked=false;img.hidden=true;action.hidden=true;}}).catch(()=>{if(source===url){failed=true;stop();action.hidden=false;action.textContent='GIF · Повторить';}});
      return;
    }
    if(!action.hidden||loading){e.preventDefault();e.stopImmediatePropagation();if(!loading){manual=true;failed=false;void update();}}
  },true);
  trackAnimation(row,view,tile,update,()=>{disposed=true;stop();});
}
function decorateImageAnimation2262(row,view,tile,img,item,isGIF){
  if(isGIF){
    tile.classList.add('fp2262-gif-image');tile.setAttribute('aria-label','GIF');
    if(row.classList.contains('fp2262-gif-message'))sizeGIF2262(tile,item.width,item.height);
  }
  let visible=false,disposed=false,loading=false,controller=null,url=null,manual=false,failed=false;
  const action=isGIF?el('span','fp223-local-gif-action','GIF · Загрузить'):null;
  if(action){tile.append(action);action.hidden=autoloadGIF()&&autoplay();tile.addEventListener('click',e=>{
    if(!action.hidden||loading){e.preventDefault();e.stopImmediatePropagation();if(!loading){manual=true;failed=false;void update();}}
  },true);}
  const stop=()=>{controller?.abort();controller=null;if(url){URL.revokeObjectURL(url);url=null;}delete img.dataset.full221;if(img.dataset.thumb221)img.src=img.dataset.thumb221;else img.removeAttribute('src');};
  const admitted=()=>!disposed&&visible&&!document.hidden&&row.isConnected&&viewCurrent221(view)&&(!isGIF||autoloadGIF()||manual)&&(autoplay()||manual);
  const update=async(next)=>{
    if(typeof next==='boolean')visible=next;
    if(disposed)return;
    if(action){action.hidden=!failed&&(autoloadGIF()&&autoplay()||manual);action.textContent=failed?'GIF · Повторить':autoloadGIF()?'GIF · Воспроизвести':'GIF · Загрузить';}
    if(!admitted()){stop();return;}if(url||loading||failed)return;
    loading=true;const c=new AbortController();controller=c;
    try{
      const blob=await animationBlob(view,item,c.signal);
      if(c.signal.aborted||!admitted())return;
      if(!img.dataset.thumb221&&img.getAttribute('src'))img.dataset.thumb221=img.src;
      url=URL.createObjectURL(blob);img.dataset.full221=url;img.src=url;
    }catch{if(!c.signal.aborted&&admitted()){failed=true;if(action){action.hidden=false;action.textContent='GIF · Повторить';}}}
    finally{loading=false;if(controller===c)controller=null;if(c.signal.aborted&&admitted()&&!failed)void update();}
  };
  if(action)img.addEventListener('error',()=>{if(url&&admitted()&&img.getAttribute('src')===url){failed=true;stop();action.hidden=false;action.textContent='GIF · Повторить';}});
  if(isGIF)img.addEventListener('load',()=>{if(img.dataset.full221&&row.classList.contains('fp2262-gif-message'))sizeGIF2262(tile,img.naturalWidth,img.naturalHeight);});
  trackAnimation(row,view,tile,update,()=>{disposed=true;stop();});
}
function decorate(row,message,text,view){
  const p=parse(text),media=Array.isArray(message.media)?message.media:[];
  const videoGIF=media.length===1&&media[0].media_kind==='video'&&window.FPMessagePreview225.isGIFMedia(media[0],text);
  const expression=!!p&&(p.kind==='klipy'?message.type==='text':media.length===1&&(media[0].media_kind==='image'||videoGIF));
  if(expression){
    row.classList.add('fp-expression221-message');row.dataset.expression221=p.kind;
    if(p.kind==='klipy'){row.dataset.expressionAsset221=p.id;row.classList.add('fp2262-gif-message');decorateExternal(row,view,p);return;}
    if(!p.indices228)row.querySelector('.message-text')?.remove();row.dataset.expressionAsset221=p.id;row.dataset.expressionPack221=p.pack;
  }
  const isSingleGIF=media.length===1&&window.FPMessagePreview225.isGIFMedia(media[0],text);
  if(isSingleGIF){row.classList.add('fp2262-gif-message','fp-expression221-message');}
  for(const tile of row.querySelectorAll('.media-tile')){
    const item=media[Number(tile.dataset.mediaIndex||0)],img=tile.querySelector('img');
    if(!item||!img)continue;
    if(item.media_kind==='video'&&(videoGIF||item.__fpGif226)){decorateMP4GIF226(row,view,item,tile,img);continue;}
    const gif=window.FPMessagePreview225.isGIFMedia(item,text);
    if(gif||expression&&/image\/(gif|webp)/i.test(item.mime_type||''))decorateImageAnimation2262(row,view,tile,img,item,gif);
  }
}
function updateBadge(){const back=document.querySelector('.fp-header221>#backMob');if(!back||typeof state==='undefined')return;const count=state.chats.reduce((n,c)=>n+(c.roomId===state.roomId?0:Number(c.unread)||0),0);let badge=back.querySelector('.fp221-back-count');if(!count){badge?.remove();return;}if(!badge){badge=el('span','fp221-back-count');back.append(badge);}const value=count>99?'99+':String(count);if(badge.textContent!==value)badge.textContent=value;}
function header(view){
  const h=document.querySelector('.chat-header'),back=h?.querySelector('#backMob');
  const identity=h?.querySelector('#roomInfo191')?.parentElement,actions=h?.querySelector('.chat-header-actions');
  if(!h||!back||!identity||!actions)return;
  // Build 222: move the existing nodes, not clones. Their room-scoped
  // listeners, identity, avatar cache and refresh state remain authoritative.
  h.classList.add('fp-header221','fp-header222');
  h.prepend(back);
  if(!back.dataset.fp222Icon){const badge=back.querySelector('.fp221-back-count');back.innerHTML=svg('back');if(badge)back.append(badge);back.dataset.fp222Icon='1';}
  let glass=h.querySelector(':scope > .fp-header222-glass');
  if(!glass){glass=el('div','fp-header222-glass');back.after(glass);}
  if(identity.parentElement!==glass)glass.append(identity);
  if(actions.parentElement!==glass)glass.append(actions);
  const refresh=actions.querySelector('#reloadBtn'),menu=actions.querySelector('#menuBtn');
  if(refresh&&!refresh.querySelector('svg'))refresh.innerHTML=svg('refresh');
  if(menu&&!menu.querySelector('svg'))menu.innerHTML=svg('more');
  updateBadge();
}
function messageMenu(context,menu,build,closeContext,sourceFile){
  const row=context.original,p=row?.dataset.expression221||(context.mediaKind==='gif'||row?.classList.contains('fp2262-gif-message')?'gif':'');
  if(!p)return;
  if(p==='klipy'){
    const slug=row.dataset.expressionAsset221;if(!window.FPMessagePreview225.validProviderSlug(slug))return;
    const saved=arr('klipy-favorite').includes(slug);
    menu.prepend(build(svg('bookmark'),saved?'Убрать из избранного':'В избранное',()=>{if(saved)write(scoped('klipy-favorite'),arr('klipy-favorite').filter(id=>id!==slug));else push('klipy-favorite',slug);closeContext();}));return;
  }
  const group=context.group230,id=row.dataset.expressionAsset221,pack=row.dataset.expressionPack221,roomId=group?'group230:'+group.id:state.roomId;
  if(id){
    const favorite=build(svg('bookmark'),'В избранное',async()=>{closeContext();try{await mark({id},'favorite');}catch{alert('Этот стикер недоступен в каталоге. Можно сохранить собственную копию, если пересылка разрешена.');}});
    menu.append(favorite);favorite.hidden=true;
    void fetch('/api/stickers221/asset/'+encodeURIComponent(id),{method:'HEAD',cache:'no-store'}).then(r=>{if(favorite.isConnected)favorite.hidden=!r.ok;}).catch(()=>{});
  }
  if(pack){const open=build('▦','Открыть набор',()=>{closeContext();openPack(pack);});menu.append(open);open.hidden=true;void api('pack',{id:pack}).then(()=>{if(open.isConnected)open.hidden=false;}).catch(()=>{});}
  if(account()&&sourceFile){
    const save=build(svg('plus'),p==='gif'?'Добавить GIF':'Сохранить стикер',async()=>{
      const view=group?null:captureRoomView170(),current=()=>group?group.current():isRoomViewCurrent170(view);closeContext();
      if(p==='gif'){void addOriginalGIF2271(sourceFile,{name:'GIF',allowed:current});return;}
      try{const file=await sourceFile();if(current())chooseEditor('sticker','',file);}catch{if(current())alert('Изображение недоступно или пересылка запрещена.');}
    });
    save.hidden=true;menu.append(save);void window.FPForward214?.eligible(roomId,[context.messageId]).then(ok=>{if(save.isConnected&&(group?group.current():state.roomId===roomId))save.hidden=!ok;});
  }
}

async function moderation(){
  const m=showModal('Модерация стикеров');
  try{const d=await api('moderation');if(modal!==m)return;
    m.body.append(el('h3','','На проверке'));
    for(const p of d.pending){const card=el('div','fp221-pack-row'),g=el('div','fp-expression221-grid');card.append(el('strong','',p.title+' · @'+p.author));for(const i of p.items){const img=el('img');img.src=i.url+'?review=1';img.alt=i.name;g.append(img);}card.append(g);
      const review=async(action)=>{const reason=action==='approve'?'':prompt('Причина отклонения');if(action!=='approve'&&!reason)return;try{await api('review',{id:p.id,revision:p.revision,action,reason});if(liveModal229(m))moderation();}catch(e){m.status.textContent=error(e);}};card.append(btn('Одобрить',()=>review('approve')),btn('Отклонить',()=>review('reject')));m.body.append(card);}
    if(!d.pending.length)m.body.append(el('p','','Нет ожидающих наборов'));
    m.body.append(el('h3','','Жалобы'));for(const r of d.reported){const card=el('div','fp221-pack-row');card.append(el('strong','',r.title),el('p','',r.reason),btn('Снять с публикации',async()=>{const reason=prompt('Причина');if(!reason)return;try{await api('review',{id:r.pack,action:'unpublish',reason});if(liveModal229(m))moderation();}catch(e){m.status.textContent=error(e);}}));m.body.append(card);}
    m.body.append(el('h3','','Журнал'));for(const log of d.log)m.body.append(el('p','',new Date(log.created).toLocaleString()+' · '+log.action+' · '+(log.reason||'—')));
  }catch(e){m.status.textContent=error(e);}
}
window.FPExpressions221=Object.freeze({moderation,bind,header,closeGroup(form){if(active?.form===form){close();closeModal();}},groupPanelOpen:form=>active?.form===form,disposeGroup(row){for(const dispose of animationRows.get(row)||[])dispose();},updateBadge,back,close,openManager,openPack,chooseEditor,parse,summary,decorate,messageMenu,requestGIF,api,saveSentGIFs228,autoplay,autoloadGIF,setAutoloadGIF,closeModal});
window.addEventListener('fpchat:room-context-ended',()=>{close();closeModal();});
window.addEventListener('fpchat:boot-ready',()=>{const url=new URL(location.href),id=url.searchParams.get('stickerPack');if(id&&/^[a-f0-9-]{36}$/i.test(id)){url.searchParams.delete('stickerPack');history.replaceState(history.state,'',url.href);openPack(id);}}, {once:true});
window.addEventListener('fpchat:account-change',()=>{const identity=localKey();if(identity===lastIdentity)return;lastIdentity=identity;accountGeneration++;gifImport2271?.notice.remove();close();closeModal();});
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented||!(active||modal))return;
  const viewer=document.querySelector('.fp-gallery134 .media-viewer-close');
  if(window.FPMediaGallery217?.back()||(viewer&&(viewer.click(),true))||window.FPBack192?.back()||back()){
    e.preventDefault();e.stopImmediatePropagation();
  }
},true);
let domWired=false;function wireDOM(){if(domWired||!window.FPDOM173)return;domWired=true;FPDOM173.on('message','unmounted',({node})=>{if(!node.isConnected)for(const dispose of animationRows.get(node)||[])dispose();});}
wireDOM();window.addEventListener('fpchat:boot-ready',wireDOM,{once:true});
document.addEventListener('visibilitychange',()=>{for(const update of mountedAnimations)void update();if(active){active.panel.querySelectorAll('img[data-src],video[data-src]').forEach(syncPickerAnimation);if(!document.hidden){active.body.onscroll?.();if(!modal&&!active.sending&&active.sub==='mine')refreshPersonalGIF2261();}}if(modal)modal.root.querySelectorAll('video[data-src]').forEach(syncPickerAnimation);});
})();
