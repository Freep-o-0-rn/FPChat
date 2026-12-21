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
  // Opening the app once creates a UUID, a default Guest nickname and preferences.
  // Only that narrowly defined empty state is eligible for a server check.
  function emptyGuest(storage) {
    const id=storage.getItem(IDENTITY);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id||'') ||
       !/^Гость-[0-9]{5}$/.test(storage.getItem('fpchat:nick')||''))return null;
    const defaults={enabled:true,showText:true,hideSender:false,sound:true,notifySystemEvents:true};
    for(let i=0;i<storage.length;i++){
      const k=storage.key(i),v=storage.getItem(k);
      if([IDENTITY,'fpchat:nick','fpchat:app-build','fpchat:pwa-installed','fpchat:notification-prompted',
        'fpchat:migration:flow:v1','fpchat:migration:freeze:v1','fpchat:storage:legacy-http-scan168'].includes(k))continue;
      if(k==='fpchat:theme'&&v==='auto'||k===ROOMS&&v==='[]'||[PENDING,'fpchat:room-mute','fpchat:room-names'].includes(k)&&v==='{}')continue;
      if(k==='fpchat:notif'){
        try{
          const settings=JSON.parse(v);
          if(record(settings)&&Object.keys(settings).length===Object.keys(defaults).length&&
             Object.entries(defaults).every(([key,value])=>settings[key]===value))continue;
        }catch{}
      }
      if(k===JOURNAL||k==='lastSelectedRoomId'||k?.startsWith('fpchat:'))return null;
    }
    return id;
  }
  async function importProfile(storage,bundle) {
    const source=validate(bundle);
    const guest=emptyGuest(storage);
    const sourceId=source.get(IDENTITY);
    const guestName=storage.getItem('fpchat:nick');
    if(!guest||!sourceId||guest===sourceId)return applyImport(storage,bundle);
    // Never upload the incoming identity, room keys or backup. Only the generated UUID and default
    // nickname of the destination guest are checked. Network errors fail closed.
    for(let attempt=0;;attempt++){
      if(emptyGuest(storage)!==guest)fail('DESTINATION_IDENTITY_CONFLICT');
      let response,answer;
      try{
        response=await fetch('/api/profile/unused-guest',{method:'POST',redirect:'error',cache:'no-store',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:guest,guest:guestName}),signal:AbortSignal.timeout(8000)});
        if(response.ok)answer=await response.json();
      }catch{}
      if(response?.ok&&typeof answer?.unused==='boolean'){
        if(!answer.unused||emptyGuest(storage)!==guest||storage.getItem('fpchat:nick')!==guestName)fail('DESTINATION_IDENTITY_CONFLICT');
        break;
      }
      if(attempt>=2||(response&&response.status<500&&response.status!==429))fail('GUEST_CHECK_FAILED');
      await new Promise(resolve=>setTimeout(resolve,400*(attempt+1)));
    }
    // Same exclusive lock, rollback journal and verification as a clean import.
    return replaceProfile(storage,bundle,snapshot(storage));
  }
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
  // Only a local, explicit decision may replace a conflicting destination.
  // Compare exact values again after the user has had time to save a backup.
  function snapshot(storage) {
    const result=new Map();
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i);
      if(allowed(key)||key==='fpchat:profile-setup:v1')result.set(key,storage.getItem(key));
    }
    return result;
  }
  // Wider snapshot only for an explicitly new account. It must never become
  // part of the portable backup format or be accepted through importProfile.
  const accountKey=k=>typeof k==='string'&&k!==JOURNAL&&(k==='lastSelectedRoomId'||k.startsWith('fpchat:'));
  function guestSnapshot(storage){
    const result=new Map();
    for(let i=0;i<storage.length;i++){
      const k=storage.key(i);
      if(accountKey(k))result.set(k,storage.getItem(k));
    }
    return result;
  }
  function checkGuest(storage,previous){
    const current=guestSnapshot(storage);
    if(current.size!==previous.size||[...previous].some(([k,v])=>current.get(k)!==v))fail('LEGACY_CHANGED');
    if(storage.getItem(JOURNAL)!==null||current.has('fpchat:account200'))fail('UNFINISHED_IMPORT');
  }
  // Change only the active profile. Each existing room keeps its participant,
  // secret and local state, including those excluded from account sync.
  function installAccountKeepingRooms(storage,previous,account,id,nick,avatar,localOnly=[]){
    checkGuest(storage,previous);
    if(!deviceId(id)||!deviceId(account))fail('INVALID_DEVICE_ID');
    const values=[[IDENTITY,id],['fpchat:nick',nick],['fpchat:avatar200',avatar],['fpchat:account200',account]];
    if(localOnly.length)values.push(['fpchat:account-local-rooms200',JSON.stringify({account,rooms:localOnly})]);
    return commit(storage,values.map(([key,value])=>({key,old:previous.get(key)??null,value})));
  }
  function installCleanAccount(storage,previous,account,id,nick,avatar){
    checkGuest(storage,previous);
    if(!deviceId(id)||!deviceId(account)||previous.get(IDENTITY)===id)fail('INVALID_DEVICE_ID');
    const next=new Map([[IDENTITY,id],['fpchat:nick',nick],[ROOMS,'[]'],['fpchat:avatar200',avatar],['fpchat:account200',account]]);
    for(const k of ['fpchat:theme','fpchat:map-theme','fpchat:pwa-installed','fpchat:app-build','fpchat:notification-prompted','fpchat:notif']){
      if(previous.has(k))next.set(k,previous.get(k));
    }
    const changes=[];
    for(const key of new Set([...previous.keys(),...next.keys()])){
      const old=previous.get(key)??null,value=next.get(key)??null;
      if(old!==value)changes.push({key,old,value});
    }
    return commit(storage,changes,()=>{for(const {key,value} of changes)if(storage.getItem(key)!==value)fail('IMPORT_WRITE_FAILED');});
  }
  function replaceProfile(storage,bundle,previous) {
    return replaceSnapshot(storage,validate(bundle),previous,()=>{
      if(planImport(storage,bundle).length)fail('IMPORT_VERIFICATION_FAILED');
    });
  }
  // Only sync has a local subset. Import and backup still validate the full profile.
  // No unverified room can enter through the network or replace a local record.
  function replaceAccountPart(storage,bundle,previous,local) {
    const source=validate(bundle);
    if(!source.has(IDENTITY)||source.get(IDENTITY)!==previous.get(IDENTITY))fail('DESTINATION_IDENTITY_CONFLICT');
    for(const id of local){
      if(typeof id!=='string')continue;
      const key='fpchat:room:'+id;
      if(source.has(key))fail('ROOM_CONFLICT');
      if(previous.has(key))source.set(key,previous.get(key));
    }
    const rows=parse(source.get(ROOMS)||'[]');
    parse(previous.get(ROOMS)||'[]').forEach((row,i)=>{
      if(local.has(row?.roomId))rows.splice(i,0,row);
    });
    source.set(ROOMS,JSON.stringify(rows));
    for(const key of [PENDING,'fpchat:room-names','fpchat:room-mute']){
      const incoming=new Map(Object.entries(parse(source.get(key)||'{}')));
      for(const id of incoming.keys())if(local.has(id))fail('ROOM_CONFLICT');
      for(const [id,value] of Object.entries(parse(previous.get(key)||'{}'))){
        if(local.has(id))incoming.set(id,value);
      }
      source.set(key,JSON.stringify(Object.fromEntries(incoming)));
    }
    return replaceSnapshot(storage,source,previous,()=>{
      const saved=snapshot(storage);
      if(saved.size!==source.size||[...source].some(([k,v])=>saved.get(k)!==v))fail('IMPORT_VERIFICATION_FAILED');
    });
  }
  function replaceSnapshot(storage,source,previous,verify) {
    if(storage.getItem(JOURNAL)!==null)fail('UNFINISHED_IMPORT');
    const current=snapshot(storage);
    if(current.size!==previous.size||[...current].some(([key,v])=>previous.get(key)!==v))
      fail('CONCURRENT_STORAGE_CHANGE');
    const changes=[];
    for(const key of new Set([...current.keys(),...source.keys()])){
      const old=current.get(key)??null,value=source.get(key)??null;
      if(old!==value)changes.push({key,old,value});
    }
    return commit(storage,changes,verify);
  }
  function readJournal(storage) {
    const raw = storage.getItem(JOURNAL);
    if (raw === null) return null;
    const value = parse(raw);
    if (!record(value) || value.schema !== SCHEMA || !Array.isArray(value.changes) ||
      value.changes.length > MAX_ENTRIES*2+1 || value.changes.some(item => !record(item) ||
      !accountKey(item.key) ||
      !(item.old === null || typeof item.old === 'string') || !(item.value === null || typeof item.value === 'string'))) fail('INVALID_IMPORT_JOURNAL');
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
    return commit(storage,planImport(storage,bundle));
  }
  function commit(storage,changes,verify) {
    if(changes.length>MAX_ENTRIES*2+1)fail('BUNDLE_TOO_LARGE');
    if (!changes.length) return 0;
    const journal = JSON.stringify({schema:SCHEMA,changes});
    storage.setItem(JOURNAL,journal);
    if (storage.getItem(JOURNAL) !== journal) fail('JOURNAL_NOT_SAVED');
    try {
      for (const item of changes) {
        if (storage.getItem(item.key) !== item.old) fail('CONCURRENT_STORAGE_CHANGE');
        if(item.value===null)storage.removeItem(item.key);
        else storage.setItem(item.key,item.value);
        if (storage.getItem(item.key) !== item.value) fail('IMPORT_WRITE_FAILED');
      }
      verify?.();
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
  return Object.freeze({SCHEMA,MAX_BYTES,MAX_ENTRIES,JOURNAL,allowed,validate,capture,planImport:(storage,bundle)=>planImport(storage,bundle),applyImport:(storage,bundle)=>applyImport(storage,bundle),importProfile,snapshot,guestSnapshot,checkGuest,installCleanAccount,installAccountKeepingRooms,replaceProfile,replaceAccountPart,rollback,roomPairs});
});
