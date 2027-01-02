const STORAGE={roomState:(id)=>`fpchat:room:${id}`,activeChatsKey:'fpchat:active-chats',lastSelectedRoomId:'lastSelectedRoomId',nick:'fpchat:nick',theme:'fpchat:theme',roomNames:'fpchat:room-names',notif:'fpchat:notif',roomMute:'fpchat:room-mute',deviceId:'fpchat:device-id',set:(k,v)=>localStorage.setItem(k,JSON.stringify(v)),get:(k)=>{const v=localStorage.getItem(k);return v?JSON.parse(v):null;}};
const DEFAULT_NOTIFICATION_SETTINGS=Object.freeze({enabled:true,showText:true,hideSender:false,sound:true,notifySystemEvents:true});
const NOTIFICATION_PROMPTED_KEY='fpchat:notification-prompted';
function normalizeNotificationSettings(value){const raw=value&&typeof value==='object'?value:{};return {enabled:raw.enabled!==false,showText:raw.showText!==false,hideSender:raw.hideSender===true,sound:raw.sound!==false,notifySystemEvents:raw.notifySystemEvents!==false};}
const storedNotificationSettings=STORAGE.get(STORAGE.notif);
const initialNotificationSettings=normalizeNotificationSettings(storedNotificationSettings||DEFAULT_NOTIFICATION_SETTINGS);
function getOrCreateDeviceId(){const current=String(localStorage.getItem(STORAGE.deviceId)||'').trim();if(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(current))return current;const deviceId=crypto.randomUUID();localStorage.setItem(STORAGE.deviceId,deviceId);return deviceId;}
const state={view:'chats',roomId:null,secret:null,key:null,ws:null,me:null,chats:STORAGE.get(STORAGE.activeChatsKey)||[],roomNames:STORAGE.get(STORAGE.roomNames)||{},nick:localStorage.getItem(STORAGE.nick)||`Гость-${String(Math.floor(Math.random()*100000)).padStart(5,'0')}`,notif:initialNotificationSettings,roomMute:STORAGE.get(STORAGE.roomMute)||{},presence:{},localConnectionState:'disconnected',drafts:{}};localStorage.setItem(STORAGE.nick,state.nick);if(!storedNotificationSettings)STORAGE.set(STORAGE.notif,state.notif);
let savedActiveRoomIds=new Set(state.chats.map((chat)=>String(chat?.roomId||'')).filter(Boolean));
const messageCache=window.FPMessageStore172?.legacyCacheAdapter?.(()=>String(state?.roomId||''))||new Map();
const SWIPE_REPLY_THRESHOLD=52;
const SWIPE_CANCEL_VERTICAL=28;
const CHAT_BACK_SWIPE_THRESHOLD=80;
const CHAT_BACK_EDGE_WIDTH=28;
const CHAT_BACK_DIRECTION_LOCK_PX=10;
const CHAT_BACK_MAX_TRANSLATE=120;
const DRAFT_SAVE_DEBOUNCE_MS=700;
const VIEW_STATE_SAVE_DEBOUNCE_MS=400;
const CHAT_HISTORY_PAGE_SIZE=100;
const CHAT_HISTORY_LOAD_THRESHOLD_PX=220;
const ROOM_SYNC_REQUEST_TIMEOUT_MS=8000;
const APP_SYNC_WATCHDOG_INTERVAL_MS=15000;

const els={content:document.getElementById('contentPane'),rows:document.getElementById('chatRows'),search:document.getElementById('chatSearch'),empty:document.getElementById('emptyChats'),sidebar:document.getElementById('sidebar'),sidebarOverlay:document.getElementById('sidebarOverlay'),context:document.getElementById('contextMenu'),appRoot:document.getElementById('appRoot')};
const b64={encode:(buf)=>{const bytes=new Uint8Array(buf);let raw='';for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(raw);},decode:(str)=>Uint8Array.from(atob(str),c=>c.charCodeAt(0))};
const shortId=(id)=>`${id.slice(0,4)}...${id.slice(-3)}`;
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}
function safeText(value) {
  return escapeHtml(value);
}
function parseServerTime(value){if(!value)return null;if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value))return new Date(value.replace(' ','T')+'Z');const date=new Date(value);return Number.isNaN(date.getTime())?null:date;}
function formatMessageTime(iso){const date=parseServerTime(iso);return date?date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'';}
function formatChatListTime(iso){const date=parseServerTime(iso);if(!date)return'';const now=new Date();const startToday=new Date(now.getFullYear(),now.getMonth(),now.getDate());const startTarget=new Date(date.getFullYear(),date.getMonth(),date.getDate());const oneDay=24*60*60*1000;const diff=Math.round((startToday-startTarget)/oneDay);if(diff===0)return formatMessageTime(iso);if(diff===1)return'Вчера';if(diff>1&&diff<7)return ['Вс','Пн','Вт','Ср','Чт','Пт','Сб'][date.getDay()];return `${String(date.getDate()).padStart(2,'0')}.${String(date.getMonth()+1).padStart(2,'0')}.${String(date.getFullYear()).slice(-2)}`;}
function getLocalDayKey(value){const date=parseServerTime(value);if(!date)return'';const y=date.getFullYear();const m=String(date.getMonth()+1).padStart(2,'0');const d=String(date.getDate()).padStart(2,'0');return `${y}-${m}-${d}`;}
function formatDateSeparator(value){const date=parseServerTime(value);if(!date)return'';const now=new Date();const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());const target=new Date(date.getFullYear(),date.getMonth(),date.getDate());const diffDays=Math.round((today-target)/(24*60*60*1000));if(diffDays===0)return 'Сегодня';if(diffDays===1)return 'Вчера';const months=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];const day=date.getDate();const month=months[date.getMonth()];if(date.getFullYear()===now.getFullYear())return `${day} ${month}`;return `${day} ${month} ${date.getFullYear()}`;}
function appendDateSeparatorIfNeeded(box,createdAt){if(!box)return;const dayKey=getLocalDayKey(createdAt);if(!dayKey)return;const lastDayKey=box.dataset.lastDayKey||'';if(dayKey===lastDayKey)return;box.dataset.lastDayKey=dayKey;const sep=document.createElement('div');sep.className='date-sep';sep.textContent=formatDateSeparator(createdAt);box.appendChild(sep);}
const MEDIA_LIMITS = {maxFiles:window.FPMediaPolicy230.maxFiles,maxImageSize:window.FPMediaPolicy230.limits.image,maxVideoSize:window.FPMediaPolicy230.limits.video,maxFileSize:window.FPMediaPolicy230.limits.file,maxTotalSize:window.FPMediaPolicy230.maxTotalSize,thumbMaxSide:480,thumbQuality:0.75};
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg','image/png','image/webp','image/gif']);
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4','video/webm','video/quicktime']);
let mediaPreviewState=null;

class FPMediaManager177Class {
  #activePreview = null;
  #previewThumbnailObjectUrls = new Set();
  #voiceUiByForm = new WeakMap();
  #activeViewer = null;
  #viewerCleanups = new WeakMap();
  #microphoneRequestPromise = null;
  #microphonePermissionState = 'unknown';

  async microphonePermission() {
    if (!navigator?.mediaDevices?.getUserMedia) {
      this.#microphonePermissionState = 'unsupported';
      return 'unsupported';
    }
    if (!navigator.permissions?.query) {
      this.#microphonePermissionState = 'unknown';
      return 'unknown';
    }
    try {
      const status = await navigator.permissions.query({ name: 'microphone' });
      const state = ['granted', 'denied', 'prompt'].includes(status?.state) ? status.state : 'unknown';
      this.#microphonePermissionState = state;
      return state;
    } catch {
      this.#microphonePermissionState = 'unknown';
      return 'unknown';
    }
  }

