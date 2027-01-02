/* Build 181.2: single client owner for notification policy and PushSubscription synchronization. */
(() => {
  if (window.FPNotification181) return;

  const baseNormalize = normalizeNotificationSettings;
  let setupInFlight = null;
  let configCache = null;
  let configPromise = null;

  function normalize(value) {
    const normalized = baseNormalize(value);
    const raw = value && typeof value === 'object' ? value : {};
    return { ...normalized, notifySystemEvents: raw.notifySystemEvents !== false };
  }

  function canUsePush() {
    return typeof navigator !== 'undefined'
      && 'serviceWorker' in navigator
      && typeof window !== 'undefined'
      && 'PushManager' in window
      && typeof Notification !== 'undefined';
  }

  function permission() {
    return canUsePush() ? Notification.permission : 'unsupported';
  }

  async function pushConfig() {
    if (configCache) return configCache;
    if (configPromise) return configPromise;
    configPromise = fetch('/api/push/vapid-public-key', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return { enabled: false };
        const payload = await response.json();
        return payload?.enabled && typeof payload.publicKey === 'string' && payload.publicKey
          ? { enabled: true, publicKey: payload.publicKey }
          : { enabled: false };
      })
      .catch(() => ({ enabled: false }))
      .then((config) => {
        configCache = config;
        return config;
      })
      .finally(() => { configPromise = null; });
    return configPromise;
  }

  async function ensureSubscription({ requestPermission = false, showErrors = false } = {}) {
    if (setupInFlight) return setupInFlight;
    const run = async () => {
      const fail = (message) => {
        if (showErrors && message) alert(message);
        return null;
      };
      if (!canUsePush()) return fail('Push-уведомления недоступны в этом браузере или на этом устройстве.');
      if (configCache && !configCache.enabled) return fail('Push-уведомления сейчас недоступны на сервере.');
      let currentPermission = Notification.permission;
      if (currentPermission === 'denied') return fail('Уведомления запрещены браузером. Разрешите их для сайта в настройках браузера.');
      if (currentPermission === 'default') {
        if (!requestPermission) return null;
        try {
          currentPermission = await Notification.requestPermission();
        } catch {
          return fail('Не удалось запросить разрешение на уведомления.');
        }
        if (currentPermission !== 'granted') {
          return fail(currentPermission === 'denied'
            ? 'Уведомления запрещены браузером. Разрешите их для сайта в настройках браузера.'
            : 'Разрешение на уведомления не предоставлено.');
        }
      }
      if (currentPermission !== 'granted') return null;
      const cfg = await pushConfig();
      if (!cfg.enabled || !cfg.publicKey) return fail('Push-уведомления сейчас недоступны на сервере.');
      try {
        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlB64ToUint8Array(cfg.publicKey)
          });
        }
        return subscription;
      } catch (error) {
        console.warn('Push subscription failed', error);
        return fail('Не удалось включить push-уведомления. Попробуйте ещё раз.');
      }
    };
    const pending = run();
    setupInFlight = pending;
    try {
      return await pending;
    } finally {
      if (setupInFlight === pending) setupInFlight = null;
    }
  }

  function serialized(subscription) {
    if (!subscription) return null;
    try {
      return typeof subscription.toJSON === 'function' ? subscription.toJSON() : subscription;
    } catch {
      return null;
    }
  }

  function settingsPayload(roomId=null) {
    return {
      showText: state.notif.showText,
      hideSender: state.notif.hideSender,
      notifySystemEvents: state.notif.notifySystemEvents !== false,
      ...(roomId?{muted:!!state.roomMute[roomId]}:{})
    };
  }

  function deviceSettingsPayload() {
    return {
      showText: state.notif.showText,
      hideSender: state.notif.hideSender,
      notifySystemEvents: state.notif.notifySystemEvents !== false
    };
  }

  const owner230=()=>localStorage.getItem('fpchat:account200')+'|'+(localStorage.getItem('fpchat:device-id')||'');
  const pendingMuteKey=owner=>'fpchat:mute-pending230:'+owner, muteFlights=new Map();
  function readMutes(owner){try{return JSON.parse(localStorage.getItem(pendingMuteKey(owner))||'{}')||{};}catch{return {};}}
  function storeMute(owner,room,record){
    const map=readMutes(owner);if(record)map[room]=record;else delete map[room];
    if(Object.keys(map).length)localStorage.setItem(pendingMuteKey(owner),JSON.stringify(map));else localStorage.removeItem(pendingMuteKey(owner));
  }
  function applyRoomMute(roomId,muted){
    if(!!state.roomMute[roomId]!==muted){state.roomMute[roomId]=muted;saveRoomMute();renderChats();}
  }
  function reconcileRoomMute(roomId,owner=owner230()){
    const key=owner+':'+roomId,existing=muteFlights.get(key);if(existing)return existing;
    const task=(async()=>{
      while(owner230()===owner){
        const persisted=STORAGE.get(STORAGE.roomState(roomId));if(!persisted?.deviceId)return false;
        const pending=readMutes(owner)[roomId];
        try{
          const r=await fetch('/api/push/mute-room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId,deviceId:persisted.deviceId,...(pending?{muted:pending.muted}:{})})});
          if(!r.ok||owner230()!==owner)return false;
          const data=await r.json();if(owner230()!==owner)return false;
          const next=readMutes(owner)[roomId];
          if(next?.token!==pending?.token)continue; // a newer local edit wins
          if(pending&&data.muted===pending.muted)storeMute(owner,roomId,null);
          if(typeof data.muted==='boolean')applyRoomMute(roomId,data.muted);
          if(pending&&data.muted===false)void syncRoom(roomId);
          return true;
        }catch{return false;}
      }
      return false;
    })();
    muteFlights.set(key,task);task.finally(()=>{if(muteFlights.get(key)===task)muteFlights.delete(key);});return task;
  }
  function ingest(payload){
    if(payload?.type!=='notification:mute230')return false;
    const room=payload.roomId,owner=owner230();
    if(typeof payload.muted==='boolean'&&STORAGE.get(STORAGE.roomState(room))?.deviceId===payload.deviceId&&!readMutes(owner)[room])applyRoomMute(room,payload.muted);
    return true;
  }
  async function reconcileRoomMutes(){
    const owner=owner230(),pairs=getLocalRoomDevicePairs();if(!localStorage.getItem('fpchat:device-id')||!navigator.onLine)return;
    for(const {roomId} of pairs){if(owner230()!==owner)return;await reconcileRoomMute(roomId,owner);}
  }
  async function setChatMuted({roomId,groupId,muted}){
    if(typeof muted!=='boolean')return false;
    const owner=owner230();
    if(groupId){const r=await window.FPGroupCrypto230.call('thread/mute',{id:groupId,muted});return owner230()===owner&&r.muted===muted;}
    const persisted=STORAGE.get(STORAGE.roomState(roomId));if(!persisted?.deviceId)return false;
    // Keep an owner-scoped pending value for offline and failed requests. The
    // old vault remains a local projection, not a second server mute writer.
    storeMute(owner,roomId,{muted,token:crypto.randomUUID()});applyRoomMute(roomId,muted);
    return reconcileRoomMute(roomId,owner);
  }
  async function syncDevice({ subscription = null, requestPermission = false, showErrors = false } = {}) {
    if (!state.notif.enabled) return false;
    const owner=owner230();
    const pushSubscription = subscription || await ensureSubscription({ requestPermission, showErrors });
    const bodySubscription = serialized(pushSubscription);
    const deviceId = String(getOrCreateDeviceId() || '').trim();
    if (!bodySubscription || !deviceId || owner!==owner230() || !state.notif.enabled) return false;
    try {
      const response = await fetch('/api/push/device/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          subscription: bodySubscription,
          settings: deviceSettingsPayload()
        })
      });
      if (response.status === 404) return false;
      if (!response.ok && showErrors) console.warn('Device push subscription sync failed', response.status);
      return response.ok;
    } catch (error) {
      if (showErrors) console.warn('Device push subscription sync failed', error);
      return false;
    }
  }

  async function syncRoom(roomId, { requestPermission = false, showErrors = false, subscription = null } = {}) {
    if (!state.notif.enabled) return false;
    const owner=owner230();
    const persisted = STORAGE.get(STORAGE.roomState(roomId));
    if (!persisted?.deviceId) return false;
    const pushSubscription = subscription || await ensureSubscription({ requestPermission, showErrors });
    const bodySubscription = serialized(pushSubscription);
    if (!bodySubscription || owner!==owner230() || !state.notif.enabled) return false;
    try {
      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId,
          deviceId: persisted.deviceId,
          subscription: bodySubscription,
          settings: settingsPayload(roomId)
        })
      });
      if (!response.ok && showErrors) alert('Не удалось сохранить подписку на уведомления для этого чата.');
      if (response.ok&&owner===owner230()) void syncDevice({ subscription: pushSubscription });
      return response.ok;
    } catch {
      if (showErrors) alert('Не удалось подключиться для сохранения уведомлений.');
      return false;
    }
  }

  async function syncAll({ requestPermission = false, showErrors = false, subscription = null, requireAll = false } = {}) {
    if (!state.notif.enabled) return false;
    const owner=owner230();
    const pushSubscription = subscription || await ensureSubscription({ requestPermission, showErrors });
    const bodySubscription = serialized(pushSubscription);
    if (!bodySubscription||owner!==owner230()||!state.notif.enabled) return false;
    let synced = false, failed = false;
    for (const { roomId, deviceId } of getLocalRoomDevicePairs()) {
      if(owner!==owner230()||!state.notif.enabled)return false;
      try {
        const response = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId,
            deviceId,
            subscription: bodySubscription,
            settings: settingsPayload(roomId)
          })
        });
        if (response.ok) synced = true;
        else { failed = true; if (showErrors) console.warn('Push subscription sync failed', roomId, response.status); }
      } catch (error) {
        failed = true; if (showErrors) console.warn('Push subscription sync failed', roomId, error);
      }
    }
    if(owner!==owner230()||!state.notif.enabled)return false;
    const deviceSynced = await syncDevice({ subscription: pushSubscription, showErrors });
    return requireAll ? deviceSynced && !failed : synced || deviceSynced;
  }

  async function updateAllSettings({ showErrors = false } = {}) {
    let updated = false;
    for (const { roomId, deviceId } of getLocalRoomDevicePairs()) {
      try {
        const response = await fetch('/api/push/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, deviceId, ...settingsPayload() })
        });
        if (response.ok) updated = true;
        else if (showErrors) console.warn('Push settings update failed', roomId, response.status);
      } catch (error) {
        if (showErrors) console.warn('Push settings update failed', roomId, error);
      }
    }
    try {
      const response = await fetch('/api/push/device/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: getOrCreateDeviceId(), ...deviceSettingsPayload() })
      });
      if (response.ok) updated = true;
      else if (response.status !== 404 && showErrors) console.warn('Device push settings update failed', response.status);
    } catch (error) {
      if (showErrors) console.warn('Device push settings update failed', error);
    }
    return updated;
  }

  async function unsubscribeAll() {
    const deviceIds = [...new Set(getLocalRoomDevicePairs().map((pair) => pair.deviceId))];
    let unsubscribed = false;
    for (const deviceId of deviceIds) {
      try {
        const response = await fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId })
        });
        if (response.ok) unsubscribed = true;
      } catch {}
    }
    try {
      const response = await fetch('/api/push/device/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: getOrCreateDeviceId() })
      });
      if (response.ok) unsubscribed = true;
    } catch {}
    return unsubscribed;
  }

  async function initialize() {
    if (!state.notif.enabled || permission() !== 'granted') return false;
    return syncAll();
  }

  async function requestFromGesture({ force = false } = {}) {
    if (!state.notif.enabled || !canUsePush()) return null;
    const currentPermission = Notification.permission;
    if (currentPermission === 'granted') return null;
    if (currentPermission !== 'default') return null;
    if (!force && localStorage.getItem(NOTIFICATION_PROMPTED_KEY) === '1') return null;
    if (!force) localStorage.setItem(NOTIFICATION_PROMPTED_KEY, '1');
    const subscription = await ensureSubscription({ requestPermission: true });
    if (subscription) await syncAll({ subscription });
    renderNotificationPermissionStatus();
    return subscription;
  }

  // A browser grant alone does not confirm room and device delivery.
  let startupSync = null;
  async function restoreAfterMigration({ requestPermission = true, enable = false } = {}) {
    if (!state.notif.enabled && !enable) return 'disabled';
    if (!requestPermission && permission() !== 'granted') return permission();
    if (!requestPermission && startupSync) return (await startupSync) ? 'ready' : 'retry';
    if (requestPermission && configCache && !configCache.enabled) configCache = null;
    const subscription = await ensureSubscription({ requestPermission });
    if (!subscription || permission() !== 'granted') return permission() === 'granted' ? 'retry' : permission();
    if (!state.notif.enabled && enable) {
      state.notif = { ...normalize(state.notif), enabled: true };
      STORAGE.set(STORAGE.notif, state.notif);
    }
    return await syncAll({ subscription, requireAll: true }) ? 'ready' : 'retry';
  }

  async function enableFromSettings() {
    const checkbox = document.getElementById('nEnabled');
    if (checkbox) checkbox.checked = true;
    state.notif = { ...normalize(state.notif), enabled: true };
    STORAGE.set(STORAGE.notif, state.notif);
    updateNotificationOptionControls();
    const subscription = await ensureSubscription({ requestPermission: true, showErrors: true });
    if (subscription) {
      await syncAll({ subscription });
      await updateAllSettings();
    }
    renderNotificationPermissionStatus();
  }

  // The account-bound pending target also survives a PIN unlock and a
  // cold start. Do not clear it until the system feed actually loads.
  let systemOpening218=null;
  async function openSystemTarget(value){
    const account=window.FPAccount200;
    const target=value?.nonce?value:account?.rememberPush218({...value,type:'open-system',systemEventId:value?.systemEventId||value?.eventId});
    if(!target||target.type!=='open-system')return false;
    if(!window.FPSystem144?.open||!initialNavigation193Done||account.shouldLock204()||!navigator.onLine)return true;
    if(systemOpening218===target.nonce)return true;
    systemOpening218=target.nonce;
    try{
      const loaded=await window.FPSystem144.open({eventId:target.systemEventId,refType:target.refType,refId:target.refId});
      if(loaded===true&&account.readPush218()?.nonce===target.nonce){account.clearPush218(target);account.cleanPushUrl218();}
    }finally{if(systemOpening218===target.nonce)systemOpening218=null;}
    return true;
  }
  function retryPendingSystemTarget(){
    const p=window.FPAccount200?.readPush218();if(p?.type==='open-system')void openSystemTarget(p);
  }
  function consumeSystemTargetFromUrl(){
    const account=window.FPAccount200;
    if(new URLSearchParams(location.search).has('systemEvent')){
      const p=account?.capturePush218();if(!p){account?.cleanPushUrl218();return;}
    }
    retryPendingSystemTarget();
  }
  if('serviceWorker' in navigator){
    navigator.serviceWorker.addEventListener('message',event=>{
      const data=event.data||{};if(data.type!=='open-system')return;
      const target=window.FPAccount200?.rememberPush218(data);
      event.ports?.[0]?.postMessage({accepted:!!target});
      if(target)void openSystemTarget(target);
    });
  }
  window.addEventListener('fpchat:system-ready181',retryPendingSystemTarget);
  window.addEventListener('fpchat:push-ready218',retryPendingSystemTarget);
  window.addEventListener('online',retryPendingSystemTarget);

  const persisted = STORAGE.get(STORAGE.notif) || {};
  state.notif = normalize({ ...state.notif, notifySystemEvents: persisted.notifySystemEvents });
  STORAGE.set(STORAGE.notif, state.notif);

  normalizeNotificationSettings = normalize;
  getNotificationPermission = permission;
  ensurePushSubscription = ensureSubscription;
  syncRoomPushSubscription = syncRoom;
  syncAllPushSubscriptions = syncAll;
  updateAllPushSettings = updateAllSettings;
  unsubscribeAllPushDevices = unsubscribeAll;
  initializeNotifications = initialize;
  maybeRequestNotificationsFromUserGesture = requestFromGesture;
  enableNotificationsFromSettings = enableFromSettings;

  let pushOwner230=owner230(),muteTimer230=0;
  const reconcileSoon=()=>{clearTimeout(muteTimer230);muteTimer230=setTimeout(()=>void reconcileRoomMutes(),500);};
  window.addEventListener('fpchat:account-change',()=>{const owner=owner230();if(owner!==pushOwner230){pushOwner230=owner;void initialize();reconcileSoon();}});
  window.addEventListener('fpchat:boot-ready',reconcileSoon,{once:true});
  window.addEventListener('online',()=>{void initialize();reconcileSoon();});
  window.addEventListener('fpchat:connection170',event=>{if(event.detail?.type==='open')reconcileSoon();},{passive:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)reconcileSoon();});
  window.FPNotification181 = Object.freeze({
    setChatMuted,reconcileRoomMutes,ingest,
    normalize,
    canUsePush,
    permission,
    ensureSubscription,
    syncRoom,
    syncAll,
    syncDevice,
    updateAllSettings,
    unsubscribeAll,
    initialize,
    restoreAfterMigration,
    openSystemTarget,
    owner: 'NotificationManager181'
  });

  queueMicrotask(consumeSystemTargetFromUrl);
  if (state.notif.enabled && permission() === 'granted') {
    queueMicrotask(() => {
      startupSync = syncAll({ requireAll: true }).catch(() => false).finally(() => { startupSync = null; });
    });
  }
})();
