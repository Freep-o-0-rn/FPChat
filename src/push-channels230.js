'use strict';
// Authenticated device bindings for the existing notification service. Old
// unverified room subscriptions remain a legacy-only adapter. They can never
// receive group/personal group events or modify authenticated bindings.
const crypto=require('node:crypto');
function ensurePushChannels230(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_channels230(
      endpoint TEXT PRIMARY KEY, principal TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('account','guest')),
      credential TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
      hide_sender INTEGER NOT NULL DEFAULT 0, show_text INTEGER NOT NULL DEFAULT 0,
      notify_system_events INTEGER NOT NULL DEFAULT 1,
      UNIQUE(principal,kind,credential)
    );
    CREATE INDEX IF NOT EXISTS push_channels230_person ON push_channels230(principal);
    CREATE TABLE IF NOT EXISTS push_room_channels230(
      endpoint TEXT NOT NULL REFERENCES push_channels230(endpoint) ON DELETE CASCADE,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, device_id TEXT NOT NULL,
      PRIMARY KEY(endpoint,room_id)
    );
    CREATE TABLE IF NOT EXISTS push_room_mutes230(
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, device_id TEXT NOT NULL, muted INTEGER NOT NULL,
      PRIMARY KEY(room_id,device_id)
    );
    CREATE TABLE IF NOT EXISTS push_delivery230(
      scope TEXT NOT NULL, event TEXT NOT NULL, channel TEXT NOT NULL, created INTEGER NOT NULL,
      PRIMARY KEY(scope,event,channel)
    );
    CREATE INDEX IF NOT EXISTS push_delivery230_age ON push_delivery230(created);
  `);
}
function createPushChannels230(db,{binding=()=>null,valid=()=>false,validRoom=()=>false,legacyAllowed=()=>true}={}){
  ensurePushChannels230(db);
  const sql=s=>db.prepare(s),get=sql('SELECT * FROM push_channels230 WHERE endpoint=?');
  const same=(a,b)=>a&&b&&a.principal===b.principal&&a.kind===b.kind&&a.credential===b.credential;
  const byOwner=sql('SELECT * FROM push_channels230 WHERE principal=? AND kind=? AND credential=?');
  const remove=endpoint=>{sql('DELETE FROM push_room_channels230 WHERE endpoint=?').run(endpoint);sql('DELETE FROM push_channels230 WHERE endpoint=?').run(endpoint);};
  function prune(row){if(row&&!valid(row)){remove(row.endpoint);return null;}return row;}
  function authorized(req,id,room=null){const b=binding(req,id,room);return b?{binding:b}:legacyAllowed(req,id)?{legacy:true}:{error:'PUSH_AUTH_REQUIRED'};}
  function protectedEndpoint(endpoint){return !!prune(get.get(endpoint));}
  function parse(subscription){
    const endpoint=subscription?.endpoint,p256dh=subscription?.keys?.p256dh,auth=subscription?.keys?.auth;
    if(typeof endpoint!=='string'||endpoint.length>4096||typeof p256dh!=='string'||!p256dh||p256dh.length>1024||typeof auth!=='string'||!auth||auth.length>1024)return null;
    try{const u=new URL(endpoint);if(u.protocol!=='https:'||u.username||u.password||u.hash)return null;}catch{return null;}
    return {endpoint,p256dh,auth};
  }
  function options(s){return [s?.hideSender===true?1:0,s?.showText===true?1:0,s?.notifySystemEvents===false?0:1];}
  function register(b,subscription,settings,room=null,device=null){
    if(room!==null&&!validRoom(b,room,device))return {ok:false,code:'PUSH_AUTH_REQUIRED'};
    const sub=parse(subscription);if(!sub)return {ok:false,code:'INVALID_SUBSCRIPTION'};
    return db.transaction(()=>{
      let prior=prune(get.get(sub.endpoint));
      // Endpoint possession alone is not proof of profile ownership. A
      // different live profile must first unregister its own channel.
      if(prior&&!same(prior,b)){
        if(prior.principal!==b.principal||prior.kind!==b.kind||prior.p256dh!==sub.p256dh||prior.auth!==sub.auth)return {ok:false,code:'PUSH_ENDPOINT_IN_USE'};
        remove(prior.endpoint);
      }
      const legacyOwner=sql('SELECT a.principal,s.id credential FROM subscriptions200 p JOIN sessions200 s ON s.id=p.session JOIN accounts200 a ON a.id=s.account WHERE p.endpoint=?').get(sub.endpoint);
      if(legacyOwner&&legacyOwner.principal!==b.principal&&valid({...legacyOwner,kind:'account'}))return {ok:false,code:'PUSH_ENDPOINT_IN_USE'};
      const legacyRows=sql('SELECT p256dh,auth FROM device_push_subscriptions WHERE endpoint=? UNION ALL SELECT p256dh,auth FROM push_subscriptions WHERE endpoint=?').all(sub.endpoint,sub.endpoint);
      if(legacyRows.some(r=>r.p256dh!==sub.p256dh||r.auth!==sub.auth))return {ok:false,code:'PUSH_ENDPOINT_IN_USE'};
      const old=byOwner.get(b.principal,b.kind,b.credential);
      if(old&&old.endpoint!==sub.endpoint)remove(old.endpoint);
      sql(`INSERT INTO push_channels230(endpoint,principal,kind,credential,p256dh,auth,hide_sender,show_text,notify_system_events)
        VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh,auth=excluded.auth,hide_sender=excluded.hide_sender,show_text=excluded.show_text,notify_system_events=excluded.notify_system_events`)
        .run(sub.endpoint,b.principal,b.kind,b.credential,sub.p256dh,sub.auth,...options(settings));
      // Supersede only legacy rows using this endpoint; never touch another
      // session's endpoint or use a legacy record as evidence of ownership.
      sql('INSERT OR IGNORE INTO push_room_mutes230 SELECT room_id,device_id,muted FROM push_subscriptions WHERE endpoint=?').run(sub.endpoint);
      sql('DELETE FROM push_subscriptions WHERE endpoint=?').run(sub.endpoint);
      sql('DELETE FROM device_push_subscriptions WHERE endpoint=?').run(sub.endpoint);
      sql('DELETE FROM subscriptions200 WHERE endpoint=?').run(sub.endpoint);
      if(room!==null){
        sql('INSERT OR REPLACE INTO push_room_channels230 VALUES(?,?,?)').run(sub.endpoint,room,device);
        if(typeof settings?.muted==='boolean')sql('INSERT OR IGNORE INTO push_room_mutes230 VALUES(?,?,?)').run(room,device,Number(settings.muted));
      }
      return {ok:true};
    }).immediate();
  }
  function settings(b,s){
    return {ok:true,updated:!!sql('UPDATE push_channels230 SET hide_sender=?,show_text=?,notify_system_events=? WHERE principal=? AND kind=? AND credential=?').run(...options(s),b.principal,b.kind,b.credential).changes};
  }
  function unregister(b,room=null,device=null){
    const row=byOwner.get(b.principal,b.kind,b.credential);
    if(!row)return {ok:true,updated:false};
    if(room!==null)sql('DELETE FROM push_room_channels230 WHERE endpoint=? AND room_id=? AND device_id=?').run(row.endpoint,room,device);
    else if(device!==null)sql('DELETE FROM push_room_channels230 WHERE endpoint=? AND device_id=?').run(row.endpoint,device);
    else remove(row.endpoint);
    return {ok:true,updated:true};
  }
  function mute(room,device,muted){
    sql('INSERT INTO push_room_mutes230 VALUES(?,?,?) ON CONFLICT(room_id,device_id) DO UPDATE SET muted=excluded.muted').run(room,device,Number(muted));
  }
  function muteState(room,device){const row=sql('SELECT muted FROM push_room_mutes230 WHERE room_id=? AND device_id=?').get(room,device)||sql('SELECT muted FROM push_subscriptions WHERE room_id=? AND device_id=?').get(room,device);return row?!!row.muted:null;}
  function isMuted(room,device){return muteState(room,device)===true;}
  function roomRows(room){return sql(`SELECT c.*,r.device_id FROM push_room_channels230 r JOIN push_channels230 c USING(endpoint)
    JOIN participants p ON p.room_id=r.room_id AND p.device_id=r.device_id AND p.access_revoked=0
    LEFT JOIN push_room_mutes230 m ON m.room_id=r.room_id AND m.device_id=r.device_id WHERE r.room_id=? AND COALESCE(m.muted,0)=0`).all(room).filter(r=>!!prune(r)&&validRoom(r,room,r.device_id));}
  function principalRows(p){return sql('SELECT * FROM push_channels230 WHERE principal=?').all(p).filter(prune);}
  function live(row){const r=prune(get.get(row.endpoint));return same(r,row)&&r.p256dh===row.p256dh&&r.auth===row.auth;}
  function claim(scope,event,row){
    // Hash the endpoint: delivery records remain non-reusable as endpoints.
    const key=crypto.createHash('sha256').update(row.endpoint+'\0'+row.credential).digest('hex');
    const used=sql('INSERT OR IGNORE INTO push_delivery230 VALUES(?,?,?,?)').run(scope,String(event),key,Date.now()).changes;
    return used?()=>sql('DELETE FROM push_delivery230 WHERE scope=? AND event=? AND channel=?').run(scope,String(event),key):null;
  }
  function migrateLegacy(){
    // Only the pre-existing server-recorded account session is evidence.
    // Never adopt a guest endpoint by its ID alone.
    const exists=sql("SELECT 1 FROM sqlite_master WHERE name='subscriptions200'").get();if(!exists)return;
    const records=sql(`SELECT p.endpoint,p.session,a.principal FROM subscriptions200 p
      JOIN sessions200 s ON s.id=p.session JOIN accounts200 a ON a.id=s.account`).all();
    const device=sql('SELECT * FROM device_push_subscriptions WHERE endpoint=?');
    const rooms=sql('SELECT * FROM push_subscriptions WHERE endpoint=?');
    const owners=new Set();
    for(const entry of records.sort((a,b)=>Number(!!device.get(b.endpoint))-Number(!!device.get(a.endpoint)))){
      const b={principal:entry.principal,kind:'account',credential:entry.session};
      if(owners.has(b.credential)||!valid(b)||byOwner.get(b.principal,b.kind,b.credential))continue;
      const rs=rooms.all(entry.endpoint),sub=device.get(entry.endpoint)||rs[0];if(!sub)continue;
      // Do not infer room access from a push row; delivery rechecks participant
      // state and the old endpoint was registered by this same session.
      const options={showText:!!sub.show_text,hideSender:!!sub.hide_sender,notifySystemEvents:!!sub.notify_system_events};
      const subscription={endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}};
      if(!register(b,subscription,options).ok)continue;
      for(const row of rs)register(b,subscription,{...options,muted:!!row.muted},row.room_id,row.device_id);
      owners.add(b.credential);
    }
  }
  let cleaned=0;
  function collect(){const now=Date.now();if(now-cleaned<3600000)return;cleaned=now;sql('DELETE FROM push_delivery230 WHERE created<?').run(now-7*86400000);}
  return {authorized,protectedEndpoint,register,settings,unregister,mute,muteState,isMuted,roomRows,principalRows,live,claim,remove,collect,migrateLegacy};
}
module.exports={ensurePushChannels230,createPushChannels230};
