/* Build 174: a bidirectional, bounded message window.
   MessageStore172 owns content, RoomContext170 owns cancellation, FPScroll173
   owns every scroll write. This module owns only the mounted history range. */
(() => {
  if(window.FPHistory174)return;
  const LIMIT=300, PAGE=100;
  let requests=0,evictions=0,jumps=0;
  const nodes=box=>Array.from(box?.querySelectorAll(':scope > .bubble-wrap.msg')||[]);
  const id=node=>Number(node?.dataset.messageId||0);
  const unread=box=>nodes(box).filter(n=>n.dataset.incoming==='1'&&n.dataset.read==='0').length;
  const valid=view=>isRoomViewCurrent170(view);
  const pending=roomId=>window.FPMessageStore172?.pending(roomId)||[];
  const numericMessageIds=messages=>(Array.isArray(messages)?messages:[]).map(message=>Number(message?.id)).filter(value=>Number.isSafeInteger(value)&&value>0);
  function mergeReactionSummaries188(){
    const byMessage=new Map();
    for(const list of arguments){
      for(const summary of Array.isArray(list)?list:[]){
        const messageId=Number(summary?.messageId);
        if(!Number.isSafeInteger(messageId)||messageId<=0)continue;
        const current=byMessage.get(messageId);
        const nextRevision=Math.max(0,Number(summary?.reactionRevision||0)||0);
        const currentRevision=Math.max(0,Number(current?.reactionRevision||0)||0);
        if(!current||nextRevision>=currentRevision)byMessage.set(messageId,summary);
      }
    }
    return [...byMessage.values()].sort((a,b)=>Number(a.messageId)-Number(b.messageId));
  }
  function filterReactionSummaries188(summaries,messages){
    const ids=new Set(numericMessageIds(messages));
    return (Array.isArray(summaries)?summaries:[]).filter(summary=>ids.has(Number(summary?.messageId)));
  }
  function ingestReactionPage188(view,data,messages=data?.messages){
    const manager=window.FPReactionManager188;
    if(!manager||!view?.roomId)return 0;
    const ids=numericMessageIds(messages);
    return manager.ingestHistoryPage?.(view.roomId,filterReactionSummaries188(data?.reactionSummaries, messages),{messageIds:ids})||0;
  }

  async function page(view,params={},signal=view.context?.signal){
    if(!valid(view))throw new DOMException('Stale room','AbortError');
    const deviceId=STORAGE.get(STORAGE.roomState(view.roomId))?.deviceId;
    const query=new URLSearchParams({deviceId:String(deviceId),limit:String(PAGE),reactions:'1',...params});
    requests++;
    const response=await fetch(`/api/rooms/${encodeURIComponent(view.roomId)}/messages?${query}`,{cache:'no-store',signal});
    if(!response.ok)throw Error(`History ${response.status}`);
    const data=await response.json();
    window.FPRuntime169?.loading?.step(window.FPRuntime169?.loading?.roomToken(view.context),'history-page');
    if(!valid(view))throw new DOMException('Stale room','AbortError');
    if(!Array.isArray(data.messages))throw Error('Invalid history page');
    return data;
  }
  async function around(view,anchor,signal){
    if(!anchor)return {...await page(view,{},signal),hasNewer:false};
    // Existing indexed before/after APIs also enforce room membership and deletes.
    const [older,newer]=await Promise.all([
      page(view,{before:String(anchor+1)},signal),page(view,{after:String(anchor)},signal)
    ]);
    const messages=[...new Map([...older.messages,...newer.messages].map(m=>[Number(m.id),m])).values()].sort((a,b)=>Number(a.id)-Number(b.id));
    const reactionSummaries=filterReactionSummaries188(
      mergeReactionSummaries188(older.reactionSummaries,newer.reactionSummaries),
      messages
    );
    return {...older,messages,reactionSummaries,hasNewer:Boolean(newer.hasMore)};
  }
  async function hydrate(view,data){
    const seed=Array.isArray(data.messages)?data.messages:[];
    data.latestMessage174=seed.at(-1)||null;
    const anchor=getInitialScrollTargetId(data);
    if(anchor&&!seed.some(m=>Number(m.id)===anchor)){
      const result=await around(view,anchor,view.context?.signal);
      if(!valid(view))return;
      if(data.notificationTarget193&&!result.messages.some(m=>Number(m.id)===anchor)){
        // A withdrawn/deleted notification must not strand the user in an empty window.
        data.viewState={atBottom:true,anchorMessageId:null,anchorOffsetPx:0};
      }else{
        Object.assign(data,{messages:result.messages,hasMore:result.hasMore,nextCursor:result.nextCursor,hasNewer:result.hasNewer});
      }
    }else if(seed.length>LIMIT){
      const index=anchor?seed.findIndex(m=>Number(m.id)===anchor):-1;
      const start=index<0?seed.length-LIMIT:Math.max(0,Math.min(index-PAGE,seed.length-LIMIT));
      data.messages=seed.slice(start,start+LIMIT);
      data.hasNewer=start+LIMIT<seed.length;
      data.hasMore=start>0||Boolean(data.hasMore);
      data.nextCursor=Number(data.messages[0]?.id)||null;
    }
    data.reactionSummaries=filterReactionSummaries188(data.reactionSummaries,data.messages);
  }
  function dispose(node){
    node.dataset.fpEvicted174='1';
    try{unreadVisibleObserver?.unobserve(node);}catch{}
    for(const image of node.querySelectorAll('img')){
      if(image.src.startsWith('blob:'))URL.revokeObjectURL(image.src);
    }
    node.remove();evictions++;
  }
  function syncRange(history,box){
    const mounted=nodes(box),numeric=mounted.map(id).filter(n=>Number.isSafeInteger(n)&&n>0);
    history.loadedMessageIds=new Set(numeric);
    history.oldestMessageId=numeric[0]||null;
    if(numeric.length){history.nextCursor=numeric[0];history.newerCursor=numeric.at(-1);}
    const local=pending(history.roomId),index=new Map(local.map((r,i)=>[r.clientMessageId,i]));
    const indices=mounted.map(n=>index.get(n.dataset.clientMessageId||n.dataset.messageId)).filter(i=>i!==undefined);
    history.localOlder174=indices.length?Math.min(...indices)>0:false;
    history.localNewer174=local.length>0&&(!indices.length||Math.max(...indices)<local.length-1);

    const reactions=window.FPReactionManager188;
    if(reactions){
      reactions.syncHistoryRange?.(history.roomId,numeric);
      if(Array.isArray(history.reactionSummaries188)){
        reactions.ingestHistoryPage?.(history.roomId,history.reactionSummaries188,{messageIds:numeric});
        history.reactionSummaries188=null;
      }
      if(history.pendingReactionUpdates188 instanceof Map&&history.pendingReactionUpdates188.size){
        const viewerParticipantId=state?.me?.id||null;
        for(const payload of history.pendingReactionUpdates188.values())reactions.ingestWs?.(payload,viewerParticipantId);
        history.pendingReactionUpdates188.clear();
      }
    }
  }
  function restoreAnchor(box,anchor){
    if(anchor)restoreMessagesViewState(box,anchor);
  }
  function trim(direction='newer'){
    const history=activeChatHistory,box=document.getElementById('messages');
    if(!history||!isCurrentMessagesBox(box)||scrollCoordinator.isOpening())return;
    const mounted=nodes(box);
    if(mounted.length<=LIMIT){syncRange(history,box);return;}
    scrollCoordinator.positionState?.beforeMutation(box);
    const anchor=getFirstVisibleMessageAnchor(box);
    const total=unread(box)+history.unloadedUnreadCount;
    const rect=box.getBoundingClientRect();
    let lastRemovedNumeric=0;
    // Pending sends remain in the canonical store and existing retry owner.
    // Their offscreen DOM is paged locally, just like server-backed history.
    while(mounted.length>LIMIT){
      const candidates=direction==='older'?[...mounted].reverse():mounted;
      let candidate=candidates[0];
      if(!candidate)break;
      const r=candidate.getBoundingClientRect();
      let side=direction;
      if(r.bottom>=rect.top&&r.top<=rect.bottom){candidate=candidates.at(-1);side=direction==='older'?'newer':'older';}
      const numeric=Number.isSafeInteger(id(candidate))&&id(candidate)>0;
      if(numeric)lastRemovedNumeric=Math.max(lastRemovedNumeric,id(candidate));
      dispose(candidate);
      mounted.splice(mounted.indexOf(candidate),1);
      if(numeric){if(side==='older')history.hasNewer=true;else history.hasMore=true;}
    }
    syncRange(history,box);
    if(!history.oldestMessageId&&lastRemovedNumeric)history.nextCursor=lastRemovedNumeric+1;
    history.unloadedUnreadCount=Math.max(0,total-unread(box));
    rebuildDateSeparators(box);syncUnreadDivider(box);restoreAnchor(box,anchor);
  }
  async function render(view,messages,deviceId,current){
    const scratch=document.createElement('div');
    try{
      await FPWork174.each(messages,async message=>{
        const record=window.FPMessageStore172?.get(view.roomId,message.id);
        if(record?.deleted)return;
        const text=await decryptMessage2011(view.roomId,message,view.key).catch(()=>'[cannot decrypt]');
        if(!current())return;
        if(window.FPMessageStore172?.get(view.roomId,message.id)?.deleted)return;
        const node=appendMessage(scratch,{...message,status:getEffectiveMessageStatus(view.roomId,message)},text,message.sender_device_id===deviceId,false);
        if(node)window.FPMessageStore172?.rememberPlaintext(view.roomId,message,view.key,text);
        if(node)node.dataset.fpStoreVersion174=String(window.FPMessageStore172?.get(view.roomId,message.id)?.version||0);
      },{current});
      if(!current())throw new DOMException('Stale history window','AbortError');
      return scratch;
    }catch(error){nodes(scratch).forEach(dispose);throw error;}
  }
  function reconcileBeforeMount(view,scratch,deviceId){
    // An earlier node can become stale while later nodes decrypt. Reconcile
    // the entire prepared window synchronously at the actual mount boundary.
    for(const node of nodes(scratch)){
      const record=window.FPMessageStore172?.get(view.roomId,node.dataset.messageId);
      if(!record)continue;
      if(record.deleted){dispose(node);continue;}
      if(String(record.version)===node.dataset.fpStoreVersion174)continue;
      const holder=document.createElement('div');
      const message={...record.raw,id:record.id||record.clientMessageId,status:record.status,edited_at:record.editedAt,reply_to_message_id:record.replyToMessageId};
      const replacement=appendMessage(holder,message,record.text,message.sender_device_id===deviceId,false);
      if(replacement)node.replaceWith(replacement);
      dispose(node);
    }
  }
  function transaction(history,view,current=()=>valid(view)&&activeChatHistory===history){
    history.request174?.abort();
    const controller=new AbortController();
    history.request174=controller;
    history.loading=true;
    const cancel=()=>controller.abort();
    view.context?.signal.addEventListener('abort',cancel,{once:true});
    return {
      signal:controller.signal,
      current:()=>current()&&history.request174===controller&&!controller.signal.aborted,
      finish(){view.context?.signal.removeEventListener('abort',cancel);if(history.request174===controller){history.loading=false;history.request174=null;}}
    };
  }
  function finishMount(history,box,total){
    syncRange(history,box);
    history.unloadedUnreadCount=Math.max(0,total-unread(box));
    rebuildDateSeparators(box);refreshReplyBlocks(box);syncUnreadDivider(box);
    resumeUnreadObservation(box);
    const received=nodes(box).filter(n=>n.dataset.incoming==='1'&&n.dataset.status==='sent').map(id).filter(Boolean);
    if(received.length)markMessagesReceived(history.roomId,history.deviceId,received);
    updateUnreadIndicators();
  }
  async function load(direction){
    const history=activeChatHistory,box=document.getElementById('messages');
    if(!history||!isCurrentMessagesBox(box)||history.loading||scrollCoordinator.isOpening())return false;
    const local=pending(history.roomId);
    const index=new Map(local.map((r,i)=>[r.clientMessageId,i]));
    const mountedLocal=nodes(box).map(n=>index.get(n.dataset.clientMessageId||n.dataset.messageId)).filter(i=>i!==undefined);
    const first=mountedLocal.length?Math.min(...mountedLocal):local.length;
    const last=mountedLocal.length?Math.max(...mountedLocal):-1;
    if(direction==='older'&&mountedLocal.length&&first>0)return loadPending(history,box,local.slice(Math.max(0,first-PAGE),first),direction);
    if(direction==='newer'&&!history.hasNewer&&last<local.length-1)return loadPending(history,box,local.slice(last+1,last+1+PAGE),direction);
    if(direction==='older'?!history.hasMore:!history.hasNewer)return false;
    const cursor=direction==='older'?history.nextCursor:history.newerCursor;
    if(!Number.isSafeInteger(cursor)||cursor<=0)return false;
    const view=captureRoomView170(),task=transaction(history,view);
    try{
      const data=await page(view,{[direction==='older'?'before':'after']:String(cursor)},task.signal);
      if(!task.current())return false;
      const existing=new Set(nodes(box).map(n=>String(n.dataset.messageId)));
      const unique=data.messages.filter(m=>!existing.has(String(m.id)));
      ingestReactionPage188(view,data,unique);
      const scratch=await render(view,unique,history.deviceId,task.current);
      if(!task.current()){nodes(scratch).forEach(dispose);return false;}
      reconcileBeforeMount(view,scratch,history.deviceId);
      scrollCoordinator.positionState?.beforeMutation(box);
      const anchor=getFirstVisibleMessageAnchor(box),total=unread(box)+history.unloadedUnreadCount;
      const fragment=document.createDocumentFragment();while(scratch.firstChild)fragment.appendChild(scratch.firstChild);
      if(direction==='older')box.insertBefore(fragment,box.querySelector('.bubble-wrap.msg'));
      else box.appendChild(fragment);
      if(direction==='older'){history.hasMore=Boolean(data.hasMore);history.nextCursor=Number(data.nextCursor)||cursor;}
      else{history.hasNewer=Boolean(data.hasMore);history.newerCursor=Number(data.nextCursor)||cursor;}
      finishMount(history,box,total);restoreAnchor(box,anchor);trim(direction);
      // A page can contain only canonical tombstones. Advance the API cursor
      // even when none of those records produced a mounted node.
      const next=Number(data.nextCursor)||Number(direction==='older'?data.messages[0]?.id:data.messages.at(-1)?.id);
      if(Number.isSafeInteger(next)&&next>0)history[direction==='older'?'nextCursor':'newerCursor']=next;
      return unique.length>0;
    }catch(error){if(error.name!=='AbortError')console.warn('History window load failed',error);return false;}
    finally{task.finish();}
  }
  async function loadPending(history,box,records,direction){
    const view=captureRoomView170(),task=transaction(history,view),scratch=document.createElement('div');
    try{
      await FPWork174.each(records,record=>{
        if(findMessageElement(record.id,record.clientMessageId))return;
        appendMessage(scratch,{...record.raw,id:record.id||record.clientMessageId,status:record.status},record.text,true,false);
      },{current:task.current});
      if(!task.current())return false;
      reconcileBeforeMount(view,scratch,history.deviceId);
      scrollCoordinator.positionState?.beforeMutation(box);
      const anchor=getFirstVisibleMessageAnchor(box),total=unread(box)+history.unloadedUnreadCount;
      const fragment=document.createDocumentFragment();while(scratch.firstChild)fragment.appendChild(scratch.firstChild);
      if(direction==='older')box.insertBefore(fragment,nodes(box).find(n=>!Number.isSafeInteger(id(n)))||null);
      else box.appendChild(fragment);
      finishMount(history,box,total);restoreAnchor(box,anchor);trim(direction);return true;
    }finally{nodes(scratch).forEach(dispose);task.finish();}
  }
  function jump(anchor=0){
    const history=activeChatHistory;
    if(anchor||!history)return jumpWindow(anchor);
    if(history.tailJump174)return history.tailJump174;
    const pending=jumpWindow(0).finally(()=>{if(history.tailJump174===pending)history.tailJump174=null;});
    history.tailJump174=pending;
    return pending;
  }
  async function jumpWindow(anchor){
    const history=activeChatHistory,box=document.getElementById('messages');
    if(!history||!isCurrentMessagesBox(box))return null;
    if(anchor&&findMessageElement(anchor))return findMessageElement(anchor);
    const view=captureRoomView170(),task=transaction(history,view);
    const liveVersion=history.liveVersion174||0;
    const scrollTicket=scrollCoordinator.positionState?.ticket();
    const validJump=()=>task.current()&&scrollCoordinator.positionState?.ticket()===scrollTicket;
    try{
      const data=await around(view,anchor,task.signal);jumps++;
      if(!validJump())return null;
      if(anchor&&!data.messages.some(m=>Number(m.id)===anchor))return null;
      ingestReactionPage188(view,data,data.messages);
      const scratch=await render(view,data.messages,history.deviceId,validJump);
      if(!validJump()){nodes(scratch).forEach(dispose);return null;}
      reconcileBeforeMount(view,scratch,history.deviceId);
      const total=unread(box)+history.unloadedUnreadCount;
      const latest=Number(data.messages.at(-1)?.id)||0;
      const carry=nodes(box).filter(n=>!anchor&&Number.isSafeInteger(id(n))&&id(n)>latest);
      if(!anchor){
        for(const record of pending(history.roomId).slice(-LIMIT)){
          const existing=findMessageElement(record.id,record.clientMessageId);
          if(existing)carry.push(existing);
          else{
            const holder=document.createElement('div');
            const node=appendMessage(holder,{...record.raw,id:record.clientMessageId,status:record.status},record.text,true,false);
            if(node)carry.push(node);
          }
        }
      }
      // Moving a pending node is not deletion: preserve its retry/client id and listeners.
      carry.forEach(n=>n.remove());
      nodes(box).forEach(dispose);
      box.querySelectorAll('.date-sep,.new-messages-divider').forEach(n=>n.remove());
      while(scratch.firstChild)box.appendChild(scratch.firstChild);
      carry.forEach(n=>box.appendChild(n));
      history.hasMore=Boolean(data.hasMore);
      history.hasNewer=Boolean(data.hasNewer)||(history.liveVersion174||0)!==liveVersion;
      history.nextCursor=Number(data.nextCursor)||null;
      finishMount(history,box,total);
      const target=anchor?findMessageElement(anchor):null;
      if(target)scrollCoordinator.focus(target,'auto',8,false);
      else scrollCoordinator.write(box,box.scrollHeight,'auto');
      trim(anchor?'older':'newer');
      return target;
    }catch(error){if(error.name!=='AbortError')console.warn('History anchor load failed',error);return null;}
    finally{task.finish();}
  }
  async function goToUnread(adapter=null){
    if(adapter){if(!adapter.current())return;const first=adapter.firstUnread();if(first&&await adapter.jump(first)===true)return;if(adapter.current())return adapter.bottom();return;}
    const history=activeChatHistory,box=document.getElementById('messages');
    if(!history||!isCurrentMessagesBox(box))return;
    if(history.unloadedUnreadCount>0){
      const ticket=scrollCoordinator.positionState?.navigate(box);
      const view=captureRoomView170(),task=transaction(history,view);
      let first;
      try{
        const data=await page(view,{limit:'1'},task.signal);
        if(!task.current()||scrollCoordinator.positionState?.ticket()!==ticket)return;
        first=Number(data.firstUnreadMessageId)||0;
      }catch(error){scrollCoordinator.positionState?.cancelNavigation(box,ticket);if(error.name!=='AbortError')console.warn('Unread anchor load failed',error);return;}
      finally{task.finish();}
      const target=first?findMessageElement(first)||await jump(first):null;
      if(!valid(view)||scrollCoordinator.positionState?.ticket()!==ticket)return;
      if(target)scrollCoordinator.focus(target,'smooth',8);
      else if(!first)scrollCoordinator.navigateBottom(box);
      else scrollCoordinator.positionState?.cancelNavigation(box,ticket);
      return;
    }
    const first=box.querySelector('.msg[data-read="0"][data-incoming="1"]');
    if(first)scrollCoordinator.focus(first,'smooth',8);
    else scrollCoordinator.navigateBottom(box);
  }
  function shouldDefer(box){
    const h=activeChatHistory;
    return Boolean(h&&(h.hasNewer||h.localNewer174||(nodes(box).length>=LIMIT&&!isMessagesAtBottom(box))));
  }
  function defer(message,text,mine){
    const h=activeChatHistory;
    const result=upsertRoomMessage(h.roomId,message,{text});
    h.hasNewer=true;
    h.liveVersion174=(h.liveVersion174||0)+1;
    if(!mine&&!result.isDuplicate&&message.status!=='read')h.unloadedUnreadCount++;
    updateUnreadIndicators();
    return result;
  }
  function syncReactionRange(){
    const history=activeChatHistory,box=document.getElementById('messages');
    if(!history||!isCurrentMessagesBox(box))return false;
    syncRange(history,box);
    return true;
  }
  function mounted(box){
    box.style.overflowAnchor='none';
    box.addEventListener('scroll',()=>{
      if(scrollCoordinator.isOpening())return;
      if(box.scrollTop<=CHAT_HISTORY_LOAD_THRESHOLD_PX)void load('older');
      else if(box.scrollHeight-box.clientHeight-box.scrollTop<=CHAT_HISTORY_LOAD_THRESHOLD_PX)void load('newer');
    },{passive:true});
    trim();
    if(pending(activeChatHistory?.roomId).length&&!activeChatHistory?.unreadCount&&!activeChatHistory?.viewState?.anchorMessageId)void jump();
  }
  // Shared geometry/range algorithms for transport adapters. No new owner.
  function boundIds(values,direction='newer',anchor=null){
    const ids=[...new Set(values.map(Number).filter(n=>Number.isSafeInteger(n)&&n>0))].sort((a,b)=>a-b);
    if(ids.length<=LIMIT)return {ids,older:false,newer:false};
    let start=direction==='older'?0:ids.length-LIMIT;
    const position=anchor?ids.indexOf(Number(anchor)):-1;
    if(position>=0)start=Math.max(0,Math.min(start,position,ids.length-LIMIT),position-LIMIT+1);
    return {ids:ids.slice(start,start+LIMIT),older:start>0,newer:start+LIMIT<ids.length};
  }
  function captureAnchor(box,rows,idOf){
    const top=box.getBoundingClientRect().top;
    const target=rows.find(n=>n.getBoundingClientRect().bottom>top)||rows[0];
    return target?{id:idOf(target),offset:target.getBoundingClientRect().top-top}:null;
  }
  function restoreAnchorFor(box,anchor,find){
    const node=anchor&&find(anchor.id);if(!node)return false;
    return scrollCoordinator.write(box,box.scrollTop+node.getBoundingClientRect().top-box.getBoundingClientRect().top-anchor.offset,'auto','layout');
  }
  // Use the very same cancelled transaction lifecycle as the room history.
  async function groupPage(adapter,params={},signal=adapter.context.signal){
    if(!adapter.current()||signal.aborted)throw new DOMException('Stale group','AbortError');
    const diagnostic=window.FPRuntime169?.loading,trace=diagnostic?.begin('group-history');
    try{
      requests++;diagnostic?.step(trace,'network-start');const data=await adapter.page(params,signal);
      diagnostic?.step(trace,'response-ready');
      if(!adapter.current()||signal.aborted)throw new DOMException('Stale group','AbortError');
      if(!Array.isArray(data.messages))throw Error('Invalid history page');
      diagnostic?.step(trace,'history-page',data.messages.length);diagnostic?.finish(trace);
      return data;
    }catch(e){diagnostic?.fail(trace,'history',e);throw e;}
  }
  async function groupLoad(adapter,params,apply,{replace=false}={}){
    const history=adapter.history;
    if(history.loading&&!replace)return false;
    const task=transaction(history,adapter,adapter.current);
    const ticket=scrollCoordinator.positionState?.ticket();
    const current=()=>task.current()&&(!replace||scrollCoordinator.positionState?.ticket()===ticket);
    try{const data=await groupPage(adapter,params,task.signal);if(!current())return false;
      if(replace)jumps++;return await apply(data,current);
    }finally{task.finish();}
  }
  // Search and media scan use an independent cursor, never the mounted window.
  function scanMatches(text,query){return !!query&&String(text||'').toLocaleLowerCase('ru-RU').includes(String(query).toLocaleLowerCase('ru-RU'));}
  async function scanPage(adapter,cursor=null,signal=adapter.context.signal){
    const params=cursor?{before:String(cursor)}:{};
    const data=adapter.kind==='group'?await groupPage(adapter,cursor?{before:cursor}:{},signal):await page(adapter.view,params,signal);
    const messages=data.messages.slice().sort((a,b)=>Number(b.id)-Number(a.id));
    return {messages,next:messages.length?Number(messages.at(-1).id):null,more:adapter.kind==='group'?data.hasOlder:data.hasMore};
  }
  function openSearch(adapter){
    if(!adapter.current()||document.querySelector('.fp-history-search174[open]'))return false;
    const dialog=document.createElement('dialog');dialog.className='fp-history-search174';
    dialog.setAttribute('aria-label','Поиск по сообщениям');dialog.innerHTML='<header><button type="button" data-close aria-label="Назад">←</button><strong>Поиск по сообщениям</strong></header><input type="search" placeholder="Поиск" aria-label="Поиск по сообщениям" autocomplete="off"><div class="fp-history-search174-results"></div><p role="status"></p><button type="button" data-more hidden>Искать дальше</button>';
    const input=dialog.querySelector('input'),results=dialog.querySelector('.fp-history-search174-results'),status=dialog.querySelector('[role=status]'),more=dialog.querySelector('[data-more]');
    const release=window.FPLayer173?.claim('modal','history-search174'),controller=new AbortController();
    let query='',generation=0,cursor=null,available=true,pending=false,timer=0,request=null;
    const current=()=>dialog.open&&adapter.current()&&!controller.signal.aborted;
    function cleanup(){clearTimeout(timer);generation++;request?.abort();controller.abort();release?.();dialog.remove();}
    dialog.addEventListener('close',cleanup,{once:true});dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    adapter.context.signal.addEventListener('abort',()=>{if(dialog.open)dialog.close();else cleanup();},{once:true,signal:controller.signal});
    async function scan(){
      if(!current()||pending||!query||!available)return;
      const token=generation;pending=true;const op=new AbortController();request=op;
      controller.signal.addEventListener('abort',()=>op.abort(),{once:true,signal:op.signal});more.disabled=true;status.textContent='Поиск…';
      try{
        // Each explicit pass is bounded; users can continue to any history ID.
        for(let pageNo=0;pageNo<4&&available&&current()&&token===generation;pageNo++){
          const data=await scanPage(adapter,cursor,op.signal);if(!current()||token!==generation)return;
          cursor=data.next;available=!!data.more&&!!cursor;
          const decoded=await adapter.decode(data.messages,()=>current()&&token===generation&&!op.signal.aborted);
          if(!current()||token!==generation)return;
          for(const row of decoded){if(row.deleted||!scanMatches(row.text,query))continue;
            const button=document.createElement('button');button.type='button';button.className='fp-history-search174-result';
            const title=document.createElement('span');title.textContent=String(row.text).slice(0,500);const time=document.createElement('small');time.textContent=new Date(row.created).toLocaleString('ru-RU');
            button.append(title,time);button.onclick=()=>{if(!current())return;dialog.close();void adapter.jump(row.id);};results.append(button);
          }
          // Bound results as well as the chat DOM: discard oldest displayed
          // results only as subsequent explicit pages are requested.
          while(results.children.length>LIMIT)results.firstElementChild.remove();
        }
        if(current()&&token===generation)status.textContent=results.children.length?(available?'Можно продолжить поиск':'История просмотрена'):(available?'Пока ничего не найдено':'Ничего не найдено');
      }catch(e){if(current()&&token===generation&&e.name!=='AbortError')status.textContent='Не удалось загрузить историю. Повторите поиск.';}
      finally{op.abort();if(request===op){pending=false;request=null;if(current()&&token===generation){more.disabled=false;more.hidden=!available;}}}
    }
    input.oninput=()=>{clearTimeout(timer);generation++;request?.abort();request=null;pending=false;query=input.value.trim();cursor=null;available=true;results.replaceChildren();status.textContent='';more.hidden=true;if(query)timer=setTimeout(scan,300);};
    more.onclick=()=>void scan();document.body.append(dialog);dialog.showModal();return true;
  }
  function openRoomSearch(){
    const view=captureRoomView170();if(!valid(view))return false;
    const adapter={kind:'room',view,context:view.context,current:()=>valid(view),
      async decode(messages,current){const decoded=[];for(const row of messages){if(!current())return [];try{const text=await decryptMessage2011(view.roomId,row,view.key);if(current()&&text!=='[cannot decrypt]')decoded.push({id:Number(row.id),text,created:row.created_at,deleted:!!row.deleted_for_all});}catch{}}return decoded;},
      async jump(id){if(!valid(view))return;const target=findMessageElement(id)||await jump(id);if(valid(view)&&target)scrollCoordinator.focus(target,'smooth',8);}
    };return openSearch(adapter);
  }
  window.FPHistory174=Object.freeze({hydrate,load,jump,goToUnread,trim,mounted,shouldDefer,defer,syncReactionRange,boundIds,captureAnchor,restoreAnchorFor,groupPage,groupLoad,scanPage,scanMatches,openSearch,openRoomSearch,
    snapshot:()=>({limit:LIMIT,mounted:nodes(document.getElementById('messages')).length,requests,evictions,jumps,hasOlder:Boolean(activeChatHistory?.hasMore||activeChatHistory?.localOlder174),hasNewer:Boolean(activeChatHistory?.hasNewer||activeChatHistory?.localNewer174)})});
})();
