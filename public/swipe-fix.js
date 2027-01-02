/* Build 97: keep iOS left-edge right-swipes inside FPChat.
   Open chat -> chat list. Settings -> chat list. Main screens -> navigation/settings drawer.
   Isolated from room, WebSocket, push and update logic.
   Build 122: voice waveform canvases own their horizontal gestures.
   Build 132: modern settings own their one-level edge-back navigation.
   Build 133: centralize modern settings edge-back in this touch layer to avoid iOS PointerEvent races.
   Build 134: fullscreen media viewer owns all swipe directions while it is open.
   Build 135: global navigation consults the centralized gesture/layer arbiter. */
(() => {
  const EDGE_PX = 32;
  const DIRECTION_LOCK_PX = 10;
  const CHAT_BACK_THRESHOLD_PX = 80;
  const DRAWER_THRESHOLD_PX = 70;
  const SETTINGS_BACK_THRESHOLD_PX = 70;
  const MEDIA_BACK_THRESHOLD_PX = 70;
  let swipe = null;

  const isMobile = () => window.matchMedia("(max-width: 900px)").matches;
  const chatIsOpen = () => Boolean(document.querySelector(".chat-view") && document.getElementById("messages")||document.querySelector(".fp-g230-shell[data-group-chat230]"));
  const modernSettingsRoot = () => document.querySelector('.fp-settings131');
  const sectionBackRoot209=()=>{
    try{return ['contacts','create','join','restore'].includes(state.view)&&!state.roomId?document.getElementById('contentPane')?.firstElementChild:null;}catch{return null;}
  };
  const pageBackRoot209=()=>modernSettingsRoot()||sectionBackRoot209();
  const mediaViewerIsOpen = () => {
    try {
      if (window.FPLayer173?.topLayer) return window.FPLayer173.topLayer() === 'viewer';
    } catch {}
    return Boolean(document.querySelector('#mediaViewerRoot .media-viewer-overlay'));
  };
  const gestureManager = () => window.FPGesture135 || null;
  const settingsIsOpen = () => {
    if (modernSettingsRoot()) return true;
    try {
      if (typeof state !== "undefined" && state?.view === "settings") return true;
    } catch {}
    return Boolean(document.getElementById("nick") && document.getElementById("theme") && document.getElementById("settingsVersion"));
  };
  const drawerIsOpen = () => Boolean(document.getElementById("sidebar")?.classList.contains("open"));
  const editableTarget = (target) => Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"]'));
  const blockedTarget = (target) => Boolean(target?.closest?.(
    '.message-context-root, .message-context-root *, .composer, .composer *, .chat-header, .chat-header *, #backMob, #reloadBtn, #menuBtn, textarea, button, input, select, [contenteditable="true"], .fp-voice-waveform, .fp-voice-preview-waveform, .fp-voice-live-waveform',
  ));
  const resetLegacyDrawerSwipe = () => {
    try {
      if (typeof edgeSwipe !== "undefined" && edgeSwipe) edgeSwipe.tracking = false;
    } catch {}
  };
  const deferLegacyDrawerReset = () => {
    try { queueMicrotask(resetLegacyDrawerSwipe); }
    catch { setTimeout(resetLegacyDrawerSwipe, 0); }
  };
  const resetModernSettingsVisual = (animate = true) => {
    const root = pageBackRoot209();
    if (!root) return;
    if (animate) root.classList.add('fp-settings131-anim');
    root.style.transform = '';
    root.style.opacity = '';
    if (animate) setTimeout(() => root.classList.remove('fp-settings131-anim'), 180);
  };
  const moveModernSettingsVisual = (dx) => {
    const root = pageBackRoot209();
    if (!root) return;
    root.classList.remove('fp-settings131-anim');
    const width = Math.max(1, root.clientWidth);
    const x = Math.min(Math.max(0, dx), width * .88);
    root.style.transform = `translate3d(${x}px,0,0)`;
    root.style.opacity = String(Math.max(.72, 1 - x / width * .22));
  };
  let committingSettingsRoot = null;
  const commitModernSettingsBack = () => {
    const root = modernSettingsRoot();
    if (!root) return false;
    if (committingSettingsRoot === root) return true;
    const back = root.querySelector('.fp-settings131-back');
    if (!back || back.disabled || !back.onclick || back.classList.contains('fp-storage167-disabled-back')) {
      resetModernSettingsVisual();return true;
    }
    committingSettingsRoot = root;
    const screenVersion209=root.dataset.screen209;
    root.classList.add('fp-settings131-anim');
    root.style.transform = 'translate3d(105%,0,0)';
    root.style.opacity = '.7';
    setTimeout(() => {
      if (committingSettingsRoot === root) committingSettingsRoot = null;
      if (root.isConnected && modernSettingsRoot() === root && back.isConnected) {
        // A reused account root may already contain a different nested
        // screen after a button or system Back during the swipe animation.
        if(!back.disabled&&root.dataset.screen209===screenVersion209)back.click();
        if(root.isConnected&&modernSettingsRoot()===root)resetModernSettingsVisual(false);
      }
    }, 135);
    return true;
  };

  let sectionCommit209=null;
  function commitSectionBack209(){
    const root=sectionBackRoot209();if(!root)return false;
    if(sectionCommit209===root)return true;
    const currentView=state.view,back=root.querySelector('#backBtn');
    if(back?.disabled){resetModernSettingsVisual();return true;}
    sectionCommit209=root;
    root.classList.add('fp-settings131-anim');
    root.style.transform='translate3d(105%,0,0)';root.style.opacity='.7';
    setTimeout(()=>{
      if(sectionCommit209===root)sectionCommit209=null;
      if(!root.isConnected||sectionBackRoot209()!==root||state.view!==currentView)return;
      if(back?.isConnected)back.click();else setView('chats');
      if(root.isConnected&&sectionBackRoot209()===root)resetModernSettingsVisual(false);
    },135);
    return true;
  }
  window.fpCommitSectionBack209=commitSectionBack209;

  // Build 183: room-back animation reuses the existing chat-list/content panes.
  // This is visual state only; room/session state is not changed here.
  const chatBackElements = () => ({
    app: document.getElementById('appRoot'),
    list: document.getElementById('chatListPane'),
    content: document.getElementById('contentPane'),
  });

  let chatBackVisualToken = 0;
  let chatBackCommitInFlight = false;

  const clearChatBackVisual = () => {
    const { app, list, content } = chatBackElements();
    app?.classList.remove('fp-chat-back-preview', 'fp-chat-back-anim');
    if (content) {
      content.style.transform = '';
      content.style.willChange = '';
    }
    if (list) {
      list.style.transform = '';
      list.style.willChange = '';
    }
  };

  const prepareChatBackVisual = () => {
    if (!isMobile() || !chatIsOpen()) return false;
    const { app, list, content } = chatBackElements();
    if (!app || !list || !content) return false;
    app.classList.add('fp-chat-back-preview');
    app.classList.remove('fp-chat-back-anim');
    content.style.willChange = 'transform';
    list.style.willChange = 'transform';
    return true;
  };

  const moveChatBackVisual = (dx) => {
    if (chatBackCommitInFlight) return false;
    chatBackVisualToken += 1;
    if (!prepareChatBackVisual()) return false;
    const { list, content } = chatBackElements();
    const width = Math.max(1, content?.clientWidth || window.innerWidth || 1);
    const x = Math.min(Math.max(0, Number(dx) || 0), width * .96);
    const progress = Math.max(0, Math.min(1, x / width));
    content.style.transform = `translate3d(${x}px,0,0)`;
    list.style.transform = `translate3d(${-24 * (1 - progress)}px,0,0)`;
    return true;
  };

  const resetChatBackVisual = (animate = true) => {
    if (chatBackCommitInFlight) return true;
    const { app, list, content } = chatBackElements();
    if (!app?.classList.contains('fp-chat-back-preview')) {
      clearChatBackVisual();
      return false;
    }
    const token = ++chatBackVisualToken;
    if (animate) app.classList.add('fp-chat-back-anim');
    else app.classList.remove('fp-chat-back-anim');
    if (content) content.style.transform = 'translate3d(0,0,0)';
    if (list) list.style.transform = 'translate3d(-24px,0,0)';

    const finish = () => {
      if (token !== chatBackVisualToken) return;
      clearChatBackVisual();
    };
    if (!animate || !content) {
      finish();
      return true;
    }
    content.addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, 240);
    return true;
  };

  const runExistingChatListExit = () => {
    try {
      if (typeof window.showChatsList === 'function') window.showChatsList();
      else if (typeof showChatsList === 'function') showChatsList();
    } catch {}
  };

  const commitChatBackVisual = () => {
    if (!isMobile() || !chatIsOpen()) return false;
    if (chatBackCommitInFlight) return true;
    if (!prepareChatBackVisual()) return false;
    const { app, list, content } = chatBackElements();
    if (!app || !content) return false;

    const sourceRoot=content.firstElementChild,sourceGeneration=window.navigationGeneration230?.();chatBackCommitInFlight = true;
    const token = ++chatBackVisualToken;
    app.classList.add('fp-chat-back-anim');
    content.style.transform = 'translate3d(105%,0,0)';
    if (list) list.style.transform = 'translate3d(0,0,0)';

    let finished = false;
    const finish = () => {
      if (finished || token !== chatBackVisualToken) return;
      finished = true;
      chatBackCommitInFlight = false;
      clearChatBackVisual();
      if(sourceGeneration===window.navigationGeneration230?.()&&content.firstElementChild===sourceRoot&&window.FPLayer173?.topLayer()!=='modal'&&window.FPLayer173?.topLayer()!=='viewer'&&window.FPLayer173?.topLayer()!=='context')runExistingChatListExit();
    };
    content.addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, 260);
    return true;
  };

  // Existing swipe executor exposed for the room Back button/system Back.
  // It is not a new owner: FPGesture135/FPLayer173 still arbitrate gestures.
  window.fpCommitChatBackTransition = commitChatBackVisual;

  // Settings now use the same mobile gesture model as chats, so the explicit
  // Back button is no longer needed. Keep desktop navigation via the sidebar.
  try {
    const baseRenderSettings = renderSettings;
    renderSettings = function renderSettingsWithoutBackButton(...args) {
      const result = baseRenderSettings.apply(this, args);
      document.getElementById("backBtn")?.remove();
      return result;
    };
    document.getElementById("backBtn")?.remove();
  } catch {}

  // app.js owns and rearms the same-document history guard.
  // Never mark a popped base entry as the guard here.
  // Build 192: the existing navigation owner resolves the top UI surface.
  // No additional touch recognizer, history stack, or scroll writer.
  // Closing delegates to the actual feature owner / existing cancel button.
  const visible192 = node => Boolean(node?.isConnected && !node.hidden && node.getClientRects().length && getComputedStyle(node).visibility!=='hidden');
  const lastVisible192 = selector => [...document.querySelectorAll(selector)].filter(visible192).at(-1)||null;
  const click192 = (root,selector) => {
    const button=root?.querySelector(selector);
    if(!button||button.disabled)return false;
    button.click();return true;
  };
  const route192 = (id,layer,root,close,visual=root,hit=root) => root?{id,layer,root,close,visual,hit}:null;
  function resolve192(){
    const top=window.FPLayer173?.topLayer?.();
    if(mediaViewerIsOpen())return null; // preserve existing photo/video gestures
    // Native showModal surfaces sit above CSS overlays regardless of z-index.
    // Only the last open dialog owns Back; never close a buried dialog by type.
    const dialog=lastVisible192('dialog[open]');
    if(dialog){
      if(dialog.matches('.profile-dialog206'))return route192('profile-action','modal',dialog,()=>dialog.close());
      if(dialog.matches('.fp-checklist-dialog189'))return route192('checklist','modal',dialog,()=>window.FPChecklist189?.backDialog(dialog),dialog.querySelector('.fp-checklist-panel189')||dialog);
      if(dialog.matches('.fp-loc-dialog194'))return route192('location','modal',dialog,()=>window.FPLocation194?.backDialog(dialog),dialog.querySelector('.fp-loc-panel194')||dialog);
      return route192('native-dialog','modal',dialog,()=>{const cancel=new Event('cancel',{cancelable:true});if(dialog.dispatchEvent(cancel)&&dialog.open)dialog.close();});
    }
    // These are the existing modal roots, including unsupported surfaces:
    // if an unrelated modal is on top, never close a lower registered one.
    const modalSelector='.fp-g230-modal,.fp221-modal,.fp-read216-overlay,.fp-forward214-overlay,.fp-scheduled193-overlay,.message-selection-delete-overlay,.fp-profile144-overlay,.fp-reaction-details188-overlay,.media-preview-overlay,.message-delete-overlay,.message-pin-overlay,.fp-pins114-screen,.fp-pins114-action-overlay,.fp-pins114-delete-overlay,.fp-room-media191,.fp-system145-overlay,.destructive-modal-overlay,[aria-modal="true"]';
    const nodes=[...document.querySelectorAll(modalSelector)].filter(visible192);
    const roots=nodes.filter(n=>!nodes.some(parent=>parent!==n&&parent.contains(n)));
    const ranked=roots.map((root,index)=>({root,index,z:Number(getComputedStyle(root).zIndex)||0})).sort((x,y)=>x.z-y.z||x.index-y.index);
    const root=ranked.at(-1)?.root;
    if(root){
      if(root.matches('.fp-g230-modal'))return route192('group-sheet','modal',root,()=>window.FPGroups230?.backModal(),root.querySelector('.fp-g230-sheet')||root);
      if(root.matches('.fp221-modal'))return route192('expressions-modal','modal',root,()=>window.FPExpressions221?.closeModal(),root.querySelector('.fp221-dialog')||root);
      if(root.matches('.fp-read216-overlay'))return route192('read216','modal',root,()=>window.FPRead216?.back(),root.querySelector('.fp-read216-sheet')||root);
      if(root.matches('.fp-forward214-overlay'))return route192('forward214','modal',root,()=>window.FPForward214?.back(),root.querySelector('.fp-fwd214-panel')||root);
      if(root.matches('.fp-profile144-overlay'))return route192('profile','modal',root,()=>window.FPUsernameSearch143?.closeProfile(),root.querySelector('.fp-profile144-sheet')||root);
      if(root.matches('.fp-reaction-details188-overlay'))return route192('reaction-details','modal',root,()=>window.FPReactionDetails188?.close('back'),root.querySelector('.fp-reaction-details188-sheet')||root);
      if(root.matches('.media-preview-overlay'))return route192('media-preview','modal',root,()=>click192(root,'.fp-media212-minimize'),root.querySelector('.media-preview-sheet')||root);
      if(root.matches('.message-selection-delete-overlay'))return route192('selection-delete','modal',root,()=>click192(root,'[data-selection-delete-cancel]'),root.querySelector('.message-delete-dialog')||root);
      if(root.matches('.message-delete-overlay'))return route192('delete','modal',root,()=>click192(root,'[data-delete-cancel]'),root.querySelector('.message-delete-dialog')||root);
      if(root.matches('.message-pin-overlay'))return route192('pin-choice','modal',root,()=>click192(root,'[data-pin-cancel]'),root.querySelector('.message-pin-dialog')||root);
      if(root.matches('.fp-pins114-screen,.fp-pins114-action-overlay,.fp-pins114-delete-overlay'))return route192('room-pins','modal',root,()=>window.FPPinsScreen115?.back(root));
      if(root.matches('.fp-system145-overlay'))return route192('system-chat','modal',root,()=>window.FPSystem144?.close());
      if(root.matches('.fp-room-media191'))return route192('room-media','modal',root,()=>window.FPRoomMedia191?.close());
      if(root.matches('.fp-scheduled193-overlay'))return route192('scheduled','modal',root,()=>window.FPScheduled193?.close(),root.querySelector('.fp-scheduled193-panel')||root);
      return null; // existing system-chat and other unrelated modal behavior stays unchanged
    }
    const groupPage=lastVisible192('.fp-g230-shell:not([data-group-chat230])');if(groupPage&&top==='modal')return route192('group-page','modal',groupPage,()=>window.FPGroups230?.back());
    if(top==='modal'||top==='viewer')return null;
    const context=lastVisible192('.message-context-root');
    if(context){
      const panel=context.querySelector('.fp-reaction-picker188:not([hidden])');
      if(visible192(panel))return route192('reaction-picker','context',panel,()=>window.FPReactionPicker188?.closePanel(panel),panel,context);
      return route192('message-context','context',context,()=>window.FPMessageContext216?.back()||click192(context,'.message-context-backdrop'));
    }
    const selection=lastVisible192('.chat-view.fp-selection-mode,.fp-g230-shell.fp-selection-mode');
    if(selection&&document.body.classList.contains('fp-message-selection-open'))return route192('selection','selection',selection,()=>click192(selection,'.message-selection-close'),selection.querySelector('.message-selection-topbar'),selection);
    return null;
  }
  let animation192=null;
  const sameRoute192=(x,y)=>Boolean(x&&y&&x.id===y.id&&x.root===y.root);
  const animated192=route=>!['room-media','room-pins'].includes(route.id)&&route.visual;
  function restore192(anim=animation192){
    if(!anim)return;
    clearTimeout(anim.timer);
    for(const [key,value] of Object.entries(anim.old))anim.node.style[key]=value;
    if(animation192===anim)animation192=null;
  }
  function move192(route,dx){
    const node=animated192(route);
    if(!node?.isConnected)return;
    let anim=animation192;
    if(!anim||anim.node!==node){
      restore192();
      anim=animation192={node,route,old:{translate:node.style.translate,transition:node.style.transition,willChange:node.style.willChange},timer:0,committing:false};
    }
    node.style.transition='none';node.style.willChange='translate';
    node.style.translate=Math.min(Math.max(0,dx),Math.max(1,innerWidth)*.95)+'px 0';
  }
  function finish192(route,commit,animate=true){
    let anim=animation192;
    if(!sameRoute192(route,resolve192())){restore192();return false;}
    if(!animate||!animated192(route)||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
      restore192();if(commit)route.close();return true;
    }
    if(!anim&&commit){move192(route,0);anim=animation192;}
    if(!anim)return true;
    anim.committing=commit;
    anim.node.style.transition='translate 150ms ease-out';
    anim.node.style.translate=commit?Math.max(innerWidth,anim.node.clientWidth)+'px 0':'0px 0';
    clearTimeout(anim.timer);
    anim.timer=setTimeout(()=>{
      const stillTop=sameRoute192(route,resolve192());
      restore192(anim);
      if(commit&&stillTop)route.close();
    },170);
    return true;
  }
  let consumedBackAt230=0;
  // Only a browser-originated touch can also trigger native history
  // traversal. A synthetic swipe must not swallow the next real Back.
  const markGestureBack230=event=>{if(event.isTrusted)consumedBackAt230=Date.now();};
  const resetGestureBack230=()=>{consumedBackAt230=0;};
  document.addEventListener('pointerdown',resetGestureBack230,true);
  document.addEventListener('keydown',resetGestureBack230,true);
  window.FPBack192=Object.freeze({
    consumeNativeBack(){if(consumedBackAt230&&Date.now()-consumedBackAt230<350){consumedBackAt230=0;return true;}return false;},
    current:()=>resolve192()?.id||null,
    canNavigate(target,layer){
      const route=swipe?.route;
      return Boolean(route&&route.layer===layer&&route.root.isConnected&&route.hit.contains(target));
    },
    reservedTouch(event){return event?.pointerType!=='mouse'&&Boolean(swipe?.route||animation192?.committing);},
    back(){
      if(window.FPMediaGallery217?.back())return true;
      if(animation192?.committing)return true;
      const route=resolve192();if(!route)return !!window.FPChatPresentation230?.dismissMentions();
      restore192();swipe=null;route.close();return true;
    }
  });

  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented||event.isComposing)return;
    if(event.repeat){event.preventDefault();event.stopImmediatePropagation();return;}
    const top=window.FPLayer173?.topLayer?.();
    if(window.FPBack192.back()){event.preventDefault();event.stopImmediatePropagation();return;}
    if(['modal','viewer','context','selection'].includes(top))return;
    if(window.FPMessageActions206?.backEdit?.()||window.FPGroups230?.backEdit?.()||handleAndroidBackNavigation({exit:false})){
      event.preventDefault();event.stopImmediatePropagation();
    }
  },true);

  // Main-list pull-to-refresh lives in this existing navigation owner.
  // It competes through FPGesture135, never through a second gesture manager.
  const REFRESH_THRESHOLD_207=84;
  let pull207=null,pullBusy207=false,pullFeedbackTimer207=null;
  const safePull207=()=>typeof isMainListRefreshSafe207==='function'&&isMainListRefreshSafe207();
  const list207=()=>document.getElementById('chatListPane');
  const top207=()=>{const list=document.getElementById('chatRows');return !!list&&list.scrollTop<=1&&(list207()?.scrollTop||0)<=1;};
  function indicator207(phase,distance=0){
    const root=list207();if(!root)return;
    let indicator=root.querySelector('#fpPull207');
    if(!indicator){
      if(phase==='hidden')return;
      indicator=document.createElement('div');indicator.id='fpPull207';indicator.className='fp-pull207-indicator';
      indicator.setAttribute('role','status');indicator.setAttribute('aria-live','polite');
      const icon=document.createElement('span');icon.className='fp-pull207-icon';icon.setAttribute('aria-hidden','true');
      const label=document.createElement('span');label.className='fp-pull207-label';indicator.append(icon,label);root.append(indicator);
    }
    if(phase==='hidden'){indicator.hidden=true;return;}
    const feedback=['error','partial','offline'].includes(phase);
    indicator.hidden=false;indicator.dataset.phase=phase;
    indicator.style.setProperty('--fp-pull207-top',String((root.querySelector('.chat-list-top')?.offsetHeight||56)+6)+'px');
    indicator.style.setProperty('--fp-pull207-y',phase==='loading'||feedback?'0px':Math.min(18,Math.max(-8,distance*.22-8))+'px');
    indicator.style.setProperty('--fp-pull207-opacity',phase==='loading'||feedback?'1':String(Math.min(1,Math.max(.25,distance/32))));
    indicator.querySelector('.fp-pull207-icon').textContent=phase==='loading'?'↻':feedback?'!':'↓';
    const text=phase==='loading'?'Обновление…':phase==='partial'?'Не все данные обновились':phase==='offline'?'Нет подключения':phase==='error'?'Не удалось обновить':phase==='ready'?'Отпустите для обновления':'Потяните для обновления';
    const label=indicator.querySelector('.fp-pull207-label');if(label.textContent!==text)label.textContent=text;
  }
  function cancelPull207(){
    pull207=null;
    if(!pullBusy207){clearTimeout(pullFeedbackTimer207);pullFeedbackTimer207=null;indicator207('hidden');}
  }
  function beginPull207(event){
    const target=event.target,root=list207();
    if(pullBusy207||!safePull207()||!top207()||!root?.contains(target)||!gestureManager())return;
    if(target.closest?.('input,textarea,select,[contenteditable=true],.chat-list-top,#fpBottomNav201')||
      target.closest?.('button,a,[role=button]')&&!target.closest('.chat-row'))return;
    const t=event.touches[0];if(t.clientX<=EDGE_PX||t.clientX>=innerWidth-EDGE_PX)return;pull207={x:t.clientX,y:t.clientY,dx:0,dy:0,owned:false};
  }
  function movePull207(event){
    const p=pull207;if(!p)return false;
    const manager=gestureManager();
    if(event.touches?.length!==1||!safePull207()||!top207()||!manager?.canNavigate('refresh207',event.target,event)){
      cancelPull207();return false;
    }
    const touch=event.touches[0],dx=touch.clientX-p.x,dy=touch.clientY-p.y;
    p.dy=dy;p.dx=dx;
    if(!p.owned){
      if(Math.hypot(dx,dy)<DIRECTION_LOCK_PX)return false;
      if(dy<=0||Math.abs(dx)>=Math.abs(dy)){cancelPull207();return false;}
      if(!manager.claimAction('navigate:refresh207',event)){cancelPull207();return false;}
      p.owned=true;swipe=null;resetLegacyDrawerSwipe();
    }
    if(event.cancelable)event.preventDefault();
    event.stopImmediatePropagation();
    indicator207(dy>=REFRESH_THRESHOLD_207?'ready':'pull',Math.max(0,dy));
    return true;
  }
  function endPull207(event){
    const p=pull207;pull207=null;
    if(!p?.owned){if(!pullBusy207)indicator207('hidden');return false;}
    if(event.cancelable)event.preventDefault();
    event.stopImmediatePropagation();
    if(p.dy<REFRESH_THRESHOLD_207||Math.abs(p.dx)>=p.dy||!safePull207()||!top207()||!gestureManager()?.canNavigate('refresh207',event.target,event)){
      indicator207('hidden');return true;
    }
    if(pullBusy207)return true;
    clearTimeout(pullFeedbackTimer207);pullFeedbackTimer207=null;
    pullBusy207=true;indicator207('loading');
    Promise.resolve().then(()=>refreshMainList207()).then(outcome=>{
      const status=outcome?.status||(outcome===true?'success':'error');
      if(['error','partial','offline'].includes(status)&&safePull207()){
        indicator207(status);pullFeedbackTimer207=setTimeout(()=>{pullFeedbackTimer207=null;indicator207('hidden');},1800);
      }else indicator207('hidden');
    }).catch(()=>indicator207('hidden')).finally(()=>{pullBusy207=false;});
    return true;
  }

  document.addEventListener("touchstart", (event) => {
    if(swipe?.route)restore192();
    if(swipe?.mode==='chat')resetChatBackVisual();
    if(swipe?.modernSettings)resetModernSettingsVisual();
    swipe = null;cancelPull207();
    if (!isMobile() || event.touches?.length !== 1) return;
    beginPull207(event);
    // Left swipe inside an open drawer closes it. The shell boundary guards
    // native Back/Forward on both edges, without converting right-edge swipes
    // into application Back or interfering with message reply gestures.
    if(drawerIsOpen()){
      if(event.target.closest?.('#sidebar,#sidebarOverlay')&&!editableTarget(event.target)&&
        gestureManager()?.canNavigate('drawer-close',event.target,event)){
        const t=event.touches[0];swipe={mode:'drawer-close',startX:t.clientX,startY:t.clientY,dx:0,dy:0,axis:'pending',owned:false,canceled:false};
      }
      return;
    }

    // Build 134 fallback. Build 135 normally rejects this through the manager,
    // but keep the proven viewer guard if the manager has not loaded yet.
    if (mediaViewerIsOpen()) {
      const touch = event.touches[0];
      resetLegacyDrawerSwipe();
      deferLegacyDrawerReset();
      if (touch.clientX <= EDGE_PX && event.cancelable) event.preventDefault();
      return;
    }

    // Non-edge touch (including normal history scrolling) must not scan UI roots.
    if(event.touches[0].clientX>EDGE_PX)return;
    const route=resolve192();
    if(route){
      const touch=event.touches[0],manager=gestureManager();
      if(touch.clientX>EDGE_PX||!route.hit.contains(event.target))return;
      if(animation192?.committing){if(event.cancelable)event.preventDefault();return;}
      restore192();
      swipe={mode:'overlay-back',route,overlayRoot:route.root,startX:touch.clientX,startY:touch.clientY,dx:0,dy:0,axis:'pending',owned:false,canceled:false};
      if(manager&&!manager.canNavigate('overlay-back',event.target,event)){swipe=null;return;}
      resetLegacyDrawerSwipe();
      // Reserve before WebKit can initiate native history navigation.
      if(event.cancelable)event.preventDefault();
      return;
    }
    if (drawerIsOpen()) return;

    const modernSettings = pageBackRoot209();
    if (modernSettings) {
      // The settings page is mostly made of <button> rows. Do not apply the
      // generic button block here or the edge gesture will almost never start.
      if (editableTarget(event.target)) return;
    } else if (blockedTarget(event.target)) {
      return;
    }

    const touch = event.touches[0];
    const mode = chatIsOpen() ? "chat" : settingsIsOpen() ? "settings" : sectionBackRoot209() ? "section-back" : "drawer";
    const manager = gestureManager();
    if (manager && !manager.canNavigate(mode, event.target, event)) {
      resetLegacyDrawerSwipe();
      return;
    }

    // Main/settings navigation gestures are deliberately edge-only. Chat back
    // remains edge-only as well; left-swipe reply stays owned by the message.
    if ((mode === "drawer" || mode === "settings" || mode === "section-back" || mode === "chat") && touch.clientX > EDGE_PX) return;

    swipe = {
      mode,
      modernSettings: (mode === 'settings'||mode === 'section-back') && Boolean(modernSettings),
      pageRoot209:modernSettings,
      startX: touch.clientX,
      startY: touch.clientY,
      dx: 0,
      dy: 0,
      axis: "pending",
      owned: false,
      canceled: false,
    };

    if (swipe.modernSettings) resetLegacyDrawerSwipe();

    // Safari decides whether to perform native Back at touchstart. Cancel the
    // left edge immediately, before WebKit can navigate/reveal the boot page.
    if (touch.clientX <= EDGE_PX && event.cancelable) event.preventDefault();

    // The legacy drawer also listens for the left edge. Modern settings own
    // this gesture completely, so do not let a later listener arm the drawer.
    if (swipe.modernSettings) event.stopImmediatePropagation();
  }, { capture: true, passive: false });

  document.addEventListener("touchmove", (event) => {
    if(movePull207(event))return;
    if (mediaViewerIsOpen()) {
      if(swipe?.route)restore192();
      if (swipe?.mode === 'chat') resetChatBackVisual();
      swipe = null;
      resetLegacyDrawerSwipe();
      return;
    }
    if (!swipe || swipe.canceled || event.touches?.length !== 1) return;
    if(swipe.route&&!sameRoute192(swipe.route,resolve192())){restore192();swipe=null;return;}
    if(swipe.pageRoot209&&pageBackRoot209()!==swipe.pageRoot209){swipe=null;resetLegacyDrawerSwipe();return;}

    const manager = gestureManager();
    if (manager && !manager.canNavigate(swipe.mode, event.target, event)) {
      if (swipe.modernSettings) resetModernSettingsVisual();
      if (swipe.mode === 'chat') resetChatBackVisual();
      if(swipe.route)restore192();
      swipe = null;
      resetLegacyDrawerSwipe();
      return;
    }

    const touch = event.touches[0];
    swipe.dx = (touch.clientX - swipe.startX)*(swipe.mode==='drawer-close'?-1:1);
    swipe.dy = touch.clientY - swipe.startY;

    if (swipe.axis === "pending") {
      if (Math.hypot(swipe.dx, swipe.dy) < DIRECTION_LOCK_PX) return;
      if (Math.abs(swipe.dy) >= Math.abs(swipe.dx)) {
        swipe.axis = "vertical";
        swipe.canceled = true;
        if (swipe.modernSettings) resetModernSettingsVisual();
        return;
      }
      if (swipe.dx <= 0) {
        // Preserve the existing left-swipe-to-reply gesture in an open chat.
        swipe.axis = "other";
        swipe.canceled = true;
        if (swipe.modernSettings) resetModernSettingsVisual();
        return;
      }
      swipe.axis = "horizontal";
    }

    if (swipe.axis !== "horizontal" || swipe.dx <= 0) return;
    // Build 175: cancel competing pending actions before capture stops the row
    // from receiving its own touchmove/touchend cleanup. Thresholds stay here.
    if (manager?.claimAction && !manager.claimAction(`navigate:${swipe.mode}`, event)) {
      if (swipe.modernSettings) resetModernSettingsVisual();
      if(swipe.route)restore192();
      swipe = null;
      return;
    }
    swipe.owned = true;
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
    resetLegacyDrawerSwipe();

    if (swipe.modernSettings) moveModernSettingsVisual(swipe.dx);
    if (swipe.mode === 'chat') moveChatBackVisual(swipe.dx);
    if(swipe.route)move192(swipe.route,swipe.dx);
  }, { capture: true, passive: false });

  document.addEventListener("touchend", (event) => {
    if(endPull207(event))return;
    if (mediaViewerIsOpen()) {
      if(swipe?.route)restore192();
      if (swipe?.mode === 'chat') resetChatBackVisual();
      swipe = null;
      resetLegacyDrawerSwipe();
      return;
    }
    if (!swipe) return;
    const current = swipe;
    const manager = gestureManager();
    const allowed=(!current.pageRoot209||pageBackRoot209()===current.pageRoot209)&&(!manager||manager.canNavigate(current.mode,event.target,event));
    swipe = null;
    if (!allowed) {
      if(current.route)restore192();
      if (current.modernSettings) resetModernSettingsVisual();
      if (current.mode === 'chat') resetChatBackVisual();
      resetLegacyDrawerSwipe();
      return;
    }

    if (!current.owned) {
      if(current.route)restore192();
      if (current.modernSettings) {
        resetLegacyDrawerSwipe();
        resetModernSettingsVisual();
      }
      if (current.mode === 'chat') resetChatBackVisual();
      return;
    }

    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
    resetLegacyDrawerSwipe();

    const threshold = current.overlayRoot ? MEDIA_BACK_THRESHOLD_PX : current.mode === "chat"
      ? CHAT_BACK_THRESHOLD_PX
      : current.mode === "settings"
        ? SETTINGS_BACK_THRESHOLD_PX
        : DRAWER_THRESHOLD_PX;
    if(current.route){const commit=!current.canceled&&current.dx>=threshold;if(commit)markGestureBack230(event);finish192(current.route,commit);return;}
    if (current.canceled || current.dx < threshold) {
      if (current.modernSettings) resetModernSettingsVisual();
      if (current.mode === 'chat') resetChatBackVisual();
      return;
    }

    if(current.mode==='drawer-close'){
      if(drawerIsOpen())window.closeMobileMenu?.();
      return;
    }
    if (current.mode === "chat") {
      if (!chatIsOpen()) return;
      markGestureBack230(event);
      document.activeElement?.blur?.();
      if(window.FPGroups230?.backExpressions()){resetChatBackVisual(false);return;}if (!commitChatBackVisual()) runExistingChatListExit();
      return;
    }

    if(current.mode==="section-back"){markGestureBack230(event);document.activeElement?.blur?.();commitSectionBack209();return;}

    if (current.mode === "settings") {
      if (!settingsIsOpen()) return;
      markGestureBack230(event);document.activeElement?.blur?.();

      // The visible Back button already knows the correct parent page.
      // Triggering it keeps one-level hierarchical navigation.
      if (current.modernSettings && commitModernSettingsBack()) return;

      try {
        if (typeof setView === "function") setView("chats");
        else if (typeof window.setView === "function") window.setView("chats");
      } catch {}
      return;
    }

    if (chatIsOpen() || settingsIsOpen() || drawerIsOpen()) return;
    if (typeof window.openMobileMenu === "function") window.openMobileMenu();
  }, { capture: true, passive: false });

  document.addEventListener("touchcancel", () => {
    cancelPull207();
    if(swipe?.route)finish192(swipe.route,false);
    if (swipe?.modernSettings) resetModernSettingsVisual();
    if (swipe?.mode === 'chat') resetChatBackVisual();
    swipe = null;
    resetLegacyDrawerSwipe();
  }, { capture: true, passive: true });
  window.addEventListener("pagehide",cancelPull207);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)cancelPull207();});
})();
