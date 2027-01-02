const path = require('path');
const crypto = require('crypto');
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const dotenv = require('dotenv');
const webpush = require('web-push');
const fs = require('fs');
const multer = require('multer');
const { createDb } = require('./src/db');
const { installMessageActionsServer } = require('./src/message-actions-server');
const { installMessagePinsServer } = require('./src/message-pins-server');
const { installTypingServer } = require('./src/typing-server');
const { installUsernameServer, ensureUserPrivacySchema } = require('./src/username-server');
const { installSystemEventsServer, ensureSystemEventsSchema, subscribeSystemEventInserted } = require('./src/system-events-server');
const { installStorageStats168 } = require('./src/storage-stats168');
const { installUserBlocks165Server, createUserBlocks165 } = require('./src/user-blocks165');
const { createPresencePrivacy187 } = require('./src/presence-privacy187');
const { installUserBlockEventActions165 } = require('./src/user-block-event-actions165');
const { installChatRequestsServer } = require('./src/chat-requests-server147');
const { installVoiceServer } = require('./src/voice-server');
const { createEncryptedUpload179 } = require('./src/encrypted-upload179');
const { createHistoryRead179 } = require('./src/history-read179');
const { createNotificationService181 } = require('./src/notification-service181');
const { createMessageReactions188 } = require('./src/message-reactions188');

dotenv.config();

const APP_HOST = process.env.APP_HOST || '127.0.0.1';
const APP_PORT = Number(process.env.APP_PORT || 3010);
const DATABASE_PATH = process.env.DATABASE_PATH || './data/chat.sqlite';
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || '';
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:admin@example.com';

const pushEnabled = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
if (pushEnabled) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
} else {
  console.warn('Push notifications disabled: VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY is missing');
}