  async acquireMicrophoneStream({
    constraints = { audio: true }
  } = {}) {
    if (!navigator?.mediaDevices?.getUserMedia) {
      const error = new Error('microphone unsupported');
      error.name = 'NotSupportedError';
      throw error;
    }
    if (this.#microphoneRequestPromise) return this.#microphoneRequestPromise;

    const run = async () => {
      const permission = await this.microphonePermission();
      if (permission === 'denied') {
        const error = new Error('microphone permission denied');
        error.name = 'NotAllowedError';
        throw error;
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.#microphonePermissionState = 'granted';
      return stream;
    };

    const pending = run();
    this.#microphoneRequestPromise = pending;
    try {
      return await pending;
    } finally {
      if (this.#microphoneRequestPromise === pending) this.#microphoneRequestPromise = null;
    }
  }

  releaseMicrophoneStream(stream) {
    if (!stream?.getTracks) return false;
    let released = false;
    for (const track of stream.getTracks()) {
      try {
        track.stop();
        released = true;
      } catch {}
    }
    return released;
  }

  microphoneSnapshot() {
    return Object.freeze({
      permission: this.#microphonePermissionState,
      requestInFlight: Boolean(this.#microphoneRequestPromise)
    });
  }

  ownPreviewThumbnailObjectUrl(item) {
    const url = item?.thumbnailObjectUrl;
    if (!url || url === item?.objectUrl) return false;
    this.#previewThumbnailObjectUrls.add(url);
    return true;
  }

  releasePreviewThumbnailObjectUrl(item) {
    const url = item?.thumbnailObjectUrl;
    if (!url || url === item?.objectUrl || !this.#previewThumbnailObjectUrls.has(url)) return false;
    this.#previewThumbnailObjectUrls.delete(url);
    try { URL.revokeObjectURL(url); } catch {}
    return true;
  }

  open(preview, mount) {
    if (!preview || typeof mount !== 'function') return false;
    this.#activePreview = preview;
    mount(preview);
    return preview;
  }

  detach(preview, unmount) {
    const target=preview||this.#activePreview;
    if(!target||target!==this.#activePreview||typeof unmount!=='function')return false;
    if(unmount(target)===false)return false;
    if(this.#activePreview===target)this.#activePreview=null;
    return true;
  }

  close(preview, unmount) {
    const target = preview || this.#activePreview;
    if (!target || target !== this.#activePreview || typeof unmount !== 'function') return false;
    const result = unmount(target);
    if (result === false) return false;
    for (const item of target.items || []) this.releasePreviewThumbnailObjectUrl(item);
    if (this.#activePreview === target) this.#activePreview = null;
    return true;
  }

  cancel(preview, cancelWorker) {
    const target = preview || this.#activePreview;
    if (!target || typeof cancelWorker !== 'function') return false;
    return cancelWorker(target);
  }

  mountVoiceUI(form, mountWorker) {
    if (!form || typeof mountWorker !== 'function') return false;
    const current = this.#voiceUiByForm.get(form);
    if (current) return current;
    const mounted = mountWorker(form);
    if (!mounted) return false;
    this.#voiceUiByForm.set(form, mounted);
    return mounted;
  }

  unmountVoiceUI(form, unmountWorker) {
    if (!form || typeof unmountWorker !== 'function') return false;
    const mounted = this.#voiceUiByForm.get(form);
    if (!mounted) return false;
    const result = unmountWorker(form, mounted);
    if (result === false) return false;
    this.#voiceUiByForm.delete(form);
    return true;
  }

  isVoiceUiMounted(form) {
    return Boolean(form && this.#voiceUiByForm.has(form));
  }

  openViewer(viewer, openWorker) {
    if (!viewer || typeof openWorker !== 'function') return false;
    if (this.#activeViewer && this.#activeViewer !== viewer) this.#releaseViewerCleanup(this.#activeViewer);
    this.#activeViewer = viewer;
    const result = openWorker(viewer);
    if (result === false) {
      this.#releaseViewerCleanup(viewer);
      if (this.#activeViewer === viewer) this.#activeViewer = null;
      return false;
    }
    return result || viewer;
  }

  closeViewer(viewer, closeWorker) {
    const target = viewer || this.#activeViewer;
    if (!target || target !== this.#activeViewer || typeof closeWorker !== 'function') return false;
    const result = closeWorker(target);
    if (result === false) return false;
    this.#releaseViewerCleanup(target);
    if (this.#activeViewer === target) this.#activeViewer = null;
    return true;
  }

  currentViewer() {
    return this.#activeViewer;
  }

  isViewerActive(viewer) {
    return Boolean(viewer && viewer === this.#activeViewer);
  }

  ownViewerCleanup(viewer, cleanup) {
    if (viewer !== this.#activeViewer || typeof cleanup !== 'function') return false;
    this.#releaseViewerCleanup(viewer);
    this.#viewerCleanups.set(viewer, cleanup);
    return true;
  }

  #releaseViewerCleanup(viewer) {
    const cleanup = this.#viewerCleanups.get(viewer);
    this.#viewerCleanups.delete(viewer);
    try { cleanup?.(); } catch (error) { console.error('Viewer cleanup failed', error); }
  }

  extractLinks(text){
    const expression=window.FPMessagePreview225?.parse(text);
    if(expression&&!expression.indices228)return [];
    return [...new Set(String(window.FPMessagePreview225?.displayCaption228(text)||'').match(/https?:\/\/[^\s<>]+/gi)||[])].map(x=>x.replace(/[.,;!?)]*$/,'')).filter(x=>{try{return ['https:','http:'].includes(new URL(x).protocol);}catch{return false;}});
  }
  async thumbnail(roomId,item,signal,{consumer='library-thumb',parent,legacy=false,ready}={}){
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    if(String(roomId).startsWith('group230:')){
      if(item.resolveThumbnail)return item.resolveThumbnail(signal);
      // Old messages lack a sidecar. Catalog requests use the same encrypted
      // original cache; film strips never download originals just for previews.
      const blob=ready?await ready():legacy?await item.resolve(signal):null;
      if(!blob||signal?.aborted)throw Error('Group thumbnail unavailable');
      const result=item.media_kind==='video'?await createVideoThumbBlob(blob):await createImageThumbBlob(blob);
      if(!result?.thumbnailBlob?.size||signal?.aborted)throw Error('Group thumbnail unavailable');
      return result.thumbnailBlob;
    }
    const deviceId=STORAGE.get(STORAGE.roomState(roomId))?.deviceId,key=await getRoomKey(roomId);
    if(!deviceId||signal?.aborted)throw Error('Room access unavailable');
    return readEncryptedMedia174('/api/media/'+encodeURIComponent(item.public_id)+'/thumb?deviceId='+encodeURIComponent(deviceId),'image/webp',key,{signal,fpConsumer186:consumer,fpParent186:parent});
  }
  async libraryPage(roomId,options={},signal){
    if(String(roomId).startsWith('group230:'))return window.FPGroups230.catalogPage(roomId,options,signal);
    const deviceId=STORAGE.get(STORAGE.roomState(roomId))?.deviceId;
    if(!deviceId)throw Error('Room access unavailable');
    const filter=['media','image','video'].includes(options.kind||'media'),preview=window.FPMessagePreview225;
    // The original caption is encrypted. Classify locally with the room key,
    // never publish a new plaintext expression flag to the server.
    const links=options.kind==='links',key=filter||links?await getRoomKey(roomId):null;
    const captions=new Map();
    const keep=async item=>{
      if(!filter)return true;
      if(!preview.isViewerMedia(item))return false;
      const candidate= item.media_kind==='image'||(item.media_kind==='video'&&/^video\/mp4(?:;|$)/i.test(item.mime_type||''));
      if(!candidate||!key||!item.iv||!item.ciphertext)return true;
      const id=item.message_id||item.__fpMessageId;
      if(!captions.has(id))captions.set(id,decryptMessage2011(roomId,{id,iv:item.iv,ciphertext:item.ciphertext},key).catch(()=>null));
      return preview.isViewerMedia(item,await captions.get(id));
    };
    let cursor=options.cursor;
    for(let page=0;;page++){
      if(signal?.aborted)throw new DOMException('Aborted','AbortError');
      const query=new URLSearchParams({deviceId,...options,...(cursor?{cursor}:{})});
      const r=await fetch('/api/rooms/'+encodeURIComponent(roomId)+'/media-library?'+query,{cache:'no-store',signal});
      const data=await r.json().catch(()=>null);
      if(!r.ok||!data?.ok||!Array.isArray(data.items))throw Error('Media library '+r.status);
      if(links){
        const items=await Promise.all(data.items.map(async item=>{try{const plain=await decryptMessage2011(roomId,{id:item.message_id,iv:item.iv,ciphertext:item.ciphertext},key);return this.extractLinks(plain).map(url=>({...item,url}));}catch{return [];}}));
        data.items=items.flat();if(signal?.aborted)throw new DOMException('Aborted','AbortError');
        if(data.items.length||!data.hasMore||!data.nextCursor||data.nextCursor===cursor||page>=3)return data;cursor=data.nextCursor;continue;
      }
      if(!filter)return data;
      const visible=await Promise.all(data.items.map(keep));
      captions.clear();
      if(signal?.aborted)throw new DOMException('Aborted','AbortError');
      data.items=data.items.filter((_,i)=>visible[i]);
      // Use raw server cursors even if the entire window consists of GIFs.
      // Around requests preserve both directions for the viewer.
      if(options.around||data.items.length||!data.hasMore||!data.nextCursor||data.nextCursor===cursor)return data;
      cursor=data.nextCursor;
    }
  }

  current() {
    return this.#activePreview;
  }

  isActive(preview) {
    return Boolean(preview && preview === this.#activePreview);
  }
}

const FPMediaManager177 = Object.freeze(new FPMediaManager177Class());
window.FPMediaManager177 = FPMediaManager177;
try {
  window.FPRuntime?.registerOwner?.('media-manager177', {
    role: 'media-preview-lifecycle',
    mode: 'active-owner',
    owns: 'preview identity + open/close/cancel + generated preview thumbnail ObjectURL cleanup + voice UI mount/unmount delegation + microphone permission/stream acquisition/release + media viewer open/close delegation'
  });
} catch {}
let mediaViewerState=null;
const APP_BUILD_KEY='fpchat:app-build';
const APP_UPDATE_RELOADING_KEY='fpchat:update-reloading';
let activeChatDeviceId=null;let activeChatHistory=null;let pendingIncomingReadIds=[];const pendingReadQueue=new Map();const pendingReceivedQueue=new Map();const pendingTextSends=new Map();let unreadVisibleObserver=null;let initialMessagesScrollPending=false;let pendingMediaThumbLoads=0;let chatViewReadyRoomId=null;let chatOpenToken=0;let unreadDividerSession={roomId:null,messageId:null,dismissed:false};let unreadDividerOutgoingObserver=null;const roomKeyCache=new Map();const lastKnownMessageIdByRoom=new Map();const bufferedRoomMessages=new Map();let stableWsDesiredDeviceId=null;let stableWsConnectPromise=null;let stableWsConnectDeviceId=null;let stableWsSyncPromise=null;let unreadRefreshPromise=null;let appSyncWatchdogTimer=null;let unreadEventSequence=0;const unreadEventSequenceByRoom=new Map();let unreadSyncSequence=0;const unreadSyncSequenceByRoom=new Map();
let appVersionCheckInFlight=false,pendingAppBuild207=0,appRefreshFlight207=null,navigationEpoch207=0;
function setBootSplashText(title, text) {
  const titleEl = document.getElementById('bootTitle');
  const textEl = document.getElementById('bootText');
  if (titleEl) titleEl.textContent = title;
  if (textEl) textEl.textContent = text;
}
function hideBootSplash() {
  document.getElementById('bootSplash')?.remove();
  els.appRoot?.classList.remove('hidden-boot');
  window.FPBoot152?.mark186?.('core-ready');
}
let settingsVersionInfo='Версия: —';
function setLocalConnectionState(value){if(state.localConnectionState===value)return;state.localConnectionState=value;renderPresenceStatus();}
function formatLastSeen(lastSeenAt){const d=parseServerTime(lastSeenAt);if(!d)return '';const now=new Date();const startToday=new Date(now.getFullYear(),now.getMonth(),now.getDate());const startTarget=new Date(d.getFullYear(),d.getMonth(),d.getDate());const oneDay=24*60*60*1000;const diff=Math.round((startToday-startTarget)/oneDay);const hhmm=d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});if(diff===0)return `был сегодня в ${hhmm}`;if(diff===1)return `был вчера в ${hhmm}`;const dd=String(d.getDate()).padStart(2,'0');const mm=String(d.getMonth()+1).padStart(2,'0');const yy=String(d.getFullYear()).slice(-2);return `был ${dd}.${mm}.${yy} в ${hhmm}`;}
function formatPresenceLabel(peer){if(!peer)return '';if(peer.statusUnavailable===true||peer.presenceState==='unavailable')return 'Статус недоступен';switch(peer.presenceState){case 'online':return 'Онлайн';case 'exact':return peer.lastSeenAt?formatLastSeen(peer.lastSeenAt):'был давно';case 'recently':return 'был недавно';case 'week':return 'был на этой неделе';case 'month':return 'был в этом месяце';case 'long_ago':return 'был давно';default:if(peer.online)return 'Онлайн';return peer.lastSeenAt?`Оффлайн · ${formatLastSeen(peer.lastSeenAt)}`:'Оффлайн';}}
function rememberPeer206(id,peer){
  if(!id||!peer?.displayName||state.roomNames[id]||!state.chats.some(c=>c.roomId===id&&c.mode206==='direct'))return;
  state.roomNames[id]=String(peer.displayName).slice(0,48);
  saveRoomNames();renderChats();
  if(state.roomId===id){
    const title=document.querySelector('#roomInfo191 strong');
    if(title)title.textContent=state.roomNames[id];
  }
}
function renderPresenceStatus(){const line=document.getElementById('presenceLine');const warning=document.getElementById('connectionWarning');if(!line)return;const me=state.me?.deviceId;const peer=Object.values(state.presence).find((p)=>p?.deviceId&&p.deviceId!==me);if(peer){rememberPeer206(state.roomId,peer);const isOnline=peer.presenceState==='online'||(!peer.presenceState&&peer.online);const dotClass=isOnline?'online':'offline';const label=formatPresenceLabel(peer);const html=`<span class='presence-dot ${dotClass}'></span><span>${label}</span>`;if(line.dataset.presentation2011!==html||line.lastElementChild?.textContent!==label||!line.firstElementChild?.classList.contains(dotClass)){line.dataset.presentation2011=html;line.innerHTML=html;}}else{const html="<span class='presence-dot offline'></span><span>Ожидание собеседника</span>";if(line.dataset.presentation2011!==html||line.lastElementChild?.textContent!=='Ожидание собеседника'){line.dataset.presentation2011=html;line.innerHTML=html;}}
if(warning){if(state.localConnectionState==='connected'){warning.classList.add('hidden');warning.textContent='';}else if(state.localConnectionState==='connecting'){warning.classList.remove('hidden');warning.textContent='⟳ Подключение...';}else{warning.classList.remove('hidden');warning.textContent='🌐! Нет соединения';}}}
function saveChats(){const nextRoomIds=new Set(state.chats.map((chat)=>String(chat?.roomId||'')).filter(Boolean));for(const roomId of savedActiveRoomIds){if(nextRoomIds.has(roomId))continue;try{localStorage.removeItem(STORAGE.roomState(roomId));}catch{}roomKeyCache.delete(roomId);clearTimeout(state.drafts[roomId]?.saveTimer);delete state.drafts[roomId];window.FPMessageStore172?.releaseRoom(roomId);bufferedRoomMessages.delete(roomId);window.FPChatAvatars206?.forgetRoom(roomId);window.FPMediaSend170?.revokeRoom(roomId);pendingReceivedQueue.delete(roomId);const read=pendingReadQueue.get(roomId);clearTimeout(read?.retryTimer);pendingReadQueue.delete(roomId);}const changed=nextRoomIds.size!==savedActiveRoomIds.size||[...nextRoomIds].some(room=>!savedActiveRoomIds.has(room));savedActiveRoomIds=nextRoomIds;STORAGE.set(STORAGE.activeChatsKey,state.chats);if(changed&&state.ws?.catalog206)sendClientState();if(window.FPAccount200?.read('fpchat:account200'))window.dispatchEvent(new Event('fpchat:account-change'));} function saveRoomNames(){STORAGE.set(STORAGE.roomNames,state.roomNames);if(window.FPAccount200?.read('fpchat:account200'))window.dispatchEvent(new Event('fpchat:account-change'));} function saveRoomMute(){STORAGE.set(STORAGE.roomMute,state.roomMute);if(window.FPAccount200?.read('fpchat:account200'))window.dispatchEvent(new Event('fpchat:account-change'));}
async function deriveKey(secret){const m=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),'PBKDF2',false,['deriveKey']); return crypto.subtle.deriveKey({name:'PBKDF2',salt:new TextEncoder().encode('fpchat-room-salt-v1'),iterations:150000,hash:'SHA-256'},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function getRoomKey(roomId,secretHint=null){
  const persisted=STORAGE.get(STORAGE.roomState(roomId)),secret=String(secretHint||persisted?.secret||'');
  if(!secret)return null;
  const hit=roomKeyCache.get(roomId);
  if(hit?.secret===secret){roomKeyCache.delete(roomId);roomKeyCache.set(roomId,hit);return hit.key||hit.promise;}
  const entry={secret,key:null,promise:null};
  entry.promise=deriveKey(secret).then(key=>{
    if(roomKeyCache.get(roomId)===entry){entry.key=key;entry.promise=null;}
    return key;
  }).catch(error=>{if(roomKeyCache.get(roomId)===entry)roomKeyCache.delete(roomId);throw error;});
  roomKeyCache.set(roomId,entry);
  while(roomKeyCache.size>128)roomKeyCache.delete(roomKeyCache.keys().next().value);
  return entry.promise;
}
async function decryptMessage2011(roomId,message,key){
  const cached=window.FPMessageStore172?.cachedPlaintext(roomId,message,key);
  if(cached!==null&&cached!==undefined)return cached;
  const text=await decryptText(message.iv,message.ciphertext,key);
  // A failed initial decrypt must not win a higher-priority WS/render merge
  // once the exact same encrypted revision has been successfully decoded.
  const store=window.FPMessageStore172,record=store?.get(roomId,message.id);
  if(record&&!record.deleted&&record.raw?.iv===message.iv&&record.raw?.ciphertext===message.ciphertext&&
     (record.text==='[cannot decrypt]'||(record.kind==='media'&&!record.text&&text))){
    const preview=record.kind==='media'?buildMediaFallbackText(record.raw.media||[],text):makeReplyPreview(text);
    store.upsert(roomId,record.raw,{text,preview,kind:record.kind,source:record.lastSource});
    store.rememberPlaintext(roomId,message,key,text);
  }
  return text;
}
async function decryptRoomText(roomId,message){const key=await getRoomKey(roomId);if(!key)throw new Error('room key unavailable');const text=await decryptMessage2011(roomId,message,key);window.FPMessageStore172?.rememberPlaintext(roomId,message,key,text);return text;}
function generateRecoveryCode(){return `R-${Array.from({length:5}).map(()=>Array.from({length:4}).map(()=>"ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[crypto.getRandomValues(new Uint8Array(1))[0]%32]).join('')).join('-')}`;}
async function buildRecoveryPayload(recoveryCode,secret){const salt=crypto.getRandomValues(new Uint8Array(16));const recoverySalt=b64.encode(salt);const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(recoveryCode+':'+recoverySalt));const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(recoveryCode),'PBKDF2',false,['deriveKey']);const recoveryKey=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64.decode(recoverySalt),iterations:250000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt']);const iv=crypto.getRandomValues(new Uint8Array(12));const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},recoveryKey,new TextEncoder().encode(secret));return {recoveryCode,recoverySalt,recoveryVerifier:b64.encode(digest),recoverySecretIv:b64.encode(iv),recoverySecretCiphertext:b64.encode(ciphertext)};}
function makeRecoveryTxt(recoveryCode){return `FPChat recovery code\n\nRecovery code:\n${recoveryCode}\n\nВажно:\nБез этого кода восстановить чат нельзя.\nНе отправляйте этот код посторонним.`;}
function downloadRecoveryCode(recoveryCode){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([makeRecoveryTxt(recoveryCode)],{type:'text/plain'}));a.download=`fpchat-recovery-${new Date().toISOString().slice(0,10)}.txt`;a.click();}
async function registerRecoveryForJoinedParticipant(publicId,deviceId,roomSecret){
  const recoveryCode=generateRecoveryCode();
  const recoveryPayload=await buildRecoveryPayload(recoveryCode,roomSecret);
  const res=await fetch(`/api/rooms/${publicId}/recovery`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,recoverySalt:recoveryPayload.recoverySalt,recoveryVerifier:recoveryPayload.recoveryVerifier,recoverySecretIv:recoveryPayload.recoverySecretIv,recoverySecretCiphertext:recoveryPayload.recoverySecretCiphertext})});
  if(!res.ok)throw new Error('failed to register recovery');
  return recoveryCode;
}
function showRecoveryCodeModal(recoveryCode){
  const root=document.createElement('div');
  root.style.position='fixed';root.style.inset='0';root.style.background='rgba(0,0,0,.45)';root.style.display='flex';root.style.alignItems='center';root.style.justifyContent='center';root.style.zIndex='1000';
  root.innerHTML=`<div class='panel' style='max-width:560px;width:min(92vw,560px)'><h2>Сохраните recovery-код</h2><textarea readonly id='joinRecoveryCode' style='min-height:72px'>${recoveryCode}</textarea><p class='sys'>Recovery-код помогает восстановить чат только на устройстве участника. Если очистить данные приложения или браузера, восстановление может быть невозможно. Храните recovery-код как пароль.</p><div class='panel-actions'><button id='joinRecCopy' class='btn btn-secondary'>Скопировать</button><button id='joinRecSave' class='btn btn-secondary'>Скачать .txt</button><button id='joinRecDone' class='btn btn-primary'>Я сохранил</button></div></div>`;
  document.body.appendChild(root);
  root.querySelector('#joinRecCopy').onclick=async()=>{try{await navigator.clipboard.writeText(recoveryCode);}catch{alert('Не удалось скопировать recovery-код. Скопируйте вручную.');}};
  root.querySelector('#joinRecSave').onclick=()=>downloadRecoveryCode(recoveryCode);
  root.querySelector('#joinRecDone').onclick=()=>root.remove();
}
async function encryptText(t,key=state.key){const iv=crypto.getRandomValues(new Uint8Array(12)); const c=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(t)); return {iv:b64.encode(iv),ciphertext:b64.encode(c)};}
async function decryptText(iv,c,key=state.key){const p=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64.decode(iv)},key,b64.decode(c)); return new TextDecoder().decode(p)}
async function encryptBlobWithIvPrefix(blob){const iv=crypto.getRandomValues(new Uint8Array(12));const plain=await blob.arrayBuffer();const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},state.key,plain);const out=new Uint8Array(iv.byteLength+cipher.byteLength);out.set(iv,0);out.set(new Uint8Array(cipher),iv.byteLength);return new Blob([out],{type:'application/octet-stream'});}
async function decryptBlobWithIvPrefix(encryptedBlob,mimeType,key=state.key,trace=null){
  const diagnostic=window.FPRuntime169?.loading;
  diagnostic?.step(trace,'buffer-start');
  let buf;
  try{buf=await encryptedBlob.arrayBuffer();}
  catch(error){diagnostic?.fail(trace,'buffer',error);throw error;}
  diagnostic?.step(trace,'buffer-ready');
  const bytes=new Uint8Array(buf),iv=bytes.slice(0,12),cipher=bytes.slice(12);
  diagnostic?.step(trace,'decrypt-start');
  let plain;
  try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,cipher);}
  catch(error){diagnostic?.fail(trace,'decrypt',error);throw error;}
  diagnostic?.step(trace,'decrypt-ready');
  return new Blob([plain],{type:mimeType||'application/octet-stream'});
}
async function readEncryptedMedia174(url,mimeType,key,options={},readBody=response=>response.blob()){
  const diagnostic=window.FPRuntime169?.loading;
  const trace=options.fpTrace186||diagnostic?.begin('media',{endpoint:/\/thumb(?:\?|$)/.test(url)?'thumb':'blob',consumer:options.fpConsumer186||'other',parent:options.fpParent186,mediaType:String(mimeType).split('/')[0]});
  let phase='fetch';
  try{
    const plain=await FPNetwork171.consumeMedia(url,{...options,fpTrace186:trace},async response=>{
      if(!response.ok){diagnostic?.fail(trace,'response',null,response.status);throw Error(`Media ${response.status}`);}
      phase='body';diagnostic?.step(trace,'body-start');
      const encrypted=await readBody(response);
      diagnostic?.step(trace,'body-ready',encrypted.size);
      if(options.signal?.aborted)throw new DOMException('Media cancelled','AbortError');
      phase='decrypt';
      return decryptBlobWithIvPrefix(encrypted,mimeType,key,trace);
    });
    if(!options.fpTrace186)diagnostic?.finish(trace,options.signal?.aborted?'cancelled':'ok');
    return plain;
  }catch(error){diagnostic?.fail(trace,phase,error);throw error;}
}
async function uploadEncryptedMediaXhr(roomId,deviceId,formData,onProgress,{signal=null}={}){
  if(!window.FPNetwork171?.upload)throw Error('Upload owner unavailable');
  const xhr=await FPNetwork171.upload({url:`/api/rooms/${roomId}/media/upload`,body:formData,signal,onProgress});
  let data;try{data=JSON.parse(xhr.responseText);}catch{}
  if(xhr.status>=200&&xhr.status<300&&data?.ok)return data.media;
  throw Error(data?.error||`upload failed ${xhr.status}`);
}
function makeReplyPreview(text){const safe=String(window.FPMessagePreview225.summary(text)||text||'').replace(/\s+/g,' ').trim();if(!safe)return'Сообщение недоступно';return safe.length>80?safe.slice(0,80).trimEnd()+'…':safe;}
function ensureDraftState(roomId){if(!state.drafts[roomId])state.drafts[roomId]={text:'',replyTo:null,loaded:false,saveTimer:null,editRevision:0,savedRevision:0,writeTail:null};return state.drafts[roomId];}
function setSelectedReply(roomId,replyTo){if(!roomId)return;window.FPForward214?.suspend(roomId);const draft=ensureDraftState(roomId);draft.replyTo=replyTo;markReplyTargetRead(replyTo?.messageId);updateReplyComposerBar();void saveDraftNow(roomId);document.getElementById('msgInput')?.focus();}
function clearSelectedReply(roomId){if(!roomId)return;const draft=ensureDraftState(roomId);draft.replyTo=null;updateReplyComposerBar();void saveDraftNow(roomId);}
function updateReplyComposerBar(){const bar=document.getElementById('replyComposerBar');if(!bar||!state.roomId)return;if(window.FPForward214?.hasDraft(state.roomId)){bar.classList.add('hidden');return;}const draft=ensureDraftState(state.roomId);let reply=draft.replyTo;if(reply?.messageId){const canonical=getMessageReplyMeta(reply.messageId);if(canonical){draft.replyTo=canonical;reply=canonical;}}window.FPComposer177?.syncReplyMode?.({bar,reply,onCancel:()=>clearSelectedReply(state.roomId)});}
function draftDirty2202(draft){return !!draft&&(draft.savedRevision||0)!==(draft.editRevision||0);}
function markDraftEdited2202(draft){draft.loaded=true;return draft.editRevision=(draft.editRevision||0)+1;}
function scheduleDraftSave(roomId){
  if(!roomId)return;
  const draft=ensureDraftState(roomId);markDraftEdited2202(draft);
  clearTimeout(draft.saveTimer);
  draft.saveTimer=setTimeout(()=>{void saveDraftNow(roomId);},DRAFT_SAVE_DEBOUNCE_MS);
}
// Existing room draft writer: serialize PUT/DELETE and never let an old write
// overtake a newer edit or clear. The list and composer share the same object.
// One ordered encrypted-draft writer for all chat transports.
function enqueueDraftWrite2202(owner,ownsRevision,execute){
  const task=Promise.resolve(owner.writeTail).catch(()=>false).then(()=>ownsRevision()?execute():false)
    .catch(()=>false).finally(()=>{if(owner.writeTail===task)owner.writeTail=null;});
  owner.writeTail=task;return task;
}
window.FPDraftWrite2202=Object.freeze({enqueue:enqueueDraftWrite2202});
function writeDraft2202(roomId,draft,persisted,revision,{text,replyToMessageId,keepalive=false}){
  const current=()=>{const st=STORAGE.get(STORAGE.roomState(roomId));return state.drafts[roomId]===draft&&st?.deviceId===persisted.deviceId&&st.secret===persisted.secret;};
  const ownsRevision=()=>current()&&draft.editRevision===revision;
  return enqueueDraftWrite2202(draft,ownsRevision,async()=>{
    if(!ownsRevision())return false;
    const empty=!text.trim()&&!replyToMessageId,body={deviceId:persisted.deviceId};
    if(!empty){
      body.replyToMessageId=replyToMessageId;
      if(text.trim()){
        const key=await getRoomKey(roomId,persisted.secret);
        if(!key||!ownsRevision())return false;
        const enc=await encryptText(text,key);body.ciphertext=enc.ciphertext;body.iv=enc.iv;
      }else{body.ciphertext=null;body.iv=null;}
    }
    if(!ownsRevision())return false;
    const payload=JSON.stringify(body),options={headers:{'Content-Type':'application/json'},body:payload,keepalive:keepalive&&new TextEncoder().encode(payload).length<=60000};
    const response=empty?await fetch(`/api/rooms/${roomId}/draft`,{method:'DELETE',...options}):await fetch(`/api/rooms/${roomId}/draft`,{method:'PUT',...options});
    if(response.ok&&ownsRevision())draft.savedRevision=revision;
    return response.ok;
  });
}
async function saveDraftNow(roomId,{keepalive=false}={}){
  if(!roomId)return false;
  const draft=ensureDraftState(roomId),revision=markDraftEdited2202(draft);
  clearTimeout(draft.saveTimer);draft.saveTimer=null;
  const persisted=STORAGE.get(STORAGE.roomState(roomId));if(!persisted?.deviceId||!persisted.secret)return false;
  renderChats();
  const recovery=window.FPMediaSend170?.recoveryDraft229(roomId,draft);
  return writeDraft2202(roomId,draft,persisted,revision,{...(recovery||{text:draft.text||'',replyToMessageId:draft.replyTo?.messageId||null}),keepalive});
}
async function clearDraftOnServer(roomId){
  if(!roomId)return false;
  const draft=ensureDraftState(roomId),revision=markDraftEdited2202(draft);
  clearTimeout(draft.saveTimer);draft.saveTimer=null;draft.text='';draft.replyTo=null;
  renderChats();
  const persisted=STORAGE.get(STORAGE.roomState(roomId));if(!persisted?.deviceId||!persisted.secret)return false;
  return writeDraft2202(roomId,draft,persisted,revision,window.FPMediaSend170?.recoveryDraft229(roomId,draft)||{text:'',replyToMessageId:null});
}
function flushDraft2202(roomId,{keepalive=false}={}){
  const draft=state.drafts[roomId];
  if(!draftDirty2202(draft)||!draft.saveTimer&&draft.writeTail||navigator.onLine===false)return;
  void saveDraftNow(roomId,{keepalive});
}
function flushDirtyDrafts2202(keepalive=false){
  for(const roomId of Object.keys(state.drafts))flushDraft2202(roomId,{keepalive});
}
// Build 220.1: adopt the encrypted draft from the existing list sync once,
// without opening the room, adding requests, or persisting plaintext previews.
function beginDraftListSync220(roomId,deviceId){
  if(roomId===state.roomId||!state.chats.some(chat=>chat.roomId===roomId))return null;
  const stored=STORAGE.get(STORAGE.roomState(roomId));
  if(!stored?.secret||stored.deviceId!==deviceId)return null;
  const draft=ensureDraftState(roomId);
  if(draft.loaded||draft.editRevision||draft.saveTimer||draft.text||draft.replyTo)return null;
  const ticket={roomId,deviceId,secret:stored.secret,draft,stamp:{}};
  draft.listTicket220=ticket.stamp;
  return ticket;
}
function canApplyDraftList220(ticket){
  if(!ticket)return false;
  const {roomId,deviceId,secret,draft}=ticket;
  if(state.drafts[roomId]!==draft||draft.listTicket220!==ticket.stamp||draft.loaded||draft.editRevision||draft.saveTimer||draft.text||draft.replyTo)return false;
  if(state.roomId===roomId||!state.chats.some(chat=>chat.roomId===roomId))return false;
  const stored=STORAGE.get(STORAGE.roomState(roomId));
  return stored?.deviceId===deviceId&&stored.secret===secret;
}
async function applyDraftList220(ticket,serverDraft){
  if(!canApplyDraftList220(ticket)||serverDraft!==null&&(!serverDraft||typeof serverDraft!=='object'))return;
  let text='';
  if(serverDraft?.ciphertext||serverDraft?.iv){
    if(!serverDraft.ciphertext||!serverDraft.iv)return;
    try{
      const key=await getRoomKey(ticket.roomId,ticket.secret);
      if(!key)return;
      text=await decryptText(serverDraft.iv,serverDraft.ciphertext,key);
    }catch{return;}
  }
  if(!canApplyDraftList220(ticket))return;
  const {draft,roomId}=ticket;
  const replyId=Number(serverDraft?.reply_to_message_id);
  // A background room must never read the currently open room's message cache.
  const replyTo=Number.isSafeInteger(replyId)&&replyId>0
    ?window.FPMessageStore172?.resolveReply?.(roomId,replyId)||{messageId:replyId,author:'Неизвестно',preview:'Сообщение недоступно',kind:'text'}
    :null;
  draft.text=text;draft.replyTo=replyTo;draft.loaded=true;draft.listTicket220=null;
  if(text.trim()||replyTo)renderChats();
}
function primeDraftComposer2202(view){
  if(!isRoomViewCurrent170(view))return;
  const form=document.getElementById('sendForm'),input=form?.querySelector('#msgInput');
  if(!input)return;
  // The real submit owner is installed at the existing composer-ready step.
  // During history rendering, capture typing but never submit a browser form.
  form.onsubmit=event=>event.preventDefault();
  window.FPComposer177?.bind?.(form,view.roomId);
  const draft=ensureDraftState(view.roomId);
  if(draft.text||draft.replyTo)window.FPComposer177?.applyRestoredDraft?.({input,draft,text:draft.text,replyTo:draft.replyTo});
}
async function loadDraftForCurrentRoom(){
  const view=captureRoomView170(),roomId=view.roomId;
  const persisted=STORAGE.get(STORAGE.roomState(roomId));
  const input=document.getElementById('msgInput');
  if(!roomId||!persisted?.deviceId||!input||!view.key)return;
  const draft=ensureDraftState(roomId);
  // A local edit/clear may not have reached the server yet. Its already mounted
  // value wins over GET; the existing writer completes it in the background.
  if(draftDirty2202(draft)||window.FPMediaSend170?.recoveryDraft229(roomId,draft)){if(!draft.saveTimer&&!draft.writeTail)flushDraft2202(roomId);return;}
  const replyId=()=>draft.replyTo?.messageId||null;
  const initialText=draft.text,initialReplyId=replyId(),initialInput=input.value,initialRevision=draft.editRevision;
  const canApply=()=>{
    const st=STORAGE.get(STORAGE.roomState(roomId));
    return isRoomViewCurrent170(view)&&input.isConnected&&state.drafts[roomId]===draft
      &&st?.deviceId===persisted.deviceId&&st.secret===persisted.secret&&!input.closest('.fp-editing-message')
      &&draft.editRevision===initialRevision&&!draftDirty2202(draft)&&draft.text===initialText&&replyId()===initialReplyId
      &&(window.FPForward214?.hasDraft(roomId)||input.value===initialInput);
  };
  let data;
  try{
    const res=await fetch(`/api/rooms/${roomId}/draft?deviceId=${encodeURIComponent(persisted.deviceId)}`,{cache:'no-store',signal:view.context?.signal});
    if(!res.ok)return;
    data=await res.json();
  }catch{return;}
  if(!canApply())return;
  // Only an explicit successful server snapshot can replace known draft state.
  const serverDraft=data?.draft;
  if(!data?.ok||serverDraft!==null&&(!serverDraft||typeof serverDraft!=='object'))return;
  let text='';
  if(serverDraft?.ciphertext||serverDraft?.iv){
    if(!serverDraft.ciphertext||!serverDraft.iv)return;
    try{text=await decryptText(serverDraft.iv,serverDraft.ciphertext,view.key);}catch{return;}
  }
  if(!canApply())return;
  const replyTo=serverDraft?.reply_to_message_id?getMessageReplyMeta(serverDraft.reply_to_message_id):null;
  draft.loaded=true;draft.listTicket220=null;
  window.FPComposer177?.applyRestoredDraft?.({input,draft,text,replyTo});
}
function showMessageReplyMenu(messageId,x,y){hideMessageReplyMenu();const menu=document.createElement('div');menu.className='message-reply-menu';menu.innerHTML='<button type="button">Ответить</button>';menu.querySelector('button').onclick=()=>{const replyTo=getMessageReplyMeta(messageId);setSelectedReply(state.roomId,replyTo);hideMessageReplyMenu();};document.body.appendChild(menu);const margin=8;const rect=menu.getBoundingClientRect();let left=Math.min(x,window.innerWidth-rect.width-margin);let top=Math.min(y,window.innerHeight-rect.height-margin);left=Math.max(margin,left);top=Math.max(margin,top);menu.style.left=`${left}px`;menu.style.top=`${top}px`;setTimeout(()=>{document.addEventListener('click',hideMessageReplyMenu,{once:true});});}
function hideMessageReplyMenu(){document.querySelector('.message-reply-menu')?.remove();}
async function findAndFocusReplyMessage(messageId){const view=captureRoomView170();const box=document.getElementById('messages');const ticket=scrollCoordinator.positionState?.navigate(box);let target=document.querySelector(`.msg[data-message-id="${messageId}"]`);if(!target)target=await loadHistoryUntilMessage(messageId);if(!isRoomViewCurrent170(view)||scrollCoordinator.positionState?.ticket()!==ticket)return;if(!target){scrollCoordinator.positionState?.cancelNavigation(box,ticket);alert('Сообщение не найдено');return;}scrollCoordinator.focus(target);if(target.dataset.incoming==='1'&&target.dataset.read!=='1'){markMessageRead(messageId);}target.classList.add('reply-highlight');setTimeout(()=>target.classList.remove('reply-highlight'),1400);}
function getMessageReplyMeta(messageId){const canonical=window.FPMessageStore172?.resolveReply?.(state.roomId,messageId);if(canonical)return canonical;const cached=messageCache.get(Number(messageId));if(cached)return{messageId:Number(messageId),author:cached.author||'Неизвестно',preview:cached.preview||'Сообщение недоступно',kind:cached.kind||'text'};return{messageId:Number(messageId),author:'Неизвестно',preview:'Сообщение недоступно',kind:'text'};}
function hasLocalRoomState(roomId){try{const stored=STORAGE.get(STORAGE.roomState(roomId));return Boolean(stored?.secret&&stored?.deviceId);}catch{return false;}}
function upsertChat(roomId,patch={}){if(!hasLocalRoomState(roomId))return;const i=state.chats.findIndex(x=>x.roomId===roomId);const existing=i>=0?state.chats[i]:null;const next={...(existing||{roomId,unread:0}),...patch,roomId};
if(!existing){const info=STORAGE.get(STORAGE.roomState(roomId));if(info?.mode206){next.mode206=info.mode206;next.expires206=info.expires206;}}
if(!next.lastActivity){next.lastActivity=existing?.lastActivity||new Date().toISOString();}if(existing&&Object.keys(next).every(k=>Object.is(next[k],existing[k])))return;if(i>=0)state.chats[i]=next; else state.chats.push(next); state.chats.sort((a,b)=>new Date(b.lastActivity)-new Date(a.lastActivity)); saveChats(); renderChats();}
function normalizeUnreadCount(value){const count=Number(value);return Number.isFinite(count)&&count>=0?Math.floor(count):null;}
function noteUnreadEvent(roomId){const key=String(roomId||'');if(!key)return 0;const sequence=++unreadEventSequence;unreadEventSequenceByRoom.set(key,sequence);return sequence;}
function beginUnreadSync(roomId){const key=String(roomId||'');if(!key)return null;const meta={eventSequence:Number(unreadEventSequenceByRoom.get(key)||0),syncSequence:++unreadSyncSequence};unreadSyncSequenceByRoom.set(key,meta.syncSequence);return meta;}
function canApplyUnreadSync(roomId,meta){const key=String(roomId||'');if(!key||!meta)return false;return Number(unreadSyncSequenceByRoom.get(key)||0)===Number(meta.syncSequence||0)&&Number(unreadEventSequenceByRoom.get(key)||0)===Number(meta.eventSequence||0);}
function applyRemoteUnreadState(roomId,unreadValue,firstUnreadMessageId=null,meta=null){const unread=normalizeUnreadCount(unreadValue);if(!roomId||unread===null)return false;const source=meta?.source||'ws';if(source==='api'){if(!canApplyUnreadSync(roomId,meta))return false;}else noteUnreadEvent(roomId);const first=Number(firstUnreadMessageId);const firstId=Number.isSafeInteger(first)&&first>0?first:null;if(state.roomId===roomId&&activeChatHistory?.roomId===roomId){activeChatHistory.unreadCount=unread;activeChatHistory.firstUnreadMessageId=firstId;const loadedCount=recomputePendingUnread();activeChatHistory.unloadedUnreadCount=Math.max(0,unread-loadedCount);updateUnreadIndicators();}else{upsertChat(roomId,{unread});updateUnreadPresentation();}return true;}
function setActiveNav(v){document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',b.dataset.view===v));
  document.querySelectorAll('[data-tab201]').forEach(b=>{if(b.dataset.tab201===v)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const tab=v==='chats'?'list':v==='contacts'||v==='settings'?v:null;
  if(tab)els.appRoot?.setAttribute('data-main-tab201',tab);else els.appRoot?.removeAttribute('data-main-tab201');
}
function showListPane(){els.appRoot?.setAttribute('data-pane','list'); els.appRoot?.classList.remove('mobile-chat');}
function showContentPane(){els.content?.classList.remove('chat-content');els.appRoot?.setAttribute('data-pane','content');}
function leaveActiveChat(){window.FPRead216?.leave();++chatOpenToken;if(!state.roomId)return;flushDraft2202(state.roomId);const wasOpening=scrollCoordinator.isOpening();if(viewStateSaveTimer){clearTimeout(viewStateSaveTimer);viewStateSaveTimer=null;}if(!wasOpening)void saveViewStateNow({keepalive:true});scrollCoordinator.stop();resetUnreadDividerSession();if(unreadVisibleObserver){unreadVisibleObserver.disconnect();unreadVisibleObserver=null;}pendingIncomingReadIds=[];initialMessagesScrollPending=false;state.roomId=null;activeChatDeviceId=null;activeChatHistory=null;chatViewReadyRoomId=null;sendClientState();}
function getSessionDeviceId(){if(state.roomId){const device=STORAGE.get(STORAGE.roomState(state.roomId))?.deviceId;if(device)return device;}const current=String(localStorage.getItem(STORAGE.deviceId)||'').trim(),pairs=getLocalRoomDevicePairs();const held=state.ws?.deviceId||stableWsDesiredDeviceId;if(held&&(held===current||pairs.some(p=>p.deviceId===held)))return held;return current||pairs[0]?.deviceId||'';}
function hasKnownSessionRooms(){return Boolean(state.roomId||getLocalRoomDevicePairs().length||window.FPGroups230?.hasMembership?.());}
function startAppSessionSync({resume=false}={}){if(document.visibilityState!=='visible'||!hasKnownSessionRooms())return;const deviceId=getSessionDeviceId();if(!deviceId)return;updateAppSyncWatchdog();if(!resume&&state.ws?.readyState===WebSocket.OPEN&&state.ws.deviceId===deviceId){sendStableClientState();return Promise.resolve(true);}return reconcileKnownChats(deviceId);}
// Per-tab, account-scoped navigation metadata only; no keys or message content.
const reloadChatKey230='fpchat:reload-chat230';
let pendingGroupReload230=null,pendingSettingsReload230=null;
const reloadPages230=new Set(['main','profile','devices200','security204','notifications','privacy','privacy-discovery217','privacy-presence217','privacy-photo217','blacklist','messages215','appearance','storage','about']);
const reloadViews230=new Set(['contacts','create','join','restore','settings']);
const catalogTabs230=window.FPRoomMedia191.tabs.map(([kind])=>kind);
const reloadTabs230={room:new Set(catalogTabs230),group:new Set(['members',...catalogTabs230,'voice','files'])};
function reloadOwner230(){return (localStorage.getItem('fpchat:account200')||'')+'|'+(localStorage.getItem(STORAGE.deviceId)||'');}
function storeReload230(route){
  try{if(route)sessionStorage.setItem(reloadChatKey230,JSON.stringify({owner:reloadOwner230(),...route}));else sessionStorage.removeItem(reloadChatKey230);}catch{}
}
function rememberReloadChat230(kind,id){
  ++navigationEpoch207;
  pendingGroupReload230=null;pendingSettingsReload230=null;
  try{if(parseChat()&&(kind!=='room'||parseChat()!==id)){const url=new URL(location.href);url.pathname='/';history.replaceState(history.state,'',url.pathname+url.search+url.hash);}}catch{}
  storeReload230(id?{kind,id}:null);
}
function validatedReload230(saved){
  if(saved?.owner!==reloadOwner230()||typeof saved.id!=='string')return null;
  if(['room','group'].includes(saved.kind)){
    const panel=reloadTabs230[saved.kind].has(saved.panel)?saved.panel:null;
    return {owner:saved.owner,kind:saved.kind,id:saved.id,...(panel?{panel}:{})};
  }
  if(saved.kind==='screen'&&reloadViews230.has(saved.id))return {owner:saved.owner,kind:'screen',id:saved.id,...(saved.id==='settings'?{page:reloadPages230.has(saved.page)?saved.page:'main'}:{})};
  return null;
}
function readReloadChat230(){
  try{
    if(performance.getEntriesByType('navigation')[0]?.type!=='reload')return null;
    return validatedReload230(JSON.parse(sessionStorage.getItem(reloadChatKey230)||'null'));
  }catch{return null;}
}
function checkpointReload230(){
  // Persist only authorised route IDs and allowlisted screen/tab names.
  // Never capture input values, draft text, admin forms, keys or media URLs.
  try{
    const previous=validatedReload230(JSON.parse(sessionStorage.getItem(reloadChatKey230)||'null'));
    const group=window.FPGroups230?.activeId?.();
    if(group&&previous?.kind==='group'&&previous.id===group){
      const panel=window.FPGroups230?.reloadPanel?.();storeReload230({kind:'group',id:group,...(reloadTabs230.group.has(panel)?{panel}:{})});return;
    }
    if(!group&&state.roomId&&previous?.kind==='room'&&previous.id===state.roomId){
      const panel=window.FPRoomMedia191?.reloadPanel?.();storeReload230({kind:'room',id:state.roomId,...(reloadTabs230.room.has(panel)?{panel}:{})});return;
    }
    if(!state.roomId&&!window.FPGroups230?.isOpen()&&reloadViews230.has(state.view)){
      const page=document.querySelector('.fp-settings131')?.dataset.page;storeReload230({kind:'screen',id:state.view,...(state.view==='settings'?{page:reloadPages230.has(page)?page:'main'}:{})});
    }
  }catch{}
}
function restoreRoomPanel230(target){
  if(target?.kind==='room'&&target.id===state.roomId&&chatViewReadyRoomId===target.id&&reloadTabs230.room.has(target.panel))window.FPRoomMedia191?.open(target.id,target.panel);
}
function takeGroupReload230(){
  const target=pendingGroupReload230;pendingGroupReload230=null;
  return target?.owner===reloadOwner230()&&state.view==='chats'&&!state.roomId&&!window.FPGroups230?.isOpen()&&els.appRoot?.dataset.pane==='list'&&!window.FPRoomContext170?.pending?.()&&(!window.FPLayer173?.topLayer?.()||window.FPLayer173.topLayer()==='base')?target:null;
}
function takeSettingsReload230(){
  const target=pendingSettingsReload230;pendingSettingsReload230=null;
  return target?.owner===reloadOwner230()&&state.view==='settings'&&!state.roomId&&!window.FPGroups230?.isOpen()?target.page:null;
}
function clearConversationPush230(){
  const account=window.FPAccount200,p=account?.readPush218?.();
  if(p&&['open-chat','open-group230'].includes(p.type)){account.clearPush218(p);account.cleanPushUrl218();}
}
window.clearConversationPush230=clearConversationPush230;
window.navigationGeneration230=()=>navigationEpoch207;
function setView(v){if(window.fpNavigationReady230)clearConversationPush230();rememberReloadChat230(null);window.FPGroups230?.leaveView?.();const was=state.view;if(was==='contacts'&&v!=='contacts')window.FPContacts201?.leave();if(state.roomId)leaveActiveChat();els.appRoot?.classList.remove('mobile-chat');state.view=v; setActiveNav(v); closeMobileMenu(); if(v==='chats'){if(was==='contacts'){els.search.value='';els.search.dispatchEvent(new Event('input',{bubbles:true}));}showListPane(); renderMainChatsPlaceholder(); startAppSessionSync();return;} if(v==='contacts'){showContentPane();window.FPContacts201?.render(els.content);return;} if(v==='create'){renderCreate(); showContentPane(); return;} if(v==='restore'){renderRestore(); showContentPane(); return;} if(v==='join'){renderJoin(); showContentPane(); return;} if(v==='settings'){renderSettings(); showContentPane();}}
function isMobileViewport(){return window.matchMedia('(max-width: 900px)').matches;}
function isBackGestureBlockedTarget(target){
  if(!target)return true;
  return Boolean(target.closest('.composer, .composer *, .chat-header, .chat-header *, #backMob, #reloadBtn, #menuBtn, textarea, button, input, select, [contenteditable="true"]'));
}
function resetChatBackSwipe(chatView){
  if(!chatView)return;
  chatView.classList.remove('back-swiping');
  chatView.classList.add('back-swipe-reset');
  chatView.style.transform='translateX(0)';
  const cleanup=()=>{
    chatView.classList.remove('back-swipe-reset');
    chatView.style.transform='';
    chatView.style.transition='';
    chatView.removeEventListener('transitionend',cleanup);
  };
  chatView.addEventListener('transitionend',cleanup);
}
function setupChatBackSwipe(chatView){
  if(!chatView)return;
  let swipe=null;
  chatView.addEventListener('touchstart',(e)=>{
    // Build 173: swipe-fix + FPGesture135 is the active navigation gesture owner.
    // Keep this legacy handler only as a fallback if that owner failed to load.
    if(window.FPGesture135)return;
    if(!isMobileViewport()||state.view!=='chats'||!state.roomId)return;
    if(els.sidebar?.classList.contains('open'))return;
    if(!els.context?.classList.contains('hidden'))return;
    const touch=e.touches?.[0];
    if(!touch)return;
    if(touch.clientX>CHAT_BACK_EDGE_WIDTH)return;
    const target=e.target;
    if(isBackGestureBlockedTarget(target))return;
    swipe={startX:touch.clientX,startY:touch.clientY,dx:0,dy:0,axis:'pending',canceled:false,back:false};
    chatView.classList.remove('back-swipe-reset');
  },{passive:true});
  chatView.addEventListener('touchmove',(e)=>{
    if(!swipe||swipe.canceled)return;
    const touch=e.touches?.[0];
    if(!touch)return;
    swipe.dx=touch.clientX-swipe.startX;
    swipe.dy=touch.clientY-swipe.startY;
    if(swipe.axis==='pending'){
      if(Math.hypot(swipe.dx,swipe.dy)<CHAT_BACK_DIRECTION_LOCK_PX)return;
      if(Math.abs(swipe.dy)>=Math.abs(swipe.dx)){
        swipe.axis='vertical';
        swipe.canceled=true;
        chatView.classList.remove('back-swiping');
        chatView.style.transform='';
        return;
      }
      if(swipe.dx<=0){
        swipe.axis='other';
        swipe.canceled=true;
        return;
      }
      swipe.axis='horizontal';
    }
    if(swipe.axis!=='horizontal')return;
    if(swipe.dx<=0)return;
    swipe.back=true;
    const translate=Math.min(swipe.dx,CHAT_BACK_MAX_TRANSLATE);
    chatView.classList.add('back-swiping');
    chatView.style.transform=`translateX(${translate}px)`;
  },{passive:true});
  const endSwipe=()=>{
    if(!swipe)return;
    const shouldGoBack=swipe.back&&!swipe.canceled&&swipe.dx>=CHAT_BACK_SWIPE_THRESHOLD;
    if(shouldGoBack){
      chatView.classList.remove('back-swiping');
      chatView.style.transform='';
      showChatsList();
    }else{
      resetChatBackSwipe(chatView);
    }
    swipe=null;
  };
  chatView.addEventListener('touchend',endSwipe,{passive:true});
  chatView.addEventListener('touchcancel',()=>{if(swipe){swipe=null;resetChatBackSwipe(chatView);}},{passive:true});
}
// Reuse the ordinary chat content pane for group conversation navigation.
function openGroupPane230(){
  rememberReloadChat230(null);
  if(state.view==='contacts')window.FPContacts201?.leave();
  leaveActiveChat();closeMobileMenu();state.view='chats';setActiveNav('chats');
  showContentPane();els.content.classList.add('chat-content');els.appRoot?.classList.add('mobile-chat');
  els.content.replaceChildren();return els.content;
}
function showChatsList(){leaveActiveChat();closeMobileMenu();els.appRoot?.classList.remove('mobile-chat');renderChats();setView('chats');sendClientState();}
function removeBrokenChat(roomId){
  state.chats=state.chats.filter(c=>c.roomId!==roomId);
  if(state.roomId===roomId){
    state.roomId=null;
  }
  try{
    localStorage.removeItem(STORAGE.roomState(roomId));
  }catch{}
  saveChats();
  renderChats();
  setView('chats');
  if(typeof updateUnreadPresentation==='function'){
    updateUnreadPresentation();
  }
}
function removeStaleRoomFromSync(roomId){
  const isActive=state.roomId===roomId;
  state.chats=state.chats.filter(c=>c.roomId!==roomId);
  try{
    localStorage.removeItem(STORAGE.roomState(roomId));
  }catch{}
  saveChats();
  if(isActive){
    window.FPConnection170?.closeCurrent?.({manual:true,code:1000,reason:'room not found'});
    state.roomId=null;
    activeChatDeviceId=null;
    activeChatHistory=null;
    chatViewReadyRoomId=null;
    setView('chats');
  }else{
    renderChats();
    if(typeof updateUnreadPresentation==='function')updateUnreadPresentation();
  }
}
function openMobileMenu(){if(!isMobileViewport())return; ++navigationEpoch207; els.sidebar?.classList.add('open'); els.sidebarOverlay?.classList.add('open','active'); els.appRoot?.classList.add('menu-open'); document.body.classList.add('menu-open');}
function closeMobileMenu(){els.sidebar?.classList.remove('open'); els.sidebarOverlay?.classList.remove('open','active'); els.appRoot?.classList.remove('menu-open'); document.body.classList.remove('menu-open');}
function toggleMobileMenu(){if(els.sidebar?.classList.contains('open')) closeMobileMenu(); else openMobileMenu();}
let edgeSwipe={active:false,startX:0,startY:0,tracking:false};
let roomMenuTouchLockUntil=0;
let roomMenuTouchSession={startedAt:0,wasVisible:false};

let lastBackPressAt=0;
const BACK_EXIT_INTERVAL=2000;
function showBackExitToast(){
  let toast=document.getElementById('backExitToast');
  if(!toast){
    toast=document.createElement('div');
    toast.id='backExitToast';
    toast.className='back-exit-toast';
    toast.textContent='Нажмите ещё раз, чтобы выйти';
    document.body.appendChild(toast);
  }
  toast.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer=setTimeout(()=>{toast.classList.remove('show');},1800);
}
function handleAndroidBackNavigation({exit=true}={}){
  if(window.FPMediaGallery217?.back())return true;
  const mediaClose=document.querySelector('.fp-gallery134 .media-viewer-close');if(mediaClose){mediaClose.click();return true;}
  if(window.FPBack192?.back())return true;
  // When a feature has an unsupported top overlay, never close a lower screen
  // in the fallback chain; its own controls/cancel handler remain responsible.
  if(['modal','viewer','context','selection'].includes(window.FPLayer173?.topLayer?.()))return true;
  if(window.FPLocation194?.back())return true;
  if(window.FPPinsScreen115?.back())return true;
  if(window.FPRoomMedia191?.isOpen()){window.FPRoomMedia191.close();return true;}
  if(window.FPExpressions221?.back())return true;
  if(els.context&&!els.context.classList.contains('hidden')){hideMenu();return true;}
  if(window.FPMessageActions206?.backEdit?.()||window.FPGroups230?.backEdit?.())return true;
  if(window.FPRoomContext170?.pending?.()){clearConversationPush230();showChatsList();return true;}
  if(window.FPGroups230?.back())return true;
  const sidebarOpen=els.sidebar?.classList.contains('open');
  if(sidebarOpen){closeMobileMenu();return true;}
  const settingsBack=document.querySelector('.fp-settings131 .fp-settings131-back');
  if(state.view==='settings'&&settingsBack){settingsBack.click();return true;}
  if(state.roomId){if(window.fpCommitChatBackTransition?.())return true;showChatsList();return true;}
  if(state.view&&state.view!=='chats'){if(window.fpCommitSectionBack209?.())return true;setView('chats');return true;}
  if(els.appRoot?.dataset.pane==='content'){showChatsList();return true;}
  if(!exit)return false;
  const now=Date.now();
  if(now-lastBackPressAt<BACK_EXIT_INTERVAL){lastBackPressAt=0;return false;}
  lastBackPressAt=now;
  showBackExitToast();
  return true;
}
// A guard from a reloaded/previous document must never be reused as this boot's guard.
const appHistoryDocument=String(performance.timeOrigin);
function pushAppHistoryState(){
  try{
    history.scrollRestoration='manual';
    if(history.state?.fpchatGuard&&history.state.fpchatDocument===appHistoryDocument)return;
    history.replaceState({...history.state,fpchat:true,fpchatGuard:false,fpchatDocument:appHistoryDocument},'',location.href);
    history.pushState({fpchat:true,fpchatGuard:true,fpchatDocument:appHistoryDocument},'',location.href);
  }catch{}
}

const chatRows174=new Map();
let chatListRevision174=0,chatListRunning174=null;
function updateChatRow174(row,c){const displayLastSender=safeText(c.lastSender||'');const minePrefix=c.lastSender===state.nick?'Вы: ':c.lastSender?`${displayLastSender}: `:'';const draft=state.drafts[c.roomId];const hasDraft=Boolean(draft&&(draft.text?.trim()||draft.replyTo));const displayLastMessage=safeText(window.FPMessagePreview225.summary(c.lastMessage)||c.lastMessage||'');const displayDraftText=safeText(window.FPMessagePreview225.summary(draft?.text?.trim())||'');const lastHtml=hasDraft?`<div class='last'><span class='draft-label'>Черновик</span>${draft.text?.trim()?`<div class='draft-text'>${displayDraftText}</div>`:''}</div>`:`<div class='last'>${state.roomMute[c.roomId]?'🔕 ':''}${minePrefix}${displayLastMessage}</div>`;row.className='chat-row'+(c.roomId===state.roomId?' active':'')+(c.unread?' unread':''); const displayRoomName=safeText(state.roomNames[c.roomId]||`Комната ${shortId(c.roomId)}`);const privateRoom=c.mode206==='private'||c.mode206==='private-sync';
const privateLabel=(c.mode206==='private'?'Без синхронизации':'С синхронизацией')+
  (c.expires206?' · до '+new Date(c.expires206).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'');
const displaySystemRoom=safeText(privateRoom?privateLabel:c.mode206==='direct'?'Личный чат':`Комната ${shortId(c.roomId)}`);const avatar=row.querySelector(':scope > .p-row206');const content=document.createElement('template');content.innerHTML=`<div class='row-top'><div><div><strong>${privateRoom?'<span class="lock206" aria-label="Приватная комната"></span>':''}${displayRoomName}</strong></div>${privateRoom||state.roomNames[c.roomId]?`<div class='sys'>${displaySystemRoom}</div>`:''}</div><div class="chat-row-meta">${c.unread>0?`<span class="chat-unread-badge">${c.unread>99?'99+':c.unread}</span>`:''}<span class="chat-time">${formatChatListTime(c.lastActivity)}</span></div></div><div class='row-top'>${lastHtml}</div>`;for(const child of [...row.children])if(child!==avatar)child.remove();row.append(content.content);window.FPProfiles206?.row(row,c,state.roomNames[c.roomId],privateRoom);}
function createChatRow174(c){
  const row=document.createElement('div');row.dataset.roomId=c.roomId;
  let longPressTimer=null,longPressTriggered=false,suppressNextClickUntil=0,startX=0,startY=0;
  let actionLease=null,gestureCancelled=false;
  const clearPressTimer=()=>{if(longPressTimer)clearTimeout(longPressTimer);longPressTimer=null;};
  const releaseAction=()=>{actionLease?.release();actionLease=null;};
  const allowed=(event)=>window.FPGesture135
    ?FPGesture135.currentLayer(event,row)==='base'
    :!els.sidebar?.classList.contains('open')&&els.context?.classList.contains('hidden');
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
      showRoomMenu(c.roomId,startX,startY);navigator.vibrate?.(10);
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
  row.onclick=(e)=>{
    if(gestureCancelled||longPressTriggered===true||Date.now()<suppressNextClickUntil){e.preventDefault();e.stopPropagation();return;}
    openChat(c.roomId);
  };
  row.oncontextmenu=(e)=>{
    e.preventDefault();e.stopPropagation();
    if(isMobileViewport()&&(gestureCancelled||!allowed(e)))return;
    showRoomMenu(c.roomId,e.clientX,e.clientY);
  };
  return row;
}
function renderChatList174(){
  chatListRevision174++;
  if(!chatListRunning174){
    chatListRunning174=new Promise(resolve=>requestAnimationFrame(resolve)).then(flushChatList174).finally(()=>{chatListRunning174=null;});
  }
  return chatListRunning174;
}
async function flushChatList174(){
  let revision;
  do{
    revision=chatListRevision174;
    const q=els.search.value?.toLowerCase()||'';
    const filter200=window.FPAccount200?.filterChats?.();
    const matches=state.chats.filter(c=>[state.roomNames[c.roomId]||'',c.roomId,c.lastMessage||''].some(value=>value.toLowerCase().includes(q)));
    const chats=filter200?matches.filter(c=>filter200.has(c.roomId)):matches;
    const favorites=window.FPAccount200?.json('fpchat:favorites200',[])||[];
    if(favorites.length)chats.sort((a,b)=>Number(favorites.includes(b.roomId))-Number(favorites.includes(a.roomId)));
    const wanted=new Set(chats.map(c=>c.roomId));
    await window.FPWork174.each([...chatRows174],([id,entry])=>{
      if(!wanted.has(id)){entry.row.remove();chatRows174.delete(id);}
    },{current:()=>revision===chatListRevision174});
    els.empty?.classList.toggle('hidden',chats.length>0||!!window.FPGroups230?.visibleCount(q));
    let previous=null;
    await window.FPWork174.each(chats,c=>{
      const draft=state.drafts[c.roomId];
      const signature=JSON.stringify([c.mode206,c.expires206,state.roomNames[c.roomId],c.lastMessage,c.lastSender,c.unread,formatChatListTime(c.lastActivity),state.roomMute[c.roomId],c.roomId===state.roomId,state.nick,draft?.text,Boolean(draft?.replyTo)]);
      let entry=chatRows174.get(c.roomId);
      if(!entry){entry={row:createChatRow174(c),signature:null};chatRows174.set(c.roomId,entry);}
      if(entry.signature!==signature){updateChatRow174(entry.row,c);entry.signature=signature;}
      // Only this renderer's rows participate in ordering; system chat keeps its own row.
      entry.row.dataset.chatOrder=String(new Date(c.lastActivity).getTime()||0);
      entry.row.dataset.favoriteOrder=favorites.includes(c.roomId)?'1':'0';
      let next=previous?previous.nextElementSibling:els.rows.querySelector('[data-room-id]');
      while(next&&!next.hasAttribute('data-room-id'))next=next.nextElementSibling;
      if(next!==entry.row)els.rows.insertBefore(entry.row,next||null);
      previous=entry.row;
    },{current:()=>revision===chatListRevision174});
  }while(revision!==chatListRevision174);
  window.FPGroups230?.renderRows();
}
window.FPChatList174=Object.freeze({render:renderChatList174,idle:()=>chatListRunning174||Promise.resolve(),snapshot:()=>({rows:chatRows174.size,revision:chatListRevision174})});
function renderChats(){return window.FPChatList174.render();}
function renderMainChatsPlaceholder(){els.content?.classList.remove('chat-content');els.content.innerHTML='';}
function parseInvite(){const m=location.pathname.match(/^\/i\/([A-Z0-9]{16,64})$/i);if(!m)return null; if(location.hash){return {error:'legacy'};} return {inviteCode:m[1]};}
function getKnownDeviceIds(){const ids=new Set();const stableDeviceId=String(localStorage.getItem(STORAGE.deviceId)||'').trim();if(stableDeviceId)ids.add(stableDeviceId);for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key||!key.startsWith('fpchat:room:'))continue;const val=STORAGE.get(key);if(val?.deviceId)ids.add(String(val.deviceId));}return [...ids];}
function parseChat(){const m=location.pathname.match(/^\/chat\/([A-Z0-9]{16})$/); return m?m[1]:null;}
function parseConversationLink230(raw){
  try{
    const url=new URL(raw,location.origin);
    if(url.origin!==location.origin||url.search)return null;
    const chat=url.pathname.match(/^\/chat\/([A-Z0-9]{16})$/);
    if(chat&&!url.hash)return {kind:'room',id:chat[1]};
    const invite=url.pathname.match(/^\/i\/([A-Z0-9]{16,64})$/i);
    if(invite&&!url.hash)return {kind:'invite',id:invite[1]};
    const group=url.pathname==='/'?new URLSearchParams(url.hash.slice(1)).get('groupInvite230'):null;
    if(/^[\w-]{43}$/.test(group||''))return {kind:'group-invite',id:group};
  }catch{}
  return null;
}
function showNoRoomAccess230(){
  setView('chats');
  els.content.innerHTML=`<div class='panel'><h2>Нет локального доступа к этому чату</h2><p>Восстановите доступ по recovery-коду или войдите по invite-ссылке</p><div class='panel-actions'><button id='goRestore' class='btn btn-primary'>Восстановить</button><button id='goJoinFromChat' class='btn btn-secondary'>Присоединиться по invite-ссылке</button><button id='goChatsList' class='btn btn-secondary'>К списку чатов</button></div></div>`;
  bindClick('goRestore',()=>setView('restore'));bindClick('goJoinFromChat',()=>setView('join'));bindClick('goChatsList',()=>showChatsList());showContentPane();
}
async function routeConversationLink230(route){
  if(!route)return false;
  clearConversationPush230();++navigationEpoch207;
  if(route.kind==='room'){
    const access=STORAGE.get(STORAGE.roomState(route.id));
    if(!access?.secret||!access?.deviceId){showNoRoomAccess230();return false;}
    await openChat(route.id);return state.roomId===route.id;
  }
  if(route.kind==='invite')return joinByInviteText(location.origin+'/i/'+route.id);
  if(route.kind==='group-invite'){
    if(!window.FPGroups230?.enabled()){alert('Группы недоступны');return false;}
    return window.FPGroups230.openInvite(route.id);
  }
  return false;
}
window.routeConversationLink230=routeConversationLink230;
document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const a=event.target?.closest?.('a[href]');if(!a||a.hasAttribute('download'))return;
  const route=parseConversationLink230(a.href);if(!route)return;
  event.preventDefault();event.stopPropagation();void routeConversationLink230(route);
},true);
function getInitialScrollTargetId(data){
  if(data?.viewState?.atBottom)return null;
  const savedAnchorId=Number(data?.viewState?.anchorMessageId);
  if(Number.isSafeInteger(savedAnchorId)&&savedAnchorId>0)return savedAnchorId;
  const unreadCount=Number(data?.unreadCount),firstUnreadId=Number(data?.firstUnreadMessageId);
  return unreadCount>0&&Number.isSafeInteger(firstUnreadId)&&firstUnreadId>0?firstUnreadId:null;
}
async function hydrateHistoryForInitialPosition(roomId,deviceId,data,view=captureRoomView170()){
  if(window.FPHistory174)return FPHistory174.hydrate(view,data);
  const anchorId=getInitialScrollTargetId(data);
  let messages=Array.isArray(data?.messages)?[...data.messages]:[];
  if(!Number.isSafeInteger(anchorId)||anchorId<=0||messages.some((message)=>Number(message?.id)===anchorId))return;
  let cursor=Number(data?.nextCursor);
  let hasMore=typeof data?.hasMore==='boolean'?data.hasMore:messages.length>=CHAT_HISTORY_PAGE_SIZE;
  let pages=0;
  while(hasMore&&Number.isSafeInteger(cursor)&&cursor>0&&pages<100&&!messages.some((message)=>Number(message?.id)===anchorId)){
    const params=new URLSearchParams({deviceId:String(deviceId),limit:String(CHAT_HISTORY_PAGE_SIZE),before:String(cursor)});
    if(!isRoomViewCurrent170(view))return;
    const response=await fetch(`/api/rooms/${encodeURIComponent(roomId)}/messages?${params.toString()}`,{cache:'no-store',signal:view.context?.signal});
    if(!response.ok)break;
    const page=await response.json().catch(()=>null);
    if(!isRoomViewCurrent170(view))return;
    if(!page||!Array.isArray(page.messages))break;
    const known=new Set(messages.map((message)=>Number(message?.id)));
    const older=page.messages.filter((message)=>{const id=Number(message?.id);return Number.isSafeInteger(id)&&id>0&&!known.has(id);});
    messages=[...older,...messages];
    const next=Number(page.nextCursor);
    const advanced=Number.isSafeInteger(next)&&next>0&&next<cursor;
    hasMore=Boolean(page.hasMore&&advanced&&page.messages.length);
    cursor=advanced?next:0;
    pages+=1;
  }
  data.messages=messages;
  data.nextCursor=cursor>0?cursor:null;
  data.hasMore=hasMore&&cursor>0;
}
// A room id alone cannot distinguish A -> B -> A. Capture the opening token
// and the canonical context before yielding, and validate before changing UI.
function captureRoomView170(){
  return {roomId:state.roomId,key:state.key,token:chatOpenToken,context:window.FPRoomContext170?.current?.()||null};
}
function isRoomViewCurrent170(view){
  return Boolean(view&&view.roomId&&state.roomId===view.roomId&&chatOpenToken===view.token
    &&(!view.context||window.FPRoomContext170?.isCurrent?.(view.context)));
}
async function openChatWithJoinData(roomId,secret,deviceId,data,key=null){
  window.FPGroups230?.leaveView?.();
  ++chatOpenToken;
  chatViewReadyRoomId=null;
  state.roomId=roomId;
  state.view='chats';
  activeChatDeviceId=deviceId;
  void window.FPConnection170.ensureConnected(deviceId);
  data.viewState=scrollCoordinator.positionState?.select(roomId,deviceId,data.viewState)||data.viewState||null;
  // Build 193.1: a notification is explicit navigation, not passive history restoration.
  if(data.notificationTarget193){
    const id=Number(data.notificationTarget193.messageId);
    data.viewState=Number.isSafeInteger(id)&&id>0
      ?{atBottom:false,anchorMessageId:id,anchorOffsetPx:8}
      :{atBottom:true,anchorMessageId:null,anchorOffsetPx:0};
  }
  updateAppSyncWatchdog();
  state.secret=secret;
  if(key)state.key=key;
  if(state.key)roomKeyCache.set(roomId,{secret,key:state.key});
  state.me=data.participant;
  // Older entries may lack the room mode. Restore it from an authorised join
  // before building local206, without another request or a list transition.
  if(data.mode206==='private'){
    const persisted=STORAGE.get(STORAGE.roomState(roomId));
    if(persisted?.deviceId===deviceId&&persisted.secret===secret){
      if(persisted.mode206!=='private')STORAGE.set(STORAGE.roomState(roomId),{...persisted,mode206:'private',expires206:data.expires206});
      const entry=state.chats.find(c=>c.roomId===roomId);
      if(entry&&entry.mode206!=='private'){entry.mode206='private';entry.expires206=data.expires206;saveChats();}
    }
  }
  if(data.mode206==='direct')rememberPeer206(roomId,data.participants?.find(p=>p.deviceId!==deviceId));
  window.FPChatAvatars206?.ensureRoom(roomId);
  if(data.mode206==='direct')window.FPChatAvatars206?.notePeer(roomId,data.participants?.find(p=>p.deviceId!==deviceId));
  state.presence={};
  (data.participants||[]).forEach((item)=>{if(!item?.deviceId)return;state.presence[item.deviceId]={participantId:Number(item.participantId)||null,deviceId:item.deviceId,displayName:item.displayName,online:Boolean(item.online),lastSeenAt:item.lastSeenAt||null,presenceState:item.presenceState||null,statusUnavailable:item.statusUnavailable===true};});
  localStorage.setItem(STORAGE.lastSelectedRoomId,roomId);
  rememberReloadChat230('room',roomId);
  const view=captureRoomView170();
  // The authorised join snapshot defines the point after which live arrivals
  // must be replayed, even if history hydration opens an older window.
  const joinedTail2022=Number(data.messages?.at(-1)?.id)||0;
  const diagnostic186=window.FPRuntime169?.loading,roomTrace186=diagnostic186?.roomToken(view.context);
  diagnostic186?.step(roomTrace186,'history-start');
  await hydrateHistoryForInitialPosition(roomId,deviceId,data,view).catch((error)=>{diagnostic186?.fail(roomTrace186,'history',error);if(data.notificationTarget193)data.notificationHistoryRetry218=true;});
  diagnostic186?.step(roomTrace186,'history-ready',data.messages?.length);
  if(!isRoomViewCurrent170(view))return;
  const initialMessages=Array.isArray(data.messages)?data.messages:[];
  const loadedUnreadCount=initialMessages.filter((message)=>message?.sender_device_id!==deviceId&&message?.status!=='read').length;
  const serverUnreadCount=Number(data.unreadCount);
  const unreadCount=Number.isFinite(serverUnreadCount)&&serverUnreadCount>=0?Math.floor(serverUnreadCount):Math.max(loadedUnreadCount,state.chats.find((chat)=>chat.roomId===roomId)?.unread||0);
  const firstMessageId=Number(initialMessages[0]?.id);
  const nextCursor=Number(data.nextCursor);
  activeChatHistory={
    roomId,
    deviceId,
    oldestMessageId:Number.isSafeInteger(firstMessageId)&&firstMessageId>0?firstMessageId:null,
    nextCursor:Number.isSafeInteger(nextCursor)&&nextCursor>0?nextCursor:(Number.isSafeInteger(firstMessageId)&&firstMessageId>0?firstMessageId:null),
    hasNewer:Boolean(data.hasNewer),
    newerCursor:Number(initialMessages.at(-1)?.id)||null,
    hasMore:typeof data.hasMore==='boolean'?data.hasMore:initialMessages.length>=CHAT_HISTORY_PAGE_SIZE,
    loading:false,
    unreadCount,
    unloadedUnreadCount:Math.max(0,unreadCount-loadedUnreadCount),
    firstUnreadMessageId:Number.isSafeInteger(Number(data.firstUnreadMessageId))&&Number(data.firstUnreadMessageId)>0?Number(data.firstUnreadMessageId):null,
    loadedMessageIds:new Set(initialMessages.map((message)=>Number(message?.id)).filter((id)=>Number.isSafeInteger(id)&&id>0)),
    reactionSummaries188:Array.isArray(data.reactionSummaries)?data.reactionSummaries:[],
    pendingReactionUpdates188:new Map()
  };
  const last=data.latestMessage174||initialMessages[initialMessages.length-1];
  const historyPatch={unread:unreadCount};
  if(last?.type==='system'){const existing=state.chats.find(c=>c.roomId===roomId);if(!existing?.lastMessage||!existing?.lastActivity||(parseServerTime(last.created_at)?.getTime()||0)>(parseServerTime(existing.lastActivity)?.getTime()||0))historyPatch.lastActivity=last.created_at;if(!existing?.lastSender)historyPatch.lastSender=last.sender_name||'';}
  upsertChat(roomId,historyPatch);
  const latestMessageId=Number(last?.id);
  rememberLastKnownMessageId(roomId,latestMessageId);
  syncRoomPushSubscription(roomId).catch(()=>{});
  showContentPane();
  els.content?.classList.add('chat-content');
  els.appRoot?.classList.add('mobile-chat');
  diagnostic186?.step(roomTrace186,'render-start');
  await renderChatView(initialMessages,deviceId,data.viewState||null);
  if(!isRoomViewCurrent170(view))return;
  if(last)void refreshChatPreviewFromSync(roomId,{messages:[last]}).catch(()=>false);
  // Drain the existing opening buffer while new arrivals still enter it.
  // The renderer, history window and scroll owner remain the only mount path.
  const replayed=await flushBufferedRoomMessages(roomId,deviceId,view,joinedTail2022);
  if(!isRoomViewCurrent170(view))return;
  if(replayed&&activeChatHistory?.hasNewer)void refreshRoomUnreadAfterSync(roomId,deviceId);
  sendStableClientState();
  setActiveNav('chats');
  renderChats();
}

