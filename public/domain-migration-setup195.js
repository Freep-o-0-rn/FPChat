/* Post-transfer UI. Only a user's tap may trigger a permission prompt. */
(() => {
  'use strict';
  const KEY='fpchat:profile-setup:v1', RESUME='fpchat:pwa:resume-setup195';
  let dialog=null,autoStarted=false,dispose=null;
  function receipt(){
    try{
      const value=JSON.parse(localStorage.getItem(KEY)||'null');
      return value?.origin===location.origin&&typeof value.campaign==='string'?value:null;
    }catch{return null;}
  }
  const descriptions={
    checking:'Проверяем…',pending:'Ждём ответа…',default:'Нужно разрешение',prompt:'Нужно разрешение',
    unknown:'Нажмите, чтобы проверить',disabled:'Выключено в FPChat',unsupported:'Недоступно в этом браузере',
    denied:'Запрещено в настройках',retry:'Не удалось проверить. Повторите попытку.',
    partial:'Подписка подключена не полностью. Повторите попытку.',
    granted:'Разрешено',ready:'Подключено'
  };
  function css(){
    if(document.querySelector('link[data-fp-setup195]'))return;
    const link=document.createElement('link');link.rel='stylesheet';link.href='/domain-migration195.css?v=200.3';link.dataset.fpSetup195='1';document.head.append(link);
  }
  function create(tag,text,cls){const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;}
  function button(label,cls,handler){
    const b=create('button',label,cls);b.type='button';b.onclick=handler;return b;
  }
  async function withLimit(task,ms){
    let timer;
    try{return await Promise.race([task,new Promise(resolve=>{timer=setTimeout(()=>resolve('retry'),ms);})]);}
    catch(error){return error?.name==='NotAllowedError'?'denied':'retry';}
    finally{clearTimeout(timer);}
  }
  function show(){
    const record=receipt();
    if(!record||dialog?.open)return false;
    dispose?.();
    css();
    const current=dialog=create('dialog',null,'fp-migrate-dialog195 fp-setup-dialog195');
    current.setAttribute('aria-label','Настройка FPChat');
    const events=new AbortController(),opts={signal:events.signal};
    const live=()=>current.open&&!events.signal.aborted;
    const panel=create('div',null,'fp-migrate-panel195');
    const heading=create('h2','Настройка FPChat');heading.id='fpSetupHeading195';heading.tabIndex=-1;heading.autofocus=true;
    const permissions=create('div'),installation=create('div',null,'fp-setup-install195');
    installation.hidden=true;
    const progress=create('div',null,'fp-setup-progress195');
    const count=create('strong');count.setAttribute('role','status');
    progress.append(create('span','Разрешения'),count);
    const hint=create('p',null,'fp-setup-hint195');hint.setAttribute('role','status');
    permissions.append(create('p','Профиль перенесён. Нажмите на переключатели, чтобы разрешить доступ.'),progress);
    const owner=window.FPNotification181,media=window.FPMediaManager177,geo=window.FPLocation194,pwa=window.FPPwa195;
    let requesting=false,installing=false,revision=0,review=false,verified=false;
    const rows=[];
    const later=button('Позже','fp-migrate-later195',()=>current.close());
    const next=button('Перейти к установке','fp-migrate-primary195',()=>{
      if(!requesting&&verified)step(true);
    });
    next.hidden=true;
    function step(install){
      permissions.hidden=install;installation.hidden=!install;
      heading.textContent=install?'Установка FPChat':'Настройка FPChat';
      current.scrollTop=0;heading.focus({preventScroll:true});
    }
    const hintForSettings='Изменить доступ можно в разрешениях сайта в браузере. Затем нажмите «Проверить ещё раз».';
    function add(name,title,why,available,ask){
      const item=create('section',null,'fp-setup-row195');
      const status=create('small',null,'fp-setup-status195');
      status.id='fpSetupStatus-'+name;
      const label=create('span',null,'fp-setup-caption195');
      label.append(create('strong',title),create('small',why),status);
      const btn=button('', 'fp-setup-switch195',()=>{
        if(requesting||!live())return;
        if(row.ok||row.value==='denied'){
          hint.textContent=hintForSettings;recheck.hidden=false;
          if(!row.ok)void refresh();
          return;
        }
        void request(row);
      });
      btn.setAttribute('role','switch');btn.setAttribute('aria-label',title);
      btn.setAttribute('aria-describedby',status.id);
      item.append(label,btn);permissions.append(item);
      const row={name,btn,status,available,ask,ok:false,failed:null,confirmed:false};
      rows.push(row);paint(row,available?'checking':'unsupported');return row;
    }
    function paint(row,value){
      row.value=value;row.ok=value==='ready'||value==='granted';
      row.status.textContent=descriptions[value]||descriptions.unknown;
      row.btn.setAttribute('aria-checked',String(row.ok));
      row.btn.disabled=requesting||!row.available||value==='checking';
      row.btn.parentElement.dataset.state=value;
    }
    const push=add('notifications','Уведомления','Новые сообщения и события',!!owner&&owner.permission()!=='unsupported',
      ()=>owner.restoreAfterMigration({enable:!state.notif.enabled}));
    add('microphone','Микрофон','Голосовые сообщения',!!(media&&navigator.mediaDevices?.getUserMedia),async()=>{
      let stream;
      try{
        stream=await media.acquireMicrophoneStream();
        const tracks=stream.getAudioTracks?.()||stream.getTracks();
        return tracks.some(track=>track.readyState!=='ended'&&track.enabled!==false)?'granted':'retry';
      }finally{if(stream)media.releaseMicrophoneStream(stream);}
    });
    add('geolocation','Геолокация','Отправка и трансляция геопозиции',!!(geo&&navigator.geolocation),()=>geo.requestPermission());
    const unavailable=create('p','Для установки без этих разрешений нажмите «Позже». Установку можно открыть в настройках, в разделе «О приложении».','fp-setup-hint195');
    unavailable.hidden=rows.every(row=>row.available);
    const recheck=button('Проверить ещё раз','fp-setup-button195',()=>{hint.textContent='';void refresh(true);});
    recheck.hidden=true;
    permissions.append(hint,unavailable,recheck,next);

    // Re-read all grants after a prompt. Never infer success from a click or
    // cache a permission across launches. Some browsers cannot query a grant.
    const watched=new Map();
    async function read(row){
      if(!row.available)return 'unsupported';
      try{
        const status=await navigator.permissions.query({name:row.name});
        if(live()&&status.addEventListener&&!watched.has(row.name)){
          watched.set(row.name,status);
          status.addEventListener('change',resume,opts);
        }
        return status.state;
      }catch{return 'unknown';}
    }
    async function refresh(checkPush=true,asked=null,result=null){
      if(!live()||requesting)return;
      const ticket=++revision;
      const states=await Promise.all(rows.map(row=>withLimit(read(row),3000)));
      if(!live()||ticket!==revision)return;
      let notification=push.available?owner.permission():'unsupported';
      if(!state.notif.enabled&&push.available&&notification!=='denied')notification='disabled';
      if(notification==='granted'){
        if(asked===push)notification=result==='ready'?'ready':'partial';
        else if(checkPush||!['ready','partial'].includes(push.value)){
          paint(push,'checking');
          const outcome=await withLimit(owner.restoreAfterMigration({requestPermission:false}),15000);
          if(!live()||ticket!==revision)return;
          notification=owner.permission();
          if(notification==='granted')notification=outcome==='ready'?'ready':'partial';
        }else notification=push.value;
      }
      paint(push,notification);
      for(let i=1;i<rows.length;i++){
        const row=rows[i],value=states[i];
        if(value==='granted'&&row.previous!=='granted')row.failed=null;
        row.previous=value;
        if(row===asked){
          row.confirmed=result==='granted';
          row.failed=row.confirmed?null:result;
        }
        if(value!=='unknown'&&value!=='granted')row.confirmed=false;
        let status=value;
        if(value==='unknown'&&row.confirmed)status='granted';
        if(row.failed&&value!=='denied'&&value!=='unsupported'){
          // A device or OS failure wins over a browser-level grant. Let the
          // user retry even when the browser did not remember a refusal.
          status=row.failed==='denied'?'retry':row.failed;
        }
        paint(row,status);
      }
      const n=rows.filter(row=>row.ok).length;
      verified=n===rows.length;
      count.textContent=n+' из '+rows.length;
      recheck.hidden=verified||!rows.some(r=>['denied','partial','retry','unknown'].includes(r.value));
      next.hidden=!verified;
      if(rows.some(r=>r.value==='denied'))hint.textContent=hintForSettings;
      else if(hint.textContent===hintForSettings)hint.textContent='';
      if(!verified&&!installation.hidden&&!installing){review=false;step(false);}
      if(verified&&!review&&installation.hidden)step(true);
    }
    async function request(row){
      ++revision;requesting=true;next.disabled=recheck.disabled=true;hint.textContent='';
      for(const r of rows)r.btn.disabled=true;
      paint(row,'pending');
      // Invoke immediately within this tap, before any permission queries.
      let result;
      try{result=await withLimit(row.ask(),45000);}catch{result='retry';}
      if(!live())return;
      requesting=false;next.disabled=recheck.disabled=false;
      await refresh(false,row,result);
    }
    function resume(){
      if(!live()||requesting||installing||document.hidden)return;
      void refresh();
    }
    window.addEventListener('focus',resume,opts);
    window.addEventListener('pageshow',resume,opts);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&!requesting)for(const row of rows)row.confirmed=false;
      resume();
    },opts);

    const open=pwa.installLink();open.className='fp-migrate-primary195';
    const note=create('p','Откройте '+location.hostname+' в том же браузере, где перенесли профиль. В другом браузере может понадобиться резервная копия.');
    const status=create('small',null,'fp-setup-status195');status.setAttribute('role','status');
    const direct=button('Установить','fp-setup-button195',async()=>{
      if(installing)return;
      installing=true;direct.disabled=true;
      const result=await pwa.requestInstall({migration:true}).catch(()=>'error');
      if(!live())return;
      installing=false;direct.disabled=false;
      if(result==='installed')return current.close();
      updateInstall();
      if(result==='accepted')status.textContent='Запрос на установку принят. Откройте новый ярлык и проверьте свои чаты.';
      else if(result==='dismissed')status.textContent='Установка отложена. Можно повторить позже.';
      else status.textContent='Для установки откройте ссылку в браузере.';
    });
    function updateInstall(){direct.hidden=!installing&&!pwa.canPrompt({migration:true});}
    const url=create('input',null,'fp-setup-address195');url.type='url';url.readOnly=true;url.value=open.href;url.setAttribute('aria-label','Ссылка для установки');
    const copy=button('Скопировать ссылку','fp-setup-button195',async()=>{
      try{await navigator.clipboard.writeText(open.href);status.textContent='Ссылка скопирована.';}
      catch{url.hidden=false;url.focus();url.select();status.textContent='Скопируйте выделенную ссылку.';}
    });
    url.hidden=true;
    const more=create('details');
    const backup=button('Сохранить копию для нового приложения','fp-setup-button195',()=>{
      sessionStorage.setItem(RESUME,'1');location.assign('/profile-transfer');
    });
    more.append(create('summary','Резервная копия'),backup);
    const back=button('Назад к разрешениям','fp-setup-skip195',()=>{review=true;step(false);void refresh(false);});
    installation.append(note,open,direct,copy,url,status,more,create('small','Проверьте чаты в новом приложении перед удалением старого.'),back);
    window.addEventListener(pwa.EVENT,updateInstall,opts);
    window.addEventListener('appinstalled',()=>{if(!installation.hidden)current.close();},opts);
    updateInstall();
    panel.append(heading,permissions,installation,later);current.append(panel);document.body.append(current);
    const release=window.FPLayer173?.claim?.('modal','domain-migration-setup195');
    dispose=()=>{
      events.abort();watched.clear();release?.();current.remove();
      if(dialog===current){dialog=null;dispose=null;}
    };
    current.addEventListener('close',dispose,opts);
    try{current.showModal();}catch{dispose();return false;}
    try{localStorage.setItem(KEY,JSON.stringify({...record,seen:true}));}catch{}
    void refresh();
    return true;
  }
  function start(){
    if(autoStarted)return;autoStarted=true;
    const record=receipt();const resume=sessionStorage.getItem(RESUME)==='1';sessionStorage.removeItem(RESUME);
    if(!record||record.seen&&!resume)return;
    // A second tab may already have shown the same one-time setup.
    if(navigator.locks)void navigator.locks.request('fpchat-post-migration-setup195',{ifAvailable:true},lock=>{if(lock&&(resume||!receipt()?.seen))show();});
    else show();
  }
  window.FPDomainMigrationSetup195=Object.freeze({available:()=>!!receipt(),show});
  window.addEventListener('fpchat:boot-ready',start,{once:true});
  if(window.__fpBootReady169At)start();
})();