const db = createDb(DATABASE_PATH);
ensureUserPrivacySchema(db);
const fpPresencePrivacy187 = createPresencePrivacy187(db);
const fpUserBlocks165 = createUserBlocks165(db, { presenceProjector: fpPresencePrivacy187.project });
const fpBlockedInviteEvents165 = require('./src/blocked-invite-events165').createBlockedInviteEventStore(db, { userBlocks: fpUserBlocks165 });
const UPLOAD_DIR = process.env.FPCHAT_UPLOAD_DIR || path.join(__dirname, 'data', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 110 * 1024 * 1024 } });
const app = express();
const mediaPolicy230=require('./public/media-policy230');
const { configuration: domainMigrationConfig195, installDomainMigration195, installGuestCheck } = require('./src/domain-migration195');
const domainMigration195 = installDomainMigration195(app, domainMigrationConfig195());
const pushOrigin195 = require('./src/push-origin195').createPushOriginGuard195(db,domainMigration195?.config);
const socketsByDevice = new Map();
app.use(['/api/accounts200/register','/api/accounts200/avatar-photo201','/api/accounts200/room-avatar201'],express.json({limit:'24mb'}));
app.use(['/api/accounts200/stickers221/upload','/api/accounts200/groups230/attachment/upload','/api/accounts200/groups230/attachment/chunk'],express.json({limit:'12mb'}));
app.use('/api/accounts200',express.json({limit:'1mb'}));
app.use(express.json({ limit: '128kb' }));
const accounts200 = require('./src/accounts200').installAccounts({
  app,db,roomQueries:()=>q,sockets:socketsByDevice,userBlocks:fpUserBlocks165,origin:require('./src/account-origin200').accountOrigin(process.env,domainMigration195?.config)
});
app.use('/api',accounts200.guard);
for (const [name,file] of Object.entries({
  'webauthn.js':'@simplewebauthn/browser/dist/bundle/index.umd.min.js',
  'qrcode.js':'qrcode-generator/dist/qrcode.js',
  'jsqr.js':'jsqr/dist/jsQR.js'
}))app.get('/account-assets/'+name,(req,res)=>res.sendFile(path.join(__dirname,'node_modules',file)));
app.use('/api/push',pushOrigin195.middleware);
// Empty guest verification is shared with encrypted file recovery when no
// migration campaign is active. No guest storage, access grants or server writes.
installGuestCheck(app,db);
// Offline-capable profile format is independent of campaign availability.
app.get(['/profile-transfer','/profile-backup195.html'],(req,res)=>{
  res.set({'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
  res.sendFile(path.join(__dirname,'public','profile-backup195.html'),{cacheControl:false});
});
app.get(['/account','/account200.html'], (req,res)=>{
  res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"});
  res.sendFile(path.join(__dirname,'public','account200.html'),{cacheControl:false});
});
app.use(express.static(path.join(__dirname, 'public'),{setHeaders(res,file){
  if(['index.html','version.json','sw.js'].includes(path.basename(file)))res.setHeader('Cache-Control','no-store');
}}));

const HISTORY_PAGE_SIZE = 100;
const WS_MAX_PAYLOAD = 256 * 1024;
const WS_HEARTBEAT_INTERVAL_MS = 30 * 1000;
const ROOM_OPEN = 'open';
const ROOM_CLOSED = 'closed';
const SYSTEM_JOINED = 'participant_joined';
const SYSTEM_LEFT = 'participant_left';
const forward214 = require("./src/message-forward214");
const forwardPrivacy215=require("./src/forward-privacy215");
const MESSAGE_SELECT = `SELECT m.id, m.type, m.client_message_id, m.ciphertext, m.iv, m.forward_ciphertext214, m.forward_iv214, m.reply_to_message_id, m.status, m.event_type, m.event_actor_name, m.created_at, m.delivered_at, m.read_at, p.display_name as sender_name, p.device_id as sender_device_id FROM messages m JOIN participants p ON p.id = m.sender_id`;

const q = {
  createRoom: db.prepare('INSERT INTO rooms (public_id, status) VALUES (?, \'open\')'),
  setMode206: db.prepare('UPDATE rooms SET mode206=?, expires206=? WHERE id=?'),
  expired206: db.prepare('SELECT id FROM rooms WHERE expires206<=?'),
  // Resolve only the two principals and their legacy aliases, even on large databases.
  direct206: db.prepare(`WITH endpoints(id) AS (VALUES(@a),(@b)), owners AS (
      SELECT id,COALESCE((SELECT id FROM accounts200 WHERE principal=e.id),
        (SELECT account FROM account_guests200 WHERE principal=e.id)) AS account FROM endpoints e
    ), people AS (
      SELECT id,id AS device FROM endpoints
      UNION ALL SELECT o.id,a.principal FROM owners o JOIN accounts200 a ON a.id=o.account
      UNION ALL SELECT o.id,g.principal FROM owners o JOIN account_guests200 g ON g.account=o.account
    )
    SELECT r.public_id FROM participants x JOIN participants y ON x.room_id=y.room_id
    JOIN rooms r ON x.room_id=r.id
    WHERE x.device_id IN (SELECT device FROM people WHERE id=@a)
    AND y.device_id IN (SELECT device FROM people WHERE id=@b)
    AND x.id<>y.id AND x.access_revoked=0 AND y.access_revoked=0 AND r.status='open'
    AND r.mode206='direct' LIMIT 1`),
  // An import identifies one previously selected conversation only. It never
  // authorizes a session, a different room or any account/profile operations.
  listed206: db.prepare(`WITH endpoints(id) AS (VALUES(@a),(@b)), owners AS (
      SELECT id,COALESCE((SELECT id FROM accounts200 WHERE principal=e.id),
        (SELECT account FROM account_guests200 WHERE principal=e.id)) AS account FROM endpoints e
    ), people AS (
      SELECT id,id AS device,NULL AS scope FROM endpoints
      UNION ALL SELECT o.id,a.principal,NULL FROM owners o JOIN accounts200 a ON a.id=o.account
      UNION ALL SELECT o.id,g.principal,NULL FROM owners o JOIN account_guests200 g ON g.account=o.account
      UNION ALL SELECT o.id,i.device,i.room FROM owners o JOIN account_room_imports206 i ON i.account=o.account
        WHERE NOT EXISTS(SELECT 1 FROM accounts200 WHERE principal=i.device)
          AND NOT EXISTS(SELECT 1 FROM account_guests200 WHERE principal=i.device)
    )
    SELECT r.public_id FROM json_each(@listed) l JOIN rooms r ON r.public_id=l.value
    JOIN participants x ON x.room_id=r.id JOIN participants y ON y.room_id=r.id AND x.id<>y.id
    WHERE (r.mode206 IS NULL OR r.mode206='direct') AND r.status='open'
      AND (r.expires206 IS NULL OR r.expires206>@now)
      AND x.access_revoked=0 AND y.access_revoked=0
      AND EXISTS(SELECT 1 FROM people WHERE id=@a AND device=x.device_id AND (scope IS NULL OR scope=r.public_id))
      AND EXISTS(SELECT 1 FROM people WHERE id=@b AND device=y.device_id AND (scope IS NULL OR scope=r.public_id))
    ORDER BY l.key LIMIT 1`),
  findRoomByPublicId: db.prepare('SELECT * FROM rooms WHERE public_id = ?'),
  findRoomById: db.prepare('SELECT * FROM rooms WHERE id = ?'),
  closeRoom: db.prepare("UPDATE rooms SET status='closed', closed_at=COALESCE(closed_at, datetime('now')) WHERE id=?"),

  createRecovery: db.prepare(`INSERT INTO recovery (room_id, device_id, recovery_salt, recovery_verifier, recovery_secret_iv, recovery_secret_ciphertext, revoked) VALUES (?, ?, ?, ?, ?, ?, 0)`),
  upsertRecovery: db.prepare(`INSERT INTO recovery (room_id, device_id, recovery_salt, recovery_verifier, recovery_secret_iv, recovery_secret_ciphertext, revoked, revoked_at) VALUES (?, ?, ?, ?, ?, ?, 0, NULL) ON CONFLICT(room_id, device_id) DO UPDATE SET recovery_salt=excluded.recovery_salt, recovery_verifier=excluded.recovery_verifier, recovery_secret_iv=excluded.recovery_secret_iv, recovery_secret_ciphertext=excluded.recovery_secret_ciphertext, revoked=0, revoked_at=NULL`),
  listRecoveriesByRoomId: db.prepare(`SELECT * FROM recovery WHERE room_id = ? ORDER BY id ASC`),
  findRecoveryByRoomDevice: db.prepare(`SELECT * FROM recovery WHERE room_id = ? AND device_id = ?`),
  listRecoveriesWithRooms: db.prepare(`SELECT room.public_id, room.status AS room_status, room.closed_at, rec.* FROM recovery rec JOIN rooms room ON room.id = rec.room_id`),
  revokeRecovery: db.prepare(`UPDATE recovery SET revoked=1, revoked_at=COALESCE(revoked_at, datetime('now')) WHERE room_id=? AND device_id=? AND revoked=0`),

  upsertParticipant: db.prepare(`INSERT INTO participants (room_id, display_name, device_id, last_seen_at, online, updated_at, access_revoked) VALUES (?, ?, ?, datetime('now'), 0, datetime('now'), 0) ON CONFLICT(room_id, device_id) DO UPDATE SET display_name=excluded.display_name, last_seen_at=datetime('now'), updated_at=datetime('now')`),
  listParticipantsByRoom: db.prepare(`SELECT * FROM participants WHERE room_id=? AND access_revoked=0 ORDER BY id ASC`),
  listAllParticipantsByRoom: db.prepare(`SELECT * FROM participants WHERE room_id=? ORDER BY id ASC`),
  countActiveParticipants: db.prepare(`SELECT COUNT(*) AS count FROM participants WHERE room_id=? AND access_revoked=0`),
  setParticipantOnline: db.prepare(`UPDATE participants SET online=1, last_seen_at=datetime('now'), updated_at=datetime('now') WHERE room_id=? AND device_id=? AND access_revoked=0`),
  setParticipantOffline: db.prepare(`UPDATE participants SET online=0, last_seen_at=datetime('now'), updated_at=datetime('now') WHERE room_id=? AND device_id=? AND access_revoked=0`),
  findParticipant: db.prepare('SELECT * FROM participants WHERE room_id=? AND device_id=? AND access_revoked=0'),
  findParticipantAny: db.prepare('SELECT * FROM participants WHERE room_id=? AND device_id=?'),
  revokeParticipant: db.prepare(`UPDATE participants SET access_revoked=1, permanent_left_at=COALESCE(permanent_left_at, datetime('now')), online=0, updated_at=datetime('now') WHERE room_id=? AND device_id=? AND access_revoked=0`),
  listParticipantRoomsByDevice: db.prepare(`SELECT p.room_id, p.device_id, p.display_name, p.online, p.last_seen_at, r.public_id AS room_public_id, r.status AS room_status, r.mode206, r.closed_at FROM participants p JOIN rooms r ON r.id=p.room_id WHERE p.device_id=? AND p.access_revoked=0`),

  listMessagesLatest: db.prepare(`${MESSAGE_SELECT} WHERE m.room_id=? ORDER BY m.id DESC LIMIT ?`),
  listMessagesBefore: db.prepare(`${MESSAGE_SELECT} WHERE m.room_id=? AND m.id<? ORDER BY m.id DESC LIMIT ?`),
  listMessagesAfter: db.prepare(`${MESSAGE_SELECT} WHERE m.room_id=? AND m.id>? ORDER BY m.id ASC LIMIT ?`),
  countUnreadForParticipant: db.prepare(`SELECT COUNT(*) AS count FROM messages WHERE room_id=? AND sender_id!=? AND status!='read'`),
  findFirstUnreadForParticipant: db.prepare(`SELECT id FROM messages WHERE room_id=? AND sender_id!=? AND status!='read' ORDER BY id ASC LIMIT 1`),
  createMessage: db.prepare(`INSERT INTO messages (room_id, sender_id, ciphertext, iv, type, client_message_id, status, reply_to_message_id) VALUES (?, ?, ?, ?, ?, ?, 'sent', ?)`),
  createSystemEvent: db.prepare(`INSERT OR IGNORE INTO messages (room_id, sender_id, ciphertext, iv, type, client_message_id, status, reply_to_message_id, event_type, event_actor_name) VALUES (?, ?, '', '', 'system', ?, 'sent', NULL, ?, ?)`),
  findSystemEvent: db.prepare(`SELECT m.id, m.type, m.client_message_id, m.ciphertext, m.iv, m.reply_to_message_id, m.status, m.event_type, m.event_actor_name, m.created_at, m.delivered_at, m.read_at, p.display_name as sender_name, p.device_id as sender_device_id FROM messages m JOIN participants p ON p.id=m.sender_id WHERE m.room_id=? AND m.sender_id=? AND m.event_type=? AND m.type='system'`),
  findMessageInRoom: db.prepare('SELECT id FROM messages WHERE id=? AND room_id=?'),
  findMessageById: db.prepare(`${MESSAGE_SELECT} WHERE m.id=? AND m.room_id=?`),
  findMessageByClientId: db.prepare(`${MESSAGE_SELECT} WHERE m.room_id=? AND m.sender_id=? AND m.client_message_id=?`),
  findMessageForRead: db.prepare('SELECT id, sender_id, client_message_id, status, read_at FROM messages WHERE id=? AND room_id=?'),

  findDraftByRoomDevice: db.prepare(`SELECT ciphertext, iv, reply_to_message_id, updated_at FROM drafts WHERE room_id=? AND device_id=?`),
  findViewStateByRoomDevice: db.prepare(`SELECT anchor_message_id, anchor_offset_px, at_bottom, position_version, position_writer, updated_at FROM chat_view_state WHERE room_id=? AND device_id=?`),
  upsertViewState: db.prepare(`INSERT INTO chat_view_state (room_id, device_id, anchor_message_id, anchor_offset_px, at_bottom, position_version, position_writer, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now')) ON CONFLICT(room_id, device_id) DO UPDATE SET anchor_message_id=excluded.anchor_message_id, anchor_offset_px=excluded.anchor_offset_px, at_bottom=excluded.at_bottom, position_version=excluded.position_version, position_writer=excluded.position_writer, updated_at=datetime('now') WHERE excluded.position_version>chat_view_state.position_version OR (excluded.position_version=chat_view_state.position_version AND (excluded.position_writer>chat_view_state.position_writer OR excluded.position_version=0))`),
  upsertDraft: db.prepare(`INSERT INTO drafts (room_id, device_id, ciphertext, iv, reply_to_message_id, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now')) ON CONFLICT(room_id, device_id) DO UPDATE SET ciphertext=excluded.ciphertext, iv=excluded.iv, reply_to_message_id=excluded.reply_to_message_id, updated_at=datetime('now')`),
  deleteDraftByRoomDevice: db.prepare(`DELETE FROM drafts WHERE room_id=? AND device_id=?`),

  markDelivered: db.prepare(`UPDATE messages SET status=CASE WHEN status='sent' THEN 'delivered' ELSE status END, delivered_at=CASE WHEN status='sent' THEN datetime('now') ELSE delivered_at END WHERE id=? AND status='sent'`),
  markReadBulk: db.prepare(`UPDATE messages SET status='read', delivered_at=CASE WHEN delivered_at IS NULL THEN datetime('now') ELSE delivered_at END, read_at=CASE WHEN read_at IS NULL THEN datetime('now') ELSE read_at END WHERE room_id=? AND id=? AND sender_id!=? AND status!='read'`),

  upsertPushSub: db.prepare(`INSERT INTO push_subscriptions (room_id, device_id, endpoint, p256dh, auth, muted, show_text, hide_sender, notify_system_events, updated_at) VALUES (?, ?, ?, ?, ?, COALESCE((SELECT muted FROM push_subscriptions WHERE room_id=? AND device_id=?),0), ?, ?, ?, datetime('now')) ON CONFLICT(room_id, device_id) DO UPDATE SET endpoint=excluded.endpoint, p256dh=excluded.p256dh, auth=excluded.auth, show_text=excluded.show_text, hide_sender=excluded.hide_sender, notify_system_events=excluded.notify_system_events, updated_at=datetime('now')`),
  deletePushByRoomEndpointOtherDevice: db.prepare('DELETE FROM push_subscriptions WHERE room_id=? AND endpoint=? AND device_id!=?'),
  updatePushSettings: db.prepare(`UPDATE push_subscriptions SET show_text=?, hide_sender=?, notify_system_events=?, updated_at=datetime('now') WHERE room_id=? AND device_id=?`),
  mutePushRoom: db.prepare(`UPDATE push_subscriptions SET muted=?, updated_at=datetime('now') WHERE room_id=? AND device_id=?`),
  deletePushByDeviceRoom: db.prepare('DELETE FROM push_subscriptions WHERE device_id=? AND room_id=?'),
  deletePushByDevice: db.prepare('DELETE FROM push_subscriptions WHERE device_id=?'),
  listPushForRoom: db.prepare(`SELECT ps.*, r.public_id as room_public_id, p.display_name as device_name FROM push_subscriptions ps JOIN rooms r ON r.id=ps.room_id JOIN participants p ON p.room_id=ps.room_id AND p.device_id=ps.device_id AND p.access_revoked=0 WHERE ps.room_id=?`),
  deletePushById: db.prepare('DELETE FROM push_subscriptions WHERE id=? AND endpoint=?'),
  claimPushDelivery: db.prepare('INSERT OR IGNORE INTO push_deliveries (room_id, message_id, device_id) VALUES (?, ?, ?)'),
  deletePushDelivery: db.prepare('DELETE FROM push_deliveries WHERE room_id=? AND message_id=? AND device_id=?'),

  createInvite: db.prepare(`INSERT INTO invites (invite_code, room_id, room_secret, expires_at) VALUES (?, ?, ?, datetime('now', '+24 hours'))`),
  findInviteByCode: db.prepare(`SELECT * FROM invites WHERE invite_code=?`),
  consumeInvite: db.prepare(`UPDATE invites SET used_at=datetime('now'), used_by_device_id=?, room_secret=NULL WHERE id=? AND used_at IS NULL AND revoked=0 AND expires_at>datetime('now') AND room_secret IS NOT NULL`),
  revokeInvitesByRoomId: db.prepare(`UPDATE invites SET revoked=1, room_secret=NULL WHERE room_id=? AND revoked=0`),
  listExpiredSoloInviteRooms: db.prepare(`SELECT i.room_id FROM invites i JOIN rooms r ON r.id=i.room_id WHERE r.status='open' AND i.expires_at<=datetime('now') AND i.used_at IS NULL AND (SELECT COUNT(*) FROM participants p WHERE p.room_id=i.room_id AND p.access_revoked=0)<2`),

  createMedia: db.prepare(`INSERT INTO media (public_id, room_id, status, file_order, server_filename, thumbnail_filename, original_name_ciphertext, original_name_iv, mime_type, media_kind, size_bytes, encrypted_size_bytes, thumb_size_bytes, thumb_encrypted_size_bytes, width, height, duration_seconds) VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  listMediaByMessageId: db.prepare(`SELECT id, public_id, mime_type, media_kind, size_bytes, encrypted_size_bytes, width, height, duration_seconds, file_order, CASE WHEN media_kind='file' THEN original_name_ciphertext END AS original_name_ciphertext, CASE WHEN media_kind='file' THEN original_name_iv END AS original_name_iv FROM media WHERE message_id=? ORDER BY file_order ASC, id ASC`),
  listPendingMediaByIds: db.prepare(`SELECT * FROM media WHERE room_id=? AND id IN (SELECT value FROM json_each(?)) ORDER BY file_order ASC, id ASC`),
  attachMediaToMessage: db.prepare(`UPDATE media SET status='attached', message_id=?, updated_at=datetime('now') WHERE id=? AND room_id=? AND status='pending' AND message_id IS NULL`),
  findMediaByPublicId: db.prepare(`SELECT * FROM media WHERE public_id=?`),
  deletePendingMediaByIds: db.prepare(`DELETE FROM media WHERE room_id=? AND status='pending' AND id IN (SELECT value FROM json_each(?))`),
  listStalePendingMedia: db.prepare(`SELECT * FROM media WHERE status='pending' AND created_at<datetime('now', '-24 hours')`),
  deletePendingMediaById: db.prepare(`DELETE FROM media WHERE id=? AND status='pending'`),
  listMediaFilesByRoomId: db.prepare(`SELECT server_filename, thumbnail_filename FROM media WHERE room_id=?`),

  deleteMediaByRoomId: db.prepare('DELETE FROM media WHERE room_id=?'),
  deletePushByRoomId: db.prepare('DELETE FROM push_subscriptions WHERE room_id=?'),
  deletePushDeliveriesByRoomId: db.prepare('DELETE FROM push_deliveries WHERE room_id=?'),
  deleteDraftsByRoomId: db.prepare('DELETE FROM drafts WHERE room_id=?'),
  deleteViewStateByRoomId: db.prepare('DELETE FROM chat_view_state WHERE room_id=?'),
  deleteMessagesByRoomId: db.prepare('DELETE FROM messages WHERE room_id=?'),
  deleteParticipantsByRoomId: db.prepare('DELETE FROM participants WHERE room_id=?'),
  deleteRecoveryByRoomId: db.prepare('DELETE FROM recovery WHERE room_id=?'),
  deleteInvitesByRoomId: db.prepare('DELETE FROM invites WHERE room_id=?'),
  deleteRoomById: db.prepare('DELETE FROM rooms WHERE id=?')
};

const localRooms206 = new Set(db.prepare("SELECT public_id FROM rooms WHERE mode206='private'").pluck().all());
const fpHistoryRead179 = createHistoryRead179({
  db,
  listMessagesLatest: q.listMessagesLatest,
  listMessagesBefore: q.listMessagesBefore
});
const fpMessageReactions188 = createMessageReactions188({
  db,
  q,
  sendToRoomParticipants,
  isRoomOpen,
  roomStatePayload,
  userBlocks: fpUserBlocks165,
  toIsoUtc,
  getOnlineParticipantCount: countOnlineRoomParticipants188
});

function randomToken(length) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  while (out.length < length) out += alphabet[crypto.randomInt(0, alphabet.length)];
  return out;
}
function getDeviceSockets(deviceId) {
  if (!socketsByDevice.has(deviceId)) socketsByDevice.set(deviceId, new Set());
  return socketsByDevice.get(deviceId);
}
function getBaseUrl(req) {
  if (PUBLIC_BASE_URL) return PUBLIC_BASE_URL.replace(/\/+$/, '');
  const protocol = req.headers['x-forwarded-proto']?.split(',')[0].trim() || req.protocol;
  const host = req.headers['x-forwarded-host']?.split(',')[0].trim() || req.headers.host;
  return `${protocol}://${host}`;
}
function pushOff(res) { return res.status(503).json({ ok: false, error: 'push disabled on server' }); }
function getRoomByInput(roomId) { return q.findRoomByPublicId.get(roomId) || q.findRoomById.get(Number(roomId)); }
function isRoomOpen(room) { return Boolean(room && (!room.expires206 || room.expires206>Date.now()) && String(room.status || ROOM_OPEN).toLowerCase() === ROOM_OPEN); }
function roomStatePayload(room) {
  return {
    ...(room?.mode206 ? {mode206:room.mode206,expires206:room.expires206} : {}),
    roomStatus: String(room?.status || ROOM_OPEN).toLowerCase(),
    closedAt: toIsoUtc(room?.closed_at)
  };
}
function systemEventText(message, hideActor = false) {
  const actor = hideActor ? 'Участник' : String(message?.event_actor_name || message?.sender_name || 'Участник');
  if (message?.event_type === SYSTEM_JOINED) return `${actor} присоединился к комнате`;
  if (message?.event_type === SYSTEM_LEFT) return `${actor} покинул комнату`;
  return 'Системное событие';
}
function hydrateMessages(messages) {
  return messages.map((m) => ({
    ...m,
    media: m.type === 'media' ? q.listMediaByMessageId.all(m.id).map((item) => ({ ...item, thumbnail_url: item.media_kind==='file'?null:`/api/media/${item.public_id}/thumb` })) : []
  }));
}
function normalizeHistoryLimit(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return HISTORY_PAGE_SIZE;
  return Math.max(1, Math.min(HISTORY_PAGE_SIZE, parsed));
}
function normalizeHistoryCursor(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}
function serializeMessages(messages) {
  return hydrateMessages(messages).map((m) => ({
    ...m,
    created_at: toIsoUtc(m.created_at),
    delivered_at: m.status==='read'?null:toIsoUtc(m.delivered_at),
    read_at: null
  }));
}
function getMessageHistoryPage(roomId, beforeCursor = null, limit = HISTORY_PAGE_SIZE, viewerParticipantId = null, includeReactions = true) {
  const safeLimit = normalizeHistoryLimit(limit);
  const page = fpHistoryRead179.readPage({ roomId, beforeCursor, safeLimit, serializeMessages });
  if (!includeReactions) return page;
  const reactionSummaries = fpMessageReactions188.summariesForMessages(
    roomId,
    page.messages.map((message) => Number(message.id)),
    viewerParticipantId
  );
  return { ...page, reactionSummaries };
}
function getMessageSyncPage(roomId, afterCursor = 0, limit = HISTORY_PAGE_SIZE, viewerParticipantId = null, includeReactions = false) {
  const safeLimit = normalizeHistoryLimit(limit);
  const rows = q.listMessagesAfter.all(roomId, afterCursor, safeLimit + 1);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const messages = serializeMessages(pageRows);
  const result = { messages, hasMore, nextCursor: messages.length ? Number(messages[messages.length - 1].id) : afterCursor };
  if (!includeReactions) return result;
  return {
    ...result,
    reactionSummaries: fpMessageReactions188.summariesForMessages(
      roomId,
      messages.map((message) => Number(message.id)),
      viewerParticipantId
    )
  };
}
function normalizeViewState(row) {
  if (!row) return null;
  return {
    anchorMessageId: row.anchor_message_id ? Number(row.anchor_message_id) : null,
    anchorOffsetPx: Number(row.anchor_offset_px || 0),
    atBottom: Boolean(row.at_bottom),
    positionVersion: Number(row.position_version||0),
    positionWriter: String(row.position_writer||''),
    updatedAt: toIsoUtc(row.updated_at)
  };
}
function getUnreadState(roomId, participantId) {
  const unreadCount = Number(q.countUnreadForParticipant.get(roomId, participantId)?.count || 0);
  const firstUnreadMessageId = Number(q.findFirstUnreadForParticipant.get(roomId, participantId)?.id || 0);
  return {
    unreadCount,
    firstUnreadMessageId: Number.isSafeInteger(firstUnreadMessageId) && firstUnreadMessageId > 0 ? firstUnreadMessageId : null
  };
}
function toIsoUtc(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return value.replace(' ', 'T') + 'Z';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}
function messageToDto(row) {
  return {
    id: Number(row.id),
    client_message_id: row.client_message_id || null,
    ciphertext: row.ciphertext,
    iv: row.iv,
    ...forward214.fields(row),
    reply_to_message_id: row.reply_to_message_id ? Number(row.reply_to_message_id) : null,
    status: row.status,
    event_type: row.event_type || null,
    event_actor_name: row.event_actor_name || null,
    created_at: toIsoUtc(row.created_at),
    delivered_at: row.status==='read'?null:toIsoUtc(row.delivered_at),
    read_at: null,
    sender_name: row.sender_name,
    sender_device_id: row.sender_device_id,
    type: row.type || 'text',
    media: []
  };
}

ensureSystemEventsSchema(db);
const pushPhotoAccess230=require('./src/profile-cards206').createPhotoAccess(db);
const fpNotification181 = createNotificationService181({
  db,
  q,
  webpush,
  pushEnabled,
  hasVisibleRoomSocketForDevice,
  binding230:accounts200.pushBinding230,validBinding230:accounts200.pushBindingValid230,validRoomBinding230:accounts200.pushRoomBindingValid230,legacyAllowed230:accounts200.pushLegacyAllowed230,
  blocked230:(a,b)=>a&&b&&(fpUserBlocks165.relationship(a,b).communicationBlocked||pushPhotoAccess230.relation(a,b).blocked)
});
fpNotification181.installDeviceRoutes({ app, pushOff, onRegistered:pushOrigin195.registered });
subscribeSystemEventInserted((event) => fpNotification181.sendPersonalSystemEvent(event));
accounts200.setGroupNotifier230(event=>fpNotification181.sendGroupMessage230(event,(principal,groupId,binding)=>
  [...(socketsByDevice.get(principal)||[])].some(ws=>ws.readyState===WebSocket.OPEN&&ws.visible&&ws.activeGroup230===groupId&&(binding.kind==='account'?ws.session200===binding.credential:ws.groupGuestVerified230))));

app.get('/api/push/vapid-public-key', (req, res) => res.json(pushEnabled ? { enabled: true, publicKey: VAPID_PUBLIC_KEY } : { enabled: false }));
app.post('/api/push/subscribe', (req, res) => {
  if (!pushEnabled) return pushOff(res);
  const { roomId, deviceId, subscription, settings } = req.body || {};
  const room = getRoomByInput(roomId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const safeDeviceId = String(deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  if (!q.findParticipant.get(room.id, safeDeviceId)||q.findParticipant.get(room.id,safeDeviceId).access_revoked) return res.status(403).json({ ok: false, error: 'forbidden' });
  const a=fpNotification181.binding(req,res,safeDeviceId,room.public_id);if(!a)return;
  if(a.binding){
    const r=fpNotification181.channels.register(a.binding,subscription,settings,room.id,safeDeviceId);
    if(r.ok)pushOrigin195.registered(req,safeDeviceId);
    return fpNotification181.result(res,r);
  }
  if(fpNotification181.channels.protectedEndpoint(subscription?.endpoint||''))return res.status(409).json({ok:false,code:'PUSH_ENDPOINT_IN_USE'});
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!endpoint || !p256dh || !auth) return res.status(400).json({ ok: false, error: 'invalid subscription' });
  if(fpNotification181.channels.muteState(room.id,safeDeviceId)===null&&typeof settings?.muted==="boolean")fpNotification181.channels.mute(room.id,safeDeviceId,settings.muted);
  q.deletePushByRoomEndpointOtherDevice.run(room.id, endpoint, safeDeviceId);
  q.upsertPushSub.run(
    room.id,
    safeDeviceId,
    endpoint,
    p256dh,
    auth,
    room.id,
    safeDeviceId,
    settings?.showText ? 1 : 0,
    settings?.hideSender ? 1 : 0,
    settings?.notifySystemEvents === false ? 0 : 1
  );
  pushOrigin195.registered(req,safeDeviceId);
  res.json({ ok: true });
});
app.post('/api/push/settings', (req, res) => {
  if (!pushEnabled) return pushOff(res);
  const room = getRoomByInput(req.body?.roomId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const safeDeviceId = String(req.body?.deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  if (!q.findParticipant.get(room.id, safeDeviceId)) return res.status(403).json({ ok: false, error: 'forbidden' });
  const a=fpNotification181.binding(req,res,safeDeviceId,room.public_id);if(!a)return;
  if(a.binding)return fpNotification181.result(res,fpNotification181.channels.settings(a.binding,req.body));
  const info = q.updatePushSettings.run(
    req.body?.showText ? 1 : 0,
    req.body?.hideSender ? 1 : 0,
    req.body?.notifySystemEvents === false ? 0 : 1,
    room.id,
    safeDeviceId
  );
  res.json({ ok: true, updated: info.changes > 0 });
});
app.post('/api/push/mute-room', (req, res) => {
  const room = getRoomByInput(req.body?.roomId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const safeDeviceId = String(req.body?.deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  if (!q.findParticipant.get(room.id, safeDeviceId)||q.findParticipant.get(room.id,safeDeviceId).access_revoked) return res.status(403).json({ ok: false, error: 'forbidden' });
  const a=fpNotification181.binding(req,res,safeDeviceId,room.public_id);if(!a)return;
  if(req.body?.muted===undefined)return res.json({ok:true,muted:fpNotification181.channels.muteState(room.id,safeDeviceId)});
  if(typeof req.body?.muted!=='boolean')return res.status(400).json({ok:false,code:'INVALID_MUTE'});
  fpNotification181.channels.mute(room.id,safeDeviceId,req.body.muted);
  q.mutePushRoom.run(req.body.muted ? 1 : 0, room.id, safeDeviceId);
  if(a.binding)for(const ws of socketsByDevice.get(a.binding.principal)||[]){
    const binding={...a.binding,credential:a.binding.kind==='account'?ws.session200:a.binding.credential};
    if((a.binding.kind==='account'||ws.groupGuestVerified230)&&accounts200.pushRoomBindingValid230(binding,room.id,safeDeviceId))
      sendWsJson(ws,{type:'notification:mute230',roomId:room.public_id,deviceId:safeDeviceId,muted:req.body.muted});
  }
  res.json({ok:true,muted:req.body.muted});
});
app.post('/api/push/unsubscribe', (req, res) => {
  if (!pushEnabled) return pushOff(res);
  const deviceId = String(req.body?.deviceId || '').slice(0, 64);
  if (!deviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  if (req.body?.roomId) {
    const room = getRoomByInput(req.body.roomId);
    if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
    if (!q.findParticipant.get(room.id, deviceId)) return res.status(403).json({ ok: false, error: 'forbidden' });
    const a=fpNotification181.binding(req,res,deviceId,room.public_id);if(!a)return;
    if(a.binding)return fpNotification181.result(res,fpNotification181.channels.unregister(a.binding,room.id,deviceId));
    q.deletePushByDeviceRoom.run(deviceId, room.id);
  } else {
    const a=fpNotification181.binding(req,res,deviceId);if(!a)return;
    if(a.binding)return fpNotification181.result(res,fpNotification181.channels.unregister(a.binding,null,deviceId));
    const participantRooms = q.listParticipantRoomsByDevice.all(deviceId);
    if (!participantRooms.length) return res.status(403).json({ ok: false, error: 'forbidden' });
    q.deletePushByDevice.run(deviceId);
  }
  res.json({ ok: true });
});

async function sendPushForMessage(input) {
  return fpNotification181.sendRoomMessage(input);
}
async function sendPushForSystemEvent(room, message) {
  return fpNotification181.sendRoomSystemEvent(room, message);
}

function safeUnlink(file) {
  if (!file) return;
  try { fs.unlinkSync(path.join(UPLOAD_DIR, file)); } catch {}
}
function removeRoomRows(roomId) {
  const deleted=q.findRoomById.get(roomId);
  if(deleted?.mode206==='private')setImmediate(()=>{
    if(!q.findRoomByPublicId.get(deleted.public_id))localRooms206.delete(deleted.public_id);
  });
  const files = q.listMediaFilesByRoomId.all(roomId);
  fpMessageReactions188.deleteRoom(roomId);
  q.deleteMediaByRoomId.run(roomId);
  q.deletePushByRoomId.run(roomId);
  q.deletePushDeliveriesByRoomId.run(roomId);
  q.deleteDraftsByRoomId.run(roomId);
  q.deleteViewStateByRoomId.run(roomId);
  q.deleteMessagesByRoomId.run(roomId);
  q.deleteParticipantsByRoomId.run(roomId);
  q.deleteRecoveryByRoomId.run(roomId);
  q.deleteInvitesByRoomId.run(roomId);
  q.deleteRoomById.run(roomId);
  return files;
}
const removeRoomCascadeTx = db.transaction((roomId) => removeRoomRows(roomId));
function removeRoomCascade(roomId) {
  const files = removeRoomCascadeTx(roomId);
  for (const item of files) {
    safeUnlink(item.server_filename);
    safeUnlink(item.thumbnail_filename);
  }
}
function mediaToDto(media, req) {
  return {
    id: media.id,
    public_id: media.public_id,
    mime_type: media.mime_type,
    media_kind: media.media_kind,
    size_bytes: media.size_bytes,
    encrypted_size_bytes: media.encrypted_size_bytes,
    width: media.width,
    height: media.height,
    duration_seconds: media.duration_seconds,
    file_order: media.file_order,
    ...(media.media_kind==='file'?{original_name_ciphertext:media.original_name_ciphertext,original_name_iv:media.original_name_iv}:{}),
    thumbnail_url: media.thumbnail_filename ? `${domainMigration195 ? '' : getBaseUrl(req)}/api/media/${media.public_id}/thumb` : null
  };
}
function cleanupStalePendingMedia() {
  const rows = q.listStalePendingMedia.all();
  for (const media of rows) {
    const cleanupInput = { mediaKind: media.media_kind, media };
    if (fpEncryptedImageUpload179.handles(cleanupInput)) fpEncryptedImageUpload179.cleanup(cleanupInput);
    else cleanupPendingMediaFiles179(media);
    q.deletePendingMediaById.run(media.id);
  }
}
function cleanupExpiredSoloRooms() {
  const rows = q.listExpiredSoloInviteRooms.all();
  for (const row of rows) removeRoomCascade(row.room_id);
}
cleanupStalePendingMedia();
setInterval(cleanupStalePendingMedia, 45 * 60 * 1000);

// Same cascade as a permanent deletion, including files and pending jobs.
function expirePrivateRooms206() {
  for (const {id} of q.expired206.all(Date.now())) {
    try { removeRoomCascade(id); }
    catch (error) { console.error('Private room cleanup failed', error.code); }
  }
}
expirePrivateRooms206();
setInterval(expirePrivateRooms206, 10000).unref();

app.post('/api/rooms', (req, res) => {
  const {mode206=null, hours206=0}=req.body||{};
  if (![null,'direct','private','private-sync'].includes(mode206) ||
      ![0,1,24,168].includes(hours206) || (hours206 && !mode206?.startsWith('private'))) {
    return res.status(400).json({ok:false,code:'INVALID_ROOM_MODE'});
  }
  const expires206=hours206 ? Date.now()+hours206*3600000 : null;
  const publicId = randomToken(16);
  const inviteCode = randomToken(24);
  const { displayName, deviceId, roomSecret, recoverySalt, recoveryVerifier, recoverySecretIv, recoverySecretCiphertext } = req.body || {};
  if (!displayName || !deviceId || !roomSecret) return res.status(400).json({ error: 'displayName, deviceId, roomSecret required' });
  if (!recoverySalt || !recoveryVerifier || !recoverySecretIv || !recoverySecretCiphertext) return res.status(400).json({ error: 'recovery verifier required' });
  const safeDeviceId = String(deviceId).slice(0, 64);
  const safeName = String(displayName).slice(0, 48);
  let roomId;
  db.transaction(() => {
    const roomResult = q.createRoom.run(publicId);
    roomId = Number(roomResult.lastInsertRowid);
    if (mode206) q.setMode206.run(mode206,expires206,roomId);
    q.createRecovery.run(roomId, safeDeviceId, recoverySalt, recoveryVerifier, recoverySecretIv, recoverySecretCiphertext);
    q.upsertParticipant.run(roomId, safeName, safeDeviceId);
    q.createInvite.run(inviteCode, roomId, String(roomSecret));
  })();
  if (mode206==='private') localRooms206.add(publicId);
  const invite = q.findInviteByCode.get(inviteCode);
  const participant = q.findParticipant.get(roomId, safeDeviceId);
  return res.json({
    ok: true,
    publicId,
    ...(mode206 ? {mode206,expires206} : {}),
    inviteLink: `${domainMigration195?.config.to || getBaseUrl(req)}/i/${inviteCode}`,
    inviteExpiresAt: expires206 ? new Date(Math.min(expires206,Date.parse(toIsoUtc(invite.expires_at)))).toISOString() : toIsoUtc(invite.expires_at),
    participant: { id: participant.id, displayName: participant.display_name, deviceId: participant.device_id },
    roomStatus: ROOM_OPEN,
    closedAt: null
  });
});

app.post('/api/rooms/:publicId/recovery', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const { deviceId, recoverySalt, recoveryVerifier, recoverySecretIv, recoverySecretCiphertext } = req.body || {};
  const safeDeviceId = String(deviceId || '').slice(0, 64);
  if (!safeDeviceId || !recoverySalt || !recoveryVerifier || !recoverySecretIv || !recoverySecretCiphertext) {
    return res.status(400).json({ ok: false, error: 'recovery fields required' });
  }
  const participant = q.findParticipant.get(room.id, safeDeviceId);
  if (!participant) return res.status(403).json({ ok: false, error: 'forbidden' });
  q.upsertRecovery.run(room.id, safeDeviceId, recoverySalt, recoveryVerifier, recoverySecretIv, recoverySecretCiphertext);
  return res.json({ ok: true, ...roomStatePayload(room) });
});

function recoveryDenied(res, code = 'RECOVERY_INVALID') {
  const error = code === 'RECOVERY_REVOKED' ? 'recovery revoked' : 'invalid recovery code or device';
  return res.status(403).json({ ok: false, error, code });
}
app.post('/api/recover', (req, res) => {
  const { recoveryCode, deviceIds } = req.body || {};
  if (!recoveryCode) return res.status(400).json({ error: 'recoveryCode required' });
  const safeDeviceIds = Array.isArray(deviceIds) ? [...new Set(deviceIds.map((id) => String(id || '').slice(0, 64)).filter(Boolean))] : [];
  if (!safeDeviceIds.length) return recoveryDenied(res);
  const recoveries = q.listRecoveriesWithRooms.all();
  for (const recovery of recoveries) {
    const digest = crypto.createHash('sha256').update(`${String(recoveryCode)}:${recovery.recovery_salt}`).digest('base64');
    if (digest !== recovery.recovery_verifier) continue;
    if (!safeDeviceIds.includes(recovery.device_id)) return recoveryDenied(res);
    if (recovery.revoked) return recoveryDenied(res, 'RECOVERY_REVOKED');
    const room = q.findRoomByPublicId.get(recovery.public_id);
    const participant = room ? q.findParticipant.get(room.id, recovery.device_id) : null;
    if (!room || !participant) return recoveryDenied(res, 'RECOVERY_REVOKED');
    return res.json({
      publicId: recovery.public_id,
      deviceId: participant.device_id,
      recoverySalt: recovery.recovery_salt,
      recoverySecretIv: recovery.recovery_secret_iv,
      recoverySecretCiphertext: recovery.recovery_secret_ciphertext,
      ...roomStatePayload(room)
    });
  }
  return recoveryDenied(res);
});
app.post('/api/rooms/:publicId/recover', (req, res) => {
  const { recoveryCode, deviceIds } = req.body || {};
  if (!recoveryCode) return res.status(400).json({ error: 'recoveryCode required' });
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ error: 'room not found' });
  const safeDeviceIds = Array.isArray(deviceIds) ? [...new Set(deviceIds.map((id) => String(id || '').slice(0, 64)).filter(Boolean))] : [];
  if (!safeDeviceIds.length) return recoveryDenied(res);
  for (const recovery of q.listRecoveriesByRoomId.all(room.id)) {
    if (!safeDeviceIds.includes(recovery.device_id)) continue;
    const digest = crypto.createHash('sha256').update(`${String(recoveryCode)}:${recovery.recovery_salt}`).digest('base64');
    if (digest !== recovery.recovery_verifier) continue;
    if (recovery.revoked) return recoveryDenied(res, 'RECOVERY_REVOKED');
    const participant = q.findParticipant.get(room.id, recovery.device_id);
    if (!participant) return recoveryDenied(res, 'RECOVERY_REVOKED');
    return res.json({
      deviceId: recovery.device_id,
      recoverySalt: recovery.recovery_salt,
      recoverySecretIv: recovery.recovery_secret_iv,
      recoverySecretCiphertext: recovery.recovery_secret_ciphertext,
      ...roomStatePayload(room)
    });
  }
  return recoveryDenied(res);
});

app.post('/api/invites/:inviteCode/join', async (req, res) => {
  const { displayName, deviceId } = req.body || {};
  if (!displayName || !deviceId) return res.status(400).json({ error: 'displayName and deviceId required' });
  const invite = q.findInviteByCode.get(req.params.inviteCode);
  if (!invite) return res.status(404).json({ error: 'invite not found' });
  if (invite.revoked || invite.used_at || !invite.room_secret) return res.status(410).json({ error: 'invite expired or used' });
  if (new Date(`${invite.expires_at.replace(' ', 'T')}Z`).getTime() <= Date.now()) {
    cleanupExpiredSoloRooms();
    return res.status(410).json({ error: 'invite expired or used' });
  }
  const room = q.findRoomById.get(invite.room_id);
  if (!room) return res.status(404).json({ error: 'room not found' });
  if (!isRoomOpen(room)) return res.status(410).json({ error: 'room closed', code: 'ROOM_CLOSED' });
  const safeDeviceId = String(deviceId).slice(0, 64);
  const safeName = String(displayName).slice(0, 48);
  if (!safeDeviceId) return res.status(400).json({ error: 'deviceId required' });
  const inviteBlock165 = fpUserBlocks165.inviteGuard(room.id, safeDeviceId);
  if (!inviteBlock165.ok) {
    if (inviteBlock165.code === 'INVITE_BLOCKED_BY_CREATOR') {
      try {
        fpBlockedInviteEvents165.note({ roomId: room.id, joinerId: safeDeviceId, fallbackName: safeName });
      } catch (error) {
        console.error('Blocked invite system event failed', error);
      }
      return res.status(403).json({ ok: false, error: 'Вход недоступен: пользователь вас заблокировал.', code: inviteBlock165.code });
    }
    return res.status(403).json({ ok: false, error: 'Сначала разблокируйте пользователя.', code: inviteBlock165.code });
  }
  if (q.findParticipantAny.get(room.id, safeDeviceId)) return res.status(409).json({ error: 'device already belongs to room' });
  if (q.listParticipantsByRoom.all(room.id).length >= 2) return res.status(409).json({ error: 'room is full' });
  const roomSecret = invite.room_secret;
  let participantId = null;
  let eventId = null;
  const tx = db.transaction(() => {
    const latestRoom = q.findRoomById.get(room.id);
    if (!isRoomOpen(latestRoom)) return { ok: false, reason: 'closed' };
    if (latestRoom.mode206==='direct') {
      const creator=q.listParticipantsByRoom.all(room.id)[0]?.device_id;
      const listed=Array.isArray(req.body.listedRoomIds)?req.body.listedRoomIds.slice(0,1024).filter(x=>typeof x==='string'&&/^[A-Z0-9]{16}$/i.test(x)):[];
      if (!creator || q.direct206.get({a:creator,b:safeDeviceId}) ||
        (listed.length && q.listed206.get({a:creator,b:safeDeviceId,listed:JSON.stringify(listed),now:Date.now()}))) {
        return {ok:false,reason:'duplicate'};
      }
    }
    const consume = q.consumeInvite.run(safeDeviceId, invite.id);
    if (!consume.changes) return { ok: false, reason: 'used' };
    q.upsertParticipant.run(room.id, safeName, safeDeviceId);
    const participant = q.findParticipant.get(room.id, safeDeviceId);
    participantId = Number(participant.id);
    const eventKey = `system:${SYSTEM_JOINED}:${participant.id}`;
    q.createSystemEvent.run(room.id, participant.id, eventKey, SYSTEM_JOINED, safeName);
    const event = q.findSystemEvent.get(room.id, participant.id, SYSTEM_JOINED);
    eventId = event ? Number(event.id) : null;
    return { ok: true };
  });
  const result = tx();
  if (!result.ok) {
    if (result.reason === 'duplicate') return res.status(409).json({code:'DIRECT_EXISTS'});
    if (result.reason === 'closed') return res.status(410).json({ error: 'room closed', code: 'ROOM_CLOSED' });
    return res.status(410).json({ error: 'invite expired or used' });
  }

  console.log(`[ROOM] invite accepted room=${room.public_id}`);
  console.log(`[ROOM] participant joined room=${room.public_id} participant=${participantId}`);
  const participant = q.findParticipant.get(room.id, safeDeviceId);
  const participants = q.listParticipantsByRoom.all(room.id).map((item) =>
    fpUserBlocks165.participantPresenceDto(item, safeDeviceId, toIsoUtc)
  );
  const history = getMessageHistoryPage(room.id, null, HISTORY_PAGE_SIZE, participant.id);
  const systemEvents = history.messages.filter((message) => message.type === 'system');
  const responseHistory = { ...history, messages: history.messages.filter((message) => message.type !== 'system') };
  const unread = getUnreadState(room.id, participant.id);
  const viewState = normalizeViewState(q.findViewStateByRoomDevice.get(room.id, safeDeviceId));

  if (eventId) {
    const eventRow = q.findMessageById.get(eventId, room.id);
    if (eventRow) {
      const eventMessage = messageToDto(eventRow);
      broadcastRoomMessage(room, eventMessage, safeDeviceId);
      broadcastUnreadState(room);
      void sendPushForSystemEvent(room, eventMessage);
    }
  }

  return res.json({
    ok: true,
    publicId: room.public_id,
    roomSecret,
    participant: { id: participant.id, displayName: participant.display_name, deviceId: participant.device_id },
    participants,
    ...responseHistory,
    systemEvents,
    unreadCount: unread.unreadCount,
    firstUnreadMessageId: unread.firstUnreadMessageId,
    viewState,
    ...roomStatePayload(q.findRoomById.get(room.id))
  });
});

app.get('/i/:publicId', (req, res) => res.set('Cache-Control','no-store').sendFile(path.join(__dirname, 'public', 'index.html'),{cacheControl:false}));
app.get('/chat/:publicId', (req, res) => res.set('Cache-Control','no-store').sendFile(path.join(__dirname, 'public', 'index.html'),{cacheControl:false}));
app.get('/api/rooms/:publicId', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ error: 'room not found' });
  return res.json({ publicId: room.public_id, createdAt: toIsoUtc(room.created_at), ...roomStatePayload(room) });
});
app.post('/api/rooms/:publicId/join', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ error: 'room not found' });
  const { displayName, deviceId } = req.body || {};
  if (!displayName || !deviceId) return res.status(400).json({ error: 'displayName and deviceId required' });
  const safeDeviceId = String(deviceId).slice(0, 64);
  const participant = q.findParticipant.get(room.id, safeDeviceId);
  if (!participant) return res.status(403).json({ error: 'forbidden', code: 'ACCESS_REVOKED' });
  q.upsertParticipant.run(room.id, String(displayName).slice(0, 48), safeDeviceId);
  const updated = q.findParticipant.get(room.id, safeDeviceId);
  const participants = q.listParticipantsByRoom.all(room.id).map((item) =>
    fpUserBlocks165.participantPresenceDto(item, safeDeviceId, toIsoUtc)
  );
  const history = getMessageHistoryPage(room.id, null, HISTORY_PAGE_SIZE, updated.id);
  const unread = getUnreadState(room.id, updated.id);
  const viewState = normalizeViewState(q.findViewStateByRoomDevice.get(room.id, safeDeviceId));
  return res.json({
    participant: { id: updated.id, displayName: updated.display_name, deviceId: updated.device_id },
    participants,
    ...history,
    unreadCount: unread.unreadCount,
    firstUnreadMessageId: unread.firstUnreadMessageId,
    viewState,
    ...roomStatePayload(room)
  });
});