async function joinByInviteText(text){
  ++navigationEpoch207;clearConversationPush230();
  const parsed=parseInviteInput(text);
  if(parsed?.error==='empty'){alert('Вставьте invite-ссылку');return false;}
  if(parsed?.error==='old_invite'){alert('Старая invite-ссылка больше не поддерживается. Попросите новую ссылку.');return false;}
  if(parsed?.error==='invalid'){alert('Некорректная invite-ссылка');return false;}
  if(!parsed?.inviteCode){alert('Некорректная invite-ссылка');return false;}
  const contexts=window.FPRoomContext170;
  const navigation=contexts?.beginNavigation?.();
  const current=()=>!navigation||contexts.isLatestTransition(navigation);
  try {
    state.nick=localStorage.getItem(STORAGE.nick)||state.nick;
    const displayName=state.nick;
    const deviceId=getOrCreateDeviceId();
    let res;
    try{
      res=await fetch(`/api/invites/${parsed.inviteCode}/join`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName,deviceId,listedRoomIds:state.chats.map(c=>c.roomId).slice(0,1024)})});
    }catch{
      if(current())alert('Не удалось подключиться. Проверьте соединение.');
      return false;
    }
    if(!res.ok&&!current())return false;
    if(res.status===404){alert('Invite-ссылка недействительна.');return false;}
    if(res.status===410){alert('Invite-ссылка устарела или уже использована.');return false;}
    if(res.status===409){const errorData=await res.json().catch(()=>null);if(current())alert(errorData?.code==='DIRECT_EXISTS'?'У вас уже есть личный чат. Для отдельной переписки создайте приватную комнату.':errorData?.error==='device already belongs to room'?'Это устройство уже подключено к этому чату.':'В этот чат уже присоединился второй участник.');return false;}
    if(res.status===403){
      const errorData=await res.json().catch(()=>null);
      if(current())alert(['INVITE_BLOCKED_BY_CREATOR','INVITE_CREATOR_BLOCKED_BY_YOU'].includes(errorData?.code)?errorData.error:'Нет доступа к этому чату.');
      return false;
    }
    if(!res.ok){if(current())alert('Не удалось подключиться. Проверьте соединение.');return false;}
    const data=await res.json().catch(()=>null);
    if(!data?.ok||!data.publicId||!data.roomSecret||!Array.isArray(data.messages)){if(current())alert('Не удалось подключиться. Проверьте соединение.');return false;}
    let key;
    try{key=await deriveKey(data.roomSecret);}catch{if(current())alert('Не удалось подключиться. Проверьте соединение.');return false;}
    if(data.messages.length>0){
      let decryptedAny=false;
      for(const msg of data.messages){
        try{await crypto.subtle.decrypt({name:'AES-GCM',iv:b64.decode(msg.iv)},key,b64.decode(msg.ciphertext));decryptedAny=true;break;}catch{}
      }
      if(!decryptedAny){if(current())alert('Не удалось подключиться. Проверьте соединение.');return false;}
    }
    const {mode206,expires206}=data;
    STORAGE.set(STORAGE.roomState(data.publicId),{secret:data.roomSecret,deviceId,mode206,expires206});
    upsertChat(data.publicId,{mode206,expires206});
    let joinedRecoveryCode=null;
    let recoveryRegistrationFailed=false;
    try{joinedRecoveryCode=await registerRecoveryForJoinedParticipant(data.publicId,deviceId,data.roomSecret);}catch{recoveryRegistrationFailed=true;}
    if(joinedRecoveryCode)STORAGE.set(STORAGE.roomState(data.publicId),{...STORAGE.get(STORAGE.roomState(data.publicId)),recoveryCode:joinedRecoveryCode});
    // The successful one-time join is saved even if the user navigated away.
    // Only the still-current navigation may open its view or recovery modal.
    if(!current())return true;
    const active=navigation?contexts.commitTransition(navigation,key,data.publicId):null;
    await openChatWithJoinData(data.publicId,data.roomSecret,deviceId,data,key,active);
    if(active&&!contexts.isCurrent(active))return true;
    if(joinedRecoveryCode&&!data.mode206){showRecoveryCodeModal(joinedRecoveryCode);}else if(recoveryRegistrationFailed){alert('Чат подключён, но recovery-код не был создан. Перезайдите или создайте новый чат.');}
    return true;
  }finally{if(navigation)contexts.cancelTransition(navigation,'invite-finished');}
}
async function openChat(roomId){
  closeMobileMenu();
  const openingToken=++chatOpenToken;
  const persisted=STORAGE.get(STORAGE.roomState(roomId));
  if(!persisted?.secret||!persisted?.deviceId){
    alert('Нет доступа к этому чату. Восстановите доступ по recovery-коду или invite-ссылке.');
    removeBrokenChat(roomId);
    return;
  }
  const deviceId=persisted.deviceId;
  let res,key;
  try{
    key=await deriveKey(persisted.secret);
    if(openingToken!==chatOpenToken)return;
    res=await fetch(`/api/rooms/${roomId}/join`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName:state.nick,deviceId})});
  }catch{
    if(openingToken!==chatOpenToken)return;
    alert('Не удалось подключиться к чату. Проверьте соединение.');
    setView('chats');
    return;
  }
  if(openingToken!==chatOpenToken)return;
  if([500,502,503].includes(res.status)){
    alert('Не удалось подключиться к чату. Проверьте соединение.');
    setView('chats');
    return;
  }
  if(res.status===404){
    removeBrokenChat(roomId);
    return;
  }
  if(res.status===403){
    alert('Нет доступа к этому чату. Восстановите доступ по recovery-коду или invite-ссылке.');
    removeBrokenChat(roomId);
    return;
  }
  if(!res.ok){
    setView('chats');
    return;
  }
  const data=await res.json().catch(()=>null);
  if(openingToken!==chatOpenToken)return;
  if(!data||!Array.isArray(data.messages)){
    alert('Не удалось загрузить чат.');
    setView('chats');
    return;
  }
  await openChatWithJoinData(roomId,persisted.secret,deviceId,data,key);
}
function deliveryIcon(s){return window.FPChatPresentation230.receipt(s);}
function isMessagesAtBottom(box=document.getElementById('messages')){if(!box)return true;if(activeChatHistory?.hasNewer||activeChatHistory?.localNewer174)return false;return box.scrollTop+box.clientHeight>=box.scrollHeight-40;}
function queueReadIds(roomId,deviceId,messageIds){if(!roomId||!deviceId||!Array.isArray(messageIds)||!messageIds.length)return;const ids=messageIds.map(Number).filter((id)=>Number.isInteger(id)&&id>0);if(!ids.length)return;if(!pendingReadQueue.has(roomId)){pendingReadQueue.set(roomId,{deviceId,ids:new Set(),sentAt:0,retryTimer:null});}const entry=pendingReadQueue.get(roomId);entry.deviceId=deviceId;entry.sentAt=0;clearTimeout(entry.retryTimer);entry.retryTimer=null;ids.forEach((id)=>entry.ids.add(id));}
function flushPendingReadsWorker178(roomId=state.roomId,deviceId=activeChatDeviceId){if(!roomId||!deviceId)return false;const entry=pendingReadQueue.get(roomId);if(!entry||!entry.ids?.size)return true;const wsDeviceId=state.ws?.deviceId;if(!state.ws||state.ws.readyState!==WebSocket.OPEN||wsDeviceId!==deviceId){return false;}if(entry.sentAt&&Date.now()-entry.sentAt<1000)return true;const messageIds=[...entry.ids].map(Number).filter((id)=>Number.isInteger(id)&&id>0);if(!messageIds.length){clearTimeout(entry.retryTimer);pendingReadQueue.delete(roomId);return true;}try{state.ws.send(JSON.stringify({type:'message:read:bulk',roomId,messageIds}));entry.sentAt=Date.now();clearTimeout(entry.retryTimer);const sentAt=entry.sentAt;entry.retryTimer=setTimeout(()=>{const current=pendingReadQueue.get(roomId);if(current===entry&&entry.sentAt===sentAt){entry.sentAt=0;flushPendingReads(roomId,entry.deviceId);}},1500);return true;}catch{entry.sentAt=0;clearTimeout(entry.retryTimer);entry.retryTimer=null;return false;}}
function flushPendingReads(roomId=state.roomId,deviceId=activeChatDeviceId){return window.FPReadState178?.flushPending?.(roomId,deviceId)??flushPendingReadsWorker178(roomId,deviceId);}
function queueReceivedMessageIds(roomId,deviceId,messageIds){if(!roomId||!deviceId||!Array.isArray(messageIds)||!messageIds.length)return;const ids=messageIds.map(Number).filter((id)=>Number.isSafeInteger(id)&&id>0);if(!ids.length)return;if(!pendingReceivedQueue.has(roomId))pendingReceivedQueue.set(roomId,{deviceId,ids:new Set()});const entry=pendingReceivedQueue.get(roomId);entry.deviceId=deviceId;ids.forEach((id)=>entry.ids.add(id));}
function clearReceivedMessageIds(roomId,messageIds){const entry=pendingReceivedQueue.get(roomId);if(!entry||!Array.isArray(messageIds))return;messageIds.map(Number).filter((id)=>Number.isSafeInteger(id)&&id>0).forEach((id)=>entry.ids.delete(id));if(!entry.ids.size)pendingReceivedQueue.delete(roomId);}
function flushPendingReceived(roomId=state.roomId,deviceId=activeChatDeviceId){if(!roomId||!deviceId)return false;const entry=pendingReceivedQueue.get(roomId);if(!entry?.ids?.size)return true;const ws=state.ws;if(!ws||ws.readyState!==WebSocket.OPEN||ws.deviceId!==deviceId)return false;const messageIds=[...entry.ids].map(Number).filter((id)=>Number.isSafeInteger(id)&&id>0);if(!messageIds.length){pendingReceivedQueue.delete(roomId);return true;}try{const payload=messageIds.length===1?{type:'message:received',roomId,messageId:messageIds[0]}:{type:'message:received:bulk',roomId,messageIds};ws.send(JSON.stringify(payload));pendingReceivedQueue.delete(roomId);return true;}catch{return false;}}
const receiptHttp2011=new Map();
function flushReceivedWithoutSwitch2011(roomId,deviceId){
  if(receiptHttp2011.has(roomId)||!navigator.onLine)return;
  const entry=pendingReceivedQueue.get(roomId);
  if(!entry||entry.deviceId!==deviceId||!entry.ids.size)return;
  const ids=[...entry.ids].slice(0,500);let success=false;
  const request=fetch(`/api/rooms/${encodeURIComponent(roomId)}/received`,{method:'POST',cache:'no-store',
    headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(ROOM_SYNC_REQUEST_TIMEOUT_MS),
    body:JSON.stringify({deviceId,messageIds:ids})}).then(r=>{
      if(r.ok&&pendingReceivedQueue.get(roomId)===entry){clearReceivedMessageIds(roomId,ids);success=true;}
    }).catch(()=>{}).finally(()=>{
      if(receiptHttp2011.get(roomId)===request)receiptHttp2011.delete(roomId);
      if(success&&pendingReceivedQueue.get(roomId)===entry&&entry.ids.size)flushReceivedWithoutSwitch2011(roomId,deviceId);
    });
  receiptHttp2011.set(roomId,request);
}
function markMessagesReceived(roomId,deviceId,messageIds){
  if(!roomId||!deviceId||!Array.isArray(messageIds)||!messageIds.length)return false;
  queueReceivedMessageIds(roomId,deviceId,messageIds);
  const flushed=flushPendingReceived(roomId,deviceId);
  if(!flushed){
    if(deviceId!==getSessionDeviceId())flushReceivedWithoutSwitch2011(roomId,deviceId);
    else ensureWsConnected(deviceId).then(()=>{flushPendingReceived(roomId,deviceId);}).catch(()=>{});
  }
  return flushed;
}
function markIncomingMessagesRead(roomId,deviceId,messageIds){if(!roomId||!deviceId||!Array.isArray(messageIds)||!messageIds.length)return false;const ids=[...new Set(messageIds.map(Number).filter((id)=>Number.isInteger(id)&&id>0))];if(!ids.length)return false;queueReadIds(roomId,deviceId,ids);const flushed=flushPendingReads(roomId,deviceId);if(!flushed&&deviceId===getSessionDeviceId()){ensureWsConnected(deviceId).then(()=>{flushPendingReads(roomId,deviceId);}).catch(()=>{});}return flushed;}function formatUnreadLabel(count){if(count===1)return '1 новое сообщение ↓';if(count>=2&&count<=4)return `${count} новых сообщения ↓`;return `${count} новых сообщений ↓`;}
function renderNewMessagesPill(count){const pill=document.getElementById('newMessagesPill');if(!pill)return;const unreadCount=Number(count)||0;if(isMessagesAtBottom()){pill.classList.add('hidden');pill.textContent='';return;}pill.textContent=unreadCount>0?formatUnreadLabel(unreadCount):'Вниз ↓';pill.classList.remove('hidden');}
function recomputePendingUnread(){const unreadEls=[...document.querySelectorAll('.bubble-wrap[data-incoming="1"][data-read="0"]')];pendingIncomingReadIds=unreadEls.map(el=>Number(el.dataset.messageId||el.dataset.id)).filter(id=>Number.isInteger(id)&&id>0);pendingIncomingReadIds=[...new Set(pendingIncomingReadIds)];return pendingIncomingReadIds.length;}
function markReplyTargetRead(messageId){markMessageRead(messageId);}
function updateUnreadIndicators(){window.FPExpressions221?.updateBadge();const box=document.getElementById('messages');if(!box||!state.roomId)return;const loadedCount=recomputePendingUnread();const unloadedCount=activeChatHistory?.roomId===state.roomId?Math.max(0,Number(activeChatHistory.unloadedUnreadCount)||0):0;const count=loadedCount+unloadedCount;const atBottom=isMessagesAtBottom();const visibleCount=unloadedCount>0?count:(atBottom?0:loadedCount);syncUnreadDivider(box);renderNewMessagesPill(visibleCount);upsertChat(state.roomId,{unread:visibleCount});renderChats();updateUnreadPresentation();}
function observeUnreadMessage(el){if(initialMessagesScrollPending||!el||!unreadVisibleObserver)return;if(el.dataset.incoming!=='1'||el.dataset.read!=='0')return;unreadVisibleObserver.observe(el);}
function resumeUnreadObservation(box){initialMessagesScrollPending=false;if(!box||!unreadVisibleObserver)return;unreadVisibleObserver.disconnect();box.querySelectorAll('.bubble-wrap[data-incoming="1"][data-read="0"]').forEach((el)=>observeUnreadMessage(el));}
function admitVisibleMessageRead178(entry,box){
  const el=entry?.target;
  if(initialMessagesScrollPending||document.visibilityState!=='visible'||!state.roomId||!activeChatDeviceId)return false;
  if(!entry?.isIntersecting||!el||document.getElementById('messages')!==box||!box.contains(el)||!el.isConnected)return false;
  if(el.dataset.incoming!=='1'||el.dataset.read==='1')return false;
  markMessageRead(el.dataset.messageId||el.dataset.id);
  unreadVisibleObserver?.unobserve(el);
  return true;
}
const FPReadState178=Object.freeze({admitVisible:admitVisibleMessageRead178,flushPending:flushPendingReadsWorker178});
window.FPReadState178=FPReadState178;
function markMessageRead(messageId){const id=Number(messageId);if(!id||!state.roomId||!activeChatDeviceId)return;if(document.visibilityState!=='visible')return;const box=document.getElementById('messages');const msgEl=box?.querySelector(`.msg[data-message-id="${id}"], .msg[data-id="${id}"]`);if(!msgEl)return;if(msgEl.dataset.incoming!=='1')return;if(msgEl.dataset.read==='1')return;noteUnreadEvent(state.roomId);msgEl.dataset.read='1';rememberMessageStatus(state.roomId,id,'read');unreadVisibleObserver?.unobserve(msgEl);pendingIncomingReadIds=pendingIncomingReadIds.filter((x)=>Number(x)!==id);markIncomingMessagesRead(state.roomId,activeChatDeviceId,[id]);recomputePendingUnread();updateUnreadIndicators();updateReplyComposerBar();}
function waitForNextAnimationFrame(){return new Promise((resolve)=>requestAnimationFrame(resolve));}
const INITIAL_MEDIA_LAYOUT_WAIT_MS=1500;
async function waitForInitialMediaLayout(box){
  const diagnostic186=window.FPRuntime169?.loading,trace186=diagnostic186?.roomToken(window.FPRoomContext170?.current?.());
  diagnostic186?.step(trace186,'layout-wait-start');
  const deadline=Date.now()+INITIAL_MEDIA_LAYOUT_WAIT_MS;
  while(pendingMediaThumbLoads>0&&Date.now()<deadline)await waitForNextAnimationFrame();
  diagnostic186?.step(trace186,'layout-thumbs-wait-end',pendingMediaThumbLoads);
  for(let i=0;i<2;i++)await waitForNextAnimationFrame();
  if(!box)return;
  const images=[...box.querySelectorAll('.media-thumb')].filter((img)=>img.currentSrc||img.src);
  if(images.length){
    const waitForImage=(img)=>{
      if(img.complete)return typeof img.decode==='function'?img.decode().catch(()=>{}):Promise.resolve();
      return new Promise((resolve)=>{
        let settled=false;
        const done=()=>{if(settled)return;settled=true;img.removeEventListener('load',done);img.removeEventListener('error',done);resolve();};
        img.addEventListener('load',done,{once:true});
        img.addEventListener('error',done,{once:true});
        setTimeout(done,250);
      });
    };
    await Promise.race([
      Promise.all(images.map(waitForImage)),
      new Promise((resolve)=>setTimeout(resolve,250))
    ]);
  }
  for(let i=0;i<2;i++)await waitForNextAnimationFrame();
  diagnostic186?.step(trace186,'layout-wait-end');
}
function isCurrentMessagesBox(box){return Boolean(box&&document.getElementById('messages')===box&&activeChatHistory?.roomId===state.roomId);}
function getFirstUnreadMessageElement(box){return box?.querySelector('.bubble-wrap[data-incoming="1"][data-read="0"]')||null;}
function resetUnreadDividerSession(roomId=null){if(unreadDividerOutgoingObserver){unreadDividerOutgoingObserver.disconnect();unreadDividerOutgoingObserver=null;}unreadDividerSession={roomId:roomId?String(roomId):null,messageId:null,dismissed:false};}
function getUnreadDividerAnchorElement(box){const roomKey=String(state.roomId||'');if(!box||!roomKey||unreadDividerSession.roomId!==roomKey||!unreadDividerSession.messageId)return null;const id=String(unreadDividerSession.messageId);return [...box.querySelectorAll('.bubble-wrap.msg[data-message-id], .bubble-wrap.msg[data-id]')].find((el)=>String(el.dataset.messageId||el.dataset.id||'')===id)||null;}
function dismissUnreadDivider(box=document.getElementById('messages')){const roomKey=String(state.roomId||'');if(roomKey)unreadDividerSession={roomId:roomKey,messageId:null,dismissed:true};box?.querySelector('.new-messages-divider')?.remove();}
function syncUnreadDivider(box=document.getElementById('messages')){
  if(!box)return;
  const roomKey=String(state.roomId||'');
  if(!roomKey){box.querySelector('.new-messages-divider')?.remove();return;}
  if(unreadDividerSession.roomId!==roomKey)resetUnreadDividerSession(roomKey);
  const current=box.querySelector('.new-messages-divider');
  if(unreadDividerSession.dismissed){current?.remove();return;}
  let target=getUnreadDividerAnchorElement(box);
  if(!target&&!unreadDividerSession.messageId){
    const firstUnread=getFirstUnreadMessageElement(box);
    const targetId=Number(activeChatHistory?.firstUnreadMessageId);
    const serverTarget=(Number.isSafeInteger(targetId)&&targetId>0?getViewStateMessageElement(box,{anchorMessageId:targetId}):null);
    const hasUnloadedUnread=activeChatHistory?.roomId===roomKey&&Number(activeChatHistory.unloadedUnreadCount)>0;
    target=firstUnread||serverTarget||(hasUnloadedUnread&&!window.FPHistory174?box.querySelector('.bubble-wrap.msg[data-message-id]'):null);
    const messageId=target?.dataset?.messageId||target?.dataset?.id;
    if(messageId!==undefined&&messageId!==null&&String(messageId)!=='')unreadDividerSession.messageId=String(messageId);
  }
  if(!target){if(window.FPHistory174)current?.remove();return;}
  const divider=current||document.createElement('div');
  divider.className='new-messages-divider';
  divider.setAttribute('role','separator');
  divider.setAttribute('aria-label','Новые сообщения');
  if(!divider.firstElementChild)divider.innerHTML='<span>Новые сообщения</span>';
  if(divider.nextElementSibling!==target)box.insertBefore(divider,target);
}
function getViewStateMessageElement(box,viewState){const anchorId=viewState?.anchorMessageId;if(!box||anchorId==null)return null;return [...box.querySelectorAll('.msg[data-message-id]')].find(node=>node.dataset.messageId===String(anchorId))||null;}
// The existing scroll owner accepts an authorised group feed as well as a
// room feed. Group checkpoints are local-only until a group view-state API exists.
function isCurrentGroupScrollBox(box,room){
  const view=window.FPGroups230?.scrollContext();
  return !!view&&view.feed===box&&room==='group230:'+view.id;
}
const isGroupScrollBox=box=>!!box?.matches?.('.fp-g230-feed');
const groupScrollRows=box=>Array.from(box.querySelectorAll(':scope > .fp-g230-message[data-message230]'));
const scrollCoordinator={phase:'idle',roomId:null,box:null,generation:0,pendingBottom:false,
  isOpening(box=this.box){return this.phase==='opening'&&(!box||box===this.box);},
  write(box,top,behavior='auto',reason='position'){if(!isCurrentMessagesBox(box)&&!(this.box===box&&isCurrentGroupScrollBox(box,this.roomId)))return false;const max=Math.max(0,box.scrollHeight-box.clientHeight);const next=Math.max(0,Math.min(Number(top)||0,max));if(behavior==='smooth')box.scrollTo({top:next,behavior:'smooth'});else box.scrollTop=next;this.positionState?.afterWrite(box,behavior,reason);return true;},
  begin(box,roomId){this.stop();this.box=box;this.roomId=roomId;this.phase='opening';this.generation+=1;box.dataset.scrollPhase='opening';},
  beginGroup(box,roomId){if(!isCurrentGroupScrollBox(box,roomId))return;this.begin(box,roomId);},
  groupCheckpoint(box,memberId,remote=null){return this.box===box&&isCurrentGroupScrollBox(box,this.roomId)&&memberId?this.positionState?.select(this.roomId,memberId,remote):null;},
  applyGroupInitial(box,memberId,viewState,unreadId){
    if(this.box!==box||this.phase!=='opening'||!isCurrentGroupScrollBox(box,this.roomId)||!memberId)return false;
    const available=groupScrollRows(box),wanted=Number(viewState?.anchorMessageId);
    const exact=available.find(n=>Number(n.dataset.message230)===wanted);
    const target=exact||available.find(n=>Number(n.dataset.message230)>wanted);
    if(!viewState?.atBottom&&wanted>0&&target){
      this.write(box,box.scrollTop+target.getBoundingClientRect().top-box.getBoundingClientRect().top-(exact?(Number(viewState.anchorOffsetPx)||0):0),'auto');
    }else if(!viewState&&Number(unreadId)>0){
      const unread=available.find(n=>Number(n.dataset.message230)>=Number(unreadId));
      if(unread)this.write(box,box.scrollTop+unread.getBoundingClientRect().bottom-box.getBoundingClientRect().top-box.clientHeight+8,'auto');
      else this.write(box,box.scrollHeight,'auto');
    }else this.write(box,box.scrollHeight,'auto');
    this.phase='ready';delete box.dataset.scrollPhase;
    this.positionState?.attach(box,this.roomId,memberId);
    if(this.pendingBottom){this.pendingBottom=false;this.navigateBottom(box);}
    return true;
  },
  stopGroup(box){if(this.box===box&&isGroupScrollBox(box))this.stop();},
  async applyInitial(viewState){
    const generation=this.generation;
    if(this.phase!=='opening')return 'cancelled';
    await waitForInitialMediaLayout(this.box);
    if(this.phase!=='opening'||generation!==this.generation||!isCurrentMessagesBox(this.box))return 'cancelled';
    const box=this.box;
    const anchoredUnread=getUnreadDividerAnchorElement(box);
    const firstUnread=getFirstUnreadMessageElement(box);
    const targetId=Number(activeChatHistory?.firstUnreadMessageId);
    const serverUnreadTarget=(Number.isSafeInteger(targetId)&&targetId>0?getViewStateMessageElement(box,{anchorMessageId:targetId}):null);
    const divider=box.querySelector('.new-messages-divider');
    const hasUnreadState=Number(activeChatHistory?.unreadCount)>0||Number(activeChatHistory?.unloadedUnreadCount)>0;
    const unreadTarget=anchoredUnread||firstUnread||serverUnreadTarget||(hasUnreadState?divider:null);
    let mode='bottom';
    if(viewState?.atBottom){this.write(box,box.scrollHeight,'auto');}
    else if(Number(viewState?.anchorMessageId)>0){const wanted=Number(viewState.anchorMessageId);const available=Array.from(box.querySelectorAll('.msg[data-message-id]')).filter(n=>Number(n.dataset.messageId)>0);const exact=getViewStateMessageElement(box,viewState);const target=exact||available.find(n=>Number(n.dataset.messageId)>=wanted)||available.at(-1);if(target){this.write(box,box.scrollTop+target.getBoundingClientRect().top-box.getBoundingClientRect().top-(exact?(Number(viewState.anchorOffsetPx)||0):0),'auto');mode='restored';}else this.write(box,box.scrollHeight,'auto');}
    else if(unreadTarget){
      const rect=unreadTarget.getBoundingClientRect();
      const boxRect=box.getBoundingClientRect();
      this.write(box,box.scrollTop+rect.bottom-boxRect.top-box.clientHeight+8,'auto');
      mode='unread-first-bottom';
    }else if(!activeChatHistory?.unreadCount&&!activeChatHistory?.unloadedUnreadCount){
      if(viewState?.atBottom){
        this.write(box,box.scrollHeight,'auto');
        mode='bottom';
      }else{
        const target=getViewStateMessageElement(box,viewState);
        if(target){
          const rect=target.getBoundingClientRect();
          const boxRect=box.getBoundingClientRect();
          const offset=Number(viewState?.anchorOffsetPx)||0;
          this.write(box,box.scrollTop+rect.top-boxRect.top-offset,'auto');
          mode='restored';
        }else this.write(box,box.scrollHeight,'auto');
      }
    }else this.write(box,box.scrollHeight,'auto');
    this.phase='ready';
    delete box.dataset.scrollPhase;
    this.positionState?.attach(box,this.roomId,activeChatDeviceId);
    if(this.pendingBottom){this.pendingBottom=false;this.navigateBottom(box);}
    initialMessagesScrollPending=false;
    resumeUnreadObservation(box);
    updateUnreadIndicators();
    updateReplyComposerBar();
    return mode;
  },
  stop(){this.positionState?.detach();this.generation+=1;if(this.box)delete this.box.dataset.scrollPhase;this.phase='idle';this.roomId=null;this.box=null;this.pendingBottom=false;},
  requestBottom(box=this.box){if((!isCurrentMessagesBox(box)&&!(this.box===box&&isCurrentGroupScrollBox(box,this.roomId)))||this.phase==='opening')return;if(this.positionState?.interacting()||this.positionState?.mode()==='READ_HISTORY')return;if(isGroupScrollBox(box)?window.FPGroups230?.scrollContext()?.hasNewer:activeChatHistory?.hasNewer||activeChatHistory?.localNewer174)return;this.write(box,box.scrollHeight,'auto','layout');},
  navigateBottom(box=this.box){if(!isCurrentMessagesBox(box)&&!(this.box===box&&isCurrentGroupScrollBox(box,this.roomId)))return;if(this.phase==='opening'){this.pendingBottom=true;return;}if(isGroupScrollBox(box)&&window.FPGroups230?.scrollContext()?.hasNewer){void window.FPGroups230.historyBottom();return;}const ticket=this.positionState?.navigate(box);if(!isGroupScrollBox(box)&&(activeChatHistory?.hasNewer||activeChatHistory?.localNewer174)&&window.FPHistory174){void window.FPHistory174.jump().then(()=>{if(this.positionState?.ticket()!==ticket)return;if(!activeChatHistory?.hasNewer&&!activeChatHistory?.localNewer174)this.positionState?.finishNavigation(box,ticket);else this.positionState?.cancelNavigation(box,ticket);});}else{this.write(box,box.scrollHeight,'auto');this.positionState?.finishNavigation(box,ticket);}},
  focus(target,behavior='smooth',topGap=8,explicit=true){const box=this.box||target?.closest?.('#messages');if(!target||!box||this.isOpening())return false;const boxRect=box.getBoundingClientRect();const rect=target.getBoundingClientRect();if(explicit)this.positionState?.navigate(box);const written=this.write(box,box.scrollTop+rect.top-boxRect.top-topGap,behavior);if(explicit&&(behavior!=='smooth'||Math.abs(box.scrollTop-(Math.max(0,Math.min(box.scrollHeight-box.clientHeight,box.scrollTop+rect.top-boxRect.top-topGap))))<=1))this.positionState?.finishNavigation(box);return written;},
  preservePrepend(box,beforeTop,beforeHeight,loaderHeight=0){if((!isCurrentMessagesBox(box)&&!(this.box===box&&isCurrentGroupScrollBox(box,this.roomId)))||this.phase==='opening')return;this.write(box,beforeTop+box.scrollHeight-beforeHeight+loaderHeight,'auto');}
};
window.FPScroll173=scrollCoordinator;
scrollCoordinator.positionState=window.FPScrollState190?.create(scrollCoordinator,{storage:localStorage,writer:crypto.randomUUID(),eventRoot:window,documentBody:document.body,ResizeObserver:window.ResizeObserver,MutationObserver:window.MutationObserver,rows:box=>isGroupScrollBox(box)?groupScrollRows(box):Array.from(box.querySelectorAll('.bubble-wrap.msg[data-message-id]')),idOf:n=>Number(n.dataset.message230||n.dataset.messageId),shouldSync:()=>true,isCurrent:(box,room)=>isCurrentGroupScrollBox(box,room)||isCurrentMessagesBox(box)&&String(state.roomId)===String(room),isBottom:box=>isGroupScrollBox(box)?!window.FPGroups230?.scrollContext()?.hasNewer&&box.scrollTop+box.clientHeight>=box.scrollHeight-40:isMessagesAtBottom(box),hasNewer:()=>isGroupScrollBox(scrollCoordinator.box)?!!window.FPGroups230?.scrollContext()?.hasNewer:Boolean(activeChatHistory?.hasNewer||activeChatHistory?.localNewer174),request:(room,device,p,keepalive)=>String(room).startsWith('group230:')?window.FPGroups230?.saveViewState(room.slice(9),device,p):fetch('/api/rooms/'+encodeURIComponent(room)+'/view-state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:device,...p}),keepalive})});
window.addEventListener('online',()=>scrollCoordinator.positionState?.retry());
const registerScrollOwner173=()=>{
  try{window.FPRuntime?.registerOwner?.('scroll173',{role:'message-scroll-owner',mode:'active-owner',publicOwner:'FPScroll173'});}catch{}
};
registerScrollOwner173();
window.addEventListener?.('fpchat:boot-ready',registerScrollOwner173,{once:true,passive:true});
function scrollMessagesToBottom(box){scrollCoordinator.requestBottom(box);}
function scrollToFirstUnread(box=document.getElementById('messages')){const firstUnread=getFirstUnreadMessageElement(box);return Boolean(firstUnread&&scrollCoordinator.focus(firstUnread,'auto',8));}

let viewStateSaveTimer=null;
function getFirstVisibleMessageAnchor(box){if(!box)return null;const messages=[...box.querySelectorAll('.msg[data-message-id]')];if(!messages.length)return null;const boxTop=box.getBoundingClientRect().top;let fallback=null;for(const el of messages){const rect=el.getBoundingClientRect();const raw=el.dataset.messageId||el.dataset.id;const numeric=Number(raw);const id=Number.isInteger(numeric)&&numeric>0?numeric:raw;if(!id)continue;if(!fallback)fallback={anchorMessageId:id,anchorOffsetPx:Math.round(rect.top-boxTop)};if(rect.bottom>=boxTop){return {anchorMessageId:id,anchorOffsetPx:Math.round(rect.top-boxTop)};}}return fallback;}
// Compatibility entry points; only FPScroll173 commits user intent.
function scheduleViewStateSave(){}
async function saveViewStateNow({keepalive=false}={}){scrollCoordinator.positionState?.flush(keepalive);}
let lastLifecycleViewStateSaveAt=0;
function saveViewStateForLifecycle(){if(!scrollCoordinator.isOpening())scrollCoordinator.positionState?.flush(true);}
function restoreMessagesViewState(box,viewState){const target=getViewStateMessageElement(box,viewState);if(!target||!isCurrentMessagesBox(box)||scrollCoordinator.isOpening())return false;const offset=Number(viewState?.anchorOffsetPx)||0;const boxTop=box.getBoundingClientRect().top;const targetTop=target.getBoundingClientRect().top;return scrollCoordinator.write(box,box.scrollTop+targetTop-boxTop-offset,'auto');}
async function applyInitialMessagesScroll(box,viewState){
  if(!isCurrentMessagesBox(box))return 'cancelled';
  scrollCoordinator.begin(box,state.roomId);
  activeChatHistory.viewState=viewState||null;
  return scrollCoordinator.applyInitial(viewState||null);
}

function getHistoryMessageId(message){const id=Number(message?.id);return Number.isSafeInteger(id)&&id>0?id:null;}
function setHistoryLoader(loading,message=''){const loader=document.getElementById('historyLoader');if(!loader)return;loader.textContent=loading?'Загрузка истории…':message;loader.classList.toggle('hidden',!loading&&!message);}
function rebuildDateSeparators(box){if(!box)return;box.querySelectorAll('.date-sep').forEach((separator)=>separator.remove());let lastDayKey='';const messages=[...box.querySelectorAll('.bubble-wrap.msg[data-message-id]')];for(const message of messages){const dayKey=getLocalDayKey(message.dataset.createdAt);if(!dayKey||dayKey===lastDayKey)continue;const separator=document.createElement('div');separator.className='date-sep';separator.textContent=formatDateSeparator(message.dataset.createdAt);box.insertBefore(separator,message);lastDayKey=dayKey;}box.dataset.lastDayKey=lastDayKey;}
function refreshReplyBlocks(box){if(!box)return;box.querySelectorAll('.reply-block[data-reply-message-id]').forEach((block)=>{const meta=getMessageReplyMeta(block.dataset.replyMessageId);const author=block.querySelector('.reply-block-author');const preview=block.querySelector('.reply-block-preview');if(author)author.textContent=meta.author||'Неизвестно';if(preview)preview.textContent=meta.preview||'Сообщение недоступно';});}
let messageStoreReplyRefreshQueued=false;
window.addEventListener('fpchat:message-store172-changed',(event)=>{
  const roomId=String(event?.detail?.roomId||'');
  if(!roomId||roomId!==String(state.roomId||''))return;
  if(messageStoreReplyRefreshQueued)return;
  messageStoreReplyRefreshQueued=true;
  queueMicrotask(()=>{
    messageStoreReplyRefreshQueued=false;
    if(roomId!==String(state.roomId||''))return;
    const box=document.getElementById('messages');
    if(box)refreshReplyBlocks(box);
    const draft=state.drafts?.[roomId];
    if(draft?.replyTo?.messageId)draft.replyTo=getMessageReplyMeta(draft.replyTo.messageId);
    updateReplyComposerBar();
  });
},{passive:true});
async function appendOlderMessages(box,messages,deviceId,history){const view=captureRoomView170();const known=new Set(history.loadedMessageIds||[]);const unique=[];for(const message of Array.isArray(messages)?messages:[]){const id=getHistoryMessageId(message);if(!id||known.has(id))continue;known.add(id);unique.push({...message,status:getEffectiveMessageStatus(history.roomId,message)});}if(!unique.length)return{added:0,unreadCount:0,beforeTop:box.scrollTop,beforeHeight:box.scrollHeight};const scratch=document.createElement('div');for(const message of unique){if(activeChatHistory!==history||state.roomId!==history.roomId)return{added:0,unreadCount:0,beforeTop:box.scrollTop,beforeHeight:box.scrollHeight};const text=await decryptText(message.iv,message.ciphertext,view.key).catch(()=> '[cannot decrypt]');if(!isRoomViewCurrent170(view)||activeChatHistory!==history)return{added:0,unreadCount:0,beforeTop:box.scrollTop,beforeHeight:box.scrollHeight};appendMessage(scratch,message,text,message.sender_device_id===deviceId,false);}if(activeChatHistory!==history||state.roomId!==history.roomId||document.getElementById('messages')!==box)return{added:0,unreadCount:0,beforeTop:box.scrollTop,beforeHeight:box.scrollHeight};const beforeTop=box.scrollTop;const beforeHeight=box.scrollHeight;const fragment=document.createDocumentFragment();while(scratch.firstChild)fragment.appendChild(scratch.firstChild);const firstMessage=box.querySelector('.bubble-wrap.msg[data-message-id]');box.insertBefore(fragment,firstMessage||null);history.loadedMessageIds=known;rebuildDateSeparators(box);refreshReplyBlocks(box);unique.forEach((message)=>{const element=findMessageElement(message.id);if(element)observeUnreadMessage(element);});const receivedIds=unique.filter((message)=>message.sender_device_id!==deviceId&&message.status==='sent').map((message)=>Number(message.id));if(receivedIds.length)markMessagesReceived(history.roomId,deviceId,receivedIds);const unreadCount=unique.filter((message)=>message.sender_device_id!==deviceId&&message.status!=='read').length;return{added:unique.length,unreadCount,beforeTop,beforeHeight};}
async function loadOlderMessages(){if(window.FPHistory174)return FPHistory174.load('older');const history=activeChatHistory;const box=document.getElementById('messages');if(!history||!box||history.roomId!==state.roomId||history.loading||!history.hasMore)return false;const cursor=Number(history.nextCursor);if(!Number.isSafeInteger(cursor)||cursor<=0){history.hasMore=false;return false;}history.loading=true;setHistoryLoader(true);try{const persisted=STORAGE.get(STORAGE.roomState(history.roomId));const deviceId=persisted?.deviceId||history.deviceId;const params=new URLSearchParams({deviceId:String(deviceId),limit:String(CHAT_HISTORY_PAGE_SIZE),before:String(cursor)});const response=await fetch(`/api/rooms/${encodeURIComponent(history.roomId)}/messages?${params.toString()}`,{cache:'no-store'});if(!response.ok)throw new Error(`history request failed: ${response.status}`);const data=await response.json().catch(()=>null);if(!data||!Array.isArray(data.messages))throw new Error('invalid history response');if(activeChatHistory!==history||state.roomId!==history.roomId)return false;const result=await appendOlderMessages(box,data.messages,deviceId,history);if(activeChatHistory!==history||state.roomId!==history.roomId)return false;const previousCursor=cursor;const next=Number(data.nextCursor);const cursorAdvanced=Number.isSafeInteger(next)&&next>0&&next<previousCursor;const serverHasMore=typeof data.hasMore==='boolean'?data.hasMore:data.messages.length>=CHAT_HISTORY_PAGE_SIZE;history.nextCursor=cursorAdvanced?next:null;history.oldestMessageId=cursorAdvanced?next:(history.oldestMessageId||null);history.hasMore=Boolean(serverHasMore&&cursorAdvanced&&data.messages.length);const loader=document.getElementById('historyLoader');const loaderHeight=loader&&!loader.classList.contains('hidden')?loader.getBoundingClientRect().height:0;setHistoryLoader(false);if(result.added>0||loaderHeight>0){const afterHeight=box.scrollHeight;scrollCoordinator.preservePrepend(box,result.beforeTop,result.beforeHeight,loaderHeight);if(result.added>0)scheduleViewStateSave();}history.unloadedUnreadCount=Math.max(0,history.unloadedUnreadCount-result.unreadCount);updateUnreadIndicators();if(!result.added&&!cursorAdvanced)history.hasMore=false;return result.added>0;}catch(error){if(activeChatHistory===history)setHistoryLoader(false);console.warn('Failed to load older messages',error);return false;}finally{if(activeChatHistory===history)history.loading=false;}}
async function loadHistoryUntilMessage(messageId){if(window.FPHistory174)return FPHistory174.jump(Number(messageId));const view=captureRoomView170();const wanted=Number(messageId);if(!Number.isSafeInteger(wanted)||wanted<=0)return null;let target=findMessageElement(wanted);while(!target&&activeChatHistory?.roomId===state.roomId&&activeChatHistory.hasMore){const cursorBefore=activeChatHistory.nextCursor;const added=await loadOlderMessages();if(!isRoomViewCurrent170(view))return null;target=findMessageElement(wanted);if(!added&&activeChatHistory.nextCursor===cursorBefore)break;}return target;}

function autoResizeMessageInput(input){if(!input)return;const lineHeight=parseFloat(getComputedStyle(input).lineHeight)||22;const maxHeight=lineHeight*4;input.style.height=`${lineHeight}px`;const nextHeight=Math.min(input.scrollHeight,maxHeight);input.style.height=`${Math.max(lineHeight,nextHeight)}px`;input.style.overflowY=input.scrollHeight>maxHeight?'auto':'hidden';}
const boundComposerForms177=new WeakSet();
function bindComposerForm177(form=document.getElementById('sendForm'),roomId=state.roomId){
  if(!form||boundComposerForms177.has(form))return Boolean(form);
  const input=form.querySelector('#msgInput');
  const boundRoomId=String(roomId||'');
  if(!input||!boundRoomId)return false;
  boundComposerForms177.add(form);
  input.addEventListener('input',()=>{
    FPComposer177.syncUI(form);
    autoResizeMessageInput(input);
    FPComposer177.queueDraftInput({roomId:boundRoomId,input});
    renderChats();
  });
  input.addEventListener('keydown',(e)=>{
    // IME / keyboard suggestion confirmation must never submit a draft.
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='Enter'&&!e.shiftKey){
      e.preventDefault();
      form.requestSubmit();
    }
  });
  return true;
}
const FPComposer177=Object.freeze({
  syncUI(form=document.getElementById('sendForm')){
    return window.FPVoice?.syncComposer?.(form);
  },
  bind(form=document.getElementById('sendForm'),roomId=state.roomId){
    return bindComposerForm177(form,roomId);
  },
  queueDraftInput({roomId,input}={}){
    if(!roomId||!input)return false;
    if(window.FPForward214?.captureInput(roomId,input))return true;
    const draft=ensureDraftState(roomId);
    draft.text=input.value;
    scheduleDraftSave(roomId);
    return true;
  },
  syncReplyMode({bar=document.getElementById('replyComposerBar'),reply=null,onCancel=null}={}){
    if(!bar)return false;
    if(!reply){
      bar.classList.add('hidden');
      bar.innerHTML='';
      return true;
    }
    bar.classList.remove('hidden');
    bar.innerHTML=`<div class="reply-composer-content"><div class="reply-composer-author"></div><div class="reply-composer-preview"></div></div><button class="reply-composer-close" type="button" aria-label="Отменить ответ">×</button>`;
    bar.querySelector('.reply-composer-author').textContent=reply.author||'Неизвестно';
    bar.querySelector('.reply-composer-preview').textContent=reply.preview||'Сообщение недоступно';
    const close=bar.querySelector('.reply-composer-close');
    if(close)close.onclick=typeof onCancel==='function'?onCancel:null;
    return true;
  },
  enterEditMode({input=document.getElementById('msgInput'),originalText='',onCancel=null}={}){
    const form=input?.closest('#sendForm');
    const view=form?.closest('.chat-view');
    if(!input||!form||!view)return false;
    view.classList.add('fp-editing-message');
    let bar=document.getElementById('editComposerBar');
    if(!bar){
      bar=document.createElement('div');
      bar.id='editComposerBar';
      bar.className='edit-composer-bar';
      bar.innerHTML='<div class="edit-composer-accent"></div><div class="edit-composer-content"><div class="edit-composer-title">Редактирование сообщения</div><div class="edit-composer-preview"></div></div><button type="button" class="edit-composer-close" aria-label="Отменить редактирование">×</button>';
      form.parentNode.insertBefore(bar,form);
    }
    const preview=bar.querySelector('.edit-composer-preview');
    if(preview)preview.textContent=String(originalText||'');
    const close=bar.querySelector('.edit-composer-close');
    if(close)close.onclick=typeof onCancel==='function'?onCancel:null;
    input.value=String(originalText||'');
    autoResizeMessageInput(input);
    FPComposer177.syncUI(form);
    return true;
  },
  syncEditInput(input=document.getElementById('msgInput')){
    if(!input)return false;
    autoResizeMessageInput(input);
    FPComposer177.syncUI(input.closest('#sendForm'));
    return true;
  },
  exitEditMode({input=document.getElementById('msgInput'),snapshot=null,restoreDraft=true,focus=false}={}){
    const view=input?.closest('.chat-view')||document.querySelector('.chat-view');
    view?.classList.remove('fp-editing-message');
    document.getElementById('editComposerBar')?.remove();
    if(!restoreDraft||!input||!snapshot)return true;
    input.value=snapshot.text||'';
    input.dispatchEvent(new Event('input',{bubbles:true}));
    autoResizeMessageInput(input);
    FPComposer177.syncUI(input.closest('#sendForm'));
    if(focus){
      try{input.focus({preventScroll:true});}catch{input.focus();}
    }
    return true;
  },
  applyRestoredDraft({input,draft,text='',replyTo=null}={}){
    if(!input||!draft||!input.isConnected)return false;
    draft.text=text;
    if(!window.FPForward214?.restoreInput(input)&&!window.FPForward214?.hasDraft(state.roomId))input.value=text;
    draft.replyTo=replyTo;
    autoResizeMessageInput(input);
    updateReplyComposerBar();
    renderChats();
    return true;
  }
});
window.FPComposer177=FPComposer177;
function bindReplySwipe230(w,bubble,adapter){
  const replyVisualView=window.FPReplySwipeVisual184;
  let replyVisual=null,swipeIcon=null;
  const resetReplyVisual=(animate=false)=>{
    if(replyVisual)replyVisualView.reset(replyVisual,animate);
    else if(swipeIcon){swipeIcon.style.opacity='';swipeIcon.style.transform='';}
  };
  const paintReplyVisual=(progress)=>{
    if(!swipeIcon&&progress===0)return;
    // Most messages are never swiped: do not add indicator DOM to every row.
    if(!swipeIcon){
      replyVisual=replyVisualView?.create();
      swipeIcon=replyVisual?.root||document.createElement('div');
      if(!replyVisual){swipeIcon.className='swipe-reply-icon';swipeIcon.textContent='↩';}
      w.appendChild(swipeIcon);
    }
    if(replyVisual)replyVisualView.update(replyVisual,progress,replyClaimed&&progress===1);
    else{
      swipeIcon.style.opacity=progress?String(Math.max(0.12,progress)):'';
      swipeIcon.style.transform=progress?`translateY(-50%) scale(${0.8+progress*0.2})`:'';
    }
  };
  let touchStartX=0,touchStartY=0,currentDx=0,tracking=false,replyActionLease=null,replyClaimed=false;
  let swipeRoomView=null,swipeResetTimer=null;
  const releaseReplySwipe=()=>{
    tracking=false;currentDx=0;replyClaimed=false;
    replyActionLease?.release?.();replyActionLease=null;
    swipeRoomView?.context?.signal?.removeEventListener('abort',cancelReplySwipe);
    swipeRoomView=null;
  };
  const cancelReplySwipe=()=>{
    releaseReplySwipe();
    clearTimeout(swipeResetTimer);swipeResetTimer=null;
    bubble.style.transform='';resetReplyVisual();
    w.classList.remove('swiping','swipe-reset');
  };
  const replyRowIsCurrent=()=>w.isConnected&&adapter.current(swipeRoomView);
  w.addEventListener('touchstart',(e)=>{
    cancelReplySwipe();
    if(e.target?.closest?.('.fp-reaction-pill188,.fp-checklist189,.fp-checklist-edit-toggle189,.fp-location194,.fp-g230-author-avatar,.fp-g230-author-line,.fp-g230-reaction,.fp-g230-receipt,.fp-g230-read-time,.fp-voice-waveform,.fp-voice-play,.fp-voice-speed,audio,video'))return;
    if(e.touches.length!==1||!bubble)return;
    if(window.FPGesture135&&FPGesture135.currentLayer(e,e.target)!=='chat')return;
    const t=e.touches[0];
    swipeRoomView=adapter.capture();
    if(!replyRowIsCurrent()){cancelReplySwipe();return;}
    swipeRoomView.context?.signal?.addEventListener('abort',cancelReplySwipe,{once:true});
    touchStartX=t.clientX;touchStartY=t.clientY;currentDx=0;tracking=true;
    replyActionLease=window.FPGesture135?.watchAction?.('message-reply-swipe',e,(reason)=>{
      if(reason==='end')return;
      cancelReplySwipe();
    })||null;
    if(!tracking)return;
    w.classList.remove('swipe-reset');w.classList.add('swiping');bubble.style.transform='';
  },{passive:true});
  w.addEventListener('touchmove',(e)=>{
    if(!tracking||!bubble)return;
    if(e.touches.length!==1||!replyRowIsCurrent()){cancelReplySwipe();return;}
    if(window.FPGesture135&&FPGesture135.currentLayer(e,e.target)!=='chat'){cancelReplySwipe();return;}
    const t=e.touches[0];
    const dx=t.clientX-touchStartX;
    const dy=t.clientY-touchStartY;
    if(Math.abs(dy)>Math.abs(dx)){cancelReplySwipe();return;}
    if(dx>=0){currentDx=0;bubble.style.transform='';paintReplyVisual(0);return;}
    currentDx=Math.max(-110,dx);
    if(!replyClaimed&&Math.abs(currentDx)>=SWIPE_REPLY_THRESHOLD){
      const claimed=replyActionLease?replyActionLease.claim():true;
      if(!claimed){cancelReplySwipe();return;}
      replyClaimed=true;
    }
    bubble.style.transform=`translateX(${currentDx}px)`;
    const progress=Math.min(1,Math.abs(currentDx)/SWIPE_REPLY_THRESHOLD);
    paintReplyVisual(progress);
  },{passive:true});
  const finishSwipe=(event)=>{
    if(!bubble)return;
    const allowed=event.type!=='touchcancel'&&replyRowIsCurrent()&&(!window.FPGesture135||FPGesture135.currentLayer(event,event.target)==='chat');
    const shouldReply=allowed&&tracking&&Math.abs(currentDx)>=SWIPE_REPLY_THRESHOLD&&(!window.FPGesture135||replyClaimed);
    w.classList.remove('swiping');w.classList.add('swipe-reset');
    bubble.style.transform='';resetReplyVisual(true);
    releaseReplySwipe();
    clearTimeout(swipeResetTimer);
    swipeResetTimer=setTimeout(()=>{w.classList.remove('swipe-reset');swipeResetTimer=null;},180);
    if(shouldReply){adapter.reply();navigator.vibrate?.(10);}
  };
  w.addEventListener('touchend',finishSwipe);
  w.addEventListener('touchcancel',finishSwipe);
}
window.FPBindReplySwipe230=bindReplySwipe230;
function composerMarkup230(group=false){
  const markup=`<form class='send composer' id='sendForm'><button class='composer-icon composer-attach' type='button' aria-label='Вложения'><svg viewBox='0 0 24 24' aria-hidden='true'><path d='M16.5 6.5l-7.8 7.8a3 3 0 104.2 4.2l8.1-8.1a5 5 0 10-7.1-7.1L5.6 11.6a7 7 0 109.9 9.9l6.4-6.4'/></svg></button><div class='composer-input-wrap'><textarea id='msgInput' placeholder='Сообщение' inputmode='text' spellcheck='true' autocorrect='on' autocapitalize='sentences' autocomplete='off'></textarea><button class='composer-emoji' type='button' aria-label='Emoji'><svg viewBox='0 0 24 24' aria-hidden='true'><circle cx='12' cy='12' r='9'/><path d='M8.5 10h.01M15.5 10h.01M8.5 14.5c1 1.2 2.1 1.8 3.5 1.8'/></svg></button></div><button id='sendBtn' class='btn-send composer-send' type='submit' disabled>➤</button><input id='mediaFileInput' type='file' accept='image/*,video/*' multiple hidden><input id='documentFileInput211' type='file' multiple hidden></form>`;
  return group?markup.replace("class='send composer'","class='send composer fp-g230-composer'").replace("id='sendForm'","id='groupSendForm230'").replace("id='msgInput'","id='groupMsgInput230' aria-label='Сообщение'").replace("id='sendBtn'","id='groupSendBtn230' aria-label='Отправить'").replace("id='mediaFileInput'","id='groupMediaInput230'").replace("id='documentFileInput211'","id='groupDocumentInput230'"):markup;
}
window.FPComposerMarkup230=composerMarkup230;
async function renderChatView(messages,deviceId,viewState=null){const view=captureRoomView170();resetUnreadDividerSession(state.roomId);messages=Array.isArray(messages)?messages:[];activeChatDeviceId=deviceId;pendingIncomingReadIds=[];initialMessagesScrollPending=true;messageCache.clear();if(unreadVisibleObserver){unreadVisibleObserver.disconnect();unreadVisibleObserver=null;}els.content.innerHTML=`<div class='chat-view'>${window.FPChatPresentation230.headerMarkup({title:state.roomNames[state.roomId]||`Комната ${shortId(state.roomId)}`,privateRoom:state.chats.some(c=>c.roomId===state.roomId&&c.mode206?.startsWith('private'))})}<div class='messages' id='messages'></div><button id='newMessagesPill' class='new-messages-pill hidden' type='button'></button><div id='replyComposerBar' class='reply-composer-bar hidden'></div>${composerMarkup230()}</div><div id='mediaPreviewRoot'></div>`;primeDraftComposer2202(view);window.FPExpressions221?.bind(document.getElementById('sendForm'),view); document.getElementById('backMob')?.addEventListener('click',()=>{if(window.FPExpressions221?.back())return;if(window.fpCommitChatBackTransition?.())return;showChatsList();}); document.getElementById('roomInfo191').onclick=()=>window.FPRoomMedia191?.open(view.roomId);window.FPProfiles206?.header(document.getElementById('roomInfo191'),view.roomId);window.FPExpressions221?.header(view);document.getElementById('reloadBtn').onclick=e=>void refreshOpenChat206(e.currentTarget,view,deviceId); document.getElementById('menuBtn').onclick=(e)=>{e.preventDefault();e.stopPropagation();const rect=e.currentTarget.getBoundingClientRect();showRoomMenu(state.roomId,rect.right,rect.bottom+6)};setupChatBackSwipe(document.querySelector('.chat-view'));const box=document.getElementById('messages');box.dataset.fpRoomMode2021=state.chats.find(c=>c.roomId===view.roomId)?.mode206||'';box.dataset.lastDayKey=''; unreadVisibleObserver=new IntersectionObserver((entries)=>{entries.forEach((entry)=>FPReadState178.admitVisible(entry,box));},{root:box,threshold:0.2}); const receivedIds=messages.filter((message)=>message.sender_device_id!==deviceId&&message.status==='sent').map((message)=>Number(message.id)).filter((id)=>Number.isSafeInteger(id)&&id>0); await FPWork174.each(messages,async m=>{appendDateSeparatorIfNeeded(box,m.created_at);const mine=m.sender_device_id===deviceId; const txt=await decryptMessage2011(view.roomId,m,view.key).catch(()=>"[cannot decrypt]"); if(!isRoomViewCurrent170(view))return; appendMessage(box,m,txt,mine,false);window.FPMessageStore172?.rememberPlaintext(view.roomId,m,view.key,txt);window.FPRuntime169?.loading?.step(window.FPRuntime169?.loading?.roomToken(view.context),'first-message-mounted');},{current:()=>isRoomViewCurrent170(view)});if(!isRoomViewCurrent170(view))return;window.FPRuntime169?.loading?.step(window.FPRuntime169?.loading?.roomToken(view.context),'text-ready',messages.length);if(receivedIds.length)markMessagesReceived(state.roomId,deviceId,receivedIds);recomputePendingUnread();updateUnreadIndicators();updateReplyComposerBar();
box.addEventListener('scroll',()=>{recomputePendingUnread();updateUnreadIndicators();updateReplyComposerBar();});
document.getElementById('newMessagesPill').onclick=()=>{if(window.FPHistory174){void FPHistory174.goToUnread();return;}const firstUnread=document.querySelector('.msg[data-read="0"][data-incoming="1"]');if(firstUnread){scrollCoordinator.focus(firstUnread,'smooth',8);return;}scrollCoordinator.navigateBottom(document.getElementById('messages'));};
renderPresenceStatus();
const mediaFileInput=document.getElementById('mediaFileInput'),documentFileInput=document.getElementById('documentFileInput211');const attachBtn=document.querySelector('.composer-attach');if(attachBtn&&mediaFileInput&&documentFileInput){attachBtn.setAttribute('aria-haspopup','dialog');attachBtn.setAttribute('aria-expanded','false');attachBtn.onclick=(e)=>{e.preventDefault();if(!isRoomViewCurrent170(view))return;if(window.FPChecklist189&&window.FPFiles211)window.FPChecklist189.attachments(view.roomId,mediaFileInput,documentFileInput,attachBtn);else mediaFileInput.click();};for(const [picker,fileMode] of [[mediaFileInput,false],[documentFileInput,true]])picker.onchange=async()=>{const files=Array.from(picker.files||[]);picker.value='';if(!files.length||!isRoomViewCurrent170(view))return;await openMediaPreviewFromFiles(files,fileMode);};}const form=document.getElementById('sendForm'),input=document.getElementById('msgInput'),sendBtn=document.getElementById('sendBtn'); if(form&&input&&sendBtn){const syncSendBtn=()=>window.FPComposer177?.syncUI?.(form); window.FPComposer177?.bind?.(form,view.roomId); form.onsubmit=async(e)=>{e.preventDefault();const t=input.value.trim();if(!t)return;const ok=await ensureWsConnected(activeChatDeviceId);if(!ok||!state.ws||state.ws.readyState!==WebSocket.OPEN||state.ws.deviceId!==activeChatDeviceId){alert('Нет соединения. Попробуйте обновить чат.');return;}const enc=await encryptText(t);const draft=ensureDraftState(state.roomId);const replyToMessageId=draft.replyTo?.messageId||null;if(replyToMessageId){markReplyTargetRead(replyToMessageId);}const clientMessageId=crypto.randomUUID();const createdAt=new Date().toISOString();const outbound={type:'message:send',roomId:state.roomId,clientMessageId,...enc,notificationPreview:window.FPMessagePreview225.pushPreview(t),replyToMessageId};const tempMessage={id:clientMessageId,client_message_id:clientMessageId,ciphertext:enc.ciphertext,iv:enc.iv,reply_to_message_id:replyToMessageId,status:'sending',created_at:createdAt,delivered_at:null,read_at:null,sender_name:state.nick,sender_device_id:activeChatDeviceId,type:'text',media:[]};const box=document.getElementById('messages');try{appendDateSeparatorIfNeeded(box,createdAt);appendMessage(box,tempMessage,t,true,true);upsertRoomMessage(state.roomId,tempMessage,{text:t,unread:0});if(!queuePendingTextSend(outbound))throw new Error('queue');}catch{alert('Не удалось отправить сообщение. Проверьте соединение.');return;}input.value='';draft.text='';draft.replyTo=null;updateReplyComposerBar();await clearDraftOnServer(state.roomId);syncSendBtn();autoResizeMessageInput(input);}; window.FPTextSend170?.bindCurrentForm?.();syncSendBtn();autoResizeMessageInput(input);window.FPRuntime169?.loading?.step(window.FPRuntime169?.loading?.roomToken(view.context),'draft-start');await loadDraftForCurrentRoom();window.FPRuntime169?.loading?.step(window.FPRuntime169?.loading?.roomToken(view.context),'draft-ready');if(!isRoomViewCurrent170(view))return;syncSendBtn();window.FPRuntime169?.loading?.step(window.FPRuntime169?.loading?.roomToken(view.context),'composer-ready');}}function buildMediaFallbackText(media=[],caption=''){if(caption==='[cannot decrypt]'&&window.FPMessagePreview225.isImageGIF(media))return'GIF';const c=String(window.FPMessagePreview225.summary(caption)||caption||'').trim();if(c)return c;if(media.some(m=>m?.media_kind==='file'))return media.length===1?'Файл':'Файлы';if(media.length===1)return media[0]?.media_kind==='video'?'Видео':/^image\/gif(?:;|$)/i.test(media[0]?.mime_type||'')?'GIF':'Фото';if(media.length>1)return'Альбом';return'Медиа';}
 async function fetchMediaThumbUrl(media,trace=null){const view=captureRoomView170();const diagnostic=window.FPRuntime169?.loading;const persisted=STORAGE.get(STORAGE.roomState(view.roomId));if(!persisted?.deviceId||!media?.public_id){diagnostic?.fail(trace,'fetch');return'';}try{const dec=await readEncryptedMedia174(`/api/media/${media.public_id}/thumb?deviceId=${encodeURIComponent(persisted.deviceId)}`,'image/webp',view.key,{signal:view.context?.signal,fpTrace186:trace,fpConsumer186:'chat-thumbnail'});if(!isRoomViewCurrent170(view)){diagnostic?.finish(trace,'cancelled');return'';}const url=URL.createObjectURL(dec);diagnostic?.step(trace,'url-ready');return url;}catch(error){diagnostic?.fail(trace,'fetch',error);return'';}}
const fetchMediaThumbUrlWithoutTracking=fetchMediaThumbUrl;
fetchMediaThumbUrl=async function(...args){pendingMediaThumbLoads+=1;try{return await fetchMediaThumbUrlWithoutTracking(...args);}finally{pendingMediaThumbLoads=Math.max(0,pendingMediaThumbLoads-1);}};
function isViewerMedia227(item,text){
  const id=item?.message_id||item?.__fpMessageId;
  const record=id?window.FPMessageStore172?.get(state.roomId,Number(id)):null;
  const row=id?findMessageElement(id):null;
  if(row?.dataset.expression221==='gif'||row?.dataset.expression221==='sticker'||row?.dataset.expression221==='klipy')return false;
  return window.FPMessagePreview225.isViewerMedia(item,text??record?.text);
}
function openMediaViewer(messageMedia,startIndex=0){
  // Build 192.5: photo/video requests must never enter the compatibility viewer
  // while the shared gesture/gallery assets are still loading.
  const source=Array.isArray(messageMedia)?messageMedia:[];
  const item=source[Number(startIndex)||0]||source[0];
  if(!isViewerMedia227(item))return;
  messageMedia=source.filter(x=>isViewerMedia227(x));startIndex=messageMedia.indexOf(item);
  if(item?.public_id&&['image','video'].includes(String(item.media_kind))){
    const view=captureRoomView170();
    const request={};
    openMediaViewer.pending192=request;
    const startup=window.FPViewerStartup192;
    if(!startup){alert('Просмотрщик не готов. Обновите приложение.');return;}
    const entry=openMediaViewer;
    void startup.ensure().then(()=>{
      if(entry.pending192!==request||!isRoomViewCurrent170(view))return;
      if(window.__fpMediaGallery134Installed&&openMediaViewer!==entry)openMediaViewer(messageMedia,startIndex);
    },()=>{
      if(entry.pending192===request&&isRoomViewCurrent170(view))alert('Не удалось загрузить просмотрщик. Нажмите на фото ещё раз.');
    });
    return;
  }
  openMediaViewer.pending192=null;
  mediaViewerState={messageMedia,index:startIndex,loaded:new Map()};renderMediaViewer();
}
function renderMediaViewer(){const root=document.getElementById('mediaViewerRoot')||document.body.appendChild(Object.assign(document.createElement('div'),{id:'mediaViewerRoot'}));const v=mediaViewerState;if(!v){root.innerHTML='';return;}const m=v.messageMedia[v.index];root.innerHTML=`<div class="media-viewer-overlay"><button class="media-viewer-close" type="button">×</button><div class="media-viewer-content"><div class="media-progress-ring">Загрузка...</div></div>${v.messageMedia.length>1?'<button class="media-viewer-nav prev">←</button><button class="media-viewer-nav next">→</button>':''}</div>`;root.querySelector('.media-viewer-overlay').onclick=(e)=>{if(e.target.classList.contains('media-viewer-overlay')){mediaViewerState=null;renderMediaViewer();}};root.querySelector('.media-viewer-close').onclick=()=>{mediaViewerState=null;renderMediaViewer();};root.querySelector('.prev')?.addEventListener('click',(e)=>{e.stopPropagation();if(v.index>0){v.index--;renderMediaViewer();}});root.querySelector('.next')?.addEventListener('click',(e)=>{e.stopPropagation();if(v.index<v.messageMedia.length-1){v.index++;renderMediaViewer();}});loadViewerMedia(m,root.querySelector('.media-viewer-content'));}
async function loadViewerMedia(media,container){try{const persisted=STORAGE.get(STORAGE.roomState(state.roomId));const key=state.key;const plain=await readEncryptedMedia174(`/api/media/${media.public_id}/blob?deviceId=${encodeURIComponent(persisted.deviceId)}`,media.mime_type,key);const url=URL.createObjectURL(plain);container.innerHTML=media.media_kind==='video'?`<video ${media.__fpGif226?'muted loop playsinline':'controls'} autoplay src="${url}"></video>`:`<img src="${url}" alt="media">`;}catch{container.innerHTML='<div class="media-error-box">Не удалось загрузить медиа <button type="button" class="btn btn-secondary">Повторить</button></div>';container.querySelector('button')?.addEventListener('click',()=>loadViewerMedia(media,container));}}
function mediaGridLayout230(count){return count===1?'one':count<=4?'few':'many';}
function appendMessage(box,m,txt,mine,autoScroll=true){
  const isMedia=m.type==='media';
  const mediaList=Array.isArray(m.media)?m.media:[];
  const isVoice=isMedia&&mediaList.length===1&&mediaList[0]?.media_kind==='audio';
  let renderText=String(txt??'');
  const initialCaption=isMedia?renderText.trim():renderText;
  const initialPreview=isMedia
    ?buildMediaFallbackText(mediaList,initialCaption)
    :renderText==='[cannot decrypt]'?'Сообщение недоступно':makeReplyPreview(renderText);
  const storeResult=window.FPMessageStore172?.upsert?.(state.roomId,m,{
    text:isMedia?initialCaption:renderText,
    preview:initialPreview,
    kind:isVoice?'voice':isMedia?'media':m.type==='checklist'?'checklist':'text',
    source:mine&&m.status==='sending'?'optimistic':'render'
  });
  if(storeResult?.record?.deleted)return null;
  if(storeResult?.record)m={...m,...storeResult.record.raw,status:storeResult.record.status,edited_at:storeResult.record.editedAt,reply_to_message_id:storeResult.record.replyToMessageId};
  if(storeResult?.record&&typeof storeResult.record.text==='string'){
    renderText=storeResult.record.text;
    txt=renderText;
  }

  const P=window.FPChatPresentation230,{row:w,bubble}=P.messageShell({mine});
  const isIncoming=!mine;
  const isRead=mine?1:(m.status==='read'?1:0);
  w.dataset.id=m.id;
  w.dataset.createdAt=m.created_at;
  w.dataset.messageId=String(m.id);
  w.dataset.messageType=m.type||'text';
  if(m.client_message_id)w.dataset.clientMessageId=String(m.client_message_id);
  w.dataset.incoming=isIncoming?'1':'0';
  w.dataset.read=String(isRead);
  w.dataset.status=normalizeMessageStatus(m.status);

  const replyMeta=m.reply_to_message_id?getMessageReplyMeta(m.reply_to_message_id):null;
  const replyHtml=replyMeta?P.replyMarkup({id:replyMeta.messageId,author:replyMeta.author,preview:replyMeta.preview}):'';
  const caption=(renderText||'').trim();
  const visibleCaption=window.FPMessagePreview225.displayCaption228(caption);
  const captionHtml=visibleCaption?P.textMarkup(visibleCaption==='[cannot decrypt]'?'Сообщение недоступно':visibleCaption):'';
  const visualMedia=mediaList.map((item,idx)=>({item,idx})).filter(x=>x.item.media_kind!=='file');
  const documentMedia=mediaList.map((item,idx)=>({item,idx})).filter(x=>x.item.media_kind==='file');
  const mediaGridClass=mediaGridLayout230(visualMedia.length);
  const contentHtml=isMedia
    ?`${visualMedia.length?`<div class="media-grid ${mediaGridClass}">${visualMedia.map(({item,idx})=>`<button type="button" class="media-tile" data-media-index="${idx}"><img class="media-thumb" alt="media"><span class="media-video-badge ${item.media_kind==='video'?'':'hidden'}">▶</span></button>`).join('')}</div>`:''}${documentMedia.length?`<div class="fp-file211-list">${documentMedia.map(({item,idx})=>window.FPFiles211?.cardMarkup(item,idx)||'').join('')}</div>`:''}${captionHtml}`
     :P.textMarkup(renderText==='[cannot decrypt]'?'Сообщение недоступно':renderText);
  bubble.innerHTML=`<div class='message-author2021'><b>${safeText(m.sender_name)}</b></div>${replyHtml}${contentHtml}<div class='meta'>${formatMessageTime(m.created_at)} ${mine?deliveryIcon(m.status):''}</div>`;

  w.querySelector('.reply-block')?.addEventListener('click',(e)=>{
    e.preventDefault();e.stopPropagation();
    const id=Number(e.currentTarget.dataset.replyMessageId);
    void findAndFocusReplyMessage(id);
  });
  w.addEventListener('contextmenu',(e)=>{
    e.preventDefault();e.stopPropagation();
    showMessageReplyMenu(m.id,e.clientX,e.clientY);
  });

  bindReplySwipe230(w,bubble,{capture:captureRoomView170,current:view=>w.parentElement===document.getElementById('messages')&&isRoomViewCurrent170(view),reply:()=>setSelectedReply(state.roomId,getMessageReplyMeta(m.id))});

  if(isMedia){
    w.querySelectorAll('.media-tile').forEach(async(el)=>{
      const idx=Number(el.dataset.mediaIndex);
      const item=mediaList[idx];
      // Voice decorates this temporary tile after append; it has no image thumbnail.
      if(item?.media_kind==='audio')return;
      const img=el.querySelector('img');
      const diagnostic=window.FPRuntime169?.loading,context=window.FPRoomContext170?.current?.();
      const trace=diagnostic?.begin('media',{endpoint:'thumb',consumer:'chat-thumbnail',parent:diagnostic?.roomToken(context)?.id,mediaType:item?.media_kind});
      const u=await fetchMediaThumbUrl(item,trace);
      if(u){if(w.dataset.fpEvicted174){diagnostic?.finish(trace,'cancelled');URL.revokeObjectURL(u);}else{diagnostic?.watchElement(trace,img,context?.signal);img.dataset.thumb221=u;if(!img.dataset.full221)img.src=u;}}
      el.addEventListener('click',(e)=>{
        e.preventDefault();e.stopPropagation();
        if(w.dataset.incoming==='1'&&w.dataset.read!=='1')markMessageRead(m.id);
        if(!isViewerMedia227(item,renderText)||w.dataset.expression221||el.matches('.fp226-gif-tile,.fp2262-gif-image'))return;
        const gallery=visualMedia.filter(x=>isViewerMedia227(x.item,renderText));
        openMediaViewer(gallery.map(x=>({...x.item,__fpMessageId:m.id,canDeleteForAll:w.classList.contains('mine')})),gallery.findIndex(x=>x.idx===idx));
      });
    });
  }

  box.appendChild(w);
  window.FPForward214?.decorate(w,m,state.roomId,state.key);
  window.FPRead216?.mount(w,state.roomId);
  window.FPExpressions221?.decorate(w,m,renderText,captureRoomView170());
  if(documentMedia.length)window.FPFiles211?.mount(w,mediaList,captureRoomView170(),m);
  window.FPReactionRenderer188?.mount?.(w,state.roomId,m);
  window.FPChecklist189?.mount?.(w,state.roomId,m);
  window.FPLocation194?.mount?.(w,state.roomId,m);
  const previewText=isMedia?buildMediaFallbackText(mediaList,caption):renderText==='[cannot decrypt]'?'Сообщение недоступно':makeReplyPreview(renderText);
  const numericMessageId=Number(m.id);
  if(Number.isSafeInteger(numericMessageId)&&numericMessageId>0){
    messageCache.set(numericMessageId,{id:numericMessageId,author:m.sender_name,text:isMedia?visibleCaption:renderText,preview:previewText,kind:isVoice?'voice':isMedia?'media':m.type==='checklist'?'checklist':'text'});
  }
  if(isIncoming&&!isRead){
    if(!autoScroll)pendingIncomingReadIds.push(Number(m.id));
    observeUnreadMessage(w);
  }
  if(autoScroll){scrollCoordinator.requestBottom(box);window.FPHistory174?.trim('newer');}
  return w;
}
function canonicalizeIncomingMessageForMount178(roomId,message,text){
  let canonicalText=String(text??'');
  const media=Array.isArray(message?.media)?message.media:[];
  const kind=message?.type==='media'?(media.length===1&&media[0]?.media_kind==='audio'?'voice':'media'):(message?.type||'text');
  const preview=kind==='media'||kind==='voice'?buildMediaFallbackText(media,canonicalText):makeReplyPreview(canonicalText);
  try{return window.FPMessageStore172?.upsert?.(roomId,message,{text:canonicalText,preview,kind,source:'ws'})?.record||null;}catch{return null;}
}
const FPMessageRender178=Object.freeze({
  mountIncoming(box,roomId,message,text,autoScroll=true){
    canonicalizeIncomingMessageForMount178(roomId,message,text);
    return appendMessage(box,message,text,false,autoScroll);
  }
});
window.FPMessageRender178=FPMessageRender178;
const renderChatViewWithoutLazyHistory=renderChatView;
renderChatView=async function renderChatViewWithLazyHistory(messages,deviceId,viewState=null){
  const view=captureRoomView170();
  await renderChatViewWithoutLazyHistory(messages,deviceId,viewState);
  if(!isRoomViewCurrent170(view))return;
  const box=document.getElementById('messages');
  if(!box||activeChatHistory?.roomId!==state.roomId)return;
  const loader=document.createElement('div');
  loader.id='historyLoader';
  loader.className='history-loader hidden';
  loader.setAttribute('role','status');
  loader.setAttribute('aria-live','polite');
  box.insertBefore(loader,box.firstChild||null);
  const diagnostic186=window.FPRuntime169?.loading,trace186=diagnostic186?.roomToken(view.context);
  diagnostic186?.step(trace186,'scroll-start');
  const initialScrollMode=await applyInitialMessagesScroll(box,viewState);
  diagnostic186?.step(trace186,'scroll-ready');
  if(!isRoomViewCurrent170(view)||document.getElementById('messages')!==box)return;
  if(initialScrollMode!=='cancelled'){
    resumeUnreadObservation(box);
    updateUnreadIndicators();
    updateReplyComposerBar();
  }
  if(window.FPHistory174)FPHistory174.mounted(box);
  else box.addEventListener('scroll',()=>{if(box.scrollTop<=CHAT_HISTORY_LOAD_THRESHOLD_PX)void loadOlderMessages();},{passive:true});
};
const MESSAGE_STATUS_RANK=Object.freeze({sending:0,sent:1,delivered:2,read:3});
const liveMessageKeys=new Set();
function rememberLiveMessage(roomId,message){const ids=[message?.id,message?.client_message_id].filter((value)=>value!==null&&value!==undefined&&String(value)!=='').map(String);ids.map((id)=>String(roomId)+':'+id).forEach((key)=>liveMessageKeys.add(key));while(liveMessageKeys.size>600)liveMessageKeys.delete(liveMessageKeys.values().next().value);}
function normalizeMessageStatus(value){const status=String(value||'sent');return Object.prototype.hasOwnProperty.call(MESSAGE_STATUS_RANK,status)?status:'sent';}
function messageStatusRank(value){return MESSAGE_STATUS_RANK[normalizeMessageStatus(value)];}
function strongerMessageStatus(current,next){const a=normalizeMessageStatus(current);const b=normalizeMessageStatus(next);return messageStatusRank(b)>messageStatusRank(a)?b:a;}
function rememberMessageStatus(roomId,messageId,status,clientMessageId=null){const normalized=normalizeMessageStatus(status);try{if(window.FPMessageStore172){const record=window.FPMessageStore172.updateStatus(roomId,messageId,normalized,clientMessageId);return record?.status?strongerMessageStatus(normalized,record.status):normalized;}}catch{}return normalized;}
function getEffectiveMessageStatus(roomId,message){let strongest=normalizeMessageStatus(message?.status);try{if(window.FPMessageStore172){const record=window.FPMessageStore172.get(roomId,message?.id)||window.FPMessageStore172.get(roomId,message?.client_message_id);if(record?.status)strongest=strongerMessageStatus(strongest,record.status);return strongest;}}catch{}return strongest;}
function findMessageElement(messageId,clientMessageId=null){const values=new Set([messageId,clientMessageId].filter((value)=>value!==null&&value!==undefined&&String(value)!=='').map(String));if(!values.size)return null;return [...document.querySelectorAll('.bubble-wrap.msg')].find((el)=>values.has(String(el.dataset.messageId||''))||values.has(String(el.dataset.id||''))||values.has(String(el.dataset.clientMessageId||'')))||null;}
function updateMessageStatusElement(el,status){if(!el)return;const normalized=normalizeMessageStatus(status);el.dataset.status=normalized;if(el.classList.contains('mine')){const meta=el.querySelector('.meta');if(meta)meta.innerHTML=formatMessageTime(el.dataset.createdAt)+' '+deliveryIcon(normalized);window.FPRead216?.mount(el,state.roomId);}if(normalized==='read'&&el.dataset.incoming==='1'){el.dataset.read='1';unreadVisibleObserver?.unobserve(el);pendingIncomingReadIds=pendingIncomingReadIds.filter((id)=>Number(id)!==Number(el.dataset.messageId||el.dataset.id));}}
function promoteMessageElement(roomId,messageId,clientMessageId,status,createdAt=null){try{window.FPMessageStore172?.promote?.(roomId,clientMessageId,messageId,{status,createdAt});}catch{}const el=findMessageElement(messageId,clientMessageId);if(!el)return false;if(messageId!==null&&messageId!==undefined){el.dataset.id=String(messageId);el.dataset.messageId=String(messageId);}if(clientMessageId!==null&&clientMessageId!==undefined&&String(clientMessageId)!=='')el.dataset.clientMessageId=String(clientMessageId);if(createdAt)el.dataset.createdAt=createdAt;updateMessageStatusElement(el,status);return true;}
function acknowledgeRead(roomId,messageId){const entry=pendingReadQueue.get(roomId);if(!entry)return;entry.ids.delete(Number(messageId));if(entry.ids.size){entry.sentAt=0;flushPendingReads(roomId,entry.deviceId);}else{clearTimeout(entry.retryTimer);pendingReadQueue.delete(roomId);}}
function resetPendingReadAttempts(){pendingReadQueue.forEach((entry)=>{entry.sentAt=0;});}
function clearPendingText(clientMessageId){const key=String(clientMessageId||'');if(!key)return;const pending=pendingTextSends.get(key);if(!pending)return;clearTimeout(pending.timer);pendingTextSends.delete(key);}
function transmitPendingText(pending){if(!pending||pendingTextSends.get(pending.clientMessageId)!==pending)return false;if(!state.ws||state.ws.readyState!==WebSocket.OPEN||!state.ws.deviceId||pending.deviceId&&state.ws.deviceId!==pending.deviceId)return false;try{state.ws.send(JSON.stringify(pending.payload));pending.attempts+=1;pending.sentAt=Date.now();clearTimeout(pending.timer);const sentAt=pending.sentAt;if(pending.attempts<4||pending.onTimeout){pending.timer=setTimeout(()=>{if(pendingTextSends.get(pending.clientMessageId)!==pending||pending.sentAt!==sentAt)return;if(pending.attempts<4)transmitPendingText(pending);else pending.onTimeout?.();},1800);}pending.onAttempt?.();return true;}catch{return false;}}
function queuePendingTextSend(payload,options={}){const clientMessageId=String(payload?.clientMessageId||'');if(!clientMessageId)return false;clearPendingText(clientMessageId);const pending={clientMessageId,payload,attempts:0,sentAt:0,timer:null,deviceId:options.deviceId||null,onAttempt:options.onAttempt,onTimeout:options.onTimeout};pendingTextSends.set(clientMessageId,pending);transmitPendingText(pending);return true;}
function resendPendingTextMessages(){[...pendingTextSends.values()].forEach((pending)=>{clearTimeout(pending.timer);pending.attempts=0;pending.sentAt=0;transmitPendingText(pending);});}
function upsertRoomMessage(roomId,message,patch={}){const ids=[message?.id,message?.client_message_id].filter((value)=>value!==null&&value!==undefined&&String(value)!=='').map(String);const keys=ids.map((id)=>String(roomId)+':'+id);const isDuplicate=keys.some((key)=>liveMessageKeys.has(key));keys.forEach((key)=>liveMessageKeys.add(key));while(liveMessageKeys.size>600)liveMessageKeys.delete(liveMessageKeys.values().next().value);if(message?.id!==null||message?.client_message_id){rememberMessageStatus(roomId,message?.id,message?.status||'sent',message?.client_message_id||null);}let canonicalText=patch.text??'';try{const media=Array.isArray(message?.media)?message.media:[];const kind=message?.type==='media'?(media.length===1&&media[0]?.media_kind==='audio'?'voice':'media'):(message?.type||'text');const preview=kind==='media'||kind==='voice'?buildMediaFallbackText(media,canonicalText):makeReplyPreview(canonicalText);const merged=window.FPMessageStore172?.upsert?.(roomId,message,{text:canonicalText,preview,kind,source:'ws'});if(merged?.record&&typeof merged.record.text==='string')canonicalText=merged.record.text;}catch{}const currentChat=state.chats.find((chat)=>chat.roomId===roomId);const incomingActivity=message?.created_at||new Date().toISOString();const incomingTime=parseServerTime(incomingActivity)?.getTime()||0;const currentTime=parseServerTime(currentChat?.lastActivity)?.getTime()||0;const stalePreview=Boolean(currentChat?.lastActivity&&incomingTime&&(currentTime>incomingTime||currentTime===incomingTime&&Number(currentChat.lastMessageId227)>Number(message?.id))||canonicalText==='[cannot decrypt]'&&currentChat?.lastMessage==='GIF'&&String(currentChat.lastMessageId227)===String(message?.id)&&(currentChat.lastMessageEdit227||null)===(message?.edited_at||null));const displayCanonical=message?.type==='media'?buildMediaFallbackText(message.media||[],canonicalText):window.FPMessagePreview225.messageSummary(canonicalText,message);const chatPatch=stalePreview?{...patch}:{lastMessage:displayCanonical,lastSender:message?.sender_name||'',lastActivity:incomingActivity,lastMessageId227:message?.id||null,lastMessageEdit227:message?.edited_at||null,...patch,text:canonicalText};if(!Object.prototype.hasOwnProperty.call(patch,'unread'))chatPatch.unread=currentChat?.unread||0;upsertChat(roomId,chatPatch);return{isDuplicate};}
function handleWsPresenceUpdate(payload){if(payload?.type!=='presence:update'||!payload.deviceId)return false;const roomId=String(payload.roomId||'');if(roomId&&payload.displayName&&payload.deviceId!==STORAGE.get(STORAGE.roomState(roomId))?.deviceId&&state.chats.some(c=>c.roomId===roomId&&c.mode206==='direct'))window.FPChatAvatars206?.notePeer(roomId,payload);if(!roomId||roomId!==String(state.roomId||''))return true;const previousPresence=state.presence[payload.deviceId]||{};state.presence[payload.deviceId]={participantId:Number(payload.participantId)||Number(previousPresence.participantId)||null,roomId,deviceId:payload.deviceId,displayName:payload.displayName,online:Boolean(payload.online),lastSeenAt:payload.lastSeenAt||null,presenceState:payload.presenceState||null,statusUnavailable:payload.statusUnavailable===true};renderPresenceStatus();return true;}
// Build 200.6: метаданные об изменении публичной карточки (без фотографии).
// Единый кэш аватарок инвалидирует запись и обновляет открытые экраны.
function handleWsProfileCard(payload){
  if(window.FPContacts201?.ingest(payload))return true;
  if(payload?.type==='room:avatar201'&&payload.roomId){window.FPChatAvatars206?.invalidateRoom(payload.roomId,{hard:payload.hasPhoto!==true});return true;}
  if(payload?.type==='profile:access201'){if(payload.username)window.FPChatAvatars206?.invalidate(payload.username,{hard:payload.photoVisible!==true});else window.FPChatAvatars206?.revokeAccess();window.FPContacts201?.invalidate();return true;}
  if(payload?.type!=='profile:card'||!payload.username)return false;
  return Boolean(window.FPChatAvatars206?.ingest(payload));
}
function handleWsMessageAck(payload){if(payload?.type!=='message:ack')return false;if(window.FPMediaSend170?.handleAck(payload))return true;const roomId=String(payload.roomId||state.roomId||'');const clientMessageId=payload.clientMessageId||payload.message?.client_message_id||null;if(payload.accepted===false){clearPendingText(clientMessageId);return true;}const messageId=payload.messageId??payload.message?.id??null;const status=rememberMessageStatus(roomId,messageId,payload.status||payload.message?.status||'sent',clientMessageId);promoteMessageElement(roomId,messageId,clientMessageId,status,payload.message?.created_at||null);if(messageStatusRank(status)>=messageStatusRank('delivered'))clearPendingText(clientMessageId);return true;}
function handleWsMessageStatus(payload){if(payload?.type!=='message:status')return false;const roomId=String(payload.roomId||state.roomId||'');const status=rememberMessageStatus(roomId,payload.messageId,payload.status||'sent',payload.clientMessageId||null);if(status==='read')acknowledgeRead(roomId,payload.messageId);if(messageStatusRank(status)>=messageStatusRank('delivered')){if(pendingTextSends.get(payload.clientMessageId)?.payload?.messageType!=='media')clearPendingText(payload.clientMessageId||null);clearReceivedMessageIds(roomId,[payload.messageId]);}const el=findMessageElement(payload.messageId,payload.clientMessageId||null);if(el)updateMessageStatusElement(el,status);if(roomId===state.roomId){recomputePendingUnread();updateUnreadIndicators();updateReplyComposerBar();}return true;}
function handleWsUnreadState(payload){if(payload?.type!=='chat:unread'||!payload.roomId)return false;applyRemoteUnreadState(String(payload.roomId),payload.unreadCount,payload.firstUnreadMessageId);return true;}
function handleWsReactionUpdate188(payload){
  if(payload?.type!=='reaction:update')return false;
  const roomId=String(payload.roomId||'');
  const messageId=Number(payload.messageId);
  if(!roomId||!Number.isSafeInteger(messageId)||messageId<=0)return true;
  const viewerParticipantId=roomId===String(state.roomId||'')?Number(state.me?.id)||null:null;
  const manager=window.FPReactionManager188;
  if(manager){manager.ingestWs?.(payload,viewerParticipantId);return true;}
  if(roomId!==String(activeChatHistory?.roomId||'')||!activeChatHistory?.loadedMessageIds?.has(messageId))return true;
  if(!(activeChatHistory.pendingReactionUpdates188 instanceof Map))activeChatHistory.pendingReactionUpdates188=new Map();
  const pending=activeChatHistory.pendingReactionUpdates188;
  const previous=pending.get(messageId);
  const previousRevision=Math.max(0,Number(previous?.reactionRevision||0)||0);
  const nextRevision=Math.max(0,Number(payload.reactionRevision||0)||0);
  if(!previous||nextRevision>=previousRevision)pending.set(messageId,payload);
  while(pending.size>300)pending.delete(pending.keys().next().value);
  return true;
}
function rememberLastKnownMessageId(roomId,messageId){const id=Number(messageId);if(!Number.isSafeInteger(id)||id<=0)return;const current=Number(lastKnownMessageIdByRoom.get(roomId)||0);if(id>current)lastKnownMessageIdByRoom.set(roomId,id);}
function bufferRoomMessage(roomId,message,notify){
  const queue=bufferedRoomMessages.get(roomId)||[];
  const id=String(message?.id??message?.client_message_id??'');
  if(!id)return;
  const existing=queue.find(item=>String(item.message?.id??item.message?.client_message_id??'')===id);
  if(existing)existing.notify=existing.notify||notify;
  else queue.push({message,notify});
  bufferedRoomMessages.set(roomId,queue);
}
async function flushBufferedRoomMessages(roomId,deviceId,view,joinedTail){
  let replayed=false;
  while(isRoomViewCurrent170(view)){
    const queue=bufferedRoomMessages.get(roomId);
    if(!queue?.length){
      bufferedRoomMessages.delete(roomId);
      // Mark ready in the same turn as observing an empty queue.
      chatViewReadyRoomId=roomId;
      break;
    }
    queue.sort((a,b)=>Number(a.message.id)-Number(b.message.id));
    const item=queue.shift(),id=Number(item.message.id);
    // Snapshot-covered events belong to the server's existing bounded window;
    // do not append a historical/deleted item to its tail.
    if((id>0&&id<=joinedTail)||window.FPMessageStore172?.get(roomId,item.message.id)?.deleted)continue;
    await processStableIncomingMessage(roomId,item.message,deviceId,{notify:item.notify,openingView:view});
    replayed=true;
  }
  return replayed;
}
async function processStableIncomingMessage(roomId,incomingMessage,deviceId,{notify=true,openingView=null}={}){
  if(!roomId||!incomingMessage)return;
  window.FPMediaSend170?.observeMessage(roomId,incomingMessage,deviceId);
  const message={...incomingMessage,status:getEffectiveMessageStatus(roomId,incomingMessage)};
  if(message.type==='media'||message.type==='checklist')window.FPRoomMedia191?.invalidate(roomId);
  const messageId=message.id;
  const clientMessageId=message.client_message_id||null;
  rememberLastKnownMessageId(roomId,messageId);
  if(messageId!==null&&messageId!==undefined){
    rememberMessageStatus(roomId,messageId,message.status,clientMessageId);
    promoteMessageElement(roomId,messageId,clientMessageId,message.status,message.created_at||null);
    if(clientMessageId&&messageStatusRank(message.status)>=messageStatusRank('delivered')&&pendingTextSends.get(clientMessageId)?.payload?.messageType!=='media')clearPendingText(clientMessageId);
  }
  // A pending join can have received a server snapshot before the browser
  // processes it. Preserve the live event for that opening, while still
  // updating the old/list view and notifying at most once.
  if(window.FPRoomContext170?.pending()?.roomId===roomId)bufferRoomMessage(roomId,message,false);
  // state.roomId is committed before hydration; the old DOM may still be
  // visible or #messages may not exist at all. Readiness, not DOM presence,
  // decides which path owns the arrival.
  if(state.roomId===roomId&&chatViewReadyRoomId!==roomId&&!isRoomViewCurrent170(openingView)){
    bufferRoomMessage(roomId,message,notify);return;
  }
  const text=await decryptRoomText(roomId,message).catch(()=>'[cannot decrypt]');
  if(!hasLocalRoomState(roomId))return;
  // Decryption yields. Re-evaluate the destination rather than retaining an
  // obsolete box or treating an opening/just-opened room as background.
  if(window.FPRoomContext170?.pending()?.roomId===roomId)bufferRoomMessage(roomId,message,false);
  if(state.roomId===roomId&&chatViewReadyRoomId!==roomId&&!isRoomViewCurrent170(openingView)){
    bufferRoomMessage(roomId,message,notify);return;
  }
  const box=document.getElementById('messages');
  const inActiveChat=state.roomId===roomId&&activeChatHistory?.roomId===roomId&&Boolean(box);
  const chat=state.chats.find((item)=>item.roomId===roomId)||{};
  const mine=message.sender_device_id===deviceId;
  const hasMessageInDom=inActiveChat&&Boolean(findMessageElement(messageId,clientMessageId));
  const nearBottom=inActiveChat?isMessagesAtBottom():false;
  if(inActiveChat&&!hasMessageInDom&&window.FPHistory174?.shouldDefer(box)){
    const deferred=FPHistory174.defer(message,text,mine);
    if(!mine&&message.status==='sent')markMessagesReceived(roomId,deviceId,[Number(messageId)]);
    if(!mine&&!deferred.isDuplicate&&notify)notifyIncoming(message.sender_name,text,roomId,false,message);
    return;
  }
  let upsertResult={isDuplicate:hasMessageInDom};
  if(mine){
    const result=upsertRoomMessage(roomId,message,{text,unread:chat.unread||0});
    upsertResult={isDuplicate:Boolean(result.isDuplicate||hasMessageInDom)};
    if(inActiveChat&&!hasMessageInDom){appendDateSeparatorIfNeeded(box,message.created_at);appendMessage(box,message,text,true,nearBottom);}
  }else if(inActiveChat){
    if(!hasMessageInDom){appendDateSeparatorIfNeeded(box,message.created_at);FPMessageRender178.mountIncoming(box,roomId,message,text,nearBottom);}
    if(nearBottom){
      markMessageRead(messageId);
      const unloadedCount=activeChatHistory?.roomId===roomId?Math.max(0,Number(activeChatHistory.unloadedUnreadCount)||0):0;
      upsertRoomMessage(roomId,message,{text,unread:unloadedCount});
      renderNewMessagesPill(unloadedCount);
    }else{
      const incomingId=Number(messageId);
      if(Number.isInteger(incomingId)&&incomingId>0)pendingIncomingReadIds=[...new Set([...pendingIncomingReadIds,incomingId])];
      const unloadedCount=activeChatHistory?.roomId===roomId?Math.max(0,Number(activeChatHistory.unloadedUnreadCount)||0):0;
      const unreadCount=pendingIncomingReadIds.length+unloadedCount;
      upsertRoomMessage(roomId,message,{text,unread:unreadCount});
      renderNewMessagesPill(unreadCount);
      syncUnreadDivider(box);
    }
  }else{
    const result=upsertRoomMessage(roomId,message,{text});
    upsertResult={isDuplicate:Boolean(result.isDuplicate||hasMessageInDom)};
    const unread=upsertResult.isDuplicate?(chat.unread||0):((chat.unread||0)+1);
    upsertChat(roomId,{unread});
    updateUnreadPresentation();
  }
  if(!mine&&message.status==='sent'&&Number.isSafeInteger(Number(messageId))&&Number(messageId)>0)markMessagesReceived(roomId,deviceId,[Number(messageId)]);
  if(!mine&&!upsertResult.isDuplicate&&notify)notifyIncoming(message.sender_name,text,roomId,false,message);
  if(inActiveChat)window.FPHistory174?.trim('newer');
  updateReplyComposerBar();
}
async function fetchRoomMessagesPage(roomId,deviceId,params={},options={}){
  const unreadSyncMeta=options.trackUnread?beginUnreadSync(roomId):null;
  const draftTicket=options.trackUnread?beginDraftListSync220(roomId,deviceId):null;
  const query=new URLSearchParams({deviceId:String(deviceId),limit:String(CHAT_HISTORY_PAGE_SIZE),...params});
  if(draftTicket)query.set('draft220','1');
  const controller=typeof AbortController==='function'?new AbortController():null;
  const timeout=controller?setTimeout(()=>controller.abort(),ROOM_SYNC_REQUEST_TIMEOUT_MS):null;
  try{
    const options={cache:'no-store'};
    if(controller)options.signal=controller.signal;
    const response=await fetch(`/api/rooms/${encodeURIComponent(roomId)}/messages?${query.toString()}`,options);
    if(response.status===404){
      const error=new Error('room not found');
      error.code='ROOM_NOT_FOUND';
      error.status=404;
      throw error;
    }
    if(!response.ok)throw new Error(`sync request failed: ${response.status}`);
    const data=await response.json();
    if(!data||!Array.isArray(data.messages))throw new Error('invalid sync response');
    if(unreadSyncMeta)data.__unreadSyncMeta=unreadSyncMeta;
    if(draftTicket&&Object.prototype.hasOwnProperty.call(data,'draft220'))void applyDraftList220(draftTicket,data.draft220).catch(()=>{});
    return data;
  }finally{if(timeout)clearTimeout(timeout);}
}
async function syncLoadedReactions188(roomId,deviceId){
  if(!window.FPReactionManager188||roomId!==String(state.roomId||'')||roomId!==String(activeChatHistory?.roomId||''))return true;
  const ids=[...(activeChatHistory?.loadedMessageIds||[])].map(Number).filter((id)=>Number.isSafeInteger(id)&&id>0).slice(0,300);
  if(!ids.length)return true;
  const view=captureRoomView170();
  try{
    const response=await fetch(`/api/rooms/${encodeURIComponent(roomId)}/reactions/summary`,{
      method:'POST',
      cache:'no-store',
      signal:view.context?.signal,
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({deviceId,messageIds:ids})
    });
    if(!response.ok)return false;
    const data=await response.json();
    if(!isRoomViewCurrent170(view)||activeChatHistory?.roomId!==roomId)return false;
    const manager=window.FPReactionManager188;
    if(!manager)return false;
    manager.syncHistoryRange?.(roomId,ids);
    manager.ingestHistoryPage?.(roomId,data?.reactionSummaries||[],{messageIds:ids});
    return true;
  }catch(error){
    if(error?.name!=='AbortError')console.warn('Reaction window sync failed',error);
    return false;
  }
}
function getUnreadSyncMeta(data){const meta=data?.__unreadSyncMeta;if(!meta)return null;return {...meta,source:'api'};}
async function refreshChatPreviewFromSync(roomId,data){
  const latest=Array.isArray(data?.messages)?data.messages[data.messages.length-1]:null;
  if(!latest?.created_at||latest.type==='system')return false;
  const latestTime=parseServerTime(latest.created_at)?.getTime()||0;
  const eligible=chat=>{
    const currentTime=parseServerTime(chat?.lastActivity)?.getTime()||0;
    return !chat?.lastActivity||!chat?.lastMessage||currentTime<latestTime||
      (currentTime===latestTime&&(!chat?.lastMessageId227||!latest.id||Number(chat.lastMessageId227)<=Number(latest.id)||String(chat.lastMessageId227)===String(latest.id)));
  };
  if(!eligible(state.chats.find(item=>item.roomId===roomId)))return false;
  let plain;
  try{plain=await decryptRoomText(roomId,latest);}catch{plain='[cannot decrypt]';}
  if(!hasLocalRoomState(roomId)||!eligible(state.chats.find(item=>item.roomId===roomId)))return false;
  const display=latest.type==='media'?buildMediaFallbackText(latest.media||[],plain):window.FPMessagePreview225.messageSummary(plain,latest);
  const current=state.chats.find(item=>item.roomId===roomId);
  if(plain==='[cannot decrypt]'&&current?.lastMessage==='GIF'&&(current.lastMessageEdit227||null)===(latest.edited_at||null)&&(String(current.lastMessageId227)===String(latest.id)||!current.lastMessageId227&&parseServerTime(current.lastActivity)?.getTime()===latestTime))return false;
  upsertChat(roomId,{lastMessage:display,lastSender:latest.sender_name||'',lastActivity:latest.created_at,lastMessageId227:latest.id||null,lastMessageEdit227:latest.edited_at||null});
  rememberLastKnownMessageId(roomId,latest.id);return true;
}
async function refreshRoomUnreadAfterSync(roomId,deviceId){try{const data=await fetchRoomMessagesPage(roomId,deviceId,{limit:'1'},{trackUnread:true});return applyRemoteUnreadState(roomId,data.unreadCount,data.firstUnreadMessageId,getUnreadSyncMeta(data));}catch(error){if(error?.code==='ROOM_NOT_FOUND'){removeStaleRoomFromSync(roomId);return true;}return false;}}
const UNREAD_REFRESH_RETRY_DELAYS_MS=[750,2000];
async function syncRoomsLimited2011(items,worker){
  const output=new Array(items.length);let cursor=0;
  await Promise.all(Array.from({length:Math.min(4,items.length)},async()=>{while(cursor<items.length){const i=cursor++;output[i]=await worker(items[i]);}}));return output;
}
async function refreshKnownChatsUnread({report219=false}={}){
  // Share the existing worker with the reconnect/watchdog path. Its legacy
  // boolean contract remains intact; the explicit list gesture gets outcomes.
  if(unreadRefreshPromise){const result=await unreadRefreshPromise;return report219?result:result.complete;}
  const pairs=getLocalRoomDevicePairs();
  if(state.roomId&&activeChatDeviceId&&!pairs.some((pair)=>pair.roomId===state.roomId&&pair.deviceId===activeChatDeviceId))pairs.push({roomId:state.roomId,deviceId:activeChatDeviceId});
  if(!pairs.length)return report219?{total:0,refreshed:0,superseded:0,failed:0,complete:false}:false;
  const run=(async()=>{
    let pending=pairs.sort((a,b)=>Number(b.roomId===state.roomId)-Number(a.roomId===state.roomId));
    let refreshed=false;
    const outcomes=new Map();
    for(let attempt=0;attempt<=UNREAD_REFRESH_RETRY_DELAYS_MS.length&&pending.length;attempt+=1){
      const results=await syncRoomsLimited2011(pending,async(pair)=>{
        try{
          const data=await fetchRoomMessagesPage(pair.roomId,pair.deviceId,{limit:'1'},{trackUnread:true});
          const meta=getUnreadSyncMeta(data);
          const valid=normalizeUnreadCount(data.unreadCount)!==null;
          const ok=applyRemoteUnreadState(pair.roomId,data.unreadCount,data.firstUnreadMessageId,meta);
          // A newer WS event or request can legitimately win the unread race.
          // Do not apply the stale counters, but a valid response was not a
          // network error. Preview updates retain their timestamp guard.
          const superseded=valid&&!!meta&&!ok&&!canApplyUnreadSync(pair.roomId,meta);
          await refreshChatPreviewFromSync(pair.roomId,data).catch(()=>false);
          return {pair,ok,status:ok?'refreshed':superseded?'superseded':'failed'};
        }catch(error){
          if(error?.code==='ROOM_NOT_FOUND'){
            removeStaleRoomFromSync(pair.roomId);
            return {pair,ok:true,status:'refreshed'};
          }
          return {pair,ok:false,status:'failed'};
        }
      });
      for(const result of results)outcomes.set(result.pair,result.status);
      refreshed=results.some((result)=>result.ok)||refreshed;
      pending=results.filter((result)=>!result.ok).map((result)=>result.pair);
      if(pending.length&&attempt<UNREAD_REFRESH_RETRY_DELAYS_MS.length)await new Promise((resolve)=>setTimeout(resolve,UNREAD_REFRESH_RETRY_DELAYS_MS[attempt]));
    }
    const statuses=[...outcomes.values()];
    return {total:pairs.length,refreshed:statuses.filter(x=>x==='refreshed').length,
      superseded:statuses.filter(x=>x==='superseded').length,failed:statuses.filter(x=>x==='failed').length,
      complete:pending.length===0&&refreshed};
  })().finally(()=>{unreadRefreshPromise=null;});
  unreadRefreshPromise=run;
  const result=await run;return report219?result:result.complete;
}
const roomRefreshFlights206=new Map();
function syncRoomAfterReconnect(roomId,deviceId){
  const key=JSON.stringify([roomId,deviceId]);
  if(roomRefreshFlights206.has(key))return roomRefreshFlights206.get(key);
  const task=syncRoomAfterReconnectWorker206(roomId,deviceId).finally(()=>{if(roomRefreshFlights206.get(key)===task)roomRefreshFlights206.delete(key);});
  roomRefreshFlights206.set(key,task);return task;
}
function updateChatHeaderBadge230(){
  const groupId=window.FPGroups230?.activeId?.();
  const back=document.querySelector(groupId?'#groupBack230':'#backMob');
  if(!back)return;
  const count=state.chats.reduce((n,c)=>n+(c.roomId===state.roomId&&!groupId?0:Number(c.unread)||0),0)+(window.FPGroups230?.unreadExcept?.(groupId)||0);
  window.FPChatPresentation230.badge(back,count);
}
window.updateChatHeaderBadge230=updateChatHeaderBadge230;
async function refreshOpenChat206(button,view,deviceId){
  const current=()=>isRoomViewCurrent170(view);
  return window.FPChatPresentation230.withRefresh(button,current,()=>window.FPSyncCoordinator176.refreshConversation({kind:'room',id:view.roomId,deviceId,current}));
}
async function syncRoomAfterReconnectWorker206(roomId,deviceId){
  let known=Number(lastKnownMessageIdByRoom.get(roomId)||0);
  let snapshot=null;
  try{snapshot=await fetchRoomMessagesPage(roomId,deviceId,{limit:String(CHAT_HISTORY_PAGE_SIZE)},{trackUnread:true});}catch(error){if(error?.code==='ROOM_NOT_FOUND'){removeStaleRoomFromSync(roomId);return true;}return false;}
  const snapshotMessages=snapshot.messages;
  const receivedIds=[];
  for(const message of snapshotMessages){
    rememberLiveMessage(roomId,message);
    rememberLastKnownMessageId(roomId,message.id);
    const status=getEffectiveMessageStatus(roomId,message);
    rememberMessageStatus(roomId,message.id,status,message.client_message_id||null);
    promoteMessageElement(roomId,message.id,message.client_message_id||null,status,message.created_at||null);
    if(message.sender_device_id!==deviceId&&status==='sent'){const id=Number(message.id);if(Number.isSafeInteger(id)&&id>0)receivedIds.push(id);}else if(message.sender_device_id!==deviceId){clearReceivedMessageIds(roomId,[message.id]);}
  }
  if(receivedIds.length)markMessagesReceived(roomId,deviceId,receivedIds);
  const serverUnreadCount=Number(snapshot.unreadCount);
  if(Number.isFinite(serverUnreadCount)&&serverUnreadCount>=0){
    applyRemoteUnreadState(roomId,serverUnreadCount,snapshot.firstUnreadMessageId,getUnreadSyncMeta(snapshot));
  }
  const latest=snapshotMessages[snapshotMessages.length-1];
  if(latest)await refreshChatPreviewFromSync(roomId,{messages:[latest]}).catch(()=>false);
  if(!Number.isSafeInteger(known)||known<=0){
    if(roomId===String(state.roomId||'')&&activeChatHistory?.roomId===roomId)for(const message of snapshotMessages)await processStableIncomingMessage(roomId,message,deviceId,{notify:false});
    rememberLastKnownMessageId(roomId,latest?.id);
    if(roomId===String(state.roomId||''))await syncLoadedReactions188(roomId,deviceId);
    return true;
  }
  let cursor=known;
  let syncComplete=true;
  for(let pageIndex=0;pageIndex<100;pageIndex+=1){
    let page;
    try{page=await fetchRoomMessagesPage(roomId,deviceId,{after:String(cursor)});}catch(error){if(error?.code==='ROOM_NOT_FOUND'){removeStaleRoomFromSync(roomId);return true;}syncComplete=false;break;}
    if(!page.messages.length)break;
    for(const message of page.messages)await processStableIncomingMessage(roomId,message,deviceId,{notify:false});
    const ids=page.messages.map((message)=>Number(message.id)).filter((id)=>Number.isSafeInteger(id)&&id>cursor);
    const next=Number(page.nextCursor);
    const advanced=ids.length?Math.max(...ids):next>cursor?next:0;
    if(!advanced)break;
    cursor=advanced;
    if(!page.hasMore)break;
  }
  rememberLastKnownMessageId(roomId,cursor);
  const refreshed=await refreshRoomUnreadAfterSync(roomId,deviceId);
  if(!refreshed)applyRemoteUnreadState(roomId,snapshot.unreadCount,snapshot.firstUnreadMessageId,getUnreadSyncMeta(snapshot));
  if(roomId===String(state.roomId||''))await syncLoadedReactions188(roomId,deviceId);
  return syncComplete;
}
async function syncAllRoomsAfterReconnect(deviceId){
  if(stableWsSyncPromise)return stableWsSyncPromise;
  const rooms=[...new Set([...state.chats.map((chat)=>chat.roomId),...getLocalRoomDevicePairs().map((pair)=>pair.roomId),state.roomId].filter(Boolean))];
  rooms.sort((a,b)=>Number(b===state.roomId)-Number(a===state.roomId));
  stableWsSyncPromise=syncRoomsLimited2011(rooms,async(roomId)=>{try{return await window.FPSyncCoordinator176.room(roomId,STORAGE.get(STORAGE.roomState(roomId))?.deviceId||deviceId);}catch{return false;}}).then((results)=>results.every(Boolean)).finally(()=>{stableWsSyncPromise=null;});
  return stableWsSyncPromise;
}
let sessionSync2011=null;
async function reconcileKnownChats(deviceId){
  if(!deviceId||document.visibilityState!=='visible'||!hasKnownSessionRooms())return false;
  updateAppSyncWatchdog();
  if(sessionSync2011)return sessionSync2011;
  const work=(async()=>{
    const desired=getSessionDeviceId()||deviceId;
    const wsReady=await ensureWsConnected(desired).catch(()=>false);
    if(wsReady){
      if(state.roomId&&activeChatDeviceId)flushPendingReads(state.roomId,activeChatDeviceId);
      const syncComplete=await syncAllRoomsAfterReconnect(desired).catch(()=>false);
      if(syncComplete)return true;
    }
    return refreshKnownChatsUnread().catch(()=>false);
  })().finally(()=>{if(sessionSync2011===work)sessionSync2011=null;});
  sessionSync2011=work;return work;
}
function stableWsShouldRun(){return Boolean(stableWsDesiredDeviceId&&hasKnownSessionRooms());}
function clearStableWsReconnect(){return Boolean(window.FPConnection170?.clearReconnect?.());}
function scheduleStableWsReconnect(){
  return Boolean(window.FPConnection170?.scheduleReconnect?.({
    manualClose:window.FPConnection170?.isManualClose?.()===true,
    shouldRun:stableWsShouldRun(),
    online:navigator.onLine!==false,
    getDesiredDeviceId:()=>stableWsDesiredDeviceId
  }));
}
function shouldRunAppSyncWatchdog(){return document.visibilityState==='visible'&&hasKnownSessionRooms();}
function stopAppSyncWatchdog(){if(appSyncWatchdogTimer){clearInterval(appSyncWatchdogTimer);appSyncWatchdogTimer=null;}}
function runAppSyncWatchdog(){
  if(!shouldRunAppSyncWatchdog()){stopAppSyncWatchdog();return;}
  const deviceId=getSessionDeviceId()||String(activeChatDeviceId||'').trim();
  if(!deviceId){stopAppSyncWatchdog();return;}
  if(navigator.onLine===false){setLocalConnectionState('disconnected');return;}
  const ws=state.ws;
  if(!ws||ws.readyState!==WebSocket.OPEN||ws.deviceId!==deviceId){void reconcileKnownChats(deviceId);return;}
  if(!sendStableClientState(null,{force:true})){window.FPConnection170?.requestClose?.(ws);return;}
  setLocalConnectionState('connected');
  void refreshKnownChatsUnread().catch(()=>{});
}
function updateAppSyncWatchdog(){
  if(!shouldRunAppSyncWatchdog()){stopAppSyncWatchdog();return;}
  if(!appSyncWatchdogTimer)appSyncWatchdogTimer=setInterval(runAppSyncWatchdog,APP_SYNC_WATCHDOG_INTERVAL_MS);
}
function sendStableClientState(visibleOverride=null,{force=false}={}){
  const ws=state.ws;
  if(!ws||ws.readyState!==WebSocket.OPEN)return false;
  const visible=visibleOverride===null?document.visibilityState==='visible':Boolean(visibleOverride);
  const local206=state.chats.filter(c=>c.mode206==='private').map(c=>c.roomId).sort();
  const catalog206=ws.catalog206?state.chats.map(c=>c.roomId).sort():undefined;
  const group230=window.FPGroups230?.activeId?.();
  const frame=JSON.stringify({type:'client:state',activeRoomId:state.roomId||null,visible,local206,catalog206,...(group230?{group230}:{})});
  if(!force&&ws.lastClientState2011===frame)return true;
  try{ws.send(frame);ws.lastClientState2011=frame;return true;}catch{return false;}
}
function handleStableWsPayload(payload,deviceId){
  if(window.FPGroups230?.ingest(payload))return Promise.resolve();
  if(window.FPLocation194?.ingest(payload))return Promise.resolve();
  if(window.FPChecklist189?.ingest(payload))return Promise.resolve();
  if(payload?.type==='read:changed216'||payload?.type==='read:privacy216'){window.FPRead216?.invalidate(payload);return Promise.resolve();}
  if(handleWsPresenceUpdate(payload)||handleWsMessageAck(payload)||handleWsMessageStatus(payload)||handleWsUnreadState(payload)||handleWsReactionUpdate188(payload)||handleWsProfileCard(payload))return Promise.resolve();
  if(payload?.type==='message:new'&&payload.message&&payload.roomId){noteUnreadEvent(payload.roomId);return processStableIncomingMessage(payload.roomId,payload.message,deviceId,{notify:true});}
  return Promise.resolve();
}
function connectStableWs(deviceId,timeoutMs=8000){
  const safeDeviceId=String(deviceId||'').trim();
  if(!safeDeviceId)return Promise.resolve(false);
  const current=state.ws;
  if(current?.readyState===WebSocket.OPEN&&current.deviceId===safeDeviceId){sendStableClientState();return Promise.resolve(true);}
  if(current?.readyState===WebSocket.CONNECTING&&current.deviceId===safeDeviceId&&stableWsConnectPromise)return stableWsConnectPromise;
  clearStableWsReconnect();
  const socketGeneration=window.FPConnection170.beginReplacement({manual:false});
  const protocol=location.protocol==='https:'?'wss':'ws';
  let ws;
  const catalog206=!!localStorage.getItem('fpchat:account200');
  try{ws=new WebSocket(`${protocol}://${location.host}?device=${encodeURIComponent(safeDeviceId)}${catalog206?"&catalog206=1":""}`);}catch{scheduleStableWsReconnect();return Promise.resolve(false);}
  ws.deviceId=safeDeviceId;ws.catalog206=catalog206;
  ws.isFpCurrent=()=>window.FPConnection170.isCurrent(ws,socketGeneration);
  if(!window.FPConnection170.adoptCurrent(ws,socketGeneration)){window.FPConnection170.requestClose(ws);scheduleStableWsReconnect();return Promise.resolve(false);}
  stableWsConnectDeviceId=safeDeviceId;
  let promise;
  promise=new Promise((resolve)=>{
    let settled=false;
    const timer=setTimeout(()=>{if(settled)return;window.FPConnection170?.requestClose?.(ws);finish(false);},timeoutMs);
    const finish=(ok)=>{if(settled)return;settled=true;clearTimeout(timer);if(stableWsConnectPromise===promise)stableWsConnectPromise=null;resolve(Boolean(ok&&ws.isFpCurrent()&&ws.readyState===WebSocket.OPEN));};
    let incomingChain=Promise.resolve();
    ws.onopen=()=>{if(!ws.isFpCurrent())return;window.FPConnection170?.resetReconnectAttempt?.();window.FPConnection170?.setManualClose?.(false);setLocalConnectionState('connected');sendStableClientState();resetPendingReadAttempts();for(const [id,entry] of pendingReadQueue)if(entry.deviceId===safeDeviceId)flushPendingReads(id,safeDeviceId);for(const [id,entry] of pendingReceivedQueue)if(entry.deviceId===safeDeviceId)flushPendingReceived(id,safeDeviceId);resendPendingTextMessages();finish(true);window.FPChatAvatars206?.resync({connection:true});window.FPRead216?.invalidate({roomId:state.roomId});window.FPChecklist189?.refreshMounted();window.FPLocation194?.refreshMounted();void window.FPSyncCoordinator176.syncAfterReconnect(safeDeviceId);};
    ws.onerror=()=>{if(!ws.isFpCurrent())return;setLocalConnectionState('disconnected');window.FPConnection170?.requestClose?.(ws);};
    ws.onclose=()=>{if(!ws.isFpCurrent()){finish(false);return;}window.FPConnection170.releaseCurrent(ws,socketGeneration);resetPendingReadAttempts();setLocalConnectionState('disconnected');finish(false);if(!window.FPConnection170.isManualClose()&&stableWsShouldRun())scheduleStableWsReconnect();};
    ws.onmessage=(event)=>{if(!ws.isFpCurrent())return;incomingChain=incomingChain.then(async()=>{let payload;try{payload=JSON.parse(event.data);}catch{return;}if(ws.isFpCurrent())await handleStableWsPayload(payload,safeDeviceId);}).catch(()=>{});};
  });
  stableWsConnectPromise=promise;
  return promise;
}
function ensureStableWsConnected(deviceId,timeoutMs=8000){
  const safeDeviceId=String(deviceId||'').trim();
  if(!safeDeviceId)return Promise.resolve(false);
  stableWsDesiredDeviceId=safeDeviceId;
  window.FPConnection170?.setManualClose?.(false);
  if(navigator.onLine===false){setLocalConnectionState('disconnected');return Promise.resolve(false);}
  if(state.ws?.readyState===WebSocket.OPEN&&state.ws.deviceId===safeDeviceId){setLocalConnectionState('connected');sendStableClientState();return Promise.resolve(true);}
  if(state.ws?.readyState===WebSocket.CONNECTING&&state.ws.deviceId===safeDeviceId&&stableWsConnectPromise)return stableWsConnectPromise;
  setLocalConnectionState('connecting');
  return connectStableWs(safeDeviceId,timeoutMs);
}
function sendClientState(visibleOverride=null){return sendStableClientState(visibleOverride);}
function ensureWsConnected(deviceId,timeoutMs=8000){
  const manager=window.FPConnection170;
  if(manager?.ensureConnected)return manager.ensureConnected(deviceId,timeoutMs);
  return ensureStableWsConnected(deviceId,timeoutMs);
}
function connectWs(deviceId){return ensureWsConnected(deviceId);}


function toggleRoomMute206(roomId){state.roomMute[roomId]=!state.roomMute[roomId];saveRoomMute();renderChats();const st=STORAGE.get(STORAGE.roomState(roomId));if(st?.deviceId){fetch('/api/push/mute-room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId,deviceId:st.deviceId,muted:state.roomMute[roomId]})}).catch(()=>{});if(!state.roomMute[roomId])syncRoomPushSubscription(roomId).catch(()=>{});}}
function showRoomMenu(roomId,x,y){els.context.innerHTML='';[...(state.roomId===roomId?[['Поиск по сообщениям',()=>window.FPHistory174?.openRoomSearch()]]:[]),...(window.FPAccount200?.roomActions(roomId)||[]),...([window.FPContacts201?.roomAction(roomId)].filter(Boolean)),['Переименовать у себя',()=>{const v=prompt('Новое имя',state.roomNames[roomId]||''); if(v!==null){if(v.trim())state.roomNames[roomId]=v.trim(); else delete state.roomNames[roomId]; saveRoomNames(); renderChats(); if(state.roomId===roomId)openChat(roomId);}}],[state.roomMute[roomId]?'Включить уведомления в этом чате':'Выключить уведомления в этом чате',()=>{toggleRoomMute206(roomId);}],['Скопировать invite-ссылку',()=>{const st=STORAGE.get(STORAGE.roomState(roomId)); if(!st?.inviteLink){alert('Invite-ссылка уже использована или устарела.');return;} navigator.clipboard.writeText(st.inviteLink);} ],['Удалить из списка',()=>{if(confirm('Удалить чат из списка?')){state.chats=state.chats.filter(c=>c.roomId!==roomId);saveChats();hideMenu();if(state.roomId===roomId){window.FPConnection170?.closeCurrent?.({manual:true});state.roomId=null;}setView('chats');renderChats();if(typeof updatePushBadge==='function')updateUnreadPresentation();}}]].forEach(([t,fn],idx)=>{const b=document.createElement('button');b.className='context-item'+(t.includes('Удалить')?' danger':'');if(idx>0)b.dataset.sep='1';b.textContent=t;b.onclick=()=>{fn();hideMenu()};els.context.appendChild(b)});els.context.classList.remove('hidden');const margin=8;let left=x;let top=y;const rect=els.context.getBoundingClientRect();if(left+rect.width>window.innerWidth-margin){left=window.innerWidth-rect.width-margin;}if(top+rect.height>window.innerHeight-margin){top=window.innerHeight-rect.height-margin;}left=Math.max(margin,left);top=Math.max(margin,top);els.context.style.left=left+'px';els.context.style.top=top+'px';els.context.onclick=(e)=>{e.stopPropagation()};}
function hideMenu(){els.context.classList.add('hidden')}
els.context?.addEventListener('click',(event)=>{
  if(Date.now()<roomMenuTouchLockUntil){
    event.preventDefault();
    event.stopImmediatePropagation();
  }
},true);
document.addEventListener('touchstart',(event)=>{
  if(!isMobileViewport()||event.touches?.length!==1)return;
  roomMenuTouchSession={startedAt:Date.now(),wasVisible:!els.context?.classList.contains('hidden')};
},{capture:true,passive:true});
document.addEventListener('touchend',()=>{
  if(!isMobileViewport())return;
  const session=roomMenuTouchSession;
  const menuOpenedDuringTouch=!session.wasVisible&&!els.context?.classList.contains('hidden');
  if(menuOpenedDuringTouch&&Date.now()-session.startedAt>=500){
    roomMenuTouchLockUntil=Date.now()+700;
  }
  roomMenuTouchSession={startedAt:0,wasVisible:false};
},{capture:true,passive:true});
document.addEventListener('touchcancel',()=>{
  roomMenuTouchSession={startedAt:0,wasVisible:false};
},{capture:true,passive:true});
document.addEventListener('click',hideMenu);
function parseInviteInput(value){const raw=String(value||'').trim();if(!raw)return {error:'empty'};if(raw.includes('#'))return {error:'old_invite'};let inviteCode='';try{const url=new URL(raw,location.origin);const match=url.pathname.match(/^\/i\/([A-Z0-9]{16,64})$/i);if(match)inviteCode=match[1];}catch{}if(!inviteCode){const direct=raw.match(/^([A-Z0-9]{16,64})$/i);if(direct)inviteCode=direct[1];}if(!inviteCode)return {error:'invalid'};return {inviteCode};}

function renderJoin(){els.content.innerHTML=`<div class='panel'><h2>Присоединиться к чату</h2><label>Invite-ссылка</label><textarea id='joinInviteInput' placeholder='Вставьте invite-ссылку или invite-код'></textarea><p class='sys'>Ссылка действует до 24 часов и только один раз.</p><div class='panel-actions'><button id='joinBtn' class='btn btn-primary'>Присоединиться</button><button id='pasteJoinBtn' class='btn btn-secondary'>Вставить из буфера</button><button id='backBtn' class='btn btn-secondary'>Назад</button></div></div>`; document.getElementById('backBtn').onclick=()=>setView('chats'); document.getElementById('joinBtn').onclick=async()=>{const input=document.getElementById('joinInviteInput');await joinByInviteText(input?.value||'');}; document.getElementById('pasteJoinBtn').onclick=async()=>{if(!navigator.clipboard?.readText){alert('Буфер обмена недоступен. Вставьте ссылку вручную.');return;} try{const text=await navigator.clipboard.readText();const parsed=parseInviteInput(text);if(parsed?.error==='empty'){alert('В буфере обмена нет invite-ссылки.');return;}if(parsed?.error==='old_invite'){alert('В буфере старая invite-ссылка. Попросите новую ссылку.');return;}if(!parsed||parsed.error){alert('В буфере обмена не invite-ссылка FPChat.');return;}const input=document.getElementById('joinInviteInput');if(input)input.value=text;await joinByInviteText(text);}catch{alert('Не удалось прочитать буфер обмена. Вставьте ссылку вручную.');}};}
function renderCreate(){
  const byId=id=>document.getElementById(id);
  els.content.innerHTML=`<section class="panel hybrid206">
    <header><button id="backBtn" type="button" aria-label="Назад">‹</button><h2>Новый чат</h2></header>
    <div class="modes206" role="group" aria-label="Тип чата">
      <button id="direct206" aria-pressed="true"><svg viewBox="0 0 24 24"><path d="M20.5 11a8.5 8.5 0 0 1-12 8L3 20.5l1.6-5A8.5 8.5 0 1 1 20.5 11Z"/></svg>Личный чат</button>
      <button id="private206" aria-pressed="false"><svg viewBox="0 0 24 24"><rect x="4.5" y="10" width="15" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3"/></svg>Приватная комната</button>
    </div>
    <div id="chatOptions206">
      <p>Один диалог с собеседником. Найдите его по логину или отправьте ссылку.</p>
      <button id="searchUser206" class="btn btn-secondary">Найти по @логину</button>
    </div>
    <div id="privateOptions206" hidden>
      <p>Отдельная переписка по одноразовой ссылке. С одним человеком можно создать несколько комнат.</p>
      <label class="sync206">Синхронизировать с аккаунтом<input type="checkbox" role="switch" id="sync206"></label>
      <small id="syncHint206"></small>
      <label for="ttl206">Удалить комнату у обоих</label>
      <select id="ttl206"><option value="0">Без таймера</option><option value="1">Через 1 час</option><option value="24">Через сутки</option><option value="168">Через 7 дней</option></select>
      <small>Отсчёт начинается при создании комнаты.</small>
    </div>
    <label for="nickCreate">Ваше имя</label><input id="nickCreate" maxlength="48">
    <button id="createBtn" class="btn btn-primary">Создать ссылку</button>
    <div id="createOut" role="status" hidden></div>
  </section>`;
  window.FPGroups230?.mountCreate();
  const output=byId('createOut'),create=byId('createBtn'),sync=byId('sync206'),nick=byId('nickCreate');
  nick.value=state.nick;
  nick.readOnly=!!localStorage.getItem('fpchat:account200');
  const updateHint=()=>{byId('syncHint206').textContent=sync.checked?
    'Оба участника смогут открыть комнату на подключённых устройствах.':
    'Каждый участник увидит комнату только там, где открыл её. При выходе из аккаунта доступ с этого устройства будет потерян.';};
  let separate=false;
  function choose(value){
    separate=value;
    byId('direct206').setAttribute('aria-pressed',String(!value));
    byId('private206').setAttribute('aria-pressed',String(value));
    byId('chatOptions206').hidden=value;byId('privateOptions206').hidden=!value;
    create.textContent=value?'Создать приватную комнату':'Создать ссылку';
    updateHint();
  }
  byId('backBtn').onclick=()=>setView('chats');
  byId('direct206').onclick=()=>choose(false);
  byId('private206').onclick=()=>choose(true);
  sync.onchange=updateHint;
  byId('searchUser206').onclick=()=>{
    setView('chats');els.search.value='@';els.search.focus();
    els.search.dispatchEvent(new Event('input',{bubbles:true}));
  };
  create.onclick=async()=>{
    if(create.disabled)return;
    const mode206=separate?(sync.checked?'private-sync':'private'):'direct';
    const hours206=separate?Number(byId('ttl206').value):0;
    const controls=[create,byId('direct206'),byId('private206'),byId('ttl206'),sync,nick,byId('searchUser206')];
    controls.forEach(el=>el.disabled=true);
    create.textContent='Создаём ссылку…';
    try{
      const deviceId=getOrCreateDeviceId(),displayName=nick.value.trim()||state.nick;
      const secret=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
      const code=generateRecoveryCode(),{recoverySalt,recoveryVerifier,recoverySecretIv,recoverySecretCiphertext}=await buildRecoveryPayload(code,secret);
      if(!output.isConnected)return;
      const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({displayName,deviceId,roomSecret:secret,mode206,hours206,recoverySalt,recoveryVerifier,recoverySecretIv,recoverySecretCiphertext})});
      const data=await res.json();
      if(!res.ok||!data.ok||!data.publicId||!data.inviteLink||data.mode206!==mode206)throw Error('ROOM_CREATE');
      state.nick=displayName;localStorage.setItem(STORAGE.nick,state.nick);
      const {publicId,inviteLink,inviteExpiresAt,expires206}=data;
      STORAGE.set(STORAGE.roomState(publicId),{secret,deviceId,recoveryCode:code,inviteLink,inviteExpiresAt,mode206,expires206});
      upsertChat(publicId,{mode206,expires206});
      if(mode206==='private')sendClientState();
      if(state.notif.enabled)syncRoomPushSubscription(publicId).catch(()=>{});
      if(!output.isConnected)return;
      create.hidden=true;byId('searchUser206').hidden=true;
      output.hidden=false;
      output.innerHTML=`<label for="inv">Одноразовая ссылка</label><textarea id="inv" rows="2" readonly></textarea>
        <small>Ссылка действует до ${new Date(inviteExpiresAt).toLocaleString('ru-RU')}. Если никто не присоединится, чат будет удалён.</small>
        <div class="panel-actions"><button id="copyInv" class="btn btn-secondary">Копировать</button><button id="shareInv" class="btn btn-secondary">Поделиться</button></div>
        <details><summary>Код восстановления чата</summary>
          <textarea id="rec" rows="1" readonly></textarea><small>Код работает только с сохранённым идентификатором участника. Не пересылайте его.</small>
          <button id="saveRec" class="btn btn-secondary">Сохранить код</button></details>
        <button id="goChat" class="btn btn-primary">Перейти в чат</button>`;
      byId('inv').value=inviteLink;byId('rec').value=code;
      byId('copyInv').onclick=async e=>{
        const button=e.currentTarget;
        try{await navigator.clipboard.writeText(inviteLink);button.textContent='Скопировано';}
        catch{byId('inv')?.select();button.textContent='Скопируйте вручную';}
      };
      byId('shareInv').onclick=async()=>{
        if(!navigator.share)return byId('copyInv').click();
        try{await navigator.share({text:inviteLink});}catch(e){if(e.name!=='AbortError')byId('copyInv')?.click();}
      };
      byId('saveRec').onclick=()=>downloadRecoveryCode(code);
      byId('goChat').onclick=()=>openChat(publicId);
      output.scrollIntoView({block:'nearest'});
    }catch(e){
      if(!output.isConnected)return;
      controls.forEach(el=>el.disabled=false);choose(separate);
      output.hidden=false;output.textContent='Не удалось создать чат. Проверьте соединение и версию сервера.';
    }
  };
}
function renderRestore(){els.content.innerHTML=`<div class='panel'><h2>Восстановить</h2><label>Ваш ник</label><input id="nickRestore" value="${safeText(state.nick)}"/><label>Recovery-код</label><input id='recCode'/><div class='panel-actions'><button id='restoreBtn' class='btn btn-primary'>Восстановить</button><button id='backBtn' class='btn btn-secondary'>Назад</button></div><div id='restoreOut'></div></div>`; document.getElementById('backBtn').onclick=()=>setView('chats'); document.getElementById('restoreBtn').onclick=async()=>{const restoreBtn=document.getElementById('restoreBtn');const output=document.getElementById('restoreOut');const baseText='Восстановить';restoreBtn.disabled=true;restoreBtn.classList.add('btn-loading');restoreBtn.textContent='Восстановление...';try{const recoveryCode=document.getElementById('recCode').value.trim().toUpperCase(); state.nick=document.getElementById('nickRestore').value.trim()||state.nick; localStorage.setItem(STORAGE.nick,state.nick); const deviceIds=getKnownDeviceIds(); if(!deviceIds.length) throw new Error('Восстановление доступно только с устройства участника чата.'); const res=await fetch('/api/recover',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({recoveryCode,deviceIds})}); if(!res.ok){const msg=res.status===403?'Восстановление доступно только с устройства участника чата.':'Ошибка восстановления'; throw new Error(msg);} const d=await res.json(); if(!d.deviceId) throw new Error('Восстановление невозможно: отсутствует deviceId в recovery.'); const roomId=d.publicId; const mat=await crypto.subtle.importKey('raw',new TextEncoder().encode(recoveryCode),'PBKDF2',false,['deriveKey']); const rk=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64.decode(d.recoverySalt),iterations:250000,hash:'SHA-256'},mat,{name:'AES-GCM',length:256},false,['decrypt']); const pl=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64.decode(d.recoverySecretIv)},rk,b64.decode(d.recoverySecretCiphertext)); STORAGE.set(STORAGE.roomState(roomId),{secret:new TextDecoder().decode(pl),deviceId:d.deviceId,recoveryCode}); upsertChat(roomId,{}); if(state.notif.enabled)syncRoomPushSubscription(roomId).catch(()=>{}); if(!output?.isConnected)return;output.innerHTML=`<p>Чат восстановлен</p><button id='goRest' class='btn btn-primary'>Перейти в чат</button>`; document.getElementById('goRest').onclick=()=>openChat(roomId);}catch(e){if(!restoreBtn.isConnected)return;alert(e.message||'Ошибка восстановления');restoreBtn.disabled=false;restoreBtn.classList.remove('btn-loading');restoreBtn.textContent=baseText;}};}
async function fetchVersionInfo(){
  const loaded=window.FPBoot152?.version();
  return loaded?.build ? `Версия: ${loaded.version} / build ${loaded.build}` : 'Версия: —';
}
async function refreshSettingsVersionLine(){
  settingsVersionInfo=await fetchVersionInfo();
  const el=document.getElementById('settingsVersion');
  if(el)el.textContent=settingsVersionInfo;
}

