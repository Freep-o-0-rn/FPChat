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
  let retryTimer=null, retryDelay=2000, nextAuto=0, pendingClick=null;
  function drawClock(){
    if(!countdown)return;
    const seconds=Math.ceil(remaining()/1000);
    const values=[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60];
    countdown.querySelectorAll('b').forEach((cell,i)=>{
      const value=String(values[i]).padStart(2,'0');
      if(cell.textContent!==value)cell.textContent=value;
    });
  }
  function busy(){
    if(navigator.onLine===false||document.hidden)return true;
    try{
      if(typeof state==='undefined'||!window.FPRoomContext170||!window.FPVoice)return true;
      const context=window.FPRoomContext170.snapshot();
      if(context.pending||context.operations.length||pendingTextSends.size||mediaPreviewState||window.FPMediaSend170?.hasPending?.()||
        window.FPVoice.isMigrationBusy?.()||window.FPLocation194?.hasActiveTransfer?.())return true;
      if(document.getElementById('msgInput')?.value?.trim()||Object.values(state.drafts||{}).some(draft=>draft?.saveTimer))return true;
      const layer=window.FPLayer173?.topLayer?.();
      if(!dialog?.open&&!['base','chat',undefined].includes(layer))return true;
      if([...document.querySelectorAll('dialog[open]')].some(node=>node!==dialog))return true;
      return false;
    }catch{return true;}
  }
  function reset(){
    clearInterval(timer);close();badge?.remove();dialog?.remove();
    config=badge=dialog=countdown=later=primary=errorText=null;
    shown=false;
  }
  function schedule(ms){
    clearTimeout(retryTimer);
    retryTimer=setTimeout(()=>{if(!document.hidden)void refresh();},ms);
  }
  async function readConfig(){
    lastSync=performance.now();
    try{
      const response=await fetch('/api/domain-migration/config',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw Error('CONFIG_UNAVAILABLE');
      const next=await response.json();
      clearTimeout(retryTimer);
      if(!next.enabled||next.schema!==1||next.role!=='from'||location.origin!==next.from||
         !Number.isFinite(next.serverNow)||!Number.isFinite(next.deadline)||!(next.end>next.serverNow)){
        reset();
        if(!next.enabled&&!next.role)schedule(300000);
        return false;
      }
      if(config&&['campaign','to','automatic','end'].some(k=>config[k]!==next[k]))reset();
      config=next;clockBase=next.serverNow;clockStart=performance.now();lastSync=clockStart;
      retryDelay=2000;
      return true;
    }catch{
      schedule(retryDelay);retryDelay=Math.min(60000,retryDelay*2);
      return false;
    }
  }
  function close(){
    if(dialog?.open)dialog.close();
    release?.();release=null;
  }
  async function begin(automatic=false){
    if(opening||!config?.enabled||config.role!=='from')return;
    if(refreshing){pendingClick=config.campaign;return;}
    if(busy()){
      if(errorText)errorText.textContent='Завершите отправку, запись, черновик или трансляцию. Перенос начнётся, когда это будет безопасно.';
      return;
    }
    opening=true;
    if(primary)primary.disabled=true;
    // Flush the existing scroll owner; don't create a separate sync manager.
    try{
      if(typeof state!=='undefined'&&state.roomId&&typeof saveViewStateNow==='function')await saveViewStateNow();
      const {campaign,to}=config;
      // The isolated transfer page waits for other tabs under the exclusive lock.
      if(!await readConfig()||config?.campaign!==campaign||config.to!==to||busy()||
         automatic&&(!autoAllowed()||remaining()>0))throw Error('BUSY');
      sessionStorage.removeItem(hold(config.campaign));
      sessionStorage.setItem(launch,config.campaign);
      location.assign('/domain-migration');
    }catch{
      opening=false;nextAuto=performance.now()+10000;
      if(primary)primary.disabled=false;
      if(errorText)errorText.textContent='Перенос пока недоступен. Исходные данные сохранены. Повторите попытку.';
    }
  }
  function open(){
    if(dialog?.open||opening||busy())return;
    if(!dialog){
      dialog=document.createElement('dialog');
      dialog.className='fp-migrate-dialog195';
      dialog.setAttribute('aria-labelledby','fpMigrationHeading195');
      const panel=document.createElement('div');panel.className='fp-migrate-panel195';
      const h=document.createElement('h2');h.id='fpMigrationHeading195';h.tabIndex=-1;h.autofocus=true;h.textContent='FPChat переезжает!';
      const address=document.createElement('strong');address.textContent=new URL(config.to).hostname;
      const intro=document.createElement('p');intro.append('Мы переезжаем на новый домен — ',address,'.');
      const description=document.createElement('p');description.textContent='Ваши чаты, сообщения, ключи доступа и настройки будут перенесены автоматически.';
      const clockLabel=document.createElement('p');clockLabel.className='fp-migrate-clock-label195';
      clockLabel.textContent='До автоматического переезда';
      countdown=document.createElement('div');countdown.className='fp-migrate-clock195';countdown.setAttribute('role','timer');
      for(const unit of ['дней','часов','минут','секунд']){
        const tile=document.createElement('div'),label=document.createElement('small');
        label.textContent=unit;
        tile.append(document.createElement('b'),label);countdown.append(tile);
      }
      countdown.hidden=clockLabel.hidden=!autoAllowed();
      errorText=document.createElement('p');errorText.className='fp-migrate-error195';errorText.setAttribute('role','status');
      if(sessionStorage.getItem(hold(config.campaign))==='1')errorText.textContent='Предыдущий перенос не завершён. Ваши данные сохранены. Повторите попытку, когда будете готовы.';
      primary=document.createElement('button');primary.type='button';primary.className='fp-migrate-primary195';primary.textContent='Переезжаем';primary.addEventListener('click',()=>void begin());
      later=document.createElement('button');later.type='button';later.className='fp-migrate-later195';later.textContent='Позже';later.addEventListener('click',close);
      const note=document.createElement('small');note.className='fp-migrate-end195';
      const date=new Intl.DateTimeFormat('ru-RU',{timeZone:'Asia/Novosibirsk',day:'numeric',month:'long',year:'numeric'}).format(config.end).replace(/\s*г\.$/,'');
      note.textContent='Старый домен прекращает работу '+date+' года.';
      panel.append(h,intro,description,clockLabel,countdown,errorText,primary,later,note);dialog.append(panel);document.body.append(dialog);
      dialog.addEventListener('close',()=>{release?.();release=null;});
      dialog.addEventListener('cancel',event=>{if(autoAllowed()&&remaining()===0)event.preventDefault();});
    }
    drawClock();
    later.hidden=autoAllowed()&&remaining()===0;
    release=window.FPLayer173?.claim?.('modal','domain-migration195');
    try{dialog.showModal();shown=true;}catch{release?.();release=null;}
  }
  function update(){
    if(!config||opening)return;
    if(clockBase+(performance.now()-clockStart)>=config.end){
      reset();return;
    }
    drawClock();
    if(!shown&&!busy())open();
    if(autoAllowed()&&remaining()===0){
      if(busy()){if(dialog?.open)close();return;}
      if(later)later.hidden=true;
      if(!refreshing&&performance.now()>=nextAuto)void begin(true);
    }
  }
  async function refresh(){
    if(opening||refreshing)return;
    refreshing=true;
    let ok;
    try{ok=await readConfig();}finally{refreshing=false;}
    const requested=pendingClick;pendingClick=null;
    if(!ok||!config){
      if(requested&&errorText)errorText.textContent='Проверяем соединение. Данные сохранены.';
      return;
    }
    if(localStorage.getItem(marker(config.campaign))==='1'){
      location.replace(config.to+location.pathname+location.search);return;
    }
    if(!badge){
      if(!document.querySelector('link[data-fp-migration195]')){
        const css=document.createElement('link');css.rel='stylesheet';css.href='/domain-migration195.css?v=200.6';css.dataset.fpMigration195='1';document.head.append(css);
      }
      badge=document.createElement('button');badge.type='button';badge.className='fp-migrate-banner195';
      badge.textContent='FPChat переезжает — перейти';badge.addEventListener('click',open);
      document.querySelector('#chatListPane')?.insertBefore(badge,document.querySelector('#chatListPane #chatRows'));
    }
    clearInterval(timer);
    timer=setInterval(()=>{update();if(performance.now()-lastSync>=60000&&!document.hidden)void refresh();},1000);
    if(requested===config.campaign&&dialog?.open)void begin();
    else update();
  }
  function init(){
    if(started)return;started=true;
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
    window.addEventListener('online',()=>void refresh());
    window.addEventListener('pagehide',()=>{clearInterval(timer);clearTimeout(retryTimer);close();});
    window.addEventListener('pageshow',event=>{if(event.persisted){opening=false;void refresh();}});
    void refresh();
  }
  window.addEventListener('fpchat:boot-ready',()=>void init(),{once:true});
  if(window.__fpBootReady169At)void init();
})();