app.get('/api/rooms/:publicId/messages', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const safeDeviceId = String(req.query?.deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  const participant = q.findParticipant.get(room.id, safeDeviceId);
  if (!participant) return res.status(403).json({ ok: false, error: 'forbidden', code: 'ACCESS_REVOKED' });
  // Opt in only from the existing list/room sync. The membership and account
  // session checks above also govern this participant-owned encrypted draft.
  let draftSummary={};
  if(req.query?.draft220==='1'){
    res.set('Cache-Control','private, no-store');
    const draft=q.findDraftByRoomDevice.get(room.id,safeDeviceId);
    draftSummary={draft220:draft?{...draft,updated_at:toIsoUtc(draft.updated_at)}:null};
  }
  if (req.query?.after !== undefined) {
    const afterCursor = Number.parseInt(req.query.after, 10);
    if (!Number.isSafeInteger(afterCursor) || afterCursor < 0) return res.status(400).json({ ok: false, error: 'invalid after cursor' });
    const includeReactions = String(req.query?.reactions || '') === '1';
    const sync = getMessageSyncPage(room.id, afterCursor, req.query?.limit, participant.id, includeReactions);
    const unread = getUnreadState(room.id, participant.id);
    return res.json({ ok: true, ...sync, unreadCount: unread.unreadCount, firstUnreadMessageId: unread.firstUnreadMessageId, ...draftSummary, ...roomStatePayload(room) });
  }
  const beforeCursor = normalizeHistoryCursor(req.query?.before);
  const includeReactions = String(req.query?.reactions || '') === '1';
  const history = getMessageHistoryPage(room.id, beforeCursor, req.query?.limit, participant.id, includeReactions);
  const unread = getUnreadState(room.id, participant.id);
  return res.json({ ok: true, ...history, unreadCount: unread.unreadCount, firstUnreadMessageId: unread.firstUnreadMessageId, ...draftSummary, ...roomStatePayload(room) });
});