function isStandalonePwa(){return window.FPPwa195.standalone();}
function isIosDevice(){return window.FPPwa195.ios();}
function getInstallHelpText(){return window.FPPwa195.helpText();}
function updateInstallUi(){
  const help=document.getElementById('installHelpText');
  const btn=document.getElementById('installPwaBtn');
  if(help)help.textContent=getInstallHelpText();
  if(!btn)return;
  btn.textContent=window.FPPwa195.canPrompt()?'Установить FPChat':isStandalonePwa()?'Приложение открыто':'Как установить FPChat';
  btn.disabled=isStandalonePwa()&&!window.FPPwa195.canPrompt();
}
async function handleInstallClick(){
  const result=await window.FPPwa195.requestInstall();
  if(result==='accepted')alert('Запрос на установку принят. Откройте новый ярлык FPChat и проверьте чаты.');
  else if(['manual','standalone','error'].includes(result))alert(window.FPPwa195.helpText({migration:true}));
}
function renderSettings(){els.content.innerHTML=`<div class='panel'><h2>Настройки</h2><label>Ваш ник</label><input id="nick" value="${safeText(state.nick)}"/><label>Тема</label><select id='theme'><option value='auto'>Авто</option><option value='light'>Светлая</option><option value='dark'>Тёмная</option></select><div class='settings-section notification-settings'><h3>Уведомления</h3><label><input type='checkbox' id='nEnabled' ${state.notif.enabled?'checked':''}/> Включить уведомления</label><label><input type='checkbox' id='nText' ${state.notif.showText?'checked':''}/> Показывать текст сообщения</label><label><input type='checkbox' id='nSender' ${state.notif.hideSender?'checked':''}/> Скрывать отправителя</label><label><input type='checkbox' id='nSound' ${state.notif.sound?'checked':''}/> Звук нового сообщения</label><p id='notificationPermissionStatus' class='settings-hint'></p><button id='requestNotificationsBtn' type='button' class='btn btn-secondary'>Разрешить уведомления</button></div><div class='settings-section'><h3>Установка приложения</h3><p id='installHelpText' class='settings-hint'></p><button id='installPwaBtn' class='btn btn-secondary'>Установить FPChat</button></div><div id='settingsVersion' class='sys'>${settingsVersionInfo}</div><div class='panel-actions'><button id='save' class='btn btn-primary'>Сохранить</button><button id='backBtn' class='btn btn-secondary'>Назад</button></div></div>`;void refreshSettingsVersionLine(); document.getElementById('backBtn').onclick=()=>setView('chats'); const t=document.getElementById('theme'); t.value=localStorage.getItem(STORAGE.theme)||'auto'; t.onchange=()=>applyTheme(t.value); const toggle=()=>updateNotificationOptionControls(); document.getElementById('nEnabled').onchange=async()=>{if(document.getElementById('nEnabled').checked){await ensurePushSubscription({requestPermission:true,showErrors:true});}toggle();renderNotificationPermissionStatus();}; toggle();renderNotificationPermissionStatus();bindClick('requestNotificationsBtn',enableNotificationsFromSettings);bindClick('installPwaBtn',handleInstallClick);updateInstallUi(); document.getElementById('save').onclick=async()=>{state.nick=document.getElementById('nick').value.trim()||state.nick;localStorage.setItem(STORAGE.nick,state.nick);state.notif=normalizeNotificationSettings({enabled:document.getElementById('nEnabled').checked,showText:document.getElementById('nText').checked,hideSender:document.getElementById('nSender').checked,sound:document.getElementById('nSound').checked});STORAGE.set(STORAGE.notif,state.notif);let pushReady=true;if(!state.notif.enabled){await unsubscribeAllPushDevices();}else{const subscription=await ensurePushSubscription({requestPermission:true,showErrors:true});if(subscription){await syncAllPushSubscriptions({subscription});await updateAllPushSettings();}else pushReady=false;}renderNotificationPermissionStatus();alert(pushReady?'Сохранено':'Сохранено. Уведомления включены в FPChat, но разрешение браузера или push-подписка не выданы.');};}
function applyTheme(v){if(window.FPAppearance215)return window.FPAppearance215.applyTheme(v);localStorage.setItem(STORAGE.theme,v);const root=document.documentElement;if(v==='auto'){root.dataset.theme=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';} else root.dataset.theme=v;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',root.dataset.theme==='dark'?'#162337':'#f6f9fd');}
function buildNotificationText(sender,text,notif=state.notif){
  const body=notif.showText?window.FPMessagePreview225.notification(text):'Новое сообщение';
  return notif.hideSender||!sender?body:`${sender}: ${body==='Новое сообщение'?'новое сообщение':body}`;
}
let notificationAudio=null;
function shouldShowInAppToast({roomId,mine}){if(mine)return false;if(!state.notif.enabled)return false;if(state.roomMute[roomId])return false;if(document.visibilityState!=='visible')return false;if(roomId===state.roomId)return false;return true;}
function shouldPlayNotificationSound({roomId,mine}){if(mine)return false;if(!state.notif.enabled)return false;if(!state.notif.sound)return false;if(state.roomMute[roomId])return false;if(document.visibilityState!=='visible')return false;if(roomId===state.roomId)return false;return true;}
function playNotificationSoundSafe(){if(!notificationAudio)notificationAudio=new Audio('data:audio/wav;base64,UklGRlQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YTAAAAABAQEB');notificationAudio.currentTime=0;notificationAudio.play().catch(()=>{});}
function playNotificationSound({roomId,mine}){if(!shouldPlayNotificationSound({roomId,mine}))return;playNotificationSoundSafe();}
function ensureToastRoot(){let root=document.getElementById('toastRoot');if(root)return root;root=document.createElement('div');root.id='toastRoot';document.body.appendChild(root);return root;}
function showInAppToast({roomId,roomName,sender,text}){
  if(!state.notif.enabled||state.roomMute[roomId])return;
  const visible=document.visibilityState==='visible';
  if(visible&&state.roomId===roomId&&isMessagesAtBottom())return;
  const root=ensureToastRoot();while(root.children.length>=3){root.removeChild(root.firstElementChild);}
  const toast=document.createElement('button');toast.className='fp-toast';toast.type='button';
  const t=document.createElement('strong');
  const title=state.notif.hideSender?'FPChat':roomName||`Комната ${shortId(roomId)}`;
  t.textContent=title;
  const b=document.createElement('div');
  // A direct chat's title already identifies its sender. When hidden, neither
  // the title nor the body may identify the sender/chat.
  b.textContent=buildNotificationText(String(sender||'').trim()===String(title).trim()?'':sender,text);
  toast.appendChild(t);toast.appendChild(b);toast.onclick=()=>{openChat(roomId);toast.remove();};
  root.appendChild(toast);setTimeout(()=>toast.remove(),4000);
}
function notifyIncoming(sender,text,roomId,mine=false,message=null){
  if(shouldShowInAppToast({roomId,mine})){
    const preview=window.FPMessagePreview225.messageNotification(text,message);
    showInAppToast({roomId,roomName:state.roomNames[roomId],sender,text:preview});
  }
  playNotificationSound({roomId,mine});
}

