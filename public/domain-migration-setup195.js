/* Destination setup, not a new permission owner. Each privileged request is
 * started by the user's own button; skipping never blocks the imported profile. */
(() => {
  'use strict';
  const KEY='fpchat:profile-setup:v1', RESUME='fpchat:pwa:resume-setup195';
  let dialog=null,release=null,requesting=false,autoStarted=false,installCleanup=null;
  function receipt(){
    try{
      const value=JSON.parse(localStorage.getItem(KEY)||'null');
      return value?.origin===location.origin&&typeof value.campaign==='string'?value:null;
    }catch{return null;}
  }
  const descriptions={
    granted:'Разрешено',ready:'Подключено',denied:'Запрещено. Измените разрешение сайта в настройках браузера.',
    unsupported:'Недоступно на этом устройстве',disabled:'Выключено в настройках FPChat',
    retry:'Не удалось подключить. Повторите попытку.',default:'Требуется разрешение',
    prompt:'Требуется разрешение',unknown:'Разрешить при необходимости'
  };
  function css(){
    if(document.querySelector('link[data-fp-setup195]'))return;
    const link=document.createElement('link');link.rel='stylesheet';link.href='/domain-migration195.css?v=195.6';link.dataset.fpSetup195='1';document.head.append(link);
  }
  function create(tag,text,cls){const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;}
  async function permissionState(name){
    try{return (await navigator.permissions.query({name})).state;}catch{return 'unknown';}
  }
  function finish(){
    if(requesting)return;
    if(dialog?.open)dialog.close();
  }
  function show(){
    const record=receipt();
    if(!record||dialog?.open)return false;
    if(dialog){installCleanup?.();release?.();dialog.remove();}
    css();
    dialog=create('dialog',null,'fp-migrate-dialog195 fp-setup-dialog195');dialog.setAttribute('aria-labelledby','fpSetupHeading195');
    const panel=create('div',null,'fp-migrate-panel195');
    const heading=create('h2','Настройка FPChat');heading.id='fpSetupHeading195';heading.tabIndex=-1;heading.autofocus=true;
    panel.append(heading,create('p','Профиль перенесён на '+location.hostname+'. Проверьте чаты в новом приложении, прежде чем удалять старое.'));
    const more=create('details');more.append(create('summary','Другие разрешения и резервная копия'));
    const rows=[];
    const done=create('button','Позже','fp-migrate-later195');done.type='button';done.onclick=finish;
    function row(title,why,initial,action,available=true,container=more){
      const item=create('section',null,'fp-setup-row195');
      const status=create('small',descriptions[initial]||initial,'fp-setup-status195');status.setAttribute('role','status');
      const btn=create('button',container===panel?'Разрешить уведомления':'Разрешить','fp-setup-button195');btn.type='button';
      let clicked=false;
      const paint=value=>{
        status.textContent=descriptions[value]||value;
        btn.hidden=['granted','ready','unsupported','disabled','denied'].includes(value);
        btn.disabled=requesting||!available;
      };
      btn.onclick=async()=>{
        if(requesting)return;
        // Call action synchronously in this gesture, before awaiting anything.
        clicked=true;requesting=true;done.disabled=true;for(const r of rows)r.btn.disabled=true;
        status.textContent='Ожидаем разрешение…';
        let result='retry';try{result=await action();}catch(error){if(error?.name==='NotAllowedError')result='denied';}
        requesting=false;done.disabled=false;for(const r of rows)r.btn.disabled=!r.available;paint(result);
      };
      item.append(create('strong',title),create('small',why),status,btn);container.append(item);
      rows.push({btn,available,paint});paint(initial);return value=>{if(!clicked)paint(value);};
    }
    const owner=window.FPNotification181;
    const notif=state.notif.enabled?owner?.permission()||'unsupported':'disabled';
    // Existing permission is synced by FPNotification181 at startup.
    if(notif!=='granted'&&notif!=='disabled'&&notif!=='unsupported')
      row('Уведомления','Новые сообщения и системные события.',notif,()=>owner.restoreAfterMigration(),!!owner,panel);
    const media=window.FPMediaManager177;
    const mic=row('Микрофон','Только для голосовых сообщений.',navigator.mediaDevices?.getUserMedia?'unknown':'unsupported',async()=>{
      let stream;try{stream=await media.acquireMicrophoneStream();return 'granted';}
      catch(error){return error?.name==='NotAllowedError'?'denied':'retry';}
      finally{if(stream)media.releaseMicrophoneStream(stream);}
    },!!media);
    const geo=row('Геолокация','Только для отправки точки или трансляции.',navigator.geolocation?'unknown':'unsupported',()=>window.FPLocation194.requestPermission(),!!window.FPLocation194);
    // Read permission states only; never prompt or collect position on startup.
    if(navigator.mediaDevices?.getUserMedia)void permissionState('microphone').then(value=>{if(!requesting)mic(value);});
    if(navigator.geolocation)void permissionState('geolocation').then(value=>{if(!requesting)geo(value);});
    // Even display-mode:standalone can belong to the old application's window.
    // Never infer that its launch URL has changed based on the current page URL.
    const pwa=window.FPPwa195;
    if(pwa){
      const item=create('section',null,'fp-setup-row195');
      const url=create('input',null,'fp-setup-address195');url.type='url';url.readOnly=true;url.value=pwa.address();url.setAttribute('aria-label','Новый адрес приложения');
      const status=create('small','','fp-setup-status195');status.setAttribute('role','status');
      const install=create('button','Установить','fp-migrate-primary195');install.type='button';
      const copy=create('button','Скопировать ссылку для установки','fp-setup-button195');copy.type='button';
      const backup=create('button','Сохранить копию для нового приложения','fp-setup-button195');backup.type='button';
      let installed=false;
      function onInstalled(){
        installed=true;
        if(!requesting)finish();
      }
      function refresh(){
        install.textContent=pwa.canPrompt({migration:true})?'Установить':'Как установить';
        if(pwa.canPrompt({migration:true}))status.textContent='';
      }
      install.onclick=async()=>{
        if(requesting)return;
        requesting=true;done.disabled=copy.disabled=backup.disabled=install.disabled=true;
        for(const r of rows)r.btn.disabled=true;
        let result;try{result=await pwa.requestInstall({migration:true});}finally{requesting=false;done.disabled=copy.disabled=backup.disabled=install.disabled=false;for(const r of rows)r.btn.disabled=!r.available;}
        if(installed||result==='installed')return finish();
        refresh();
        if(result==='accepted')status.textContent='Запрос на установку принят. Откройте новый ярлык и проверьте, что он запускает '+pwa.address()+'.';
        else if(result==='dismissed')status.textContent='Установка отложена. Можно вернуться к ней позже.';
        else status.textContent=pwa.helpText({migration:true});
      };
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(pwa.installAddress());status.textContent='Ссылка скопирована. Откройте её в браузере для установки.';}
        catch{url.value=pwa.installAddress();url.focus();url.select();status.textContent='Скопируйте выделенную ссылку и откройте её в браузере.';}
      };
      backup.onclick=()=>{if(!requesting){sessionStorage.setItem(RESUME,'1');location.assign('/profile-transfer');}};
      window.addEventListener(pwa.EVENT,refresh);
      window.addEventListener('appinstalled',onInstalled);
      installCleanup=()=>{
        window.removeEventListener(pwa.EVENT,refresh);
        window.removeEventListener('appinstalled',onInstalled);
      };
      refresh();
      item.append(install,status);panel.append(item);
      const alternatives=create('section',null,'fp-setup-row195');
      alternatives.append(url,copy,backup);more.append(alternatives);
    }
    panel.append(more,done);dialog.append(panel);document.body.append(dialog);
    dialog.addEventListener('cancel',e=>{if(requesting)e.preventDefault();});
    const current=dialog;
    dialog.addEventListener('close',()=>{if(dialog!==current)return;installCleanup?.();installCleanup=null;release?.();release=null;dialog.remove();dialog=null;});
    release=window.FPLayer173?.claim?.('modal','domain-migration-setup195');
    try{dialog.showModal();}catch{installCleanup?.();installCleanup=null;release?.();release=null;dialog.remove();dialog=null;return false;}
    try{localStorage.setItem(KEY,JSON.stringify({...record,seen:true}));}catch{}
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
