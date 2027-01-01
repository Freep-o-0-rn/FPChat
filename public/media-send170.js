/* Existing media-submit owner, build 212.
 * Preview mounts, preparation/upload and acknowledged send have independent
 * lifetimes. Only ready, encrypted albums enter the existing live send queue.
 * No persisted plaintext files, second socket, or second transport owner. */
(() => {
  if (window.__fpMediaSend170Installed) return;
  window.__fpMediaSend170Installed = true;
  const contexts=window.FPRoomContext170;
  if(!contexts||typeof sendMediaFromPreview!=='function')return;
  const legacySendMediaFromPreview=sendMediaFromPreview;
  const previews=new Map();
  const PARALLEL=2, MAX_PARALLEL_SOURCE_BYTES=110*1024*1024;
  // The existing AES-GCM worker buffers one file per album. Admit two small
  // transfers, but not two near-limit files that would multiply mobile RAM.
  const peakBytes=p=>Math.max(1,...p.items.map(i=>i.file.size+(i.thumbnailBlob?.size||0)));
  let activeUploads=0,activeBytes=0,dock=null,dockObserver=null,restoring=false;
  const profile=()=>[localStorage.getItem(STORAGE.deviceId),localStorage.getItem('fpchat:account200')];
  const sameProfile=p=>{const current=profile();return p.profile.every((value,i)=>value===current[i]);};
  const stored=p=>STORAGE.get(STORAGE.roomState(p.roomId));
  const access=p=>sameProfile(p)&&(p.media230?p.media230.alive():stored(p)?.deviceId===p.deviceId&&stored(p)?.secret===p.secret&&!state.chats.find(c=>c.roomId===p.roomId)?.closed);
  const tracked=p=>!!p&&previews.get(p.id212)===p&&!p.cancelled&&!p.committed;
  const liveView=p=>p.media230?p.media230.live():state.roomId===p.roomId&&contexts.current()?.roomId===p.roomId&&contexts.isCurrent(contexts.current());
  const safeProgress=(node,value)=>{if(node?.isConnected&&node.textContent!==value)node.textContent=value;};
  const currentContext=()=>{const c=contexts.current();return contexts.isCurrent(c)&&state.roomId===c.roomId?c:null;};
  const isFile=p=>p.items.every(item=>item.kind==='file');
  const title=p=>{
    const n=p.items.length,i=n%10,plural=(single,few,many)=>n%100>=11&&n%100<=14?many:i===1?single:i>=2&&i<=4?few:many;
    return n+' '+(isFile(p)?plural('файл','файла','файлов'):p.items.every(x=>x.kind==='image')?plural('фотография','фотографии','фотографий'):p.items.every(x=>x.kind==='video')?'видео':plural('вложение','вложения','вложений'));
  };
  const statusText=p=>{
    switch(p.status){
      case 'draft':return 'Черновик · '+title(p);
      case 'waiting-slot':return 'Ожидает загрузки';
      case 'waiting-network':return 'Ожидает подключения';
      case 'uploading':return 'Загрузка '+p.progress+'%';
      case 'queued':return state.ws?.readyState===WebSocket.OPEN&&state.ws.deviceId===p.deviceId?'Готово к отправке':'Ожидает подключения';
      case 'sending':return 'Отправка…';
      case 'unconfirmed':return 'Нет подтверждения · повторите';
      case 'unavailable':return 'Чат недоступен';
      case 'error':return p.groupError||'Не удалось отправить';
      default:return '';
    }
  };
  const submitted=p=>p.queued&&(p.hasTransmitted||Number(pendingTextSends.get(p.clientMessageId)?.attempts)>0);
  const canCancel=p=>!p.groupCommitting&&!submitted(p)&&!p.committed&&!p.scheduleCommitPending;
  const retryable=p=>['error','unconfirmed','waiting-network'].includes(p.status);
  // Build 228: clipboard/drop are just sources of Files for the existing
  // preview, uploader, limits, encryption and acknowledged-send owner.
  const mime228={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime'};
  let ingressJob228=null;
  function notice228(text){const n=document.createElement('div');n.className='p-toast206';n.setAttribute('role','status');n.textContent=text;document.body.append(n);setTimeout(()=>n.remove(),3000);}
  function transferFiles228(data){
    if(!data)return [];
    // files and items often hold the very same clipboard representations.
    // Prefer one list; never concatenate them or dedupe distinct same-name files.
    const files=Array.from(data.files||[]);
    if(files.length)return files;
    return Array.from(data.items||[]).filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter(Boolean);
  }
  function fileTransfer228(data){return !!data&&(Array.from(data.types||[]).includes('Files')||Array.from(data.items||[]).some(i=>i.kind==='file')||Number(data.files?.length)>0);}
  const canAppend2291=p=>tracked(p)&&access(p)&&!p.started;
  function validIngress228(view,preview=null,allowPreparing=false){
    if(view?.media230)return view.media230.canPick()&&!window.FPAccount200?.shouldLock204?.()&&
      (preview?mediaPreviewState===preview&&canAppend2291(preview)&&liveView(preview)&&(!preview.preparing||allowPreparing):!mediaPreviewState);
    const form=document.getElementById('sendForm'),input=form?.querySelector('#msgInput');
    return !!(view&&isRoomViewCurrent170(view)&&chatViewReadyRoomId===view.roomId&&input?.isConnected&&!input.disabled&&!input.readOnly&&
      !form.closest('.room-closed,.fp-editing-message')&&!form.matches('.fp-voice-recording,.fp-voice-previewing,.fp-voice-processing')&&
      !state.chats.find(c=>c.roomId===view.roomId)?.closed&&!window.FPForward214?.hasDraft(view.roomId)&&
      !window.FPAccount200?.shouldLock204?.()&&(preview?mediaPreviewState===preview&&canAppend2291(preview)&&liveView(preview)&&(!preview.preparing||allowPreparing):!mediaPreviewState));
  }
  function gifFrameCount228(bytes){
    const b=bytes;if(b.length<13||!['GIF87a','GIF89a'].includes(String.fromCharCode(...b.subarray(0,6))))return 0;
    let p=13+(b[10]&128?3*(2**((b[10]&7)+1)):0),count=0;
    const blocks=()=>{while(p<b.length){const size=b[p++];if(!size)return true;p+=size;if(p>b.length)return false;}return false;};
    while(p<b.length){
      const tag=b[p++];
      if(tag===0x3b)return p===b.length?count:0;
      if(tag===0x21){p++;if(!blocks())return 0;continue;}
      if(tag!==0x2c||p+9>b.length)return 0;
      const flags=b[p+8];p+=9+(flags&128?3*(2**((flags&7)+1)):0);
      if(p>=b.length)return 0;p++;if(!blocks())return 0;count++;
    }
    return 0;
  }
  function animatedWebP228(bytes){
    if(bytes.length<30)return false;
    const tag=i=>String.fromCharCode(...bytes.subarray(i,i+4)),d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(tag(0)!=='RIFF'||tag(8)!=='WEBP'||tag(12)!=='VP8X'||!(bytes[20]&2)||d.getUint32(4,true)+8!==bytes.length)return false;
    let p=12,header=false,frames=0;
    while(p+8<=bytes.length){const size=d.getUint32(p+4,true),end=p+8+size;if(end>bytes.length)return false;
      if(tag(p)==='ANIM'&&size===6)header=true;
      if(tag(p)==='ANMF'&&size>=24)frames++;
      p=end+(size&1);
    }
    return p===bytes.length&&header&&frames>1;
  }
  async function prepareIngressFile228(original){
    const ext=original.name?.split('.').pop()?.toLowerCase(),type=String(original.type||'').toLowerCase();
    const mime=(!type||type==='application/octet-stream')?(Object.hasOwn(mime228,ext)?mime228[ext]:type):type;
    const file=mime!==type?new File([original],original.name||'attachment.'+(ext||'bin'),{type:mime,lastModified:original.lastModified}):original;
    let animation=false;
    if((mime==='image/gif'||mime==='image/webp')&&file.size<=MEDIA_LIMITS.maxImageSize){
      const bytes=new Uint8Array(await file.arrayBuffer());
      animation=mime==='image/gif'?gifFrameCount228(bytes)>1:animatedWebP228(bytes);
    }else if(mime==='image/webp'&&file.size>MEDIA_LIMITS.maxImageSize){
      // Never compress a large animated WebP into a still image.
      const h=new Uint8Array(await file.slice(0,30).arrayBuffer());
      animation=h.length>=21&&String.fromCharCode(...h.subarray(12,16))==='VP8X'&&!!(h[20]&2);
    }
    return {file,animation,asFile:!ALLOWED_IMAGE_TYPES.has(mime)&&!ALLOWED_VIDEO_TYPES.has(mime)};
  }
  // A single bounded preparation job per current view/preview. Clipboard events
  // can arrive while decoding the preceding batch; append them in arrival order.
  // The job never adopts another preview or follows navigation to another room.
  async function ingest228(files){
    const view=window.FPGroups230?.mediaView?.()||captureRoomView170(),preview=mediaPreviewState;
    const existing=ingressJob228?.token===view.token&&ingressJob228.preview===preview?ingressJob228:null;
    if(!validIngress228(view,preview,!!existing)){notice228('Завершите текущее действие в чате.');return;}
    const available=Math.max(0,MEDIA_LIMITS.maxFiles-(preview?.items.length||0)-(existing?.pending||0));
    if(files.length>available)notice228('Можно отправить максимум 10 файлов за раз.');
    const batch=files.slice(0,available);if(!batch.length)return;
    if(existing){existing.queue.push(batch);existing.pending+=batch.length;return;}
    const job={token:view.token,preview,queue:[batch],pending:batch.length};ingressJob228=job;
    try{
      while(job.queue.length&&ingressJob228===job&&validIngress228(view,job.preview)){
        const next=job.queue.splice(0).flat();
        const result=await openMediaPreviewFromFiles(next,'auto',job.preview,view);
        job.pending-=next.length;
        if(result)job.preview=result;
        else if(validIngress228(view,job.preview))notice228('Нет подходящих вложений для отправки.');
      }
    }finally{if(ingressJob228===job)ingressJob228=null;}
  }
  function previewSurface2291(target){
    if(!mediaPreviewState||window.FPBack192?.current()!=='media-preview')return false;
    const root=document.getElementById('mediaPreviewRoot');
    return !!(root?.contains(target)||target===document.body||target===document.documentElement||target===document||target===document.getElementById('msgInput')||target===document.getElementById('groupMsgInput230'));
  }
  document.addEventListener('paste',e=>{
    if(e.defaultPrevented||!(mediaPreviewState?previewSurface2291(e.target):e.target===document.getElementById('msgInput')||e.target===document.getElementById('groupMsgInput230')))return;
    const files=transferFiles228(e.clipboardData);if(!files.length)return;
    e.preventDefault();void ingest228(files);
  });
  document.addEventListener('dragover',e=>{
    if(!(e.target?.closest?.('.chat-view,.fp-g230-shell[data-group-chat230],#mediaPreviewRoot'))||!fileTransfer228(e.dataTransfer))return;
    e.preventDefault();
    const preview=mediaPreviewState,view=window.FPGroups230?.mediaView?.()||captureRoomView170(),existing=ingressJob228?.token===view.token&&ingressJob228.preview===preview;
    e.dataTransfer.dropEffect=(!preview||previewSurface2291(e.target))&&validIngress228(view,preview,existing)?'copy':'none';
  });
  document.addEventListener('drop',e=>{
    if(!(e.target?.closest?.('.chat-view,.fp-g230-shell[data-group-chat230],#mediaPreviewRoot'))||!fileTransfer228(e.dataTransfer))return;
    // Prevent browser navigation even when the current composer cannot accept a file.
    e.preventDefault();if(mediaPreviewState&&!previewSurface2291(e.target))return;
    const files=transferFiles228(e.dataTransfer);if(files.length)void ingest228(files);
  });
  // Persist recoverable captions through the ONE existing encrypted room
  // draft writer. The composer and minimized previews stay independent in RAM.
  // A restarted document restores text, not unsent file bytes.
  function recoveryDraft229(roomId,draft){
    const owned=[...previews.values()].filter(p=>p.roomId===roomId&&tracked(p)&&p.captionMoved228&&access(p));
    if(!owned.length)return null;
    const texts=owned.map(p=>String(p.caption??'')).filter(Boolean);
    if(draft.text)texts.push(draft.text);
    return {text:texts.join('\n'),replyToMessageId:draft.replyTo?.messageId||owned.find(p=>p.started&&p.replyAtOpen?.messageId)?.replyAtOpen.messageId||null};
  }
  function moveDraft228(p){
    if(p.media230){p.media230.takeCaption(p);return;}
    const input=document.getElementById('msgInput'),draft=ensureDraftState(p.roomId);
    if(!p.ingress228||!tracked(p)||!liveView(p)||!input?.isConnected||window.FPForward214?.hasDraft(p.roomId))return;
    p.caption=input.value;p.captionMoved228=true;
    input.value='';draft.text='';input.dispatchEvent(new Event('input',{bubbles:true}));
    void saveDraftNow(p.roomId);
  }
  function editCaption229(p,text){
    if(!tracked(p)||p.started)return;
    p.caption=text;
    if(p.captionMoved228&&access(p)){if(p.media230)p.media230.persist();else scheduleDraftSave(p.roomId);}
  }
  function restoreDraft228(p){
    if(!p?.captionMoved228||!access(p)||p.committed)return;
    p.captionMoved228=false;
    if(p.media230){p.media230.restoreCaption(p);return;}
    const text=String(p.caption??''),draft=ensureDraftState(p.roomId);
    if(text){const current=String(draft.text||'');draft.text=current===text?current:current?text+'\n'+current:text;}
    if(p.started&&p.replyAtOpen&&!draft.replyTo)draft.replyTo=p.replyAtOpen;
    if(liveView(p)&&!document.querySelector('.fp-editing-message')&&!window.FPForward214?.hasDraft(p.roomId)){
      const input=document.getElementById('msgInput');
      if(input){window.FPComposer177.applyRestoredDraft({input,draft,text:draft.text,replyTo:draft.replyTo});window.FPComposer177.syncUI(input.closest('#sendForm'));}
    }
    void saveDraftNow(p.roomId);
  }
  function savedGIFs228(p){return p.ingress228?p.items.filter(i=>i.animation228&&i.file.size<=8*1024*1024):[];}
  function register(preview,context=currentContext()){
    if(preview?.media230){
      if(tracked(preview))return true;
      if(!preview.media230.current()||preview.started||preview.cancelled||preview.committed)return false;
      Object.assign(preview,{id212:crypto.randomUUID(),profile:profile(),replyAtOpen:preview.media230.reply(),
        status:'draft',progress:0,started:false,sending:false,queued:false,hasTransmitted:false});
      previews.set(preview.id212,preview);return true;
    }
    if(!preview||!context||!contexts.isCurrent(context)||context.roomId!==preview.roomId)return false;
    if(tracked(preview))return true;
    if(preview.started||preview.cancelled||preview.committed)return false;
    const persisted=STORAGE.get(STORAGE.roomState(context.roomId));
    if(!persisted?.deviceId||!persisted.secret||!context.key)return false;
    Object.assign(preview,{id212:crypto.randomUUID(),deviceId:persisted.deviceId,secret:persisted.secret,
      key:context.key,profile:profile(),replyAtOpen:ensureDraftState(context.roomId).replyTo,started:false,
      status:'draft',progress:0,sending:false,queued:false,hasTransmitted:false});
    previews.set(preview.id212,preview);return true;
  }
  function forgetClosed(p){if(!p?.committed&&!p?.cancelled&&p?.started)return;previews.delete(p?.id212);syncDock();}
  function minimize(preview=mediaPreviewState,context=currentContext()){
    if(!preview)return false;
    if(!tracked(preview)&&!register(preview,context))return false;
    if(mediaPreviewState!==preview)return false;
    const done=detachMediaPreviewModal212(preview);syncDock();return done;
  }
  async function restore(preview){
    if(!tracked(preview)||!access(preview)||restoring)return;
    restoring=true;
    try{
      if(mediaPreviewState===preview)return;
      if(mediaPreviewState)minimize(mediaPreviewState);
      if(!liveView(preview)){if(preview.media230)await preview.media230.open();else await openChat(preview.roomId);}
      if(!tracked(preview)||!access(preview)||!liveView(preview))return;
      FPMediaManager177.open(preview,next=>{mediaPreviewState=next;renderMediaPreviewModal();});
      syncDock();
    }finally{restoring=false;}
  }
  function button(label,icon,handler){
    const b=document.createElement('button');b.type='button';b.className='fp-media212-control';
    b.setAttribute('aria-label',label);b.title=label;
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icon+'</svg>';
    b.onclick=handler;return b;
  }
  function dockSpace(){
    const value=dock?.isConnected&&dock.offsetHeight?dock.offsetHeight+3:0;
    const html=document.documentElement;
    if(value){if(html.style.getPropertyValue('--fp-media212-dock-space')!==value+'px')html.style.setProperty('--fp-media212-dock-space',value+'px');}
    else html.style.removeProperty('--fp-media212-dock-space');
  }
  function syncDock(){
    const visible=[...previews.values()].filter(p=>tracked(p)&&p!==mediaPreviewState&&sameProfile(p));
    if(!visible.length){dockObserver?.disconnect();dockObserver=null;dock?.remove();dock=null;dockSpace();if(!previews.size)queuePendingAppUpdate207();return;}
    const root=document.getElementById('appRoot');if(!root)return;
    const form=document.getElementById('groupSendForm230')||(state.roomId?document.getElementById('sendForm'):null);
    if(!dock){dock=document.createElement('div');dock.id='fp-media212-dock';dock.setAttribute('aria-label','Исходящие вложения');if(typeof ResizeObserver==='function'){dockObserver=new ResizeObserver(dockSpace);dockObserver.observe(dock);}}
    if(form?.parentElement?.matches('.chat-view,.fp-g230-shell[data-group-chat230]')){
      dock.classList.remove('fp-media212-global');if(dock.parentElement!==form.parentElement||dock.nextElementSibling!==form)form.before(dock);
    }else{dock.classList.add('fp-media212-global');if(dock.parentElement!==root)root.append(dock);}
    const ids=new Set(visible.map(p=>p.id212));for(const child of Array.from(dock.children))if(!ids.has(child.dataset.id212))child.remove();
    for(const p of visible){
      let row=Array.from(dock.children).find(r=>r.dataset.id212===p.id212);
      if(!row){
        row=document.createElement('div');row.className='fp-media212-row';row.dataset.id212=p.id212;
        const details=document.createElement('button');details.type='button';details.className='fp-media212-info';details.onclick=()=>void restore(p);
        details.innerHTML='<span class="fp-media212-icon">'+FPFiles211.icon(isFile(p)?'file':'photo').outerHTML+'</span><span class="fp-media212-copy"><strong></strong><small></small><span class="fp-media212-track"><i></i></span></span>';
        const retry=button('Повторить','<path d="M20 8a8 8 0 1 0 1 7M20 3v5h-5"/>',()=>void retryPreview(p));
        retry.classList.add('fp-media212-retry');
        const expand=button('Развернуть','<path d="M12 21V8m-5 5 5-5 5 5M4 3h16"/>',()=>void restore(p));
        const cancel=button('Отменить','<path d="m6 6 12 12M18 6 6 18"/>',()=>void requestCancel(p));cancel.classList.add('fp-media212-discard');
        row.append(details,retry,expand,cancel);dock.append(row);
      }
      const name=p.media230?.title()||state.roomNames[p.roomId]||'Комната '+shortId(p.roomId);
      const caption=!liveView(p)?name+' · '+title(p):title(p);
      safeProgress(row.querySelector('strong'),p.status==='draft'?'Черновик медиа':caption);
      safeProgress(row.querySelector('small'),p.status==='draft'?(!liveView(p)?name+' · ':'')+title(p):statusText(p));
      row.querySelector('.fp-media212-track').hidden=p.status==='draft';
      const progress=(p.progress||0)+'%';if(row.querySelector('i').style.width!==progress)row.querySelector('i').style.width=progress;
      row.querySelector('.fp-media212-retry').hidden=!retryable(p);
      row.querySelector('.fp-media212-discard').hidden=!canCancel(p);
    }
    if(!dockObserver)dockSpace();
  }
  function updatePreview(p){
    if(mediaPreviewState!==p){syncDock();return;}
    if(!tracked(p))register(p);
    const root=document.getElementById('mediaPreviewRoot');if(!root)return;
    const btn=root.querySelector('.media-send-btn'),discard=root.querySelector('.fp-media212-discard');
    if(discard)discard.disabled=!canCancel(p);
    if(btn){btn.disabled=!!p.preparing||p.started&&!retryable(p);btn.textContent=p.started?(retryable(p)?'↻':'…'):'➤';btn.setAttribute('aria-label',p.started?'Повторить':'Отправить');}
    safeProgress(root.querySelector('.media-upload-progress'),p.started?statusText(p):'');
    syncDock();
  }
  function setStatus(p,status,progress=p.progress){p.status=status;p.progress=Math.max(0,Math.min(100,Math.floor(progress||0)));updatePreview(p);}
  function releasePreview(preview){
    if(mediaPreviewState===preview){closeMediaPreviewModal(preview);return;}
    for(const item of preview.items){
      try{URL.revokeObjectURL(item.objectUrl);}catch{}
      if(item.thumbnailObjectUrl===item.objectUrl){try{URL.revokeObjectURL(item.thumbnailObjectUrl);}catch{}}
      else FPMediaManager177.releasePreviewThumbnailObjectUrl(item);
    }
  }
  async function cancelPreviewWorker177(preview=mediaPreviewState){
    if(!preview||preview.cancelled||preview.committed||!canCancel(preview))return false;
    restoreDraft228(preview);
    preview.cancelled = true;
    if(preview.operation) contexts.cancelOperation(preview.operation, 'user-cancelled');
    if(preview.clientMessageId)clearPendingText(preview.clientMessageId);
    preview.queued=false;previews.delete(preview.id212);
    if (mediaPreviewState === preview) closeMediaPreviewModal(preview);
    else releasePreview(preview);
    syncDock();
    await preview.task?.catch(() => {});
    if(!preview.committed){if(preview.media230)await preview.media230.cancel(preview);else await deleteUploadedPendingMedia(preview.items, preview.roomId, preview.deviceId);}
    pump();return true;
  }
  function cancelPreview(preview=mediaPreviewState){
    const manager = window.FPMediaManager177;
    if (!manager?.cancel) return false;
    return manager.cancel(preview, cancelPreviewWorker177);
  }
  function retire(p){
    if(p.clientMessageId)clearPendingText(p.clientMessageId);
    p.captionMoved228=false;p.hasTransmitted=false;p.scheduleCommitPending=false;p.groupCommitting=false;
    void cancelPreview(p);
  }
  function revokeRoom(room){for(const p of [...previews.values()])if(p.roomId===room)retire(p);}
  function requestCancel(preview){
    if(!preview||!canCancel(preview))return false;
    if(preview.started&&!confirm('Отменить загрузку вложений?'))return false;
    return cancelPreview(preview);
  }
  async function encryptBlobForKey(key,blob){
    if(!key)throw Error('room key unavailable');
    const iv=crypto.getRandomValues(new Uint8Array(12)),plain=await blob.arrayBuffer();
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain);
    const out=new Uint8Array(iv.byteLength+cipher.byteLength);out.set(iv,0);out.set(new Uint8Array(cipher),iv.byteLength);
    return new Blob([out],{type:'application/octet-stream'});
  }
  async function encryptTextForKey(key,text){
    if(!key)throw Error('room key unavailable');
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(String(text||'')));
    return {iv:b64.encode(iv),ciphertext:b64.encode(cipher)};
  }
  function finish(preview,status){
    const save=preview.saveGIF228?savedGIFs228(preview).map(i=>i.file):[];
    const clearRecovery=preview.captionMoved228&&access(preview);preview.captionMoved228=false;
    preview.committed=true;preview.queued=false;preview.sending=false;preview.scheduleCommitPending=false;clearPendingText(preview.clientMessageId);
    previews.delete(preview.id212);releasePreview(preview);syncDock();
    if(clearRecovery){if(preview.media230)preview.media230.persist();else void saveDraftNow(preview.roomId);}
    if(status==='scheduled'&&liveView(preview))window.FPScheduled193?.refresh();
    if(save.length&&sameProfile(preview))void window.FPExpressions221?.saveSentGIFs228(save,()=>sameProfile(preview));
  }
  function sameMessage(preview,room,message){
    return tracked(preview)&&preview.queued&&room===preview.roomId&&message?.type==='media'&&message.client_message_id===preview.clientMessageId&&
      message.sender_device_id===preview.deviceId&&Array.isArray(message.media)&&message.media.length===preview.items.length&&
      preview.items.every(item=>message.media.some(media=>media.id===item.uploadedMedia?.id));
  }
  function observeMessage(room,message){
    const p=[...previews.values()].find(item=>sameMessage(item,room,message));
    if(p){finish(p,'sent');return true;}return false;
  }
  function handleAck(payload){
    const p=[...previews.values()].find(item=>tracked(item)&&item.queued&&item.clientMessageId===payload.clientMessageId&&item.roomId===payload.roomId);
    if(!p)return false;
    if(payload.accepted===false){
      clearPendingText(p.clientMessageId);p.queued=false;p.hasTransmitted=false;p.sending=false;
      if(payload.code==='MEDIA_UNAVAILABLE'){p.items.forEach(item=>{item.uploadedMedia=null;});p.outbound=null;p.progress=0;setStatus(p,'error');}
      else if(['ROOM_CLOSED','ROOM_NOT_FOUND','ACCESS_REVOKED','USER_BLOCKED_BY_PEER','USER_BLOCKED_BY_YOU','MESSAGE_ID_CONFLICT'].includes(payload.code)){setStatus(p,'unavailable');}
      else setStatus(p,'error');
      return true;
    }
    if(!sameMessage(p,payload.roomId,payload.message))return true;
    const room=p.roomId,device=p.deviceId,message=payload.message;
    finish(p,'sent');
    if(access(p))void processStableIncomingMessage(room,message,device,{notify:false}).catch(()=>{});
    return true;
  }
  function enqueueReady(preview,enc,replyToMessageId,items){
    preview.outbound ||= {type:'message:send',roomId:preview.roomId,messageType:'media',clientMessageId:preview.clientMessageId,
      ...enc,replyToMessageId,notificationPreview:preview.captionFrozen?window.FPMessagePreview225.pushPreview(preview.captionFrozen):window.FPMessagePreview225.isImageGIF(items.map(i=>({media_kind:i.kind,mime_type:i.file?.type})))?'Отправил гифку':buildMediaFallbackText(items.map(i=>({media_kind:i.kind,mime_type:i.file?.type})),preview.captionFrozen),mediaIds:items.map(item=>item.uploadedMedia.id)};
    // Existing queue owns retransmission, never admitted during upload.
    preview.queued=true;setStatus(preview,'queued',100);
    if(!queuePendingTextSend(preview.outbound,{deviceId:preview.deviceId,onAttempt:()=>{if(tracked(preview)){preview.hasTransmitted=true;setStatus(preview,'sending',100);}},onTimeout:()=>{if(tracked(preview))setStatus(preview,'unconfirmed',100);}})){
      preview.queued=false;throw Error('queue failed');
    }
    // Do not replace another device's live socket while the user is chatting.
    if((!state.roomId||getSessionDeviceId()===preview.deviceId)&&(!state.ws||state.ws.readyState!==WebSocket.OPEN)&&navigator.onLine!==false)
      void ensureWsConnected(preview.deviceId).then(()=>{const entry=pendingTextSends.get(preview.clientMessageId);if(entry&&!entry.attempts)transmitPendingText(entry);}).catch(()=>{});
  }
  async function send(preview,operation){
    const roomId=preview.roomId,deviceId=preview.deviceId,items=[...preview.items],context={key:preview.key};
    const guard=()=>{if(operation.signal.aborted||!tracked(preview))throw new DOMException('Media cancelled','AbortError');if(!access(preview))throw Error('ACCESS_REVOKED');};
    const weight=item=>Math.max(1,item.file.size+(item.thumbnailBlob?.size||0));
    const total=items.reduce((sum,item)=>sum+weight(item),0);let done=0,status='failed';
    try{
      if(preview.media230){
        guard();preview.groupError='';
        await preview.media230.transfer(preview,operation.signal,guard,(phase,percent)=>{if(tracked(preview))setStatus(preview,phase,percent);});
        guard();finish(preview,'sent');status='sent';return;
      }
      for(let i=0;i<items.length;i++){
        guard();const item=items[i],bytes=weight(item);
        if(item.uploadedMedia){done+=bytes;continue;}
        if(navigator.onLine===false){setStatus(preview,'waiting-network');status='paused';return;}
        setStatus(preview,'uploading',Math.min(99,done/total*100));
        const encryptedFile=await encryptBlobForKey(context.key,item.file);guard();
        const encryptedThumb=item.kind==='file'?null:await encryptBlobForKey(context.key,item.thumbnailBlob);guard();
        const nameEnc=await encryptTextForKey(context.key,item.file.name||'media');guard();
        item.uploadId ||= crypto.randomUUID().replaceAll('-', '');
        const fd=new FormData();
        for(const [key,value] of Object.entries({deviceId,uploadId:item.uploadId,originalNameCiphertext:nameEnc.ciphertext,originalNameIv:nameEnc.iv,
          mimeType:item.kind==='file'?'application/octet-stream':item.file.type,mediaKind:item.kind,sizeBytes:item.file.size,
          encryptedSizeBytes:encryptedFile.size,thumbSizeBytes:item.thumbnailBlob?.size||0,thumbEncryptedSizeBytes:encryptedThumb?.size||0,
          width:item.width||0,height:item.height||0,durationSeconds:item.durationSeconds||0,fileOrder:i}))fd.append(key,String(value));
        fd.append('encryptedFile',encryptedFile,'file.bin');if(encryptedThumb)fd.append('encryptedThumbnail',encryptedThumb,'thumb.bin');
        item.uploadedMedia=await uploadEncryptedMediaXhr(roomId,deviceId,fd,(loaded,wire)=>{
          if(tracked(preview)&&!operation.signal.aborted&&wire)setStatus(preview,'uploading',Math.min(99,(done+bytes*Math.min(1,loaded/wire))/total*100));
        }, {signal:operation.signal});
        guard();done+=bytes;setStatus(preview,'uploading',Math.min(99,done/total*100));
      }
      guard();
      const enc=preview.encryptedCaption ||= await encryptTextForKey(context.key,preview.captionFrozen);guard();
      if(preview.dueAt!==null){
        preview.scheduledClientId193 ||= crypto.randomUUID();
        setStatus(preview,'sending',100);
        preview.scheduleCommitPending=true;updatePreview(preview);syncDock();
        const response=await fetch('/api/rooms/'+encodeURIComponent(roomId)+'/scheduled',{method:'POST',cache:'no-store',signal:operation.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,clientId:preview.scheduledClientId193,messageType:'media',...enc,dueAt:preview.dueAt,replyToMessageId:preview.replyToMessageId,mediaIds:items.map(item=>item.uploadedMedia.id)})});
        const result=await response.json().catch(()=>null);
        if(!response.ok||!result?.ok){preview.scheduleCommitPending=false;throw Error(result?.error||'schedule failed');}
        finish(preview,'scheduled');status='scheduled';
      }else{enqueueReady(preview,enc,preview.replyToMessageId,items);status='queued';}
    }catch(error){
      status=error.name==='AbortError'?'cancelled':'failed';
      if(tracked(preview)){
        if(preview.media230)preview.groupError=preview.media230.error(error);
        if(['ACCESS_REVOKED','GROUP_MEMBER_REQUIRED','GROUP_NOT_FOUND','GROUP_ACCOUNT_CHANGED'].includes(error.message)){setStatus(preview,'unavailable');}
        else if(navigator.onLine===false){setStatus(preview,'waiting-network');status='paused';}
        else setStatus(preview,'error');
      }
    }finally{
      preview.sending=false;preview.operation=null;contexts.finishOperation(operation,status);
      activeUploads=Math.max(0,activeUploads-1);activeBytes=Math.max(0,activeBytes-(preview.activeBytes212||0));preview.activeBytes212=0;updatePreview(preview);syncDock();pump();
    }
  }
  function pump(){
    if(navigator.onLine===false)return;
    while(activeUploads<PARALLEL){
      const p=[...previews.values()].find(p=>tracked(p)&&p.started&&!p.queued&&!p.sending&&['waiting-slot','waiting-network'].includes(p.status)&&(activeUploads===0||activeBytes+peakBytes(p)<=MAX_PARALLEL_SOURCE_BYTES));
      if(!p)return;
      if(!access(p)){setStatus(p,'unavailable');continue;}
      p.sending=true;activeUploads+=1;p.activeBytes212=peakBytes(p);activeBytes+=p.activeBytes212;p.operation=contexts.beginOperation(p.roomId,'media-send');p.task=send(p,p.operation);
    }
  }
  function retryPreview(p){
    if(!tracked(p)||!access(p)||p.sending)return false;
    if(p.queued){
      const entry=pendingTextSends.get(p.clientMessageId);if(!entry)return false;
      clearTimeout(entry.timer);entry.attempts=0;
      if(!transmitPendingText(entry)){
        setStatus(p,'queued',100);
        if(navigator.onLine!==false&&(!state.roomId||getSessionDeviceId()===p.deviceId))
          void ensureWsConnected(p.deviceId).then(()=>{if(p.queued&&!entry.attempts)transmitPendingText(entry);}).catch(()=>{});
      }
      return true;
    }
    setStatus(p,navigator.onLine===false?'waiting-network':'waiting-slot');pump();return p.task||true;
  }
  function executeMediaFromPreview170(root,dueAt=null) {
    const preview=mediaPreviewState;
    if(!preview||preview.cancelled||preview.committed||preview.preparing)return;
    if(preview.started){if(retryable(preview)){minimize(preview);return retryPreview(preview);}return;}
    const context=currentContext();
    if((!context&&!preview.media230)||!register(preview,context)||!access(preview))return;
    if(preview.media230){
      if(dueAt!==null||!liveView(preview))return;
      try{preview.media230.prepare(preview);}catch(e){notice228(preview.media230.error(e));return;}
    }
    const plainCaption=String(preview.caption||'').trim();
    const animatedWebP=preview.ingress228&&!preview.media230?preview.items.flatMap((i,index)=>i.animation228&&i.kind==='image'&&i.file.type==='image/webp'?[index]:[]):[];
    const encodedCaption=animatedWebP.length?window.FPMessagePreview225.encodeAnimations228(plainCaption,animatedWebP):plainCaption;
    if(encodedCaption===null){notice228('Подпись слишком длинная.');return;}
    preview.started=true;preview.dueAt=dueAt;preview.captionFrozen=encodedCaption;
    preview.clientMessageId=crypto.randomUUID();
    preview.replyToMessageId=preview.replyAtOpen?.messageId||null;
    if(preview.media230)preview.media230.consumeReply(preview);
    const draft=preview.media230?null:ensureDraftState(preview.roomId);
    if(preview.replyToMessageId&&draft?.replyTo?.messageId===preview.replyToMessageId){
      if(dueAt===null)markReplyTargetRead(preview.replyToMessageId);
      draft.replyTo=null;updateReplyComposerBar();scheduleDraftSave(preview.roomId);
    }
    setStatus(preview,navigator.onLine===false?'waiting-network':'waiting-slot');
    minimize(preview,context);pump();return preview.task||true;
  }
  function dispatchMediaFromPreview170(root) {
    const manager = window.FPSendManager177;
    if (!manager?.dispatch) return false;
    return manager.dispatch(() => executeMediaFromPreview170(root));
  }
  // Existing navigation signals detach only the sheet, never the upload.
  window.addEventListener('fpchat:room-context-ended',()=>{if(mediaPreviewState){const p=mediaPreviewState;if(tracked(p))minimize(p);else closeMediaPreviewModal(p);}syncDock();});
  window.addEventListener('fpchat:room-open170',event=>{if(event.detail?.stage==='ready')syncDock();});
  window.addEventListener('online',()=>{pump();syncDock();});
  window.addEventListener('offline',syncDock);
  const checkProfile=()=>{for(const p of [...previews.values()])if(!sameProfile(p))retire(p);syncDock();};
  window.addEventListener('fpchat:account-change',checkProfile);
  window.addEventListener('storage',event=>{if(event.key===STORAGE.deviceId||event.key==='fpchat:account200'||event.key===null)checkProfile();});
  sendMediaFromPreview = dispatchMediaFromPreview170;
  sendMediaFromPreview.__fp170=true;sendMediaFromPreview.__fpLegacy=legacySendMediaFromPreview;
  window.FPMediaSend170=Object.freeze({active:true,syncDock,
    leaveGroup(id){if(mediaPreviewState?.roomId==='group230:'+id)minimize(mediaPreviewState);syncDock();},
    groupCaptions(id){return [...previews.values()].filter(p=>p.media230&&p.roomId==='group230:'+id&&p.captionMoved228&&tracked(p)&&access(p)).map(p=>p.caption).filter(Boolean);},
    register,minimize,restore,requestCancel,cancelPreview,forgetClosed,updatePreview,handleAck,observeMessage,
    hasPending:()=>previews.size>0,isTracked:tracked,revokeRoom,prepareIngressFile228,validIngress228,canAppend2291,moveDraft228,editCaption229,recoveryDraft229,savedGIFs228,snapshot:()=>[...previews.values()].map(p=>({roomId:p.roomId,status:p.status,progress:p.progress,clientMessageId:p.clientMessageId||null,items:p.items.length})),
    schedule:(root,dueAt)=>window.FPSendManager177?.dispatch(()=>executeMediaFromPreview170(root,dueAt))});
  window.dispatchEvent(new Event('fpchat:send-owners-ready174'));
  try{window.FPRuntime?.registerOwner?.('media-send170',{role:'media-submit',mode:'active-owner',transport:'FPNetwork171.upload + existing acknowledged WS queue',dispatcher:'FPSendManager177'});}catch{}
})();
