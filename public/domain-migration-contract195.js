/* Build 195: portable client state, shared by domain handoff and future backup.
 * Schema version belongs to the data, not the application build. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FPDomainMigrationContract195 = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const SCHEMA = 1;
  const MAX_BYTES = 512 * 1024;
  const MAX_ENTRIES = 4096;
  const JOURNAL = 'fpchat:migration:journal:v1';
  const IDENTITY = 'fpchat:device-id';
  const ROOMS = 'fpchat:active-chats';
  const PENDING = 'fpchat:chat-request-pending-rooms:v1';
  const exact = new Set([
    IDENTITY, ROOMS, PENDING, 'lastSelectedRoomId',
    'fpchat:nick', 'fpchat:theme', 'fpchat:room-names', 'fpchat:notif',
    'fpchat:room-mute', 'fpchat:map-theme', 'fpchat:voice-speed',
    'fpchat:voice-played:123', 'fpchat:voice-unheard-baseline-id:124',
    'fpchat:voice-unheard-baseline:123', 'fpchat:storage:retention-days167',
    'fpchat:storage:autoload167'
  ]);
  const prefix = ['fpchat:room:', 'fpchat:hidden-messages:', 'fpchat:deleted-messages:',
    'fpchat:message-mutation-cursor:', 'fpchat:scroll190:'];
  const jsonKeys = new Set([ROOMS, PENDING, 'fpchat:room-names', 'fpchat:notif',
    'fpchat:room-mute', 'fpchat:voice-played:123', 'fpchat:voice-unheard-baseline-id:124',
    'fpchat:storage:autoload167']);
  const bytes = value => new TextEncoder().encode(value).length;
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const fail = code => { throw new Error(code); };
  const roomId = value => typeof value === 'string' && /^[A-Z0-9]{16}$/i.test(value);
  const deviceId = value => typeof value === 'string' && /^[A-Za-z0-9._:-]{1,64}$/.test(value);
  const isRoomKey = key => key.startsWith('fpchat:room:');
  const allowed = key => typeof key === 'string' && key.length <= 512 &&
    (exact.has(key) || prefix.some(p => key.startsWith(p) && key.length > p.length));
  function parse(value) { try { return JSON.parse(value); } catch { fail('INVALID_STORED_JSON'); } }
  function checkRoom(value) {
    if (!record(value) || !deviceId(value.deviceId) || typeof value.secret !== 'string' ||
      !value.secret.length || value.secret.length > 4096) fail('INVALID_ROOM_STATE');
    if (value.recoveryCode != null && typeof value.recoveryCode !== 'string') fail('INVALID_RECOVERY');
  }
  function validateValue(key, value) {
    if (!allowed(key) || typeof value !== 'string') fail('UNSUPPORTED_STORAGE_KEY');
    if (key === IDENTITY && !deviceId(value)) fail('INVALID_DEVICE_ID');
    if (isRoomKey(key)) {
      if (!roomId(key.slice('fpchat:room:'.length))) fail('INVALID_ROOM_ID');
      checkRoom(parse(value));
    }
    if (key === ROOMS) {
      const rows = parse(value);
      if (!Array.isArray(rows) || rows.some(row => !record(row) || !roomId(row.roomId))) fail('INVALID_CHAT_LIST');
    }
    if (key === PENDING) {
      const rows = parse(value);
      if (!record(rows)) fail('INVALID_PENDING_ROOMS');
      for (const [id, row] of Object.entries(rows)) {
        if (!roomId(id) || !record(row) || row.roomId !== id) fail('INVALID_PENDING_ROOM');
        checkRoom(row);
      }
    }
    if (jsonKeys.has(key) && key !== ROOMS && key !== PENDING) parse(value);
    if (key.startsWith('fpchat:hidden-messages:') || key.startsWith('fpchat:deleted-messages:') ||
      key.startsWith('fpchat:scroll190:')) parse(value);
    if (key === 'fpchat:theme' || key === 'fpchat:map-theme') {
      if (!['light','dark','auto'].includes(value)) fail('INVALID_THEME');
    }
  }
  function validate(bundle) {
    if (!record(bundle) || bundle.schema !== SCHEMA || !Array.isArray(bundle.entries) ||
      bundle.entries.length > MAX_ENTRIES) fail('UNSUPPORTED_BUNDLE');
    const seen = new Map();
    let size = 0;
    for (const entry of bundle.entries) {
      if (!Array.isArray(entry) || entry.length !== 2 || seen.has(entry[0])) fail('INVALID_ENTRY');
      const [key,value] = entry;
      validateValue(key,value);
      size += bytes(key) + bytes(value);
      if (size > MAX_BYTES) fail('BUNDLE_TOO_LARGE');
      seen.set(key,value);
    }
    if (bytes(JSON.stringify(bundle)) > MAX_BYTES) fail('BUNDLE_TOO_LARGE');
    const sourceRooms = seen.has(ROOMS) ? parse(seen.get(ROOMS)) : [];
    for (const row of sourceRooms) {
      if (!seen.has('fpchat:room:' + row.roomId)) fail('CHAT_WITHOUT_ROOM_STATE');
    }
    if (!seen.has(IDENTITY) && !(sourceRooms.length || [...seen.keys()].some(isRoomKey) ||
      (seen.has(PENDING) && Object.keys(parse(seen.get(PENDING))).length))) fail('NO_LOCAL_IDENTITY');
    return seen;
  }
  function capture(storage) {
    const entries = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!allowed(key)) continue;
      const value = storage.getItem(key);
      if (value !== null) entries.push([key,value]);
    }
    entries.sort(([a],[b]) => a.localeCompare(b));
    const bundle = {schema:SCHEMA,entries};
    validate(bundle);
    return bundle;
  }
  // Never silently overwrite a different profile or divergent existing state.
  // Successful retries are exact no-ops. Conflicts are resolved in UI, not by
  // creating new device IDs or relaxing recovery/access checks.
  function planImport(storage, bundle) {
    const source = validate(bundle);
    const existingId = storage.getItem(IDENTITY);
    if (existingId !== null && existingId !== source.get(IDENTITY)) fail('DESTINATION_IDENTITY_CONFLICT');
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if ((isRoomKey(key || '') || key === PENDING || key === ROOMS) && !source.has(key)) {
        // Empty initialized containers are not room data.
        const value = storage.getItem(key);
        if ((key === ROOMS && value === '[]') || (key === PENDING && value === '{}')) continue;
        fail('DESTINATION_STATE_CONFLICT');
      }
    }
    const changes = [];
    // Room keys first, list and stable identity last. Readers are kept out of
    // the transfer page and a durable journal covers interruptions.
    const rows = [...source].sort(([keyA],[keyB]) => Number(keyA === IDENTITY || keyA === ROOMS) - Number(keyB === IDENTITY || keyB === ROOMS));
    for (const [key,value] of rows) {
      const old = storage.getItem(key);
      if (old === value) continue;
      if (old !== null && (isRoomKey(key) || key === PENDING || key === ROOMS || existingId !== null)) {
        if (!((key === ROOMS && old === '[]') || (key === PENDING && old === '{}'))) fail('DESTINATION_STATE_CONFLICT');
      }
      changes.push({key,old,value});
    }
    return changes;
  }
  function readJournal(storage) {
    const raw = storage.getItem(JOURNAL);
    if (raw === null) return null;
    const value = parse(raw);
    if (!record(value) || value.schema !== SCHEMA || !Array.isArray(value.changes) ||
      value.changes.length > MAX_ENTRIES || value.changes.some(item => !record(item) || !allowed(item.key) ||
      !(item.old === null || typeof item.old === 'string') || typeof item.value !== 'string')) fail('INVALID_IMPORT_JOURNAL');
    return value;
  }
  function rollback(storage) {
    const journal = readJournal(storage);
    if (!journal) return false;
    // Refuse to clobber changes by another tab during interrupted transfer.
    for (const item of journal.changes) {
      const current = storage.getItem(item.key);
      if (current !== item.old && current !== item.value) fail('CONCURRENT_STORAGE_CHANGE');
    }
    for (const item of [...journal.changes].reverse()) {
      if (item.old === null) storage.removeItem(item.key);
      else storage.setItem(item.key,item.old);
      if (storage.getItem(item.key) !== item.old) fail('ROLLBACK_FAILED');
    }
    storage.removeItem(JOURNAL);
    return true;
  }
  function applyImport(storage, bundle) {
    if (storage.getItem(JOURNAL) !== null) fail('UNFINISHED_IMPORT');
    const changes = planImport(storage, bundle);
    if (!changes.length) return 0;
    const journal = JSON.stringify({schema:SCHEMA,changes});
    storage.setItem(JOURNAL,journal);
    if (storage.getItem(JOURNAL) !== journal) fail('JOURNAL_NOT_SAVED');
    try {
      for (const item of changes) {
        if (storage.getItem(item.key) !== item.old) fail('CONCURRENT_STORAGE_CHANGE');
        storage.setItem(item.key,item.value);
        if (storage.getItem(item.key) !== item.value) fail('IMPORT_WRITE_FAILED');
      }
      storage.removeItem(JOURNAL);
      return changes.length;
    } catch (error) {
      rollback(storage);
      throw error;
    }
  }
  function roomPairs(bundle) {
    const entries = validate(bundle);
    const pairs = new Map();
    for (const [key,value] of entries) {
      if (isRoomKey(key)) {
        const room = parse(value);
        const id = key.slice('fpchat:room:'.length);
        pairs.set(id + ':' + room.deviceId,{roomId:id,deviceId:room.deviceId});
      }
    }
    if (entries.has(PENDING)) {
      for (const [id,room] of Object.entries(parse(entries.get(PENDING)))) {
        pairs.set(id + ':' + room.deviceId,{roomId:id,deviceId:room.deviceId});
      }
    }
    return [...pairs.values()];
  }
  return Object.freeze({SCHEMA,MAX_BYTES,MAX_ENTRIES,JOURNAL,allowed,validate,capture,planImport,applyImport,rollback,roomPairs});
});
