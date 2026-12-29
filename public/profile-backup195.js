(() => {
  'use strict';
  const C=window.FPDomainMigrationContract195,B=window.FPProfileBackupCrypto195,L=window.FPProfileLock195;
  const $=id=>document.getElementById(id),status=$('backupStatus'),password=$('backupPassword'),confirmation=$('backupConfirm');
  let working=false;
  if(new URLSearchParams(location.search).get('from')==='settings'){$('backupBack').href='/?settings=main';$('backupBack').textContent='Назад в настройки';}
  window.FPStandaloneBack209?.install({root:document.querySelector('main'),allowed:()=>!working,back:()=>$('backupBack').click()});
  if(new URLSearchParams(location.search).get('mode')==='restore'){$('backupExportSection').hidden=true;$('backupBack').href='/?install=1';}
  function message(error){
    switch(error?.message){
      case 'PASSWORD_LENGTH':return 'Введите пароль не менее 12 символов.';
      case 'PASSWORD_MISMATCH':return 'Пароли не совпадают.';
      case 'INVALID_BACKUP':return 'Это не поддерживаемая резервная копия FPChat.';
      case 'BACKUP_DECRYPT_FAILED':return 'Неверный пароль или повреждённая копия. Исходные данные не изменены.';
      case 'GUEST_CHECK_FAILED':return 'Не удалось проверить пустой профиль. Проверьте соединение и повторите восстановление.';
      case 'NO_LOCAL_IDENTITY':return 'Нет локального профиля для сохранения.';
      case 'DESTINATION_STATE_CONFLICT':case 'DESTINATION_IDENTITY_CONFLICT':return 'Здесь есть сохранённые данные FPChat. Они не изменены. Для восстановления используйте другой профиль браузера.';
      case 'PREVIOUS_PUSH_ACTIVE':return 'Не удалось отключить прежние уведомления. Повторите восстановление.';
      case 'CONCURRENT_STORAGE_CHANGE':return 'Профиль изменился. Повторите восстановление.';
      case 'PROFILE_BUSY':return 'Закройте другие вкладки и приложение FPChat, затем обновите эту страницу.';
      case 'OTHER_TRANSFER_ACTIVE':return 'Перенос уже выполняется. Завершите его или дождитесь истечения временной сессии.';
      default:return 'Операция не завершена. Не удаляйте исходные данные.';
    }
  }
  async function run(action){
    if(working)return;
    working=true;$('backupSave').disabled=$('backupRestore').disabled=true;
    status.textContent='Выполняем операцию…';
    try{await action();}catch(error){status.textContent=message(error);}
    finally{password.value=confirmation.value='';working=false;$('backupSave').disabled=false;$('backupRestore').disabled=!!localStorage.getItem('fpchat:account200');}
  }
  $('backupSave').onclick=()=>void run(async()=>{
    if(password.value!==confirmation.value)throw Error('PASSWORD_MISMATCH');
    const file=await B.seal(C.capture(localStorage),password.value);
    const url=URL.createObjectURL(new Blob([file],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='FPChat-'+new Date().toISOString().slice(0,10)+'.fpchat-profile';
    link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    status.textContent='Копия подготовлена. Проверьте, что файл сохранился, и сохраните пароль отдельно.';
  });
  $('backupRestore').onclick=()=>void run(async()=>{
    if(localStorage.getItem('fpchat:account200'))throw Error('DESTINATION_IDENTITY_CONFLICT');
    const file=$('backupFile').files[0];
    if(!file||file.size>B.MAX_FILE)throw Error('INVALID_BACKUP');
    const bundle=await B.open(await file.text(),password.value);
    password.value=confirmation.value='';
    if(!await window.FPProfileConflict195.importOrAsk(bundle,status,$('backupControls'))){
      status.textContent='Восстановление отменено. Текущий профиль сохранён.';
      return;
    }
    if(C.planImport(localStorage,bundle).length)throw Error('IMPORT_VERIFICATION_FAILED');
    const key='fpchat:profile-setup:v1';
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({campaign:'backup-restore',origin:location.origin,seen:false}));
    localStorage.setItem('fpchat:notification-prompted','1');
    $('backupFile').value='';
    status.textContent='Профиль восстановлен. Откройте FPChat и проверьте чаты.';
    $('backupBack').textContent='Открыть FPChat';$('backupBack').href='/';
  });
  (async()=>{
    try{
      if(!await L.acquire('exclusive'))throw Error('PROFILE_BUSY');
      if(L.freezeRecord())throw Error('OTHER_TRANSFER_ACTIVE');
      if(localStorage.getItem(C.JOURNAL)!==null)C.rollback(localStorage);
      if(localStorage.getItem('fpchat:account200')){
        $('backupRestore').disabled=true;$('backupFile').disabled=true;
      }
      $('backupControls').hidden=false;status.textContent=localStorage.getItem('fpchat:account200')?
        'Можно сохранить файл профиля. Для входа на новом устройстве используйте QR-код или резервный ключ аккаунта.':
        'Готово к сохранению или восстановлению.';
    }catch(error){status.textContent=message(error);}
  })();
})();