function bindClick(id,handler){const el=document.getElementById(id); if(el) el.onclick=handler; return el;}
window.addEventListener(window.FPPwa195.EVENT,updateInstallUi);

bindClick('emptyCreateBtn',()=>setView('create'));
bindClick('emptyRestoreBtn',()=>setView('restore'));
bindClick('emptyJoinBtn',()=>setView('join'));
bindClick('mobileMenuBtn',toggleMobileMenu);
bindClick('sidebarCloseBtn',closeMobileMenu);
els.sidebarOverlay?.addEventListener('click',closeMobileMenu);
document.addEventListener('keydown',(e)=>{if(e.key==='Escape')closeMobileMenu();});
window.addEventListener('resize',()=>{if(!isMobileViewport())closeMobileMenu();});
document.addEventListener('touchstart',(e)=>{
  // Build 173: the legacy drawer swipe is fallback-only once the gesture owner is active.
  if(window.FPGesture135)return;
  if(!isMobileViewport())return;
  if(els.sidebar?.classList.contains('open'))return;
  if(!els.context?.classList.contains('hidden'))return;
  const touch=e.touches?.[0];
  if(!touch)return;
  if(touch.clientX>32)return;
  edgeSwipe={active:true,startX:touch.clientX,startY:touch.clientY,tracking:true};
},{passive:true});
document.addEventListener('touchmove',(e)=>{
  if(window.FPGesture135){edgeSwipe.tracking=false;return;}
  if(!edgeSwipe.tracking)return;
  const touch=e.touches?.[0];
  if(!touch)return;
  const dx=touch.clientX-edgeSwipe.startX;
  const dy=touch.clientY-edgeSwipe.startY;
  if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>16){
    edgeSwipe.tracking=false;
    return;
  }
  if(dx>70&&Math.abs(dy)<40){
    openMobileMenu();
    edgeSwipe.tracking=false;
  }
},{passive:true});
document.addEventListener('touchend',()=>{edgeSwipe.tracking=false;},{passive:true});
document.addEventListener('touchcancel',()=>{edgeSwipe.tracking=false;},{passive:true});
let appResumeTimer174=null,appResumeWork174=null;
const handleAppResume=()=>{
  if(appResumeWork174)return appResumeWork174;
  if(document.visibilityState!=='visible'||navigator.onLine===false)return;
  checkAppVersionOnEntry();void dispatchConversationPush230(window.FPAccount200?.readPush218());flushDirtyDrafts2202();flushPendingReads(state.roomId,activeChatDeviceId);updateAppSyncWatchdog();
  const work=Promise.resolve(window.FPSyncCoordinator176.syncAfterResume()).catch(()=>false).finally(()=>{if(appResumeWork174===work)appResumeWork174=null;});
  appResumeWork174=work;return work;
};
window.FPLifecycle170?.subscribe(event=>{
  if(['background','pagehide','beforeunload'].includes(event.lastType)){
    clearTimeout(appResumeTimer174);appResumeTimer174=null;
    stopAppSyncWatchdog();flushDirtyDrafts2202(true);window.FPGroups230?.suspend?.();saveViewStateForLifecycle();checkpointReload230();sendClientState(false);return;
  }
  if(event.lastType==='offline'){if(hasKnownSessionRooms())setLocalConnectionState('disconnected');return;}
  if(!window.FPMediaSend170||!event.pageActive||event.visibility!=='visible')return;
  if(['foreground','focus','online','pageshow'].includes(event.lastType)){
    scrollCoordinator.positionState?.retry();
    if(event.lastType==='pageshow')lastLifecycleViewStateSaveAt=0;
    if(appResumeTimer174===null)appResumeTimer174=setTimeout(()=>{appResumeTimer174=null;void handleAppResume();},0);
  }
});

