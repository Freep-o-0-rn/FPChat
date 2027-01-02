/* Build 134: Telegram-like room media gallery and isolated viewer gestures. */
(() => {
  if (window.__fpMediaGallery134LoaderStarted) return;
  window.__fpMediaGallery134LoaderStarted = true;

  const WINDOW_LIMIT = 180;
  const AXIS_LOCK_PX = 10;
  const HORIZONTAL_DISTANCE_PX = 68;
  const HORIZONTAL_FAST_DISTANCE_PX = 38;
  const HORIZONTAL_FAST_VELOCITY = 0.5;
  const VERTICAL_CLOSE_DISTANCE_PX = 92;
  const VERTICAL_FAST_DISTANCE_PX = 48;
  const VERTICAL_FAST_VELOCITY = 0.62;
  const ANIMATION_MS = 180;
  const MAX_PHOTO_SCALE = 4;
  let viewerInteraction = null;

  let bootAttempts = 0;
  let galleryGeneration = 0;
  let pointerGesture = null;
  let touchGuard = null;
  let suppressClickUntil = 0;
  let photoMenu217=null,mouseHold217=null;

  const assetCache = new Map();

  const boot = () => {
    if (!window.FPGesture135 || typeof openMediaViewer !== 'function' || typeof renderMediaViewer !== 'function' || typeof decryptBlobWithIvPrefix !== 'function') {
      if (bootAttempts++ < 100) setTimeout(boot, 50);
      return;
    }
    if (window.__fpMediaGallery134Installed) return;
    openMediaViewer = function openMediaViewer134(messageMedia, startIndex = 0) {
      const source = Array.isArray(messageMedia) ? messageMedia : [];
      const sourceItem = source[Number(startIndex) || 0] || source[0] || null;
      const initialItems = source.filter(isGalleryMedia);
      if (!initialItems.length || !sourceItem || !isGalleryMedia(sourceItem)) return;

      const sourcePublicId = String(sourceItem.public_id || '');
      const initialIndex = Math.max(0, initialItems.findIndex((item) => String(item.public_id || '') === sourcePublicId));
      const roomId = String(state?.roomId || '');
      const generation = ++galleryGeneration;

      const nextViewer = {
        messageMedia: initialItems,
        index: initialIndex,
        loaded: new Map(),
        fpGallery134: true,
        fpRoomId: roomId,
        fpGeneration: generation,
        fpController:new AbortController(),fpOlder:false,fpNewer:false,fpLoading:null,fpOrigin:sourcePublicId,
      };
      const previous=currentGalleryState();if(previous)disposeViewer191(previous);
      const manager = window.FPMediaManager177;
      if (manager?.openViewer) manager.openViewer(nextViewer, openViewerWorker177);
      else openViewerWorker177(nextViewer);
      void hydrateLibrary(nextViewer);
    };

    window.FPAvatarViewer206=Object.freeze({
      open(avatar){
        if(!avatar||avatar.signal?.aborted)return;
        const generation=++galleryGeneration;
        const viewer={messageMedia:[{public_id:'avatar206-'+generation,media_kind:'image',sender_name:avatar.label,avatar206:avatar}],
          index:0,loaded:new Map(),fpGallery134:true,fpAvatar206:true,fpRoomId:'avatar206',fpGeneration:generation,
          fpController:new AbortController(),fpOlder:false,fpNewer:false,fpLoading:null};
        const previous=currentGalleryState();if(previous)disposeViewer191(previous);
        avatar.signal?.addEventListener('abort',()=>{if(currentGalleryState()===viewer)closeGallery(viewer);},{once:true,signal:viewer.fpController.signal});
        const manager=window.FPMediaManager177;
        if(manager?.openViewer)manager.openViewer(viewer,openViewerWorker177);
        else openViewerWorker177(viewer);
      }
    });
    // Group messages use the same viewer, gesture and lifecycle owners.
    // Only the authorised source, decrypted-asset resolver and actions differ.
    window.FPGroupMediaGallery230=Object.freeze({
      open({id,items,index,jump,photos,remove,forward,hasOlder,hasNewer,loadPage}){
        if(!id||!items?.length||!items.every(i=>typeof i.resolve==='function'))return;
        const previous=currentGalleryState();if(previous)disposeViewer191(previous);
        const start=Math.max(0,index-60),end=Math.min(items.length,index+61);
        const viewer={messageMedia:items.slice(start,end),index:index-start,loaded:new Map(),fpGallery134:true,fpGroup230:true,fpGroupId:id,fpRoomId:'group230:'+id,fpGeneration:++galleryGeneration,
          fpController:new AbortController(),fpOlder:start>0||!!hasOlder,fpNewer:end<items.length||!!hasNewer,fpLoading:null,fpLoadPage230:loadPage,fpJump230:jump,fpPhotos230:photos,fpRemove230:remove,fpForward230:forward};
        const manager=window.FPMediaManager177;if(manager?.openViewer)manager.openViewer(viewer,openViewerWorker177);else openViewerWorker177(viewer);
      },
      close(id){const v=currentGalleryState();if(v?.fpGroup230&&v.fpGroupId===id)closeGallery(v);},
      invalidate(id,deleted){const v=currentGalleryState();if(v?.fpGroup230&&v.fpGroupId===id&&v.messageMedia.some(i=>deleted.includes(i.message_id)))closeGallery(v);}
    });
    renderMediaViewer = renderMediaViewer134;
    installPointerGestures();
    installTouchGuard();
    installKeyboardNavigation();
    installViewerLifecycle185();
    window.FPMediaGallery217=Object.freeze({back:closePhotoMenu217});
    window.__fpMediaGallery134Installed = true;
  };

  function openViewerWorker177(viewer) {
    mediaViewerState = viewer;
    const view=viewer.fpGroup230?null:captureRoomView170();view?.context?.signal?.addEventListener('abort',()=>{if(currentGalleryState()===viewer)closeGallery(viewer);},{once:true,signal:viewer.fpController?.signal});
    renderMediaViewer();
    return viewer;
  }

  function isGalleryMedia(item) {
    return isViewerMedia227(item);
  }

  function mediaKey(roomId, item) {
    return `${roomId}:${String(item?.public_id || '')}`;
  }

  function currentGalleryState() {
    const v = typeof mediaViewerState !== 'undefined' ? mediaViewerState : null;
    return v?.fpGallery134 ? v : null;
  }

  function currentOverlay() {
    return document.querySelector('#mediaViewerRoot .media-viewer-overlay.fp-gallery134');
  }

  function cursor191(item){return [item.message_id||item.__fpMessageId,item.file_order??item.__fpMediaOrder??0,item.id].join(':');}
  function live191(v){return currentGalleryState()===v&&!v.fpController?.signal.aborted;}
  async function hydrateLibrary(v){
    const trace=window.FPRuntime169?.loading?.begin('gallery-history');
    try{
      const data=await FPMediaManager177.libraryPage(v.fpRoomId,{around:v.fpOrigin,limit:60},v.fpController.signal);
      if(!live191(v)){window.FPRuntime169?.loading?.finish(trace,'cancelled');return;}
      window.FPRuntime169?.loading?.step(trace,'history-page');
      const key=String(v.messageMedia[v.index]?.public_id||'');
      const index=data.items.findIndex(i=>String(i.public_id)===key);
      if(index<0){window.FPRuntime169?.loading?.finish(trace,'cancelled');return;}
      v.messageMedia=data.items;v.index=index;v.fpOlder=data.hasOlder;v.fpNewer=data.hasNewer;
      v.fpOlderCursor=data.olderCursor;v.fpNewerCursor=data.newerCursor;
      renderMediaViewer134();
      window.FPRuntime169?.loading?.finish(trace);
    }catch(e){window.FPRuntime169?.loading?.fail(trace,'history',e);if(e.name!=='AbortError')console.warn('Media catalog unavailable',e);}
  }
  async function extend191(v,direction){
    if(!live191(v))return false;
    if(v.fpLoading)return v.fpLoading;
    const older=direction<0;
    if(older?!v.fpOlder:!v.fpNewer)return false;
    const edge=older?v.messageMedia[0]:v.messageMedia.at(-1);
    const task=(async()=>{
      try{
        const data=v.fpGroup230?await v.fpLoadPage230?.(edge.public_id,older,v.fpController.signal):await FPMediaManager177.libraryPage(v.fpRoomId,{direction:older?'older':'newer',cursor:(older?v.fpOlderCursor:v.fpNewerCursor)||cursor191(edge),limit:60},v.fpController.signal);
        if(!data)return false;
        if(!live191(v))return false;
        const key=String(v.messageMedia[v.index]?.public_id||'');
        const known=new Set(v.messageMedia.map(i=>String(i.public_id)));
        const fresh=data.items.filter(i=>!known.has(String(i.public_id)));
        if(older){v.messageMedia=[...fresh.reverse(),...v.messageMedia];v.fpOlder=data.hasMore;v.fpOlderCursor=data.nextCursor;}
        else{v.messageMedia=[...v.messageMedia,...fresh];v.fpNewer=data.hasMore;v.fpNewerCursor=data.nextCursor;}
        if(v.messageMedia.length>WINDOW_LIMIT){
          const excess=v.messageMedia.length-WINDOW_LIMIT;
          if(older){v.messageMedia.splice(-excess);v.fpNewer=true;v.fpNewerCursor=cursor191(v.messageMedia.at(-1));}
          else{v.messageMedia.splice(0,excess);v.fpOlder=true;v.fpOlderCursor=cursor191(v.messageMedia[0]);}
        }
        const index=v.messageMedia.findIndex(i=>String(i.public_id)===key);
        if(index<0){closeGallery(v);return false;}
        v.index=index;renderMediaViewer134();return fresh.length>0;
      }catch(e){if(e.name!=='AbortError')console.warn('Media page failed',e);return false;}
    })();
    v.fpLoading=task;try{return await task;}finally{if(v.fpLoading===task)v.fpLoading=null;}
  }
  function invalidate191(room,id){
    const v=currentGalleryState();if(!v||v.fpRoomId!==String(room))return;
    if(id&&v.messageMedia.some(i=>Number(i.__fpMessageId||i.message_id)===Number(id)))closeGallery(v);
  }
  window.addEventListener('fpchat:media-invalidated191',e=>invalidate191(e.detail?.roomId,e.detail?.messageId));
  function disposeViewer191(v){if(photoMenu217?.viewer===v)closePhotoMenu217();if(mouseHold217?.viewer===v)cancelMouseHold217();disposeFilm216(v);v?.fpController?.abort();pruneAssetCache(new Set());if(v?.fpAvatar206&&!v.fpClosed206){v.fpClosed206=true;v.messageMedia[0]?.avatar206?.closed?.();}}
  function download191(v){
    const item=v?.messageMedia[v.index];if(!item)return;
    const fileName=blob=>item.name||'FPChat-'+item.public_id+'.'+(String(item.mime_type||blob?.type||'').split('/')[1]?.split(';')[0]?.replace(/[^a-z0-9]/gi,'')||'bin');
    const download=asset=>{
      if(!live191(v))return;
      const a=document.createElement('a');a.href=asset.url;a.download=fileName(asset.blob);a.click();
    };
    const ready=assetCache.get(mediaKey(v.fpRoomId,item));
    // The current image is already loaded. Start a native share directly
    // from the user's gesture where supported; otherwise use the download.
    if(ready?.blob&&window.matchMedia('(max-width:900px)').matches&&navigator.share&&navigator.canShare){
      const file=new File([ready.blob],fileName(ready.blob),{type:ready.blob.type||item.mime_type});
      if(navigator.canShare({files:[file]})){
        void navigator.share({files:[file]}).catch(e=>{if(e?.name!=='AbortError')download(ready);});return;
      }
    }
    void loadAsset(v.fpRoomId,item).then(download).catch(()=>{if(live191(v))alert('Не удалось скачать медиа');});
  }
  function cancelMouseHold217(){if(mouseHold217){clearTimeout(mouseHold217.timer);mouseHold217=null;}}
  const photoItem217=v=>v?.messageMedia[v.index];
  const photoId217=item=>Number(item?.message_id||item?.__fpMessageId);
  const isPhotoTarget217=target=>target?.matches?.('[data-slot="current"] img');
  function closePhotoMenu217(){
    const menu=photoMenu217;if(!menu)return false;photoMenu217=null;
    menu.controller.abort();menu.observer?.disconnect();menu.layer.remove();
    return true;
  }
  function jump217(v,item){
    const id=photoId217(item);if(!id||!live191(v))return;
    closePhotoMenu217();if(v.fpGroup230){closeGallery(v);v.fpJump230?.(id);return;}window.FPMessageContext216?.back();closeGallery(v);window.FPRoomMedia191?.close();void findAndFocusReplyMessage(id);
  }
  function menuLive217(m){return photoMenu217===m&&live191(m.viewer)&&photoItem217(m.viewer)?.public_id===m.publicId;}
  function refreshPhotoMenu217(v){
    const m=photoMenu217;if(!m)return;
    if(!menuLive217(m)){closePhotoMenu217();return;}
    const item=photoItem217(v),id=photoId217(item);
    if(m.jump)m.jump.hidden=!id;
    if(v.fpGroup230){if(m.remove)m.remove.hidden=item.canDeleteForAll!==true;if(m.forward)m.forward.hidden=item.canForward!==true;m.place();return;}
    m.remove.hidden=!id||item.canDeleteForAll!==true||!window.FPMessageActions206?.deleteMediaForAll;
    if(id&&m.checkedId!==id&&window.FPForward214){
      m.checkedId=id;m.forward.hidden=true;
      void window.FPForward214.eligible(v.fpRoomId,[id],m.controller.signal).then(ok=>{if(menuLive217(m)&&m.checkedId===id){m.forward.hidden=!ok;if(m.sticker)m.sticker.hidden=!ok;}});
    }
    m.place();
  }
  function openPhotoMenu217(v,overlay,x,y){
    const item=photoItem217(v);
    if(!live191(v)||!item||item.media_kind!=='image'||!overlay?.isConnected)return false;
    closePhotoMenu217();
    const layer=document.createElement('div');layer.className='fp-gallery217-menu-layer';
    const bounds=document.createElement('div');bounds.className='fp-gallery217-menu-bounds';
    const panel=document.createElement('div');panel.className='message-context-menu fp-gallery217-menu';panel.setAttribute('role','menu');panel.setAttribute('aria-label','Действия с фотографией');
    bounds.append(panel);layer.append(bounds);overlay.append(layer);
    const m={viewer:v,publicId:item.public_id,layer,panel,controller:new AbortController(),readyAt:performance.now()+400,checkedId:null};
    photoMenu217=m;
    const action=(key,label,path,fn,danger=false)=>{
      const b=document.createElement('button');b.type='button';b.className='message-context-action'+(danger?' fp-message-action-danger':'');b.dataset.photoAction217=key;
      const icon=document.createElement('span');icon.className='message-context-action-icon';icon.innerHTML=gallerySvg216(path);
      const text=document.createElement('span');text.textContent=label;b.append(icon,text);panel.append(b);
      b.onclick=e=>{e.preventDefault();e.stopPropagation();if(!menuLive217(m)||performance.now()<m.readyAt)return;fn(photoItem217(v));};
      return b;
    };
    const leave=()=>{closePhotoMenu217();window.FPMessageContext216?.back();closeGallery(v);};
    if(!v.fpAvatar206)m.jump=action('jump','Перейти к сообщению','M20 11a7 7 0 0 1-7 7H6l-4 3 1-5V8a5 5 0 0 1 5-5h7a5 5 0 0 1 5 5z',current=>jump217(v,current));
    action('copy','Копировать изображение','M8 8h12v12H8zM16 8V4H4v12h4',current=>{
      const copy=window.FPMessageContext216?.copyImage;
      if(!copy||!navigator.clipboard?.write||typeof ClipboardItem==='undefined'){alert('Этот браузер не поддерживает копирование изображений в буфер обмена.');return;}
      const promise=loadAsset(v.fpRoomId,current).then(asset=>{if(!live191(v))throw Error('Фото закрыто');return asset.blob||fetch(asset.url).then(r=>r.blob());});
      closePhotoMenu217();void copy(promise);
    });
    if(v.fpGroup230&&v.fpForward230)m.forward=action('forward','Переслать','M4 17c1-6 5-9 11-9V4l7 7-7 7v-4c-5 0-8 1-11 3Z',current=>{if(!current.canForward)return;leave();v.fpForward230(current.message_id);});
    if(!v.fpAvatar206&&!v.fpGroup230){
      m.forward=action('forward','Переслать','M4 17c1-6 5-9 11-9V4l7 7-7 7v-4c-5 0-8 1-11 3Z',current=>{
        const id=photoId217(current);if(!id)return;leave();window.FPRoomMedia191?.close();void window.FPForward214?.pick(v.fpRoomId,[id]);
      });m.forward.hidden=true;
    }
    if(!v.fpAvatar206&&!v.fpGroup230&&localStorage.getItem('fpchat:account200')){
      m.sticker=action('sticker221','Создать стикер','M12 3v18M3 12h18',async current=>{
        try{const id=photoId217(current);if(!id||!await window.FPForward214?.eligible(v.fpRoomId,[id],m.controller.signal)||!menuLive217(m))return;const asset=await loadAsset(v.fpRoomId,current);if(!menuLive217(m))return;const blob=asset.blob||await fetch(asset.url).then(r=>r.blob());if(!menuLive217(m)||!await window.FPForward214?.eligible(v.fpRoomId,[id],m.controller.signal)||!menuLive217(m))return;leave();window.FPExpressions221?.chooseEditor('sticker','',new File([blob],'sticker',{type:blob.type||current.mime_type}));}catch{alert('Не удалось открыть изображение.');}
      });m.sticker.hidden=true;
    }
    action('save','Сохранить как…','M12 3v12m-6-6 6 6 6-6M4 16v5h16v-5',()=>{closePhotoMenu217();download191(v);});
    if(!v.fpAvatar206){
      action('photos','Все фотографии','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',()=>{leave();if(v.fpGroup230)v.fpPhotos230?.();else window.FPRoomMedia191?.showPhotos(v.fpRoomId);});
      if(v.fpGroup230&&v.fpRemove230)m.remove=action('delete','Удалить','M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',current=>{if(current.canDeleteForAll!==true)return;leave();v.fpRemove230(current.message_id);},true);
      if(!v.fpGroup230)m.remove=action('delete','Удалить','M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',current=>{
        if(current.canDeleteForAll!==true)return;const id=photoId217(current);if(!id)return;leave();window.FPMessageActions206?.deleteMediaForAll(id);
      },true);if(m.remove)m.remove.hidden=true;
    }
    m.place=()=>{
      if(!menuLive217(m))return;
      const rect=bounds.getBoundingClientRect();
      panel.style.maxHeight=Math.max(0,rect.height)+'px';
      const w=panel.offsetWidth,h=panel.offsetHeight;
      panel.style.left=Math.max(0,Math.min(x-rect.left,rect.width-w))+'px';
      panel.style.top=Math.max(0,Math.min(y-rect.top,rect.height-h))+'px';
    };
    m.observer=new ResizeObserver(m.place);m.observer.observe(bounds);m.observer.observe(panel);
    layer.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(performance.now()>=m.readyAt&&!panel.contains(e.target))closePhotoMenu217();});
    layer.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();});
    // Only the backdrop handles a dismissal swipe; the menu itself scrolls.
    let start=null;
    layer.addEventListener('pointerdown',e=>{if(!panel.contains(e.target))start={id:e.pointerId,x:e.clientX,y:e.clientY};});
    layer.addEventListener('pointerup',e=>{if(start?.id===e.pointerId&&performance.now()>=m.readyAt&&(e.clientY-start.y>65||e.clientX-start.x>65))closePhotoMenu217();start=null;});
    layer.addEventListener('pointercancel',()=>{start=null;});
    if(v.fpAvatar206)m.place();else refreshPhotoMenu217(v);
    return true;
  }
  // Build 216: a bounded strip of existing encrypted thumbnails. It never
  // requests original files, never changes the gesture/zoom owner, and waits
  // until the active original is available. Only visible thumbnails are held.
  const gallerySvg216=(path)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  function clearFilmEntry216(entry){
    entry.controller?.abort();entry.controller=null;
    if(entry.url)URL.revokeObjectURL(entry.url);entry.url='';
    entry.image?.removeAttribute('src');entry.button?.classList.remove('has-thumb216');
  }
  function disposeFilm216(v){
    const film=v?.fpFilm216;if(!film)return;
    v.fpFilm216=null;film.observer?.disconnect();film.resizeObserver?.disconnect();if(film.centerFrame)cancelAnimationFrame(film.centerFrame);for(const item of film.entries.values())clearFilmEntry216(item);
    film.entries.clear();film.queue.clear();
  }
  function pumpFilm216(v){
    const film=v.fpFilm216,overlay=currentOverlay();
    if(!film||!live191(v)||!film.ready||overlay?.classList.contains('fp-gallery191-hide'))return;
    while(film.running<2&&film.queue.size){
      const entry=film.queue.values().next().value;film.queue.delete(entry);
      if(!entry.visible||entry.url||entry.controller||entry.failed||!entry.button.isConnected)continue;
      const controller=new AbortController();entry.controller=controller;film.running++;
      void (async()=>{
        try{
          if(v.fpGroup230){
            const ready=assetCache.get(mediaKey(v.fpRoomId,entry.item));
            if(!ready||entry.item.media_kind!=='image')throw Error('Group thumbnail unavailable');
            const asset=await ready.promise;if(controller.signal.aborted||!asset.blob)return;
            const image=await createImageBitmap(asset.blob),canvas=document.createElement('canvas');canvas.width=72;canvas.height=72;const size=Math.min(image.width,image.height);
            canvas.getContext('2d').drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,72,72);image.close();
            const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.75));
            if(!blob||controller.signal.aborted||v.fpFilm216!==film||!live191(v)||!entry.visible||!entry.button.isConnected)return;
            entry.url=URL.createObjectURL(blob);entry.image.src=entry.url;entry.button.classList.add('has-thumb216');return;
          }
          const info=STORAGE.get(STORAGE.roomState(v.fpRoomId));if(!info?.deviceId)throw Error('gallery device unavailable');
          const key=await getRoomKey(v.fpRoomId);if(controller.signal.aborted)return;
          const blob=await readEncryptedMedia174('/api/media/'+encodeURIComponent(entry.item.public_id)+'/thumb?deviceId='+encodeURIComponent(info.deviceId),'image/webp',key,{signal:controller.signal,fpConsumer186:'gallery-thumb216',fpParent186:v.fpCurrentTrace229?.id});
          if(controller.signal.aborted||v.fpFilm216!==film||!live191(v)||!entry.visible||!entry.button.isConnected)return;
          entry.url=URL.createObjectURL(blob);entry.image.src=entry.url;entry.button.classList.add('has-thumb216');
        }catch{if(!controller.signal.aborted)entry.failed=true;}
        finally{if(entry.controller===controller)entry.controller=null;film.running--;if(v.fpFilm216===film){if(entry.visible&&!entry.url&&!entry.failed&&entry.button.isConnected)film.queue.add(entry);pumpFilm216(v);}}
      })();
    }
  }
  function readyFilm216(v,item,node){
    const film=v.fpFilm216;
    if(!film||!live191(v)||!node.isConnected||String(v.messageMedia[v.index]?.public_id)!==String(item.public_id))return;
    film.ready=true;for(const entry of film.entries.values())if(entry.visible&&!entry.url&&!entry.failed)film.queue.add(entry);
    pumpFilm216(v);
  }
  // The selected public ID survives album-to-catalog expansion, even if
  // dozens of older thumbnails are inserted before it. Recenter on a
  // changed window or selection, not on every repaint / manual rail scroll.
  function centerFilm219(v,film){
    if(film.centerFrame)cancelAnimationFrame(film.centerFrame);
    const align=()=>{
      film.centerFrame=0;
      if(v.fpFilm216!==film||!live191(v)||!film.rail.isConnected)return;
      const target=film.entries.get(String(v.messageMedia[v.index]?.public_id||''))?.button;
      if(!target?.isConnected||!film.rail.clientWidth)return;
      const rail=film.rail,outer=rail.getBoundingClientRect(),inner=target.getBoundingClientRect();
      rail.scrollLeft=Math.max(0,rail.scrollLeft+inner.left+inner.width/2-outer.left-outer.width/2);
    };
    align();film.centerFrame=requestAnimationFrame(align);
  }
  function syncFilm216(v,overlay){
    const rail=overlay.querySelector('.fp-gallery216-thumbs'),show=!v.fpAvatar206&&v.messageMedia.length>1;
    rail.hidden=!show;overlay.classList.toggle('fp-gallery216-has-thumbs',show);
    if(!show){disposeFilm216(v);rail.replaceChildren();return;}
    let film=v.fpFilm216;
    if(!film||film.rail!==rail){
      disposeFilm216(v);film={rail,entries:new Map(),queue:new Set(),running:0,ready:false,key:'',order:[],observer:null,resizeObserver:null,centerFrame:0,railWidth:0};v.fpFilm216=film;
      if(typeof ResizeObserver==='function'){film.resizeObserver=new ResizeObserver(()=>{const width=rail.clientWidth;if(width!==film.railWidth){film.railWidth=width;centerFilm219(v,film);}});film.resizeObserver.observe(rail);}
      if(typeof IntersectionObserver==='function')film.observer=new IntersectionObserver(entries=>{
        if(v.fpFilm216!==film)return;
        for(const e of entries){const entry=film.entries.get(e.target.dataset.publicId);if(!entry||entry.button!==e.target)continue;entry.visible=e.isIntersecting;
          if(entry.visible){if(!entry.url&&!entry.controller&&!entry.failed)film.queue.add(entry);}else{film.queue.delete(entry);clearFilmEntry216(entry);}
        }pumpFilm216(v);
      },{root:rail,rootMargin:'0px 42px'});
    }
    const current=String(v.messageMedia[v.index]?.public_id||''),changed=film.key!==current;
    if(changed){film.key=current;film.ready=false;for(const entry of film.entries.values())if(entry.controller)entry.controller.abort();}
    const order=v.messageMedia.map(i=>String(i.public_id));
    const windowChanged=order.length!==film.order.length||order.some((id,index)=>film.order[index]!==id);
    film.order=order;
    const ids=new Set(order);
    for(const [id,entry] of film.entries)if(!ids.has(id)){film.observer?.unobserve(entry.button);film.queue.delete(entry);clearFilmEntry216(entry);entry.button.remove();film.entries.delete(id);}
    for(const [order,item] of v.messageMedia.entries()){
      const id=String(item.public_id);let entry=film.entries.get(id);
      if(!entry){
        const button=document.createElement('button');button.type='button';button.className='fp-gallery216-thumb';button.dataset.publicId=id;button.setAttribute('aria-label',item.media_kind==='video'?'Открыть видео':'Открыть фото');
        button.innerHTML=gallerySvg216(item.media_kind==='video'?'M8 5l12 7-12 7z':'M3 3h18v18H3zM3 16l5-5 4 4 3-3 6 6');
        const image=document.createElement('img');image.alt='';image.decoding='async';image.draggable=false;button.append(image);
        entry={item,button,image,visible:!film.observer,url:'',controller:null,failed:false};film.entries.set(id,entry);
        button.onclick=()=>{
          const z=viewerInteraction;if(!live191(v)||!isLive185(z)||pointerGesture||z.transition)return;
          const index=v.messageMedia.findIndex(x=>String(x.public_id)===id);
          if(index<0||index===v.index)return;
          if(Math.abs(index-v.index)===1){void navigateGallery(index-v.index,true);return;}
          v.index=index;renderMediaViewer134();
        };
        film.observer?.observe(button);if(!film.observer)film.queue.add(entry);
      }
      entry.item=item;entry.button.setAttribute('aria-current',String(id===current));if(rail.children[order]!==entry.button)rail.insertBefore(entry.button,rail.children[order]||null);
    }
    if(changed||windowChanged)centerFilm219(v,film);
    const currentElement=overlay.querySelector('[data-slot=current] img,[data-slot=current] video');
    if(currentElement&&(currentElement.tagName==='IMG'?currentElement.complete&&currentElement.naturalWidth:currentElement.readyState>=1))readyFilm216(v,v.messageMedia[v.index],currentElement);
  }
  function toggleChrome216(overlay,v){
    const hidden=overlay.classList.toggle('fp-gallery191-hide');
    if(!v)return;
    if(!hidden)pumpFilm216(v);
    else for(const entry of v.fpFilm216?.entries.values()||[])entry.controller?.abort();
  }

  function renderMediaViewer134() {
    const root = document.getElementById('mediaViewerRoot') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'mediaViewerRoot' }));
    const v = typeof mediaViewerState !== 'undefined' ? mediaViewerState : null;
    if (!v) {
      if(viewerInteraction)disposeViewer191(viewerInteraction.viewer);
      disposeInteraction185(viewerInteraction);
      root.innerHTML = '';
      pointerGesture = null;
      touchGuard = null;
      return;
    }

    if (!v.fpGallery134) {
      const source = Array.isArray(v.messageMedia) ? v.messageMedia.filter(isGalleryMedia) : [];
      if (!source.length) {
        disposeInteraction185(viewerInteraction);
        root.innerHTML = '';
        return;
      }
      const index = Math.max(0, Math.min(source.length - 1, Number(v.index) || 0));
      mediaViewerState = {
        ...v,
        messageMedia: source,
        index,
        fpGallery134: true,
        fpRoomId: String(state?.roomId || ''),
        fpGeneration: ++galleryGeneration,
        fpController:new AbortController(),fpOlder:false,fpNewer:false,
      };
    }

    const stateNow = currentGalleryState();
    if (!stateNow?.messageMedia?.length) {
      disposeInteraction185(viewerInteraction);
      mediaViewerState = null;
      root.innerHTML = '';
      return;
    }
    stateNow.index = Math.max(0, Math.min(stateNow.messageMedia.length - 1, Number(stateNow.index) || 0));
    if(photoMenu217){if(stateNow.fpAvatar206){if(!menuLive217(photoMenu217))closePhotoMenu217();}else refreshPhotoMenu217(stateNow);}

    const interaction = interactionFor185(stateNow);
    if (pointerGesture?.interaction === interaction || interaction.transition) {
      interaction.renderPending = true;
      const counter = interaction.overlay?.querySelector('.fp-gallery134-counter');
      if (counter) counter.textContent = `${stateNow.index + 1} / ${stateNow.messageMedia.length}`;
      return;
    }
    const sameOverlay=interaction.overlay?.isConnected&&interaction.overlay===currentOverlay();
    if(!sameOverlay)unbindPhoto185(interaction);

    const canPrev = stateNow.index > 0||stateNow.fpOlder;
    const canNext = stateNow.index < stateNow.messageMedia.length - 1||stateNow.fpNewer;
    if(!sameOverlay)root.innerHTML = `<div class="media-viewer-overlay fp-gallery134" data-fp-gallery-index="${stateNow.index}">
      <header class="fp-gallery216-header"><button class="media-viewer-close" type="button" aria-label="Закрыть">${gallerySvg216('M6 6l12 12M18 6L6 18')}</button><div class="fp-gallery216-heading"><div class="fp-gallery191-info"></div><div class="fp-gallery134-counter"></div></div></header>
      <div class="fp-gallery216-bottom"><div class="fp-gallery216-thumbs" aria-label="Миниатюры" hidden></div><div class="fp-gallery191-tools"><button type="button" data-action="jump">${gallerySvg216('M20 11a7 7 0 0 1-7 7H6l-4 3 1-5V8a5 5 0 0 1 5-5h7a5 5 0 0 1 5 5z')}<span>К сообщению</span></button><button type="button" data-action="download">${gallerySvg216('M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4')}<span>Скачать</span></button></div></div>
      <div class="fp-gallery134-stage">
        <div class="fp-gallery134-track">
          <div class="fp-gallery134-slide" data-slot="prev"><div class="media-viewer-content"></div></div>
          <div class="fp-gallery134-slide is-current" data-slot="current"><div class="media-viewer-content"></div></div>
          <div class="fp-gallery134-slide" data-slot="next"><div class="media-viewer-content"></div></div>
        </div>
      </div>
      <button class="media-viewer-nav prev" type="button" aria-label="Предыдущее" ${canPrev ? '' : 'disabled'}>${gallerySvg216('m15 5-7 7 7 7')}</button>
      <button class="media-viewer-nav next" type="button" aria-label="Следующее" ${canNext ? '' : 'disabled'}>${gallerySvg216('m9 5 7 7-7 7')}</button>
    </div>`;

    const overlay = root.querySelector('.fp-gallery134');
    interaction.overlay = overlay;
    overlay.classList.toggle('fp-avatar-viewer206',!!stateNow.fpAvatar206);
    overlay.dataset.fpGalleryIndex=String(stateNow.index);
    const currentItem=stateNow.messageMedia[stateNow.index];
    overlay.classList.toggle('fp-gallery216-video',currentItem.media_kind==='video');
    overlay.querySelector('.fp-gallery134-counter').textContent=(stateNow.fpOlder?'… ':'')+(stateNow.index+1)+' / '+stateNow.messageMedia.length+(stateNow.fpNewer?' …':'');
    overlay.querySelector('.fp-gallery134-counter').style.display=stateNow.fpAvatar206?'none':'';
    overlay.querySelector('.fp-gallery191-tools').style.display=stateNow.fpAvatar206?'none':'';
    if(stateNow.fpAvatar206){overlay.querySelector('.prev').style.display='none';overlay.querySelector('.next').style.display='none';}
    const info=overlay.querySelector('.fp-gallery191-info');
    const infoKey=String(currentItem.public_id);
    info.textContent=[currentItem.sender_name,currentItem.created_at?new Date(currentItem.created_at.includes('T')?currentItem.created_at:currentItem.created_at.replace(' ','T')+'Z').toLocaleString('ru-RU'):''].filter(Boolean).join(' · ');
    if(stateNow.fpGroup230&&currentItem.caption){const line=document.createElement('div');line.className='fp-gallery191-caption';line.textContent=window.FPMessagePreview225.summary(currentItem.caption);info.append(line);}
    if(currentItem.iv&&currentItem.ciphertext)void decryptText(currentItem.iv,currentItem.ciphertext,state.key).then(caption=>{if(live191(stateNow)&&info.isConnected&&String(stateNow.messageMedia[stateNow.index]?.public_id)===infoKey&&caption){const line=document.createElement('div');line.className='fp-gallery191-caption';line.textContent=window.FPMessagePreview225.summary(caption);info.append(line);}}).catch(()=>{});
    overlay.querySelector('[data-action="jump"]').disabled=!Number(currentItem.message_id||currentItem.__fpMessageId);
    overlay.querySelector('[data-action="jump"]').onclick=()=>jump217(stateNow,currentItem);
    overlay.querySelector('[data-action="download"]').onclick=()=>download191(stateNow);
    overlay.querySelector('.prev').disabled=!canPrev;overlay.querySelector('.next').disabled=!canNext;
    const stage = overlay.querySelector('.fp-gallery134-stage');
    const track = overlay.querySelector('.fp-gallery134-track');
    track.classList.remove('fp-gallery134-anim');
    track.style.transform = 'translate3d(-100%,0,0)';

    mountSlot(overlay.querySelector('[data-slot="prev"] .media-viewer-content'), canPrev ? stateNow.messageMedia[stateNow.index - 1] : null, false, stateNow);
    mountSlot(overlay.querySelector('[data-slot="current"] .media-viewer-content'), stateNow.messageMedia[stateNow.index], true, stateNow);
    mountSlot(overlay.querySelector('[data-slot="next"] .media-viewer-content'), canNext ? stateNow.messageMedia[stateNow.index + 1] : null, false, stateNow);
    syncFilm216(stateNow,overlay);

    overlay.querySelector('.media-viewer-close').onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if(!closePhotoMenu217())closeGallery();
    };
    overlay.querySelector('.prev').onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      void navigateGallery(-1, true);
    };
    overlay.querySelector('.next').onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      void navigateGallery(1, true);
    };
    if(!sameOverlay)overlay.addEventListener('click', (event) => {
      if (Date.now() < suppressClickUntil || photoMenu217) return;
      if(event.target?.matches?.('[data-slot="current"] img')){toggleChrome216(overlay,currentGalleryState());return;}
      // Keep native video controls, including their timeline, intact. Only a
      // tap away from that control region toggles the surrounding Glass UI.
      if(event.target?.matches?.('[data-slot="current"] video')){const rect=event.target.getBoundingClientRect();if(event.clientY<rect.bottom-56)toggleChrome216(overlay,currentGalleryState());return;}
      if (event.target === overlay || event.target === stage || event.target.classList?.contains('fp-gallery134-slide') || event.target.classList?.contains('media-viewer-content')) {
        if(overlay.classList.contains('fp-gallery191-hide'))toggleChrome216(overlay,currentGalleryState());else closeGallery();
      }
    });

    const keep = new Set();
    [stateNow.index - 2,stateNow.index - 1,stateNow.index,stateNow.index + 1,stateNow.index + 2].forEach((index) => {
      const item = stateNow.messageMedia[index];
      if(item?.public_id&&(index===stateNow.index||item.media_kind==='image'))keep.add(mediaKey(stateNow.fpRoomId,item));
      if(item?.media_kind==='image'&&Math.abs(index-stateNow.index)===2)void loadAsset(stateNow.fpRoomId,item,null,'gallery-neighbor',stateNow.fpCurrentTrace229?.id).catch(()=>{});
    });
    pruneAssetCache(keep);
  }

  function mountSlot(container, item, active, viewerState) {
    if (!container) return;
    if (!item) {
      container.innerHTML = '';delete container.dataset.publicId;
      return;
    }
    const publicId = String(item.public_id || '');
    if(container.dataset.publicId===publicId&&container.firstChild)return;
    container.dataset.publicId = publicId;
    if(!active&&item.media_kind==='video'){
      container.innerHTML='<div class="media-progress-ring">▶ Видео</div>';
      return;
    }
    container.innerHTML = '<div class="media-progress-ring">Загрузка...</div>';
    const diagnostic186=window.FPRuntime169?.loading;
    const consumer186=active?'gallery-current':'gallery-neighbor';
    const trace186=diagnostic186?.begin('viewer',{consumer:consumer186,endpoint:'blob'});
    if(active)viewerState.fpCurrentTrace229=trace186;
    diagnostic186?.step(trace186,'asset-start');
    void loadAsset(viewerState.fpRoomId, item, trace186, consumer186).then((asset) => {
      diagnostic186?.step(trace186,'asset-ready');
      if (!container.isConnected || container.dataset.publicId !== publicId) { diagnostic186?.finish(trace186,'cancelled'); return; }
      const live = currentGalleryState();
      if (!live || live.fpGeneration !== viewerState.fpGeneration) { diagnostic186?.finish(trace186,'cancelled'); return; }
      diagnostic186?.step(trace186,'url-ready');
      if (item.media_kind === 'video') {
        const video = document.createElement('video');
        video.src = asset.url;
        video.preload = 'metadata';
        video.playsInline = true;
        if (active) {
          video.controls = true;
          video.autoplay = true;
          video.addEventListener('loadedmetadata',()=>readyFilm216(viewerState,item,video),{once:true});
          video.addEventListener('loadeddata', () => video.play().catch(() => {}), { once: true });
        } else {
          video.muted = true;
        }
        diagnostic186?.watchElement(trace186,video);
        container.replaceChildren(video);
      } else {
        const image = document.createElement('img');
        diagnostic186?.watchElement(trace186,image);
        if(active)image.addEventListener('load',()=>readyFilm216(viewerState,item,image),{once:true});
        image.src = asset.url;
        image.alt = item.avatar206?.label||'media';
        if(item.avatar206&&asset.legacy){const info=container.closest('.fp-gallery134')?.querySelector('.fp-gallery191-info');if(info)info.textContent=item.avatar206.label+' · доступна только миниатюра';}
        image.draggable = false;
        container.replaceChildren(image);
        if (active) {bindPhoto185(viewerInteraction, image, viewerState, publicId);image.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();const z=viewerInteraction;if(!isLive185(z)||!z.ready||pointerGesture)return;z.scale=z.scale>1?1:2;z.x=0;z.y=0;clampPhoto185(z);queuePhoto185(z);});}
      }
    }).catch((error) => {
      diagnostic186?.fail(trace186,'fetch',error);
      if (!container.isConnected || container.dataset.publicId !== publicId || currentGalleryState()!==viewerState) return;
      container.innerHTML = '<div class="media-error-box"><span>Не удалось загрузить медиа</span><button type="button" class="btn btn-secondary">Повторить</button></div>';
      const retry = container.querySelector('button');
      retry?.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        dropAsset(viewerState.fpRoomId, item);delete container.dataset.publicId;
        mountSlot(container, item, active, viewerState);
      });
    });
  }

  async function loadAsset(roomId, item, trace186=null, consumer186='other',parent186=trace186?.id) {
    const key = mediaKey(roomId, item);
    const cached = assetCache.get(key);
    const diagnostic186=window.FPRuntime169?.loading;
    if (cached) { diagnostic186?.cache(trace186,cached.url?'ram-hit':'ram-pending'); return cached.promise; }

    const entry = { url: '', promise: null, controller:new AbortController() };
    entry.promise = (async () => {
      if(item.avatar206){
        const result=await item.avatar206.resolve(entry.controller.signal);
        if(entry.controller.signal.aborted||assetCache.get(mediaKey(roomId,item))!==entry)throw new DOMException('Stale avatar','AbortError');
        entry.url=URL.createObjectURL(result.blob);
        entry.blob=result.blob;return {url:entry.url,blob:entry.blob,legacy:result.legacy};
      }
      if(item.resolve&&roomId.startsWith('group230:')){
        const blob=await item.resolve(entry.controller.signal);
        if(entry.controller.signal.aborted||assetCache.get(mediaKey(roomId,item))!==entry)throw new DOMException('Stale group asset','AbortError');
        entry.url=URL.createObjectURL(blob);entry.blob=blob;return {url:entry.url,blob};
      }
      const persisted = STORAGE.get(STORAGE.roomState(roomId));
      if (!persisted?.deviceId) throw new Error('gallery device unavailable');
      diagnostic186?.step(trace186,'key-start');
      let key;
      try { key=await getRoomKey(roomId); }
      catch (error) { diagnostic186?.fail(trace186,'key',error); throw error; }
      diagnostic186?.step(trace186,'key-ready');
      const plain=await readEncryptedMedia174(`/api/media/${encodeURIComponent(item.public_id)}/blob?deviceId=${encodeURIComponent(persisted.deviceId)}`,item.mime_type || 'application/octet-stream',key,{signal:entry.controller.signal,fpConsumer186:consumer186,fpParent186:parent186});
      if(entry.controller.signal.aborted||assetCache.get(mediaKey(roomId,item))!==entry)throw new DOMException('Stale gallery asset','AbortError');
      entry.url = URL.createObjectURL(plain);entry.blob=plain;
      return { url: entry.url,blob:plain };
    })();
    assetCache.set(key, entry);
    try {
      return await entry.promise;
    } catch (error) {
      if(assetCache.get(key)===entry)assetCache.delete(key);
      throw error;
    }
  }

  function dropAsset(roomId, item) {
    const key = mediaKey(roomId, item);
    const entry = assetCache.get(key);
    entry?.controller?.abort();
    if (entry?.url) URL.revokeObjectURL(entry.url);
    assetCache.delete(key);
  }

  function pruneAssetCache(keep) {
    for (const [key, entry] of assetCache) {
      if (keep.has(key)) continue;
      entry?.controller?.abort();
      if (entry?.url) URL.revokeObjectURL(entry.url);
      assetCache.delete(key);
    }
  }

  function closeGalleryWorker177(viewer) {
    if (!viewer || mediaViewerState !== viewer) return false;
    disposeInteraction185(viewerInteraction);
    disposeViewer191(viewer);
    touchGuard = null;
    mediaViewerState = null;
    renderMediaViewer134();
    return true;
  }

  function closeGallery(viewer = currentGalleryState()) {
    if (!viewer) return false;
    const manager = window.FPMediaManager177;
    if (manager?.closeViewer) return manager.closeViewer(viewer, closeGalleryWorker177);
    return closeGalleryWorker177(viewer);
  }

  async function navigateGallery(direction, animate) {
    const v = currentGalleryState();
    const overlay = currentOverlay();
    const z = viewerInteraction;
    if (!v || !overlay || !isLive185(z) || pointerGesture || z.transition || photoMenu217) return false;
    let nextIndex = v.index + direction;
    if(nextIndex<0||nextIndex>=v.messageMedia.length){await extend191(v,direction);if(!live191(v)||pointerGesture||z.transition||!isLive185(z))return false;nextIndex=v.index+direction;}
    if (nextIndex < 0 || nextIndex >= v.messageMedia.length) {
      resetHorizontalVisual(overlay, true);
      return false;
    }
    const targetId = String(v.messageMedia[nextIndex].public_id);
    const track = overlay.querySelector('.fp-gallery134-track');
    if (!track) return false;
    if (animate) {
      track.classList.add('fp-gallery134-anim');
      track.style.transform = direction > 0 ? 'translate3d(-200%,0,0)' : 'translate3d(0,0,0)';
      if (!await transition185(z, ANIMATION_MS)) return false;
    }
    if (!isLive185(z) || currentOverlay() !== overlay) return false;
    const index = v.messageMedia.findIndex(item => String(item.public_id) === targetId);
    if (index < 0) { renderMediaViewer134(); return false; }
    v.index = index;
    renderMediaViewer134();
    return true;
  }

  function isLive185(z) {
    return Boolean(z && !z.disposed && viewerInteraction === z && currentGalleryState() === z.viewer
      && String(z.viewer.messageMedia[z.viewer.index]?.public_id || '') === z.key);
  }

  function interactionFor185(viewer) {
    const key = String(viewer.messageMedia[viewer.index]?.public_id || '');
    if (viewerInteraction?.viewer === viewer && viewerInteraction.key === key) return viewerInteraction;
    const reusableOverlay=viewerInteraction?.viewer===viewer&&viewerInteraction.overlay?.isConnected?viewerInteraction.overlay:null;
    disposeInteraction185(viewerInteraction);
    const z = { viewer, key, scale: 1, x: 0, y: 0, ready: false, raf: 0,
      image: null, overlay: reusableOverlay, observer: null, imageCleanup: null,
      transition: null, renderPending: false, disposed: false };
    viewerInteraction = z;
    window.FPMediaManager177?.ownViewerCleanup?.(viewer, () => disposeInteraction185(z));
    return z;
  }

  function unbindPhoto185(z) {
    cancelAnimationFrame(z.raf);
    z.raf = 0;
    z.observer?.disconnect();
    z.observer = null;
    z.imageCleanup?.();
    z.imageCleanup = null;
    if (z.image) { z.image.style.transform = ''; z.image.style.willChange = ''; }
    z.image = null;
    z.ready = false;
  }

  function disposeInteraction185(z) {
    if (!z || z.disposed) return;
    z.disposed = true;
    cancelGesture185(z);
    cancelTransition185(z);
    unbindPhoto185(z);
    z.overlay = null;
    if (viewerInteraction === z) viewerInteraction = null;
  }

  function bindPhoto185(z, image, viewer, key) {
    if (!isLive185(z) || z.viewer !== viewer || z.key !== key || !image.isConnected) return;
    unbindPhoto185(z);
    z.image = image;
    image.classList.add('fp-photo-zoom185');
    const ready = () => { if (isLive185(z) && z.image === image) measurePhoto185(z); };
    image.addEventListener('load', ready);
    z.imageCleanup = () => image.removeEventListener('load', ready);
    if (typeof ResizeObserver === 'function') {
      z.observer = new ResizeObserver(ready);
      z.observer.observe(image);
      z.observer.observe(z.overlay.querySelector('.fp-gallery134-stage'));
    }
    ready();
  }

  function measurePhoto185(z) {
    if (!isLive185(z) || !z.image?.isConnected || !z.image.naturalWidth) return;
    // A late image load must not undo a navigation/dismiss already committed
    // on pointerup. The destination render (or cancellation) remeasures it.
    if (z.transition) return;
    const stage = z.overlay.querySelector('.fp-gallery134-stage');
    // Layout sizes exclude our transform. Read only on load/resize, never move.
    const width = z.image.offsetWidth, height = z.image.offsetHeight;
    const style = getComputedStyle(z.image.parentElement);
    const vw = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const vh = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (!(width > 0 && height > 0 && vw > 0 && vh > 0)) { z.ready = false; return; }
    if (z.ready && width === z.width && height === z.height && vw === z.vw && vh === z.vh) return;
    cancelGesture185(z);
    cancelTransition185(z);
    if (z.width && z.height) { z.x *= width / z.width; z.y *= height / z.height; }
    const rect = stage.getBoundingClientRect();
    Object.assign(z, { width, height, vw, vh, cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2, ready: true });
    clampPhoto185(z);
    queuePhoto185(z);
  }

  function clampPhoto185(z) {
    z.scale = Math.max(1, Math.min(MAX_PHOTO_SCALE, z.scale));
    const lx = Math.max(0, (z.width * z.scale - z.vw) / 2);
    const ly = Math.max(0, (z.height * z.scale - z.vh) / 2);
    z.x = Math.max(-lx, Math.min(lx, z.x));
    z.y = Math.max(-ly, Math.min(ly, z.y));
  }

  function queuePhoto185(z) {
    if (z.raf || !isLive185(z) || !z.ready) return;
    z.raf = requestAnimationFrame(() => {
      z.raf = 0;
      if (!isLive185(z) || !z.image?.isConnected) return;
      z.image.style.transform = `translate3d(${z.x}px,${z.y}px,0) scale(${z.scale})`;
    });
  }

  function cancelTransition185(z) {
    if (!z?.transition) return;
    const pending = z.transition;
    z.transition = null;
    clearTimeout(pending.timer);
    resetHorizontalVisual(z.overlay, false);
    resetVerticalVisual(z.overlay, false);
    pending.resolve(false);
    flushRender185(z);
    queueMicrotask(() => { if (isLive185(z)) measurePhoto185(z); });
  }

  function transition185(z, ms) {
    return new Promise(resolve => {
      const pending = { resolve, timer: 0 };
      z.transition = pending;
      const duration = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : ms;
      pending.timer = setTimeout(() => {
        if (z.transition !== pending) return;
        z.transition = null;
        resolve(isLive185(z));
      }, duration);
    });
  }

  function flushRender185(z) {
    if (!z?.renderPending || z.disposed) return;
    queueMicrotask(() => {
      if (!isLive185(z) || pointerGesture || z.transition || !z.renderPending) return;
      z.renderPending = false;
      renderMediaViewer134();
    });
  }

  function releaseCaptures185(g) {
    for (const id of g.pointers.keys()) {
      try { if (g.stage.hasPointerCapture(id)) g.stage.releasePointerCapture(id); } catch {}
    }
  }

  function cancelGesture185(z) {
    const g = pointerGesture;
    if (!g || g.interaction !== z) return;
    pointerGesture = null;
    clearTimeout(g.photoHold217);
    g.lease?.release();
    releaseCaptures185(g);
    g.pointers.clear();
    if (z.image) z.image.style.willChange = '';
    if (g.moved || g.multi) suppressClickUntil = Date.now() + 420;
    resetHorizontalVisual(g.overlay, false);
    resetVerticalVisual(g.overlay, false);
    flushRender185(z);
  }

  function rebaseGesture185(g) {
    const z = g.interaction;
    if (g.pointers.size >= 2) {
      g.multi = true;
      g.moved = true;
      resetHorizontalVisual(g.overlay, false);
      resetVerticalVisual(g.overlay, false);
      if (!z.ready) { g.mode = 'drain'; return; }
      g.pair = [...g.pointers.keys()].slice(0, 2);
      const a = g.pointers.get(g.pair[0]), b = g.pointers.get(g.pair[1]);
      const cx = (a.x + b.x) / 2 - z.cx, cy = (a.y + b.y) / 2 - z.cy;
      g.anchor = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale: z.scale,
        qx: (cx - z.x) / z.scale, qy: (cy - z.y) / z.scale };
      g.mode = 'pinch';
    } else if (g.pointers.size === 1) {
      const p = g.pointers.values().next().value;
      g.anchor = { px: p.x, py: p.y, x: z.x, y: z.y };
      g.mode = z.ready && z.scale > 1 ? 'pan' : (g.multi ? 'drain' : 'swipe');
    }
  }

  function moveGesture185(g, event) {
    const z = g.interaction;
    if (!isLive185(z) || !g.lease?.active()) { cancelGesture185(z); return; }
    const p = g.pointers.get(event.pointerId);
    if (!p) return;
    if(g.longPressed217){if(event.cancelable)event.preventDefault();event.stopPropagation();return;}
    if(Math.hypot(event.clientX-g.startX,event.clientY-g.startY)>=AXIS_LOCK_PX)clearTimeout(g.photoHold217);
    p.x = event.clientX; p.y = event.clientY;
    g.lastX = p.x; g.lastY = p.y;
    if (g.mode === 'pinch') {
      const a = g.pointers.get(g.pair[0]), b = g.pointers.get(g.pair[1]);
      if (g.anchor.distance < 1) { rebaseGesture185(g); return; }
      z.scale = Math.max(1, Math.min(MAX_PHOTO_SCALE, g.anchor.scale * Math.hypot(a.x - b.x, a.y - b.y) / g.anchor.distance));
      z.x = (a.x + b.x) / 2 - z.cx - z.scale * g.anchor.qx;
      z.y = (a.y + b.y) / 2 - z.cy - z.scale * g.anchor.qy;
      clampPhoto185(z);
      queuePhoto185(z);
    } else if (g.mode === 'pan') {
      z.x = g.anchor.x + p.x - g.anchor.px;
      z.y = g.anchor.y + p.y - g.anchor.py;
      clampPhoto185(z);
      queuePhoto185(z);
      if (Math.hypot(p.x - g.anchor.px, p.y - g.anchor.py) >= AXIS_LOCK_PX) g.moved = true;
    } else if (g.mode === 'swipe') {
      const dx = p.x - g.startX, dy = p.y - g.startY;
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (g.axis === 'pending') {
        if (Math.max(ax, ay) < AXIS_LOCK_PX) return;
        if (ax > ay * 1.08) g.axis = 'horizontal';
        else if (ay > ax * 1.08) g.axis = 'vertical';
        else return;
      }
      g.moved = true;
      if (g.axis === 'horizontal') {
        const v = z.viewer;
        const atEdge = (v.index <= 0 && dx > 0) || (v.index >= v.messageMedia.length - 1 && dx < 0);
        g.track.classList.remove('fp-gallery134-anim');
        g.track.style.transform = `translate3d(calc(-100% + ${atEdge ? dx * .22 : dx}px),0,0)`;
      } else {
        const progress = Math.min(1, ay / Math.max(150, window.innerHeight * .28));
        g.stage.classList.remove('fp-gallery134-stage-reset');
        g.stage.style.transform = `translate3d(0, ${dy * .9}px, 0) scale(${1 - .055 * progress})`;
        g.stage.style.opacity = String(1 - .34 * progress);
      }
    }
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
  }

  function finishGesture185(event, cancelled) {
    const g = pointerGesture;
    if (!g || !g.pointers.has(event.pointerId)) return;
    const z = g.interaction;
    if (cancelled || !isLive185(z)) { cancelGesture185(z); return; }
    g.pointers.delete(event.pointerId);
    try { if (g.stage.hasPointerCapture(event.pointerId)) g.stage.releasePointerCapture(event.pointerId); } catch {}
    if (g.pointers.size) {
      if (!g.pair?.every(id => g.pointers.has(id))) rebaseGesture185(g);
      return;
    }
    pointerGesture = null;
    clearTimeout(g.photoHold217);
    g.lease?.release();
    if (z.image) z.image.style.willChange = '';
    if(g.longPressed217){suppressClickUntil=Date.now()+450;if(photoMenu217)photoMenu217.readyAt=Math.max(photoMenu217.readyAt,performance.now()+120);event.stopPropagation();flushRender185(z);return;}
    if (g.moved || g.multi) { suppressClickUntil = Date.now() + 420; event.stopPropagation(); }
    if(!g.multi&&!g.moved&&z.ready&&event.pointerType==='touch'){
      const t=Date.now(),last=z.tap191;
      if(last&&t-last.at<320&&Math.hypot(event.clientX-last.x,event.clientY-last.y)<36){z.tap191=null;z.scale=z.scale>1?1:2;z.x=0;z.y=0;clampPhoto185(z);queuePhoto185(z);suppressClickUntil=t+420;}
      else z.tap191={at:t,x:event.clientX,y:event.clientY};
    }
    if (g.multi || g.mode !== 'swipe' || g.axis === 'pending') {
      resetHorizontalVisual(g.overlay, true);
      resetVerticalVisual(g.overlay, true);
      flushRender185(z);
      return;
    }
    const dx = g.lastX - g.startX, dy = g.lastY - g.startY;
    const dt = Math.max(1, performance.now() - g.startedAt);
    if (g.axis === 'horizontal') {
      const enough = Math.abs(dx) >= HORIZONTAL_DISTANCE_PX || (Math.abs(dx) >= HORIZONTAL_FAST_DISTANCE_PX && Math.abs(dx) / dt >= HORIZONTAL_FAST_VELOCITY);
      if (enough) void navigateGallery(dx < 0 ? 1 : -1, true);
      else resetHorizontalVisual(g.overlay, true);
    } else {
      const enough = Math.abs(dy) >= VERTICAL_CLOSE_DISTANCE_PX || (Math.abs(dy) >= VERTICAL_FAST_DISTANCE_PX && Math.abs(dy) / dt >= VERTICAL_FAST_VELOCITY);
      if (enough) {
        g.stage.classList.add('fp-gallery134-stage-close');
        g.stage.style.transform = `translate3d(0, ${dy < 0 ? -112 : 112}vh, 0) scale(.94)`;
        g.stage.style.opacity = '0';
        navigator.vibrate?.(8);
        void transition185(z, 155).then(valid => { if (valid) closeGallery(z.viewer); });
      } else resetVerticalVisual(g.overlay, true);
    }
    flushRender185(z);
  }

  function installPointerGestures() {
    window.addEventListener('pointerdown', event => {
      const overlay = event.target?.closest?.('.media-viewer-overlay.fp-gallery134');
      const z = viewerInteraction;
      if (!overlay || !isLive185(z) || z.transition || photoMenu217 || event.button !== 0) return;
      if(event.pointerType==='mouse'){
        cancelMouseHold217();
        if(isPhotoTarget217(event.target)){
          const hold={viewer:z.viewer,overlay,x:event.clientX,y:event.clientY,id:event.pointerId};
          mouseHold217=hold;
          hold.timer=setTimeout(()=>{if(mouseHold217===hold&&isLive185(z)){hold.opened=openPhotoMenu217(z.viewer,overlay,hold.x,hold.y);if(hold.opened)suppressClickUntil=Date.now()+450;}},450);
        }return;
      }
      const arbiter = window.FPGesture135;
      if (!arbiter || arbiter.currentLayer(event, event.target) !== 'viewer') return;
      if (event.target?.closest?.('button,video,input,a')) return;
      if (!event.target?.closest?.('.fp-gallery134-stage')) return;
      if (pointerGesture && pointerGesture.interaction !== z) return;
      let g = pointerGesture;
      if (!g) {
        const stage = overlay.querySelector('.fp-gallery134-stage');
        const track = overlay.querySelector('.fp-gallery134-track');
        g = { interaction: z, overlay, stage, track, pointers: new Map(), pair: null,
          startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY,
          startedAt: performance.now(), axis: 'pending', moved: false, multi: false, mode: 'swipe' };
        g.lease = arbiter.watchAction('viewer:interaction', event, () => cancelGesture185(z),
          { multiPointer: true, onPointerEnd: finishGesture185 });
        if (!g.lease?.claim()) { g.lease?.release(); return; }
        pointerGesture = g;
        if(isPhotoTarget217(event.target))g.photoHold217=setTimeout(()=>{
          if(pointerGesture===g&&!g.moved&&!g.multi&&g.pointers.size===1&&g.lease.active()){
            g.longPressed217=openPhotoMenu217(z.viewer,overlay,g.startX,g.startY);
            if(g.longPressed217){z.tap191=null;navigator.vibrate?.(10);}
          }
        },450);
        resetHorizontalVisual(overlay, false);
        resetVerticalVisual(overlay, false);
      } else if (!g.lease.active()) return;
      if(g.pointers.size)clearTimeout(g.photoHold217);
      g.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      // A third contact must not change the established pinch anchor.
      if (g.pointers.size <= 2) rebaseGesture185(g);
      if (z.image) z.image.style.willChange = 'transform';
      try { g.stage.setPointerCapture(event.pointerId); } catch {}
    }, { capture: true, passive: true });

    window.addEventListener('pointermove', event => {
      if(mouseHold217&&!mouseHold217.opened&&Math.hypot(event.clientX-mouseHold217.x,event.clientY-mouseHold217.y)>=AXIS_LOCK_PX)cancelMouseHold217();
      if (pointerGesture) moveGesture185(pointerGesture, event);
    }, { capture: true, passive: false });
    const endMouse=e=>{const hold=mouseHold217;if(!hold||hold.id!==e.pointerId)return;if(hold.opened){suppressClickUntil=Date.now()+450;if(photoMenu217)photoMenu217.readyAt=Math.max(photoMenu217.readyAt,performance.now()+120);}cancelMouseHold217();};
    window.addEventListener('pointerup',endMouse,true);window.addEventListener('pointercancel',endMouse,true);
    window.addEventListener('contextmenu',e=>{
      const overlay=e.target?.closest?.('.fp-gallery134');
      if(!overlay||!isPhotoTarget217(e.target))return;
      e.preventDefault();e.stopImmediatePropagation();cancelMouseHold217();
      // Native touch contextmenu may accompany the already-open long press.
      if(!photoMenu217&&!pointerGesture){const z=viewerInteraction;if(isLive185(z))openPhotoMenu217(z.viewer,overlay,e.clientX,e.clientY);}
    },true);
    // Normal up/cancel arrives through the arbiter before it tears down its lease.
    window.addEventListener('lostpointercapture', event => {
      if (pointerGesture?.pointers.has(event.pointerId)) cancelGesture185(pointerGesture.interaction);
    }, { capture: true, passive: true });
    window.addEventListener('click', event => {
      if(photoMenu217&&!photoMenu217.layer.contains(event.target)){event.preventDefault();event.stopImmediatePropagation();return;}
      if (Date.now() >= suppressClickUntil || event.target?.closest?.('button,video,input,a')) return;
      if (!event.target?.closest?.('.media-viewer-overlay.fp-gallery134')) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);
  }

  function installViewerLifecycle185() {
    window.FPLifecycle170?.subscribe(event => {
      const z = viewerInteraction;
      if (!z) return;
      if (['blur', 'pagehide', 'background'].includes(event.lastType)) {
        closePhotoMenu217();cancelMouseHold217();cancelGesture185(z);
        cancelTransition185(z);
        cancelAnimationFrame(z.raf);
        z.raf = 0;
        touchGuard = null;
      } else if (['foreground', 'pageshow'].includes(event.lastType)) {
        measurePhoto185(z);
        queuePhoto185(z);
        flushRender185(z);
      }
    });
    window.FPDOM173?.on('viewer', 'unmounted', ({ node }) => {
      const z = viewerInteraction;
      if (z?.overlay === node && !node.isConnected){const viewer=z.viewer;disposeInteraction185(z);if(!currentOverlay())disposeViewer191(viewer);}
    });
    window.FPRuntime?.registerOwner?.('media-gallery185', {
      role: 'viewer-interaction-executor', mode: 'active-owner',
      owns: 'photo transform + local geometry + gesture execution; admission FPGesture135; lifetime FPMediaManager177'
    });
  }

  function installTouchGuard() {
    window.addEventListener('touchstart', (event) => {
      const overlay = event.target?.closest?.('.media-viewer-overlay.fp-gallery134');
      if (!overlay || photoMenu217 || event.target?.closest?.('button,video,input,a') || event.touches?.length !== 1) {
        touchGuard = null;
        return;
      }
      const touch = event.touches[0];
      touchGuard = { x: touch.clientX, y: touch.clientY, moved: false };
    }, { capture: true, passive: true });

    window.addEventListener('touchmove', (event) => {
      if (pointerGesture?.multi) {
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!touchGuard || event.touches?.length !== 1 || !currentOverlay()) return;
      const touch = event.touches[0];
      if (!touchGuard.moved && Math.hypot(touch.clientX - touchGuard.x, touch.clientY - touchGuard.y) >= AXIS_LOCK_PX) touchGuard.moved = true;
      if (!touchGuard.moved) return;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
    }, { capture: true, passive: false });

    const end = (event) => {
      if (touchGuard?.moved) event.stopPropagation();
      touchGuard = null;
    };
    window.addEventListener('touchend', end, { capture: true, passive: true });
    window.addEventListener('touchcancel', end, { capture: true, passive: true });
  }

  function installKeyboardNavigation() {
    window.addEventListener('keydown', (event) => {
      if (!currentOverlay()) return;
      if(photoMenu217){if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();closePhotoMenu217();}return;}
      if (event.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        void navigateGallery(-1, true);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        void navigateGallery(1, true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        if(currentGalleryState()?.fpAvatar206||currentGalleryState()?.fpGroup230)event.stopImmediatePropagation();
        closeGallery();
      }
    }, true);
  }

  function resetHorizontalVisual(overlay, animate) {
    const track = overlay?.querySelector('.fp-gallery134-track');
    if (!track) return;
    track.classList.toggle('fp-gallery134-anim', Boolean(animate));
    track.style.transform = 'translate3d(-100%,0,0)';
  }

  function resetVerticalVisual(overlay, animate) {
    const stage = overlay?.querySelector('.fp-gallery134-stage');
    if (!stage) return;
    stage.classList.remove('fp-gallery134-stage-close');
    stage.classList.toggle('fp-gallery134-stage-reset', Boolean(animate));
    stage.style.transform = '';
    stage.style.opacity = '';
  }

  boot();
})();
