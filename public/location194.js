'use strict';
(() => {
  const C=window.FPLocationContract194;
  if(!C||window.FPLocation194)return;
  const records=new WeakMap(), sessions=new Map();
  let roomFeed=null,roomMap=null,fullMap=null,feedSequence=0,feedTimer=null;
  const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
  function btn(text,fn){const b=el('button','fp-loc-btn194',text);b.type='button';b.onclick=e=>{e.stopPropagation();fn();};return b;}
  const paths={
    pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    live:'M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM7.8 7.8a6 6 0 0 0 0 8.4m8.4 0a6 6 0 0 0 0-8.4M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14',
    map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16',
    target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 2v4m0 12v4M2 12h4m12 0h4m-7.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
    layers:'m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
    expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
    back:'M20 12H4m7-7-7 7 7 7',close:'m6 6 12 12M6 18 18 6',check:'m5 12 4 4L19 6',
    moon:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-9-5v5l3 2',
    send:'M3 4 22 12 3 20l2-8Zm2 8h16'
  };
  function icon(name){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','fp-loc-icon194');path.setAttribute('d',paths[name]);svg.append(path);return svg;
  }

  // Only the display preference lives in the parent. Map frames have opaque origins.
  const themeKey='fpchat:map-theme',themes={auto:'Как в чате',light:'Светлая',dark:'Тёмная'};
  function savedTheme(){
    try{const value=localStorage.getItem(themeKey);if(Object.hasOwn(themes,value))return value;}catch{}
    return 'auto';
  }
  let mapTheme=savedTheme(),pickerId=0;
  function isDark(){
    const chat=document.documentElement.dataset.theme;
    return mapTheme==='auto'?(chat?chat==='dark':matchMedia('(prefers-color-scheme: dark)').matches):mapTheme==='dark';
  }
  function syncTheme(){
    for(const input of document.querySelectorAll('.fp-loc-themes194 input'))input.checked=input.value===mapTheme;
    window.dispatchEvent(new Event('fpchat:map-theme194'));
  }
  window.addEventListener('fpchat:theme215',()=>{if(mapTheme==='auto')syncTheme();});
  window.addEventListener('storage',e=>{
    if(e.key!==themeKey&&e.key!==null)return;
    mapTheme=savedTheme();syncTheme();
  });
  new MutationObserver(()=>{if(mapTheme==='auto')syncTheme();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  function themePicker(onChoose){
    const wrap=el('div','fp-loc-theme-picker194'),group=el('div','fp-loc-themes194'),warning=el('small','fp-loc-error194');
    const name='map-theme-'+(++pickerId);
    group.setAttribute('role','radiogroup');group.setAttribute('aria-label','Тема карты');
    warning.setAttribute('role','status');
    for(const [value,title] of Object.entries(themes)){
      const label=el('label','fp-loc-theme-tile194'),input=el('input'),swatch=el('span','fp-loc-swatch194');
      input.type='radio';input.name=name;input.value=value;input.checked=value===mapTheme;
      swatch.dataset.style=value;swatch.setAttribute('aria-hidden','true');
      swatch.append(icon('pin'));
      label.append(input,swatch,el('span','',title),icon('check'));
      input.onclick=()=>{if(value===mapTheme&&!warning.textContent)onChoose?.();};
      input.onchange=()=>{
        if(!input.checked)return;
        mapTheme=value;syncTheme();
        try{localStorage.setItem(themeKey,value);warning.textContent='';}
        catch{warning.textContent='Не удалось сохранить тему. Она действует до перезагрузки.';return;}
        onChoose?.();
      };
      group.append(label);
    }
    wrap.append(group,warning);return wrap;
  }
  function themeButton(ctx){
    const button=btn('Тема',()=>modal(ctx,'Тема карты',(panel,err,close)=>{
      panel.append(themePicker(close),el('small','fp-loc-hint194','Выбор сохраняется для всех карт в этом браузере.'));
    }));
    button.classList.add('fp-loc-theme-btn194');button.setAttribute('aria-label','Тема карты');
    button.setAttribute('aria-haspopup','dialog');button.prepend(icon('layers'));return button;
  }
  function context(roomId,group230=null){
    if(group230){if(!group230.current())throw Error('Чат недоступен');return {roomId,group230,deviceId:group230.owner,view:{context:{signal:group230.signal}}};}
    const view=captureRoomView170(),deviceId=STORAGE.get(STORAGE.roomState(roomId))?.deviceId;
    if(view.roomId!==roomId||!deviceId||!isRoomViewCurrent170(view))throw Error('Чат недоступен');
    return {roomId,view,deviceId};
  }
  const current=ctx=>ctx.group230?ctx.group230.current():isRoomViewCurrent170(ctx.view);
  const activeGroup=()=>window.FPGroups230?.structuredContext?.();
  const currentRoom=()=>activeGroup()?.roomId||state.roomId;
  function activeContext(){const group=activeGroup();return context(group?.roomId||state.roomId,group);}
  const sessionKey=(ctx,id)=>ctx.roomId+':'+id;
  async function api(ctx,id,method='GET',body={},signal){
    if(ctx.group230)return ctx.group230.api('location',id,method,body,signal);
    const url='/api/rooms/'+encodeURIComponent(ctx.roomId)+(id?'/messages/'+id+'/location':'/locations');
    const response=await fetch(url+(method==='GET'?'?deviceId='+encodeURIComponent(ctx.deviceId):''),{
      method,cache:'no-store',signal,headers:method==='GET'?undefined:{'Content-Type':'application/json'},body:method==='GET'?undefined:JSON.stringify({...body,deviceId:ctx.deviceId})
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw Object.assign(Error(data?.code||'Нет соединения'),{status:response.status,code:data?.code});
    return data;
  }
  async function enc(ctx,point){if(ctx.group230)return ctx.group230.encrypt('location',C.position(point));const key=await getRoomKey(ctx.roomId);if(!key)throw Error('Ключ чата недоступен');return encryptText(JSON.stringify(C.position(point)),key);}
  async function dec(ctx,p){if(ctx.group230)return C.position(await ctx.group230.decrypt('location',p));const key=await getRoomKey(ctx.roomId);if(!key)throw Error('Ключ чата недоступен');return C.position(JSON.parse(await decryptText(p.iv,p.ciphertext,key)));}
  function gps(maximumAge=0){return new Promise((resolve,reject)=>{
    if(!navigator.geolocation)return reject(Error('Геолокация недоступна'));
    navigator.geolocation.getCurrentPosition(p=>{try{resolve(C.position(p.coords));}catch(e){reject(e);}},()=>reject(Error('Не удалось определить местоположение. Проверьте разрешение.')),{enableHighAccuracy:true,timeout:15000,maximumAge});
  });}
  function mapFrame(ctx,host,initial,selectable,onSelect,signal){
    const f=el('iframe','fp-loc-map194');f.title='Карта OpenFreeMap';f.setAttribute('sandbox','allow-scripts');f.referrerPolicy='no-referrer';
    const token=crypto.randomUUID(),theme=themeButton(ctx);let point=initial,people=null,closed=false,ready=false,dark;
    const send=(type,extra)=>{if(!closed)f.contentWindow?.postMessage({scope:'fp-location-map194',token,type,...extra},'*');};
    function applyMapTheme(){
      theme.title='Тема карты · '+themes[mapTheme];
      const next=isDark();
      if(ready&&next!==dark){dark=next;send('theme',{dark});}
    }
    const listener=e=>{
      if(e.source!==f.contentWindow||e.origin!=='null'||e.data?.scope!=='fp-location-map194')return;
      if(e.data.type==='ready'){ready=true;dark=isDark();send('init',{point,people,selectable,dark});}
      else if(e.data.token===token&&e.data.type==='selected'&&selectable){try{point=C.position(e.data.point);onSelect(point);}catch{}}
    };
    function destroy(){
      if(closed)return;closed=true;
      window.removeEventListener('message',listener);window.removeEventListener('fpchat:map-theme194',applyMapTheme);
      signal?.removeEventListener('abort',destroy);observer.disconnect();f.remove();theme.remove();
    }
    const observer=new MutationObserver(()=>{if(!f.isConnected)destroy();});
    window.addEventListener('message',listener);signal?.addEventListener('abort',destroy,{once:true});
    window.addEventListener('fpchat:map-theme194',applyMapTheme);applyMapTheme();
    host.classList.add('fp-loc-map-host194');
    f.src='/location-map194.html?v=194&r=themes';host.append(f,theme);observer.observe(document.body,{childList:true,subtree:true});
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
    opts.setAttribute('role','radiogroup');opts.setAttribute('aria-label','Длительность');
    const name='loc-'+crypto.randomUUID();
    for(const v of [...options,'custom']){
      const l=el('label','fp-loc-option194'),i=el('input');i.type='radio';i.name=name;i.value=v;i.checked=v===options[0];
      l.append(i);
      if(v==='custom')l.append(icon('clock'));
      l.append(document.createTextNode(v==='custom'?'Указать своё время':v===60?'1 час':v>60?v/60+' ч':v+' мин.'));
      i.onchange=()=>{if(!i.checked)return;wheelHost.hidden=v!=='custom';changed(v==='custom'?custom:v);if(v==='custom'&&!wheelHost.firstChild)durationPicker(wheelHost,n=>{custom=n;if(i.checked)changed(n);});};opts.append(l);
    }
    host.append(opts,wheelHost);changed(options[0]);
  }
  function modal(ctx,title,build,{fullscreen=false}={}){
    if(!current(ctx))return;
    showDialog(title,build,fullscreen,ctx.view.context?.signal);
  }
  const dialogBacks=new WeakMap();
  function showDialog(title,build,fullscreen=false,roomSignal){
    document.activeElement?.blur?.();
    const d=el('dialog','fp-loc-dialog194'),panel=el('div','fp-loc-panel194'),head=el('div','fp-loc-head194'),err=el('div','fp-loc-error194');
    if(fullscreen)d.classList.add('fp-loc-fullscreen194');
    d.setAttribute('aria-label',title);d.setAttribute('aria-modal','true');
    const ctl=new AbortController();let release,closed=false;
    function close(){if(closed)return;closed=true;ctl.abort();roomSignal?.removeEventListener('abort',close);release?.();if(d.open)d.close();d.remove();}
    dialogBacks.set(d,close);const dismiss=btn('',close);dismiss.append(icon(fullscreen?'back':'close'));dismiss.classList.add('fp-loc-dismiss194');dismiss.setAttribute('aria-label','Закрыть');
    head.append(el('strong','',title),dismiss);panel.append(head);err.setAttribute('role','alert');d.append(panel);document.body.append(d);
    d.addEventListener('cancel',e=>{e.preventDefault();close();});d.addEventListener('close',close,{once:true});roomSignal?.addEventListener('abort',close,{once:true});
    build(panel,err,close,ctl.signal,d);panel.append(err);
    try{d.showModal();release=window.FPLayer173?.claim?.('modal','location194-'+crypto.randomUUID());}catch(e){close();throw e;}
  }
  function create(roomId,group230=null){
    let ctx;try{ctx=context(roomId,group230);}catch{return;}
    modal(ctx,'Геолокация',(panel,err,close,signal)=>{
      let p=null,minutes=15,live=false,busy=false;
      const info=el('small','fp-loc-hint194'),durationHost=el('div','fp-loc-duration194');durationHost.hidden=true;
      const pointHost=el('div','fp-loc-sources194');
      const submit=btn('Отправить точку',()=>void send());submit.disabled=true;
      submit.prepend(icon('send'));
      let lookup=0;
      function picked(value){p=value;info.textContent='Точка: '+coordinates(p);submit.disabled=busy||(!live&&!p);}
      const locate=btn('Моё местоположение',async()=>{
        const ticket=++lookup;locate.disabled=true;err.textContent='';
        try{
          const v=await gps();if(signal.aborted||ticket!==lookup)return;
          picked(v);info.textContent+=' · точность около '+Math.round(v.accuracy)+' м';
        }catch(e){if(!signal.aborted&&ticket===lookup)err.textContent=e.message;}
        finally{locate.disabled=false;}
      });
      const mapBtn=btn('Выбрать на карте',()=>{
        lookup++;err.textContent='';
        modal(ctx,'Выбрать на карте',(body,error,dismiss,viewSignal)=>{
          let selected=p;
          const host=el('div','fp-loc-room-map194'),footer=el('div','fp-loc-full-footer194');
          const note=el('small','fp-loc-summary194',p?coordinates(p):'Нажмите на карту, чтобы поставить точку');
          const choose=btn('Выбрать',()=>{if(selected){picked(selected);dismiss();}});choose.disabled=!p;
          mapFrame(ctx,host,p,true,value=>{
            selected=value;note.textContent=coordinates(value);choose.disabled=false;
          },viewSignal);
          footer.append(note,choose);body.append(host,footer);
        },{fullscreen:true});
      });
      locate.prepend(icon('target'));mapBtn.prepend(icon('map'));
      pointHost.append(locate,mapBtn,info);
      const modes=el('div','fp-loc-modes194'),privacy=el('small','fp-loc-hint194');
      modes.setAttribute('role','radiogroup');modes.setAttribute('aria-label','Способ отправки');
      const mapHint='Карта загружается только при открытии. OpenFreeMap увидит ваш IP и область просмотра.';
      privacy.textContent=mapHint;
      for(const [isLive,label] of [[false,'Точка'],[true,'Трансляция']]){
        const l=el('label','fp-loc-option194'),i=el('input');i.type='radio';i.name='mode-'+roomId;i.checked=!isLive;
        i.setAttribute('aria-label',isLive?'Транслировать геопозицию':'Отправить точку');
        l.append(i,icon(isLive?'live':'pin'),document.createTextNode(label));
        i.onchange=()=>{
          if(!i.checked)return;
          live=isLive;lookup++;err.textContent='';durationHost.hidden=!live;pointHost.hidden=live;
          privacy.textContent=live?'Участники чата увидят ваше перемещение. Оставьте FPChat на экране. При сворачивании или блокировке телефона GPS может приостановиться.':mapHint;
          submit.replaceChildren(icon(live?'live':'send'),live?'Начать трансляцию':'Отправить точку');
          submit.disabled=busy||(!live&&!p);
        };modes.append(l);
      }
      durationHost.append(el('strong','','Длительность трансляции'));
      durationControls(durationHost,n=>{minutes=n;});
      const awake=wakeControl(false);
      if(wakeSupported())durationHost.append(awake.label);
      panel.append(modes,pointHost,durationHost,privacy,submit);
      const clientMessageId=crypto.randomUUID();
      async function send(){
        if(busy||signal.aborted)return;busy=true;submit.disabled=true;err.textContent='';
        modes.querySelectorAll('input').forEach(i=>i.disabled=true);
        try{
          // A concurrent watch may already have the latest GPS fix. Allow up to
          // one send interval for another live start, never for a static point.
          const type=live?'live_location':'location';
          const point=live?await gps(sharing().some(s=>s.watch!=null)?sendInterval:0):p;
          const duration=live?C.duration(minutes):null;
          if(signal.aborted||!current(ctx))return;
          const title=live?'Трансляция геопозиции':'Геолокация';
          let encryptedTitle=title;if(!ctx.group230){const key=await getRoomKey(ctx.roomId);if(!key)throw Error('Ключ чата недоступен');encryptedTitle=await encryptText(title,key);}
          const body={type,minutes:duration,clientMessageId,title:encryptedTitle,point:await enc(ctx,point)};
          if(signal.aborted||!current(ctx))return;
          const result=await api(ctx,null,'POST',body);
          if(type==='live_location'){
            if(signal.aborted||!current(ctx)){await api(ctx,result.location.messageId,'PATCH',{op:'stop',revision:result.location.revision}).catch(()=>{});return;}
            start(ctx,result.location,awake.input.checked);
          }
          close();
          if(current(ctx)){if(ctx.group230)await ctx.group230.received(result.message);else{await processStableIncomingMessage(ctx.roomId,result.message,ctx.deviceId,{notify:false});if(current(ctx))window.FPScroll173?.navigateBottom(document.getElementById('messages'));}}
        }catch(e){if(!signal.aborted)err.textContent=e.message||'Не удалось отправить';}
        finally{busy=false;submit.disabled=!live&&!p;modes.querySelectorAll('input').forEach(i=>i.disabled=false);}
      }
    });
  }
  // One optional screen lock shared by visible, user-started broadcasts.
  // This only prevents automatic sleep. It cannot unlock or wake a phone.
  let screenLock=null,requesting=false,screenError='',shade=null;
  const wakeSupported=()=>typeof navigator.wakeLock?.request==='function';
  const needScreen=()=>!document.hidden&&[...sessions.values()].some(s=>s.awake&&!s.stopping&&!s.suspended&&!s.offline);
  function wakeControl(checked){
    const label=el('label','fp-loc-wake194','Не гасить экран'),input=el('input');
    input.type='checkbox';input.checked=checked;input.setAttribute('role','switch');
    label.append(input);return {label,input};
  }
  function screenDenied(){
    for(const s of sessions.values())s.awake=false;
    screenError='Экран может погаснуть. Проверьте энергосбережение или повторите попытку.';
    paintActive();
  }
  async function syncScreen(){
    if(!needScreen()){
      const previous=screenLock;screenLock=null;
      if(previous)await previous.release().catch(()=>{});
      return;
    }
    if(requesting||screenLock)return;
    requesting=true;
    try{
      const lock=await navigator.wakeLock.request('screen');
      if(!needScreen()){await lock.release();return;}
      if(lock.released){screenDenied();return;}
      screenLock=lock;screenError='';
      lock.addEventListener('release',()=>{
        if(screenLock!==lock)return;
        screenLock=null;
        if(needScreen())screenDenied();
      },{once:true});
    }catch{if(needScreen())screenDenied();}
    finally{
      requesting=false;paintActive();
      if(needScreen()&&!screenLock)void syncScreen();
    }
  }
  function darkScreen(s){
    if(!usable(s)||shade)return;
    let ctx;try{ctx=activeContext();}catch{return;}
    modal(ctx,'Геопозиция',(panel,err,close,signal,d)=>{
      d.classList.add('fp-loc-night194');
      const body=el('div','fp-loc-night-body194'),status=el('strong'),hint=el('small');
      const toggle=wakeControl(s.awake);
      toggle.input.onchange=()=>{
        s.awake=toggle.input.checked;screenError='';void syncScreen();paintActive();
      };
      body.append(icon('live'),status);
      if(wakeSupported())body.append(toggle.label);
      body.append(hint,el('small','','Экран затемнён. Телефон остаётся разблокированным.'));
      const end=btn('Остановить трансляцию',()=>{close();void stop(s);});
      body.append(end);panel.append(body);
      shade={render(){
        if(s.stopping){close();return;}
        toggle.input.checked=s.awake;
        status.textContent=s.error||statusText(s);
        hint.textContent=screenError||(screenLock?'Автоблокировка приостановлена':requesting?'Проверяем доступ…':'Экран может погаснуть автоматически');
      }};
      signal.addEventListener('abort',()=>{shade=null;},{once:true});
      shade.render();
    },{fullscreen:true});
  }
  const sendInterval=5000,refreshInterval=20000,staleAfter=30000;
  function clearWatch(s){
    s.watchGeneration++;
    if(s.watch!=null){navigator.geolocation.clearWatch(s.watch);s.watch=null;}
    s.latest=null;
  }
  function pause(s){
    clearWatch(s);clearTimeout(s.timer);s.request?.abort();s.request=null;s.check=true;
  }
  function finish(s){
    s.stopping=true;pause(s);sessions.delete(sessionKey(s.ctx,s.id));void syncScreen();
    refreshMounted(s.id);queueFeed();
  }
  async function stop(s){
    if(s.stopPending)return;
    s.stopPending=true;s.stopping=true;pause(s);void syncScreen();paintActive();
    try{
      await s.inflight;
      await stopOnServer(s.ctx,s.id);
      finish(s);
    }catch{
      s.error='Передача на устройстве остановлена. Сервер не подтвердил остановку. Повторите попытку.';
      paintActive();
    }finally{s.stopPending=false;}
  }
  async function stopOnServer(ctx,id){
    for(let attempt=0;attempt<2;attempt++){
      const {location}=await api(ctx,id,'GET',{},AbortSignal.timeout(10000));
      if(location.status!=='active')return;
      try{return await api(ctx,id,'PATCH',{op:'stop',revision:location.revision},AbortSignal.timeout(10000));}
      catch(e){if(e.code!=='LOCATION_REVISION_CONFLICT'||attempt)throw e;}
    }
  }
  function usable(s){
    if(s.stopping)return false;
    if((s.ctx.group230?!s.ctx.group230.alive():STORAGE.get(STORAGE.roomState(s.ctx.roomId))?.deviceId!==s.ctx.deviceId)||
       Date.now()-s.offset>=s.data.expiresAt){
      finish(s);return false;
    }
    return true;
  }
  function watch(s){
    clearWatch(s);
    const generation=s.watchGeneration;
    s.fixAt=Date.now();
    try{
      s.watch=navigator.geolocation.watchPosition(v=>{
        if(generation!==s.watchGeneration||!usable(s))return;
        // Ignore queued fixes from before suspension. Never replay a route.
        if(Date.now()-v.timestamp>refreshInterval||v.timestamp<s.sampleAt)return;
        try{s.latest=C.position(v.coords);}catch{return;}
        s.sampleAt=v.timestamp;s.fixAt=Date.now();s.error='';tick(s);
      },error=>{
        if(generation!==s.watchGeneration||!usable(s))return;
        if(error?.code===1){void stop(s);return;}
        s.error='Ожидаем сигнал GPS';paintActive();
      },{enableHighAccuracy:true,maximumAge:0,timeout:15000});
    }catch{void stop(s);}
  }
  async function syncPosition(s){
    const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),10000);
    s.request=ctl;
    try{
      let result;
      if(s.check){
        result=await api(s.ctx,s.id,'GET',{},ctl.signal);
      }else{
        const sample=s.latest;s.latest=null;
        const point=await enc(s.ctx,sample);
        if(ctl.signal.aborted||!usable(s)||s.check)return;
        s.last=Date.now();
        result=await api(s.ctx,s.id,'PATCH',{op:'update',revision:s.data.revision,point},ctl.signal);
      }
      if(ctl.signal.aborted||s.stopping)return;
      if(result.location.revision>=s.data.revision){
        s.data=result.location;s.offset=Date.now()-s.data.serverTime;
      }
      if(s.data.status!=='active'){finish(s);return;}
      s.check=false;s.error='';
    }catch(e){
      if(s.stopping||s.suspended||s.offline||s.request!==ctl)return;
      if(e.status===403||e.status===404||e.code==='LOCATION_INACTIVE'){finish(s);return;}
      // A lost PATCH response can mean the server already advanced its revision.
      // Re-check ownership and status before acquiring a new fix.
      clearWatch(s);s.check=true;
      if(e.code!=='LOCATION_REVISION_CONFLICT'){
        s.retryAt=Date.now()+sendInterval;s.error='Нет связи. Повторяем подключение…';
      }
    }finally{
      clearTimeout(timeout);s.request=null;
    }
  }
  function tick(s){
    clearTimeout(s.timer);
    if(!usable(s)||s.suspended)return;
    if(s.offline){
      s.timer=setTimeout(()=>tick(s),Math.max(1,s.data.expiresAt+s.offset-Date.now()));return;
    }
    if(!s.inflight&&Date.now()>=s.retryAt&&(!document.hidden||!s.check)){
      if(!s.check&&!document.hidden&&(s.watch==null||Date.now()-s.fixAt>=refreshInterval))watch(s);
      if(s.stopping)return;
      if(s.latest&&Date.now()-s.fixAt>refreshInterval)s.latest=null;
      if(s.check||s.latest&&Date.now()-s.last>=sendInterval){
        s.inflight=syncPosition(s).finally(()=>{s.inflight=null;paintActive();tick(s);});
      }
    }
    s.timer=setTimeout(()=>tick(s),1000);
  }
  function start(ctx,data,awake){
    const id=data.messageId,k=sessionKey(ctx,id);
    if(sessions.has(k)||data.status!=='active')return;
    const s={ctx,id,data,awake,offset:Date.now()-data.serverTime,watch:null,watchGeneration:0,
      inflight:null,request:null,latest:null,last:0,sampleAt:0,fixAt:0,retryAt:0,
      stopping:false,suspended:false,offline:false,check:false,error:'',timer:null};
    screenError='';sessions.set(k,s);tick(s);void syncScreen();paintActive();
  }
  // The existing lifecycle owner dispatches this event even when it loads after this script.
  window.addEventListener('fpchat:lifecycle170',({detail:event})=>{
    const type=event.lastType;
    if(type==='pagehide'||type==='offline'){
      for(const s of sessions.values()){
        pause(s);
        if(type==='pagehide'){
          if(!event.persisted){s.stopping=true;sessions.delete(sessionKey(s.ctx,s.id));}
          else s.suspended=true;
        }else{s.offline=true;s.error='Нет связи. Трансляция приостановлена';tick(s);}
      }
      void syncScreen();paintActive();return;
    }
    if(type==='background'){
      for(const s of sessions.values())s.latest=null;
      void syncScreen();return;
    }
    if(!['foreground','online','pageshow'].includes(type))return;
    if(type==='pageshow'&&!event.persisted)return;
    for(const s of sessions.values()){
      if(type==='pageshow')s.suspended=false;
      s.offline=!event.online;
      if(s.stopping||s.suspended)continue;
      if(s.offline){tick(s);continue;}
      if(document.hidden)continue;
      pause(s);s.last=0;s.retryAt=0;tick(s);
    }
    if(!document.hidden){void syncScreen();refreshMounted();queueFeed();}
  });
  // A shortcut to this page's senders. Never collect coordinates or load other rooms.
  let shortcut=null,chooser=null;
  const roomLabel=s=>s.ctx.group230?s.ctx.group230.title:state.roomNames[s.ctx.roomId]||'Комната '+shortId(s.ctx.roomId);
  const remaining=s=>s.data.expiresAt+s.offset-Date.now();
  const sharing=()=>[...sessions.values()].filter(s=>!s.stopping&&remaining(s)>0);
  async function goToShare(s){
    chooser?.close();
    if(sessions.get(sessionKey(s.ctx,s.id))!==s||!usable(s))return;
    if(s.ctx.group230){await s.ctx.group230.jump(s.id);return;}
    const room=s.ctx.roomId;
    if(state.roomId!==room||window.FPRoomContext170?.pending())await openChat(room);
    if(state.roomId!==room||window.FPRoomContext170?.pending()||!usable(s))return;
    // Use the same guarded message navigation as replies and the media gallery.
    await findAndFocusReplyMessage(s.id);
  }
  function shareRow(onClick){
    const button=btn('',onClick),copy=el('span','fp-loc-share-copy194');
    const title=el('strong'),detail=el('small'),badge=el('span','fp-loc-share-badge194');
    button.classList.add('fp-loc-share194');
    copy.append(title,detail);button.append(icon('live'),copy,badge);
    return {button,title,detail,badge};
  }
  function label(node,value){if(node.textContent!==value)node.textContent=value;}
  function openShares(){
    const items=sharing();
    if(!items.length){paintShares();return;}
    if(items.length===1){void goToShare(items[0]);return;}
    showDialog('Мои трансляции',(panel,err,close,signal)=>{
      const list=el('div','fp-loc-share-list194'),rows=new Map();
      panel.append(list);
      chooser={close,render(active){
        for(const [s,row] of rows)if(!active.includes(s)){row.button.remove();rows.delete(s);}
        for(const s of active){
          let row=rows.get(s);
          if(!row){
            row=shareRow(()=>void goToShare(s));
            rows.set(s,row);list.append(row.button);
            row.started='Начало в '+new Date(s.data.startedAt).toLocaleTimeString('ru-RU');
          }
          label(row.title,roomLabel(s));
          label(row.detail,s.error?row.started+' · '+s.error:row.started);
          label(row.badge,formatTime(remaining(s)));
        }
      }};
      signal.addEventListener('abort',()=>{chooser=null;},{once:true});
      window.addEventListener('fpchat:room-context-changed',close,{signal});
      chooser.render(items);
    });
  }
  function paintShares(){
    const items=sharing();
    if(!items.length){
      shortcut?.button.remove();shortcut=null;chooser?.close();return;
    }
    if(!shortcut){
      const top=document.querySelector('#chatListPane .chat-list-top');
      if(!top)return;
      shortcut=shareRow(openShares);
      shortcut.button.id='fp-location-menu194';top.after(shortcut.button);
    }
    const single=items.length===1?items[0]:null;
    label(shortcut.title,single?'Моя трансляция':'Мои трансляции');
    const names=[...new Set(items.map(roomLabel))].join(', ');
    label(shortcut.detail,(single?.error?'Пауза · ':'')+names);
    label(shortcut.badge,single?formatTime(remaining(single)):String(items.length));
    if(single)shortcut.button.removeAttribute('aria-haspopup');
    else if(!shortcut.button.hasAttribute('aria-haspopup'))shortcut.button.setAttribute('aria-haspopup','dialog');
    chooser?.render(items);
  }
  function paintActive(){
    if(typeof state==='undefined')return;
    paintShares();
    shade?.render();
    const header=document.querySelector('.chat-view .chat-header,.fp-g230-shell[data-group-chat230] .chat-header');
    let bar=document.getElementById('fp-location-active194');
    const room=currentRoom(),active=[...sessions.values()].filter(s=>s.ctx.roomId===room);
    const people=roomFeed?.ctx.roomId===room?roomFeed.items.filter(p=>Date.now()-p.localOffset<p.expiresAt):[];
    if(!header||(!active.length&&!people.length)){bar?.remove();return;}
    if(!bar){bar=el('div','fp-loc-active194');bar.id='fp-location-active194';header.after(bar);}
    const count=Math.max(active.length,people.length);
    const signature=JSON.stringify([room,count,!!screenLock,screenError,active.map(s=>[s.id,s.ctx.roomId,s.error,s.stopping])]);if(bar.dataset.signature===signature)return;bar.dataset.signature=signature;
    const title=el('span','fp-loc-live-label194','Геопозиция · '+count);
    title.prepend(icon('live'));
    const open=btn('На карте',()=>openRoomMap(room));open.classList.add('fp-loc-link194');
    bar.replaceChildren(title,open);
    if(screenError&&active.length)bar.append(el('small','fp-loc-error194',screenError));
    for(const s of active){
      if(!s.stopping){
        const shadeButton=btn('',()=>darkScreen(s));
        shadeButton.classList.add('fp-loc-shade194');
        shadeButton.setAttribute('aria-label','Затемнить экран');
        shadeButton.title=screenLock?'Затемнить экран · автоблокировка приостановлена':'Затемнить экран';
        shadeButton.setAttribute('data-awake',String(!!screenLock));
        shadeButton.append(icon('moon'));bar.append(shadeButton);
      }
      const stopButton=btn('Остановить',()=>void stop(s));stopButton.classList.add('fp-loc-danger194');
      if(s.error)bar.append(el('small','fp-loc-error194',s.error));
      bar.append(stopButton);
    }
  }
  function queueFeed(){if(typeof state==='undefined')return;clearTimeout(feedTimer);feedTimer=setTimeout(()=>void refreshFeed(),120);}
  async function refreshFeed(){
    let ctx;try{ctx=activeContext();}catch{roomFeed=null;paintActive();return;}
    const seq=++feedSequence;
    try{
      const r=await api(ctx,null,'GET',{},ctx.view.context?.signal);
      const items=(await Promise.all(r.items.map(async item=>{try{return {...item,...await dec(ctx,item.point),localOffset:Date.now()-r.serverTime};}catch{return null;}}))).filter(Boolean);
      if(seq!==feedSequence||!current(ctx))return;
      roomFeed={ctx,items};
      // The live feed can arrive before (or instead of) WebSocket invalidation.
      // Reuse the decrypted point for mounted cards without touching other rooms.
      const byId=new Map(items.map(item=>[item.messageId,item]));
      for(const root of document.querySelectorAll('.fp-location194')){
        const rec=records.get(root),item=byId.get(rec?.id);
        if(!item||!current(rec.ctx)||rec.ctx.roomId!==ctx.roomId||rec.data?.revision>=item.revision)continue;
        rec.ticket++;rec.data=item;rec.point=C.position(item);rec.offset=item.localOffset;render(rec);
      }
      paintActive();updateRoomMap();
    }catch(e){if(seq!==feedSequence||!current(ctx))return;
      if(e.status===403||e.status===404){roomFeed=null;updateRoomMap();paintActive();}
      else if(roomMap&&current(roomMap.ctx))roomMap.note.textContent='Нет связи · последние полученные позиции';
    }
  }
  function updateRoomMap(fit=false){
    if(!roomMap||!current(roomMap.ctx))return;
    const now=Date.now(),list=(roomFeed?.ctx.roomId===roomMap.ctx.roomId?roomFeed.items:[]).filter(p=>now-p.localOffset<p.expiresAt);
    const people=list.map(p=>({id:String(p.authorId),name:p.own?'Вы':p.name,own:p.own,latitude:p.latitude,longitude:p.longitude,age:now-p.localOffset-p.updatedAt}));
    roomMap.frame.setPeople(people,fit||!roomMap.fitted&&people.length>0);if(people.length)roomMap.fitted=true;
    roomMap.list.replaceChildren(...people.map(p=>el('div','fp-loc-person194'+(p.own?' own':'')+(p.age>staleAfter?' stale':''),p.name+(p.age>staleAfter?' · '+ageText(p.age):''))));
    roomMap.note.textContent=people.length?'Участников на карте: '+people.length:'Нет активных трансляций';
  }
  function openRoomMap(roomId){
    let ctx;try{ctx=activeContext();if(ctx.roomId!==roomId)return;}catch{return;}
    if(roomMap&&current(roomMap.ctx))return;
    modal(ctx,'Геопозиции в чате',(panel,err,close,signal)=>{
      const host=el('div','fp-loc-room-map194'),note=el('small','fp-loc-summary194','Загрузка…'),list=el('div','fp-loc-people194');
      const frame=mapFrame(ctx,host,null,false,()=>{},signal);
      roomMap={ctx,frame,note,list,fitted:false};
      signal.addEventListener('abort',()=>{if(roomMap?.frame===frame)roomMap=null;},{once:true});
      const fit=btn('Показать всех',()=>updateRoomMap(true));fit.classList.add('fp-loc-secondary194');
      fit.prepend(icon('expand'));
      const footer=el('div','fp-loc-full-footer194');footer.append(note,fit,list);
      panel.append(host,footer);updateRoomMap();queueFeed();
    },{fullscreen:true});
  }
  function openPointMap(rec){
    if(!rec.point||!current(rec.ctx)||fullMap)return;
    modal(rec.ctx,rec.data?.type==='live_location'?'Геопозиция':'Местоположение',(panel,err,close,signal)=>{
      const host=el('div','fp-loc-room-map194'),note=el('small','fp-loc-summary194',statusText(rec));
      const frame=mapFrame(rec.ctx,host,rec.point,false,()=>{},signal);
      fullMap={rec,frame,note,close};
      signal.addEventListener('abort',()=>{if(fullMap?.frame===frame)fullMap=null;},{once:true});
      const center=btn('К точке',()=>{if(rec.point)frame.setPoint(rec.point,true);});center.classList.add('fp-loc-secondary194');
      center.prepend(icon('target'));
      const footer=el('div','fp-loc-full-footer194');footer.append(note,center);
      panel.append(host,footer);
      void refresh(rec);
    },{fullscreen:true});
  }
  function formatTime(ms){const t=Math.max(0,Math.ceil(ms/1000));return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(x=>String(x).padStart(2,'0')).join(':');}
  const coordinates=p=>p.latitude.toFixed(5)+', '+p.longitude.toFixed(5);
  function ageText(ms){return ms<60000?Math.floor(ms/1000)+' с назад':Math.floor(ms/60000)+' мин назад';}
  function statusText(rec){
    const d=rec.data;if(!d)return '';
    if(d.type==='location')return coordinates(rec.point);
    const now=Date.now()-rec.offset;
    if(d.status!=='active'||now>=d.expiresAt)return 'Трансляция завершена';
    return formatTime(d.expiresAt-now)+' · '+(now-d.updatedAt>staleAfter?'Последняя точка '+ageText(now-d.updatedAt):'В эфире');
  }
  function render(rec){
    const d=rec.data;if(!d||!rec.point)return;
    rec.status.textContent=statusText(rec);
    rec.coord.textContent=d.type==='live_location'?coordinates(rec.point):'';
    rec.frame?.setPoint(rec.point);
    if(fullMap?.rec===rec){fullMap.frame.setPoint(rec.point);fullMap.note.textContent=statusText(rec);}
    const own=rec.ctx.group230?d.own===true:Number(state.me?.id)===Number(d.authorId),active=d.status==='active'&&Date.now()-rec.offset<d.expiresAt;
    const actionState=String(own&&active);if(rec.actionState===actionState)return;rec.actionState=actionState;
    rec.actions.replaceChildren();
    if(own&&active){
      rec.actions.append(btn('Остановить',async()=>{const s=sessions.get(sessionKey(rec.ctx,rec.id));if(s){await stop(s);return;}try{await stopOnServer(rec.ctx,rec.id);await refresh(rec);queueFeed();}catch(e){rec.status.textContent=e.message;}}));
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
      if(ticket!==rec.ticket||!current(rec.ctx)||r.location.revision<rec.data?.revision)return;
      const sender=sessions.get(sessionKey(rec.ctx,rec.id));
      if(sender&&!sender.stopping&&r.location.status!=='active')finish(sender);
      rec.data=r.location;rec.offset=Date.now()-r.location.serverTime;rec.point=p;render(rec);
    }catch(e){if(ticket===rec.ticket&&current(rec.ctx)){rec.status.textContent='Геопозиция недоступна';if(e.status===403||e.status===404){rec.data=null;rec.point=null;rec.coord.textContent='';rec.frame?.destroy();rec.frame=null;rec.actions.replaceChildren();rec.actionState=null;if(fullMap?.rec===rec)fullMap.close();}}}
  }
  function mount(row,roomId,message,group230=null){
    if(!['location','live_location'].includes(message.type))return;
    let ctx;try{ctx=context(roomId,group230);}catch{return;}
    const bubble=row.querySelector('.bubble');if(!bubble)return;
    const root=el('div','fp-location194'),status=el('small','fp-loc-summary194','Загрузка…'),coord=el('small','fp-loc-coord194'),host=el('div'),actions=el('div','fp-loc-actions194');
    row.classList.add('fp-loc-message194');
    const rec={root,ctx,id:Number(message.id),status,coord,actions,data:null,point:null,frame:null,ticket:0,offset:0};
    const show=btn('Открыть карту',()=>{
      if(rec.frame){rec.frame.destroy();rec.frame=null;show.textContent='Открыть карту';return;}
      if(!rec.point)return;
      rec.frame=mapFrame(ctx,host,rec.point,false,()=>{},ctx.view.context?.signal);show.textContent='Закрыть карту';
    });
    show.classList.add('fp-loc-map-link194');
    const expand=btn('На весь экран',()=>openPointMap(rec));expand.classList.add('fp-loc-expand194');expand.setAttribute('aria-label','Развернуть карту на весь экран');
    expand.prepend(icon('expand'));
    const controls=el('div','fp-loc-map-controls194');controls.append(show,expand);
    const head=el('div','fp-loc-card-head194'),symbol=el('span','fp-loc-symbol194'),details=el('div','fp-loc-card-details194');
    const live=message.type==='live_location';
    symbol.append(icon(live?'live':'pin'));
    details.append(el('strong','',live?'Трансляция':'Местоположение'),status,coord);head.append(symbol,details);
    root.append(head,controls,host,actions);for(const e of ['click','pointerdown','touchstart','contextmenu'])root.addEventListener(e,x=>x.stopPropagation());
    bubble.insertBefore(root,bubble.querySelector('.meta'));records.set(root,rec);void refresh(rec);if(message.type==='live_location')queueFeed();
  }
  function refreshMounted(id=null){if(typeof state==='undefined')return;const targets=new Set();document.querySelectorAll('.fp-location194').forEach(root=>{const rec=records.get(root);if(rec)targets.add(rec);});if(fullMap)targets.add(fullMap.rec);for(const rec of targets)if(!id||rec.id===Number(id))void refresh(rec);paintActive();}
  function ingest(p){if(p?.type!=='location:update')return false;if(p.roomId===state.roomId){refreshMounted(p.messageId);queueFeed();}return true;}
  setInterval(()=>{document.querySelectorAll('.fp-location194').forEach(root=>{const rec=records.get(root);if(rec?.data){const next=statusText(rec);if(next!==rec.status.textContent)rec.status.textContent=next;if(rec.data.status==='active'&&Date.now()-rec.offset>=rec.data.expiresAt){rec.actions.replaceChildren();rec.actionState=null;}}});if(sessions.size||document.getElementById('fp-location-active194'))paintActive();},1000);
  let lastRoom=null,lastFeed=0,lastFullRefresh=0;
  setInterval(()=>{if(typeof state==='undefined')return;if(fullMap){const rec=fullMap.rec;if(!current(rec.ctx))fullMap.close();else{fullMap.note.textContent=statusText(rec);if(rec.data?.status==='active'&&!document.hidden&&Date.now()-lastFullRefresh>=5000){lastFullRefresh=Date.now();void refresh(rec);}}}const room=currentRoom();if(room!==lastRoom){lastRoom=room;roomFeed=null;feedSequence++;paintActive();queueFeed();}else if(room&&!document.hidden&&Date.now()-lastFeed>=5000&&(roomMap||roomFeed?.items.length||sessions.size)){lastFeed=Date.now();queueFeed();}},1000);
  window.FPLocation194=Object.freeze({create,mount,ingest,refreshMounted,themePicker,refreshGroup(row){const rec=records.get(row.querySelector('.fp-location194'));if(rec?.ctx.group230){void refresh(rec);if(rec.data?.type==='live_location')queueFeed();}},
    // Explicit permission setup: no coordinates persisted, shared or transmitted.
    requestPermission:()=>new Promise(resolve=>{
      if(!navigator.geolocation)return resolve('unsupported');
      navigator.geolocation.getCurrentPosition(()=>resolve('granted'),error=>resolve(error?.code===1?'denied':'retry'),{enableHighAccuracy:false,timeout:10000,maximumAge:0});
    }),hasActiveTransfer:()=>sessions.size>0,backDialog(d){const close=dialogBacks.get(d);if(!d?.open||!close)return false;close();return true;},back(){const d=[...document.querySelectorAll('dialog[open]')].at(-1);const close=dialogBacks.get(d);if(!close)return false;close();return true;}});
})();