window.addEventListener('popstate',()=>{if(history.state?.fpchatGuard&&history.state.fpchatDocument===appHistoryDocument)return;const handled=window.FPBack192?.consumeNativeBack?.()||handleAndroidBackNavigation();if(handled)pushAppHistoryState();});

document.querySelectorAll('.nav-btn').forEach(b=>b.onclick=()=>{setView(b.dataset.view); closeMobileMenu();});document.querySelectorAll('[data-tab201]').forEach(b=>b.onclick=()=>setView(b.dataset.tab201)); els.search.oninput=renderChats;
document.addEventListener('click',(event)=>{const target=event.target?.closest?.('.chat-row,#createBtn,#joinBtn,#pasteJoinBtn,#restoreBtn');if(target)void maybeRequestNotificationsFromUserGesture();},true);
pushAppHistoryState();
let initialNavigation193Done=false,pendingRoomPush193=null,pushOpening218=null,pushRetry218=null;
(async()=>{
  if(window.FPStartup174?.ready&&!(await FPStartup174.ready)){
    els.content.innerHTML='<div class="panel"><p>Не удалось загрузить приложение. Обновите страницу.</p><button class="btn" onclick="location.reload()">Повторить</button></div>';
    hideBootSplash();return;
  }
  window.FPBoot152?.mark186?.('owners-ready');
  window.FPBoot152?.mark186?.('service-worker-start');
  await registerServiceWorker();
  window.FPBoot152?.mark186?.('service-worker-ready');
  window.FPBoot152?.mark186?.('update-start');
  const updateStarted=await checkAppVersionOnEntry('boot');
  window.FPBoot152?.mark186?.('update-ready');
  if(updateStarted)return;
  // Build 181: NotificationManager181 loads immediately after app.js and is
  // the only owner that performs notification subscription synchronization.
  applyTheme(localStorage.getItem(STORAGE.theme)||'auto');
  const inv=parseInvite();
  const chat=parseChat();
  const reload=!inv&&!window.FPAccount200?.readPush218()&&!location.hash&&!location.search?readReloadChat230():null;

  if(inv){
    if(inv.error==='legacy'){alert('Старая invite-ссылка больше не поддерживается. Попросите новую ссылку.');hideBootSplash();return;}
    await routeConversationLink230({kind:'invite',id:inv.inviteCode});
    hideBootSplash();
    return;
  }

  if(chat){
    const hasAccess=STORAGE.get(STORAGE.roomState(chat));
    if(hasAccess){
      upsertChat(chat,{});
      const params=new URLSearchParams(location.search);
      const fromPush=params.get('push')==='1';
      const pushId=Number(params.get('messageId'))||null;
      if(fromPush){
        // Keep the target until room join + render have completed; the
        // account boot also captures it before redirecting to the PIN screen.
        const target=window.FPAccount200?.capturePush218();
        if(target)pendingRoomPush193=target;
        else {window.FPAccount200?.cleanPushUrl218();showChatsList();}
      }else if(window.FPAccount200?.readPush218()?.type!=='open-chat'){await routeConversationLink230({kind:'room',id:chat});restoreRoomPanel230(reload);}
      hideBootSplash();
      return;
    }
    if(new URLSearchParams(location.search).get('push')==='1'){
      const target=window.FPAccount200?.capturePush218();
      if(target){pendingRoomPush193=target;showChatsList();hideBootSplash();return;}
      window.FPAccount200?.cleanPushUrl218();showChatsList();hideBootSplash();return;
    }
    showNoRoomAccess230();
    hideBootSplash();
    return;
  }

  if(reload?.kind==='room'&&state.chats.some(c=>c.roomId===reload.id)&&STORAGE.get(STORAGE.roomState(reload.id))?.secret){
    await openChat(reload.id);
    if(state.roomId===reload.id){restoreRoomPanel230(reload);hideBootSplash();return;}
  }
  if(reload?.kind==='screen'){setView(reload.id);if(reload.id==='settings'){pendingSettingsReload230=reload;window.FPSettings131?.restore?.(takeSettingsReload230());}hideBootSplash();return;}
  showChatsList();
  if(reload?.kind==='group')pendingGroupReload230=reload;
  if(!els.appRoot?.dataset.pane) showListPane();
  hideBootSplash();
})().finally(()=>{
  initialNavigation193Done=true;window.fpNavigationReady230=true;
  const stored=window.FPAccount200?.readPush218();
  const pending=stored||pendingRoomPush193;pendingRoomPush193=null;
  if(pending)void dispatchConversationPush230(pending);
  window.dispatchEvent(new Event('fpchat:push-ready218'));
});
function urlB64ToUint8Array(base64String){const padding='='.repeat((4-base64String.length%4)%4);const base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');const rawData=atob(base64);return Uint8Array.from([...rawData].map(c=>c.charCodeAt(0)));}
async function registerServiceWorker(){if(!('serviceWorker' in navigator))return null;try{return await navigator.serviceWorker.register('/sw.js');}catch{return null;}}

// Pull-to-refresh remains exclusive to the idle chat list. Version discovery
// on resume is non-disruptive; only cold boot or an explicit list refresh may install.
function isMainListRefreshSafe207(){
  if(document.visibilityState!=='visible'||state.view!=='chats'||state.roomId||window.FPGroups230?.isOpen()||els.appRoot?.dataset.pane!=='list')return false;
  if(els.sidebar?.classList.contains('open')||window.FPRoomContext170?.pending?.())return false;
  if(window.FPLayer173?.topLayer?.()&&window.FPLayer173.topLayer()!=='base')return false;
  if(els.search?.value?.trim()||document.activeElement?.closest?.('input,textarea,select,[contenteditable=true]'))return false;
  return !window.FPMediaSend170?.hasPending?.()&&!window.FPForward214?.hasPending()&&!document.querySelector('dialog[open],.media-viewer-overlay,.media-preview-overlay');
}
function canApplyAppUpdate207(reason,epoch){
  if(epoch!==navigationEpoch207||document.visibilityState!=='visible')return false;
  if(reason==='boot')return !initialNavigation193Done&&!!document.getElementById('bootSplash')&&!state.roomId;
  return reason==='refresh'&&isMainListRefreshSafe207();
}
async function refreshMainList207(){
  const result=status=>({status});
  if(!isMainListRefreshSafe207())return result('cancelled');
  if(appRefreshFlight207)return appRefreshFlight207;
  const epoch=navigationEpoch207,current=()=>epoch===navigationEpoch207&&isMainListRefreshSafe207();
  const task=(async()=>{
    if(navigator.onLine===false)return result('offline');
    if(await checkAppVersionOnEntry('refresh'))return result('updated');
    if(!current())return result('cancelled');
    const account=window.FPAccount200;
    let succeeded=0,failed=0;
    // Refresh the account snapshot first, as it can add newly synced chats.
    if(account?.read?.(account.MARK))try{await account.sync();succeeded++;}catch{failed++;}
    if(!current())return result('cancelled');
    const desired=getSessionDeviceId();
    if(hasKnownSessionRooms()&&desired&&(state.ws?.readyState!==WebSocket.OPEN||state.ws.deviceId!==desired))
      void ensureWsConnected(desired).catch(()=>false);
    // The list only needs previews/unread counters, not the entire history
    // of every room nor a ready WebSocket. Background sync stays with its
    // existing reconnect owner and shares the unread worker if in progress.
    const [rooms,system,group]=await Promise.all([
      hasKnownSessionRooms()?refreshKnownChatsUnread({report219:true}):Promise.resolve({refreshed:0,superseded:0,failed:0}),
      window.FPSystem144?.refresh({report219:true})||Promise.resolve(null),
      window.FPSyncCoordinator176?.refreshGroups()||Promise.resolve(null)
    ]);
    succeeded+=rooms.refreshed+rooms.superseded;failed+=rooms.failed;
    if(system){if(system.ok)succeeded++;else failed++;}
    if(group){if(group.ok)succeeded++;else failed++;}
    if(!current())return result('cancelled');
    window.FPChatAvatars206?.resync({connection:true});
    renderChats();
    if(navigator.onLine===false)return result(succeeded?'partial':'offline');
    return result(failed?(succeeded?'partial':'error'):'success');
  })().catch(()=>result('error')).finally(()=>{if(appRefreshFlight207===task)appRefreshFlight207=null;});
  appRefreshFlight207=task;return task;
}
async function applyAppUpdate(reason,epoch){
  if(!pendingAppBuild207||!canApplyAppUpdate207(reason,epoch))return false;
  try{
    if('serviceWorker' in navigator){
      const regs=await navigator.serviceWorker.getRegistrations();
      for(const reg of regs){
        if(!canApplyAppUpdate207(reason,epoch))return false;
        try{await reg.update();}catch{}
      }
    }
    if(!canApplyAppUpdate207(reason,epoch))return false;
    if('caches' in window){
      const keys=await caches.keys();
      if(!canApplyAppUpdate207(reason,epoch))return false;
      const managedMediaCache=String(window.FPStorage167?.cacheName||'fpchat-media-v167');
      await Promise.all(keys.filter((key)=>key!==managedMediaCache&&!String(key).startsWith('fpchat-media-v')).map((key)=>caches.delete(key)));
    }
  }catch{
    // The existing update recovery still permits a reload, but never after
    // the user has navigated into a room, form, viewer or another screen.
  }
  if(!canApplyAppUpdate207(reason,epoch))return false;
  localStorage.setItem(APP_BUILD_KEY,String(pendingAppBuild207));
  sessionStorage.setItem(APP_UPDATE_RELOADING_KEY,'1');
  pendingAppBuild207=0;
  location.reload();
  return true;
}
// Build identifiers may have multiple dotted components (e.g. 230.0.6).
// Compare numeric components, never coerce the complete identifier to Number.
function parseAppBuild207(value){
  const id=String(value??'').trim();
  if(!/^\d+(?:\.\d+)*$/.test(id))return null;
  const parts=id.split('.').map(Number);
  return parts.every(Number.isSafeInteger)?{id,parts}:null;
}
function compareAppBuild207(a,b){
  for(let i=0;i<Math.max(a.parts.length,b.parts.length);i++){
    const diff=(a.parts[i]??0)-(b.parts[i]??0);if(diff)return Math.sign(diff);
  }
  return 0;
}
async function checkAppVersionOnEntry(reason='detect'){
  const epoch=navigationEpoch207;
  if(appVersionCheckInFlight)return false;
  appVersionCheckInFlight=true;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),ROOM_SYNC_REQUEST_TIMEOUT_MS);
  try{
    const response=await fetch('/version.json',{cache:'no-store',signal:controller.signal});
    if(!response.ok)return false;
    const payload=await response.json();
    const serverBuild=parseAppBuild207(payload?.build);
    if(!serverBuild)return false;
    const localBuild=parseAppBuild207(localStorage.getItem(APP_BUILD_KEY));
    const isReloading=sessionStorage.getItem(APP_UPDATE_RELOADING_KEY)==='1';
    if(!localBuild){
      localStorage.setItem(APP_BUILD_KEY,serverBuild.id);
      return false;
    }
    const comparison=compareAppBuild207(serverBuild,localBuild);
    if(comparison>0){
      pendingAppBuild207=serverBuild.id;
      if(!canApplyAppUpdate207(reason,epoch))return false;
      setBootSplashText('Обновление приложения...','Применяем новую версию');
      return await applyAppUpdate(reason,epoch);
    }
    pendingAppBuild207=0;
    if(comparison<=0&&isReloading)sessionStorage.removeItem(APP_UPDATE_RELOADING_KEY);
    return false;
  }catch{
    return false;
  }finally{
    clearTimeout(timeout);appVersionCheckInFlight=false;
  }
}
let pushSetupInFlight=null;
let pushConfigCache=null;
let pushConfigPromise=null;
function canUsePushNotifications(){return typeof navigator!=='undefined'&&'serviceWorker' in navigator&&typeof window!=='undefined'&&'PushManager' in window&&typeof Notification!=='undefined';}
function getNotificationPermission(){return canUsePushNotifications()?Notification.permission:'unsupported';}
async function getPushConfig(){
  if(pushConfigCache)return pushConfigCache;
  if(pushConfigPromise)return pushConfigPromise;
  pushConfigPromise=fetch('/api/push/vapid-public-key',{cache:'no-store'}).then(async(response)=>{
    if(!response.ok)return {enabled:false};
    const payload=await response.json();
    return payload?.enabled&&typeof payload.publicKey==='string'&&payload.publicKey?{enabled:true,publicKey:payload.publicKey}:{enabled:false};
  }).catch(()=>({enabled:false})).then((config)=>{pushConfigCache=config;return config;}).finally(()=>{pushConfigPromise=null;});
  return pushConfigPromise;
}
async function ensurePushSubscription({requestPermission=false,showErrors=false}={}){
  if(pushSetupInFlight)return pushSetupInFlight;
  const run=async()=>{
    const fail=(message)=>{if(showErrors&&message)alert(message);return null;};
    if(!canUsePushNotifications())return fail('Push-уведомления недоступны в этом браузере или на этом устройстве.');
    if(pushConfigCache&&!pushConfigCache.enabled)return fail('Push-уведомления сейчас недоступны на сервере.');
    let permission=Notification.permission;
    if(permission==='denied')return fail('Уведомления запрещены браузером. Разрешите их для сайта в настройках браузера.');
    if(permission==='default'){
      if(!requestPermission)return null;
      try{
        permission=await Notification.requestPermission();
      }catch{
        return fail('Не удалось запросить разрешение на уведомления.');
      }
      if(permission!=='granted')return fail(permission==='denied'?'Уведомления запрещены браузером. Разрешите их для сайта в настройках браузера.':'Разрешение на уведомления не предоставлено.');
    }
    if(permission!=='granted')return null;
    const cfg=await getPushConfig();
    if(!cfg.enabled||!cfg.publicKey)return fail('Push-уведомления сейчас недоступны на сервере.');
    try{
      const registration=await navigator.serviceWorker.ready;
      let subscription=await registration.pushManager.getSubscription();
      if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlB64ToUint8Array(cfg.publicKey)});
      return subscription;
    }catch(error){
      console.warn('Push subscription failed',error);
      return fail('Не удалось включить push-уведомления. Попробуйте ещё раз.');
    }
  };
  const pending=run();
  pushSetupInFlight=pending;
  try{return await pending;}finally{if(pushSetupInFlight===pending)pushSetupInFlight=null;}
}
function serializePushSubscription(subscription){if(!subscription)return null;try{return typeof subscription.toJSON==='function'?subscription.toJSON():subscription;}catch{return null;}}
async function syncRoomPushSubscription(roomId,{requestPermission=false,showErrors=false,subscription=null}={}){
  if(!state.notif.enabled||state.roomMute[roomId])return false;
  const persisted=STORAGE.get(STORAGE.roomState(roomId));
  if(!persisted?.deviceId)return false;
  const pushSubscription=subscription||await ensurePushSubscription({requestPermission,showErrors});
  const serialized=serializePushSubscription(pushSubscription);
  if(!serialized)return false;
  try{
    const response=await fetch('/api/push/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId,deviceId:persisted.deviceId,subscription:serialized,settings:{showText:state.notif.showText,hideSender:state.notif.hideSender}})});
    if(!response.ok&&showErrors)alert('Не удалось сохранить подписку на уведомления для этого чата.');
    return response.ok;
  }catch{
    if(showErrors)alert('Не удалось подключиться для сохранения уведомлений.');
    return false;
  }
}
function getLocalRoomDevicePairs(){const unique=new Map();const add=(roomId,stored)=>{const safeRoomId=String(roomId||'').trim();const deviceId=String(stored?.deviceId||'').trim();if(!safeRoomId||!deviceId)return;unique.set(`${safeRoomId}::${deviceId}`,{roomId:safeRoomId,deviceId});};const read=(key)=>{try{return STORAGE.get(key);}catch{return null;}};for(const chat of state.chats){const roomId=chat?.roomId;if(roomId)add(roomId,read(STORAGE.roomState(roomId)));}const prefix='fpchat:room:';for(let index=0;index<localStorage.length;index+=1){const key=localStorage.key(index);if(!key||!key.startsWith(prefix))continue;add(key.slice(prefix.length),read(key));}return [...unique.values()];}
async function syncAllPushSubscriptions({requestPermission=false,showErrors=false,subscription=null}={}){
  if(!state.notif.enabled)return false;
  const pushSubscription=subscription||await ensurePushSubscription({requestPermission,showErrors});
  const serialized=serializePushSubscription(pushSubscription);
  if(!serialized)return false;
  let synced=false;
  for(const {roomId,deviceId} of getLocalRoomDevicePairs()){
    if(state.roomMute[roomId])continue;
    try{
      const response=await fetch('/api/push/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId,deviceId,subscription:serialized,settings:{showText:state.notif.showText,hideSender:state.notif.hideSender}})});
      if(response.ok)synced=true;
      else if(showErrors)console.warn('Push subscription sync failed',roomId,response.status);
    }catch(error){
      if(showErrors)console.warn('Push subscription sync failed',roomId,error);
    }
  }
  return synced;
}
async function updateAllPushSettings({showErrors=false}={}){
  let updated=false;
  for(const {roomId,deviceId} of getLocalRoomDevicePairs()){
    try{
      const response=await fetch('/api/push/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId,deviceId,showText:state.notif.showText,hideSender:state.notif.hideSender})});
      if(response.ok)updated=true;
      else if(showErrors)console.warn('Push settings update failed',roomId,response.status);
    }catch(error){
      if(showErrors)console.warn('Push settings update failed',roomId,error);
    }
  }
  return updated;
}
async function unsubscribeAllPushDevices(){
  const deviceIds=[...new Set(getLocalRoomDevicePairs().map((p)=>p.deviceId))];
  let unsubscribed=false;
  for(const deviceId of deviceIds){
    try{
      const response=await fetch('/api/push/unsubscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId})});
      if(response.ok)unsubscribed=true;
    }catch{}
  }
  return unsubscribed;
}
function notificationsAppEnabled(){const checkbox=document.getElementById('nEnabled');return checkbox?checkbox.checked:state.notif.enabled;}
function updateNotificationOptionControls(){const enabled=notificationsAppEnabled();['nText','nSender','nSound'].forEach((id)=>{const option=document.getElementById(id);if(option)option.disabled=!enabled;});}
function notificationPermissionStatusText(){const appEnabled=notificationsAppEnabled();const permission=getNotificationPermission();if(!appEnabled)return'Уведомления выключены в настройках FPChat.';if(permission==='unsupported')return'Этот браузер или устройство не поддерживает push-уведомления.';if(pushConfigCache&&!pushConfigCache.enabled)return'Push-уведомления сейчас недоступны на сервере.';if(permission==='granted')return'Разрешение браузера выдано. Push будет работать для доступных чатов.';if(permission==='denied')return'Браузер заблокировал уведомления. Разрешите их в настройках сайта браузера.';return'Уведомления включены в FPChat. Разрешите их в браузере, чтобы получать сообщения вне открытой вкладки.';}
function renderNotificationPermissionStatus(){const status=document.getElementById('notificationPermissionStatus');const button=document.getElementById('requestNotificationsBtn');const permission=getNotificationPermission();const appEnabled=notificationsAppEnabled();if(status)status.textContent=notificationPermissionStatusText();if(!button)return;button.classList.toggle('hidden',permission==='unsupported'||(permission==='granted'&&appEnabled));if(!appEnabled)button.textContent='Включить уведомления';else if(permission==='denied')button.textContent='Как разрешить уведомления';else button.textContent='Разрешить уведомления';}
async function enableNotificationsFromSettings(){const checkbox=document.getElementById('nEnabled');if(checkbox)checkbox.checked=true;state.notif={...normalizeNotificationSettings(state.notif),enabled:true};STORAGE.set(STORAGE.notif,state.notif);updateNotificationOptionControls();const subscription=await ensurePushSubscription({requestPermission:true,showErrors:true});if(subscription){await syncAllPushSubscriptions({subscription});await updateAllPushSettings();}renderNotificationPermissionStatus();}
async function initializeNotifications(){if(!state.notif.enabled||getNotificationPermission()!=='granted')return false;return syncAllPushSubscriptions();}
async function maybeRequestNotificationsFromUserGesture({force=false}={}){
  if(!state.notif.enabled||!canUsePushNotifications())return null;
  const permission=Notification.permission;
  if(permission==='granted')return null;
  if(permission!=='default')return null;
  if(!force&&localStorage.getItem(NOTIFICATION_PROMPTED_KEY)==='1')return null;
  if(!force)localStorage.setItem(NOTIFICATION_PROMPTED_KEY,'1');
  const subscription=await ensurePushSubscription({requestPermission:true});
  if(subscription)await syncAllPushSubscriptions({subscription});
  renderNotificationPermissionStatus();
  return subscription;
}
async function updatePushBadge(){const unread=state.chats.reduce((a,c)=>a+(c.unread||0),0);if(unread===0&&navigator.clearAppBadge){try{await navigator.clearAppBadge();}catch{}}else if(unread>0&&navigator.setAppBadge){try{await navigator.setAppBadge(unread);}catch{}}}
async function updateUnreadPresentation(){window.FPExpressions221?.updateBadge();const unread=state.chats.reduce((a,c)=>a+(c.unread||0),0);const badge=document.getElementById('fpTabUnread201');if(badge){badge.hidden=!unread;badge.textContent=unread>99?'99+':String(unread);}document.title=unread>0?`(${unread}) FPChat`:'FPChat';await updatePushBadge();}
async function openRoomFromPush193(data){
  const account=window.FPAccount200;
  const target=data?.nonce?data:account?.rememberPush218(data);
  if(!target||target.type!=='open-chat')return false;
  if(!initialNavigation193Done){pendingRoomPush193=target;return true;}
  if(account.readPush218()?.nonce!==target.nonce)return false;
  if(pushOpening218===target.nonce)return true;
  if(account.shouldLock204())return true;
  if(!navigator.onLine)return true;
  pushOpening218=target.nonce;
  const roomId=target.roomId,epoch=navigationEpoch207;
  try{
    let persisted=STORAGE.get(STORAGE.roomState(roomId));
    if((!persisted?.deviceId||!persisted?.secret)&&account.read(account.MARK)){
      try{await account.sync();}catch{return true;}
      persisted=STORAGE.get(STORAGE.roomState(roomId));
    }
    if(account.readPush218()?.nonce!==target.nonce||epoch!==navigationEpoch207){account.clearPush218(target);return false;}
    if(!persisted?.deviceId||!persisted?.secret||target.recipient218&&target.recipient218!==persisted.deviceId){
      account.clearPush218(target);account.cleanPushUrl218();showChatsList();
      alert('Нет доступа к чату из уведомления. Проверьте аккаунт или восстановите доступ.');return false;
    }
    window.FPSystem144?.close?.();
    upsertChat(roomId,{});
    const result=await openChat(roomId,{notification:true,messageId:target.messageId});
    if(account.readPush218()?.nonce!==target.nonce)return false;
    if(result==='unavailable218'||result==='cancelled218'||result!=='history-retry218'&&chatViewReadyRoomId===roomId&&state.roomId===roomId){
      account.clearPush218(target);account.cleanPushUrl218();
    }else if(result==='history-retry218'&&pushRetry218!==target.nonce){
      // A failed around-anchor fetch is not proof that the message was deleted.
      // One bounded retry, only while the same view is still active.
      pushRetry218=target.nonce;const view=captureRoomView170();
      setTimeout(()=>{if(navigator.onLine&&account.readPush218()?.nonce===target.nonce&&isRoomViewCurrent170(view))void openRoomFromPush193(target);},1500);
    }
  }catch(error){console.warn('Push room open failed',error);}
  finally{if(pushOpening218===target.nonce)pushOpening218=null;}
  return true;
}
async function dispatchConversationPush230(target){
  const account=window.FPAccount200;
  if(!target||!['open-chat','open-group230'].includes(target.type)||account?.readPush218()?.nonce!==target.nonce)return false;
  if(!initialNavigation193Done){pendingRoomPush193=target;return true;}
  if(account.shouldLock204()||navigator.onLine===false)return true;
  if(target.type==='open-chat')return openRoomFromPush193(target);
  const api=window.FPGroups230;
  if(!api?.enabled())return true; // group catalogue init will consume the same stored intent
  if(pushOpening218===target.nonce)return true;
  pushOpening218=target.nonce;
  try{return await api.openPush(target);}finally{if(pushOpening218===target.nonce)pushOpening218=null;}
}
window.dispatchConversationPush230=dispatchConversationPush230;
if('serviceWorker' in navigator){navigator.serviceWorker.addEventListener('message',event=>{
  const data=event.data||{};if(!['open-chat','open-group230'].includes(data.type))return;
  const target=window.FPAccount200?.rememberPush218(data);
  event.ports?.[0]?.postMessage({accepted:!!target});
  if(target)void dispatchConversationPush230(target);
});}
window.addEventListener('online',()=>{const p=window.FPAccount200?.readPush218();if(p)void dispatchConversationPush230(p);});
async function createImageBitmapFromFile(file){return new Promise((resolve,reject)=>{const img=new Image();const url=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('image decode failed'));};img.src=url;});}
function fitSize(w,h,maxSide){const scale=Math.min(1,maxSide/Math.max(w,h));return {w:Math.max(1,Math.round(w*scale)),h:Math.max(1,Math.round(h*scale))};}
async function createImageThumbBlob(file,withLocalPreview=false){
  const img=await createImageBitmapFromFile(file),width=img.naturalWidth||img.width,height=img.naturalHeight||img.height;
  const c=document.createElement('canvas'),ctx=c.getContext('2d');
  const encode=async(maxSide,quality,highQuality=false)=>{
    const d=fitSize(width,height,maxSide);c.width=d.w;c.height=d.h;
    if(highQuality)ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,0,0,d.w,d.h);
    return new Promise(r=>c.toBlob(r,'image/webp',quality));
  };
  // Keep the existing transport thumbnail and generate a bounded, local-only
  // image for the attachment sheet (up to 480 CSS px at 3x device pixel ratio).
  const thumbnailBlob=await encode(MEDIA_LIMITS.thumbMaxSide,MEDIA_LIMITS.thumbQuality);
  if(!thumbnailBlob)throw Error('image thumbnail failed');
  let previewBlob=null;
  if(withLocalPreview){
    try{previewBlob=await encode(1440,0.92,true);}catch{}
  }
  return {thumbnailBlob,previewBlob,width,height,durationSeconds:null};
}
async function compressImageFile(file){
  const steps=[{maxSide:2560,quality:0.85},{maxSide:2200,quality:0.82},{maxSide:1920,quality:0.80}];
  let source=file;
  for(const step of steps){
    const img=await createImageBitmapFromFile(source);
    const d=fitSize(img.naturalWidth||img.width,img.naturalHeight||img.height,step.maxSide);
    const c=document.createElement('canvas');c.width=d.w;c.height=d.h;const ctx=c.getContext('2d');ctx.drawImage(img,0,0,d.w,d.h);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',step.quality));
    if(!blob)continue;
    source=new File([blob],file.name,{type:'image/jpeg',lastModified:file.lastModified||Date.now()});
    if(source.size<=MEDIA_LIMITS.maxImageSize)return source;
  }
  alert('Не удалось сжать фото до 10 МБ без сильной потери качества.');
  return null;
}
async function createVideoThumbBlob(file){
  const objectUrl=URL.createObjectURL(file);
  try{
    const video=document.createElement('video');video.preload='metadata';video.src=objectUrl;video.muted=true;video.playsInline=true;
    await new Promise((resolve,reject)=>{const done=error=>{clearTimeout(timer);video.onloadedmetadata=video.onerror=null;error?reject(error):resolve();};const timer=setTimeout(()=>done(Error('video metadata timeout')),8000);video.onloadedmetadata=()=>done();video.onerror=()=>done(Error('video metadata failed'));});
    const durationSeconds=Number.isFinite(video.duration)?video.duration:null;
    const seekTime=durationSeconds&&durationSeconds>0.2?0.2:0;
    await new Promise((resolve)=>{const done=()=>resolve();video.onseeked=done;try{video.currentTime=seekTime;}catch{resolve();}setTimeout(resolve,600);});
    const d=fitSize(video.videoWidth||640,video.videoHeight||360,480);
    const c=document.createElement('canvas');c.width=d.w;c.height=d.h;const ctx=c.getContext('2d');ctx.drawImage(video,0,0,d.w,d.h);
    const thumbnailBlob=await new Promise(r=>c.toBlob(r,'image/webp',0.75));
    return {thumbnailBlob:thumbnailBlob||new Blob([], {type:'image/webp'}),width:video.videoWidth||null,height:video.videoHeight||null,durationSeconds};
  }finally{URL.revokeObjectURL(objectUrl);}
}
async function deleteUploadedPendingMedia(items,roomId=state.roomId,deviceId=STORAGE.get(STORAGE.roomState(roomId))?.deviceId){
  if(!roomId||!deviceId)return;
  const mediaIds=items.map(item=>item.uploadedMedia?.id).filter(Boolean);
  const uploadIds=items.map(item=>item.uploadId).filter(Boolean);
  if(!mediaIds.length&&!uploadIds.length)return;
  await fetch(`/api/rooms/${roomId}/media/pending`,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,mediaIds,uploadIds})}).catch(()=>{});
}
async function openMediaPreviewFromFiles(rawFiles,fileMode=false,addTo=null,view=window.FPGroups230?.mediaView?.()||captureRoomView170()){
const group=view.media230,current=()=>group?group.current():isRoomViewCurrent170(view);
if(group&&!group.canPick())return false;
const autoMode=fileMode==='auto';if(addTo&&(mediaPreviewState!==addTo||addTo.started||addTo.preparing||addTo.roomId!==view.roomId))return false;if(addTo){addTo.preparing=true;const root=document.getElementById('mediaPreviewRoot');root?.querySelectorAll('.fp-media212-add,[data-remove],.media-send-btn').forEach(b=>b.disabled=true);window.FPMediaSend170?.updatePreview(addTo);}let files=[...rawFiles];const available=MEDIA_LIMITS.maxFiles-(addTo?.items.length||0);if(files.length>available){alert('Можно отправить максимум 10 файлов за раз.');files=files.slice(0,available);}const items=[];let total=addTo?.items.reduce((sum,item)=>sum+item.file.size,0)||0;try{for(const originalFile of files){
const prepared=autoMode?await window.FPMediaSend170.prepareIngressFile228(originalFile):null;let f=prepared?.file||originalFile;if(autoMode?prepared.asFile:fileMode){if(f.size>MEDIA_LIMITS.maxFileSize){alert('Файл «'+f.name+'» больше 100 МБ.');continue;}if(total+f.size>MEDIA_LIMITS.maxTotalSize)break;items.push({id:crypto.randomUUID(),file:f,kind:'file',objectUrl:'',thumbnailBlob:null,thumbnailObjectUrl:'',width:null,height:null,durationSeconds:null,uploadedMedia:null,uploadError:null});total+=f.size;continue;}const type=f.type||'';const isImg=ALLOWED_IMAGE_TYPES.has(type)||type.startsWith('image/');const isVid=ALLOWED_VIDEO_TYPES.has(type)||type.startsWith('video/');if(!isImg&&!isVid)continue;if(isVid&&f.size>MEDIA_LIMITS.maxVideoSize){alert('Видео больше 100 МБ. Сожмите его перед отправкой.');continue;}if(isImg&&f.size>MEDIA_LIMITS.maxImageSize){if(autoMode&&(prepared.animation||type==='image/gif')){alert('GIF или анимированный WebP больше 10 МБ.');continue;}const shouldCompress=confirm('Фото больше 10 МБ. Сжать перед отправкой?');if(!shouldCompress)continue;const compressed=await compressImageFile(f);if(!compressed)continue;f=compressed;}if(total+f.size>MEDIA_LIMITS.maxTotalSize)break;const objectUrl=URL.createObjectURL(f);let thumb;let meta={width:null,height:null,durationSeconds:null};if(isImg){const t=await createImageThumbBlob(f,true).catch(()=>null);if(!t){URL.revokeObjectURL(objectUrl);continue;}thumb=t.thumbnailBlob;meta=t;}else{const t=await createVideoThumbBlob(f).catch(()=>null);if(t){thumb=t.thumbnailBlob;meta=t;}else{thumb=new Blob([],{type:'image/webp'});}}const visualThumb=meta.previewBlob||thumb;const thumbUrl=visualThumb.size?URL.createObjectURL(visualThumb):objectUrl;const item={id:crypto.randomUUID(),file:f,kind:isVid?'video':'image',animation228:!!prepared?.animation,objectUrl,thumbnailBlob:thumb,thumbnailObjectUrl:thumbUrl,width:meta.width,height:meta.height,durationSeconds:meta.durationSeconds,uploadedMedia:null,uploadError:null};FPMediaManager177.ownPreviewThumbnailObjectUrl(item);items.push(item);total+=f.size;}
if(!current()||(addTo?!window.FPMediaSend170?.canAppend2291(addTo):autoMode&&!window.FPMediaSend170.validIngress228(view))){for(const item of items){URL.revokeObjectURL(item.objectUrl);if(item.thumbnailObjectUrl===item.objectUrl)URL.revokeObjectURL(item.thumbnailObjectUrl);else FPMediaManager177.releasePreviewThumbnailObjectUrl(item);}return;}if(!items.length)return;if(addTo){addTo.items.push(...items);if(autoMode)addTo.ingress228=true;return addTo;}const preview={roomId:view.roomId,media230:group,items,caption:'',sending:false,failedIndex:null,ingress228:autoMode,saveGIF228:false};if(mediaPreviewState)window.FPMediaSend170?.minimize(mediaPreviewState);return FPMediaManager177.open(preview,(next)=>{mediaPreviewState=next;window.FPMediaSend170?.register(next,view.context);if(autoMode)window.FPMediaSend170.moveDraft228(next);renderMediaPreviewModal();});}catch(error){for(const item of items){URL.revokeObjectURL(item.objectUrl);if(item.thumbnailObjectUrl===item.objectUrl)URL.revokeObjectURL(item.thumbnailObjectUrl);else FPMediaManager177.releasePreviewThumbnailObjectUrl(item);}if(current())alert('Не удалось подготовить вложения.');return false;}finally{if(addTo){addTo.preparing=false;if(mediaPreviewState===addTo&&!addTo.cancelled)renderMediaPreviewModal();else window.FPMediaSend170?.updatePreview(addTo);}}}
function detachMediaPreviewModal212(preview){return FPMediaManager177.detach(preview,target=>{if(mediaPreviewState!==target)return false;mediaPreviewState=null;const root=document.getElementById('mediaPreviewRoot');if(root)root.innerHTML='';return true;});}
function closeMediaPreviewModalWorker177(preview){if(!preview||mediaPreviewState!==preview)return false;preview.items.forEach((i)=>{try{URL.revokeObjectURL(i.objectUrl);}catch{}if(i.thumbnailObjectUrl===i.objectUrl){try{URL.revokeObjectURL(i.thumbnailObjectUrl);}catch{}}});mediaPreviewState=null;const root=document.getElementById('mediaPreviewRoot');if(root)root.innerHTML='';window.FPMediaSend170?.forgetClosed(preview);return true;}
function closeMediaPreviewModal(preview=mediaPreviewState){return FPMediaManager177.close(preview,closeMediaPreviewModalWorker177);}
function renderMediaPreviewModal(){
 const root=document.getElementById('mediaPreviewRoot');if(!root||!mediaPreviewState)return;
 const priorCaption=root.querySelector('.media-caption-input'),focused=priorCaption&&document.activeElement===priorCaption;
 const selection=focused?[priorCaption.selectionStart,priorCaption.selectionEnd,priorCaption.selectionDirection,priorCaption.scrollTop]:null;
 const preview=mediaPreviewState,items=preview.items,fileMode=items.every(item=>item.kind==='file'),locked=!!(preview.started||preview.preparing);
 const gridClass=fileMode?'fp-file211-preview-list':items.some(i=>i.kind==='file')?'few fp-media228-mixed':mediaGridLayout230(items.length);
 const previewRatio=item=>{const ratio=item.width/item.height;return Number.isFinite(ratio)&&ratio>0?ratio:1;};
 const gifs=window.FPMediaSend170?.savedGIFs228(preview)||[],canSaveGIF=gifs.length&&!!localStorage.getItem('fpchat:account200');
 const svg=path=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
 root.innerHTML=`<div class="media-preview-overlay"><div class="media-preview-sheet" role="dialog" aria-modal="true" aria-label="Отправка вложений"><div class="media-preview-header"><button class="media-preview-remove fp-media212-control fp-media212-discard" type="button" aria-label="Отменить" title="Отменить">${svg('<path d="m6 6 12 12M18 6 6 18"/>')}</button><button class="fp-media212-control fp-media212-minimize" type="button" aria-label="Свернуть" title="Свернуть">${svg('<path d="M12 3v13m-5-5 5 5 5-5M4 21h16"/>')}</button><strong>Выбрано ${items.length}</strong><button class="fp-media212-control fp-media212-add" type="button" aria-label="Добавить ${fileMode||preview.ingress228?'вложения':'фото или видео'}" title="Добавить">${svg('<path d="M12 5v14M5 12h14"/>')}</button><input class="fp-media212-picker" type="file" ${fileMode||preview.ingress228?'':'accept="image/*,video/*"'} multiple hidden></div><div class="media-preview-grid ${gridClass}">${items.map((item,idx)=>`<div class="media-preview-item${item.kind==='file'?' fp-media228-document':''}" data-idx="${idx}"${item.kind==='file'?'':' style="--fp-preview-ratio:'+previewRatio(item)+'"'}>${item.kind==='file'?window.FPFiles211.previewMarkup(item.file):`<img src="${item.thumbnailObjectUrl||item.objectUrl}"><span class="media-preview-order">${idx+1}</span>`}<button class="media-preview-remove media-item-remove" type="button" data-remove="${idx}" aria-label="Удалить вложение ${idx+1}">×</button>${item.kind==='video'?'<span class="media-video-play">▶</span>':''}${item.animation228?'<span class="fp-media228-gif-badge">GIF</span>':''}</div>`).join('')}</div><div class="media-preview-footer">${canSaveGIF?'<label class="fp-media228-save"><input type="checkbox"'+(preview.saveGIF228?' checked':'')+(locked?' disabled':'')+'>Добавить в «Мои GIF»</label>':''}<textarea class="media-caption-input" placeholder="Добавить подпись...">${safeText(preview.caption||'')}</textarea><button class="media-send-btn" type="button" aria-label="Отправить">➤</button><div class="media-upload-progress" aria-live="polite"></div></div></div></div>`;
 // Preserve the existing group MP4 option in the common preview.
 if(preview.media230)items.forEach((item,index)=>{
   if(item.kind!=='video'||item.file.type!=='video/mp4')return;
   const label=document.createElement('label'),toggle=document.createElement('input');
   label.className='fp-media228-save';toggle.type='checkbox';toggle.checked=!!item.asGIF230;toggle.disabled=locked;
   toggle.onchange=()=>{item.asGIF230=toggle.checked;};
   label.append(toggle,items.length===1?'Отправить как GIF':'Отправить как GIF · '+(index+1));
   root.querySelector('.media-caption-input').before(label);
 });
 const minimize=()=>window.FPMediaSend170?.minimize(preview);
 const cancel=()=>window.FPMediaSend170?.requestCancel(preview);
 root.querySelector('.media-preview-overlay').onclick=e=>{if(e.target.classList.contains('media-preview-overlay'))minimize();};
 root.querySelector('.fp-media212-minimize').onclick=minimize;root.querySelector('.media-preview-header .media-preview-remove').onclick=cancel;
 const plus=root.querySelector('.fp-media212-add'),picker=root.querySelector('.fp-media212-picker');
 plus.disabled=locked||items.length>=MEDIA_LIMITS.maxFiles;plus.onclick=()=>picker.click();
 picker.onchange=async()=>{const files=Array.from(picker.files||[]);picker.value='';if(!files.length||mediaPreviewState!==preview||preview.started)return;
   plus.disabled=true;root.querySelector('.media-send-btn').disabled=true;root.querySelectorAll('[data-remove]').forEach(b=>b.disabled=true);
   await openMediaPreviewFromFiles(files,preview.ingress228?'auto':fileMode,preview);};
 root.querySelectorAll('[data-remove]').forEach(btn=>{btn.disabled=locked;btn.onclick=async()=>{
   if(preview.started||preview.preparing||mediaPreviewState!==preview)return;
   const [item]=preview.items.splice(Number(btn.dataset.remove),1);
   if(item){URL.revokeObjectURL(item.objectUrl);if(item.thumbnailObjectUrl===item.objectUrl)URL.revokeObjectURL(item.thumbnailObjectUrl);}
   if(!preview.items.length){if(preview.ingress228)cancel();else closeMediaPreviewModal(preview);}else renderMediaPreviewModal();
   if(item){FPMediaManager177.releasePreviewThumbnailObjectUrl(item);if(!preview.media230)void deleteUploadedPendingMedia([item],preview.roomId);}
 };});
 const saveGIF=canSaveGIF&&root.querySelector('.fp-media228-save input');if(saveGIF)saveGIF.onchange=()=>{if(!preview.started)preview.saveGIF228=saveGIF.checked;};
 const captionInput=root.querySelector('.media-caption-input');captionInput.readOnly=locked;root.querySelector('.media-caption-input').oninput=e=>{if(!preview.started){if(window.FPMediaSend170?.isTracked(preview))window.FPMediaSend170.editCaption229(preview,e.target.value);else preview.caption=e.target.value;}};
 root.querySelector('.media-send-btn').onclick=()=>sendMediaFromPreview(root);
 if(!locked)window.FPScheduled193?.bindMedia(root,preview);
 if(selection&&!locked){captionInput.focus({preventScroll:true});captionInput.setSelectionRange(selection[0],selection[1],selection[2]);captionInput.scrollTop=selection[3];}
 window.FPMediaSend170?.updatePreview(preview);
}

