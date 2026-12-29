'use strict';
// The origin descriptor is opaque to the server and encrypted with the DESTINATION room key.
const TYPES=new Set(['text','media','checklist','location','live_location']);
function envelope(value){
  if(value==null)return null;
  const b64=/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  if(typeof value.iv!=='string'||value.iv.length!==16||!b64.test(value.iv)||
     typeof value.ciphertext!=='string'||value.ciphertext.length<24||value.ciphertext.length>8192||!b64.test(value.ciphertext))
    throw Object.assign(Error('FORWARD_ENVELOPE_INVALID'),{status:400,code:'FORWARD_ENVELOPE_INVALID'});
  return {iv:value.iv,ciphertext:value.ciphertext};
}
function write(db,id,meta){if(meta)db.prepare('UPDATE messages SET forward_ciphertext214=?,forward_iv214=? WHERE id=?').run(meta.ciphertext,meta.iv,id);}
function matches(row,meta){return (row.forward_ciphertext214||null)===(meta?.ciphertext||null)&&(row.forward_iv214||null)===(meta?.iv||null);}
function fields(row){return {forward_ciphertext214:row.forward_ciphertext214||null,forward_iv214:row.forward_iv214||null};}
module.exports={TYPES,envelope,write,matches,fields};