// Background delivery acknowledgements must not steal the active chat's
// WebSocket when a restored conversation has another participant identity.
// Same membership/session checks as history; idempotent existing delivery writer.
app.post('/api/rooms/:publicId/received', (req,res)=>{
  const room=q.findRoomByPublicId.get(req.params.publicId);
  if(!room)return res.status(404).json({ok:false,error:'room not found'});
  const {deviceId,messageIds}=req.body||{};
  if(typeof deviceId!=='string'||!Array.isArray(messageIds)||messageIds.length>500)
    return res.status(400).json({ok:false,error:'invalid receipt'});
  const participant=q.findParticipant.get(room.id,deviceId);
  if(!participant)return res.status(403).json({ok:false,code:'ACCESS_REVOKED'});
  const ids=[...new Set(messageIds.map(Number).filter(id=>Number.isSafeInteger(id)&&id>0))];
  for(const id of ids)markMessageReceived(room,participant.id,id);
  return res.json({ok:true});
});

app.get('/api/rooms/:publicId/view-state', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const safeDeviceId = String(req.query?.deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  if (!q.findParticipant.get(room.id, safeDeviceId)) return res.status(403).json({ ok: false, error: 'forbidden' });
  return res.json({ ok: true, viewState: normalizeViewState(q.findViewStateByRoomDevice.get(room.id, safeDeviceId)), ...roomStatePayload(room) });
});
app.put('/api/rooms/:publicId/view-state', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const safeDeviceId = String(req.body?.deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  if (!q.findParticipant.get(room.id, safeDeviceId)) return res.status(403).json({ ok: false, error: 'forbidden' });
  let anchorMessageId = Number(req.body?.anchorMessageId ?? req.body?.anchor_message_id);
  if (!Number.isInteger(anchorMessageId) || anchorMessageId <= 0 || !q.findMessageInRoom.get(anchorMessageId, room.id)) anchorMessageId = null;
  const anchorOffsetPx = Math.max(-100000, Math.min(100000, Number.parseInt(req.body?.anchorOffsetPx ?? req.body?.anchor_offset_px ?? 0, 10) || 0));
  const atBottom = req.body?.atBottom === true || req.body?.at_bottom === 1 ? 1 : 0;
  const positionVersion=Number(req.body?.positionVersion??0),positionWriter=String(req.body?.positionWriter||'');
  if(!Number.isSafeInteger(positionVersion)||positionVersion<0||positionWriter.length>64||(positionVersion>0&&!/^[a-zA-Z0-9-]{1,64}$/.test(positionWriter)))return res.status(400).json({ok:false,error:'invalid position revision'});
  if(positionVersion>0&&!atBottom&&!anchorMessageId){
    const wanted=Number(req.body?.anchorMessageId);
    if(!Number.isSafeInteger(wanted)||wanted<=0)return res.status(400).json({ok:false,error:'invalid position anchor'});
    const next=q.listMessagesAfter.all(room.id,wanted,1)[0];const prev=next?null:q.listMessagesBefore.all(room.id,wanted,1)[0];
    anchorMessageId=Number(next?.id||prev?.id)||null;
    if(!anchorMessageId)return res.status(409).json({ok:false,error:'position anchor unavailable'});
  }
  const result=q.upsertViewState.run(room.id,safeDeviceId,atBottom?null:anchorMessageId,anchorOffsetPx,atBottom,positionVersion,positionWriter);
  return res.json({ok:true,applied:Boolean(result.changes),viewState:normalizeViewState(q.findViewStateByRoomDevice.get(room.id,safeDeviceId)),...roomStatePayload(room)});
});

