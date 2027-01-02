/* Build 181.3: server owner for Web Push delivery and device-level notification registration. */
const {pushPreview}=require('../public/message-preview225');
function safeDeviceId181(value) {
  const text = String(value || '').trim();
  if (text.length < 8 || text.length > 128) return '';
  return /^[A-Za-z0-9._:-]+$/.test(text) ? text : '';
}

function ensureNotificationSchema181(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS device_push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL UNIQUE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      hide_sender INTEGER NOT NULL DEFAULT 0,
      show_text INTEGER NOT NULL DEFAULT 0,
      notify_system_events INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_push_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      system_event_id INTEGER NOT NULL,
      device_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(system_event_id, device_id)
    );

    CREATE INDEX IF NOT EXISTS idx_device_push_endpoint181
      ON device_push_subscriptions(endpoint);

    CREATE INDEX IF NOT EXISTS idx_system_push_device181
      ON system_push_deliveries(device_id, system_event_id);
  `);
  if(!db.prepare('PRAGMA table_info(device_push_subscriptions)').all().some(c=>c.name==='show_text'))db.exec('ALTER TABLE device_push_subscriptions ADD COLUMN show_text INTEGER NOT NULL DEFAULT 0');
}

function createNotificationService181({ db, q, webpush, pushEnabled, hasVisibleRoomSocketForDevice, binding230, validBinding230, validRoomBinding230, legacyAllowed230, blocked230=()=>false }) {
  if (!db || !q || !webpush) throw new Error('notification service dependencies are missing');
  ensureNotificationSchema181(db);
  const channels=require('./push-channels230').createPushChannels230(db,{binding:binding230,valid:validBinding230,validRoom:validRoomBinding230,legacyAllowed:legacyAllowed230});
  const isBinding=typeof binding230==='function';
  if(isBinding)channels.migrateLegacy();
  const binding=(req,res,id,room=null)=>{
    const b=channels.authorized(req,id,room);
    if(b.error){res.status(403).json({ok:false,code:b.error});return null;}
    return b;
  };
  function result(res,r){return res.status(r.ok?200:r.code==='PUSH_ENDPOINT_IN_USE'?409:400).json(r);}
  function safeLegacy(sub){
    if(channels.protectedEndpoint(sub.endpoint))return false;
    if(!isBinding)return true;
    // Before the new client resubscribes, honor a legacy account endpoint only
    // while its original server-recorded account session is still valid.
    const owner=db.prepare('SELECT a.principal FROM accounts200 a WHERE a.principal=? UNION ALL SELECT a.principal FROM account_guests200 g JOIN accounts200 a ON a.id=g.account WHERE g.principal=?').get(sub.device_id,sub.device_id);
    if(!owner)return true;
    const session=db.prepare('SELECT session FROM subscriptions200 WHERE endpoint=?').get(sub.endpoint)?.session;
    return !!session&&validBinding230({principal:owner.principal,kind:'account',credential:session});
  }
  async function sendBound(row,scope,event,payload){
    channels.collect();
    if(!channels.live(row))return false;
    const release=channels.claim(scope,event,row);if(!release)return false;
    try{await webpush.sendNotification({endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth}},JSON.stringify(payload));return true;}
    catch(e){release();if([404,410].includes(e?.statusCode)&&channels.live(row))channels.remove(row.endpoint);return false;}
  }

  const deviceQ = {
    upsert: db.prepare(`
      INSERT INTO device_push_subscriptions
        (device_id, endpoint, p256dh, auth, hide_sender, notify_system_events, show_text, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(device_id) DO UPDATE SET
        endpoint=excluded.endpoint,
        p256dh=excluded.p256dh,
        auth=excluded.auth,
        hide_sender=excluded.hide_sender,
        notify_system_events=excluded.notify_system_events,
        show_text=excluded.show_text,
        updated_at=datetime('now')
    `),
    deleteEndpointOtherDevice: db.prepare('DELETE FROM device_push_subscriptions WHERE endpoint=? AND device_id!=?'),
    updateSettings: db.prepare(`
      UPDATE device_push_subscriptions
      SET hide_sender=?, notify_system_events=?, show_text=?, updated_at=datetime('now')
      WHERE device_id=?
    `),
    deleteByDevice: db.prepare('DELETE FROM device_push_subscriptions WHERE device_id=?'),
    deleteById: db.prepare('DELETE FROM device_push_subscriptions WHERE id=? AND endpoint=?'),
    byDevice: db.prepare('SELECT * FROM device_push_subscriptions WHERE device_id=?'),
    claimSystem: db.prepare('INSERT OR IGNORE INTO system_push_deliveries(system_event_id, device_id) VALUES(?, ?)'),
    releaseSystem: db.prepare('DELETE FROM system_push_deliveries WHERE system_event_id=? AND device_id=?'),
    systemEventById: db.prepare(`
      SELECT id, device_id, event_type, ref_type, ref_id, payload_json
      FROM system_events
      WHERE id=? AND device_id=?
    `)
  };

  function parseSubscription(subscription) {
    const endpoint = String(subscription?.endpoint || '').trim();
    const p256dh = String(subscription?.keys?.p256dh || '').trim();
    const auth = String(subscription?.keys?.auth || '').trim();
    if (!endpoint || !p256dh || !auth) return null;
    if (endpoint.length > 4096 || p256dh.length > 1024 || auth.length > 1024) return null;
    return { endpoint, p256dh, auth };
  }

  function registerDevice({ deviceId, subscription, settings }) {
    const device = safeDeviceId181(deviceId);
    const parsed = parseSubscription(subscription);
    if (!device || !parsed) return { ok: false, code: !device ? 'DEVICE_ID_REQUIRED' : 'INVALID_SUBSCRIPTION' };
    deviceQ.deleteEndpointOtherDevice.run(parsed.endpoint, device);
    deviceQ.upsert.run(
      device,
      parsed.endpoint,
      parsed.p256dh,
      parsed.auth,
      settings?.hideSender ? 1 : 0,
      settings?.notifySystemEvents === false ? 0 : 1,
      settings?.showText === true ? 1 : 0
    );
    return { ok: true };
  }

  function updateDeviceSettings({ deviceId, hideSender, notifySystemEvents, showText }) {
    const device = safeDeviceId181(deviceId);
    if (!device) return { ok: false, code: 'DEVICE_ID_REQUIRED' };
    const info = deviceQ.updateSettings.run(
      hideSender ? 1 : 0,
      notifySystemEvents === false ? 0 : 1,
      showText === true ? 1 : 0,
      device
    );
    return { ok: true, updated: Number(info.changes || 0) > 0 };
  }

  function unregisterDevice(deviceId) {
    const device = safeDeviceId181(deviceId);
    if (!device) return { ok: false, code: 'DEVICE_ID_REQUIRED' };
    const info = deviceQ.deleteByDevice.run(device);
    return { ok: true, updated: Number(info.changes || 0) > 0 };
  }

  function installDeviceRoutes({ app, pushOff, onRegistered=()=>{} }) {
    app.post('/api/push/device/subscribe', (req, res) => {
      if (!pushEnabled) return pushOff(res);
      const a=binding(req,res,req.body?.deviceId);if(!a)return;
      if(a.binding){
        const r=channels.register(a.binding,req.body?.subscription,req.body?.settings);
        if(r.ok)onRegistered(req,safeDeviceId181(req.body?.deviceId));
        return result(res,r);
      }
      if(channels.protectedEndpoint(req.body?.subscription?.endpoint||''))return res.status(409).json({ok:false,code:'PUSH_ENDPOINT_IN_USE'});
      const legacyResult = registerDevice({
        deviceId: req.body?.deviceId,
        subscription: req.body?.subscription,
        settings: req.body?.settings
      });
      if (!legacyResult.ok) return res.status(400).json(legacyResult);
      onRegistered(req,safeDeviceId181(req.body?.deviceId));
      return res.json({ ok: true });
    });

    app.post('/api/push/device/settings', (req, res) => {
      if (!pushEnabled) return pushOff(res);
      const a=binding(req,res,req.body?.deviceId);if(!a)return;
      if(a.binding)return result(res,channels.settings(a.binding,req.body||{}));
      const legacyResult = updateDeviceSettings(req.body || {});
      if (!legacyResult.ok) return res.status(400).json(legacyResult);
      return res.json(legacyResult);
    });

    app.post('/api/push/device/unsubscribe', (req, res) => {
      if (!pushEnabled) return pushOff(res);
      const a=binding(req,res,req.body?.deviceId);if(!a)return;
      if(a.binding)return result(res,channels.unregister(a.binding));
      const legacyResult = unregisterDevice(req.body?.deviceId);
      if (!legacyResult.ok) return res.status(400).json(legacyResult);
      return res.json(legacyResult);
    });
  }

  async function sendRoomMessage({ roomId, messageId, roomPublicId, senderDeviceId, senderName, preview }) {
    if (!pushEnabled) return false;
    const safeMessageId = Number(messageId);
    if (!Number.isSafeInteger(safeMessageId) || safeMessageId <= 0) return false;
    const safePreview = pushPreview(preview);
    let delivered = false;
    const boundRows=channels.roomRows(roomId),pending=[];
    for(const sub of boundRows){
      if(sub.device_id===senderDeviceId||blocked230(sub.device_id,senderDeviceId)||hasVisibleRoomSocketForDevice(sub.device_id,roomPublicId,sub))continue;
      const body=sub.show_text&&safePreview?(sub.hide_sender?safePreview:senderName+': '+safePreview):(sub.hide_sender?'Новое сообщение':senderName+': новое сообщение');
      pending.push(sendBound(sub,'room:'+roomId,safeMessageId,{type:'message',category:'message',roomId:roomPublicId,recipient218:sub.principal,messageId:safeMessageId,url:`/chat/${roomPublicId}?push=1&messageId=${safeMessageId}`,title:'FPChat',body}));
    }
    delivered=(await Promise.all(pending)).some(Boolean);
    const boundPrincipals=new Set(boundRows.map(x=>x.device_id));
    for (const sub of q.listPushForRoom.all(roomId)) {
      if(boundPrincipals.has(sub.device_id)||!safeLegacy(sub)||channels.isMuted(roomId,sub.device_id)||blocked230(sub.device_id,senderDeviceId))continue;
      if (sub.device_id === senderDeviceId || sub.muted) continue;
      if (hasVisibleRoomSocketForDevice(sub.device_id, roomPublicId)) continue;
      const claim = q.claimPushDelivery.run(roomId, safeMessageId, sub.device_id);
      if (!claim.changes) continue;
      const privateBody = sub.hide_sender ? 'Новое сообщение' : `${senderName}: новое сообщение`;
      const shownPreview = sub.show_text && safePreview
        ? (sub.hide_sender ? safePreview : `${senderName}: ${safePreview}`)
        : privateBody;
      const payload = JSON.stringify({
        type: 'message',
        category: 'message',
        roomId: roomPublicId,
        recipient218: sub.device_id,
        messageId: safeMessageId,
        url: `/chat/${roomPublicId}?push=1&messageId=${safeMessageId}`,
        title: 'FPChat',
        body: shownPreview
      });
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload
        );
        delivered = true;
      } catch (error) {
        q.deletePushDelivery.run(roomId, safeMessageId, sub.device_id);
        if (error?.statusCode === 404 || error?.statusCode === 410) q.deletePushById.run(sub.id,sub.endpoint);
        else console.warn(`Push send failed for room ${roomPublicId}: ${error?.statusCode || 'error'}`);
      }
    }
    return delivered;
  }

  function roomSystemBody(message, hideActor) {
    const actor = hideActor ? 'Участник' : String(message?.event_actor_name || message?.sender_name || 'Участник');
    if (message?.event_type === 'participant_joined') return `${actor} присоединился к комнате`;
    if (message?.event_type === 'participant_left') return `${actor} покинул комнату`;
    return 'Системное событие';
  }

  async function sendRoomSystemEvent(room, message) {
    if (!pushEnabled || !room || !message) return false;
    const safeMessageId = Number(message.id);
    if (!Number.isSafeInteger(safeMessageId) || safeMessageId <= 0) return false;
    let delivered = false;
    const boundRows=channels.roomRows(room.id),pending=[];
    for(const sub of boundRows){
      if(sub.device_id===message.sender_device_id||!sub.notify_system_events||blocked230(sub.device_id,message.sender_device_id)||hasVisibleRoomSocketForDevice(sub.device_id,room.public_id,sub))continue;
      pending.push(sendBound(sub,'room:'+room.id,safeMessageId,{type:'system',category:'system',roomId:room.public_id,recipient218:sub.principal,messageId:safeMessageId,url:`/chat/${room.public_id}?push=1&messageId=${safeMessageId}`,title:'FPChat',body:roomSystemBody(message,Boolean(sub.hide_sender))}));
    }
    delivered=(await Promise.all(pending)).some(Boolean);
    const boundPrincipals=new Set(boundRows.map(x=>x.device_id));
    for (const sub of q.listPushForRoom.all(room.id)) {
      if(boundPrincipals.has(sub.device_id)||!safeLegacy(sub)||channels.isMuted(room.id,sub.device_id)||blocked230(sub.device_id,message.sender_device_id))continue;
      if (sub.device_id === message.sender_device_id || sub.muted || !sub.notify_system_events) continue;
      if (hasVisibleRoomSocketForDevice(sub.device_id, room.public_id)) continue;
      const claim = q.claimPushDelivery.run(room.id, safeMessageId, sub.device_id);
      if (!claim.changes) continue;
      const payload = JSON.stringify({
        type: 'system',
        category: 'system',
        roomId: room.public_id,
        messageId: safeMessageId,
        url: `/chat/${room.public_id}?push=1&messageId=${safeMessageId}`,
        title: 'FPChat',
        body: roomSystemBody(message, Boolean(sub.hide_sender))
      });
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload
        );
        delivered = true;
      } catch (error) {
        q.deletePushDelivery.run(room.id, safeMessageId, sub.device_id);
        if (error?.statusCode === 404 || error?.statusCode === 410) q.deletePushById.run(sub.id,sub.endpoint);
        else console.warn(`System push failed for room ${room.public_id}: ${error?.statusCode || 'error'}`);
      }
    }
    return delivered;
  }

  function personalSystemBody(event, hideSender) {
    const payload = event?.payload || {};
    if (event?.eventType === 'chat_request_received') {
      if (hideSender) return 'Новый запрос на чат';
      const sender = payload.sender || {};
      const who = sender.displayName || (sender.username ? `@${sender.username}` : 'Пользователь');
      return `${who} хочет начать чат`;
    }
    if (event?.eventType === 'chat_request_accepted') {
      if (hideSender) return 'Запрос на чат принят';
      const target = payload.target || {};
      const who = target.displayName || (target.username ? `@${target.username}` : 'Пользователь');
      return `${who} принял запрос на чат`;
    }
    if (event?.eventType === 'chat_request_rejected') return 'Запрос на чат отклонён';
    if (event?.eventType === 'chat_request_expired') return 'Срок запроса на чат истёк';
    return 'Новое системное уведомление';
  }

  async function sendPersonalSystemEvent(event) {
    if (!pushEnabled) return false;
    const systemEventId = Number(event?.id);
    const deviceId = safeDeviceId181(event?.deviceId);
    if (!Number.isSafeInteger(systemEventId) || systemEventId <= 0 || !deviceId) return false;

    // The observer runs after the synchronous add call. Re-read the row so a
    // rolled-back outer transaction can never produce a push.
    const durable = deviceQ.systemEventById.get(systemEventId, deviceId);
    if (!durable) return false;
    let durablePayload = null;
    try { durablePayload = durable.payload_json ? JSON.parse(durable.payload_json) : null; } catch {}
    const durableEvent = {
      id: Number(durable.id),
      deviceId: durable.device_id,
      eventType: durable.event_type,
      refType: durable.ref_type || null,
      refId: durable.ref_id || null,
      payload: durablePayload
    };

    const rows=channels.principalRows(deviceId);
    const pending=[];
    for(const sub of rows){
      if(!sub.notify_system_events)continue;
      const group=durableEvent.refType==='group230';
      pending.push(sendBound(sub,'system',systemEventId,{
        type:'system',category:'system',target:'system',recipient218:deviceId,systemEventId,
        systemType:String(durableEvent.eventType||'').slice(0,64)||null,
        refType:durableEvent.refType,refId:durableEvent.refId,url:`/?systemEvent=${encodeURIComponent(systemEventId)}`,title:'FPChat',
        body:group?'Новое системное уведомление':personalSystemBody(durableEvent,Boolean(sub.hide_sender))
      }));
    }
    if(rows.length||durableEvent.refType==='group230')return (await Promise.all(pending)).some(Boolean);
    const sub = deviceQ.byDevice.get(deviceId);
    if (!sub || !sub.notify_system_events || !safeLegacy(sub)) return false;
    const claim = deviceQ.claimSystem.run(systemEventId, deviceId);
    if (!claim.changes) return false;
    const payload = JSON.stringify({
      type: 'system',
      category: 'system',
      target: 'system',
      recipient218: deviceId,
      systemEventId,
      systemType: String(durableEvent.eventType || '').slice(0, 64) || null,
      refType: durableEvent.refType,
      refId: durableEvent.refId,
      url: `/?systemEvent=${encodeURIComponent(systemEventId)}`,
      title: 'FPChat',
      body: personalSystemBody(durableEvent, Boolean(sub.hide_sender))
    });
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload
      );
      return true;
    } catch (error) {
      deviceQ.releaseSystem.run(systemEventId, deviceId);
      if (error?.statusCode === 404 || error?.statusCode === 410) deviceQ.deleteById.run(sub.id,sub.endpoint);
      else console.warn(`Personal system push failed for event ${systemEventId}: ${error?.statusCode || 'error'}`);
      return false;
    }
  }

  // Group pushes deliberately carry no decrypted content, sender, or invite key.
  // They do not create a system-chat message. Recheck durable membership after
  // the sending transaction, and apply each group's mute setting.
  async function sendGroupMessage230({groupId,messageId,sender},visibleGroup=()=>false){
    if(!pushEnabled)return false;
    try{
      const row=db.prepare(`SELECT x.id,g.title,m.principal sender_principal FROM group_messages230 x
        JOIN groups230 g ON g.id=x.group_id JOIN group_members230 m ON m.id=x.sender
        WHERE x.id=? AND x.group_id=? AND x.sender=? AND x.deleted=0 AND g.state='active'`).get(messageId,groupId,sender);
      if(!row)return false;
      const recipients=db.prepare(`SELECT m.principal,m.guest,EXISTS(SELECT 1 FROM group_mentions230 t WHERE t.message_id=x.id AND t.member_id=m.id) mentioned FROM group_members230 m
        JOIN group_messages230 x ON x.group_id=m.group_id
        LEFT JOIN group_mutes230 u ON u.group_id=m.group_id AND u.member_id=m.id
        WHERE x.id=? AND m.active=1 AND m.id!=? AND m.history_floor<=x.epoch AND COALESCE(u.muted,0)=0
        AND NOT EXISTS(SELECT 1 FROM group_reads230 r WHERE r.message_id=x.id AND r.member_id=m.id)
        AND NOT EXISTS(SELECT 1 FROM group_bans230 b WHERE b.group_id=m.group_id AND (b.until_at IS NULL OR b.until_at>?) AND
          (b.principal=m.principal OR b.principal IN (SELECT ag.principal FROM account_guests200 ag JOIN accounts200 a ON a.id=ag.account WHERE a.principal=m.principal)))
        AND NOT EXISTS(SELECT 1 FROM account_guests200 ag WHERE ag.principal=m.principal)
        AND NOT EXISTS(SELECT 1 FROM account_guests200 ag JOIN accounts200 a ON a.id=ag.account JOIN group_members230 gm ON gm.principal=ag.principal AND gm.group_id=m.group_id AND gm.active=1 WHERE a.principal=m.principal)`).all(messageId,sender,Date.now());
      const pending=[];
      for(const {principal,guest,mentioned} of recipients){
        if(blocked230(principal,row.sender_principal))continue;
        for(const sub of channels.principalRows(principal)){
          if(sub.kind!==(guest?'guest':'account')||visibleGroup(principal,groupId,sub))continue;
          // Group bodies are never decrypted by the push service. Even with
          // previews enabled, group title is hidden by the sender privacy switch.
          const payload={type:'group',category:'message',target:'group',groupId,messageId,recipient218:principal,
            title:sub.hide_sender?'FPChat':row.title,body:mentioned&&sub.show_text?'Вас упомянули в группе':'Новое сообщение в группе',url:'/?group230='+encodeURIComponent(groupId)+'&groupMessage230='+messageId};
          pending.push(sendBound(sub,'group:'+groupId,messageId,payload));
        }
      }
      return (await Promise.all(pending)).some(Boolean);
    }catch(e){console.warn('Group push unavailable:',e?.code||e?.name);return false;}
  }

  return Object.freeze({
    channels,binding,result,
    installDeviceRoutes,
    registerDevice,
    updateDeviceSettings,
    unregisterDevice,
    sendRoomMessage,
    sendRoomSystemEvent,
    sendPersonalSystemEvent,
    sendGroupMessage230,
    owner: 'NotificationService181'
  });
}

module.exports = { createNotificationService181, ensureNotificationSchema181 };
