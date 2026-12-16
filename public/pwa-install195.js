/* One install-prompt owner, registered before the rest of the app boots.
 * An installed app's identity and start URL remain bound to its own origin.
 * Neither a display-mode match nor prompt acceptance proves profile transfer. */
(() => {
  'use strict';
  if(window.FPPwa195)return;
  const EVENT='fpchat:pwa-install-state195';
  let pending=null,requesting=false;
  const notify=()=>window.dispatchEvent(new Event(EVENT));
  const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||
    navigator.standalone===true;
  const ios=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const address=()=>location.origin+'/';
  const installAddress=()=>address()+'?install=1';
  const canPrompt=()=>!!pending&&!requesting;
  function helpText({migration=false}={}){
    if(canPrompt())return 'Установите FPChat с адреса '+address()+'.';
    if(standalone()&&!migration)return 'FPChat открыт в режиме установленного приложения.';
    const installUrl=migration?installAddress():address();
    if(ios())return 'Откройте '+installUrl+' в Safari → «Поделиться» → «На экран Домой».';
    return 'Откройте '+installUrl+' в браузере и выберите «Установить приложение» или «Добавить на главный экран» в его меню.';
  }
  async function requestInstall(){
    if(requesting)return 'busy';
    if(!pending)return standalone()?'standalone':'manual';
    const prompt=pending;requesting=true;
    try{
      // Must be invoked in the original button's user gesture.
      await prompt.prompt();
      const choice=await prompt.userChoice;
      return choice?.outcome==='accepted'?'accepted':'dismissed';
    }catch{return 'error';}
    finally{if(pending===prompt)pending=null;requesting=false;notify();}
  }
  window.addEventListener('beforeinstallprompt',event=>{
    if(typeof event.prompt!=='function'||!event.userChoice)return;
    event.preventDefault();pending=event;notify();
  });
  window.addEventListener('appinstalled',()=>{
    pending=null;
    try{localStorage.setItem('fpchat:pwa-installed','1');}catch{}
    notify();
  });
  function hasLocalProfile(){
    // Never offer to reset an existing profile, even if its stored data is invalid.
    try{
      if(localStorage.getItem('fpchat:device-id')!==null)return true;
      return Object.keys(localStorage).some(k=>k.startsWith('fpchat:room:')||
        k==='fpchat:chat-request-pending-rooms:v1'&&localStorage.getItem(k)!=='{}'||
        k==='fpchat:active-chats'&&localStorage.getItem(k)!=='[]'||
        k==='fpchat:profile-setup:v1');
    }catch{return true;}
  }
  function firstLaunch(){
    // The explicit browser install entry also avoids creating an empty identity
    // before installing. A standalone first launch with separate storage uses
    // the same gate, even after the migration campaign has ended.
    const installEntry=new URLSearchParams(location.search).get('install')==='1';
    const hasProfile=hasLocalProfile(),inApp=standalone();
    const clearEntry=()=>{if(installEntry){const url=new URL(location.href);url.searchParams.delete('install');history.replaceState(history.state,'',url.pathname+url.search+url.hash);}};
    if((!inApp&&!installEntry)||(inApp&&hasProfile)){if(inApp&&hasProfile)clearEntry();return Promise.resolve();}
    const splash=document.getElementById('bootSplash');
    if(!splash)return Promise.resolve();
    const previous=[...splash.childNodes];
    const card=document.createElement('div');card.className='boot-card fp-pwa-first-run195';
    const heading=document.createElement('h1');heading.className='boot-title';heading.textContent=inApp?'FPChat — первое открытие':'Установка FPChat';
    const host=document.createElement('strong');host.textContent=address();
    const note=document.createElement('p');note.className='boot-text';
    note.textContent=hasProfile?'Профиль в этом браузере уже существует. Установите приложение и проверьте свои чаты.':
      'В этом приложении пока нет профиля. Если вы уже пользовались FPChat, восстановите чаты из зашифрованной копии.';
    const restore=document.createElement('button');restore.type='button';restore.className='fp-pwa-first-secondary195';restore.textContent='Восстановить профиль';
    restore.onclick=()=>location.assign('/profile-transfer?mode=restore');
    const fresh=document.createElement('button');fresh.type='button';fresh.className='fp-pwa-first-secondary195';fresh.textContent=hasProfile?'Открыть FPChat':'Начать с нового профиля';
    card.append(heading,host,note);
    let cleanup=()=>{};
    if(!inApp){
      // Use the same worker as the regular app; no app bootstrap or deviceId
      // is required for this install-only page.
      if(navigator.serviceWorker)void navigator.serviceWorker.register('/sw.js').catch(()=>{});
      const install=document.createElement('button');install.type='button';install.className='fp-pwa-first-primary195';
      const info=document.createElement('p');info.className='boot-text';info.setAttribute('role','status');
      const refresh=()=>{install.textContent=canPrompt()?'Установить FPChat':'Как установить FPChat';info.textContent=helpText({migration:true});};
      install.onclick=async()=>{
        install.disabled=true;
        const result=await requestInstall();
        refresh();install.disabled=false;
        if(result==='accepted')info.textContent='Запрос на установку принят. Откройте новый ярлык и восстановите профиль, если потребуется.';
        else if(result==='dismissed')info.textContent='Установка отложена. Можно повторить позже.';
      };
      window.addEventListener(EVENT,refresh);cleanup=()=>window.removeEventListener(EVENT,refresh);refresh();card.append(install,info);
    }
    if(!hasProfile){if(inApp)restore.className='fp-pwa-first-primary195';card.append(restore);}
    card.append(fresh);splash.replaceChildren(card);
    return new Promise(resolve=>{fresh.onclick=()=>{
      fresh.disabled=restore.disabled=true;cleanup();
      clearEntry();
      splash.replaceChildren(...previous);resolve();
    };});
  }
  window.FPPwa195=Object.freeze({EVENT,standalone,ios,address,installAddress,canPrompt,helpText,requestInstall,hasLocalProfile,firstLaunch});
})();