app.get('/api/rooms/:publicId/draft', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const safeDeviceId = String(req.query?.deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  if (!q.findParticipant.get(room.id, safeDeviceId)) return res.status(403).json({ ok: false, error: 'forbidden' });
  const draft = q.findDraftByRoomDevice.get(room.id, safeDeviceId);
  return res.json({ ok: true, draft: draft ? { ...draft, updated_at: toIsoUtc(draft.updated_at) } : null, ...roomStatePayload(room) });
});
app.put('/api/rooms/:publicId/draft', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const safeDeviceId = String(req.body?.deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  if (!q.findParticipant.get(room.id, safeDeviceId)) return res.status(403).json({ ok: false, error: 'forbidden' });
  if (!isRoomOpen(room)) return res.status(409).json({ ok: false, error: 'room closed', code: 'ROOM_CLOSED' });
  const ciphertext = req.body?.ciphertext || null;
  const iv = req.body?.iv || null;
  const rawReplyId = req.body?.replyToMessageId ?? req.body?.reply_to_message_id;
  let replyToMessageId = Number(rawReplyId);
  if (!Number.isInteger(replyToMessageId) || replyToMessageId <= 0 || !q.findMessageInRoom.get(replyToMessageId, room.id)) replyToMessageId = null;
  if (ciphertext && !iv) return res.status(400).json({ ok: false, error: 'iv required when ciphertext exists' });
  if (!ciphertext && !replyToMessageId) {
    q.deleteDraftByRoomDevice.run(room.id, safeDeviceId);
    return res.json({ ok: true, deleted: true });
  }
  q.upsertDraft.run(room.id, safeDeviceId, ciphertext, iv, replyToMessageId);
  return res.json({ ok: true });
});
app.delete('/api/rooms/:publicId/draft', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const safeDeviceId = String(req.body?.deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  if (!q.findParticipant.get(room.id, safeDeviceId)) return res.status(403).json({ ok: false, error: 'forbidden' });
  q.deleteDraftByRoomDevice.run(room.id, safeDeviceId);
  return res.json({ ok: true });
});

// Account devices share a participant ID. Only the browser listing a local
// room receives its live events. This filter does not grant membership.
function receivesRoom206(ws,roomId) {
  if(ws.catalog206&&!ws.catalog206.has(roomId))return false;
  return !localRooms206.has(roomId) || ws.local206?.has(roomId);
}
function sendWsJson(ws, payload) {
  if (payload?.roomId && !receivesRoom206(ws,payload.roomId)) return false;
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try { ws.send(JSON.stringify(payload)); return true; } catch { return false; }
}
function sendToRoomParticipants(roomPublicId, payload, exceptDeviceId = null) {
  const room = q.findRoomByPublicId.get(roomPublicId);
  if (!room) return;
  for (const participant of q.listParticipantsByRoom.all(room.id)) {
    if (exceptDeviceId && participant.device_id === exceptDeviceId) continue;
    const sockets = socketsByDevice.get(participant.device_id);
    if (!sockets) continue;
    for (const client of sockets) sendWsJson(client, payload);
  }
}
function sendUnreadStateToDevice(roomPublicId, deviceId) {
  const room = q.findRoomByPublicId.get(roomPublicId);
  if (!room || !deviceId) return false;
  const participant = q.findParticipant.get(room.id, deviceId);
  const sockets = socketsByDevice.get(deviceId);
  if (!participant || !sockets) return false;
  const unread = getUnreadState(room.id, participant.id);
  const payload = { type: 'chat:unread', roomId: room.public_id, unreadCount: unread.unreadCount, firstUnreadMessageId: unread.firstUnreadMessageId, ...roomStatePayload(room) };
  let sent = false;
  for (const client of sockets) sent = sendWsJson(client, payload) || sent;
  return sent;
}
function broadcastUnreadState(room) {
  if (!room) return;
  for (const participant of q.listParticipantsByRoom.all(room.id)) sendUnreadStateToDevice(room.public_id, participant.device_id);
}
function broadcastRoomState(room) {
  if (!room) return;
  sendToRoomParticipants(room.public_id, { type: 'room:state', roomId: room.public_id, status: String(room.status || ROOM_OPEN).toLowerCase(), closedAt: toIsoUtc(room.closed_at) });
}
function broadcastPresenceUpdate(roomPublicId, payload) {
  const force = payload?.forcePrivacy === true;
  const room = q.findRoomByPublicId.get(roomPublicId);
  if (!room || !payload?.deviceId) return;
  const subject = q.findParticipant.get(room.id, payload.deviceId);
  if (!subject) return;

  // PRIVATE does not emit raw online/offline transitions. A privacy-setting change
  // uses force=true so the peer receives the new projected state immediately.
  if (!force && fpPresencePrivacy187.settingsFor(subject.device_id).showOnlineStatus === false) return;

  for (const participant of q.listParticipantsByRoom.all(room.id)) {
    if (!fpUserBlocks165.canViewerSeePresence(participant.device_id, payload.deviceId)) continue;
    const sockets = socketsByDevice.get(participant.device_id);
    if (!sockets) continue;
    const projected = fpUserBlocks165.participantPresenceDto(subject, participant.device_id, toIsoUtc);
    const event = { type: 'presence:update', roomId: roomPublicId, ...projected };
    for (const client of sockets) sendWsJson(client, event);
  }
}

function broadcastPresenceForSubject(deviceId) {
  const id = String(deviceId || '').trim();
  if (!id) return;
  for (const participant of q.listParticipantRoomsByDevice.all(id)) {
    const subject = q.findParticipant.get(participant.room_id, id);
    if (!subject) continue;
    broadcastPresenceUpdate(participant.room_public_id, {
      deviceId: subject.device_id,
      displayName: subject.display_name,
      online: Boolean(subject.online),
      lastSeenAt: toIsoUtc(subject.last_seen_at),
      forcePrivacy: true
    });
  }
}
function hasVisibleRoomSocketForDevice(deviceId, roomPublicId, binding=null) {
  const sockets = socketsByDevice.get(deviceId);
  if (!sockets) return false;
  for (const client of sockets) {
    if (client.readyState === WebSocket.OPEN && client.visible === true && client.activeRoomId === roomPublicId && (!binding||(binding.kind==='account'?client.session200===binding.credential:client.groupGuestVerified230))) return true;
  }
  return false;
}
function hasVisibleSocketForDevice(deviceId) {
  const sockets = socketsByDevice.get(deviceId);
  if (!sockets) return false;
  for (const client of sockets) if (client.readyState === WebSocket.OPEN && client.visible === true) return true;
  return false;
}

