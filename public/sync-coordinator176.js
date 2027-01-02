/* One trigger path for explicit refresh, resume and reconnect. The existing
   room/group transports, access checks, cursors and single-flight workers
   remain responsible for their own data. No new socket, timer or history owner. */
(() => {
  if (window.FPSyncCoordinator176) return;

  const groups=()=>window.FPGroups230;
  async function room(roomId,deviceId,current=()=>true){
    if(!current())return false;
    const history=await syncRoomAfterReconnect(roomId,deviceId);
    if(history!==true||!current())return false;
    const actions=await window.FPMessageActions206?.syncRoom(roomId,deviceId);
    return history===true&&actions!==false&&current();
  }
  async function refreshConversation(target){
    if(!target?.current?.()||document.visibilityState!=='visible'||navigator.onLine===false)return false;
    const desired=getSessionDeviceId()||target.deviceId;
    if(desired&&(state.ws?.readyState!==WebSocket.OPEN||state.ws?.deviceId!==desired))
      void ensureWsConnected(desired).catch(()=>false);
    try{
      const result=target.kind==='group'?await groups()?.syncCurrent(target.id,{catalog:true}):
        target.kind==='room'?await room(target.id,target.deviceId,target.current):false;
      if(result!==true||!target.current())return false;
      if(target.kind==='room'){
      if(state.ws?.readyState===WebSocket.OPEN)flushPendingReads(target.id,target.deviceId);
      await window.FPMessagePins230?.refresh();
      if(!target.current())return false;
      await window.FPScheduled193?.refresh();
      if(!target.current())return false;
    }
      return result===true;
    }catch{return false;}
  }
  async function refreshGroups(){
    const api=groups();
    if(!api?.enabled())return null;
    try{return {ok:await api.refresh()===true};}catch{return {ok:false};}
  }
  async function recoverGroups(){
    const api=groups();
    if(!api?.enabled()||document.visibilityState!=='visible')return true;
    const id=api.activeId();
    const [catalog,thread]=await Promise.all([refreshGroups(),id?api.syncCurrent(id):true]);
    return catalog?.ok!==false&&thread!==false;
  }
  async function syncAfterReconnect(deviceId) {
    const [rooms,group]=await Promise.all([syncAllRoomsAfterReconnect(deviceId),recoverGroups()]);
    return rooms!==false&&group;
  }
  async function syncAfterResume() {
    // Rooms with an existing socket still recover mutations and new history;
    // groups-only sessions also enter this path.
    const [rooms,group]=await Promise.all([startAppSessionSync({resume:true}),recoverGroups()]);
    return rooms!==false&&group;
  }

  window.FPSyncCoordinator176 = Object.freeze({room,refreshConversation,refreshGroups,syncAfterReconnect,syncAfterResume});

  try {
    window.FPRuntime?.registerOwner?.('sync-coordinator176', {
      role: 'sync-trigger-coordinator',
      mode: 'thin-adapter',
      workers: 'app.js syncAllRoomsAfterReconnect + startAppSessionSync + FPGroups230'
    });
  } catch {}
})();
