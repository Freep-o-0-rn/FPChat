/* Cooperating tabs use one origin-local Web Lock throughout their app lifetime.
 * An isolated profile reader/writer needs exclusive access. No unsafe fallback. */
(() => {
  'use strict';
  const KEY='fpchat:migration:freeze:v1',LOCK='fpchat-profile195',FLOW='fpchat:migration:flow:v1';
  let held=null,release=null;
  function freezeRecord(){
    try{
      const value=JSON.parse(localStorage.getItem(KEY)||'null');
      if(value?.flow&&Number.isFinite(value.until)&&value.until>Date.now())return value;
      if(value)localStorage.removeItem(KEY);
    }catch{}
    return null;
  }
  function freeze(flow,until){
    const old=freezeRecord();
    if(old&&old.flow!==flow)throw Error('OTHER_TRANSFER_ACTIVE');
    localStorage.setItem(KEY,JSON.stringify({flow,until}));
  }
  function thaw(flow){if(freezeRecord()?.flow===flow)localStorage.removeItem(KEY);}
  // Only the existing profile lock owner persists resumable, origin-local
  // capabilities. They are not part of the exported profile.
  function readTransfer(){
    try{
      const value=JSON.parse(localStorage.getItem(FLOW)||'null');
      if(value&&Number.isFinite(value.validUntil)&&value.validUntil>Date.now())return value;
      if(value)localStorage.removeItem(FLOW);
    }catch{}
    return null;
  }
  function saveTransfer(value){
    if(held!=='exclusive')throw Error('PROFILE_BUSY');
    const receipt=value.phase==='imported'||value.role==='from'&&value.phase==='send';
    localStorage.setItem(FLOW,JSON.stringify({...value,validUntil:Date.now()+(receipt?48*60*60*1000:10*60*1000)}));
  }
  function clearTransfer(){
    if(held!=='exclusive')throw Error('PROFILE_BUSY');
    localStorage.removeItem(FLOW);
  }
  async function acquire(mode){
    if(held)return held===mode;
    if(!navigator.locks)return mode==='shared'; // Regular app stays usable; import fails closed.
    return new Promise(resolve=>{
      navigator.locks.request(LOCK,{mode,ifAvailable:true},lock=>{
        if(!lock){resolve(false);return;}
        held=mode;resolve(true);
        return new Promise(done=>{release=done;});
      }).catch(()=>resolve(false));
    });
  }
  window.addEventListener('pagehide',event=>{if(!event.persisted){release?.();release=null;held=null;}});
  window.addEventListener('pageshow',event=>{if(event.persisted&&!held)location.reload();});
  window.FPProfileLock195=Object.freeze({acquire,freezeRecord,freeze,thaw,readTransfer,saveTransfer,clearTransfer});
})();