function countOnlineRoomParticipants188(roomId) {
  const id = Number(roomId);
  if (!Number.isSafeInteger(id) || id <= 0) return 0;
  let count = 0;
  for (const participant of q.listParticipantsByRoom.all(id)) {
    // One device = one participant. Multiple tabs/sockets never increase the count.
    if (hasVisibleSocketForDevice(participant.device_id)) count += 1;
  }
  return count;
}
function syncDevicePresence(deviceId) {
  if (!deviceId) return;
  const visible=[...(socketsByDevice.get(deviceId)||[])].filter(ws=>ws.visible&&ws.readyState===WebSocket.OPEN);
  const participantRooms = q.listParticipantRoomsByDevice.all(deviceId);
  for (const participant of participantRooms) {
    const online=visible.some(ws=>receivesRoom206(ws,participant.room_public_id));
    if (Boolean(participant.online) === online) continue;
    if (online) q.setParticipantOnline.run(participant.room_id, deviceId);
    else q.setParticipantOffline.run(participant.room_id, deviceId);
    const updated = q.findParticipant.get(participant.room_id, deviceId);
    broadcastPresenceUpdate(participant.room_public_id, {
      deviceId: participant.device_id,
      displayName: participant.display_name,
      online,
      lastSeenAt: toIsoUtc(updated?.last_seen_at)
    });
  }
}
function unregisterWsFromAllDevices(ws) {
  if (!ws?.deviceIds || !(ws.deviceIds instanceof Set)) return;
  for (const boundDeviceId of ws.deviceIds) {
    const bucket = socketsByDevice.get(boundDeviceId);
    if (!bucket) continue;
    bucket.delete(ws);
    if (bucket.size === 0) socketsByDevice.delete(boundDeviceId);
  }
}

function persistEncryptedMedia179({
  room,
  req,
  publicId,
  encryptedFile,
  encryptedThumb,
  mimeType,
  mediaKind,
  sizeBytes
}) {
  const serverFilename = `media_${publicId}.bin`;
  const thumbFilename = encryptedThumb ? `thumb_${publicId}.bin` : null;
  fs.writeFileSync(path.join(UPLOAD_DIR, serverFilename), encryptedFile.buffer);
  if (encryptedThumb) fs.writeFileSync(path.join(UPLOAD_DIR, thumbFilename), encryptedThumb.buffer);
  q.createMedia.run(
    publicId,
    room.id,
    Number(req.body?.fileOrder || 0),
    serverFilename,
    thumbFilename,
    req.body?.originalNameCiphertext || null,
    req.body?.originalNameIv || null,
    mimeType,
    mediaKind,
    sizeBytes,
    Number(req.body?.encryptedSizeBytes || encryptedFile.size),
    Number(req.body?.thumbSizeBytes || 0) || null,
    Number(req.body?.thumbEncryptedSizeBytes || 0) || null,
    Number(req.body?.width || 0) || null,
    Number(req.body?.height || 0) || null,
    Number(req.body?.durationSeconds || 0) || null
  );
  db.prepare('UPDATE media SET upload_device_id=? WHERE public_id=?').run(String(req.body?.deviceId||'').slice(0,64),publicId);
  return q.findMediaByPublicId.get(publicId);
}

function cleanupPendingMediaFiles179(media) {
  safeUnlink(media?.server_filename);
  safeUnlink(media?.thumbnail_filename);
}

const fpEncryptedImageUpload179 = createEncryptedUpload179({
  mediaKind: 'image',
  persist: persistEncryptedMedia179,
  cleanup: cleanupPendingMediaFiles179
});
app.post('/api/rooms/:publicId/media/upload', upload.fields([{ name: 'encryptedFile', maxCount: 1 }, { name: 'encryptedThumbnail', maxCount: 1 }]), accounts200.guard, (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const deviceId = String(req.body?.deviceId || '').slice(0, 64);
  if (!q.findParticipant.get(room.id, deviceId)) return res.status(403).json({ ok: false, error: 'forbidden' });
  if (!isRoomOpen(room)) return res.status(409).json({ ok: false, error: 'room closed', code: 'ROOM_CLOSED' });
  const blockGuard165 = fpUserBlocks165.roomSendGuard(room.id, deviceId);
  if (!blockGuard165.ok) return res.status(403).json({ ok: false, error: 'blocked', code: blockGuard165.code });
  const mimeType = String(req.body?.mimeType || '');
  const mediaKind = String(req.body?.mediaKind || '');
  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime']);
  if (mediaKind==='file'?mimeType!=='application/octet-stream':!allowed.has(mimeType)) return res.status(400).json({ ok: false, error: 'mime not allowed' });
  if (!['image', 'video','file'].includes(mediaKind)) return res.status(400).json({ ok: false, error: 'mediaKind invalid' });
  const sizeBytes = Number(req.body?.sizeBytes || 0);
  if (mediaKind === 'image' && sizeBytes > mediaPolicy230.limits.image) return res.status(400).json({ ok: false, error: 'image too large' });
  if (mediaKind === 'video' && sizeBytes > mediaPolicy230.limits.video) return res.status(400).json({ ok: false, error: 'video too large' });
  const encryptedFile = req.files?.encryptedFile?.[0];
  if (!encryptedFile) return res.status(400).json({ ok: false, error: 'encryptedFile required' });
  const encryptedThumb = req.files?.encryptedThumbnail?.[0] || null;
  // Documents use the existing encrypted pending-media owner. No thumbnail or
  // executable content-type is served, and the actual ciphertext length must
  // match the claimed plaintext length (12-byte IV + 16-byte GCM tag).
  if(mediaKind==='file'){
    const name=String(req.body?.originalNameCiphertext||''),iv=String(req.body?.originalNameIv||'');
    const order=Number(req.body?.fileOrder||0);
    const validB64=x=>/^[A-Za-z0-9+/]+={0,2}$/.test(x)&&x.length%4===0;
    if(!Number.isSafeInteger(sizeBytes)||sizeBytes<0||sizeBytes>mediaPolicy230.limits.file||
      encryptedFile.size!==sizeBytes+28||Number(req.body?.encryptedSizeBytes)!==encryptedFile.size||
      encryptedThumb||!Number.isSafeInteger(order)||order<0||order>=10||
      !validB64(name)||name.length>4096||Buffer.from(name,'base64').length<17||
      !validB64(iv)||iv.length!==16||Buffer.from(iv,'base64').length!==12)
      return res.status(400).json({ok:false,error:'invalid encrypted file'});
  }
  const uploadId = String(req.body?.uploadId || '');
  if (uploadId && !/^[a-f0-9]{32}$/.test(uploadId)) return res.status(400).json({ ok: false, error: 'invalid uploadId' });
  const publicId = uploadId || randomToken(24);
  const previousUpload = q.findMediaByPublicId.get(publicId);
  if (previousUpload) {
    if (previousUpload.room_id !== room.id || previousUpload.status !== 'pending' || (previousUpload.upload_device_id && previousUpload.upload_device_id !== deviceId) || (mediaKind==='file'||previousUpload.media_kind==='file')&&(previousUpload.media_kind!==mediaKind||previousUpload.size_bytes!==sizeBytes)) return res.status(409).json({ ok: false, error: 'uploadId already used' });
    return res.json({ ok: true, media: mediaToDto(previousUpload, req) });
  }
  if (req.aborted || res.destroyed) return;
  const persistenceInput = {
    room,
    req,
    publicId,
    encryptedFile,
    encryptedThumb,
    mimeType,
    mediaKind,
    sizeBytes
  };
  const media = fpEncryptedImageUpload179.handles(persistenceInput)
    ? fpEncryptedImageUpload179.save(persistenceInput)
    : persistEncryptedMedia179(persistenceInput);
  // Once the pending media row is committed, keep it independent of response delivery.
  // A client that loses the response retries the same uploadId and recovers this row.
  // Explicit cancel/delete and the existing 24h stale-pending cleanup own orphan cleanup.
  return res.json({ ok: true, media: mediaToDto(media, req) });
});
app.get('/api/media/:publicId/blob', (req, res) => {
  const media = q.findMediaByPublicId.get(req.params.publicId);
  if (!media) return res.status(404).end();
  const deviceId = String(req.query.deviceId || '').slice(0, 64);
  if (!q.findParticipant.get(media.room_id, deviceId)) return res.status(403).end();
  if (media.status === 'scheduled' && media.upload_device_id !== deviceId) return res.status(403).end();
  if (media.status === 'pending' && media.upload_device_id && media.upload_device_id !== deviceId) return res.status(403).end();
  const filePath = path.join(UPLOAD_DIR, media.server_filename);
  if (!fs.existsSync(filePath)) return res.status(404).end();
  res.setHeader('Content-Type', 'application/octet-stream');
  res.sendFile(filePath);
});
app.get('/api/media/:publicId/thumb', (req, res) => {
  const media = q.findMediaByPublicId.get(req.params.publicId);
  if (!media || !media.thumbnail_filename) return res.status(404).end();
  const deviceId = String(req.query.deviceId || '').slice(0, 64);
  if (!q.findParticipant.get(media.room_id, deviceId)) return res.status(403).end();
  if (media.status === 'scheduled' && media.upload_device_id !== deviceId) return res.status(403).end();
  if (media.status === 'pending' && media.upload_device_id && media.upload_device_id !== deviceId) return res.status(403).end();
  const filePath = path.join(UPLOAD_DIR, media.thumbnail_filename);
  if (!fs.existsSync(filePath)) return res.status(404).end();
  res.setHeader('Content-Type', 'application/octet-stream');
  res.sendFile(filePath);
});
app.delete('/api/rooms/:publicId/media/pending', (req, res) => {
  const room = q.findRoomByPublicId.get(req.params.publicId);
  if (!room) return res.status(404).json({ ok: false, error: 'room not found' });
  const deviceId = String(req.body?.deviceId || '').slice(0, 64);
  if (!q.findParticipant.get(room.id, deviceId)) return res.status(403).json({ ok: false, error: 'forbidden' });
  const mediaIds = Array.isArray(req.body?.mediaIds) ? req.body.mediaIds.map(Number).filter(Boolean) : [];
  for (const uploadId of (Array.isArray(req.body?.uploadIds) ? req.body.uploadIds.slice(0, 10) : [])) {
    if (!/^[a-f0-9]{32}$/.test(String(uploadId))) continue;
    const pending = q.findMediaByPublicId.get(uploadId);
    if (pending?.room_id === room.id && pending.status === 'pending') mediaIds.push(pending.id);
  }
  const rows = q.listPendingMediaByIds.all(room.id, JSON.stringify(mediaIds)).filter(media=>media.status==='pending'&&(!media.upload_device_id||media.upload_device_id===deviceId));
  for (const media of rows) {
    const cleanupInput = { mediaKind: media.media_kind, media };
    if (fpEncryptedImageUpload179.handles(cleanupInput)) fpEncryptedImageUpload179.cleanup(cleanupInput);
    else cleanupPendingMediaFiles179(media);
  }
  q.deletePendingMediaByIds.run(room.id, JSON.stringify(rows.map(media=>media.id)));
  res.json({ ok: true, deleted: rows.length });
});

app.delete('/api/rooms/:publicId', async (req, res) => {
  const publicId = String(req.params.publicId || '');
  const safeDeviceId = String(req.body?.deviceId || '').slice(0, 64);
  if (!safeDeviceId) return res.status(400).json({ ok: false, error: 'deviceId required' });
  const room = q.findRoomByPublicId.get(publicId);
  if (!room) return res.json({ ok: true, alreadyDeleted: true, roomDeleted: true });
  const participantAny = q.findParticipantAny.get(room.id, safeDeviceId);
  if (!participantAny) return res.status(403).json({ ok: false, error: 'forbidden' });
  if (participantAny.access_revoked) {
    return res.json({ ok: true, alreadyDeleted: true, roomDeleted: false, ...roomStatePayload(room) });
  }

  let result;
  const tx = db.transaction(() => {
    const currentRoom = q.findRoomById.get(room.id);
    const currentParticipant = q.findParticipantAny.get(room.id, safeDeviceId);
    if (!currentRoom || !currentParticipant) return { ok: true, alreadyDeleted: true, roomDeleted: true, files: [] };
    if (currentParticipant.access_revoked) return { ok: true, alreadyDeleted: true, roomDeleted: false, files: [] };

    q.revokeParticipant.run(room.id, safeDeviceId);
    q.revokeRecovery.run(room.id, safeDeviceId);
    q.deletePushByDeviceRoom.run(safeDeviceId, room.id);
    q.deleteDraftByRoomDevice.run(room.id, safeDeviceId);
    q.closeRoom.run(room.id);
    q.revokeInvitesByRoomId.run(room.id);

    const eventKey = `system:${SYSTEM_LEFT}:${currentParticipant.id}`;
    q.createSystemEvent.run(room.id, currentParticipant.id, eventKey, SYSTEM_LEFT, currentParticipant.display_name);
    const event = q.findSystemEvent.get(room.id, currentParticipant.id, SYSTEM_LEFT);
    const activeCount = Number(q.countActiveParticipants.get(room.id)?.count || 0);
    if (activeCount === 0) {
      const files = removeRoomRows(room.id);
      return { ok: true, roomDeleted: true, files, event: null, room: null, participant: currentParticipant };
    }
    return {
      ok: true,
      roomDeleted: false,
      files: [],
      event: event ? messageToDto(event) : null,
      room: q.findRoomById.get(room.id),
      participant: currentParticipant
    };
  });

  try {
    result = tx();
  } catch (error) {
    console.error(`[ROOM] permanent delete failed room=${publicId}: ${error?.message || 'error'}`);
    return res.status(500).json({ ok: false, error: 'delete failed' });
  }

  for (const item of result.files || []) {
    safeUnlink(item.server_filename);
    safeUnlink(item.thumbnail_filename);
  }
  console.log(`[ROOM] participant permanently left room=${publicId}`);
  console.log(`[ROOM] participant recovery revoked room=${publicId}`);
  console.log(`[PUSH] room subscriptions removed room=${publicId}`);

  if (result.roomDeleted) {
    console.log(`[ROOM] room permanently deleted room=${publicId}`);
    return res.json({ ok: true, roomDeleted: true });
  }

  console.log(`[ROOM] room closed room=${publicId}`);
  if (result.event && result.room) {
    broadcastRoomMessage(result.room, result.event, safeDeviceId);
    broadcastUnreadState(result.room);
    broadcastRoomState(result.room);
    void sendPushForSystemEvent(result.room, result.event);
  }
  return res.json({ ok: true, roomDeleted: false, ...roomStatePayload(result.room) });
});

