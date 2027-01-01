/* Build 190 — position persistence and geometry worker of FPScroll173.
   The worker never writes scrollTop: all compensation goes through owner.write.
   Local snapshots contain only room/device-scoped message ids and offsets. */
(function(root){
'use strict';
function compare(a,b){
  const av=Number(a?.positionVersion)||0,bv=Number(b?.positionVersion)||0;
  if(av!==bv)return av>bv?1:-1;
  const aw=String(a?.positionWriter||''),bw=String(b?.positionWriter||'');
  return aw===bw?0:aw>bw?1:-1;
}
function valid(p){return !!p&&(p.atBottom===true||Number.isSafeInteger(p.anchorMessageId)&&p.anchorMessageId>0);}
function choose(local,remote){return valid(local)&&(!valid(remote)||compare(local,remote)>=0)?local:valid(remote)?remote:null;}
function create(owner,deps){
  const {storage,request,now=Date.now,delay=setTimeout,cancel=clearTimeout,writer,rows,isCurrent,isBottom,shouldSync=()=>true,idOf=n=>Number(n.dataset.messageId)}=deps;
  let active=null,clock=0,epoch=0;
  const memory=new Map(),pending=new Map(),timers=new Map(),inFlight=new Map();
  const key=(room,device)=>'fpchat:scroll190:'+encodeURIComponent(room)+':'+encodeURIComponent(device);
  function read(k){let disk=null;try{disk=JSON.parse(storage.getItem(k)||'null');}catch{}return choose(memory.get(k),disk);}
  function save(k,p){const last=read(k);if(last&&compare(last,p)>0)return last;memory.set(k,p);try{storage.setItem(k,JSON.stringify(p));}catch{}return p;}
  function cancelTimer(k){if(timers.has(k)){cancel(timers.get(k));timers.delete(k);}}
  function select(room,device,remote){const k=key(room,device),p=choose(read(k),remote);if(p){clock=Math.max(clock,Number(p.positionVersion)||0);save(k,p);if(shouldSync(room)&&Number(p.positionVersion)>0&&compare(p,remote)>0){pending.set(k,{room,device,p});queue(k);}}return p;}
  function queue(k){cancelTimer(k);timers.set(k,delay(()=>{timers.delete(k);void sync(k);},400));}
  async function sync(k,keepalive=false){
    cancelTimer(k);const item=pending.get(k);if(!item)return;
    const newest=read(k);if(newest&&compare(newest,item.p)>0){pending.delete(k);return;}
    if(inFlight.get(k)===item)return;
    inFlight.set(k,item);
    try{
      const response=await request(item.room,item.device,item.p,keepalive);
      if(!response?.ok)return;
      const data=await response.json();
      if(data.viewState)save(k,data.viewState);
      if(pending.get(k)===item)pending.delete(k);
    }catch{}finally{if(inFlight.get(k)===item)inFlight.delete(k);}
  }
  function retry(){for(const k of pending.keys())void sync(k);}
  function snapshots(box){
    const rect=box.getBoundingClientRect();
    const all=rows(box).filter(n=>Number.isSafeInteger(idOf(n))&&idOf(n)>0);
    let lo=0,hi=all.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(all[mid].getBoundingClientRect().bottom>rect.top)hi=mid;else lo=mid+1;}
    const first=Math.min(lo,Math.max(0,all.length-1));
    const candidates=[...all.slice(first,first+4),...all.slice(Math.max(0,first-1),first)];
    return candidates.map(n=>({id:idOf(n),offset:n.getBoundingClientRect().top-rect.top}));
  }
  function capture(a){a.anchors=snapshots(a.box);a.top=a.box.scrollTop;a.height=a.box.scrollHeight;a.client=a.box.clientHeight;return a;}
  function position(a){if(a.mode==='FOLLOW_BOTTOM'&&isBottom(a.box))return {atBottom:true,anchorMessageId:null,anchorOffsetPx:0};const x=a.anchors[0];return x?{atBottom:false,anchorMessageId:x.id,anchorOffsetPx:Math.round(x.offset)}:null;}
  function commit(a){
    if(!a?.dirty||!isCurrent(a.box,a.room))return;
    const pos=position(a);if(!valid(pos))return;
    const prev=read(a.key);
    if(prev&&prev.atBottom===pos.atBottom&&prev.anchorMessageId===pos.anchorMessageId&&prev.anchorOffsetPx===pos.anchorOffsetPx){a.dirty=false;return;}
    clock=Math.max(Math.floor(now()*1000),clock+1,(Number(prev?.positionVersion)||0)+1);
    const p={...pos,positionVersion:clock,positionWriter:writer};
    const selected=save(a.key,p);a.dirty=false;
    if(compare(selected,p)!==0||!shouldSync(a.room))return;
    pending.set(a.key,{room:a.room,device:a.device,p});queue(a.key);
  }
  // A raw/native scroll without a known gesture can update the live view,
  // but must not create a persisted user checkpoint. Layout clamping is not
  // a new navigation. The last measured geometry distinguishes the two.
  function geometryChanged(a){return a.height!==a.box.scrollHeight||a.client!==a.box.clientHeight;}
  function adoptExternal(a){
    if(Math.abs(a.top-a.box.scrollTop)<=0.5)return false;
    const max=Math.max(0,a.box.scrollHeight-a.box.clientHeight);
    if(geometryChanged(a)&&Math.abs(a.box.scrollTop-Math.min(a.top,max))<=1)return false;
    capture(a);a.mode=isBottom(a.box)?'FOLLOW_BOTTOM':'READ_HISTORY';return true;
  }
  function stopSettle(a){if(a.settle!=null){cancel(a.settle);a.settle=null;}}
  function settle(a){
    stopSettle(a);
    if(a.pressed)return;
    a.settle=delay(()=>{if(active!==a||a.pressed)return;a.settle=null;const wasNavigating=a.navigation;a.interacting=false;a.navigation=false;if(wasNavigating){capture(a);a.mode=isBottom(a.box)?'FOLLOW_BOTTOM':'READ_HISTORY';}else compensate(a);if(a.dirty)commit(a);},180);
  }
  function userStart(a,pressed=false){
    if(active!==a||!isCurrent(a.box,a.room))return;
    if(a.navigation){a.navigation=false;epoch++;owner.write(a.box,a.box.scrollTop,'auto');}
    if(!a.interacting)epoch++;a.interacting=true;a.pressed=pressed||a.pressed;a.expected=null;stopSettle(a);if(!a.pressed)settle(a);
  }
  function userEnd(a){if(active!==a)return;a.pressed=false;if(a.interacting)settle(a);}
  function onScroll(a){
    if(active!==a||!isCurrent(a.box,a.room))return;
    if(a.expected!==null&&Math.abs(a.expected-a.box.scrollTop)<=1){a.expected=null;return;}
    if(a.interacting||a.navigation){if(Math.abs(a.top-a.box.scrollTop)>0.5||a.navigation){const clamped=!a.navigation&&geometryChanged(a)&&Math.abs(a.box.scrollTop-Math.min(a.top,Math.max(0,a.box.scrollHeight-a.box.clientHeight)))<=1;if(!clamped){capture(a);a.mode=isBottom(a.box)?'FOLLOW_BOTTOM':'READ_HISTORY';a.dirty=true;}}settle(a);}else if(!adoptExternal(a)&&geometryChanged(a))compensate(a);
  }
  function afterWrite(box,behavior,reason='position'){
    const a=active;if(!a||a.box!==box)return;
    if(behavior==='smooth'){if(a.navigation)settle(a);return;}
    a.expected=box.scrollTop;capture(a);
    if(reason!=='layout')a.mode=isBottom(box)?'FOLLOW_BOTTOM':'READ_HISTORY';
  }
  function compensate(a){
    if(active!==a||!isCurrent(a.box,a.room)||owner.isOpening()||a.navigation)return;
    // Defer layout corrections while momentum is active; preserve the last
    // measured user anchor until settle rather than replacing it with shifted content.
    if(a.interacting)return;
    if(adoptExternal(a))return;
    if(a.mode==='FOLLOW_BOTTOM'&&!deps.hasNewer()){if(Math.abs(a.box.scrollTop-Math.max(0,a.box.scrollHeight-a.box.clientHeight))>0.5)owner.write(a.box,a.box.scrollHeight,'auto','layout');else capture(a);return;}
    const rect=a.box.getBoundingClientRect();
    const all=rows(a.box);
    let match=null,node=null;
    for(const candidate of a.anchors){const found=all.find(n=>idOf(n)===candidate.id);if(found){match=candidate;node=found;break;}}
    if(node){const delta=node.getBoundingClientRect().top-rect.top-match.offset;if(Math.abs(delta)>0.5)owner.write(a.box,a.box.scrollTop+delta,'auto','layout');else capture(a);}
    else capture(a);
  }
  function attach(box,room,device){
    detach();const a={box,room,device,key:key(room,device),mode:isBottom(box)?'FOLLOW_BOTTOM':'READ_HISTORY',anchors:[],top:box.scrollTop,dirty:false,interacting:false,navigation:false,pressed:false,expected:null,settle:null,clean:[]};active=a;capture(a);
    const listen=(target,type,fn,opts)=>{target.addEventListener(type,fn,opts);a.clean.push(()=>target.removeEventListener(type,fn,opts));};
    const passive={passive:true,capture:true};
    listen(box,'wheel',()=>userStart(a),passive);
    listen(box,'pointerdown',e=>{if(e.pointerType==='mouse'&&e.target===box)userStart(a,true);},passive);
    listen(box,'touchstart',e=>{if(e.touches.length===1)userStart(a,true);},passive);
    listen(box,'touchend',e=>{if(!e.touches.length)userEnd(a);},passive);
    listen(box,'touchcancel',()=>userEnd(a),passive);
    listen(deps.eventRoot,'pointerup',e=>{if(e.pointerType==='mouse')userEnd(a);},passive);
    listen(deps.eventRoot,'pointercancel',e=>{if(e.pointerType==='mouse')userEnd(a);},passive);
    listen(deps.eventRoot,'keydown',e=>{
      if(!['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key)||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey)return;
      const t=e.target;if(t?.closest?.('input,textarea,button,select,[contenteditable],dialog'))return;
      if(t===box||box.contains(t)||t===deps.documentBody)userStart(a);
    },passive);
    listen(box,'scroll',()=>onScroll(a),{passive:true});
    listen(box,'scrollend',()=>{if(!a.pressed&&(a.interacting||a.navigation))settle(a);},{passive:true});
    // Resize only mounted rows and the viewport. Mutations observe row membership,
    // not text nodes or attributes, so a reaction repaint cannot create a loop.
    let observed=new Set();
    const ro=deps.ResizeObserver?new deps.ResizeObserver(()=>compensate(a)):null;
    function rebind(){if(active!==a)return;const next=new Set([box,...Array.from(box.children||[])]);for(const n of observed)if(!next.has(n))ro?.unobserve(n);for(const n of next)if(!observed.has(n))ro?.observe(n);observed=next;compensate(a);}
    const mo=deps.MutationObserver?new deps.MutationObserver(rebind):null;
    mo?.observe(box,{childList:true});rebind();
    a.clean.push(()=>{ro?.disconnect();mo?.disconnect();observed.clear();});
  }
  function flush(keepalive=false){const a=active;if(!a)return;if(a.dirty&&!a.navigation){if(!a.pressed){stopSettle(a);a.interacting=false;compensate(a);}commit(a);}void sync(a.key,keepalive);}
  function detach(){const a=active;if(!a)return;flush(true);stopSettle(a);a.clean.forEach(fn=>fn());active=null;epoch++;}
  function navigate(box){const a=active;if(!a||a.box!==box)return null;if(a.dirty&&!a.navigation)commit(a);stopSettle(a);a.interacting=false;a.pressed=false;a.navigation=true;a.expected=null;a.dirty=false;return ++epoch;}
  function cancelNavigation(box,ticket=epoch){const a=active;if(!a||a.box!==box||ticket!==epoch||!a.navigation)return;stopSettle(a);a.navigation=false;a.dirty=false;epoch++;capture(a);a.mode=isBottom(box)?'FOLLOW_BOTTOM':'READ_HISTORY';}
  function finishNavigation(box,ticket=epoch){const a=active;if(!a||a.box!==box||!a.navigation||ticket!==epoch)return;stopSettle(a);a.navigation=false;capture(a);a.mode=isBottom(box)?'FOLLOW_BOTTOM':'READ_HISTORY';a.dirty=true;commit(a);}
  function beforeMutation(box){const a=active;if(!a||a.box!==box||a.navigation)return;adoptExternal(a);}
  return {select,attach,detach,flush,retry,afterWrite,beforeMutation,navigate,finishNavigation,cancelNavigation,ticket:()=>epoch,navigation:()=>!!active?.navigation,mode:()=>active?.mode||null,interacting:()=>!!active?.interacting,refresh:()=>{if(active)compensate(active);},debug:()=>active?{mode:active.mode,dirty:active.dirty,anchors:active.anchors.map(x=>({...x}))}:null};
}
const api={create,compare,choose};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FPScrollState190=Object.freeze(api);
})(typeof window!=='undefined'?window:globalThis);
