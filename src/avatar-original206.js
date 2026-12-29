'use strict';
const {createHash}=require('crypto');
const LIMIT=12*1024*1024;
const MAX_ENCRYPTED=Math.ceil((Math.ceil(LIMIT/3)*4+64+16)/3)*4;
const hash=photo=>createHash('sha256').update(photo).digest('hex');
function validOriginal(value){
  if(typeof value!=='string'||value.length>Math.ceil(LIMIT/3)*4+32)return false;
  const parts=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if(!parts||parts[2].length%4)return false;
  const bytes=Buffer.from(parts[2],'base64');
  if(!bytes.length||bytes.length>LIMIT||bytes.toString('base64')!==parts[2])return false;
  return parts[1]==='jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:
    parts[1]==='png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):
    bytes.length>=12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
}
function init(db){
  db.exec(`CREATE TABLE IF NOT EXISTS profile_avatar_original206(account TEXT PRIMARY KEY REFERENCES accounts200(id) ON DELETE CASCADE,thumbnail_hash TEXT NOT NULL,original TEXT NOT NULL,source_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS room_avatar_original206(room_id INTEGER PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,revision INTEGER NOT NULL,iv TEXT NOT NULL,ciphertext TEXT NOT NULL)`);
}
function writeProfile(db,account,photo,original,{keepMatching=false}={}){
  if(original)db.prepare('INSERT INTO profile_avatar_original206 VALUES(?,?,?,?) ON CONFLICT(account) DO UPDATE SET thumbnail_hash=excluded.thumbnail_hash,original=excluded.original,source_hash=excluded.source_hash').run(account,hash(photo),original,hash(original));
  else if(photo&&keepMatching)db.prepare('DELETE FROM profile_avatar_original206 WHERE account=? AND thumbnail_hash<>?').run(account,hash(photo));
  else db.prepare('DELETE FROM profile_avatar_original206 WHERE account=?').run(account);
}
function readProfile(db,account,photo,known){
  if(!account||!photo)return {original206:''};
  const key=hash(photo);
  const token=db.prepare('SELECT source_hash FROM profile_avatar_original206 WHERE account=? AND thumbnail_hash=?').get(account,key)?.source_hash;
  if(!token)return {original206:''};
  if(known===token)return {originalToken206:token,originalCached206:true};
  return {originalToken206:token,original206:db.prepare('SELECT original FROM profile_avatar_original206 WHERE account=? AND thumbnail_hash=?').get(account,key)?.original||''};
}
function validEncrypted(original){
  return !!original&&typeof original.iv==='string'&&/^[A-Za-z0-9+/]{16}$/.test(original.iv)&&typeof original.ciphertext==='string'&&
    original.ciphertext.length<=MAX_ENCRYPTED&&original.ciphertext.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(original.ciphertext);
}
module.exports={init,validOriginal,writeProfile,readProfile,validEncrypted};
