// Only loaded in the two isolated, exclusively locked import documents.
(() => {
  'use strict';
  const C=window.FPDomainMigrationContract195;
  function decision(status,controls,bundle) {
    const title=document.querySelector('h1'),oldTitle=title.textContent;
    const panel=document.createElement('section');
    const label=(nick,count)=> (nick||'Без имени')+' · чатов в списке — '+count;
    const incoming=new Map(bundle.entries);
    const count=value=>{try{const rows=JSON.parse(value||'[]');return Array.isArray(rows)?rows.length:'?';}catch{return '?';}};
    title.textContent=controls?'Заменить профиль?':'Перенос приостановлен';
    status.textContent='На '+location.hostname+' уже есть профиль. Замена удалит его локальные ключи и настройки. Без копии можно потерять доступ к чатам.';
    if(controls)controls.hidden=true;
    panel.className='fp-conflict195';
    panel.innerHTML=`
      <p>Сейчас<br><strong></strong></p>
      <p>После замены<br><strong></strong></p>
      <details><summary>Сохранить текущий профиль (необязательно)</summary>
        <label>Пароль для копии (от 12 символов)<input type="password" maxlength="1024" autocomplete="new-password"></label>
        <label>Повторите пароль<input type="password" maxlength="1024" autocomplete="new-password"></label>
        <div class="fp-migration-actions195"><button type="button">Скачать копию</button></div>
      </details>
      <small role="status"></small>
      <div class="fp-migration-actions195">
        <button type="button" class="danger">Заменить текущий профиль</button>
        <button type="button" class="cancel">Отмена</button>
      </div>`;
    const [current,next]=panel.querySelectorAll('strong');
    current.textContent=label(localStorage.getItem('fpchat:nick'),count(localStorage.getItem('fpchat:active-chats')));
    next.textContent=label(incoming.get('fpchat:nick'),count(incoming.get('fpchat:active-chats')));
    const [pass,repeat]=panel.querySelectorAll('input');
    const [save,replace,cancel]=panel.querySelectorAll('button');
    const info=panel.querySelector('small');
    let requested=false;
    save.onclick=async()=>{
      if(pass.value.length<12||pass.value!==repeat.value){
        info.textContent='Введите одинаковый пароль длиной от 12 символов.';return;
      }
      save.disabled=replace.disabled=cancel.disabled=true;
      info.textContent='Шифруем копию…';
      try{
        const file=await window.FPProfileBackupCrypto195.seal(C.capture(localStorage),pass.value);
        const url=URL.createObjectURL(new Blob([file],{type:'application/json'}));
        const link=document.createElement('a');
        link.href=url;link.download='FPChat-before-'+Date.now()+'.fpchat-profile';
        link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
        requested=true;
        info.textContent='Проверьте сохранение файла и запомните пароль перед заменой.';
      }catch{info.textContent='Не удалось создать копию. Текущий профиль сохранён.';}
      finally{pass.value=repeat.value='';save.disabled=replace.disabled=cancel.disabled=false;}
    };
    status.after(panel);
    cancel.focus();
    return new Promise(resolve=>{
      function finish(result){
        panel.remove();title.textContent=oldTitle;
        if(controls)controls.hidden=false;
        status.textContent='Проверяем профиль…';
        resolve(result);
      }
      cancel.onclick=()=>finish(false);
      replace.onclick=()=>{
        const warning=requested?'Убедитесь, что копия сохранена.':'Продолжить без новой копии?';
        if(window.confirm(warning+'\nЗаменить локальный профиль на '+location.hostname+'? Доступ к прежним чатам может быть потерян.'))finish(true);
      };
    });
  }
  async function importOrAsk(bundle,status,controls,beforeReplace){
    try{await C.importProfile(localStorage,bundle);return true;}
    catch(error){
      if(!['DESTINATION_IDENTITY_CONFLICT','DESTINATION_STATE_CONFLICT'].includes(error.message))throw error;
    }
    const original=C.snapshot(localStorage);
    if(!await decision(status,controls,bundle))return false;
    await beforeReplace?.();
    // A room subscription can outlive its local key. Retire only this browser's
    // endpoint, never unsubscribe a device ID shared with the source site.
    let registration;
    try{
      registration=await navigator.serviceWorker?.getRegistration?.('/');
      const push=registration?.pushManager;
      const subscription=await push?.getSubscription();
      if(subscription && !await subscription.unsubscribe() && await push.getSubscription())
        throw Error('SUBSCRIPTION_ACTIVE');
    }catch{throw Error('PREVIOUS_PUSH_ACTIVE');}
    C.replaceProfile(localStorage,bundle,original);
    try{
      for(const notification of await registration?.getNotifications?.()||[])notification.close();
    }catch{}
    return true;
  }
  window.FPProfileConflict195=Object.freeze({importOrAsk});
})();
