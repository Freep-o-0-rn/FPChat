'use strict';
(() => {
  const C=window.FPLocationContract194;
  if(!C||window.FPLocation194)return;
  const records=new WeakMap(), sessions=new Map();
  let roomFeed=null,roomMap=null,fullMap=null,feedSequence=0,feedTimer=null;
  const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
  function btn(text,fn){const b=el('button','fp-loc-btn194',text);b.type='button';b.onclick=e=>{e.stopPropagation();fn();};return b;}
  function context(roomId){
    const view=captureRoomView170(),deviceId=STORAGE.get(STORAGE.roomState(roomId))?.deviceId;
    if(view.roomId!==roomId||!deviceId||!isRoomViewCurrent170(view))throw Error('Чат недоступен');
    return {roomId,view,deviceId};
  }
  const current=ctx=>isRoomViewCurrent170(ctx.view);
  const sessionKey=(ctx,id)=>ctx.roomId+':'+id;
  async function api(ctx,id,method='GET',body={},signal){
    const url='/api/rooms/'+encodeURIComponent(ctx.roomId)+(id?'/messages/'+id+'/location':'/locations');
    const response=await fetch(url+(method==='GET'?'?deviceId='+encodeURIComponent(ctx.deviceId):''),{
      method,cache:'no-store',signal,headers:method==='GET'?undefined:{'Content-Type':'application/json'},body:method==='GET'?undefined:JSON.stringify({...body,deviceId:ctx.deviceId})
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw Object.assign(Error(data?.code||'Нет соединения'),{status:response.status,code:data?.code});
    return data;
  }
  async function enc(ctx,point){const key=await getRoomKey(ctx.roomId);if(!key)throw Error('Ключ чата недоступен');return encryptText(JSON.stringify(C.position(point)),key);}
  async function dec(ctx,p){const key=await getRoomKey(ctx.roomId);if(!key)throw Error('Ключ чата недоступен');return C.position(JSON.parse(await decryptText(p.iv,p.ciphertext,key)));}
  function gps(){return new Promise((resolve,reject)=>{
    if(!navigator.geolocation)return reject(Error('Геолокация недоступна'));
    navigator.geolocation.getCurrentPosition(p=>{try{resolve(C.position(p.coords));}catch(e){reject(e);}},()=>reject(Error('Не удалось определить местоположение. Проверьте разрешение.')),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  });}
  function mapFrame(host,initial,selectable,onSelect,signal){
    const f=el('iframe','fp-loc-map194');f.title='Карта OpenFreeMap';f.setAttribute('sandbox','allow-scripts');f.referrerPolicy='no-referrer';
    const token=crypto.randomUUID();let point=initial,people=null,closed=false,ready=false;
    const send=(type,extra)=>{if(!closed)f.contentWindow?.postMessage({scope:'fp-location-map194',token,type,...extra},'*');};
    const listener=e=>{
      if(e.source!==f.contentWindow||e.origin!=='null'||e.data?.scope!=='fp-location-map194')return;
      if(e.data.type==='ready'){ready=true;send('init',{point,people,selectable,dark:document.documentElement.dataset.theme?document.documentElement.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches});}
      else if(e.data.token===token&&e.data.type==='selected'&&selectable){try{point=C.position(e.data.point);onSelect(point);}catch{}}
    };
    function destroy(){if(closed)return;closed=true;window.removeEventListener('message',listener);signal?.removeEventListener('abort',destroy);observer.disconnect();f.remove();}
    const observer=new MutationObserver(()=>{if(!f.isConnected)destroy();});
    window.addEventListener('message',listener);signal?.addEventListener('abort',destroy,{once:true});
    f.src='/location-map194.html?v=194';host.append(f);observer.observe(document.body,{childList:true,subtree:true});
    return {setPoint(p,recenter=false){point=p;if(ready)send('point',{point:p,recenter});},setPeople(list,fit=false){people=list;if(ready)send('people',{people,fit});},destroy};
  }
  function durationPicker(host,changed){
    let h=1,m=0,locked=false;
    const wrap=el('div','fp-loc-wheels194');
    function wheel(name,max,start,commit){
      const col=el('div','fp-loc-wheel-col194'),label=el('span','',name),w=el('div','fp-loc-wheel194');
      w.tabIndex=0;w.setAttribute('role','spinbutton');w.setAttribute('aria-label',name);w.setAttribute('aria-valuemin','0');w.setAttribute('aria-valuemax',String(max));w.setAttribute('aria-valuenow',String(start));
      let timer;const height=38;
      for(let i=0;i<=max;i++){const n=el('div','fp-loc-wheel-item194',String(i).padStart(2,'0'));n.onclick=()=>{w.scrollTop=i*height;commit(i);};w.append(n);}
      function finish(){if(locked||!w.isConnected)return;const i=Math.max(0,Math.min(max,Math.round(w.scrollTop/height)));w.setAttribute('aria-valuenow',String(i));commit(i);}
      w.addEventListener('scroll',()=>{clearTimeout(timer);timer=setTimeout(finish,100);},{passive:true});
      w.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const i=Math.max(0,Math.min(max,e.key==='Home'?0:e.key==='End'?max:Math.round(w.scrollTop/height)+(e.key==='ArrowDown'?1:-1)));w.scrollTop=i*height;commit(i);});
      col.append(label,w);wrap.append(col);requestAnimationFrame(()=>{w.scrollTop=start*height;});
      return i=>{w.setAttribute('aria-valuenow',String(i));if(Math.round(w.scrollTop/height)!==i)w.scrollTop=i*height;};
    }
    function normalize(){if(locked)return;locked=true;if(h===24)m=0;if(h===0&&m===0)m=1;setH(h);setM(m);locked=false;changed(h*60+m);}
    const setH=wheel('Часы',24,1,n=>{h=n;normalize();});
    const setM=wheel('Минуты',59,0,n=>{m=n;normalize();});
    host.append(wrap);changed(60);
  }
  function durationControls(host,changed,options=[15,30,60]){
    let custom=60;
    const opts=el('div','fp-loc-options194'),wheelHost=el('div','fp-loc-custom194');wheelHost.hidden=true;
    const name='loc-'+crypto.randomUUID();
    for(const v of [...options,'custom']){
      const l=el('label','fp-loc-option194'),i=el('input');i.type='radio';i.name=name;i.value=v;i.checked=v===options[0];
      l.append(i,document.createTextNode(v==='custom'?'Указать своё время':v===60?'1 час':v+' мин.'));
      i.onchange=()=>{if(!i.checked)return;wheelHost.hidden=v!=='custom';changed(v==='custom'?custom:v);if(v==='custom'&&!wheelHost.firstChild)durationPicker(wheelHost,n=>{custom=n;if(i.checked)changed(n);});};opts.append(l);
    }
    host.append(opts,wheelHost);changed(options[0]);
  }
  function modal(ctx,title,build,{fullscreen=false}={}){
    if(!current(ctx))return;
    document.activeElement?.blur?.();
    const d=el('dialog','fp-loc-dialog194'),panel=el('div','fp-loc-panel194'),head=el('div','fp-loc-head194'),err=el('div','fp-loc-error194');
    if(fullscreen)d.classList.add('fp-loc-fullscreen194');
    d.setAttribute('aria-label',title);
    const ctl=new AbortController();let release,closed=false;
    function close(){if(closed)return;closed=true;ctl.abort();ctx.view.context?.signal?.removeEventListener('abort',close);release?.();if(d.open)d.close();d.remove();}
    const dismiss=btn(fullscreen?'‹':'✕',close);dismiss.classList.add('fp-loc-dismiss194');dismiss.setAttribute('aria-label','Закрыть');
    head.append(el('strong','',title),dismiss);panel.append(head);err.setAttribute('role','alert');d.append(panel);document.body.append(d);
    d.addEventListener('cancel',e=>{e.preventDefault();close();});d.addEventListener('close',close,{once:true});ctx.view.context?.signal?.addEventListener('abort',close,{once:true});
    build(panel,err,close,ctl.signal,d);panel.append(err);
    try{d.showModal();release=window.FPLayer173?.claim?.('modal','location194-'+crypto.randomUUID());}catch(e){close();throw e;}
  }
  function create(roomId){
    let ctx;try{ctx=context(roomId);}catch{return;}
    modal(ctx,'Геолокация',(panel,err,close,signal)=>{
      let p=null,minutes=15,live=false,busy=false,frame=null;
      const info=el('small','','Выберите точку или определите своё местоположение.'),mapHost=el('div'),durationHost=el('div');durationHost.hidden=true;
      const submit=btn('Отправить точку',()=>void send());submit.disabled=true;
      function picked(value){p=value;info.textContent='Точка: '+p.latitude.toFixed(5)+', '+p.longitude.toFixed(5);submit.disabled=busy||(!live&&!p);}
      const locate=btn('Моё местоположение',async()=>{locate.disabled=true;err.textContent='';try{const v=await gps();if(signal.aborted)return;picked(v);info.textContent+=' · точность около '+Math.round(v.accuracy)+' м';frame?.setPoint(v,true);}catch(e){if(!signal.aborted)err.textContent=e.message;}finally{locate.disabled=false;}});
      const mapBtn=btn('Выбрать на карте',()=>{if(frame)return;frame=mapFrame(mapHost,p,true,picked,signal);mapBtn.hidden=true;});locate.classList.add('fp-loc-secondary194');mapBtn.classList.add('fp-loc-secondary194');
      const modes=el('div','fp-loc-options194');
      for(const [isLive,label] of [[false,'Отправить точку'],[true,'Транслировать геопозицию']]){
        const l=el('label','fp-loc-option194'),i=el('input');i.type='radio';i.name='mode-'+roomId;i.checked=!isLive;l.append(i,document.createTextNode(label));i.onchange=()=>{if(!i.checked)return;live=isLive;durationHost.hidden=!live;mapBtn.hidden=live||!!frame;submit.textContent=live?'Начать трансляцию':'Отправить точку';submit.disabled=busy||(!live&&!p);};modes.append(l);
      }
      durationControls(durationHost,n=>{minutes=n;});
      const privacy=el('small','','Карта загружается только по вашему действию. OpenFreeMap может видеть IP и область просмотра. Фоновая трансляция в PWA не гарантируется.');
      panel.append(modes,locate,mapBtn,mapHost,info,durationHost,privacy,submit);
      const clientMessageId=crypto.randomUUID();
      async function send(){
        if(busy||signal.aborted)return;busy=true;submit.disabled=true;err.textContent='';
        try{
          const type=live?'live_location':'location',point=live?await gps():p;
          const duration=live?C.duration(minutes):null;
          if(signal.aborted||!current(ctx))return;
          const key=await getRoomKey(ctx.roomId);if(!key)throw Error('Ключ чата недоступен');
          const body={type,minutes:duration,clientMessageId,title:await encryptText(live?'Трансляция геопозиции':'Геолокация',key),point:await enc(ctx,point)};
          if(signal.aborted||!current(ctx))return;
          const result=await api(ctx,null,'POST',body);
          if(type==='live_location'){
            if(signal.aborted||!current(ctx)){await api(ctx,result.location.messageId,'PATCH',{op:'stop',revision:result.location.revision}).catch(()=>{});return;}
            start(ctx,result.location);
          }
          close();
          if(current(ctx)){await processStableIncomingMessage(ctx.roomId,result.message,ctx.deviceId,{notify:false});if(current(ctx))window.FPScroll173?.navigateBottom(document.getElementById('messages'));}
        }catch(e){if(!signal.aborted)err.textContent=e.message||'Не удалось отправить';}
        finally{busy=false;submit.disabled=!live&&!p;}
      }
    });
  }
  function clearWatch(s){if(s.watch!=null){navigator.geolocation.clearWatch(s.watch);s.watch=null;}clearTimeout(s.timer);}
  function finish(s){s.stopping=true;s.latest=null;clearWatch(s);sessions.delete(sessionKey(s.ctx,s.id));refreshMounted(s.id);}
  async function stop(s){
    if(s.stopPending)return;s.stopPending=true;s.stopping=true;s.latest=null;clearWatch(s);
    try{await s.inflight;let result=await api(s.ctx,s.id,'GET');if(result.location.status==='active'){try{result=await api(s.ctx,s.id,'PATCH',{op:'stop',revision:result.location.revision});}catch(e){if(e.code!=='LOCATION_REVISION_CONFLICT')throw e;result=await api(s.ctx,s.id,'GET');await api(s.ctx,s.id,'PATCH',{op:'stop',revision:result.location.revision});}}finish(s);}
    catch(e){s.error='Передача остановлена на устройстве; серверное подтверждение не получено. Повторите остановку.';paintActive();}finally{s.stopPending=false;}
  }
  function start(ctx,data){
    const id=data.messageId,k=sessionKey(ctx,id);if(sessions.has(k)||data.status!=='active')return;
    const s={ctx,id,data,watch:null,inflight:null,last:0,latest:null,stopping:false,error:'',timer:null};sessions.set(k,s);
    function tick(){
      if(s.stopping)return;
      if(STORAGE.get(STORAGE.roomState(ctx.roomId))?.deviceId!==ctx.deviceId||Date.now()>=s.data.expiresAt+s.offset){finish(s);return;}
      if(s.latest&&!s.inflight&&Date.now()-s.last>=5000){
        const p=s.latest;s.latest=null;s.last=Date.now();
        s.inflight=(async()=>{
          try{
            const point=await enc(ctx,p);if(s.stopping)return;
            const r=await api(ctx,id,'PATCH',{op:'update',revision:s.data.revision,point});
            s.data=r.location;s.offset=Date.now()-r.location.serverTime;s.error='';
            if(s.data.status!=='active')finish(s);
          }catch(e){
            if(e.status===403||e.status===404||e.code==='LOCATION_INACTIVE'){finish(s);return;}
            if(e.code==='LOCATION_REVISION_CONFLICT'){try{const r=await api(ctx,id,'GET');s.data=r.location;s.offset=Date.now()-r.location.serverTime;if(s.data.status!=='active')finish(s);}catch{}}
            else s.error='Нет связи: точка не обновлена';
          }finally{s.inflight=null;paintActive();}
        })();
      }
      if(sessions.has(k))s.timer=setTimeout(tick,1000);
    }
    s.offset=Date.now()-data.serverTime;
    try{s.watch=navigator.geolocation.watchPosition(v=>{if(!s.stopping){try{s.latest=C.position(v.coords);}catch{}}},error=>{s.error='Геопозиция недоступна';if(error?.code===1){void stop(s);return;}paintActive();},{enableHighAccuracy:true,maximumAge:0,timeout:15000});}catch{void stop(s);}
    tick();paintActive();
  }
  function paintActive(){
    const header=document.querySelector('.chat-view .chat-header');
    let bar=document.getElementById('fp-location-active194');
    const active=[...sessions.values()];
    const people=roomFeed?.ctx.roomId===state.roomId?roomFeed.items:[];
    if(!header||(!active.length&&!people.length)){bar?.remove();return;}
    if(!bar){bar=el('div','fp-loc-active194');bar.id='fp-location-active194';header.after(bar);}
    const count=Math.max(active.filter(s=>s.ctx.roomId===state.roomId).length,people.length);
    const signature=JSON.stringify([state.roomId,count,active.map(s=>[s.id,s.ctx.roomId,s.error])]);if(bar.dataset.signature===signature)return;bar.dataset.signature=signature;
    const title=el('span','fp-loc-live-label194',count?'● Геопозиция · '+count:'● Трансляция в другом чате');
    const open=btn('На карте',()=>openRoomMap(state.roomId));open.classList.add('fp-loc-link194');
    bar.replaceChildren(title);if(count)bar.append(open);
    for(const s of active){
      const stopButton=btn(s.ctx.roomId===state.roomId?'Остановить':'Остановить · '+(state.roomNames[s.ctx.roomId]||'другой чат'),()=>void stop(s));stopButton.classList.add('fp-loc-danger194');
      if(s.error)bar.append(el('small','fp-loc-error194',s.error));
      bar.append(stopButton);
    }
  }
  function queueFeed(){clearTimeout(feedTimer);feedTimer=setTimeout(()=>void refreshFeed(),120);}
  async function refreshFeed(){
    let ctx;try{ctx=context(state.roomId);}catch{roomFeed=null;paintActive();return;}
    const seq=++feedSequence;
    try{
      const r=await api(ctx,null,'GET',{},ctx.view.context?.signal);
      const items=(await Promise.all(r.items.map(async item=>{try{return {...item,...await dec(ctx,item.point),localOffset:Date.now()-r.serverTime};}catch{return null;}}))).filter(Boolean);
      if(seq!==feedSequence||!current(ctx))return;
      roomFeed={ctx,items};paintActive();updateRoomMap();
    }catch(e){if(seq!==feedSequence||!current(ctx))return;
      if(e.status===403||e.status===404){roomFeed=null;updateRoomMap();paintActive();}
      else if(roomMap&&current(roomMap.ctx))roomMap.note.textContent='Нет связи · последние полученные позиции';
    }
  }
  function updateRoomMap(fit=false){
    if(!roomMap||!current(roomMap.ctx))return;
    const now=Date.now(),list=(roomFeed?.ctx.roomId===roomMap.ctx.roomId?roomFeed.items:[]).filter(p=>now-p.localOffset<p.expiresAt);
    const people=list.map(p=>({id:String(p.authorId),name:p.own?'Вы':p.name,own:p.own,latitude:p.latitude,longitude:p.longitude}));
    roomMap.frame.setPeople(people,fit||!roomMap.fitted&&people.length>0);if(people.length)roomMap.fitted=true;
    roomMap.list.replaceChildren(...people.map(p=>el('div','fp-loc-person194',(p.own?'● ':'○ ')+p.name)));
    roomMap.note.textContent=people.length?'Участников на карте: '+people.length:'Нет активных трансляций';
  }
  function openRoomMap(roomId){
    let ctx;try{ctx=context(roomId);}catch{return;}
    if(roomMap&&current(roomMap.ctx))return;
    modal(ctx,'Геопозиции в чате',(panel,err,close,signal)=>{
      const host=el('div','fp-loc-room-map194'),note=el('small','fp-loc-summary194','Загрузка…'),list=el('div','fp-loc-people194');
      const frame=mapFrame(host,null,false,()=>{},signal);
      roomMap={ctx,frame,note,list,fitted:false};
      signal.addEventListener('abort',()=>{if(roomMap?.frame===frame)roomMap=null;},{once:true});
      const fit=btn('Показать всех',()=>updateRoomMap(true));fit.classList.add('fp-loc-secondary194');
      const footer=el('div','fp-loc-full-footer194');footer.append(note,fit,list);
      panel.append(host,footer);updateRoomMap();queueFeed();
    },{fullscreen:true});
  }
  function openPointMap(rec){
    if(!rec.point||!current(rec.ctx)||fullMap)return;
    modal(rec.ctx,rec.data?.type==='live_location'?'Геопозиция':'Местоположение',(panel,err,close,signal)=>{
      const host=el('div','fp-loc-room-map194'),note=el('small','fp-loc-summary194',statusText(rec));
      const frame=mapFrame(host,rec.point,false,()=>{},signal);
      fullMap={rec,frame,note,close};
      signal.addEventListener('abort',()=>{if(fullMap?.frame===frame)fullMap=null;},{once:true});
      const center=btn('К точке',()=>{if(rec.point)frame.setPoint(rec.point,true);});center.classList.add('fp-loc-secondary194');
      const footer=el('div','fp-loc-full-footer194');footer.append(note,center);
      panel.append(host,footer);
      void refresh(rec);
    },{fullscreen:true});
  }
  function formatTime(ms){const t=Math.max(0,Math.ceil(ms/1000));return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(x=>String(x).padStart(2,'0')).join(':');}
  function statusText(rec){const d=rec.data;if(!d)return '';const now=Date.now()-rec.offset;if(d.type==='location')return 'Местоположение';if(d.status!=='active'||now>=d.expiresAt)return 'Трансляция завершена';return '● '+formatTime(d.expiresAt-now)+' · '+(now-d.updatedAt>30000?'Нет свежих данных':'В эфире');}
  function render(rec){
    const d=rec.data;if(!d||!rec.point)return;
    rec.status.textContent=statusText(rec);
    rec.coord.textContent=rec.point.latitude.toFixed(5)+', '+rec.point.longitude.toFixed(5);
    rec.frame?.setPoint(rec.point);
    if(fullMap?.rec===rec){fullMap.frame.setPoint(rec.point);fullMap.note.textContent=statusText(rec);}
    const own=Number(state.me?.id)===Number(d.authorId),active=d.status==='active'&&Date.now()-rec.offset<d.expiresAt;
    const actionState=String(own&&active);if(rec.actionState===actionState)return;rec.actionState=actionState;
    rec.actions.replaceChildren();
    if(own&&active){
      rec.actions.append(btn('Остановить',async()=>{const s=sessions.get(sessionKey(rec.ctx,rec.id));if(s){await stop(s);return;}try{await api(rec.ctx,rec.id,'PATCH',{op:'stop',revision:rec.data.revision});await refresh(rec);}catch(e){rec.status.textContent=e.message;}}));
      rec.actions.append(btn('Продлить',()=>modal(rec.ctx,'Продлить трансляцию',(panel,err,close)=>{
        let minutes=60;durationControls(panel,n=>{minutes=n;},[60,120,240]);
        panel.append(btn('Продлить',async()=>{try{const r=await api(rec.ctx,rec.id,'PATCH',{op:'extend',minutes,revision:rec.data.revision});const s=sessions.get(sessionKey(rec.ctx,rec.id));if(s){s.data=r.location;s.offset=Date.now()-r.location.serverTime;}close();await refresh(rec);}catch(e){err.textContent=e.message;}}));
      })));
    }
  }
  async function refresh(rec){
    if(!current(rec.ctx))return;const ticket=++rec.ticket;
    try{
      const r=await api(rec.ctx,rec.id,'GET',{},rec.ctx.view.context?.signal),p=await dec(rec.ctx,r.location.point);
      if(ticket!==rec.ticket||!current(rec.ctx))return;
      rec.data=r.location;rec.offset=Date.now()-r.location.serverTime;rec.point=p;render(rec);
    }catch(e){if(ticket===rec.ticket&&current(rec.ctx)){rec.status.textContent='Геопозиция недоступна';if(e.status===403||e.status===404){rec.data=null;rec.point=null;rec.coord.textContent='';rec.frame?.destroy();rec.frame=null;rec.actions.replaceChildren();rec.actionState=null;if(fullMap?.rec===rec)fullMap.close();}}}
  }
  function mount(row,roomId,message){
    if(!['location','live_location'].includes(message.type))return;
    let ctx;try{ctx=context(roomId);}catch{return;}
    const bubble=row.querySelector('.bubble');if(!bubble)return;
    const root=el('div','fp-location194'),status=el('small','fp-loc-summary194','Загрузка…'),coord=el('small','fp-loc-coord194'),host=el('div'),actions=el('div','fp-loc-actions194');
    row.classList.add('fp-loc-message194');
    const rec={root,ctx,id:Number(message.id),status,coord,actions,data:null,point:null,frame:null,ticket:0,offset:0};
    const show=btn('Открыть карту',()=>{if(rec.frame){rec.frame.destroy();rec.frame=null;show.textContent='Открыть карту';return;}if(!rec.point)return;rec.frame=mapFrame(host,rec.point,false,()=>{},ctx.view.context?.signal);show.textContent='Закрыть карту';});
    show.classList.add('fp-loc-map-link194');
    const expand=btn('На весь экран',()=>openPointMap(rec));expand.classList.add('fp-loc-expand194');expand.setAttribute('aria-label','Развернуть карту на весь экран');
    const controls=el('div','fp-loc-map-controls194');controls.append(show,expand);
    const head=el('div','fp-loc-card-head194'),symbol=el('span','fp-loc-symbol194',message.type==='live_location'?'◉':'⌖'),details=el('div','fp-loc-card-details194');
    details.append(el('strong','',message.type==='live_location'?'Геопозиция в эфире':'Местоположение'),status,coord);head.append(symbol,details);
    root.append(head,controls,host,actions);for(const e of ['click','pointerdown','touchstart','contextmenu'])root.addEventListener(e,x=>x.stopPropagation());
    bubble.insertBefore(root,bubble.querySelector('.meta'));records.set(root,rec);void refresh(rec);if(message.type==='live_location')queueFeed();
  }
  function refreshMounted(id=null){const targets=new Set();document.querySelectorAll('.fp-location194').forEach(root=>{const rec=records.get(root);if(rec)targets.add(rec);});if(fullMap)targets.add(fullMap.rec);for(const rec of targets)if(!id||rec.id===Number(id))void refresh(rec);paintActive();}
  function ingest(p){if(p?.type!=='location:update')return false;if(p.roomId===state.roomId){refreshMounted(p.messageId);queueFeed();}return true;}
  setInterval(()=>{document.querySelectorAll('.fp-location194').forEach(root=>{const rec=records.get(root);if(rec?.data){const next=statusText(rec);if(next!==rec.status.textContent)rec.status.textContent=next;if(rec.data.status==='active'&&Date.now()-rec.offset>=rec.data.expiresAt){rec.actions.replaceChildren();rec.actionState=null;}}});if(sessions.size||document.getElementById('fp-location-active194'))paintActive();},1000);
  let lastRoom=null,lastFeed=0,lastFullRefresh=0;
  setInterval(()=>{if(fullMap){const rec=fullMap.rec;if(!current(rec.ctx))fullMap.close();else{fullMap.note.textContent=statusText(rec);if(rec.data?.status==='active'&&!document.hidden&&Date.now()-lastFullRefresh>=5000){lastFullRefresh=Date.now();void refresh(rec);}}}const room=state.roomId;if(room!==lastRoom){lastRoom=room;roomFeed=null;feedSequence++;paintActive();queueFeed();}else if(room&&!document.hidden&&Date.now()-lastFeed>=5000&&(roomMap||roomFeed?.items.length||sessions.size)){lastFeed=Date.now();queueFeed();}},1000);
  window.addEventListener('pagehide',()=>{for(const s of sessions.values()){s.stopping=true;s.latest=null;clearWatch(s);}sessions.clear();});
  window.addEventListener('online',()=>{refreshMounted();queueFeed();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshMounted();queueFeed();}});
  window.FPLocation194=Object.freeze({create,mount,ingest,refreshMounted,back(){const dialogs=document.querySelectorAll('.fp-loc-dialog194[open]');const d=dialogs[dialogs.length-1];if(!d)return false;d.close();return true;}});
})();