async function sendMediaFromPreview(root){if(!mediaPreviewState||mediaPreviewState.sending)return;mediaPreviewState.sending=true;const persisted=STORAGE.get(STORAGE.roomState(state.roomId));const btn=root.querySelector('.media-send-btn');const prog=root.querySelector('.media-upload-progress');const total=mediaPreviewState.items.length;for(let i=0;i<total;i++){const item=mediaPreviewState.items[i];if(item.uploadedMedia)continue;btn.textContent='…';prog.textContent=`Загрузка ${Math.round((i/total)*100)}%`;const encryptedFile=await encryptBlobWithIvPrefix(item.file);const encryptedThumb=await encryptBlobWithIvPrefix(item.thumbnailBlob);const nameEnc=await encryptText(item.file.name||'media');const fd=new FormData();fd.append('deviceId',persisted.deviceId);fd.append('encryptedFile',encryptedFile,'file.bin');fd.append('encryptedThumbnail',encryptedThumb,'thumb.bin');fd.append('originalNameCiphertext',nameEnc.ciphertext);fd.append('originalNameIv',nameEnc.iv);fd.append('mimeType',item.file.type);fd.append('mediaKind',item.kind);fd.append('sizeBytes',String(item.file.size));fd.append('encryptedSizeBytes',String(encryptedFile.size));fd.append('thumbSizeBytes',String(item.thumbnailBlob.size));fd.append('thumbEncryptedSizeBytes',String(encryptedThumb.size));fd.append('width',String(item.width||0));fd.append('height',String(item.height||0));fd.append('durationSeconds',String(item.durationSeconds||0));fd.append('fileOrder',String(i));try{item.uploadedMedia=await uploadEncryptedMediaXhr(state.roomId,persisted.deviceId,fd,(l,t)=>{if(t)prog.textContent=`Загрузка ${Math.round(((i+l/t)/total)*100)}%`;});}catch{const retry=confirm(`Не удалось загрузить файл ${i+1} из ${total}. Повторить?`);if(retry){i--;continue;}mediaPreviewState.sending=false;return;}}
const ok=await ensureWsConnected(activeChatDeviceId);if(!ok||!state.ws||state.ws.readyState!==WebSocket.OPEN||state.ws.deviceId!==activeChatDeviceId){alert('Нет соединения. Попробуйте обновить чат.');mediaPreviewState.sending=false;return;}const caption=(mediaPreviewState.caption||'').trim();const enc=await encryptText(caption||'');const draft=ensureDraftState(state.roomId);const replyToMessageId=draft.replyTo?.messageId||null;if(replyToMessageId){markReplyTargetRead(replyToMessageId);}const mediaIds=mediaPreviewState.items.map(x=>x.uploadedMedia?.id).filter(Boolean);const notificationPreview=caption?window.FPMessagePreview225.pushPreview(caption):window.FPMessagePreview225.isImageGIF(mediaPreviewState.items.map(x=>({media_kind:x.kind,mime_type:x.file?.type})))?'Отправил гифку':buildMediaFallbackText(mediaPreviewState.items.map(x=>({media_kind:x.kind,mime_type:x.file?.type})),caption);try{state.ws.send(JSON.stringify({type:'message:new',roomId:state.roomId,messageType:'media',ciphertext:enc.ciphertext,iv:enc.iv,notificationPreview,replyToMessageId,mediaIds}));}catch{alert('Не удалось отправить сообщение. Проверьте соединение.');mediaPreviewState.sending=false;return;}draft.replyTo=null;await clearDraftOnServer(state.roomId);closeMediaPreviewModal();}