function sendTextMessageAck(ws, room, message) {
  sendWsJson(ws, {
    type: 'message:ack',
    accepted: true,
    roomId: room.public_id,
    clientMessageId: message.client_message_id,
    messageId: message.id,
    status: message.status,
    deliveredAt: message.delivered_at,
    readAt: null,
    message
  });
}
function sendMessageRejected(ws, room, clientMessageId, error, code = null) {
  sendWsJson(ws, { type: 'message:ack', accepted: false, roomId: room?.public_id || null, clientMessageId: clientMessageId || null, error, code });
}
function broadcastDeliveredStatus(room, message) {
  sendToRoomParticipants(room.public_id, {
    type: 'message:status',
    roomId: room.public_id,
    messageId: Number(message.id),
    clientMessageId: message.client_message_id || null,
    status: 'delivered',
    deliveredAt: toIsoUtc(message.delivered_at) || new Date().toISOString()
  });
}
function broadcastRoomMessage(room, message, sourceDeviceId) {
  const event = { type: 'message:new', roomId: room.public_id, message };
  const eventJson = JSON.stringify(event);
  let deliveredToRecipient = false;
  for (const participant of q.listParticipantsByRoom.all(room.id)) {
    const sockets = socketsByDevice.get(participant.device_id);
    if (!sockets) continue;
    for (const client of sockets) {
      if (client.readyState !== WebSocket.OPEN || !receivesRoom206(client,room.public_id)) continue;
      try {
        client.send(eventJson);
        if (participant.device_id !== sourceDeviceId) deliveredToRecipient = true;
      } catch {}
    }
  }
  return deliveredToRecipient;
}
function markMessageReceived(room, recipientParticipantId, messageId) {
  const target = q.findMessageForRead.get(messageId, room.id);
  if (!target || target.sender_id === recipientParticipantId) return;
  const info = q.markDelivered.run(messageId);
  if (!info.changes) return;
  const updated = q.findMessageById.get(messageId, room.id);
  broadcastDeliveredStatus(room, updated || target);
}
function broadcastTextMessage(room, message, sourceDeviceId) { return broadcastRoomMessage(room, message, sourceDeviceId); }

// Build 212: already uploaded media enters the same acknowledged message
// transport as text. Legacy message:new remains compatible with older clients.
function handleReadyMedia212(ws,payload,room,sender,clientMessageId,ciphertext,iv,replyToMessageId,forward=null){
  const reject=(error,code)=>sendMessageRejected(ws,room,clientMessageId,error,code);
  const ids=Array.isArray(payload.mediaIds)?payload.mediaIds:[];
  if(!ids.length||ids.length>10||new Set(ids).size!==ids.length||ids.some(id=>!Number.isSafeInteger(id)||id<=0))
    return reject('invalid media ids','MEDIA_UNAVAILABLE');
  let row=q.findMessageByClientId.get(room.id,sender.id,clientMessageId),created=false;
  if(!row){
    try{
      const commit=db.transaction(()=>{
        if(!isRoomOpen(q.findRoomById.get(room.id))||!q.findParticipant.get(room.id,ws.deviceId))return null;
        const items=q.listPendingMediaByIds.all(room.id,JSON.stringify(ids));
        if(items.length!==ids.length||items.some(m=>m.status!=='pending'||m.message_id!==null||m.scheduled_id!==null||m.upload_device_id!==ws.deviceId))return null;
        const origin=forwardPrivacy215.validate(db,q,payload,'media',forward,room,ws.deviceId,ws.groupSource230,items.map(x=>x.media_kind),forward?ws.forwardActor231?.(payload):null);
        const result=q.createMessage.run(room.id,sender.id,ciphertext,iv,'media',clientMessageId,replyToMessageId);
        forward214.write(db,result.lastInsertRowid,forward);forwardPrivacy215.store(db).remember(result.lastInsertRowid,origin);
        for(const item of items)if(q.attachMediaToMessage.run(result.lastInsertRowid,item.id,room.id).changes!==1)throw Error('media attach failed');
        return q.findMessageById.get(Number(result.lastInsertRowid),room.id);
      });
      row=commit();created=!!row;
    }catch(e){if(e.status)return reject(e.code,e.code);row=q.findMessageByClientId.get(room.id,sender.id,clientMessageId);}
  }
  if(!row)return reject('media unavailable','MEDIA_UNAVAILABLE');
  const items=q.listMediaByMessageId.all(row.id);
  if(row.type!=='media'||row.ciphertext!==ciphertext||row.iv!==iv||!forward214.matches(row,forward)||items.length!==ids.length||items.some(m=>!ids.includes(m.id)))
    return reject('client message id already used','MESSAGE_ID_CONFLICT');
  const message={...messageToDto(row),media:items.map(m=>({...m,thumbnail_url:m.media_kind==='file'?null:`${domainMigration195?'':PUBLIC_BASE_URL||''}/api/media/${m.public_id}/thumb`}))};
  sendTextMessageAck(ws,room,message);
  if(!created)return;
  broadcastRoomMessage(room,message,ws.deviceId);broadcastUnreadState(room);
  const preview=typeof payload.notificationPreview==='string'?payload.notificationPreview:'';
  void sendPushForMessage({roomId:room.id,messageId:message.id,roomPublicId:room.public_id,senderDeviceId:ws.deviceId,senderName:sender.display_name,preview}).catch(()=>{});
}

async function handleTextMessage(ws, payload) {
  const room = q.findRoomByPublicId.get(String(payload.roomId || ''));
  if (!room) {if(payload.messageType==='media')sendMessageRejected(ws,{public_id:String(payload.roomId||'')},String(payload.clientMessageId||''),'room not found','ROOM_NOT_FOUND');return;}
  const clientMessageId = String(payload.clientMessageId || '').trim();
  const sender = q.findParticipant.get(room.id, ws.deviceId);
  if (!sender) return sendMessageRejected(ws, room, clientMessageId, 'forbidden', 'ACCESS_REVOKED');
  if (!isRoomOpen(room)) return sendMessageRejected(ws, room, clientMessageId, 'room closed', 'ROOM_CLOSED');
  const blockGuard165 = fpUserBlocks165.roomSendGuard(room.id, ws.deviceId);
  if (!blockGuard165.ok) return sendMessageRejected(ws, room, clientMessageId, 'blocked', blockGuard165.code);
  if (!clientMessageId || clientMessageId.length > 128) return sendMessageRejected(ws, room, clientMessageId, 'invalid client message id');
  const ciphertext = String(payload.ciphertext || '');
  const iv = String(payload.iv || '');
  if (!ciphertext || !iv) return sendMessageRejected(ws, room, clientMessageId, 'ciphertext and iv required');
  let forward;
  try{forward=forward214.envelope(payload.forward);}catch(e){return sendMessageRejected(ws,room,clientMessageId,e.message,e.code);}
  if(forward&&!ws.forwardHttp215)return sendMessageRejected(ws,room,clientMessageId,'FORWARD_SOURCE_REQUIRED','FORWARD_SOURCE_REQUIRED');
  const rawReplyId = payload.replyToMessageId ?? payload.reply_to_message_id;
  let replyToMessageId = Number(rawReplyId);
  if (!Number.isInteger(replyToMessageId) || replyToMessageId <= 0 || !q.findMessageInRoom.get(replyToMessageId, room.id)) replyToMessageId = null;

  if(payload.messageType==='media')return handleReadyMedia212(ws,payload,room,sender,clientMessageId,ciphertext,iv,replyToMessageId,forward);

  let row = q.findMessageByClientId.get(room.id, sender.id, clientMessageId), created=false;
  if (!row) {
    try {
      row = db.transaction(()=>{
        const origin=forwardPrivacy215.validate(db,q,payload,'text',forward,room,ws.deviceId,ws.groupSource230,undefined,forward?ws.forwardActor231?.(payload):null);
        const result=q.createMessage.run(room.id,sender.id,ciphertext,iv,'text',clientMessageId,replyToMessageId);
        forward214.write(db,result.lastInsertRowid,forward);forwardPrivacy215.store(db).remember(result.lastInsertRowid,origin);
        return q.findMessageById.get(Number(result.lastInsertRowid),room.id);
      })();
      created=!!row;
    } catch(e) {
      if(e.status)return sendMessageRejected(ws,room,clientMessageId,e.code,e.code);
      row = q.findMessageByClientId.get(room.id, sender.id, clientMessageId);
    }
  }
  if (!row) return sendMessageRejected(ws, room, clientMessageId, 'message was not saved');
  if((forward||row.forward_ciphertext214||payload.ready214)&&(!forward214.matches(row,forward)||row.type!=='text'||row.ciphertext!==ciphertext||row.iv!==iv))return sendMessageRejected(ws,room,clientMessageId,'client message id already used','MESSAGE_ID_CONFLICT');
  const message = messageToDto(row);
  sendTextMessageAck(ws, room, message);
  if(payload.ready214&&!created)return;
  if (message.status === 'sent') broadcastTextMessage(room, message, ws.deviceId);
  broadcastUnreadState(room);
  const preview = typeof payload.notificationPreview === 'string' ? payload.notificationPreview : '';
  await sendPushForMessage({ roomId: room.id, messageId: message.id, roomPublicId: room.public_id, senderDeviceId: ws.deviceId, senderName: sender.display_name, preview });
}

