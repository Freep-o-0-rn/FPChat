'use strict';

// Build 213: migration of legacy *room* recovery credentials. This is not
// an enrollment credential, username proof, contact, or account alias.
// Like the 200 legacy snapshot it trusts the recovery data at upgrade time;
// it cannot attest to edits made before the upgrade. Never re-snapshot a
// mutable verifier on a request or a subsequent restart.
function installAvatarRoomProofs213(db){
  db.exec(`CREATE TABLE IF NOT EXISTS avatar_room_proofs213(
    room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    device TEXT NOT NULL, salt TEXT NOT NULL, proof TEXT NOT NULL,
    PRIMARY KEY(room_id,device))`);
  // Prefer evidence that was already frozen. A changed older verifier cannot
  // silently become a new trusted key during the migration.
  const insert=`INSERT OR IGNORE INTO avatar_room_proofs213(room_id,participant_id,device,salt,proof)
    SELECT r.id,p.id,c.device_id,c.recovery_salt,c.recovery_verifier
    FROM recovery c JOIN rooms r ON r.id=c.room_id
    JOIN participants p ON p.room_id=r.id AND p.device_id=c.device_id
    WHERE r.status='open' AND (r.expires206 IS NULL OR r.expires206>?)
      AND COALESCE(r.mode206,'') NOT LIKE 'private%'
      AND p.access_revoked=0 AND c.revoked=0 AND c.device_id NOT LIKE 'blocked-attempt:%'
      AND length(c.recovery_salt)>0 AND length(c.recovery_verifier)>0
      AND NOT EXISTS(SELECT 1 FROM accounts200 a WHERE a.principal=c.device_id)
      AND NOT EXISTS(SELECT 1 FROM account_guests200 g WHERE g.principal=c.device_id)
      AND NOT EXISTS(SELECT 1 FROM enrollment200 e WHERE e.principal=c.device_id AND e.room=r.public_id
        AND (e.salt IS NOT c.recovery_salt OR e.proof IS NOT c.recovery_verifier))
      AND NOT EXISTS(SELECT 1 FROM guest_login_proofs206 f WHERE f.guest=c.device_id AND f.room=r.public_id
        AND (f.salt IS NOT c.recovery_salt OR f.proof IS NOT c.recovery_verifier))`;
  db.transaction(()=>{
    if(db.prepare("INSERT OR IGNORE INTO account_meta200 VALUES ('avatar-room-snapshot213')").run().changes)
      db.prepare(insert+` AND length(c.recovery_verifier)=44 AND substr(c.recovery_verifier,-1)='='
        AND substr(c.recovery_verifier,1,43) NOT GLOB '*[^A-Za-z0-9+/]*'
        AND length(c.recovery_salt)<=256`).run(Date.now());
  }).immediate();
  // A successful old-login transfer consumes the login proof. Preserve only
  // previously frozen, still-valid room evidence before that deletion. No
  // new credentials are accepted from the mutable recovery table here.
  const retain=db.prepare(insert+` AND c.device_id=? AND EXISTS(
    SELECT 1 FROM guest_login_proofs206 f WHERE f.guest=c.device_id AND f.room=r.public_id
      AND f.salt=c.recovery_salt AND f.proof=c.recovery_verifier)`);
  const read=db.prepare(`SELECT r.public_id AS room,f.salt,f.proof FROM avatar_room_proofs213 f
    JOIN rooms r ON r.id=f.room_id
    JOIN participants p ON p.id=f.participant_id AND p.room_id=f.room_id AND p.device_id=f.device
    JOIN recovery c ON c.room_id=f.room_id AND c.device_id=f.device
    WHERE f.device=? AND r.public_id=? AND p.access_revoked=0 AND c.revoked=0
      AND c.recovery_salt=f.salt AND c.recovery_verifier=f.proof`);
  return {retain(device){retain.run(Date.now(),device);},read(device,room){return read.get(device,room);}};
}
module.exports={installAvatarRoomProofs213};
