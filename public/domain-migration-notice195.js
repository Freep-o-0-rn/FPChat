/* Build 195: old-origin-only countdown; the isolated transfer page owns the
 * actual handoff. This observer starts after existing application readiness. */
(() => {
  'use strict';
  let config=null, clockBase=0, clockStart=0, timer=null, dialog=null, badge=null, release=null;
  let opening=false, shown=false, lastSync=0, errorText=null, countdown=null, later=null, primary=null, refreshing=false, started=false;
  const marker=campaign=>'fpchat:migration:completed:'+campaign;
  const launch='fpchat:migration:launch:v1';
  const hold=campaign=>'fpchat:migration:hold:'+campaign;
  const autoAllowed=()=>config?.automatic&&sessionStorage.getItem(hold(config.campaign))!=='1';
  const remaining=()=>Math.max(0,config.deadline-(clockBase+(performance.now()-clockStart)));
  function format(ms){
    let sec=Math.ceil(ms/1000);
    const d=Math.floor(sec/86400);sec%=86400;
    const h=Math.floor(sec/3600);sec%=3600;
    const m=Math.floor(sec/60);sec%=60;
    return d+' дн. '+String(h).padStart(2,'0')+' ч. '+String(m).padStart(2,'0')+' мин. '+String(sec).padStart(2,'0')+' сек.';
  }
  function busy(){
    if(navigator.onLine===false||document.hidden)return true;
    try{
      if(typeof state==='undefined'||!window.FPRoomContext170||!window.FPVoice)return true;
      const context=window.FPRoomContext170.snapshot();
      if(context.pending||context.operations.length||pendingTextSends.size||mediaPreviewState||
        window.FPVoice.isMigrationBusy?.()||window.FPLocation194?.hasActiveTransfer?.())return true;
      if(document.getElementById('msgInput')?.value?.trim()||Object.values(state.drafts||{}).some(draft=>draft?.saveTimer))return true;
      const layer=window.FPLayer173?.topLayer?.();
      if(!dialog?.open&&!['base','chat',undefined].includes(layer))return true;
      if([...document.querySelectorAll('dialog[open]')].some(node=>node!==dialog))return true;
      return false;
    }catch{return true;}
  }
  async function readConfig(){
    lastSync=performance.now();
    try{
      const response=await fetch('/api/domain-migration/config',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
      if(!response.ok)return false;
      const next=await response.json();
      if(!next.enabled||next.schema!==1||location.origin!==next[next.role]){if(config){config=null;close();badge?.remove();clearInterval(timer);}return false;}
      config=next;clockBase=Number(next.serverNow);clockStart=performance.now();lastSync=clockStart;
      return true;
    }catch{return false;}
  }
  function close(){
    if(dialog?.open)dialog.close();
    release?.();release=null;
  }
  async function begin(){
    if(opening||!config?.enabled||config.role!=='from')return;
    if(busy()){
      if(errorText)errorText.textContent='Завершите отправку, запись, черновик или трансляцию. Перенос начнётся, когда это будет безопасно.';
      return;
    }
    opening=true;
    if(primary)primary.disabled=true;
    // Flush the existing scroll owner; don't create a separate sync manager.
    try{
      if(typeof state!=='undefined'&&state.roomId&&typeof saveViewStateNow==='function')await saveViewStateNow();
      const campaign=config.campaign;
      if(navigator.locks?.query){const list=await navigator.locks.query();if(list.held.filter(lock=>lock.name==='fpchat-profile195').length>1)throw Error('OTHER_TABS');}
      if(!await readConfig()||config?.campaign!==campaign||busy())throw Error('BUSY');
      sessionStorage.removeItem(hold(config.campaign));
      sessionStorage.setItem(launch,config.campaign);
      location.assign('/domain-migration');
    }catch(error){
      opening=false;
      if(primary)primary.disabled=false;
      if(errorText)errorText.textContent=error?.message==='OTHER_TABS'?'Закройте другие вкладки FPChat и установленное приложение.':'Перенос пока недоступен. Исходные данные сохранены; повторите попытку.';
    }
  }
  function open(){
    if(dialog?.open||opening||busy())return;
    if(!dialog){
      dialog=document.createElement('dialog');
      dialog.className='fp-migrate-dialog195';
      dialog.setAttribute('aria-labelledby','fpMigrationHeading195');
      const panel=document.createElement('div');panel.className='fp-migrate-panel195';
      const h=document.createElement('h2');h.id='fpMigrationHeading195';h.textContent='FPChat переезжает!';
      const address=document.createElement('strong');address.className='fp-migrate-address195';address.textContent=new URL(config.to).hostname;
      const description=document.createElement('p');description.textContent='Ваши чаты, сообщения, ключи доступа и настройки будут перенесены автоматически.';
      const clockLabel=document.createElement('p');clockLabel.className='fp-migrate-clock-label195';clockLabel.textContent='До автоматического переезда';
      countdown=document.createElement('p');countdown.className='fp-migrate-clock195';countdown.setAttribute('role','timer');
      errorText=document.createElement('p');errorText.className='fp-migrate-error195';errorText.setAttribute('role','status');
      if(sessionStorage.getItem(hold(config.campaign))==='1')errorText.textContent='Предыдущий перенос не завершён. Ваши данные сохранены; повторите попытку, когда будете готовы.';
      primary=document.createElement('button');primary.type='button';primary.className='fp-migrate-primary195';primary.textContent='Переехать сейчас';primary.addEventListener('click',()=>void begin());
      later=document.createElement('button');later.type='button';later.className='fp-migrate-later195';later.textContent='Позже';later.addEventListener('click',close);
      const backup=document.createElement('button');backup.type='button';backup.className='fp-migrate-later195';backup.textContent='Сохранить резервную копию';backup.onclick=()=>{if(!busy())location.assign('/profile-transfer');};
      const pwaNote=document.createElement('p');pwaNote.className='fp-migrate-error195';
      pwaNote.textContent='Если FPChat установлен как приложение, сохраните зашифрованную копию перед переездом. После переноса установите новый ярлык с '+config.to+'/. Старый ярлык не удаляйте, пока не проверите чаты.';
      panel.append(h,address,description);
      if(window.FPPwa195?.standalone()||localStorage.getItem('fpchat:pwa-installed')==='1'){
        panel.append(pwaNote);
        const install=document.createElement('button');install.type='button';install.className='fp-migrate-later195';
        install.textContent='Установить через резервную копию';
        install.onclick=()=>{
          if(busy())return;
          if(confirm('Вы уже сохранили зашифрованную копию профиля и знаете пароль? Если автоматический перенос не сработает, она понадобится для восстановления.')){
            location.assign(config.to+'/?install=1');
          }
        };
        panel.append(install);
      }
      panel.append(clockLabel,countdown,errorText,primary,backup,later);dialog.append(panel);document.body.append(dialog);
      dialog.addEventListener('close',()=>{release?.();release=null;});
      dialog.addEventListener('cancel',event=>{if(autoAllowed()&&remaining()===0)event.preventDefault();});
    }
    countdown.textContent=format(remaining());
    later.hidden=autoAllowed()&&remaining()===0;
    release=window.FPLayer173?.claim?.('modal','domain-migration195');
    try{dialog.showModal();shown=true;}catch{release?.();release=null;}
  }
  function update(){
    if(!config||opening)return;
    if(clockBase+(performance.now()-clockStart)>=config.end){
      close();badge?.remove();clearInterval(timer);return;
    }
    if(countdown)countdown.textContent=format(remaining());
    if(!shown&&!busy())open();
    if(autoAllowed()&&remaining()===0){
      if(busy()){if(dialog?.open)close();return;}
      if(later)later.hidden=true;
      void begin();
    }
  }
  async function refresh(){
    if(!config||opening||refreshing)return;
    refreshing=true;
    try{if(await readConfig())update();}finally{refreshing=false;}
  }
  async function init(){
    if(started)return;started=true;
    if(!await readConfig())return;
    if(config.role!=='from')return;
    if(localStorage.getItem(marker(config.campaign))==='1'){
      location.replace(config.to+location.pathname+location.search);return;
    }
    // Styles only load on the source domain, after the main application is ready.
    const css=document.createElement('link');css.rel='stylesheet';css.href='/domain-migration195.css?v=195.3';document.head.append(css);
    badge=document.createElement('button');badge.type='button';badge.className='fp-migrate-banner195';
    badge.textContent='FPChat переезжает — перейти';badge.addEventListener('click',open);
    document.querySelector('#chatListPane')?.insertBefore(badge,document.querySelector('#chatListPane #chatRows'));
    update();
    const startTimer=()=>{clearInterval(timer);timer=setInterval(()=>{update();if(performance.now()-lastSync>=60000&&!document.hidden)void refresh();},1000);};
    startTimer();
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
    window.addEventListener('online',()=>void refresh());
    window.addEventListener('pagehide',()=>{clearInterval(timer);close();});
    window.addEventListener('pageshow',event=>{if(event.persisted&&config){opening=false;startTimer();void refresh();}});
  }
  window.addEventListener('fpchat:boot-ready',()=>void init(),{once:true});
  if(window.__fpBootReady169At)void init();
})();