const server = http.createServer(app);
const wss = new WebSocket.Server({ server, maxPayload: WS_MAX_PAYLOAD });
const heartbeatTimer = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) {
      client.terminate();
      continue;
    }
    client.isAlive = false;
    try { client.ping(); } catch { client.terminate(); }
  }
}, WS_HEARTBEAT_INTERVAL_MS);
heartbeatTimer.unref?.();
wss.on('close', () => clearInterval(heartbeatTimer));

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, `http://${APP_HOST}:${APP_PORT}`);
  const deviceId = String(url.searchParams.get('device') || '').trim().slice(0, 64);
  if (!deviceId) {
    ws.close(1008, 'device required');
    return;
  }
  if (!accounts200.socket(req,deviceId,ws)) { ws.close(1008,'session required');return; }
  ws.deviceId = deviceId;
  ws.deviceIds = new Set([deviceId]);
  ws.visible = false;
  ws.activeRoomId = null;
  ws.subscribedRooms = new Set();
  ws.local206 = new Set();
  // Wait for this device's room list before sending any per-room events.
  // Older clients keep their existing subscription protocol.
  if(url.searchParams.get('catalog206')==='1')ws.catalog206=new Set();
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});

  const participantRooms = q.listParticipantRoomsByDevice.all(ws.deviceId);
  for (const participant of participantRooms) ws.subscribedRooms.add(participant.room_public_id);
  getDeviceSockets(deviceId).add(ws);
  if(!ws.catalog206)for (const participant of participantRooms) {
    sendUnreadStateToDevice(participant.room_public_id, ws.deviceId);
    if (participant.room_status === ROOM_CLOSED) {
      sendWsJson(ws, { type: 'room:state', roomId: participant.room_public_id, status: ROOM_CLOSED, closedAt: toIsoUtc(participant.closed_at) });
    }
  }
  syncDevicePresence(ws.deviceId);

  ws.on('message', async (raw) => {
    if(ws.expires200 && ws.expires200<=Date.now()){ws.terminate();return;}
    let payload;
    try { payload = JSON.parse(raw.toString()); } catch { return; }
    if (!payload || typeof payload !== 'object') return;

    if (payload.type === 'client:state') {
      const previous=ws.catalog206||ws.local206;
      if(Array.isArray(payload.local206))ws.local206=new Set(payload.local206.filter(id=>localRooms206.has(id)));
      if(ws.catalog206&&Array.isArray(payload.catalog206)){
        ws.catalog206=new Set(payload.catalog206.filter(id=>typeof id==='string'&&/^[A-Z0-9]{16}$/i.test(id)));
      }
      for(const id of ws.catalog206||ws.local206){
        if(previous.has(id)||!receivesRoom206(ws,id))continue;
        const room=q.findRoomByPublicId.get(id);
        if(!room||!q.findParticipant.get(room.id,ws.deviceId))continue;
        sendUnreadStateToDevice(id,ws.deviceId);
        if(room.status===ROOM_CLOSED)sendWsJson(ws,{type:'room:state',roomId:id,status:ROOM_CLOSED,closedAt:toIsoUtc(room.closed_at)});
      }
      ws.activeRoomId = typeof payload.activeRoomId === 'string' ? payload.activeRoomId.slice(0, 64) : null;
      ws.activeGroup230 = typeof payload.group230==='string'&&/^[0-9a-f-]{36}$/i.test(payload.group230)?payload.group230:null;
      ws.visible = payload.visible === true;
      syncDevicePresence(ws.deviceId);
      return;
    }
    if (payload.type === 'message:send') {
      await handleTextMessage(ws, payload);
      return;
    }
    if (payload.type === 'message:new') {
      const room = q.findRoomByPublicId.get(String(payload.roomId || ''));
      if (!room) return;
      const sender = q.findParticipant.get(room.id, ws.deviceId);
      if (!sender) return;
      if (!isRoomOpen(room)) {
        sendMessageRejected(ws, room, null, 'room closed', 'ROOM_CLOSED');
        return;
      }
      const blockGuard165 = fpUserBlocks165.roomSendGuard(room.id, ws.deviceId);
      if (!blockGuard165.ok) {
        sendMessageRejected(ws, room, null, 'blocked', blockGuard165.code);
        return;
      }
      const ciphertext = String(payload.ciphertext || '');
      const iv = String(payload.iv || '');
      if (!ciphertext || !iv) return;
      const rawReplyId = payload.replyToMessageId ?? payload.reply_to_message_id;
      let replyToMessageId = Number(rawReplyId);
      if (!Number.isInteger(replyToMessageId) || replyToMessageId <= 0 || !q.findMessageInRoom.get(replyToMessageId, room.id)) replyToMessageId = null;
      const msgType = payload.messageType === 'media' ? 'media' : 'text';
      let mediaItems = [];
      let mediaIds = [];
      if (msgType === 'media') {
        mediaIds = Array.isArray(payload.mediaIds) ? [...new Set(payload.mediaIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))] : [];
        if (!mediaIds.length||mediaIds.length>10) return;
        mediaItems = q.listPendingMediaByIds.all(room.id, JSON.stringify(mediaIds));
        if (mediaItems.length !== mediaIds.length || mediaItems.some((media) => media.status !== 'pending' || media.message_id !== null || (media.upload_device_id && media.upload_device_id !== ws.deviceId))) return;
      }
      let messageId;
      try {
        const createMessage = db.transaction(() => {
          const latestRoom = q.findRoomById.get(room.id);
          if (!isRoomOpen(latestRoom) || !q.findParticipant.get(room.id, ws.deviceId)) return null;
          const result = q.createMessage.run(room.id, sender.id, ciphertext, iv, msgType, null, replyToMessageId);
          for (const media of mediaItems) q.attachMediaToMessage.run(result.lastInsertRowid, media.id, room.id);
          return Number(result.lastInsertRowid);
        });
        messageId = createMessage();
      } catch {
        return;
      }
      if (!messageId) {
        sendMessageRejected(ws, room, null, 'room closed', 'ROOM_CLOSED');
        return;
      }
      const row = q.findMessageById.get(messageId, room.id);
      if (!row) return;
      const message = messageToDto(row);
      if (msgType === 'media') {
        message.media = q.listMediaByMessageId.all(messageId).map((media) => ({ ...media, thumbnail_url: media.media_kind==='file'?null:`${domainMigration195 ? '' : PUBLIC_BASE_URL || ''}/api/media/${media.public_id}/thumb` }));
      }
      broadcastRoomMessage(room, message, ws.deviceId);
      broadcastUnreadState(room);
      const preview = typeof payload.notificationPreview === 'string' ? payload.notificationPreview : '';
      await sendPushForMessage({ roomId: room.id, messageId, roomPublicId: room.public_id, senderDeviceId: ws.deviceId, senderName: sender.display_name, preview });
      return;
    }
    if (payload.type === 'message:received' || (payload.type === 'message:received:bulk' && Array.isArray(payload.messageIds))) {
      const room = q.findRoomByPublicId.get(String(payload.roomId || ''));
      if (!room) return;
      const recipient = q.findParticipant.get(room.id, ws.deviceId);
      if (!recipient) return;
      const rawIds = payload.type === 'message:received' ? [payload.messageId] : payload.messageIds;
      const ids = [...new Set(rawIds.map((id) => Number(id)).filter((id) => Number.isSafeInteger(id) && id > 0))];
      for (const id of ids) markMessageReceived(room, recipient.id, id);
      return;
    }
    if (payload.type === 'message:read:bulk' && Array.isArray(payload.messageIds)) {
      const room = q.findRoomByPublicId.get(String(payload.roomId || ''));
      if (!room) return;
      const reader = q.findParticipant.get(room.id, ws.deviceId);
      if (!reader) return;
      const ids = [...new Set(payload.messageIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))];
      for (const {id,status} of readReceipts216.capture(room,reader,ids)) {
        const target=q.findMessageForRead.get(id,room.id);
        if(status)sendToRoomParticipants(room.public_id,{
          type:'message:status',roomId:room.public_id,messageId:id,
          clientMessageId:target?.client_message_id||null,status:'read'
        });
        else sendToRoomParticipants(room.public_id,{type:'read:changed216',roomId:room.public_id,messageId:id});
      }
      sendUnreadStateToDevice(room.public_id, ws.deviceId);
    }
  });

  ws.on('close', () => {
    unregisterWsFromAllDevices(ws);
    syncDevicePresence(ws.deviceId);
  });
});

installMessageActionsServer({
  app,
  db,
  q,
  socketsByDevice,
  sendWsJson,
  sendToRoomParticipants,
  broadcastUnreadState,
  toIsoUtc,
  safeUnlink,
  isRoomOpen,
  roomStatePayload,
  messageReactions: fpMessageReactions188
});
fpMessageReactions188.installRoutes(app);
forwardPrivacy215.install({app,db,q,accounts:accounts200});
const readReceipts216=require("./src/read-receipts216").install({app,db,q,accounts:accounts200,notify:sendToRoomParticipants});
// Forwarding reads one exact visible source message and never grants room access.
app.get('/api/rooms/:publicId/forward214/:id',(req,res)=>{
  res.set('Cache-Control','no-store');
  const room=q.findRoomByPublicId.get(req.params.publicId),deviceId=String(req.query.deviceId||'');
  if(!room||!q.findParticipant.get(room.id,deviceId))return res.status(403).json({ok:false,code:'ACCESS_REVOKED'});
  const id=Number(req.params.id);
  const row=Number.isSafeInteger(id)&&id>0?q.findMessageById.get(id,room.id):null;
  if(!row||row.deleted_for_all||!forward214.TYPES.has(row.type)||db.prepare('SELECT 1 FROM message_hidden WHERE room_id=? AND message_id=? AND device_id=?').get(room.id,id,deviceId))
    return res.status(404).json({ok:false,code:'MESSAGE_UNAVAILABLE'});
  const author=db.prepare('SELECT p.username,COALESCE(v.allow_username_search,1) AS searchable FROM user_profiles p LEFT JOIN user_privacy_settings v ON v.device_id=p.device_id WHERE p.device_id=?').get(row.sender_device_id);
  const username=!room.mode206?.startsWith('private')&&author?.searchable&&!fpUserBlocks165.relationship(deviceId,row.sender_device_id).blockedByPeer?author.username:null;
  const message=serializeMessages([row])[0];
  for(const item of message.media)item.has_thumbnail214=Boolean(db.prepare('SELECT thumbnail_filename FROM media WHERE id=?').get(item.id)?.thumbnail_filename);
  res.json({ok:true,message,username,canForward215:forwardPrivacy215.allowed(db,room,row,deviceId)});
});
// A lost ACK can be resolved without re-sending or reading the source.
app.get('/api/rooms/:publicId/forward214/receipt/:clientId',(req,res)=>{
  res.set('Cache-Control','no-store');
  const room=q.findRoomByPublicId.get(req.params.publicId),deviceId=String(req.query.deviceId||'');
  const actor=room&&q.findParticipant.get(room.id,deviceId);
  if(!actor)return res.status(403).json({ok:false,code:'ACCESS_REVOKED'});
  const saved=db.prepare('SELECT id FROM messages WHERE room_id=? AND sender_id=? AND client_message_id=?').get(room.id,actor.id,req.params.clientId);
  res.json({ok:true,saved:!!saved});
});
// HTTP ACK adapter uses the same validated writer as the WebSocket transport.
// It avoids switching the active room/socket when a background recipient differs.
app.post('/api/rooms/:publicId/forward214/send',async(req,res,next)=>{
  const room=q.findRoomByPublicId.get(req.params.publicId),deviceId=String(req.body?.deviceId||'');
  if(!room||!q.findParticipant.get(room.id,deviceId))return res.status(403).json({ok:false,code:'ACCESS_REVOKED'});
  const payload={...req.body,roomId:room.public_id,ready214:true};
  if(!['text','media'].includes(payload.messageType))return res.status(400).json({ok:false,code:'MESSAGE_TYPE_INVALID'});
  const transport={deviceId,forwardHttp215:true,groupSource230:(source,kind,authority)=>accounts200.groupSource230(req,source,kind,room,deviceId,authority),forwardActor231:body=>accounts200.forwardActor231(req,body.forwardAuthority231?.principal||deviceId),local206:new Set([room.public_id]),readyState:WebSocket.OPEN,send(raw){
    if(res.headersSent)return;
    const ack=JSON.parse(raw);res.status(ack.accepted?200:409).json({ok:ack.accepted,...ack});
  }};
  try{await handleTextMessage(transport,payload);if(!res.headersSent)res.status(409).json({ok:false,code:'MESSAGE_UNAVAILABLE'});}
  catch(e){if(!res.headersSent)next(e);}
});

require('./src/message-checklists189').installChecklists189({
  app, db, q, isRoomOpen, userBlocks: fpUserBlocks165, sendToRoomParticipants,
  broadcastRoomMessage, broadcastUnreadState, messageToDto, sendPushForMessage,groupSource230:accounts200.groupSource230,forwardActor231:accounts200.forwardActor231
});
require('./src/message-locations194').installLocations194({
  app,db,q,isRoomOpen,userBlocks:fpUserBlocks165,sendToRoomParticipants,
  broadcastRoomMessage,broadcastUnreadState,messageToDto,sendPushForMessage,groupSource230:accounts200.groupSource230,forwardActor231:accounts200.forwardActor231
});
require('./src/media-library191').installMediaLibrary191({app,db,q});
installMessagePinsServer({
  app,
  db,
  q,
  socketsByDevice,
  sendWsJson,
  sendToRoomParticipants,
  toIsoUtc,
  isRoomOpen,
  roomStatePayload
});
installTypingServer({
  wss,
  q,
  sendToRoomParticipants,
  isRoomOpen,
  userBlocks: fpUserBlocks165,groupActivity:accounts200.groupActivity230
});
installUsernameServer({
  app,
  db,
  blocked: (viewer,subject)=>Boolean(viewer&&fpUserBlocks165.relationship(viewer,subject).blockedByPeer),
  onPrivacyChanged: broadcastPresenceForSubject
});
installSystemEventsServer({
  app,
  db,
  canUseGroupPrincipal:accounts200.canUseGroupPrincipal
});
installStorageStats168({
  app,
  db
});
installUserBlocks165Server({
  app,
  db,
  q,
  socketsByDevice,
  sendWsJson,
  toIsoUtc,
  userBlocks: fpUserBlocks165
});
installUserBlockEventActions165({
  app,
  userBlocks: fpUserBlocks165
});
installChatRequestsServer({
  app,
  db,
  q,
  isRoomOpen,
  removeRoomCascade
});
installVoiceServer({
  accountGuard:accounts200.guard,
  app,
  db,
  q,
  upload,
  UPLOAD_DIR,
  fs,
  path,
  randomToken,
  safeUnlink,
  isRoomOpen,
  userBlocks: fpUserBlocks165
});

require('./src/scheduled-messages193').installScheduled193({
  app, db, q, isRoomOpen, userBlocks: fpUserBlocks165, messageToDto,
  broadcastRoomMessage, broadcastUnreadState, sendPushForMessage, cleanupMedia:cleanupPendingMediaFiles179,tickGroupScheduled:accounts200.tickGroupScheduled230,
  mediaThumbnailUrl:media=>media.media_kind==='file'?null:`${domainMigration195 ? '' : PUBLIC_BASE_URL || ''}/api/media/${media.public_id}/thumb`
});

cleanupExpiredSoloRooms();
setInterval(cleanupExpiredSoloRooms, 10 * 60 * 1000);
server.listen(APP_PORT, APP_HOST, () => console.log(`FPChat listening on http://${APP_HOST}:${APP_PORT}`));
