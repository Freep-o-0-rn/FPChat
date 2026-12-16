/* Cooperating tabs use one origin-local Web Lock throughout their app lifetime.
 * An isolated profile reader/writer needs exclusive access. No unsafe fallback. */
(() => {
  'use strict';
  const KEY='fpchat:migration:freeze:v1',LOCK='fpchat-profile195';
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
  window.FPProfileLock195=Object.freeze({acquire,freezeRecord,freeze,thaw});
})();
