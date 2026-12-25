'use strict';
// A legacy browser can contain several guest IDs. A room ID alone is never
// evidence. Link a guest only when every active membership has been proved.
function legacyRooms(db,principal,legacy,same,check){
  const named=db.prepare('SELECT 1 FROM user_profiles WHERE device_id=?');
  const rooms=db.prepare(`SELECT r.public_id AS room, rec.recovery_salt AS salt,
    rec.recovery_verifier AS proof FROM participants p JOIN rooms r ON r.id=p.room_id
    LEFT JOIN recovery rec ON rec.room_id=p.room_id AND rec.device_id=p.device_id AND rec.revoked=0
    WHERE p.device_id=? AND p.access_revoked=0`);
  function examine(id,items,verify){
    check(Array.isArray(items)&&items.length<=1024,'INVALID_PROFILE');
    const groups=new Map(),accepted=[];
    for(const item of items){
      const key=item?.deviceId;
      check(typeof key==='string'&&/^[a-zA-Z0-9._:-]{1,64}$/.test(key)&&key!==id&&
        typeof item.room==='string'&&/^[A-Z0-9]{16}$/i.test(item.room),'INVALID_PROFILE');
      if(!groups.has(key))groups.set(key,new Map());
      check(!groups.get(key).has(item.room),'INVALID_PROFILE');
      groups.get(key).set(item.room,item.proof);
    }
    for(const [deviceId,requested] of groups){
      const frozen=legacy.get(deviceId);
      if(!frozen?.room||!requested.has(frozen.room)||principal.get(deviceId)||named.get(deviceId))continue;
      const memberships=rooms.all(deviceId);
      if(memberships.length!==requested.size||!memberships.every(r=>requested.has(r.room)&&r.salt&&r.proof))continue;
      const anchor=memberships.find(r=>r.room===frozen.room);
      if(!anchor||anchor.salt!==frozen.salt||!same(anchor.proof,frozen.proof))continue;
      if(verify&&!memberships.every(r=>same(r.proof,requested.get(r.room))))continue;
      for(const {room,salt} of memberships)accepted.push({room,deviceId,salt});
    }
    return accepted;
  }
  // A guest may carry the local key of an existing room to another browser.
  // This does not enroll that guest, assign a username or authorize any API.
  const membership=db.prepare(`SELECT 1 FROM participants p JOIN rooms r ON p.room_id=r.id
    WHERE r.public_id=? AND p.device_id=? AND p.access_revoked=0
    AND COALESCE(r.mode206,'')<>'private' AND (r.expires206 IS NULL OR r.expires206>?)`);
  function transferable(items){
    check(Array.isArray(items)&&items.length<=1024,'INVALID_PROFILE');
    const seen=new Set(),result=[];
    for(const item of items){
      const {room,deviceId}=item||{};
      check(typeof room==='string'&&/^[A-Z0-9]{16}$/i.test(room)&&!seen.has(room)&&
        typeof deviceId==='string'&&/^[a-zA-Z0-9._:-]{1,64}$/.test(deviceId),'INVALID_PROFILE');
      seen.add(room);
      if(!principal.get(deviceId)&&membership.get(room,deviceId,Date.now()))result.push({room,deviceId});
    }
    return result;
  }
  return {examine,transferable};
}
module.exports={legacyRooms};
