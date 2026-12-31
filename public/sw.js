/* Build 181.5: service-worker display and click handoff for room and personal system notifications. */
const CACHE_NAME = 'fpchat-static-v1';
const MEDIA_CACHE_PREFIX = 'fpchat-media-v';
const VERSION_ENDPOINT = '/version.json';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE_NAME && !key.startsWith(MEDIA_CACHE_PREFIX)).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname === VERSION_ENDPOINT) event.respondWith(fetch(event.request, { cache: 'no-store' }));
});

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch {}
  const roomId = payload.roomId || payload?.data?.roomId || null;
  const groupId=typeof payload.groupId==='string'&&/^[0-9a-f-]{36}$/i.test(payload.groupId)?payload.groupId:null;
  const target = payload.target || payload?.data?.target || (roomId ? 'room' : null);
  const rawMessageId = Number(payload.messageId || payload?.data?.messageId || 0);
  const messageId = Number.isSafeInteger(rawMessageId) && rawMessageId > 0 ? rawMessageId : null;
  const systemEventId = Number(payload.systemEventId || payload?.data?.systemEventId || 0) || null;
  const url = payload.url || payload?.data?.url || '/';
  const tag = groupId ? 'group-'+groupId : roomId
    ? `room-${roomId}`
    : (systemEventId ? `system-${systemEventId}` : 'fpchat-message');

  event.waitUntil((async () => {
    await self.registration.showNotification(payload.title || 'FPChat', {
      body: typeof payload.body==='string'&&payload.body.includes('[FPChat221:')?'Новое сообщение':payload.body || (target === 'system' ? 'Новое системное уведомление' : 'Новое сообщение'),
      icon: payload.icon || '/icons/icon-192x192.png',
      badge: payload.badge || '/icons/icon-192x192.png',
      tag,
      renotify: true,
      data: {
        target,
        recipient218: payload.recipient218 || null,
        roomId,groupId,
        messageId,
        systemEventId,
        systemType: payload.systemType || null,
        refType: payload.refType || null,
        refId: payload.refId || null,
        url
      }
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification?.data || {};
  const roomId = typeof data.roomId==='string'&&/^[A-Z0-9]{16}$/.test(data.roomId)?data.roomId:null;
  const systemId=Number(data.systemEventId);
  const isSystem=data.target === 'system';
  const groupId=data.target==='group'&&typeof data.groupId==='string'&&/^[0-9a-f-]{36}$/i.test(data.groupId)?data.groupId:null;
  const recipient218=typeof data.recipient218==='string'&&data.recipient218.length<=64?data.recipient218:null;
  const target = new URL(isSystem||!roomId?'/':'/chat/'+roomId,self.location.origin);
  if(groupId){target.searchParams.set('group230',groupId);const id=Number(data.messageId);if(Number.isSafeInteger(id)&&id>0)target.searchParams.set('groupMessage230',String(id));}
  if(isSystem&&Number.isSafeInteger(systemId)&&systemId>0)target.searchParams.set('systemEvent',String(systemId));
  if(roomId&&!isSystem){target.searchParams.set('push','1');const id=Number(data.messageId);if(Number.isSafeInteger(id)&&id>0)target.searchParams.set('messageId',String(id));}
  // Recipient stays in the fragment, never sent to the HTTP server/referrer.
  if(recipient218)target.hash=new URLSearchParams({fpPushRecipient:recipient218}).toString();
  const command=groupId?{type:'open-group230',groupId,messageId:data.messageId||null,recipient218}:isSystem?{type: 'open-system',systemEventId:systemId,systemType:data.systemType||null,refType:data.refType||null,refId:data.refId||null,recipient218}:
    {type:'open-chat',roomId,messageId:data.messageId||null,recipient218};
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const candidates=windows.filter(client=>{
      try{const u=new URL(client.url);return u.origin===self.location.origin&&(u.pathname==='/'||/^\/chat\/[A-Z0-9]{16}$/.test(u.pathname)||u.pathname==='/account'&&u.searchParams.get('mode')==='unlock');}catch{return false;}
    });
    for(const client of candidates){
      try{
        await client.focus();
        // A focused but stale/uncontrolled client is not a successful delivery.
        const accepted=await new Promise(resolve=>{
          const channel=new MessageChannel();
          let timer;
          const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value);};
          channel.port1.onmessage=e=>finish(e.data?.accepted===true);
          timer=setTimeout(()=>finish(false),1100);
          try{client.postMessage(command,[channel.port2]);}catch{finish(false);}
        });
        if(accepted)return;
      }catch{}
    }
    if(clients.openWindow)await clients.openWindow(target.href);
  })());
});
